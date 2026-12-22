import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { assetList } from '../assets/registry'
import { buildItemObject } from '../three/ItemObject'

/**
 * No two parts of different materials may show a face on the same plane in the same place: the depth
 * test cannot tell them apart and the surface flickers between the two (docs/KNOWLEDGE.md 1).
 */

interface Tri {
  p: THREE.Vector3[]
  n: THREE.Vector3
  area: number
}

/** Triangles of a mesh by plane. Rounded corners leave slivers that are too small to notice. */
function planes(m: THREE.Mesh) {
  const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry
  const pos = geo.attributes.position
  const out = new Map<string, Tri[]>()
  for (let i = 0; i < pos.count; i += 3) {
    const p = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, i + k).applyMatrix4(m.matrixWorld).multiplyScalar(1000))
    const n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0]))
    const area = n.length() / 2
    if (area < 40) continue
    n.normalize()
    // Faces resting on the floor are never seen.
    if (n.y < -0.9 && Math.min(p[0].y, p[1].y, p[2].y) < 1) continue
    const key = [n.x, n.y, n.z, n.dot(p[0]) / 5].map((v) => Math.round(v * 50) || 0).join()
    if (!out.has(key)) out.set(key, [])
    out.get(key)!.push({ p, n, area })
  }
  return out
}

const inside = (q: THREE.Vector3, t: Tri) =>
  t.p.every((a, i) => t.p[(i + 1) % 3].clone().sub(a).cross(q.clone().sub(a)).dot(t.n) > 0)

/** Area (mm²) where two different materials share a visible plane, per pair of materials. */
function coplanar(obj: THREE.Object3D) {
  obj.updateMatrixWorld(true)
  const meshes: THREE.Mesh[] = []
  obj.traverse((m) => {
    if (m instanceof THREE.Mesh && !m.userData.contactShadow) meshes.push(m)
  })
  const byPlane = new Map<string, { mesh: THREE.Mesh; tris: Tri[] }[]>()
  for (const mesh of meshes)
    for (const [k, tris] of planes(mesh)) {
      if (!byPlane.has(k)) byPlane.set(k, [])
      byPlane.get(k)!.push({ mesh, tris })
    }
  const ray = new THREE.Raycaster()
  // Buried: just off the surface we are inside another part (the first thing ahead is seen from behind).
  const buried = (q: THREE.Vector3, n: THREE.Vector3) => {
    ray.set(q.clone().addScaledVector(n, 0.4).multiplyScalar(0.001), n)
    for (const m of meshes) {
      const mat = m.material as THREE.Material
      const side = mat.side
      mat.side = THREE.DoubleSide
      const hit = ray.intersectObject(m, false)[0]
      mat.side = side
      if (hit && hit.face!.normal.clone().transformDirection(m.matrixWorld).dot(n) > 0 && !mat.transparent) return true
    }
    return false
  }
  const found = new Map<string, number>()
  for (const faces of byPlane.values())
    for (let i = 0; i < faces.length; i++)
      for (let j = 0; j < faces.length; j++) {
        const [a, b] = [faces[i], faces[j]]
        const name = (f: typeof a) => (f.mesh.material as THREE.Material).name
        if (i === j || name(a) >= name(b)) continue
        // Sample the smaller triangles of either part inside the other.
        let area = 0
        for (const [from, to] of [[a, b], [b, a]])
          for (const t of from.tris)
            for (const w of [[1, 1, 1], [4, 1, 1], [1, 4, 1], [1, 1, 4]]) {
              const s = w[0] + w[1] + w[2]
              const q = new THREE.Vector3().addScaledVector(t.p[0], w[0] / s).addScaledVector(t.p[1], w[1] / s).addScaledVector(t.p[2], w[2] / s)
              if (to.tris.some((u) => Math.abs(u.n.dot(u.p[0].clone().sub(q))) < 0.05 && inside(q, u)) && !buried(q, t.n)) area += t.area / 4
            }
        if (area > 60) found.set(`${name(a)} × ${name(b)}`, Math.round(Math.max(area, found.get(`${name(a)} × ${name(b)}`) ?? 0)))
      }
  return [...found].map(([k, v]) => `${k}: ${v}mm²`)
}

describe('no overlapping faces', () => {
  for (const a of assetList)
    it(a.type, () => {
      const variants: [string, Record<string, unknown>][] = [['default', {}], ...(a.presets ?? []).map((q) => [q.name, q.params] as [string, Record<string, unknown>])]
      for (const [k, s] of Object.entries(a.params)) {
        if (s.kind === 'select') for (const o of Object.keys(s.options)) variants.push([`${k}=${o}`, { [k]: o }])
        if (s.kind === 'bool') variants.push([`${k}=${!s.default}`, { [k]: !s.default }])
      }
      const bad: string[] = []
      for (const [name, params] of variants) for (const hit of coplanar(buildItemObject(a.type, params)!)) bad.push(`${name}: ${hit}`)
      expect(bad).toEqual([])
    })
})
