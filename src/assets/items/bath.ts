import * as THREE from 'three'
import { mat } from '../../three/materials'
import { cyl, group, lathe, panelOn, tube, panel, merged, extrude, roundedRect, bentPanel, deg } from '../kit'
import { p } from '../params'
import { hollowBox, hollowCylinder, rod, mouldedBasin } from '../parts'
import { buildStorage } from '../storageKit'
import { hungCloth } from '../soft'
import { defineAsset } from '../types'

/** Bathroom fittings: bathtub, toilet, washbasin. Back against the wall (-Z), front +Z. */

const SANITARY = ['#f6f4ef', '#ffffff', '#efe6d6', '#e9d9d6', '#d9e4ea', '#2f2f31']

/** A deck-mounted single-lever tap, its spout pointing +Z. Origin: where it stands on the deck. */
function deckTap(m: THREE.Material) {
  return group(
    lathe([[0, 0], [29, 0], [29, 5], [23, 9], [21, 60], [22, 96], [24, 112], [21, 121], [0, 124]], m, [0, 0, 0], { segments: 28 }),
    tube([[0, 74, 8], [0, 98, 60], [0, 101, 105], [0, 86, 128]], 11, m, { segments: 26, tension: 0.5 }),
    cyl(12, 12, 8, mat('stainless', '#8e9196'), [0, 80, 130], { rot: [0.5, 0, 0], segments: 16 }),
    tube([[0, 118, 0], [0, 134, 20], [0, 146, 82]], 6.5, m, { segments: 14, tension: 0.4 }),
  )
}

/**
 * A wall-mounted thermostatic mixer: two elbows out of the wall, a horizontal body with a temperature dial on the left
 * and the spout / shower lever on the right, a swivel spout under it. Origin: on the wall, at the body's height.
 */
function wallMixer(m: THREE.Material) {
  const g = group()
  const grey = mat('plastic', '#4d5055', { roughness: 0.4 })
  const z = 58
  const along: { rot: [number, number, number] } = { rot: [0, 0, Math.PI / 2] }
  g.add(cyl(23, 23, 216, m, [0, 0, z], { ...along, segments: 28 }))
  for (const s of [-1, 1]) {
    // Wall flange, elbow and union nut.
    g.add(lathe([[0, 0], [33, 0], [33, 3], [18, 14], [0, 14]], m, [s * 75, 0, 0], { rot: [Math.PI / 2, 0, 0], segments: 28 }))
    g.add(cyl(12, 12, 40, m, [s * 75, 0, 24], { rot: [Math.PI / 2, 0, 0], segments: 16 }))
    g.add(cyl(19, 19, 12, m, [s * 75, 0, 31], { rot: [Math.PI / 2, 0, 0], segments: 6 }))
    // Handles, with a groove where they meet the body and a grip bar.
    g.add(cyl(21, 21, 8, grey, [s * 110, 0, z], { ...along, segments: 24 }))
    g.add(lathe([[0, 0], [27, 0], [28, 3], [27, 42], [23, 48], [0, 49]], m, [s * 113, 0, z], { rot: [0, 0, -s * Math.PI / 2], segments: 28 }))
    g.add(panel(34, 9, 30, m, [s * 138, 0, z + 28], { edge: 3 }))
    // Temperature marks: blue to red around the left dial.
    if (s < 0) ['#4f7fc4', '#8fa3b5', '#d8a24a', '#cf4a3f'].forEach((c, i) => {
      const a = 0.25 + i * 0.38
      g.add(cyl(2.6, 2.6, 1.6, mat('plastic', c), [-104, Math.sin(a) * 23.6, z + Math.cos(a) * 23.6], { rot: [Math.PI / 2 - a, 0, 0], segments: 10 }))
    })
  }
  // Swivel spout from under the body.
  g.add(cyl(16, 18, 20, m, [0, -26, z], { segments: 22 }))
  g.add(tube([[0, -30, z], [0, -42, z + 22], [0, -46, z + 95], [0, -52, z + 132], [0, -70, z + 140]], 11, m, { segments: 34, tension: 0.45 }))
  g.add(cyl(12.5, 12.5, 9, mat('stainless', '#8e9196'), [0, -72, z + 140], { segments: 18 }))
  return g
}

/** A coiled shower hose hanging in a U between two ends that both point straight down. */
function showerHose(a: [number, number, number], b: [number, number, number], length: number, m: THREE.Material) {
  const across = Math.max(40, Math.hypot(b[0] - a[0], b[2] - a[2]))
  const low = Math.max(-175, (a[1] + b[1] + across * 0.57 - length) / 2)
  const at = (t: number, y: number): THREE.Vector3 => new THREE.Vector3(a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t + 26 * Math.sin(t * Math.PI))
  const bend = Math.min(across * 0.6, 150)
  const pts = [at(0, a[1]), at(0.01, (a[1] + low + bend) / 2), at(0.05, low + bend * 0.75), at(0.22, low + bend * 0.16), at(0.42, low), at(0.68, low + bend * 0.2), at(0.92, low + bend), at(0.99, (b[1] + low + bend) / 2), at(1, b[1])]
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 300, 7, 8, false)
  // The coil: every other ring is a little thinner.
  const pos = geo.attributes.position as THREE.BufferAttribute
  const nor = geo.attributes.normal as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) if (Math.floor(i / 9) % 2) pos.setXYZ(i, pos.getX(i) - nor.getX(i) * 1.3, pos.getY(i) - nor.getY(i) * 1.3, pos.getZ(i) - nor.getZ(i) * 1.3)
  geo.computeVertexNormals()
  const mesh = new THREE.Mesh(geo, m)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

/** The dots of a spray plate, facing +Y before `rot`. */
function sprayHoles(r: number, step: number) {
  const m = mat('rubber', '#55585c')
  const dots: THREE.Mesh[] = []
  for (let q = 0; q <= r; q += step) {
    const n = q ? Math.round((2 * Math.PI * q) / step) : 1
    for (let k = 0; k < n; k++) dots.push(cyl(1.7, 1.7, 1.6, m, [Math.cos((k / n) * Math.PI * 2) * q, 0, Math.sin((k / n) * Math.PI * 2) * q], { segments: 6 }))
  }
  return merged(dots, m, { castShadow: false })
}

/**
 * A roll-up bath lid (シャッターふた): one unbroken ribbed sheet over the tub, or mostly rolled up at the left end.
 * Origin: on the rim, centred.
 */
function shutterLid(L: number, W: number, rolled: boolean) {
  const m = mat('plastic', '#dfe8ec', { roughness: 0.4 })
  const g = group()
  const pitch = 36
  const sheet = (len: number, x0: number) => {
    const s = new THREE.Shape()
    const n = Math.round(len / pitch)
    const step = len / n
    s.moveTo(x0, 0)
    s.lineTo(x0 + len, 0)
    for (let i = n; i > 0; i--) {
      const x = x0 + i * step
      s.lineTo(x, 8)
      s.bezierCurveTo(x - 3, 15, x - step + 3, 15, x - step, 8)
    }
    s.lineTo(x0, 0)
    // Extruded along Z, its outline in XY: closed on every side.
    return extrude(s, W, m, [0, 0.4, 0])
  }
  g.add(sheet(rolled ? 260 : L, -L / 2))
  if (rolled) {
    const R = 74
    const s = new THREE.Shape()
    for (let k = 0; k <= 156; k++) {
      const a = (k / 156) * Math.PI * 2
      const q = R - 4 * Math.pow(Math.abs(Math.sin(a * 6.5)), 6)
      if (k) s.lineTo(Math.cos(a) * q, Math.sin(a) * q)
      else s.moveTo(q, 0)
    }
    g.add(extrude(s, W, m, [-L / 2 + 260, R - 2, 0]))
    // The windings, seen at both ends.
    const spiral: [number, number, number][] = []
    for (let k = 0; k <= 60; k++) {
      const a = (k / 60) * Math.PI * 7
      spiral.push([Math.cos(a) * (8 + k), Math.sin(a) * (8 + k), 0])
    }
    for (const e of [-1, 1]) g.add(tube(spiral, 1.6, mat('plastic', '#8d9ba3', { roughness: 0.6 }), { segments: 150, tension: 0.5 }).translateX(-L / 2 + 260).translateY(R - 2).translateZ((e * W) / 2))
  }
  return g
}

export const bathtub = defineAsset({
  type: 'bathtub',
  label: '浴槽',
  category: 'bath',
  description: '浴室の浴槽（エプロン付き）。背面(-Z)を壁につける。中は空洞で、お湯を張った状態や、ふた（シャッター・組みふた）をした状態も表示できる。水栓とシャワーは別の「水栓・シャワー」を壁に付ける',
  placement: 'floor',
  surfaces: () => [],
  params: {
    length: p.mm('長さ', 1000, 1800, 1300, { hardMax: 2000, hint: 'ユニットバスなら 1116 → 1100、1216 → 1200、1418 → 1400 くらい' }),
    width: p.mm('幅（奥行き）', 650, 900, 750, { hardMax: 1000 }),
    height: p.mm('高さ', 400, 650, 550, { hardMax: 700, hint: 'またぎの高さ' }),
    water: p.bool('お湯を張る', false),
    lid: p.select('風呂ふた', { none: 'なし', roll: 'シャッターふた', rolled: 'シャッターふた（巻いてある）', panels: '組みふた', half: '組みふた（半分あける）' }, 'none'),
    color: p.color('色', '#f6f4ef', { swatches: SANITARY }),
  },
  presets: [
    { name: 'ユニットバス 1116', params: { length: 1100, width: 700, height: 550 } },
    { name: 'ゆったり 1418', params: { length: 1400, width: 800, water: true } },
    { name: 'ふたをした状態', params: { lid: 'roll' } },
  ],
  body: ({ length: L, width: W, height: H }) => ({ min: { x: -L / 2, y: 0, z: -W / 2 }, max: { x: L / 2, y: H, z: W / 2 } }),
  build({ length: L, width: W, height: H, water, lid, color }) {
    const g = group()
    const shell = mat('gloss', color, { roughness: 0.18 })
    const chrome = mat('chrome', '#d9dcdf', { roughness: 0.12 })
    // One moulded piece: a rim, a bowl with a leaning backrest at the right end, and an apron around it.
    const depth = H - 70
    const [hl, hw, slope] = [L / 2 - 80, W / 2 - 72, Math.min(190, L * 0.12)]
    g.add(mouldedBasin({ l: L, w: W, hl, hw, depth, r: 120, slope, taper: 45 }, shell, mat('gloss', color, { roughness: 0.12 })).translateY(H))
    for (const s of [-1, 1]) g.add(panelOn(24, H - 32, W - 24, shell, s * (L / 2 - 16), 0, 0, { edge: 6 }))
    g.add(panelOn(L - 24, H - 32, 20, shell, 0, 0, -W / 2 + 14, { edge: 4 }))
    // Apron: a front panel set back under the rim, with a pressed field and a shadow line along the floor.
    g.add(panelOn(L - 28, H - 62, 20, shell, 0, 28, W / 2 - 20, { edge: 5 }))
    g.add(panelOn(L - 150, H - 170, 5, shell, 0, 82, W / 2 - 9, { edge: 2.5 }))
    g.add(panelOn(L - 40, 30, 12, mat('matte', '#8f8a84'), 0, 0, W / 2 - 30))
    // Drain with its plug, and the push button on the rim.
    g.add(cyl(26, 26, 5, chrome, [-hl + 150, 74, 0], { segments: 24 }), cyl(14, 17, 7, mat('rubber', '#2a2a2a'), [-hl + 150, 79, 0], { segments: 20 }))
    g.add(cyl(17, 19, 7, chrome, [-hl + 40, H + 2, -W / 2 + 36], { segments: 24 }))
    // Circulation inlet (追い焚き) on the wall end.
    g.add(cyl(38, 40, 14, mat('plastic', '#dfe1e0'), [-hl + 42, 190, 0], { rot: [0, 0, Math.PI / 2], segments: 28 }))
    if (water) {
      const k = 0.26
      const surf = new THREE.Mesh(new THREE.ShapeGeometry(roundedRect(hl * 2 - 2 * 45 * k - slope * k, hw * 2 - 2 * 45 * k, 110), 8), mat('glass', '#bfe0e9', { opacity: 0.45 }))
      surf.rotation.x = -Math.PI / 2
      surf.position.set((-slope * k) / 2, H - depth * k, 0)
      surf.userData.noShadow = true
      g.add(surf)
    }
    if (lid === 'roll' || lid === 'rolled') g.add(shutterLid(L - 16, W - 24, lid === 'rolled').translateY(H))
    if (lid === 'panels' || lid === 'half') {
      // Insulated boards across the tub, with a finger notch each; half open = one board lifted onto the next.
      const lm = mat('plastic', '#eef1f2', { roughness: 0.45 })
      const trim = mat('plastic', '#a9b7bf', { roughness: 0.5 })
      const n = L > 1450 ? 3 : 2
      const bw = (L - 16) / n
      for (let i = 0; i < n; i++) {
        const moved = lid === 'half' && i === n - 1
        const x = -L / 2 + 8 + bw * ((moved ? i - 1 : i) + 0.5) + (moved ? 24 : 0)
        const y = H + (moved ? 25 : 0)
        g.add(panelOn(bw - 3, 24, W - 24, lm, x, y, 0, { edge: 8 }))
        for (const s of [-1, 1]) g.add(panelOn(bw - 40, 2, 9, trim, x, y + 23.2, s * (W / 2 - 60), { edge: 0.8 }))
        g.add(panelOn(110, 3, 26, trim, x, y + 23, W / 2 - 110, { edge: 1.2 }))
      }
    }
    return g
  },
})

export const toilet = defineAsset({
  type: 'toilet',
  label: 'トイレ',
  category: 'bath',
  description: '洋式トイレ。タンク付き・タンクレス、温水洗浄便座、フタの開け閉め。背面(-Z)を壁につける',
  placement: 'floor',
  surfaces: () => [],
  params: {
    tank: p.select('タンク', { tank: 'タンク付き', tankless: 'タンクレス' }, 'tank'),
    lid: p.select('フタ', { closed: '閉じる', open: '開ける', seatUp: '便座も上げる' }, 'closed'),
    washlet: p.bool('温水洗浄便座', true),
    color: p.color('色', '#f6f4ef', { swatches: SANITARY }),
  },
  presets: [
    { name: 'タンクレス', params: { tank: 'tankless' } },
    { name: 'フタを開けた状態', params: { lid: 'open' } },
  ],
  build({ tank, lid, washlet, color }) {
    const g = group()
    const china = mat('ceramic', color)
    const seatM = mat('plastic', color === '#2f2f31' ? '#2f2f31' : '#fbfaf7', { roughness: 0.3 })
    const back = tank === 'tank' ? -330 : -300
    // One piece of china: a skirted foot that swells into an oval bowl, hollow so an open lid shows the water inside.
    const oval = 1.32
    const pot = lathe(
      [[0, 0], [126, 0], [130, 6], [124, 40], [119, 120], [128, 200], [158, 285], [181, 345], [188, 376], [186, 388], [176, 392], [156, 392], [146, 384], [140, 350], [118, 300], [84, 262], [50, 246], [0, 242]],
      china,
      [0, 0, 20],
      { segments: 56 },
    )
    pot.scale.z = oval
    const water = new THREE.Mesh(new THREE.CircleGeometry(112, 36), mat('glass', '#cfe6ee', { opacity: 0.6 }))
    water.rotation.x = -Math.PI / 2
    water.position.set(0, 290, 20)
    water.scale.y = oval
    g.add(pot, water)
    // The trapway housing runs back to the wall under a rear deck that the seat hinges on.
    g.add(panelOn(216, 330, 210, china, 0, 0, back + 112, { edge: 34 }), panelOn(330, 78, 190, china, 0, 312, back + 96, { edge: 24 }))
    const seatY = 392
    const hingeZ = back + 160
    // Seat ring and lid hinge at the back; they swing up around it.
    const seat = new THREE.Mesh(new THREE.TorusGeometry(150, 22, 12, 40), seatM)
    seat.rotation.x = Math.PI / 2
    seat.scale.set(1, oval * 0.95, 0.45)
    const seatG = group(seat)
    seat.position.set(0, 0, 20 - hingeZ + 10)
    seatG.position.set(0, seatY, hingeZ)
    if (lid === 'seatUp') seatG.rotation.x = -Math.PI / 2 + 0.12
    const lidM = new THREE.Mesh(new THREE.CylinderGeometry(180, 182, 22, 40), seatM)
    lidM.scale.z = oval
    lidM.position.set(0, 21, 20 - hingeZ + 10)
    const lidG = group(lidM)
    lidG.position.set(0, seatY, hingeZ)
    if (lid !== 'closed') lidG.rotation.x = -Math.PI / 2 + 0.08
    g.add(seatG, lidG)
    if (washlet) {
      // The washlet unit at the back of the seat and a control arm on the right.
      g.add(panelOn(380, 90, 160, seatM, 0, seatY - 20, back + 110, { edge: 25 }))
      g.add(panelOn(70, 40, 230, seatM, 220, seatY - 10, back + 260, { edge: 12 }))
      for (let i = 0; i < 4; i++) g.add(cyl(7, 7, 4, mat('plastic', i === 0 ? '#e0533d' : '#5b7c99'), [222, seatY + 31, back + 200 + i * 30], { segments: 12 }))
    }
    if (tank === 'tank') {
      // Cistern against the wall with a lid and a lever on the left; a small hand-wash bowl on top.
      g.add(panelOn(430, 380, 200, china, 0, seatY + 20, back + 20, { edge: 24 }))
      g.add(panelOn(450, 30, 215, china, 0, seatY + 400, back + 20, { edge: 14 }))
      g.add(cyl(26, 26, 8, mat('ceramic', '#d9dcdf'), [0, seatY + 432, back + 30], { segments: 24 }))
      g.add(cyl(8, 8, 70, mat('chrome', '#d9dcdf'), [-190, seatY + 340, back + 125], { rot: [0, 0, Math.PI / 2], segments: 10 }))
    } else {
      g.add(panelOn(400, 160, 230, china, 0, seatY - 30, back + 100, { edge: 30 }))
    }
    return g
  },
})

export const washbasin = defineAsset({
  type: 'washbasin',
  label: '洗面台',
  category: 'bath',
  description: '洗面化粧台（収納の上に洗面ボウル、上に鏡）か、柱の上の洗面器。背面(-Z)を壁につける',
  placement: 'floor',
  surfaces: () => [],
  params: {
    style: p.select('形', { vanity: '洗面化粧台', pedestal: '柱の洗面器' }, 'vanity'),
    width: p.mm('幅', 450, 1200, 750, { hardMax: 1500, hint: '洗面化粧台は 600 / 750 / 900 が定番' }),
    mirror: p.select('鏡', { cabinet: '収納付きの鏡', mirror: '鏡だけ', none: 'なし' }, 'cabinet'),
    open: p.number({ label: '開き具合', min: 0, max: 1, step: 0.05, default: 0, group: '形' }),
    color: p.color('本体', '#f4f4f2', { swatches: ['#f4f4f2', '#efe6d6', '#d2ad7c', '#8f5f3d', '#4d5055'] }),
  },
  presets: [
    { name: '600 の洗面化粧台', params: { width: 600 } },
    { name: '木目の洗面台', params: { width: 900, color: '#b8875a', mirror: 'mirror' } },
    { name: '小さな洗面器', params: { style: 'pedestal', width: 500, mirror: 'mirror' } },
  ],
  body: ({ style, width: W }) => ({ min: { x: -W / 2, y: 0, z: style === 'vanity' ? -270 : -230 }, max: { x: W / 2, y: style === 'vanity' ? 850 : 860, z: style === 'vanity' ? 280 : 230 } }),
  build({ style, width: W, mirror, open, color }) {
    const g = group()
    const china = mat('ceramic', '#fbfaf7')
    const chrome = mat('chrome', '#d9dcdf', { roughness: 0.12 })
    const D = style === 'vanity' ? 540 : 440
    const top = style === 'vanity' ? 800 : 820
    if (style === 'vanity') {
      // A cabinet with doors, and on it one moulded china piece: counter, tap deck and bowl.
      const block = 150
      const cab = buildStorage({ W, H: top - block, D: D - 20, finish: 'melamine', color, cols: 1, sections: [{ kind: 'hinged', rows: 1, weight: 1 }], span: 'whole', open, handle: 'bar', base: 'plinth', back: true })
      cab.position.z = -10
      g.add(cab)
      g.add(mouldedBasin({ l: W, w: D, hl: W / 2 - 45, hw: D / 2 - 82, oz: 42, depth: 135, r: 70, taper: 22 }, china, china).translateY(top))
      for (const s of [-1, 1]) {
        g.add(panelOn(16, block - 24, D - 14, china, s * (W / 2 - 10), top - block, 0, { edge: 4 }))
        g.add(panelOn(W - 20, block - 24, 16, china, 0, top - block, s * (D / 2 - 10), { edge: 4 }))
      }
      g.add(cyl(20, 22, 4, chrome, [0, top - 136, 42], { segments: 22 }), cyl(13, 13, 5, mat('rubber', '#3a3b3e'), [0, top - 134, 42], { segments: 18 }))
    } else {
      // A wall-hung basin on a china column.
      g.add(lathe([[0, 0], [110, 0], [80, 40], [78, 640], [120, 668], [0, 668]], china, [0, 0, -30], { segments: 32 }))
      const bowl = hollowCylinder(Math.min(240, W * 0.45), 160, 18, china, { segments: 40, lip: 10 })
      bowl.scale.z = 0.8
      bowl.position.set(0, top - 160, 0)
      g.add(bowl)
      g.add(panelOn(W * 0.9, 40, 120, china, 0, top - 40, -D / 2 + 60, { edge: 12 }))
    }
    const tap = deckTap(chrome)
    tap.position.set(0, top, -D / 2 + 62)
    g.add(tap)
    if (mirror !== 'none') {
      const mw = style === 'vanity' ? W : Math.min(W, 450)
      const mh = mirror === 'cabinet' ? 750 : 600
      const md = mirror === 'cabinet' ? 140 : 20
      const y0 = top + 220
      if (mirror === 'cabinet') {
        // Mirror cabinet: a box with a mirrored front and a light bar on top.
        g.add(hollowBox(mw, mh, md, 15, mat('matte', color, { roughness: 0.55 }), { open: 'front', edge: 3 }).translateY(y0).translateZ(-D / 2 + md / 2))
        const panes = mw > 700 ? 3 : 2
        for (let i = 0; i < panes; i++) {
          const pw = mw / panes - 4
          const pane = panelOn(pw, mh - 70, 6, mat('mirror', '#ffffff'), -mw / 2 + (i + 0.5) * (mw / panes), y0 + 10, -D / 2 + md + 3, { edge: 1 })
          g.add(pane)
        }
        g.add(panelOn(mw, 50, md, mat('matte', color, { roughness: 0.55 }), 0, y0 + mh - 50, -D / 2 + md / 2, { edge: 3 }))
        g.add(panelOn(mw - 60, 12, 4, mat('emissive', '#fff4e0', { intensity: 0.9 }), 0, y0 + mh - 35, -D / 2 + md + 1, { edge: 1 }))
      } else {
        g.add(panelOn(mw, mh, 8, mat('mirror', '#ffffff'), 0, y0, -D / 2 + 10, { edge: 4 }))
      }
    }
    return g
  },
})

// ---- On the wall ----------------------------------------------------------------------------------

const FITTING_COLORS = ['#d9dcdf', '#2b2b2e', '#f4f4f2', '#c9a86a']
/** Chrome stays mirror-bright; other finishes are powder coat. */
const fittingMat = (color: string) => (color === '#d9dcdf' ? mat('chrome', color, { roughness: 0.12 }) : mat('powder', color))

const FAUCETS = { bath: '水栓とシャワー（スライドバー）', mixer: '水栓だけ', fixed: 'シャワーヘッド固定（頭の上）', tap: '蛇口ひとつ（洗濯機・ベランダ）' } as const

export const faucetShower = defineAsset({
  type: 'faucetShower',
  label: '水栓・シャワー',
  category: 'bath',
  description: '壁に付ける水栓とシャワー。浴槽の上の壁、洗い場、洗濯機の横など。背面を壁につけ、position y は水栓の下端（浴槽の上なら浴槽の高さ＋200 くらい）',
  placement: 'wall',
  elevation: (q) => (q.kind === 'tap' ? 1100 : 750),
  contactShadow: false,
  surfaces: () => [],
  // The hose is soft: where it hangs doesn't count as being in the way.
  body: ({ kind, bar, spread }) => {
    if (kind === 'tap') return { min: { x: -40, y: 0, z: -70 }, max: { x: 40, y: 80, z: 45 } }
    const bath = kind === 'bath'
    return {
      min: { x: Math.min(-165, bath ? spread - 60 : 0), y: 0, z: -70 },
      max: { x: Math.max(165, bath ? spread + 60 : 0), y: bath ? 280 + bar : kind === 'fixed' ? 1290 : 95, z: kind === 'fixed' ? 400 : 135 },
    }
  },
  params: {
    kind: p.select('種類', FAUCETS, 'bath', { group: '形' }),
    bar: p.mm('スライドバーの長さ', 500, 1200, 900, { hint: '水栓とシャワーのとき', hardMax: 1500 }),
    spread: p.mm('水栓からバーまで', -900, 900, 380, { hint: '水栓とシャワーのとき。プラスで右、マイナスで左（壁に向かって）' }),
    color: p.color('色', '#d9dcdf', { swatches: FITTING_COLORS }),
  },
  presets: [
    { name: '水栓だけ', params: { kind: 'mixer' } },
    { name: '黒いシャワー', params: { color: '#2b2b2e' } },
    { name: '洗濯機の蛇口', params: { kind: 'tap' } },
  ],
  build({ kind, bar, spread, color }) {
    const g = group()
    const m = fittingMat(color)
    const back = -70
    if (kind === 'tap') {
      // One tap: a short spout with a lever and a hose nipple, for a washing machine.
      g.add(lathe([[0, 0], [30, 0], [30, 3], [16, 12], [0, 12]], m, [0, 40, back], { rot: [Math.PI / 2, 0, 0], segments: 24 }))
      g.add(tube([[0, 40, back + 6], [0, 40, back + 70], [0, 30, back + 92], [0, 8, back + 96]], 12, m, { segments: 24, tension: 0.4 }))
      g.add(cyl(13, 15, 12, m, [0, 6, back + 96], { segments: 6 }))
      g.add(cyl(9, 10, 22, m, [0, 60, back + 46], { segments: 16 }), panelOn(74, 9, 16, m, 0, 68, back + 46, { edge: 3.5 }))
      return g
    }
    const my = 60
    const tap = wallMixer(m)
    tap.position.set(0, my, back)
    g.add(tap)
    const steel = mat('stainless', '#c9cdd1')
    if (kind === 'bath') {
      // A slide bar beside the mixer; the hand shower sits in its holder, tilted down, and the hose hangs in a U from
      // the outlet under the mixer up to the end of the handle.
      const x = spread
      const y0 = 260
      const bz = back + 46
      g.add(cyl(11, 11, bar + 40, m, [x, y0 + bar / 2, bz], { segments: 18 }))
      for (const y of [y0, y0 + bar]) {
        g.add(lathe([[0, 0], [22, 0], [22, 4], [14, 9], [12, 34], [0, 34]], m, [x, y, back], { rot: [Math.PI / 2, 0, 0], segments: 22 }))
        g.add(cyl(16, 16, 34, m, [x, y, bz], { segments: 20 }))
      }
      const hy = y0 + bar - 120
      const hz = bz + 48
      g.add(cyl(18, 18, 42, m, [x, hy, bz], { segments: 20 }), cyl(9, 9, 34, m, [x + 24, hy, bz], { rot: [0, 0, Math.PI / 2], segments: 14 }), cyl(12, 13, 24, m, [x, hy, bz + 24], { rot: [Math.PI / 2, 0, 0], segments: 16 }))
      const tilt = 0.14
      const hand = group(
        cyl(19, 16, 34, m, [0, 0, 0], { segments: 20 }),
        lathe([[0, -112], [9, -112], [11, -104], [13, -40], [12.5, 30], [15, 88], [0, 96]], m, [0, 0, 0], { segments: 20 }),
      )
      const head = group(
        lathe([[0, 0], [20, 0], [40, 10], [50, 22], [50, 28], [46, 30], [0, 30]], m, [0, 0, 0], { segments: 36 }),
        cyl(44, 44, 2, mat('plastic', '#eceeee', { roughness: 0.4 }), [0, 30.4, 0], { segments: 32 }),
        sprayHoles(38, 9.5).translateY(31.6),
      )
      head.position.set(0, 92, -4)
      head.rotation.x = Math.PI / 2 + 0.55
      hand.add(head)
      hand.position.set(x, hy, hz)
      hand.rotation.x = tilt
      g.add(hand)
      const out = x >= 0 ? 38 : -38
      g.add(cyl(11, 12, 26, m, [out, my - 28, back + 58], { segments: 18 }), cyl(12, 12, 12, m, [out, my - 42, back + 58], { segments: 6 }))
      const end: [number, number, number] = [x, hy - 108 * Math.cos(tilt), hz - 108 * Math.sin(tilt)]
      g.add(showerHose([out, my - 44, back + 58], end, 1600, steel), cyl(10.5, 9, 22, m, [end[0], end[1] - 4, end[2]], { segments: 16 }))
    }
    if (kind === 'fixed') {
      // A riser from the top of the mixer, bent forward over the head, with a bracket on the wall.
      const z = back + 58
      g.add(cyl(16, 18, 18, m, [0, my + 28, z], { segments: 20 }))
      g.add(tube([[0, my + 26, z], [0, 700, z], [0, 1185, z], [0, 1240, z + 22], [0, 1262, z + 90], [0, 1266, z + 290], [0, 1258, z + 312], [0, 1226, z + 316]], 11, m, { segments: 90, tension: 0.25 }))
      g.add(rod([0, 1000, back], [0, 1000, z], 8, m), cyl(16, 16, 30, m, [0, 1000, z], { segments: 18 }), cyl(22, 22, 5, m, [0, 1000, back + 2.5], { rot: [Math.PI / 2, 0, 0], segments: 20 }))
      g.add(lathe([[0, 0], [112, 0], [115, 4], [112, 9], [26, 17], [15, 30], [0, 32]], m, [0, 1198, z + 316], { segments: 48 }))
      g.add(sprayHoles(100, 15).translateY(1197.4).translateZ(z + 316))
    }
    return g
  },
})

const ACCESSORIES = {
  towelBar: 'タオル掛け（バー）',
  towelRing: 'タオルリング',
  paper: 'トイレットペーパーホルダー',
  paperDouble: 'ペーパーホルダー（2 連・棚つき）',
  hooks: 'フック',
  grab: '手すり',
} as const
type Accessory = keyof typeof ACCESSORIES

export const wallAccessory = defineAsset({
  type: 'wallAccessory',
  label: '壁の小物',
  category: 'bath',
  description: '壁に付ける小物。タオル掛け・タオルリング・トイレットペーパーホルダー・フック・手すり。浴室・トイレ・洗面所・キッチン・玄関に。背面を壁につける',
  placement: 'wall',
  elevation: (q) => ({ towelBar: 1000, towelRing: 1100, paper: 650, paperDouble: 650, hooks: 1600, grab: 650 })[q.kind as Accessory] ?? 1000,
  contactShadow: false,
  surfaces: () => [],
  params: {
    kind: p.select('種類', ACCESSORIES, 'towelBar', { group: '形' }),
    width: p.mm('幅', 150, 900, 450, { hint: 'タオル掛け・フック・手すりのとき', hardMax: 1500 }),
    count: p.number({ label: 'フックの数', min: 1, max: 6, step: 1, default: 3, group: '形' }),
    towel: p.bool('タオルをかける', true),
    towelColor: p.color('タオルの色', '#c9d6df', { swatches: ['#f4f1ec', '#c9d6df', '#9fb59a', '#e8c76a', '#d8a48f', '#4d4f53'] }),
    color: p.color('色', '#d9dcdf', { swatches: [...FITTING_COLORS, '#b8875a'] }),
  },
  presets: [
    { name: 'タオルリング', params: { kind: 'towelRing' } },
    { name: 'ペーパーホルダー', params: { kind: 'paper' } },
    { name: '2 連ホルダー', params: { kind: 'paperDouble', color: '#2b2b2e' } },
    { name: '玄関のフック', params: { kind: 'hooks', count: 4, width: 500, color: '#b8875a', towel: false } },
    { name: '手すり', params: { kind: 'grab', width: 600 } },
  ],
  build({ kind, width: W, count, towel, towelColor, color }) {
    const g = group()
    const m = color === '#b8875a' ? mat('wood', color) : fittingMat(color)
    const back = -40
    const cloth = mat('fabric', towelColor)
    const post = (x: number, y: number, out: number) => {
      g.add(cyl(14, 14, 6, m, [x, y, back + 3], { rot: [Math.PI / 2, 0, 0], segments: 18 }))
      g.add(cyl(6, 6, out, m, [x, y, back + out / 2], { rot: [Math.PI / 2, 0, 0], segments: 10 }))
    }
    if (kind === 'towelBar' || kind === 'grab') {
      // A bar on two posts; a grab bar is thicker and sits closer to the wall.
      const r = kind === 'grab' ? 16 : 9
      const out = kind === 'grab' ? 55 : 70
      for (const s of [-1, 1]) post((s * (W - 40)) / 2, 0, out)
      g.add(cyl(r, r, W - 20, m, [0, 0, back + out], { rot: [0, 0, Math.PI / 2], segments: 18 }))
      if (towel && kind === 'towelBar') {
        g.add(hungCloth(Math.min(W - 80, 420), 430, 360, cloth, { r, t: 14, wave: 5 }).translateZ(back + out))
      }
    } else if (kind === 'towelRing') {
      post(0, 0, 40)
      const ring = new THREE.Mesh(new THREE.TorusGeometry(90, 7, 10, 40), m)
      ring.position.set(0, -95, back + 50)
      g.add(ring)
      if (towel) g.add(hungCloth(168, 330, 280, cloth, { r: 7, t: 20, wave: 16 }).translateY(-185).translateZ(back + 50))
    } else if (kind === 'paper' || kind === 'paperDouble') {
      // Holder arm(s) with a roll of paper each; the double one has a small shelf on top.
      const rolls = kind === 'paperDouble' ? [-80, 80] : [0]
      for (const x of rolls) {
        g.add(panelOn(130, 30, 10, m, x, 25, back + 5, { edge: 3 }))
        // Side arms down to the core, and a flap resting on the roll.
        for (const s of [-1, 1]) {
          const arm = panel(4, 22, 84, m, [x + s * 60, 18, back + 40], { edge: 1.5 })
          arm.rotation.x = 0.45
          g.add(arm)
        }
        const flap = panel(112, 3, 96, m, [x, 58, back + 52], { edge: 1.5 })
        flap.rotation.x = 0.12
        g.add(flap, cyl(4, 4, 112, m, [x, 52, back + 8], { rot: [0, 0, Math.PI / 2], segments: 10 }), panelOn(112, 10, 4, m, x, 48, back + 6, { edge: 1 }))
        g.add(cyl(5, 5, 122, m, [x, 0, back + 70], { rot: [0, 0, Math.PI / 2], segments: 10 }))
        g.add(cyl(55, 55, 108, mat('paper', '#fbfaf6'), [x, 0, back + 70], { rot: [0, 0, Math.PI / 2], segments: 28 }))
        g.add(cyl(20, 20, 109, mat('cardboard', '#b99a72'), [x, 0, back + 70], { rot: [0, 0, Math.PI / 2], segments: 16 }))
      }
      if (kind === 'paperDouble') g.add(panelOn(320, 8, 140, m, 0, 65, back + 70, { edge: 2 }))
    } else {
      // A rail with hooks.
      g.add(panelOn(W, 50, 14, m, 0, -25, back + 7, { edge: 3 }))
      const n = Math.max(1, Math.round(count))
      for (let i = 0; i < n; i++) {
        const x = n === 1 ? 0 : -W / 2 + 50 + ((W - 100) / (n - 1)) * i
        g.add(tube([[x, 0, back + 14], [x, -5, back + 45], [x, -30, back + 60], [x, -10, back + 72]], 4, fittingMat(color === '#b8875a' ? '#2b2b2e' : color), { segments: 12, tension: 0.4 }))
      }
    }
    return g
  },
})

export const bathStool = defineAsset({
  type: 'bathStool',
  label: '風呂いす・洗面器',
  category: 'bath',
  description: '洗い場の風呂いすと洗面器。洗面器だけ・いすだけにもできる',
  placement: 'floor',
  surfaces: () => [],
  params: {
    height: p.mm('いすの高さ', 200, 450, 300),
    stool: p.bool('いす', true),
    bowl: p.select('洗面器', { beside: 'いすの横', on: 'いすの上', none: 'なし' }, 'beside', { group: '形' }),
    color: p.color('色', '#f4f4f2', { swatches: ['#f4f4f2', '#cfd8dc', '#d9e4ea', '#e9d9d6', '#b8875a', '#2b2b2e'] }),
  },
  presets: [
    { name: '高めのいす', params: { height: 400 } },
    { name: '洗面器だけ', params: { stool: false } },
    { name: '木の手桶風', params: { color: '#b8875a', bowl: 'on' } },
  ],
  build({ height: H, stool, bowl, color }) {
    const g = group()
    const m = color === '#b8875a' ? mat('wood', color) : mat('plastic', color, { roughness: 0.3 })
    if (stool) {
      // A seat with a grip slot, on a skirt that opens at the front and back.
      const seat = new THREE.Shape()
      seat.absellipse(0, 0, 190, 140, 0, Math.PI * 2, false, 0)
      const slot = new THREE.Path()
      slot.absellipse(0, 0, 70, 18, 0, Math.PI * 2, false, 0)
      seat.holes.push(slot)
      const top = new THREE.Mesh(new THREE.ExtrudeGeometry(seat, { depth: 22, bevelEnabled: true, bevelSize: 6, bevelThickness: 6, bevelSegments: 2, curveSegments: 32 }), m)
      top.rotation.x = -Math.PI / 2
      top.position.y = H - 28
      top.castShadow = true
      g.add(top)
      // The skirt follows the seat's outline, leaning out a little, and stays open at the front and back.
      for (const s of [-1, 1])
        g.add(
          bentPanel(
            (u, v) => {
              const a = (u - 0.5) * deg(118) * s
              const k = 0.93 + 0.07 * (1 - v)
              return [s * Math.cos(a) * 188 * k, 4 + v * (H - 30), Math.sin(a) * 136 * k * 1.02]
            },
            18,
            4,
            8,
            m,
          ),
        )
    }
    if (bowl !== 'none') {
      const b = hollowCylinder(150, 110, 6, m, { segments: 36, lip: 8 })
      if (bowl === 'on' && stool) b.position.set(0, H + 4, 0)
      else b.position.set(stool ? 330 : 0, 0, stool ? 40 : 0)
      g.add(b)
    }
    return g
  },
})
