import { useFrame, useThree } from '@react-three/fiber'
import { CopyMaterial, Pass, type EffectComposer } from 'postprocessing'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { REFINE_BUDGET_MS, REFINE_DELAY_MS, REFINE_SAMPLES, SUN_SOFTNESS } from './quality'
import { composerRef, useRenderScale } from './renderScale'

/** State of the refinement: scripted checks read `samples` and can switch it off or ask for fewer. */
export const refineState = { enabled: true, target: REFINE_SAMPLES, samples: 0, done: false }

/**
 * Last pass of the composer. While the view moves it only copies the image to the screen; while refining it
 * averages the images of all samples so far.
 */
class AveragePass extends Pass {
  /** Images averaged so far, this one included. 0 = not refining. */
  count = 0
  private sum = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false })
  private blend = new CopyMaterial()
  private copy = new CopyMaterial()

  constructor() {
    super('AveragePass')
    this.blend.transparent = true
    this.blend.blending = THREE.CustomBlending
    this.blend.blendSrc = THREE.ConstantAlphaFactor
    this.blend.blendDst = THREE.OneMinusConstantAlphaFactor
  }

  private draw(gl: THREE.WebGLRenderer, material: CopyMaterial, image: THREE.Texture, target: THREE.WebGLRenderTarget | null) {
    material.inputBuffer = image
    this.fullscreenMaterial = material
    gl.setRenderTarget(target)
    gl.render(this.scene, this.camera)
  }

  render(gl: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget | null, output: THREE.WebGLRenderTarget | null) {
    if (!input) return
    let image = input.texture
    if (this.count > 0) {
      if (this.sum.width !== input.width || this.sum.height !== input.height) this.sum.setSize(input.width, input.height)
      this.blend.blendAlpha = 1 / this.count
      this.draw(gl, this.blend, image, this.sum)
      image = this.sum.texture
    }
    this.draw(gl, this.copy, image, this.renderToScreen ? null : output)
  }

  dispose() {
    this.sum.dispose()
    this.blend.dispose()
    this.copy.dispose()
    super.dispose()
  }
}

/** Low-discrepancy sequence in 0..1. */
function halton(i: number, base: number) {
  let f = 1
  let r = 0
  for (; i > 0; i = Math.floor(i / base)) r += (f /= base) * (i % base)
  return r
}

/** Rotates N8AO's sampling noise from sample to sample, so averaging removes its grain instead of keeping it. */
function setAoNoise(composer: EffectComposer, sample: number) {
  for (const p of composer.passes) {
    const uniform = (p as unknown as { effectShaderQuad?: { material: THREE.ShaderMaterial } }).effectShaderQuad?.material.uniforms.frame
    // The pass writes its own frame number (always 0 here) right before drawing: keep ours.
    if (uniform) Object.defineProperty(uniform, 'value', { configurable: true, enumerable: true, get: () => sample, set: () => {} })
  }
}

/**
 * Perfects the picture while nothing moves (docs/PERFORMANCE.md B-4): once no frame has been drawn for a
 * moment, the same scene is drawn again and again with the camera shifted by less than a pixel and the sun by a
 * few centimetres, and the images are averaged. Edges, thin parts, shadow borders and ambient occlusion all
 * become smooth, and frames drawn while moving cost nothing extra.
 *
 * Extra samples are drawn outside the React frame loop. Anything that changes the scene asks for a normal frame,
 * and any normal frame throws the average away, so there is nothing to keep track of.
 */
export function useStillRefine() {
  const get = useThree((s) => s.get)
  const pass = useMemo(() => new AveragePass(), [])
  const reset = useRef(() => {})

  useEffect(() => () => pass.dispose(), [pass])

  useEffect(() => {
    let raf = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let start = 0
    const view = new THREE.Vector2()
    const sample = () => {
      const composer = composerRef.current
      if (!composer || !refineState.enabled) return
      const { gl, scene } = get()
      const camera = get().camera as THREE.PerspectiveCamera | THREE.OrthographicCamera
      const i = pass.count++
      gl.getDrawingBufferSize(view)
      camera.setViewOffset(view.x, view.y, halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5, view.x, view.y)
      // Points on a disc facing the room stand in for the sun's size and the haze around it.
      const suns: { sun: THREE.DirectionalLight; at: THREE.Vector3 }[] = []
      scene.traverseVisible((o) => {
        if (o instanceof THREE.DirectionalLight && o.castShadow && o.intensity > 0) suns.push({ sun: o, at: o.position.clone() })
      })
      for (const { sun, at } of suns) {
        const dir = at.clone().sub(sun.target.position)
        const r = SUN_SOFTNESS * dir.length() * Math.sqrt((i + 0.5) / refineState.target)
        const x = new THREE.Vector3(0, 1, 0).cross(dir).normalize()
        const y = dir.normalize().clone().cross(x)
        const a = i * 2.399963 // golden angle
        sun.position.addScaledVector(x, Math.cos(a) * r).addScaledVector(y, Math.sin(a) * r)
      }
      if (suns.length) gl.shadowMap.needsUpdate = true
      setAoNoise(composer, i)
      try {
        composer.render()
      } finally {
        camera.clearViewOffset()
        setAoNoise(composer, 0)
        for (const { sun, at } of suns) {
          sun.position.copy(at)
          sun.updateMatrixWorld()
        }
        // The next normal frame needs the shadow of the sun's real position back.
        if (suns.length) gl.shadowMap.needsUpdate = true
      }
      refineState.samples = pass.count
      // Slow machines stop early: fewer samples are still a correct average, and the page must stay responsive.
      refineState.done = pass.count >= refineState.target || (performance.now() - start > REFINE_BUDGET_MS && !navigator.webdriver)
      if (!refineState.done) raf = requestAnimationFrame(sample)
    }
    reset.current = () => {
      cancelAnimationFrame(raf)
      clearTimeout(timer)
      pass.count = 0
      refineState.samples = 0
      refineState.done = false
      // Drawing at a reduced size means the view is still being moved.
      if (useRenderScale.getState().scale !== null) return
      timer = setTimeout(() => {
        start = performance.now()
        raf = requestAnimationFrame(sample)
      }, REFINE_DELAY_MS)
    }
    return () => {
      reset.current = () => {}
      cancelAnimationFrame(raf)
      clearTimeout(timer)
    }
  }, [get, pass])

  // Just before the composer draws (priority 1).
  useFrame(() => reset.current(), 0.9)
  return pass
}
