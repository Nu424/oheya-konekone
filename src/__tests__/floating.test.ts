import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { assetList } from '../assets/registry'
import { resolveParams } from '../assets/params'
import { buildItemParts } from '../three/ItemObject'

/**
 * Every part must touch the rest of the item: a spout beside its tap or a hose that ends in the air is easy to
 * miss by eye. Parts more than `NEAR` mm from everything else are reported.
 */
const NEAR = 3

/** Assets that really are several separate things (a pair of speakers, a stool with its wash bowl). */
const SEPARATE = new Set(['speaker', 'bathStool', 'keyboardMouse', 'gameConsole', 'basket', 'organizer'])

interface Part {
  geo: THREE.BufferGeometry
  box: THREE.Box3
  bvh: MeshBVH
}

/** The connected pieces of every mesh, in mm (merged meshes hold many separate parts). */
function pieces(obj: THREE.Object3D): Part[] {
  obj.updateMatrixWorld(true)
  const out: Part[] = []
  obj.traverse((m) => {
    if (!(m instanceof THREE.Mesh) || m.userData.contactShadow) return
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', (m.geometry.attributes.position as THREE.BufferAttribute).clone())
    if (m.geometry.index) g.setIndex(m.geometry.index.clone())
    g.applyMatrix4(m.matrixWorld).scale(1000, 1000, 1000)
    const w = mergeVertices(g, 0.05)
    const idx = w.index!.array
    const root = Array.from({ length: w.attributes.position.count }, (_, i) => i)
    const find = (i: number): number => {
      while (root[i] !== i) i = root[i] = root[root[i]]
      return i
    }
    for (let i = 0; i < idx.length; i += 3) {
      root[find(idx[i + 1])] = find(idx[i])
      root[find(idx[i + 2])] = find(idx[i])
    }
    const parts = new Map<number, number[]>()
    for (let i = 0; i < idx.length; i += 3) {
      const r = find(idx[i])
      if (!parts.has(r)) parts.set(r, [])
      parts.get(r)!.push(idx[i], idx[i + 1], idx[i + 2])
    }
    for (const tris of parts.values()) {
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', w.attributes.position)
      geo.setIndex(tris)
      const flat = geo.toNonIndexed()
      flat.computeBoundingBox()
      out.push({ geo: flat, box: flat.boundingBox!.clone(), bvh: new MeshBVH(flat) })
    }
  })
  return out
}

const I = new THREE.Matrix4()
function touches(a: Part, b: Part) {
  if (!a.box.clone().expandByScalar(NEAR).intersectsBox(b.box)) return false
  // Swallowed whole: a pin inside a block touches nothing but is not floating.
  if (b.box.containsBox(a.box) || a.box.containsBox(b.box)) return true
  if (a.bvh.intersectsGeometry(b.geo, I)) return true
  const pos = a.geo.attributes.position
  const near = b.box.clone().expandByScalar(NEAR)
  const p = new THREE.Vector3()
  for (const [x, y, box] of [[a, b, near], [b, a, a.box.clone().expandByScalar(NEAR)]] as const) {
    const q = x === a ? pos : x.geo.attributes.position
    for (let i = 0; i < q.count; i++) {
      p.fromBufferAttribute(q, i)
      if (box.containsPoint(p) && y.bvh.closestPointToPoint(p, undefined, 0, NEAR + 0.01)) {
        const d = y.bvh.closestPointToPoint(p)!.distance
        if (d <= NEAR) return true
      }
    }
  }
  return false
}

/** Floor items whose upper half is really fixed to the wall behind them. */
const WALL_BACKED = new Set(['washbasin', 'miniKitchen'])

function floating(obj: THREE.Object3D, placement: string, type: string) {
  const parts = pieces(obj)
  if (!parts.length) return []
  const size = (q: Part) => q.box.getSize(new THREE.Vector3()).length()
  const left = new Set(parts)
  const start = parts.reduce((a, b) => (size(b) > size(a) ? b : a))
  const queue = [start]
  // The wall or the ceiling holds whatever is fixed to it.
  const wall = Math.min(...parts.map((q) => q.box.min.z))
  const held = (q: Part) => (placement === 'wall' || WALL_BACKED.has(type) && q.box.min.z < wall + 1) || (placement === 'ceiling' && q.box.max.y > -1)
  queue.push(...parts.filter((q) => q !== start && held(q)))
  for (const q of queue) left.delete(q)
  while (queue.length) {
    const a = queue.pop()!
    for (const b of left)
      if (touches(a, b)) {
        left.delete(b)
        queue.push(b)
      }
  }
  return [...left].map((q) => {
    const c = q.box.getCenter(new THREE.Vector3())
    const s = q.box.getSize(new THREE.Vector3())
    return `${s.toArray().map(Math.round).join('×')} @ ${c.toArray().map(Math.round).join(',')}`
  })
}

describe('no part floats beside its item', () => {
  for (const def of assetList) {
    if (SEPARATE.has(def.type)) continue
    it(def.type, () => {
      const cases = new Map<string, Record<string, unknown>>([['default', {}], ...(def.presets ?? []).map((q) => [q.name, q.params] as [string, Record<string, unknown>])])
      for (const [k, spec] of Object.entries(def.params)) if (spec.kind === 'select') for (const o of Object.keys(spec.options)) cases.set(`${k}=${o}`, { [k]: o })
      const bad: Record<string, string[]> = {}
      for (const [name, params] of cases) {
        const f = floating(buildItemParts(def.type, resolveParams(def.params, params))!, def.placement, def.type)
        if (f.length) bad[name] = f.slice(0, 5)
      }
      expect(bad).toEqual({})
    }, 60000)
  }
})
