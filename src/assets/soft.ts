import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { MeshOpts } from './kit'

/**
 * Cloth and upholstery: shapes that are stuffed, sewn or draped. All sizes in mm, UVs in metres.
 * Like the rest of the kit they keep inside the size they are given, because footprints come from the
 * finished geometry.
 */

type Vec = [number, number, number]

/** Smooth, cheap, repeatable unevenness in about -1..1 (no two seeds alike). `scale` is the size of a bump in mm. */
function uneven(x: number, y: number, z: number, scale: number, seed: number) {
  const k = (Math.PI * 2) / scale
  const s = seed * 12.9898
  return (
    (Math.sin(x * k + s + 1.7 * Math.sin(z * k * 0.6 + s)) + Math.sin(z * k * 0.83 + s * 1.3 + 1.4 * Math.sin(x * k * 0.7 + y * k)) + Math.sin((x + z) * k * 0.47 + y * k * 0.9 + s * 0.7)) / 3
  )
}

/** Different from part to part, the same every time the part is built. */
function seedOf(...n: number[]) {
  const v = Math.sin(n.reduce((a, b, i) => a + b * (12.9898 + i * 37.719), 0.5)) * 43758.5453
  return (v - Math.floor(v)) * 10
}

function place(mesh: THREE.Mesh, pos: Vec, o: MeshOpts) {
  mesh.position.set(...pos)
  if (o.rot) mesh.rotation.set(...o.rot)
  mesh.castShadow = o.castShadow ?? true
  mesh.receiveShadow = true
  return mesh
}

/** Triangulated grid of points; `at(i, j)` gives the point and its UV. Faces look towards di × dj. */
function sheet(ni: number, nj: number, at: (i: number, j: number) => { p: THREE.Vector3; u: number; v: number }) {
  const pos = new Float32Array((ni + 1) * (nj + 1) * 3)
  const uv = new Float32Array((ni + 1) * (nj + 1) * 2)
  const idx: number[] = []
  for (let i = 0, o = 0; i <= ni; i++)
    for (let j = 0; j <= nj; j++, o++) {
      const { p, u, v } = at(i, j)
      p.toArray(pos, o * 3)
      uv[o * 2] = u * 0.001
      uv[o * 2 + 1] = v * 0.001
      if (i && j) idx.push(o - nj - 2, o - 1, o, o - nj - 2, o, o - nj - 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  // Where the sheet closes on itself, both edges share one normal so the join does not show.
  const n = g.attributes.normal as THREE.BufferAttribute
  const v = new THREE.Vector3()
  const q = new THREE.Vector3()
  for (let i = 0; i <= ni; i++) {
    const a = i * (nj + 1)
    const b = a + nj
    if (Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]) > 0.01) continue
    v.fromBufferAttribute(n, a).add(q.fromBufferAttribute(n, b)).normalize()
    n.setXYZ(a, v.x, v.y, v.z)
    n.setXYZ(b, v.x, v.y, v.z)
  }
  return g
}

export interface UpholsteryOpts extends MeshOpts {
  /** Rounding of the edges (default 28). */
  radius?: number
  /** How much the top and bottom swell in the middle, in mm (default 14). */
  crown?: number
  /** How much the sides swell, in mm (default 5). */
  bulge?: number
  /** Unevenness of the cloth in mm (default 2.5). */
  slack?: number
  /** Bends the finished shape (moves the point in place): a waterfall seat edge, a curved back. */
  shape?: (p: THREE.Vector3) => void
  /** Cord sewn along the edges of the faces across this axis. */
  piping?: 'y' | 'z'
}

/**
 * A stuffed block: seat cushion, back rest, arm, mattress. Its faces swell towards the middle and the cloth
 * is never quite flat; `piping` sews a cord around it. Stays within w × h × d. `pos` is the centre.
 */
export function upholstered(w: number, h: number, d: number, material: THREE.Material, pos: Vec = [0, 0, 0], o: UpholsteryOpts = {}) {
  const { crown = 14, bulge = 5, slack = 2.5 } = o
  const flat = o.piping === 'z' ? 2 : 1 // axis of the two large faces
  const swell = [bulge, bulge, bulge]
  swell[flat] = crown
  // The edges sit in by the swell, so the middle of each face reaches the given size.
  const half = [w / 2 - swell[0], h / 2 - swell[1], d / 2 - swell[2]].map((v) => Math.max(4, v))
  const r = Math.min(o.radius ?? 28, ...half.map((v) => v * 0.98))
  const seed = seedOf(w, h, d, ...pos)
  const steps = 3
  // Stations along each axis on the surface of the box: dense on the rounded edges, sparse in between.
  const stations = half.map((hf) => {
    const inner = hf - r
    const n = Math.max(2, Math.min(8, Math.round((inner * 2) / 85)))
    const s: number[] = []
    for (let k = 0; k < steps; k++) s.push(-inner - r * Math.tan(((steps - k) / steps) * (Math.PI / 4)))
    for (let k = 0; k <= n; k++) s.push(-inner + (2 * inner * k) / n)
    for (let k = 1; k <= steps; k++) s.push(inner + r * Math.tan((k / steps) * (Math.PI / 4)))
    return s
  })
  const surface = (c: number[], out = new THREE.Vector3()) => {
    const inner = [0, 0, 0]
    const t = [0, 0, 0]
    let l = 0
    for (let k = 0; k < 3; k++) {
      inner[k] = Math.max(r - half[k], Math.min(half[k] - r, c[k]))
      t[k] = Math.min(1, Math.abs(c[k]) / half[k])
      l += (c[k] - inner[k]) ** 2
    }
    l = Math.sqrt(l)
    const loose = slack ? Math.min(0, slack * uneven(c[0], c[1], c[2], 260, seed) - slack) : 0
    for (let k = 0; k < 3; k++) {
      const a = (k + 1) % 3
      const b = (k + 2) % 3
      // Rises quickly from the seam, then levels off: stuffing, not a dome.
      const rise = Math.pow((1 - t[a] * t[a]) * (1 - t[b] * t[b]), 0.55)
      out.setComponent(k, inner[k] + ((c[k] - inner[k]) / l) * (r + (swell[k] + loose) * rise))
    }
    o.shape?.(out)
    return out
  }
  const grain = o.grain ? 'xyz'.indexOf(o.grain) : w >= d ? 0 : 2
  // Six grids share their border points; normals are summed over all of them so the seams between do not show.
  const [NX, NY, NZ] = stations.map((v) => v.length)
  const sum = new Float32Array(NX * NY * NZ * 3)
  const count = 2 * (NX * NY + NY * NZ + NZ * NX)
  const P = new Float32Array(count * 3)
  const N = new Float32Array(count * 3)
  const U = new Float32Array(count * 2)
  const corner = new Uint32Array(count) // which shared point a vertex is
  const idx: number[] = []
  const p = new THREE.Vector3()
  const c = [0, 0, 0]
  const id = [0, 0, 0]
  let n = 0
  const tri = (i: number, j: number, k: number) => {
    idx.push(i, j, k)
    const ax = P[j * 3] - P[i * 3]
    const ay = P[j * 3 + 1] - P[i * 3 + 1]
    const az = P[j * 3 + 2] - P[i * 3 + 2]
    const bx = P[k * 3] - P[i * 3]
    const by = P[k * 3 + 1] - P[i * 3 + 1]
    const bz = P[k * 3 + 2] - P[i * 3 + 2]
    for (const v of [corner[i], corner[j], corner[k]]) {
      sum[v] += ay * bz - az * by
      sum[v + 1] += az * bx - ax * bz
      sum[v + 2] += ax * by - ay * bx
    }
  }
  for (let axis = 0; axis < 3; axis++)
    for (const sign of [1, -1]) {
      const a = sign > 0 ? (axis + 1) % 3 : (axis + 2) % 3
      const b = sign > 0 ? (axis + 2) % 3 : (axis + 1) % 3
      const A = stations[a]
      const B = stations[b]
      c[axis] = sign * half[axis]
      id[axis] = sign > 0 ? stations[axis].length - 1 : 0
      for (let i = 0; i < A.length; i++)
        for (let j = 0; j < B.length; j++, n++) {
          c[a] = A[i]
          id[a] = i
          c[b] = B[j]
          id[b] = j
          corner[n] = ((id[0] * NY + id[1]) * NZ + id[2]) * 3
          surface(c, p).toArray(P, n * 3)
          U[n * 2] = (b === grain ? B[j] : A[i]) * 0.001
          U[n * 2 + 1] = (b === grain ? A[i] : B[j]) * 0.001
          if (i && j) {
            const m = B.length
            tri(n - m - 1, n - 1, n)
            tri(n - m - 1, n, n - m)
          }
        }
    }
  for (let i = 0; i < n; i++) {
    const v = corner[i]
    const l = Math.hypot(sum[v], sum[v + 1], sum[v + 2]) || 1
    for (let k = 0; k < 3; k++) N[i * 3 + k] = sum[v + k] / l
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(P, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(U, 2))
  g.setIndex(idx)
  const mesh = new THREE.Mesh(g, material)
  if (o.piping)
    for (const sign of [1, -1]) {
      const [a, b] = flat === 1 ? [2, 0] : [0, 1]
      const path: THREE.Vector3[] = []
      const push = (va: number, vb: number) => {
        const c = [0, 0, 0]
        c[flat] = sign * half[flat]
        c[a] = va
        c[b] = vb
        path.push(surface(c))
      }
      const A = stations[a]
      const B = stations[b]
      for (let i = 0; i < A.length - 1; i++) push(A[i], B[0])
      for (let i = 0; i < B.length - 1; i++) push(A[A.length - 1], B[i])
      for (let i = A.length - 1; i > 0; i--) push(A[i], B[B.length - 1])
      for (let i = B.length - 1; i > 0; i--) push(A[0], B[i])
      const cord = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path, true, 'catmullrom', 0.4), path.length, 3.2, 4, true), material)
      const uv = cord.geometry.attributes.uv as THREE.BufferAttribute
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 0.02)
      cord.castShadow = false
      cord.receiveShadow = true
      mesh.add(cord)
    }
  return place(mesh, pos, o)
}

/**
 * Two sheets of cloth sewn together and stuffed: bed pillow, throw cushion, floor cushion. Fat in the middle,
 * drawn in along the sides with the corners sticking out, puckered at the seam. Lies flat (thin along Y).
 */
export function pillow(w: number, h: number, d: number, material: THREE.Material, pos: Vec = [0, 0, 0], o: MeshOpts & { draw?: number; plump?: number } = {}) {
  const draw = o.draw ?? 0.05
  const seed = seedOf(w, h, d, ...pos)
  const nx = Math.max(12, Math.min(22, Math.round(w / 32)))
  const nz = Math.max(12, Math.min(22, Math.round(d / 32)))
  const g = new THREE.Group()
  for (const side of [1, -1]) {
    // Stations bunch up towards the seam, where the cloth curves most.
    const s = (k: number, n: number) => Math.sin(((k / n) * 2 - 1) * (Math.PI / 2))
    const geo = sheet(nz, nx, (i, j) => {
      const u = s(side > 0 ? j : nx - j, nx)
      const v = s(i, nz)
      const eu = 1 - u * u
      const ev = 1 - v * v
      const fat = Math.pow(eu * ev, o.plump ?? 0.42)
      const x = u * (w / 2) * (1 - draw * ev)
      const z = v * (d / 2) * (1 - draw * eu)
      // Puckers run in from the seam and fade towards the middle.
      const rim = Math.exp(-Math.min(eu, ev) * 7) * Math.min(1, Math.min(eu, ev) * 30)
      const pucker = rim * (eu < ev ? Math.sin(z / 13 + seed) + Math.sin(z / 21 + seed * 2) : Math.sin(x / 13 + seed) + Math.sin(x / 21 + seed * 2)) * Math.min(2.2, h * 0.014)
      // Both sheets pucker the same way, so the seam between them stays closed.
      const y = side * (h / 2) * fat * (0.94 + 0.06 * uneven(x, 0, z, 300, seed + side)) + pucker
      return { p: new THREE.Vector3(x, y, z), u: x, v: z }
    })
    const m = new THREE.Mesh(geo, material)
    m.castShadow = o.castShadow ?? true
    m.receiveShadow = true
    g.add(m)
  }
  g.position.set(...pos)
  if (o.rot) g.rotation.set(...o.rot)
  return g
}

export interface DuvetOpts {
  /** Size of what it lies on. */
  width: number
  /** Length of the duvet on top, from the head edge to the foot of the mattress. */
  length: number
  /** Loft above the mattress. */
  loft: number
  /** How far it hangs down at the sides and the foot. */
  drop: number
  /** How far the hanging part stands off the sides, and the foot. */
  side: number
  foot: number
  /** Width of the band folded back at the head end (0 = none). */
  fold: number
}

/**
 * A duvet laid over a bed: quilted into soft squares, falling over the sides and the foot in shallow folds.
 * Origin: middle of the bed top across, the foot end of the mattress along (+Z out), y = 0 at the mattress top.
 */
export function duvet(q: DuvetOpts, material: THREE.Material, back: THREE.Material) {
  const { width: w, length: L, loft, drop, side, foot } = q
  const seed = seedOf(w, L, drop)
  const R = 48
  const a = w / 2 + side - R // where the cloth starts to bend down
  const hang = (Math.PI / 2) * R + drop + loft - R
  const zEnd = foot - Math.min(R, 48)
  /** Cloth point: `s` across from the middle, `t` along from the head edge; `lift` above the duvet itself. */
  const cloth = (s: number, t: number, lift: number) => {
    const ox = Math.max(0, Math.abs(s) - a)
    const flatL = L + zEnd
    const oz = Math.max(0, t - flatL)
    const o = Math.min(Math.hypot(ox, oz), hang)
    const dx = o ? (ox / Math.hypot(ox, oz)) * Math.sign(s) : 0
    const dz = o ? oz / Math.hypot(ox, oz) : 0
    const ang = Math.min(o / R, Math.PI / 2)
    const down = R * (1 - Math.cos(ang)) + Math.max(0, o - (R * Math.PI) / 2)
    const out = R * Math.sin(ang)
    // Folds of the hanging cloth: they open towards the hem and only ever pull it inwards.
    const k = Math.max(0, (o - R) / Math.max(1, hang - R))
    const along = Math.abs(dx) * t + dz * s
    const fold = -6 * k * (1 + Math.sin(along / 42 + 1.6 * Math.sin(along / 83 + seed) + seed))
    // Stitched squares: each puffs up between the seams.
    const top = Math.cos(ang)
    const puff = Math.pow(Math.abs(Math.sin((s / 300) * Math.PI + Math.PI / 2) * Math.sin((t / 290) * Math.PI)), 0.45)
    const y = loft - 20 + 19 * puff * top + 5 * uneven(s, 0, t, 520, seed) * top - 3 * top
    return new THREE.Vector3(Math.sign(s) * Math.min(Math.abs(s), a) + dx * (out + fold + lift * Math.sin(ang)), y - down + lift * top, Math.min(t, flatL) - L + dz * (out + fold + lift * Math.sin(ang)))
  }
  const g = new THREE.Group()
  const S = a + hang
  const T = L + zEnd + hang
  const ns = Math.round((S * 2) / 42)
  const nt = Math.round(T / 42)
  // The last station on every edge turns under, which gives the hem its thickness.
  const main = sheet(nt + 1, ns + 2, (i, j) => {
    const under = j === 0 || j === ns + 2 || i === nt + 1
    const s = -S + (2 * S * Math.max(0, Math.min(ns, j - 1))) / ns
    const t = (T * Math.min(nt, i)) / nt
    const p = cloth(s, t, 0)
    if (i === 0) p.y -= 24 // the head edge closes down to the mattress
    if (under) {
      const n = Math.hypot(p.x, p.z + L / 2) || 1
      p.x -= (p.x / n) * 22 * (j === 0 || j === ns + 2 ? 1 : 0.4)
      p.z -= i === nt + 1 ? 22 : 0
      p.y += 6
    }
    return { p, u: t, v: s }
  })
  g.add(new THREE.Mesh(main, material))
  if (q.fold) {
    // The folded-back band shows the other side of the cover: a flat roll lying over the head edge.
    const n = 14
    const band = sheet(n, ns, (i, j) => {
      const s = -S + (2 * S * j) / ns
      const c = i / n
      const t = -10 + q.fold * c
      const lift = 30 * Math.pow(1 - Math.pow(Math.abs(c * 2 - 1), 3.2), 0.5) * (1 + 0.12 * uneven(s, 0, t, 210, seed + 3)) - 3
      const p = cloth(s, Math.max(0, t), lift)
      if (t < 0) p.z += t
      if (i === 0) p.y -= 30
      return { p, u: s, v: t }
    })
    g.add(new THREE.Mesh(band, back))
  }
  g.traverse((m) => {
    m.castShadow = true
    m.receiveShadow = true
  })
  return g
}

/** A round stuffed cushion or seat: rounded rim, swollen middle, optionally drawn in by a button. `pos` is the centre. */
export function roundCushion(r: number, h: number, material: THREE.Material, pos: Vec = [0, 0, 0], o: MeshOpts & { radius?: number; crown?: number; button?: boolean; flatBottom?: boolean } = {}) {
  const crown = o.crown ?? h * 0.14
  const rim = Math.min(o.radius ?? 28, h / 2 - 1, r / 2)
  const top = h / 2 - crown
  const profile: [number, number][] = []
  const face = (sign: number, c: number) => {
    const out: [number, number][] = []
    for (let k = 0; k <= 10; k++) {
      const x = (r - rim) * (k / 10)
      const dent = o.button && sign > 0 ? crown * 1.5 * Math.exp(-((x / (r * 0.13)) ** 2)) : 0
      out.push([Math.max(0.01, x), sign * (h / 2 - crown + c * Math.pow(1 - (k / 10) ** 2, 0.7)) - dent])
    }
    return out
  }
  const under = face(-1, o.flatBottom ? 0 : crown)
  if (o.flatBottom) for (const q of under) q[1] = -h / 2
  profile.push(...under)
  const low = o.flatBottom ? -h / 2 : -top
  for (let k = 1; k <= 5; k++) profile.push([r - rim + rim * Math.sin((k / 5) * (Math.PI / 2)), low + rim * (1 - Math.cos((k / 5) * (Math.PI / 2)))])
  for (let k = 0; k <= 5; k++) profile.push([r - rim + rim * Math.cos((k / 5) * (Math.PI / 2)), top - rim + rim * Math.sin((k / 5) * (Math.PI / 2))])
  profile.push(...face(1, crown).reverse().slice(1))
  const geo = new THREE.LatheGeometry(
    profile.map(([x, y]) => new THREE.Vector2(x, y)),
    40,
  )
  // Cloth is cut flat, not wound around: project the weave from above on the faces, around the rim on the side.
  const p = geo.attributes.position as THREE.BufferAttribute
  const n = geo.attributes.normal as THREE.BufferAttribute
  const uv = geo.attributes.uv as THREE.BufferAttribute
  const side = Math.abs(h) > r * 0.6
  for (let i = 0; i < uv.count; i++) {
    if (side && Math.abs(n.getY(i)) < 0.5) uv.setXY(i, uv.getX(i) * Math.PI * 2 * r * 0.001, p.getY(i) * 0.001)
    else uv.setXY(i, p.getX(i) * 0.001, p.getZ(i) * 0.001)
  }
  return place(new THREE.Mesh(geo, material), pos, o)
}

/**
 * A curtain, w wide and h high, hanging in the XY plane around its centre. Pleats are pinched evenly at the top and
 * wander as they fall, so no two are alike; `depth` is how far they reach to the front and back.
 */
export function drapery(w: number, h: number, folds: number, depth: number, material: THREE.Material) {
  const seed = seedOf(w, h, folds)
  const nx = Math.min(260, Math.max(24, Math.round(folds * 12)))
  const ny = 10
  const cloth = Math.hypot(w, folds * depth * 3) // width of the cloth if it were pulled flat
  const geo = sheet(nx, ny, (i, j) => {
    const s = i / nx
    const v = j / ny
    const down = 1 - v // 0 at the rail, 1 at the hem
    const ends = Math.min(1, Math.min(s, 1 - s) * folds * 1.5)
    const t = s * folds * Math.PI * 2 + ends * down * (0.55 * Math.sin(s * folds * 1.9 + seed) + 0.3 * Math.sin(s * folds * 4.3 + down * 2 + seed * 2))
    const size = 0.72 + 0.28 * down * Math.sin(s * folds * 2.7 + seed * 3) - 0.14 * (1 - down) ** 6
    // Full, round folds: the cloth bulges past its own neck.
    const x = (s - 0.5) * w + Math.sin(t * 2) * Math.min(depth * 0.3, (w / folds) * 0.09) * ends
    return { p: new THREE.Vector3(x, (v - 0.5) * h, Math.sin(t) * depth * size), u: s * cloth, v: v * h }
  })
  return place(new THREE.Mesh(geo, material), [0, 0, 0], {})
}


type P2 = [number, number]

export type GarmentKind = 'tee' | 'long' | 'shirt' | 'hoodie' | 'coat'

/** Patterns: half width at the shoulder, below the arm and at the hem, body length, sleeve length, thickness (mm). */
const PATTERNS: Record<GarmentKind, { shoulder: number; chest: number; hem: number; length: number; sleeve: number; cuff: number; thick: number }> = {
  tee: { shoulder: 215, chest: 222, hem: 226, length: 660, sleeve: 190, cuff: 88, thick: 46 },
  long: { shoulder: 210, chest: 212, hem: 214, length: 680, sleeve: 570, cuff: 48, thick: 54 },
  shirt: { shoulder: 212, chest: 216, hem: 218, length: 740, sleeve: 580, cuff: 54, thick: 54 },
  hoodie: { shoulder: 218, chest: 220, hem: 208, length: 660, sleeve: 570, cuff: 48, thick: 84 },
  coat: { shoulder: 222, chest: 226, hem: 250, length: 960, sleeve: 610, cuff: 70, thick: 96 },
}

/**
 * A garment on a hanger. The whole outline, sleeves included, is one pattern that is puffed up by its distance to
 * the edge, so the sleeves are part of the same cloth as the body and exactly as thick. The shoulders run along Z,
 * the cloth falls along -Y from the neck at y = 0, the front faces +X. `scale` lengthens or shortens it a little.
 */
export function garment(kind: GarmentKind, material: THREE.Material, trim: THREE.Material, seed: number, scale = 1) {
  const q = PATTERNS[kind]
  const L = q.length * scale
  const slope = 74
  const neck = 72
  const under = -(slope + (q.sleeve > 300 ? 175 : 165)) // the armpit
  // The body's side edge: shoulder tip, armpit (cut in a little), hem.
  const side = (y: number) => {
    if (y > -slope) return neck + (q.shoulder - neck) * Math.pow(Math.max(0, -y) / slope, 0.8)
    if (y > under) return q.shoulder - 14 * Math.sin((Math.min(1, (y + slope) / (under + slope)) * Math.PI) / 2)
    return q.chest - 14 + (q.hem - q.chest + 14) * Math.pow((y - under) / (-L - under), 0.8)
  }
  // Sleeve edges from the armhole to the cuff: they leave the shoulder outwards and turn down.
  const long = q.sleeve > 300
  const outer = (k: number): P2 => {
    const a = long ? 1.36 : 0.72 // how far down it turns
    const t = Math.min(1, k * (long ? 4 : 1.6))
    const bend = a * t
    return [q.shoulder + (long ? 40 : 128) * Math.sin(Math.min(1, k * (long ? 3 : 1)) * 1.45), -slope - q.sleeve * scale * k * Math.sin(long ? Math.max(0.75, bend) : 0.95)]
  }
  const inner = (k: number): P2 => {
    const [oz, oy] = outer(1)
    // The cuff lies square to the sleeve.
    const end: P2 = long ? [oz - q.cuff * 1.05, oy + 6] : [oz - q.cuff * 1.15, oy - 40]
    const start: P2 = [side(under), under]
    const s = Math.pow(k, long ? 1.4 : 1)
    // Never crosses the body it hangs beside.
    const y = start[1] + (end[1] - start[1]) * k
    return [Math.max(side(Math.max(y, -L)) + 1, start[0] + (end[0] - start[0]) * s), y]
  }
  // Outline without the openings (neck, cuffs, hem), for one half; the other is its mirror image.
  const edges: [P2, P2][] = []
  const line = (f: (k: number) => P2, n: number) => {
    for (let i = 0; i < n; i++) edges.push([f(i / n), f((i + 1) / n)])
  }
  line((k) => [side(-slope * k), -slope * k], 4)
  line(outer, 8)
  line(inner, 8)
  line((k) => [side(under + (-L - under) * k), under + (-L - under) * k], 5)
  const dist = (z: number, y: number) => {
    let best = Infinity
    for (const [a, b] of edges) {
      const dx = b[0] - a[0]
      const dy = b[1] - a[1]
      const t = Math.max(0, Math.min(1, ((z - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)))
      best = Math.min(best, (z - a[0] - dx * t) ** 2 + (y - a[1] - dy * t) ** 2)
    }
    return Math.sqrt(best)
  }
  const R = 58
  const half = q.thick / 2
  const surface = (z: number, y: number, face: number, lift = 0) => {
    const az = Math.abs(z)
    const d = Math.min(1, dist(az, y) / R)
    const down = Math.min(1, -y / L)
    // Folds run down from the shoulders and open towards the hem; both faces move together.
    const w = Math.sin(z / 34 + seed + 1.5 * Math.sin(z / 71 + y / 260 + seed * 2))
    const t = half * Math.sqrt(1 - (1 - d) ** 2) * (0.8 + 0.2 * down + 0.16 * down * Math.sin(z / 27 + seed * 3 + y / 190))
    return new THREE.Vector3(face * (t + lift) + 9 * down * w * d, y + (y < -L + 1 ? 7 * Math.sin(z / 60 + seed) : 0), z)
  }
  const g = new THREE.Group()
  /** Where a hanger's ends reach: across, and down from the neck. */
  g.userData.hang = [q.shoulder - 13, -slope * Math.pow((q.shoulder - 13 - neck) / (q.shoulder - neck), 1.25) - 10]
  const add = (geo: THREE.BufferGeometry, m = material) => g.add(place(new THREE.Mesh(geo, m), [0, 0, 0], {}))
  // Rows of the body; the first ones down to the armpit are shared with the sleeves' first line.
  const arm = [0, 0.2, 0.45, 0.72, 1].map((k) => -slope + (under + slope) * k)
  const rows = [0, -8, -24, -48, ...arm, ...[0.12, 0.3, 0.5, 0.72, 1].map((k) => under + (-L - under) * k)]
  const cols = 16
  const across = (j: number) => {
    const u = (j / cols) * 2 - 1
    return Math.sign(u) * (1 - Math.pow(1 - Math.abs(u), 1.35)) // closer together at the sides, where it curves
  }
  for (const face of [1, -1]) {
    add(
      sheet(rows.length - 1, cols, (i, j) => {
        const y = rows[i]
        const z = across(face > 0 ? j : cols - j) * side(y)
        const p = surface(z, y, face)
        // The neckline: open, and cut lower at the front.
        if (i < 4) p.y -= (face > 0 ? 58 : 14) * Math.max(0, 1 - (z / neck) ** 2) * (1 - i / 4)
        return { p, u: z, v: y }
      }),
    )
    for (const s of [-1, 1])
      add(
        sheet(9, 7, (i, j) => {
          const k = i / 9
          const jj = s * face > 0 ? 7 - j : j
          const c = jj / 7
          const a = outer(k)
          const b = inner(k)
          // At the armhole the sleeve runs along the body's own edge.
          const az = i === 0 ? side(-slope + (under + slope) * c) : a[0] + (b[0] - a[0]) * c
          const ay = i === 0 ? -slope + (under + slope) * c : a[1] + (b[1] - a[1]) * c
          return { p: surface(s * az, ay, face), u: ay, v: az }
        }),
      )
  }
  // A strip sewn on the front, following the cloth.
  const strip = (z0: number, z1: number, y0: number, y1: number, lift: number, m: THREE.Material) =>
    add(
      sheet(10, 3, (i, j) => {
        const y = y0 + ((y1 - y0) * i) / 10
        const z = z0 + ((z1 - z0) * j) / 3
        return { p: surface(z, y, 1, j === 0 || j === 3 ? 0.4 : lift), u: z, v: y }
      }),
      m,
    )
  const collar = (r: number, h: number, m: THREE.Material) =>
    add(
      sheet(4, 24, (i, j) => {
        const a = (j / 24) * Math.PI * 2
        const k = i / 4
        // Stands up from the neckline and folds back over itself.
        const out = r + 9 * Math.sin(k * Math.PI) + 10 * k
        const y = h * Math.sin(k * 2.4) - 8 - 42 * Math.max(0, Math.cos(a)) * (1 - 0.35 * k)
        return { p: new THREE.Vector3(Math.cos(a) * out * 0.42, y, Math.sin(a) * out), u: a * r, v: k * h * 2 }
      }),
      m,
    )
  if (kind === 'tee' || kind === 'long') collar(neck - 4, 12, material)
  if (kind === 'shirt' || kind === 'coat') {
    collar(neck - 6, kind === 'coat' ? 46 : 34, material)
    strip(-15, 15, -62, -L + 4, 2.2, material)
    for (let y = -90; y > -L + 60; y -= kind === 'coat' ? 150 : 95) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(kind === 'coat' ? 10 : 5.5, kind === 'coat' ? 10 : 5.5, 3, 10), trim)
      b.rotation.z = Math.PI / 2
      b.position.copy(surface(0, y, 1, 3))
      g.add(b)
    }
  }
  if (kind === 'hoodie') {
    // The hood lies on the back in a soft roll; a kangaroo pocket at the front.
    const hood = upholstered(74, 150, 235, material, [-46, -66, 0], { radius: 34, crown: 6, bulge: 10, slack: 10 })
    g.add(hood)
    collar(neck, 30, material)
    strip(-120, 120, -L * 0.62, -L * 0.88, 5, material)
  }
  return g
}

/**
 * A cloth hung over a horizontal bar that runs along X (towels, folded trousers): it falls `front` mm on the +Z
 * side and `back` mm behind. `t` is the thickness of the folded cloth, `r` the radius of the bar at the origin.
 */
export function hungCloth(w: number, front: number, back: number, material: THREE.Material, o: { t?: number; r?: number; wave?: number; seed?: number } = {}) {
  const t = o.t ?? 12
  const r = (o.r ?? 10) + 0.4
  const wave = o.wave ?? 7
  const seed = o.seed ?? seedOf(w, front, back)
  // Path of the cloth's middle: up the back, over the bar, down the front.
  const R = r + t / 2
  const path: { z: number; y: number; nz: number; ny: number; s: number }[] = []
  for (const k of [1, 0.75, 0.5, 0.25]) path.push({ z: -R, y: -back * k, nz: -1, ny: 0, s: -back * k })
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI - (i / 8) * Math.PI
    path.push({ z: Math.cos(a) * R, y: Math.sin(a) * R, nz: Math.cos(a), ny: Math.sin(a), s: (i / 8) * Math.PI * R })
  }
  for (const k of [0.25, 0.5, 0.75, 1]) path.push({ z: R, y: -front * k, nz: 1, ny: 0, s: Math.PI * R + front * k })
  // Around the section: outside from back to front, round the front hem, back inside, round the back hem.
  const ring: [number, number][] = []
  path.forEach((_, i) => ring.push([i, 0.5]))
  ring.push([path.length - 1, 0])
  for (let i = path.length - 1; i >= 0; i--) ring.push([i, -0.5])
  ring.push([0, 0], [0, 0.5])
  const nx = Math.max(8, Math.round(w / 32))
  const geo = sheet(nx + 2, ring.length - 1, (ii, j) => {
    const i = Math.max(0, Math.min(nx, ii - 1))
    const [pi, side] = ring[j]
    const q = path[pi]
    const x = (i / nx - 0.5) * w
    const down = Math.min(1, Math.max(0, -q.y) / Math.max(front, back))
    // The outermost stations close the edge; elsewhere it rounds off towards it.
    const end = ii === 0 || ii === nx + 2 ? 0 : i === 0 || i === nx ? 0.72 : 1
    const fold = wave * down * (Math.sin(x / 47 + seed + 1.2 * Math.sin(x / 90 + seed)) + 1) * 0.5
    const hem = Math.abs(side) < 0.1 ? t * 0.4 : 0
    const th = side * t * end * (1 + 0.12 * uneven(x, q.y, 0, 150, seed))
    const drop = pi === 0 || pi === path.length - 1 ? 5 * Math.sin(x / 80 + seed) : 0
    return { p: new THREE.Vector3(x * (1 - 0.03 * down), q.y + q.ny * th - hem + drop, q.z + q.nz * (th + fold)), u: x, v: q.s }
  })
  return place(new THREE.Mesh(geo, material), [0, 0, 0], {})
}

/** A small flat piece of cloth cut to an outline (socks, a face towel): centred across, its top at y = 0, facing +Z. */
export function cutCloth(shape: THREE.Shape, t: number, material: THREE.Material) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth: t * 0.2, bevelEnabled: true, bevelSize: t * 0.4, bevelThickness: t * 0.4, bevelSegments: 2, curveSegments: 6 })
  geo.translate(0, 0, -t * 0.1)
  const uv = geo.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.001, uv.getY(i) * 0.001)
  return place(new THREE.Mesh(geo, material), [0, 0, 0], {})
}

/** A sock hanging by its cuff from y = 0. */
export function sock(material: THREE.Material) {
  const s = new THREE.Shape()
  s.moveTo(-38, 0)
  s.lineTo(38, 0)
  s.lineTo(36, -120)
  s.quadraticCurveTo(40, -150, 78, -172)
  s.quadraticCurveTo(104, -196, 78, -214)
  s.quadraticCurveTo(20, -226, -28, -206)
  s.quadraticCurveTo(-46, -190, -36, -130)
  s.closePath()
  return cutCloth(s, 12, material)
}

/**
 * A quilt over a low table (kotatsu). It is squeezed between frame and board, swells out over the edge, falls, and
 * lies out on the floor with a thick, rounded hem; the spare cloth at the corners gathers in soft cones. The quilt is
 * stitched in squares of about `cell` mm. Centred on the origin; it reaches `skirt` mm beyond the w × d board.
 */
export function tableQuilt(w: number, d: number, top: number, skirt: number, round: boolean, material: THREE.Material, lining: THREE.Material) {
  const seed = seedOf(w, d, top)
  const loft = 30
  // Section: how far out and how high the outer face is, from under the board to the hem.
  const lie = Math.min(skirt * 0.45, 170) // the part lying on the floor
  const land = skirt - lie
  const curve = new THREE.CatmullRomCurve3(
    (
      [
        [-60, top],
        [-4, top],
        [22, top + 6],
        [46, top - 14],
        [58 + (land - 58) * 0.16, top - (top - loft) * 0.24],
        [58 + (land - 58) * 0.42, top - (top - loft) * 0.56],
        [58 + (land - 58) * 0.74, loft + (top - loft) * 0.15],
        [land + 20, loft + 5],
        [land + lie * 0.6, loft],
        [skirt - 14, loft - 2],
      ] as P2[]
    ).map(([x, y]) => new THREE.Vector3(x, y, 0)),
    false,
    'catmullrom',
    0.5,
  )
  const rings = 34
  const pts = curve.getSpacedPoints(rings)
  const run = curve.getLength()
  // Stations around the board: along its sides, and fanning out at each corner.
  const around: { x: number; z: number; nx: number; nz: number; s: number; corner: number }[] = []
  if (round) {
    const n = 112
    for (let j = 0; j <= n; j++) {
      const a = (j / n) * Math.PI * 2
      around.push({ x: (Math.cos(a) * w) / 2, z: (Math.sin(a) * d) / 2, nx: Math.cos(a), nz: Math.sin(a), s: (j / n) * Math.PI * (w + d) * 0.5, corner: 0 })
    }
  } else {
    const c = 10 // corner radius of the board
    const fan = 14
    let s = 0
    const sides: [number, number, number][] = [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]
    for (const [sx, sz, q] of sides) {
      const cx = sx * (w / 2 - c)
      const cz = sz * (d / 2 - c)
      for (let k = 0; k <= fan; k++) {
        const a = ((q + k / fan) * Math.PI) / 2
        around.push({ x: cx + Math.cos(a) * c, z: cz + Math.sin(a) * c, nx: Math.cos(a), nz: Math.sin(a), s: s + (k / fan) * 260, corner: Math.sin((k / fan) * Math.PI) })
      }
      s += 260
      const len = q % 2 === 0 ? w - 2 * c : d - 2 * c
      const n = Math.max(6, Math.round(len / 50))
      for (let k = 1; k < n; k++) {
        const a = ((q + 1) * Math.PI) / 2
        const p = around[around.length - 1]
        const step = len / n
        around.push({ x: p.x - Math.sin(a) * step, z: p.z + Math.cos(a) * step, nx: Math.cos(a), nz: Math.sin(a), s: s + step * k, corner: 0 })
      }
      s += len
    }
    around.push({ ...around[0], s })
  }
  // Everything that varies around the quilt repeats a whole number of times, so the two ends meet.
  const total = around[around.length - 1].s
  const turn = (n: number) => (Math.PI * 2 * n) / total
  const cell = total / Math.round(total / 175)
  const print = total / 350
  const uScale = (Math.round(print) * 350) / total
  const slow = Math.max(2, Math.round(total / 820))
  const point = (q: (typeof around)[number], i: number) => {
    const c = pts[Math.min(rings, i)]
    const k = Math.min(1, i / rings)
    let out = c.x
    let y = c.y
    const past = Math.max(0, out) / skirt
    // Stitched squares puff up between the seams.
    const puff = 13 * Math.pow(Math.abs(Math.sin((q.s / cell) * Math.PI) * Math.sin(((k * run) / 175) * Math.PI)), 0.5) * Math.min(1, past * 6)
    // Folds: gathered at the corners, a slow wave along the sides.
    const wave = Math.sin(q.s * turn(slow * 3) + 1.3 * Math.sin(q.s * turn(slow)) + seed)
    const f = q.corner * Math.sin(q.s / 21 + seed) * 14 + (1 - q.corner) * 9 * wave
    const fall = Math.sin(Math.min(1, past / 0.8) * Math.PI)
    const falling = Math.min(1, Math.max(0, (y - loft) / 40))
    out += f * fall * (0.4 + 0.6 * falling) + falling * puff - past * 8 * (1 + Math.sin(q.s * turn(slow * 2) + seed))
    y += puff * (falling * 0.3 + (1 - falling) * past)
    if (i > rings) {
      // The hem: rounded over and back under itself, down to the floor.
      const e = ((i - rings) / 4) * Math.PI
      const h = y
      out += 13 * Math.sin(e)
      y = h * 0.5 * (1 + Math.cos(e)) + 0.5
    }
    return new THREE.Vector3(q.x + q.nx * out, y, q.z + q.nz * out)
  }
  const main = sheet(rings, around.length - 1, (i, j) => ({ p: point(around[j], i), u: around[j].s * uScale, v: (i / rings) * run }))
  // The other side of the quilt shows as a bound edge along the hem.
  const hem = sheet(4, around.length - 1, (i, j) => ({ p: point(around[j], rings + i), u: around[j].s, v: i * 12 }))
  const g = new THREE.Group()
  g.add(new THREE.Mesh(main, material), new THREE.Mesh(hem, lining))
  g.traverse((o) => {
    o.castShadow = true
    o.receiveShadow = true
  })
  return g
}

/** A smooth-shaded unit ball, joined up once and cloned for every heap. */
let ball: THREE.BufferGeometry | undefined

/** A dropped piece of clothing: a soft heap with folds running over it, about `d` across and `h` high. Origin: its middle. */
export function crumpled(d: number, h: number, material: THREE.Material, seed: number) {
  if (!ball) {
    const raw = new THREE.IcosahedronGeometry(1, 6)
    raw.deleteAttribute('normal')
    raw.deleteAttribute('uv')
    ball = mergeVertices(raw, 0.001)
    ball.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(ball.attributes.position.count * 2), 2))
  }
  const geo = ball.clone()
  const pos = geo.attributes.position as THREE.BufferAttribute
  const uv = geo.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    // Two sets of sharp-crested folds crossing over a lumpy blob.
    const a = 1 - Math.abs(Math.sin(x * 3.1 + 1.7 * Math.sin(z * 2.3 + seed) + seed * 2.1))
    const b = 1 - Math.abs(Math.sin(z * 3.7 + 1.4 * Math.sin(x * 2.6 - seed) + y * 1.5 + seed))
    const k = 0.8 + 0.12 * a * a + 0.12 * b * b + 0.13 * Math.sin(Math.atan2(z, x) * 3 + seed)
    pos.setXYZ(i, (x * k * d) / 2, (y * (k + 0.1 * a) * h) / 2, (z * k * d) / 2)
    uv.setXY(i, x * d * 0.0005, z * d * 0.0005)
  }
  geo.computeVertexNormals()
  return place(new THREE.Mesh(geo, material), [0, 0, 0], {})
}
