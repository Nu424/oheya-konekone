import * as THREE from 'three'
import { mat } from '../../three/materials'
import { screenMesh } from './computing'
import { cyl, deg, extrude, group, lathe, merged, panel, panelOn, rbox, roundedRect, tube } from '../kit'
import { p } from '../params'
import { hollowBox, hollowCylinder, roundedBody, printedFace } from '../parts'
import { defineAsset } from '../types'

function screen(w: number, h: number, on: boolean) {
  return screenMesh(w, h, on ? 'wallpaper' : 'off')
}

export const tv = defineAsset({
  type: 'tv',
  label: 'テレビ',
  category: 'av',
  description: '薄型テレビ。インチ数でサイズが変わる。テレビ台の上(y=テレビ台の高さ)に置く',
  placement: 'onTop',
  // Nothing is meant to stand on it.
  surfaces: () => [],
  elevation: 400,
  contactShadow: false,
  params: {
    inches: p.number({ label: 'サイズ', min: 19, max: 75, step: 1, default: 43, unit: 'インチ', group: 'サイズ' }),
    stand: p.select('スタンド', { center: '中央', feet: '両端の脚', wall: '壁掛け' }, 'center'),
    on: p.bool('画面をつける', false),
  },
  build({ inches, stand, on }) {
    const diag = inches * 25.4
    const w = diag * 0.8716
    const h = diag * 0.4903
    const bezel = mat('plastic', '#141416', { roughness: 0.3 })
    const g = group()
    const lift = stand === 'wall' ? 0 : 70
    g.add(rbox(w + 16, h + 16, 45, 6, bezel, [0, lift + h / 2 + 8, 0]))
    const sc = screen(w, h, on)
    sc.position.set(0, lift + h / 2 + 8, 23)
    g.add(sc)
    if (stand === 'center') {
      g.add(rbox(Math.min(380, w * 0.35), 14, 220, 6, bezel, [0, 7, 30]))
      g.add(panelOn(70, lift, 30, bezel, 0, 0, -5))
    } else if (stand === 'feet') {
      for (const s of [-1, 1]) {
        const foot = panelOn(30, lift + 30, 200, bezel, s * (w / 2 - 80), 0, 20)
        foot.rotation.x = deg(-10)
        g.add(foot)
      }
    }
    return g
  },
})

export const fridge = defineAsset({
  type: 'fridge',
  label: '冷蔵庫',
  category: 'appliance',
  description: '冷蔵庫。容量でサイズが変わる。一人暮らしなら150L前後の2ドアが定番。扉を開けると中の棚に物を置ける。上に電子レンジを載せられる',
  placement: 'floor',
  params: {
    capacity: p.select('容量', { mini: '小型 (90L)', small: '2ドア (150L)', medium: '3ドア (300L)', large: '大型 (450L)' }, 'small', { group: 'サイズ' }),
    open: p.number({ label: '扉の開き', min: 0, max: 1, step: 0.05, default: 0, group: '形' }),
    hinge: p.select('扉の吊り元', { right: '右', left: '左' }, 'right', { group: '形' }),
    color: p.color('色', '#f4f4f2', { swatches: ['#f4f4f2', '#2f2f31', '#c9ccd0', '#e9dccb', '#9fb5a5'] }),
    finish: p.select('仕上げ', { matte: 'マット', gloss: 'つや', steel: 'ステンレス' }, 'matte', { group: '色・素材' }),
    magnets: p.bool('マグネット・メモ', true),
  },
  presets: [
    { name: '扉を開ける', params: { open: 0.8 } },
    { name: '黒・大型', params: { capacity: 'large', color: '#2f2f31', finish: 'gloss' } },
    { name: 'ステンレス', params: { capacity: 'medium', finish: 'steel', color: '#c9ccd0', magnets: false } },
  ],
  body: ({ capacity }) => {
    const [W, H, D] = FRIDGE[capacity]
    return { min: { x: -W / 2, y: 0, z: -D / 2 }, max: { x: W / 2, y: H, z: D / 2 } }
  },
  surfaces: ({ capacity }) => {
    const [W, H, D] = FRIDGE[capacity]
    const L = fridgeLayout(capacity)
    // 0 = top; then the shelves inside the main (refrigerator) compartment, bottom up.
    return [
      { y: H, minX: -W / 2 + 10, maxX: W / 2 - 10, minZ: -D / 2 + 10, maxZ: D / 2 - 40, label: '天面' },
      ...L.shelves.map((y, i) => ({ y, minX: -W / 2 + 30, maxX: W / 2 - 30, minZ: -D / 2 + 40, maxZ: D / 2 - 90, clearance: (L.shelves[i + 1] ?? L.mainTop) - y - 10, label: `庫内の棚${i + 1}` })),
    ]
  },
  build({ capacity, open, hinge, color, finish, magnets }) {
    const [W, H, D] = FRIDGE[capacity]
    const body = finish === 'gloss' ? mat('gloss', color) : finish === 'steel' ? mat('stainless', color) : mat('powder', color, { roughness: 0.45 })
    const g = group()
    const L = fridgeLayout(capacity)
    const doorT = 45
    const caseD = D - doorT
    // Cabinet: sides, top, back; kick plate with a vent grille at the bottom.
    // The refrigerator compartment is a shell (sides, back, top and bottom) so it can be opened;
    // the other compartments are solid blocks behind their doors.
    const zc = -doorT / 2
    const [mb, mt] = [L.doors[L.main][0], L.doors[L.main][1]]
    if (mb > 20) g.add(panelOn(W, mb - 20, caseD, body, 0, 20, zc, { edge: 6 }))
    if (mt < H) g.add(panelOn(W, H - mt, caseD, body, 0, mt, zc, { edge: 6 }))
    for (const sx of [-1, 1]) g.add(panelOn(25, mt - mb, caseD, body, sx * (W / 2 - 12.5), mb, zc, { edge: 6 }))
    g.add(panelOn(W - 50, mt - mb, 20, body, 0, mb, -D / 2 + 10, { edge: 2 }))
    g.add(panelOn(W - 50, 25, caseD - 20, body, 0, mb, zc + 10, { edge: 2 }))
    g.add(panelOn(W - 50, 25, caseD - 20, body, 0, mt - 25, zc + 10, { edge: 2 }))
    g.add(panelOn(W - 40, 20, caseD - 40, mat('matte', '#2b2b2b'), 0, 0, -doorT / 2))
    const grille: THREE.Mesh[] = []
    for (let k = 0; k < 6; k++) grille.push(panel(W - 120, 2, 3, mat('matte', '#1a1a1a'), [0, 4 + k * 3, D / 2 - doorT - 1]))
    g.add(merged(grille, mat('matte', '#1a1a1a'), { castShadow: false }))
    // Interior of the main compartment (visible when open): white liner, glass shelves.
    const liner = mat('plastic', '#f4f6f7', { roughness: 0.35 })
    const mainH = L.mainTop - L.mainBottom
    if (open > 0.02) {
      g.add(panelOn(W - 52, mainH, 2, liner, 0, L.mainBottom, -D / 2 + 21))
      for (const y of L.shelves) g.add(panelOn(W - 64, 5, caseD - 60, mat('glass', '#dfeef2', { opacity: 0.4 }), 0, y - 5, -doorT / 2 - 18))
      g.add(panelOn(W - 70, 2, 8, mat('emissive', '#ffffff', { intensity: 1.2 }), 0, L.mainTop + 3, -D / 2 + 50))
    }
    // Doors: separate panels with 3 mm seams, a recessed vertical grip on the opening side.
    const side = hinge === 'right' ? 1 : -1
    L.doors.forEach(([y0, y1], i) => {
      const leaf = new THREE.Group()
      const h = y1 - y0 - 3
      // The opening edge is cut away in front of a full back plate: a real finger grip, not a stuck-on handle.
      const gh = Math.min(300, h * 0.5)
      const gy = i === L.main ? 26 : h - gh - 26
      const [hw, ex] = [W / 2 - 1, -side]
      const outline = new THREE.Shape()
      const pt: [number, number][] = [[-ex * hw, 0], [ex * hw, 0], [ex * hw, gy], [ex * (hw - 24), gy + 12], [ex * (hw - 24), gy + gh - 12], [ex * hw, gy + gh], [ex * hw, h], [-ex * hw, h]]
      if (ex < 0) pt.reverse()
      pt.forEach(([x, y], k) => (k ? outline.lineTo(x, y) : outline.moveTo(x, y)))
      outline.closePath()
      leaf.add(extrude(outline, doorT - 16, body, [0, 0, 16 + (doorT - 16) / 2], { bevel: 2.5 }))
      leaf.add(panelOn(W - 8, h - 6, 17, body, 0, 3, 8.5, { edge: 2 }))
      leaf.add(panelOn(3, gh - 30, 20, mat('matte', '#8f9396'), ex * (hw - 25), gy + 15, 27, { edge: 1 }))
      // Packing around the back of the door, and hinge pins at its fixed edge.
      if (i === L.main && open > 0.02) {
        const rub = mat('rubber', '#c9cccd')
        for (const s of [-1, 1]) leaf.add(panelOn(12, h - 30, 7, rub, s * (W / 2 - 20), 15, -3, { edge: 2 }), panelOn(W - 52, 12, 7, rub, 0, s < 0 ? 15 : h - 27, -3, { edge: 2 }))
      }
      for (const y of [2, h - 14]) leaf.add(cyl(9, 9, 12, mat('metal', '#8e9196'), [-ex * (hw - 3), y + 6, 2], { segments: 12 }))
      if (i === L.main && open > 0.02) {
        // Door pockets on the inside of the main door.
        // Open trays with bottles and cartons standing in them.
        const clear = mat('acrylic', '#e6f0f3', { opacity: 0.5 })
        const rows = Math.max(2, Math.round(h / 300))
        const things: [number, number, string][] = [[34, 210, '#e8efe6'], [30, 190, '#6f4a2a'], [38, 170, '#d8573f'], [32, 200, '#cfe0ea'], [30, 150, '#e6c65a'], [36, 180, '#3f7a55']]
        for (let k = 0; k < rows; k++) {
          const y = 60 + (k * (h - 90)) / rows
          const pw = W - 90
          leaf.add(panelOn(pw, 5, 74, clear, 0, y, -36, { edge: 1 }), panelOn(pw, 62, 4, clear, 0, y, -72, { edge: 1 }))
          for (const s of [-1, 1]) leaf.add(panelOn(4, 62, 74, clear, (s * pw) / 2, y, -36, { edge: 1 }))
          const n = Math.floor(pw / 92)
          for (let j = 0; j < n; j++) {
            const [r, bh0, c] = things[(j + k * 2) % things.length]
            const bh = Math.min(bh0, (h - 90) / rows - 34)
            const x = -pw / 2 + 48 + j * 88
            if (j % 3 === 0) {
              // A carton with a gabled top.
              leaf.add(panelOn(60, bh - 24, 60, mat('paper', c), x, y + 5, -36, { edge: 1 }), panelOn(60, 26, 8, mat('paper', c), x, y + bh - 22, -36, { edge: 1 }))
            } else leaf.add(lathe([[0, 0], [r - 3, 0], [r, 4], [r, bh * 0.62], [13, bh * 0.82], [13, bh - 16], [15, bh - 16], [15, bh], [0, bh]], mat('gloss', c, { roughness: 0.25 }), [x, y + 5, -36], { segments: 18 }))
          }
        }
      }
      if (i === L.doors.length - 1 && magnets) {
        leaf.add(panelOn(140, 180, 3, mat('paper', '#fff8e6'), side * 60, h * 0.4, doorT + 1))
        leaf.add(cyl(14, 14, 10, mat('plastic', '#e8835c'), [side * 60, h * 0.4 + 170, doorT + 5], { rot: [Math.PI / 2, 0, 0] }))
        leaf.add(panelOn(90, 110, 3, mat('paper', '#dfe8ec'), side * 60 - 140 * side, h * 0.2, doorT + 1))
        leaf.add(cyl(12, 12, 10, mat('plastic', '#5d7a8c'), [side * 60 - 140 * side, h * 0.2 + 100, doorT + 5], { rot: [Math.PI / 2, 0, 0] }))
      }
      const pivot = new THREE.Group()
      pivot.position.set(side * (W / 2 - 1), y0 + 1.5, D / 2 - doorT)
      leaf.position.x = -side * (W / 2 - 1)
      pivot.rotation.y = side * deg(i === L.main ? open * 105 : 0)
      pivot.add(leaf)
      g.add(pivot)
    })
    return g
  },
})

const FRIDGE: Record<string, [number, number, number]> = { mini: [480, 850, 530], small: [480, 1220, 580], medium: [600, 1680, 660], large: [685, 1820, 700] }

/** Door splits and shelf heights; `main` is the refrigerator door (the one that opens). */
function fridgeLayout(capacity: string) {
  const [, H] = FRIDGE[capacity]
  const splits = capacity === 'mini' ? [0.82] : capacity === 'small' ? [0.36] : capacity === 'medium' ? [0.28, 0.48] : [0.22, 0.4, 0.55]
  const ys = [20, ...splits.map((f) => 20 + (H - 20) * f), H]
  const doors = ys.slice(0, -1).map((y, i) => [y, ys[i + 1]] as [number, number])
  // The refrigerator is the top compartment, except the mini fridge (freezer box on top).
  const main = capacity === 'mini' ? 0 : doors.length - 1
  const [mainBottom, mainTop] = [doors[main][0] + 30, doors[main][1] - 30]
  const n = Math.max(1, Math.floor((mainTop - mainBottom) / 260))
  const shelves = Array.from({ length: n }, (_, i) => Math.round(mainBottom + ((mainTop - mainBottom) * i) / n + (i === 0 ? 10 : 0)))
  return { doors, main, mainBottom, mainTop, shelves }
}

export const washer = defineAsset({
  type: 'washer',
  label: '洗濯機',
  category: 'appliance',
  description: '洗濯機。縦型かドラム式。防水パンも付けられる。ドラム式の天面には物を置ける',
  placement: 'floor',
  // A drum washer's flat top is a handy shelf; a top loader's lid has to open.
  surfaces: ({ kind, pan }) => (kind === 'drum' ? [{ y: (pan ? 90 : 0) + 1020, minX: -280, maxX: 280, minZ: -290, maxZ: 250, label: '天面' }] : []),
  params: {
    kind: p.select('タイプ', { vertical: '縦型', drum: 'ドラム式' }, 'drum'),
    open: p.bool('フタ・扉を開ける', false),
    pan: p.bool('防水パン', true),
    color: p.color('色', '#f4f4f2', { swatches: ['#f4f4f2', '#2f2f31', '#c9ccd0', '#e9dccb'] }),
  },
  build({ kind, open, pan, color }) {
    const body = mat('powder', color, { roughness: 0.38 })
    const trim = mat('plastic', color === '#2f2f31' ? '#1c1c1e' : '#e3e4e2', { roughness: 0.3 })
    const dark = mat('plastic', '#1b1c1f', { roughness: 0.3 })
    const chrome = mat('chrome', '#d7dadd', { roughness: 0.12 })
    const g = group()
    const base = pan ? 90 : 0
    if (pan) {
      // Waterproof pan: a shallow tray with a rim, raised pads under the feet and the drain in a corner.
      const pm = mat('plastic', '#eeeeee', { roughness: 0.4 })
      g.add(panelOn(640, 20, 640, pm, 0, 0, 0, { edge: 6 }))
      for (const s of [-1, 1]) g.add(panelOn(640, 62, 18, pm, 0, 0, s * 311, { edge: 6 }), panelOn(18, 62, 640, pm, s * 311, 0, 0, { edge: 6 }))
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(panelOn(110, base - 18, 110, pm, sx * 250, 18, sz * 250, { edge: 10 }))
      g.add(cyl(48, 52, 14, mat('plastic', '#c9cccd'), [120, 26, 250], { segments: 28 }), cyl(34, 34, 3, mat('matte', '#5a5a5a'), [120, 34, 250], { segments: 24 }))
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(cyl(20, 24, 24, mat('rubber', '#2a2a2a'), [sx * 235, base + 12, sz * 235], { segments: 14 }))
    const y0 = base + 12
    const inkOn = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      ctx.fillStyle = '#15171a'
      ctx.fillRect(0, 0, w, h)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
    }
    /** A solid of constant section across the machine: `pts` are (z, y) corners. */
    const across = (w: number, pts: [number, number][], m: THREE.Material, bevel: number) => {
      const s = new THREE.Shape()
      pts.forEach(([z, y], k) => (k ? s.lineTo(-z, y) : s.moveTo(-z, y)))
      s.closePath()
      return extrude(s, w, m, [0, 0, 0], { rot: [0, Math.PI / 2, 0], bevel })
    }
    if (kind === 'vertical') {
      const W = 565
      const H = 930
      const D = 570
      const y1 = y0 + H
      // Cabinet with rounded corners, open at the top.
      g.add(roundedBody(W, D, 44, [[0, 0], [0, 0], [0, H * 0.5], [0, H - 24], [14, H - 24], [14, H * 0.5], [14, 9], [40, 8]], body).translateY(y0), panelOn(W - 60, 10, D - 60, body, 0, y0 + 3, 0, { edge: 2 }))
      g.add(roundedBody(W + 1.5, D + 1.5, 44, [[1.4, 58], [0, 58], [0, 61], [1.4, 61]], mat('matte', '#b4b6b5')).translateY(y0))
      // The top: one moulded cover with a round opening over the tub.
      const cover = roundedRect(W + 6, D + 6, 46)
      const hole = new THREE.Path()
      hole.absarc(0, -14, 172, 0, Math.PI * 2, false)
      cover.holes.push(hole)
      g.add(extrude(cover, 40, body, [0, y1 - 20, 0], { rot: [-Math.PI / 2, 0, 0], bevel: 7 }))
      const tz = 14
      const steel = mat('stainless', '#c9ccd0')
      const depth = H - 300
      g.add(hollowCylinder(196, depth, 3, steel, { segments: 56 }).translateY(y1 - 38 - depth).translateZ(tz))
      const ring = new THREE.Mesh(new THREE.TorusGeometry(186, 13, 10, 56), mat('plastic', '#e3e5e4', { roughness: 0.35 }))
      ring.rotation.x = Math.PI / 2
      ring.position.set(0, y1 - 42, tz)
      g.add(ring)
      // Pulsator with four blades, and drain holes up the wall of the tub.
      const pul = mat('plastic', '#dfe2e3', { roughness: 0.4 })
      const py = y1 - 36 - depth
      g.add(lathe([[0, 0], [160, 0], [150, 14], [60, 20], [40, 38], [0, 42]], pul, [0, py, tz], { segments: 40 }))
      for (let k = 0; k < 4; k++) {
        const fin = panel(112, 26, 16, pul, [0, 0, 0], { edge: 6 })
        fin.position.set(Math.cos((k * Math.PI) / 2) * 84, py + 22, tz + Math.sin((k * Math.PI) / 2) * 84)
        fin.rotation.y = -(k * Math.PI) / 2
        g.add(fin)
      }
      const dots: THREE.Mesh[] = []
      const hm = mat('matte', '#55595c')
      for (let r = 0; r < 5; r++) for (let k = 0; k < 28; k++) {
        const a = ((k + (r % 2) / 2) / 28) * Math.PI * 2
        dots.push(cyl(4, 4, 1.4, hm, [Math.cos(a) * 192.8, y1 - 110 - r * 60, tz + Math.sin(a) * 192.8], { rot: [Math.PI / 2, 0, Math.PI / 2 - a], segments: 6 }))
      }
      g.add(merged(dots, hm, { castShadow: false }))
      // Raised housing at the back with the water inlet, sloping control panel at the front.
      g.add(across(W - 8, [[-D / 2 + 6, -8], [-D / 2 + 6, 62], [-D / 2 + 20, 74], [-D / 2 + 86, 70], [-D / 2 + 108, 44], [-D / 2 + 112, -8]], body, 6).translateY(y1))
      g.add(cyl(15, 17, 26, trim, [W / 2 - 90, y1 + 82, -D / 2 + 50], { segments: 20 }), cyl(11, 11, 16, mat('plastic', '#4f7fc4'), [W / 2 - 90, y1 + 98, -D / 2 + 50], { segments: 16 }))
      g.add(across(W - 8, [[D / 2 - 92, -6], [D / 2 - 92, 20], [D / 2 - 84, 23], [D / 2 - 8, 7], [D / 2 - 2, -1], [D / 2 - 2, -14]], trim, 3).translateY(y1))
      const ui = printedFace('washer-top', W - 70, 58, (ctx, w, h) => {
        inkOn(ctx, w, h)
        ctx.fillStyle = '#8fe8d0'
        ctx.font = `bold ${h * 0.5}px monospace`
        ctx.fillText('0:42', w * 0.5, h * 0.42)
        ctx.font = `${h * 0.2}px sans-serif`
        const names = ['入', '切', '水量', '洗い', 'すすぎ', '脱水', 'コース', 'スタート']
        names.forEach((t, i) => {
          const x = w * (i < 4 ? 0.06 + i * 0.1 : 0.64 + (i - 4) * 0.1)
          ctx.strokeStyle = i === 7 ? '#ef8f62' : '#8b9096'
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.ellipse(x, h * 0.36, w * 0.034, h * 0.2, 0, 0, Math.PI * 2)
          ctx.stroke()
          ctx.fillStyle = '#d9dcdf'
          ctx.fillText(t, x, h * 0.78)
        })
        ctx.fillStyle = '#9aa0a6'
        ctx.fillText('標準  ・  おいそぎ  ・  毛布', w * 0.5, h * 0.82)
      })
      const tilt = Math.atan2(16, 76)
      ui.position.set(0, y1 + 15 + 3.6, D / 2 - 45)
      ui.rotation.x = -Math.PI / 2 + tilt
      g.add(ui)
      // Lid: two leaves that fold up together, with smoked windows.
      const ly0 = -D / 2 + 114
      const lz = D / 2 - 94 - ly0
      const leafOf = (len: number, grip: boolean) => {
        const L = new THREE.Group()
        const s = roundedRect(W - 34, len - 2, 14)
        s.holes.push(roundedRect(W - 110, len - 54, 16))
        L.add(extrude(s, 16, body, [0, 0, len / 2], { rot: [-Math.PI / 2, 0, 0], bevel: 3 }))
        L.add(panel(W - 104, 5, len - 48, mat('glass', '#4a565f', { opacity: 0.62 }), [0, 1, len / 2], { edge: 1 }))
        if (grip) L.add(panel(150, 9, 16, trim, [0, 9, len - 14], { edge: 4 }))
        return L
      }
      const back = leafOf(lz / 2, false)
      const fore = leafOf(lz / 2, true)
      fore.position.z = lz / 2
      fore.rotation.x = open ? deg(158) : 0
      back.add(fore)
      back.add(cyl(6, 6, W - 60, trim, [0, -2, 0], { rot: [0, 0, Math.PI / 2], segments: 12 }))
      back.position.set(0, y1 + 9, ly0)
      back.rotation.x = open ? -deg(84) : 0
      g.add(back)
      return g
    }
    // Drum washer: a cabinet with a moulded hood whose front slopes back for the controls, and a big round door.
    const W = 600
    const H = 1020 - 12
    const D = 620
    const hood = 128
    g.add(hollowBox(W, H - hood + 4, D - 24, 14, body, { edge: 8 }).translateY(y0).translateZ(-12))
    const yh = y0 + H - hood
    const [zb, zf] = [-D / 2, D / 2 - 6]
    g.add(across(W, [[zb, 0], [zb, hood], [250, hood], [zf - 4, 26], [zf, 14], [zf, 0]], body, 5).translateY(yh))
    // Front plate with a round opening into the drum.
    const frontH = H - hood - 14
    const dyLocal = frontH * 0.56
    const front = roundedRect(W - 4, frontH, 18)
    const port = new THREE.Path()
    port.absarc(0, dyLocal - frontH / 2, 176, 0, Math.PI * 2, false)
    front.holes.push(port)
    g.add(extrude(front, 26, body, [0, y0 + 12 + frontH / 2, D / 2 - 19], { bevel: 8 }))
    // The controls, laid on the slope: a black glass panel with the display, a detergent drawer, the power dial.
    const slope = new THREE.Group()
    const [az, ay, bz, by] = [250, hood, zf - 4, 26]
    slope.position.set(0, yh + (ay + by) / 2, (az + bz) / 2)
    slope.rotation.x = -Math.atan2(bz - az, ay - by)
    const face = printedFace('washer-drum', 372, 84, (ctx, w, h) => {
      inkOn(ctx, w, h)
      ctx.fillStyle = '#bfe8ff'
      ctx.font = `bold ${h * 0.44}px monospace`
      ctx.fillText('1:58', w * 0.5, h * 0.36)
      ctx.font = `${h * 0.14}px sans-serif`
      ctx.fillText('標準コース ・ 洗濯〜乾燥', w * 0.5, h * 0.74)
      ctx.fillStyle = '#d9dcdf'
      ;[['洗濯', 0.08], ['乾燥', 0.2], ['予約', 0.8], ['スタート', 0.92]].forEach(([t, x], i) => {
        ctx.strokeStyle = i === 3 ? '#ef8f62' : '#8b9096'
        ctx.lineWidth = 2.5
        ctx.beginPath()
        ctx.arc(w * (x as number), h * 0.38, h * 0.17, 0, Math.PI * 2)
        ctx.stroke()
        ctx.fillText(t as string, w * (x as number), h * 0.78)
      })
    })
    slope.add(panel(380, 90, 5, mat('gloss', '#101114', { roughness: 0.15 }), [34, 0, 3], { edge: 2 }))
    face.position.set(34, 0, 5.8)
    slope.add(face)
    slope.add(panel(108, 88, 6, trim, [-228, 0, 3], { edge: 2.5 }), panel(64, 12, 3, mat('matte', '#3a3b3e'), [-228, -28, 5.4], { edge: 1.2 }))
    slope.add(cyl(24, 25, 14, chrome, [260, 0, 8], { rot: [Math.PI / 2, 0, 0], segments: 36 }), cyl(17, 17, 3, dark, [260, 0, 15], { rot: [Math.PI / 2, 0, 0], segments: 28 }))
    g.add(slope)
    // Door: a wide moulded ring, a chrome bead and a dark bowl of glass that bulges into the drum. Hinged on the left.
    const dy = y0 + 12 + dyLocal
    const door = new THREE.Group()
    const face0: { rot: [number, number, number]; segments: number } = { rot: [Math.PI / 2, 0, 0], segments: 64 }
    door.add(lathe([[168, 0], [228, 0], [236, 8], [236, 20], [226, 34], [204, 42], [184, 40], [172, 30], [168, 18], [168, 0]], color === '#2f2f31' ? trim : mat('plastic', '#cfd2d3', { roughness: 0.32 }), [0, 0, 0], face0))
    door.add(new THREE.Mesh(new THREE.TorusGeometry(178, 5, 10, 64), chrome).translateZ(37))
    door.add(lathe([[176, 26], [150, 36], [100, 44], [50, 48], [0.5, 49]], mat('glass', '#232a30', { opacity: 0.72 }), [0, 0, 0], face0))
    if (open) door.add(lathe([[0.5, -96], [70, -92], [120, -74], [150, -34], [166, 2]], mat('glass', '#9fb3bf', { opacity: 0.4 }), [0, 0, 0], face0))
    // Handle: a grip across a hollow at the right of the ring.
    const grip: [number, number, number][] = []
    for (let k = 0; k <= 8; k++) {
      const a = deg(-24 + k * 6)
      grip.push([Math.cos(a) * 212, Math.sin(a) * 212, 38 + 15 * Math.sin((k / 8) * Math.PI)])
    }
    door.add(tube(grip, 9, dark, { segments: 30, tension: 0.5 }))
    for (const s of [-1, 1]) door.add(panel(26, 46, 22, trim, [-232, s * 62, 6], { edge: 5 }))
    door.children.forEach((c) => (c.castShadow = true))
    const doorPivot = new THREE.Group()
    doorPivot.position.set(-240, dy, D / 2 - 7)
    door.position.x = 240
    doorPivot.rotation.y = open ? -deg(105) : 0
    doorPivot.add(door)
    g.add(doorPivot)
    // Grey bellows around the opening, then the drum: stainless, with holes and lifters.
    const drumDepth = 380
    const zd = D / 2 - 40 - drumDepth
    g.add(lathe([[178, 8], [182, -6], [164, -14], [172, -24], [160, -34], [166, -42]], mat('rubber', '#6a6e71', { side: THREE.DoubleSide }), [0, dy, D / 2 - 16], { rot: [Math.PI / 2, 0, 0], segments: 56 }))
    const drum = hollowCylinder(172, drumDepth, 3, mat('stainless', '#b9bcc0'), { segments: 56 })
    drum.rotation.x = Math.PI / 2
    drum.position.set(0, dy, zd)
    g.add(drum)
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.3
      const lifter = panel(34, 30, drumDepth - 40, mat('plastic', '#d9dcdf'), [0, 0, 0], { edge: 8 })
      lifter.position.set(Math.cos(a) * 156, dy + Math.sin(a) * 156, zd + drumDepth / 2)
      lifter.rotation.z = a + Math.PI / 2
      g.add(lifter)
    }
    const holes: THREE.Mesh[] = []
    const hm = mat('matte', '#1a1a1a')
    for (let r = 30; r < 160; r += 26) {
      const n = Math.round((2 * Math.PI * r) / 26)
      for (let k = 0; k < n; k++) holes.push(cyl(3.5, 3.5, 1, hm, [Math.cos((k / n) * Math.PI * 2) * r, dy + Math.sin((k / n) * Math.PI * 2) * r, zd + 3.6], { rot: [Math.PI / 2, 0, 0], segments: 6 }))
    }
    g.add(merged(holes, hm, { castShadow: false }))
    // Drain-filter flap at the bottom right, with a finger notch; the seam of the plinth.
    g.add(panel(150, 86, 5, trim, [W / 2 - 120, y0 + 84, D / 2 - 5], { edge: 2 }), panel(44, 9, 3, mat('matte', '#3a3b3e'), [W / 2 - 120, y0 + 116, D / 2 - 2.6], { edge: 1.2 }))
    return g
  },
})

export const aircon = defineAsset({
  type: 'aircon',
  label: 'エアコン',
  category: 'appliance',
  description: '壁掛けエアコン。壁に背面をつけ、position yは本体の下端（通常1900〜2000）',
  placement: 'wall',
  elevation: 1950,
  contactShadow: false,
  params: {
    width: p.mm('幅', 700, 950, 800),
    color: p.color('色', '#f6f5f2', { swatches: ['#f6f5f2', '#d7d9dc', '#2f2f31'] }),
  },
  build({ width: W, color }) {
    const body = mat('plastic', color, { roughness: 0.38 })
    const dark = mat('plastic', color === '#2f2f31' ? '#141416' : '#3a3b3e', { roughness: 0.5 })
    const H = 290
    const D = 240
    const g = group()
    // Chassis with eased edges, a separate flat front panel (seam around it), and the top intake.
    g.add(panelOn(W, H, D - 30, body, 0, 0, -15, { edge: 12 }))
    g.add(panelOn(W - 6, H - 80, 22, body, 0, 70, D / 2 - 22, { edge: 8 }))
    const slats: THREE.Mesh[] = []
    for (let k = 0; k < 14; k++) slats.push(panel(W - 60, 3, 6, dark, [0, H - 1, -D / 2 + 30 + k * 11], { edge: 0 }))
    g.add(merged(slats, dark, { castShadow: false }))
    // Outlet under the front: dark cavity, vertical louvres, and the horizontal flap tilted down.
    g.add(panelOn(W - 80, 50, 90, dark, 0, 8, D / 2 - 100, { edge: 4 }))
    const louvres: THREE.Mesh[] = []
    for (let x = -W / 2 + 70; x < W / 2 - 60; x += 32) louvres.push(panel(2.5, 42, 70, mat('plastic', '#cfd0ce'), [x, 32, D / 2 - 70], { edge: 0 }))
    g.add(merged(louvres, mat('plastic', '#cfd0ce'), { castShadow: false }))
    const flap = panel(W - 90, 10, 82, body, [0, 0, 0], { edge: 4 })
    flap.position.set(0, 22, D / 2 - 36)
    flap.rotation.x = deg(28)
    g.add(flap)
    // Display window with a small temperature readout and the status LED.
    g.add(panelOn(70, 18, 2, mat('plastic', '#1f2124', { roughness: 0.2 }), W / 2 - 90, 92, D / 2 - 10.5, { edge: 1 }))
    g.add(cyl(4, 4, 2, mat('emissive', '#7fe0a8', { intensity: 3 }), [W / 2 - 66, 101, D / 2 - 9], { rot: [Math.PI / 2, 0, 0], segments: 12 }))
    g.add(panelOn(60, 2, 1, mat('matte', '#b9bcc0'), -W / 2 + 70, H - 40, D / 2 - 10.6, { edge: 0 }))
    return g
  },
})

// ---- Game consoles and speakers ------------------------------------------------------------------

/** A gamepad lying flat, front facing +Z. Origin: bottom centre. */
function gamepad(color: string, accent: string) {
  const g = group()
  const body = mat('plastic', color, { roughness: 0.35 })
  g.add(rbox(150, 32, 70, 14, body, [0, 18, -5]))
  for (const s of [-1, 1]) {
    const grip = rbox(52, 30, 95, 22, body, [s * 52, 17, 18])
    grip.rotation.y = s * 0.35
    g.add(grip)
    g.add(cyl(11, 9, 10, mat('rubber', '#2a2a2c'), [s * 26, 37, 8], { segments: 16 }))
  }
  for (const [x, z] of [[46, -18], [60, -6], [46, 6], [32, -6]] as const) g.add(cyl(5, 5, 4, mat('plastic', accent, { roughness: 0.3 }), [x, 35, z], { segments: 12 }))
  g.add(panelOn(26, 4, 26, mat('plastic', '#2a2a2c'), -46, 33, -6, { edge: 1 }))
  return g
}

export const gameConsole = defineAsset({
  type: 'gameConsole',
  label: 'ゲーム機',
  category: 'av',
  description: '家庭用ゲーム機とコントローラー。縦型の据え置き機・横置きの箱型・携帯機とドック。テレビ台やデスクに置く',
  placement: 'onTop',
  surfaces: () => [],
  contactShadow: false,
  params: {
    style: p.select('形', { tower: '据え置き（縦長）', box: '箱型', hybrid: '携帯機＋ドック' }, 'tower', { group: '形' }),
    upright: p.bool('縦置き', true, { hint: '据え置き・箱型のとき' }),
    controllers: p.number({ label: 'コントローラーの数', min: 0, max: 2, step: 1, default: 1, group: '形' }),
    color: p.color('本体', '#f4f4f2', { swatches: ['#f4f4f2', '#2b2b2e', '#8e9196', '#c9d6df'] }),
    accent: p.color('差し色', '#2b2b2e', { swatches: ['#2b2b2e', '#e63946', '#1d6fd1', '#f4a300', '#1b998b', '#f4f4f2'] }),
  },
  presets: [
    { name: '黒い箱型（横置き）', params: { style: 'box', upright: false, color: '#2b2b2e', accent: '#1d6fd1' } },
    { name: '携帯機（ドック）', params: { style: 'hybrid', color: '#3a3b3e', accent: '#1b998b', controllers: 0 } },
  ],
  build({ style, upright, controllers, color, accent }) {
    const g = group()
    const shell = mat('plastic', color, { roughness: 0.3 })
    const core = mat('gloss', '#18181a')
    const lamp = mat('emissive', accent === '#2b2b2e' ? '#6fa8ff' : accent, { intensity: 1.4 })
    let padZ = 170
    if (style === 'tower') {
      // A slim box on a small foot, a dark seam down one side and a light strip; lies flat when not upright.
      const body = group()
      body.add(panelOn(85, 340, 260, shell, 0, 0, 0, { edge: 8 }))
      body.add(panelOn(87, 340 - 30, 6, core, 0, 15, 60, { edge: 1 }))
      body.add(panelOn(3, 120, 2, lamp, 30, 200, 130.5, { edge: 0 }))
      body.add(panelOn(60, 9, 3, core, -15, 300, 130.5, { edge: 1 }))
      body.add(panelOn(110, 20, 140, mat('plastic', '#18181a'), 0, -20, 0, { edge: 4 }))
      body.position.y = 20
      if (!upright) {
        body.rotation.z = Math.PI / 2
        body.position.set(190, 50, 0)
        padZ = 200
      }
      g.add(body)
    } else if (style === 'box') {
      const body = group()
      body.add(panelOn(300, 70, 290, shell, 0, 0, 0, { edge: 4 }))
      const vents: THREE.Mesh[] = []
      for (let i = 0; i < 12; i++) vents.push(panelOn(3, 40, 1, core, -130 + i * 8, 15, 145.2, { edge: 0 }))
      body.add(merged(vents, core, { castShadow: false }))
      body.add(panelOn(140, 3, 1, lamp, 50, 33, 145.4, { edge: 0 }))
      body.add(panelOn(260, 6, 250, mat('rubber', '#1a1a1a'), 0, -6, 0, { edge: 2 }))
      body.position.y = 6
      if (upright) {
        body.rotation.z = Math.PI / 2
        body.position.set(41, 150, 0)
      }
      g.add(body)
    } else {
      // Dock with the handheld sitting in it, a controller clipped on each side.
      g.add(panelOn(175, 105, 52, mat('plastic', '#2b2b2e', { roughness: 0.4 }), 0, 0, -10, { edge: 6 }))
      g.add(panelOn(180, 6, 70, mat('rubber', '#1a1a1a'), 0, 0, -10, { edge: 2 }))
      const tablet = group()
      tablet.add(panelOn(175, 102, 14, shell, 0, 0, 0, { edge: 5 }))
      const sc = screenMesh(155, 88, 'wallpaper')
      sc.position.set(0, 51, 7.2)
      tablet.add(sc)
      for (const s of [-1, 1]) tablet.add(panelOn(36, 102, 14, mat('plastic', accent, { roughness: 0.3 }), s * 106, 0, 0, { edge: 8 }))
      tablet.position.set(0, 40, 22)
      g.add(tablet)
      padZ = 140
    }
    const pads = Math.round(controllers)
    for (let i = 0; i < pads; i++) {
      const pad = gamepad(color === '#f4f4f2' && style === 'tower' ? '#f4f4f2' : '#2b2b2e', accent)
      pad.position.set((i - (pads - 1) / 2) * 190 + (style === 'tower' && upright ? 140 : 0), 0, padZ)
      pad.rotation.y = (i ? -1 : 1) * 0.18
      g.add(pad)
    }
    return g
  },
})

/** One speaker cabinet with a woofer and a tweeter, front +Z, origin bottom centre. */
function speakerBox(w: number, h: number, d: number, body: THREE.Material, grille: THREE.Material | null, woofers = 1) {
  const g = group()
  g.add(panelOn(w, h, d, body, 0, 0, 0, { edge: 4, grain: 'y' }))
  const cone = mat('matte', '#1c1c1e', { roughness: 0.8 })
  const ring = mat('plastic', '#2a2a2c', { roughness: 0.4 })
  const wr = Math.min(w * 0.38, h * 0.2)
  const units: [number, number][] = [[h * 0.86, Math.min(w * 0.13, 16)]]
  for (let i = 0; i < woofers; i++) units.push([h * (woofers === 1 ? 0.42 : 0.62 - i * 0.32), wr])
  for (const [y, r] of units) {
    g.add(cyl(r + 6, r + 6, 6, ring, [0, y, d / 2 + 1], { rot: [Math.PI / 2, 0, 0], segments: 32 }))
    const c = lathe([[0, -4], [r * 0.3, -4], [r, 2], [r, 4], [0, 4]], cone, [0, y, d / 2 + 2], { segments: 32 })
    c.rotation.x = Math.PI / 2
    g.add(c)
  }
  if (grille) g.add(panelOn(w - 10, h - 10, 8, grille, 0, 5, d / 2 + 6, { edge: 3 }))
  return g
}

export const speaker = defineAsset({
  type: 'speaker',
  label: 'スピーカー',
  category: 'av',
  description: 'スピーカー。左右ペアのブックシェルフ型・トールボーイ型（床置き）・テレビ前のサウンドバー・小さなスマートスピーカー。ペアは間隔を変えられる（1 アイテムで 2 台）',
  placement: 'onTop',
  contactShadow: false,
  params: {
    style: p.select('形', { bookshelf: 'ブックシェルフ（ペア）', tower: 'トールボーイ（ペア・床置き）', soundbar: 'サウンドバー', smart: 'スマートスピーカー' }, 'bookshelf', { group: '形' }),
    size: p.number({ label: '大きさ', min: 70, max: 140, step: 5, default: 100, unit: '%', group: 'サイズ' }),
    spacing: p.mm('ペアの間隔', 250, 2400, 900, { hint: '左右のスピーカーの中心どうしの距離' }),
    grille: p.bool('ネット', false, { hint: '前面の布のカバー' }),
    color: p.color('本体', '#6b4a34', { swatches: ['#6b4a34', '#b8875a', '#f4f4f2', '#2b2b2e', '#8e9196'] }),
    grilleColor: p.color('ネットの色', '#2f2f31', { swatches: ['#2f2f31', '#8c8a86', '#d9d2c5', '#3d4a5c'] }),
  },
  presets: [
    { name: 'デスク用の小型ペア', params: { size: 75, spacing: 700, color: '#f4f4f2', grille: true, grilleColor: '#d9d2c5' } },
    { name: 'トールボーイ', params: { style: 'tower', spacing: 1800, color: '#2b2b2e' } },
    { name: 'サウンドバー', params: { style: 'soundbar', color: '#2b2b2e', grille: true } },
    { name: 'スマートスピーカー', params: { style: 'smart', color: '#d9d2c5', grilleColor: '#8c8a86' } },
  ],
  surfaces: (q) => {
    // Small things can stand on a pair's tops; the soundbar and smart speaker stay bare.
    if (q.style !== 'bookshelf' && q.style !== 'tower') return []
    const k = q.size / 100
    const [w, h, d] = q.style === 'tower' ? [200 * k, 950 * k, 280 * k] : [170 * k, 280 * k, 220 * k]
    return [-1, 1].map((s) => ({ y: h, minX: (s * q.spacing) / 2 - w / 2, maxX: (s * q.spacing) / 2 + w / 2, minZ: -d / 2, maxZ: d / 2, label: s < 0 ? '左の上面' : '右の上面' }))
  },
  solids: (q) => {
    const k = q.size / 100
    if (q.style === 'soundbar' || q.style === 'smart') return []
    // A pair: two cabinets with free space between them (a TV or a monitor can sit there).
    const [w, h, d] = q.style === 'tower' ? [200 * k, 950 * k, 280 * k] : [170 * k, 280 * k, 220 * k]
    return [-1, 1].map((s) => ({ min: { x: (s * q.spacing) / 2 - w / 2, y: 0, z: -d / 2 }, max: { x: (s * q.spacing) / 2 + w / 2, y: h, z: d / 2 + (q.grille ? 10 : 6) } }))
  },
  build({ style, size, spacing, grille, color, grilleColor }) {
    const g = group()
    const k = size / 100
    const wood = color === '#f4f4f2' || color === '#2b2b2e' || color === '#8e9196' ? mat('matte', color, { roughness: 0.5 }) : mat('wood', color)
    const net = grille ? mat('fabric', grilleColor) : null
    if (style === 'bookshelf' || style === 'tower') {
      const [w, h, d] = style === 'tower' ? [200 * k, 950 * k, 280 * k] : [170 * k, 280 * k, 220 * k]
      for (const s of [-1, 1]) {
        const b = speakerBox(w, h, d, wood, net, style === 'tower' ? 2 : 1)
        b.position.x = (s * spacing) / 2
        g.add(b)
        if (style === 'tower') for (const fx of [-1, 1]) for (const fz of [-1, 1]) g.add(cyl(8, 3, 14, mat('chrome', '#d9dcdf'), [(s * spacing) / 2 + fx * (w / 2 - 15), -14, fz * (d / 2 - 20)], { segments: 12 }))
      }
      if (style === 'tower') g.children.forEach((c) => (c.position.y += 14))
    } else if (style === 'soundbar') {
      const W = 900 * k
      g.add(panelOn(W, 62 * k, 100 * k, mat('plastic', color, { roughness: 0.45 }), 0, 0, 0, { edge: 18 * k }))
      g.add(panelOn(W - 30, 46 * k, 4, net ?? mat('matte', '#1c1c1e'), 0, 8 * k, 50 * k, { edge: 2 }))
      g.add(panelOn(10, 3, 1, mat('emissive', '#f4f4f2', { intensity: 1 }), W / 2 - 80, 50 * k, 52 * k + 2, { edge: 0 }))
    } else {
      const r = 50 * k
      g.add(cyl(r, r, 150 * k, mat('fabric', grilleColor), [0, 75 * k, 0], { segments: 40 }))
      g.add(cyl(r - 2, r - 2, 6, mat('plastic', color, { roughness: 0.35 }), [0, 150 * k + 3, 0], { segments: 40 }))
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.7, 2, 6, 40), mat('emissive', '#7fc4ff', { intensity: 1.2 }))
      ring.rotation.x = Math.PI / 2
      ring.position.y = 150 * k + 6
      g.add(ring)
    }
    return g
  },
})
