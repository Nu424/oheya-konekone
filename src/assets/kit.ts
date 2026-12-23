import * as THREE from 'three'
import { joinGeometries } from './merge'

/**
 * Modelling kit used by asset builders. All sizes are in millimetres;
 * UVs are written in metres (1 texture repeat = 1 m) so textures keep a constant scale.
 */

type Axis = 'x' | 'y' | 'z'
type Vec = [number, number, number]

export interface MeshOpts {
  /** Direction wood grain / fabric weave runs. Defaults to the longest dimension. */
  grain?: Axis
  rot?: Vec
  castShadow?: boolean
  name?: string
}

// BoxGeometry face order: +x, -x, +y, -y, +z, -z. Each face's (u, v) world axes:
const FACE_AXES: [Axis, Axis][] = [
  ['z', 'y'],
  ['z', 'y'],
  ['x', 'z'],
  ['x', 'z'],
  ['x', 'y'],
  ['x', 'y'],
]

function worldUVs(geo: THREE.BufferGeometry, size: Record<Axis, number>, grain: Axis, verticesPerFace: number) {
  const uv = geo.attributes.uv as THREE.BufferAttribute
  for (let f = 0; f < 6; f++) {
    const [ua, va] = FACE_AXES[f]
    const swap = grain === va
    for (let i = f * verticesPerFace; i < (f + 1) * verticesPerFace; i++) {
      const u = uv.getX(i) * size[ua] * 0.001
      const v = uv.getY(i) * size[va] * 0.001
      if (swap) uv.setXY(i, v, u)
      else uv.setXY(i, u, v)
    }
  }
  uv.needsUpdate = true
}

function longest(w: number, h: number, d: number): Axis {
  return w >= h && w >= d ? 'x' : h >= d ? 'y' : 'z'
}

/** Every wooden part is cut from another place of the texture, or all boards of one size would look the same. */
function shiftGrain(geo: THREE.BufferGeometry, pos: Vec) {
  const n = geo.attributes.position.count
  const at = (k: number) => {
    const v = Math.sin(pos[0] * 0.0173 + pos[1] * 0.0291 + pos[2] * 0.0117 + n * 0.37 + k * 3.1) * 43758.5453
    return v - Math.floor(v)
  }
  const uv = geo.attributes.uv as THREE.BufferAttribute
  const du = at(1)
  const dv = at(2)
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + du, uv.getY(i) + dv)
}

function finish(mesh: THREE.Mesh, pos: Vec, o: MeshOpts) {
  if ((mesh.material as THREE.Material).name.startsWith('wood|')) shiftGrain(mesh.geometry, pos)
  mesh.position.set(...pos)
  if (o.rot) mesh.rotation.set(...o.rot)
  mesh.castShadow = o.castShadow ?? true
  mesh.receiveShadow = true
  if (o.name) mesh.name = o.name
  return mesh
}

/** Axis-aligned box. `pos` is the box centre. */
export function box(w: number, h: number, d: number, material: THREE.Material, pos: Vec = [0, 0, 0], o: MeshOpts = {}) {
  const geo = new THREE.BoxGeometry(w, h, d)
  worldUVs(geo, { x: w, y: h, z: d }, o.grain ?? longest(w, h, d), 4)
  return finish(new THREE.Mesh(geo, material), pos, o)
}

/** Box whose bottom sits at `y` (handier for stacking furniture parts). */
export function boxOn(w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number, o: MeshOpts = {}) {
  return box(w, h, d, material, [x, y + h / 2, z], o)
}

const AXES: Axis[] = ['x', 'y', 'z']
// Per face: normal axis and its sign, then the grid's two directions (their cross product points outwards).
const FACES: [number, 1 | -1, number, number][] = [
  [0, 1, 1, 2],
  [0, -1, 2, 1],
  [1, 1, 2, 0],
  [1, -1, 0, 2],
  [2, 1, 0, 1],
  [2, -1, 1, 0],
]

/**
 * Box with rounded edges and corners, `steps` per quarter turn. UVs are box-projected in metres, so
 * textures keep the same scale on rounded boxes as on plain ones. (three's RoundedBoxGeometry spends most
 * of its time on UVs we would throw away, and assets are rebuilt on every step of a slider.)
 */
function roundedBox(w: number, h: number, d: number, r: number, steps: number, grain: Axis) {
  const half = [w / 2, h / 2, d / 2]
  const n = steps * 2 + 2 // grid points per direction: a rounded strip at either end of the flat part
  const pos = new Float32Array(6 * n * n * 3)
  const nor = new Float32Array(6 * n * n * 3)
  const uv = new Float32Array(6 * n * n * 2)
  const idx = new Uint16Array(6 * (n - 1) * (n - 1) * 6)
  const v = [0, 0, 0]
  let o = 0
  let q = 0
  FACES.forEach(([axis, sign, a, b], f) => {
    const [ua, va] = FACE_AXES[f].map((x) => AXES.indexOf(x))
    const swap = grain === FACE_AXES[f][1]
    const base = o
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++, o++) {
        // Direction from the nearest point of the inner box: 0 on the flat part, towards ±1 at the edges.
        v[axis] = sign
        v[a] = i <= steps ? (i - steps) / steps : (i - steps - 1) / steps
        v[b] = j <= steps ? (j - steps) / steps : (j - steps - 1) / steps
        const l = Math.hypot(v[0], v[1], v[2])
        for (let k = 0; k < 3; k++) {
          const side = k === axis ? sign : (k === a ? i : j) <= steps ? -1 : 1
          nor[o * 3 + k] = v[k] / l
          pos[o * 3 + k] = side * (half[k] - r) + (v[k] / l) * r
        }
        const u = pos[o * 3 + ua] * 0.001
        const t = pos[o * 3 + va] * 0.001
        uv[o * 2] = swap ? t : u
        uv[o * 2 + 1] = swap ? u : t
        if (i && j) {
          const c = base + i * n + j
          idx.set([c - n - 1, c - 1, c, c - n - 1, c, c - n], q)
          q += 6
        }
      }
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geo.setIndex(new THREE.BufferAttribute(idx, 1))
  return geo
}

/** Rounded box (cushions, soft appliances). `pos` is the centre. For furniture boards use `panel`. */
export function rbox(w: number, h: number, d: number, radius: number, material: THREE.Material, pos: Vec = [0, 0, 0], o: MeshOpts & { segments?: number } = {}) {
  const r = Math.max(0.5, Math.min(radius, w / 2 - 0.5, h / 2 - 0.5, d / 2 - 0.5))
  const geo = roundedBox(w, h, d, r, o.segments ?? 4, o.grain ?? longest(w, h, d))
  return finish(new THREE.Mesh(geo, material), pos, o)
}

/**
 * A board or body with real-world edges: corners eased by `edge` mm (default 1.5, like a
 * laminated board). Catches a thin highlight along every edge, which is what makes furniture read
 * as made rather than as a block. `pos` is the centre.
 */
export function panel(w: number, h: number, d: number, material: THREE.Material, pos: Vec = [0, 0, 0], o: MeshOpts & { edge?: number } = {}) {
  const edge = Math.min(o.edge ?? 1.5, w / 2 - 0.1, h / 2 - 0.1, d / 2 - 0.1)
  if (edge < 0.4) return box(w, h, d, material, pos, o)
  // One step per corner: smooth normals still catch the highlight, at a third of the triangles.
  const geo = roundedBox(w, h, d, edge, 1, o.grain ?? longest(w, h, d))
  return finish(new THREE.Mesh(geo, material), pos, o)
}

/** `panel` whose bottom sits at `y`. */
export function panelOn(w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number, o: MeshOpts & { edge?: number } = {}) {
  return panel(w, h, d, material, [x, y + h / 2, z], o)
}

/** Vertical cylinder; `pos` is the centre. Use rot to lay it down. */
export function cyl(rTop: number, rBottom: number, h: number, material: THREE.Material, pos: Vec = [0, 0, 0], o: MeshOpts & { segments?: number; open?: boolean } = {}) {
  const geo = new THREE.CylinderGeometry(rTop, rBottom, h, o.segments ?? 32, 1, o.open ?? false)
  const uv = geo.attributes.uv as THREE.BufferAttribute
  const circ = Math.PI * 2 * Math.max(rTop, rBottom) * 0.001
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * circ, uv.getY(i) * h * 0.001)
  return finish(new THREE.Mesh(geo, material), pos, o)
}

export function sphere(r: number, material: THREE.Material, pos: Vec = [0, 0, 0], o: MeshOpts & { segments?: number } = {}) {
  const geo = new THREE.SphereGeometry(r, o.segments ?? 32, Math.max(8, (o.segments ?? 32) / 2))
  return finish(new THREE.Mesh(geo, material), pos, o)
}

/** Lathe around Y from a list of [radius, y] points (lamp shades, pots, vases). */
export function lathe(points: [number, number][], material: THREE.Material, pos: Vec = [0, 0, 0], o: MeshOpts & { segments?: number } = {}) {
  const geo = new THREE.LatheGeometry(
    points.map(([r, y]) => new THREE.Vector2(r, y)),
    o.segments ?? 40,
  )
  return finish(new THREE.Mesh(geo, material), pos, o)
}

/** Extrude a 2D outline (in the XY plane) by `depth` along Z, centred on Z. */
export function extrude(shape: THREE.Shape, depth: number, material: THREE.Material, pos: Vec = [0, 0, 0], o: MeshOpts & { bevel?: number } = {}) {
  const bevel = o.bevel ?? 0
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depth - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    curveSegments: 24,
  })
  geo.translate(0, 0, -(depth - bevel * 2) / 2)
  const uv = geo.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.001, uv.getY(i) * 0.001)
  return finish(new THREE.Mesh(geo, material), pos, o)
}

/** Tube along a path of points (chair frames, lamp arms). */
export function tube(points: Vec[], radius: number, material: THREE.Material, o: MeshOpts & { segments?: number; closed?: boolean; tension?: number } = {}) {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(...p)),
    o.closed ?? false,
    'catmullrom',
    o.tension ?? 0.1,
  )
  const geo = new THREE.TubeGeometry(curve, o.segments ?? Math.max(16, points.length * 12), radius, 12, o.closed ?? false)
  return finish(new THREE.Mesh(geo, material), [0, 0, 0], o)
}

/**
 * A thin curved panel (moulded plywood, a plastic chair shell): `at(u, v)` gives its middle surface for u, v in 0..1,
 * `t` is its thickness. Front and back faces and the rim between them are all built.
 */
export function bentPanel(at: (u: number, v: number) => Vec, nu: number, nv: number, t: number, material: THREE.Material) {
  const P = (i: number, j: number) => new THREE.Vector3(...at(i / nu, j / nv))
  const grid: { p: THREE.Vector3; n: THREE.Vector3; u: number; v: number }[] = []
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j <= nv; j++) {
      const du = P(Math.min(nu, i + 0.5), j).sub(P(Math.max(0, i - 0.5), j))
      const dv = P(i, Math.min(nv, j + 0.5)).sub(P(i, Math.max(0, j - 0.5)))
      grid.push({ p: P(i, j), n: du.cross(dv).normalize(), u: 0, v: 0 })
    }
  const id = (i: number, j: number) => i * (nv + 1) + j
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j <= nv; j++) {
      const q = grid[id(i, j)]
      if (i) q.u = grid[id(i - 1, j)].u + q.p.distanceTo(grid[id(i - 1, j)].p)
      if (j) q.v = grid[id(i, j - 1)].v + q.p.distanceTo(grid[id(i, j - 1)].p)
    }
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const put = (q: (typeof grid)[number], side: number) => {
    pos.push(q.p.x + (q.n.x * t * side) / 2, q.p.y + (q.n.y * t * side) / 2, q.p.z + (q.n.z * t * side) / 2)
    uv.push(q.u * 0.001, q.v * 0.001)
    return pos.length / 3 - 1
  }
  for (const side of [1, -1]) {
    const base = pos.length / 3
    for (const q of grid) put(q, side)
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        const [a, b, c, d] = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)].map((k) => k + base)
        if (side > 0) idx.push(a, b, c, a, c, d)
        else idx.push(a, c, b, a, d, c)
      }
  }
  const rim: number[] = []
  for (let i = 0; i < nu; i++) rim.push(id(i, 0))
  for (let j = 0; j < nv; j++) rim.push(id(nu, j))
  for (let i = nu; i > 0; i--) rim.push(id(i, nv))
  for (let j = nv; j > 0; j--) rim.push(id(0, j))
  const first = pos.length / 3
  for (const k of [...rim, rim[0]]) {
    put(grid[k], 1)
    put(grid[k], -1)
  }
  for (let k = 0; k < rim.length; k++) {
    const a = first + k * 2
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return finish(new THREE.Mesh(geo, material), [0, 0, 0], {})
}

/** Spaces the rows of a `bentPanel` closer together towards both ends, where its corners turn. */
export const endsFine = (v: number) => v - (0.85 * Math.sin(v * Math.PI * 2)) / (Math.PI * 2)

/** Rounded-rectangle 2D shape centred on the origin. */
export function roundedRect(w: number, h: number, r: number) {
  const s = new THREE.Shape()
  const x = -w / 2
  const y = -h / 2
  r = Math.min(r, w / 2, h / 2)
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y)
  s.quadraticCurveTo(x + w, y, x + w, y + r)
  s.lineTo(x + w, y + h - r)
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  s.lineTo(x + r, y + h)
  s.quadraticCurveTo(x, y + h, x, y + h - r)
  s.lineTo(x, y + r)
  s.quadraticCurveTo(x, y, x + r, y)
  return s
}

/**
 * Merge the geometry of many same-material meshes into one mesh (key caps, rack wires, slats).
 * Keeps the draw-call count and the path tracer's mesh count low. Meshes keep their transforms.
 */
export function merged(meshes: THREE.Mesh[], material: THREE.Material, o: { castShadow?: boolean } = {}) {
  for (const m of meshes) m.updateMatrix()
  const mesh = new THREE.Mesh(joinGeometries(meshes), material)
  mesh.castShadow = o.castShadow ?? true
  mesh.receiveShadow = true
  return mesh
}

export function group(...children: (THREE.Object3D | null | undefined | false)[]) {
  const g = new THREE.Group()
  for (const c of children) if (c) g.add(c)
  return g
}

export const deg = (d: number) => (d * Math.PI) / 180

/**
 * Loft through rounded-rectangle rings (cloth drapes, kotatsu futon, lamp shades).
 * `ring(t)` returns half-width, half-depth, corner radius and y for t in 0..1.
 */
export function loft(
  ring: (t: number) => { hw: number; hd: number; r: number; y: number; wave?: number },
  material: THREE.Material,
  o: { rings?: number; perSide?: number; cornerSegs?: number } = {},
) {
  const rings = o.rings ?? 16
  const cs = o.cornerSegs ?? 6
  const ps = o.perSide ?? 6
  const verts: number[] = []
  const uvs: number[] = []
  let ringLen = 0
  for (let i = 0; i <= rings; i++) {
    const t = i / rings
    const { hw, hd, r, y, wave = 0 } = ring(t)
    const pts: [number, number][] = []
    const rr = Math.min(r, hw - 0.5, hd - 0.5)
    const corners: [number, number, number][] = [
      [hw - rr, hd - rr, 0],
      [-hw + rr, hd - rr, Math.PI / 2],
      [-hw + rr, -hd + rr, Math.PI],
      [hw - rr, -hd + rr, (Math.PI * 3) / 2],
    ]
    for (const [cx, cz, a0] of corners) {
      for (let k = 0; k <= cs; k++) {
        const a = a0 + (k / cs) * (Math.PI / 2)
        pts.push([cx + Math.cos(a) * rr, cz + Math.sin(a) * rr])
      }
      // straight side to next corner
      const next = corners[(corners.indexOf(corners.find((c) => c[2] === a0)!) + 1) % 4]
      const ea = a0 + Math.PI / 2
      const sx = cx + Math.cos(ea) * rr
      const sz = cz + Math.sin(ea) * rr
      const na = next[2]
      const nx = next[0] + Math.cos(na) * rr
      const nz = next[1] + Math.sin(na) * rr
      for (let k = 1; k < ps; k++) pts.push([sx + ((nx - sx) * k) / ps, sz + ((nz - sz) * k) / ps])
    }
    ringLen = pts.length
    pts.forEach(([x, z], k) => {
      const ang = Math.atan2(z, x)
      const wv = wave ? 1 + wave * Math.sin(ang * 14) : 1
      verts.push(x * wv, y, z * wv)
      uvs.push((k / pts.length) * (hw + hd) * 0.004, t * 2)
    })
  }
  const idx: number[] = []
  for (let i = 0; i < rings; i++)
    for (let k = 0; k < ringLen; k++) {
      const a = i * ringLen + k
      const b = i * ringLen + ((k + 1) % ringLen)
      const c = (i + 1) * ringLen + k
      const d = (i + 1) * ringLen + ((k + 1) % ringLen)
      idx.push(a, c, b, b, c, d)
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const mesh = new THREE.Mesh(geo, material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}
