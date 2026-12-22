import * as THREE from 'three'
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

/**
 * A garment on a hanger, seen from the side it hangs: the shoulders run along Z, the cloth falls along -Y from the
 * neck at y = 0. `thick` is its depth along X.
 */
export function garment(o: { width: number; length: number; thick: number; sleeve: number; cuff: number }, material: THREE.Material, seed: number) {
  const { width: w, length: L, thick, sleeve } = o
  const g = new THREE.Group()
  const slope = 62 // the shoulders drop this much from neck to sleeve
  const around = 36
  const rows = 14
  // Body: an oval that opens from the neck to the shoulders, then falls in folds that grow towards the hem.
  const body = sheet(rows, around, (i, j) => {
    const k = i < 5 ? (i / 5) * 0.16 : 0.16 + ((i - 5) / (rows - 5)) * 0.84
    const y = -k * L
    const sh = Math.min(1, -y / slope)
    const hz = 62 + (w / 2 - 62) * Math.pow(sh, 0.75) * (1 - 0.05 * Math.sin(Math.min(1, k * 1.3) * Math.PI))
    const hx = (thick / 2) * (0.42 + 0.58 * Math.sin(Math.min(1, k * 4) * (Math.PI / 2)))
    const a = (j / around) * Math.PI * 2
    const fold = 1 + 0.3 * k * Math.sin(a * 7 + seed + 1.2 * Math.sin(a * 2 + seed))
    const c = Math.cos(a)
    const s = Math.sin(a)
    return { p: new THREE.Vector3(Math.sign(c) * Math.pow(Math.abs(c), 0.7) * hx * fold, y + 8 * k * Math.sin(a * 3 + seed), s * hz), u: (a / Math.PI) * w, v: y }
  })
  g.add(new THREE.Mesh(body, material))
  // Sleeves start on the shoulder and hang against the sides.
  for (const side of [-1, 1]) {
    const n = 8
    const geo = sheet(n, 14, (i, j) => {
      const k = i / n
      const a = (j / 14) * Math.PI * 2
      const spread = o.cuff + (sleeve < 250 ? 52 : 40) * (1 - k * 0.45)
      const cz = side * (w / 2 - 26 + (sleeve < 250 ? 70 : 24) * Math.sin(k * 1.4))
      const y = -slope * 0.55 - k * sleeve
      const wrinkle = 1 + 0.08 * Math.sin(k * 17 + a * 2 + seed)
      return { p: new THREE.Vector3(Math.cos(a) * thick * 0.4 * wrinkle, y + Math.sin(a) * side * (i === 0 ? 26 : 6), cz + Math.sin(a) * spread * 0.62 * wrinkle), u: (a / 6.283) * spread * 4, v: k * sleeve }
    })
    g.add(new THREE.Mesh(geo, material))
  }
  g.traverse((m) => {
    m.castShadow = true
    m.receiveShadow = true
  })
  return g
}

/**
 * A quilt over a low table (kotatsu): flat under the board, falling over its edge and spreading onto the floor in
 * folds, stitched in rows. Centred on the origin; the outline at the hem is (w + 2·skirt) × (d + 2·skirt).
 */
export function tableQuilt(w: number, d: number, top: number, skirt: number, round: boolean, material: THREE.Material) {
  const seed = seedOf(w, d, top)
  const around = 120
  const rings = 26
  const loft = 26
  // Outline of the quilt `out` mm beyond the board: the board's own shape, its corners rounding off as it falls.
  const outline = (a: number, out: number) => {
    const c = Math.cos(a)
    const s = Math.sin(a)
    const hw = w / 2 + out
    const hd = d / 2 + out
    if (round) return [c * hw, s * hd]
    const e = 2 / (9 - 5 * Math.min(1, Math.max(0, out) / skirt))
    return [Math.sign(c) * Math.pow(Math.abs(c), e) * hw, Math.sign(s) * Math.pow(Math.abs(s), e) * hd]
  }
  const run = Math.hypot(skirt, top)
  const geo = sheet(rings, around, (i, j) => {
    const a = (j / around) * Math.PI * 2
    const fold = Math.sin(a * 11 + seed + 1.3 * Math.sin(a * 3 + seed)) + 0.5 * Math.sin(a * 19 + seed * 2)
    if (i < 4) {
      const [x, z] = outline(a, 0)
      const k = i / 4
      return { p: new THREE.Vector3(x * k, top, z * k), u: x * k, v: z * k }
    }
    if (i > rings - 3) {
      // The hem turns under and meets the floor.
      const [x, z] = outline(a, skirt - 8 - 10 * (i - rings + 2))
      const y = i === rings ? 0 : loft * 0.45
      return { p: new THREE.Vector3(x * (1 + 0.006 * (fold - 1.5)), y, z * (1 + 0.006 * (fold - 1.5))), u: a * (w + d) * 0.5, v: run + (i - rings) * 10 }
    }
    const t = (i - 4) / (rings - 7)
    // Falls steeply from the edge, then lies out along the floor.
    const out = skirt * (0.1 * Math.sin(Math.min(1, t * 4) * (Math.PI / 2)) + 0.88 * Math.pow(t, 1.7))
    const y = loft + (top - loft) * (1 - Math.sin((Math.min(1, t * 1.12) * Math.PI) / 2) ** 1.35)
    const [x, z] = outline(a, out)
    const swell = 1 + 0.006 * (fold - 1.5) * t
    const puff = 7 * Math.abs(Math.sin(t * Math.PI * 4)) * (t > 0.05 ? 1 : 0) + 9 * fold * t * (1 - t)
    return { p: new THREE.Vector3(x * swell, y + puff * (t < 1 ? 1 : 0), z * swell), u: a * (w + d) * 0.5, v: t * run }
  })
  return place(new THREE.Mesh(geo, material), [0, 0, 0], {})
}
