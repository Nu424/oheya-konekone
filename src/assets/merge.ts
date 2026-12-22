import * as THREE from 'three'

/**
 * Joins the geometry of several meshes into one, each moved by its matrix. Writes straight into the final
 * arrays (no intermediate clones), because assets are rebuilt on every step of a parameter slider.
 * Only position, normal and uv are kept.
 */
export function joinGeometries(parts: { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4 }[]): THREE.BufferGeometry {
  let count = 0
  for (const { geometry: g } of parts) count += g.index ? g.index.count : g.attributes.position.count
  const pos = new Float32Array(count * 3)
  const nor = new Float32Array(count * 3)
  const uv = new Float32Array(count * 2)
  const nm = new THREE.Matrix3()
  let o = 0
  for (const { geometry: g, matrix } of parts) {
    const m = matrix.elements
    const n = nm.getNormalMatrix(matrix).elements
    // A mirrored part would turn inside out: swap two corners of every triangle.
    const mirrored = matrix.determinant() < 0
    const { position: p, normal: q, uv: t } = g.attributes
    const total = g.index ? g.index.count : p.count
    for (let i = 0; i < total; i++, o++) {
      const k = mirrored && i % 3 ? i + (i % 3 === 1 ? 1 : -1) : i
      const v = g.index ? g.index.getX(k) : k
      const x = p.getX(v)
      const y = p.getY(v)
      const z = p.getZ(v)
      pos[o * 3] = m[0] * x + m[4] * y + m[8] * z + m[12]
      pos[o * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]
      pos[o * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]
      if (q) {
        const a = q.getX(v)
        const b = q.getY(v)
        const c = q.getZ(v)
        const nx = n[0] * a + n[3] * b + n[6] * c
        const ny = n[1] * a + n[4] * b + n[7] * c
        const nz = n[2] * a + n[5] * b + n[8] * c
        const l = Math.hypot(nx, ny, nz) || 1
        nor[o * 3] = nx / l
        nor[o * 3 + 1] = ny / l
        nor[o * 3 + 2] = nz / l
      }
      if (t) {
        uv[o * 2] = t.getX(v)
        uv[o * 2 + 1] = t.getY(v)
      }
    }
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return out
}

/**
 * The same object with one mesh per material (and shadow setting). A piece of furniture never moves its
 * parts, so drawing them separately only costs draw calls, twice over while it is dragged (the shadow map).
 */
export function mergeByMaterial(obj: THREE.Object3D): THREE.Group {
  obj.updateMatrixWorld(true)
  const groups = new Map<string, THREE.Mesh[]>()
  obj.traverseVisible((m) => {
    if (!(m instanceof THREE.Mesh)) return
    const key = `${(m.material as THREE.Material).uuid}|${m.castShadow}|${m.receiveShadow}|${m.renderOrder}`
    const list = groups.get(key)
    if (list) list.push(m)
    else groups.set(key, [m])
  })
  const out = new THREE.Group()
  for (const list of groups.values()) {
    const [first] = list
    const mesh = new THREE.Mesh(joinGeometries(list.map((m) => ({ geometry: m.geometry, matrix: m.matrixWorld }))), first.material)
    mesh.castShadow = first.castShadow
    mesh.receiveShadow = first.receiveShadow
    mesh.renderOrder = first.renderOrder
    out.add(mesh)
  }
  return out
}
