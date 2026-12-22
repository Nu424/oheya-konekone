import * as THREE from 'three'
import { mat, printedMat } from '../../three/materials'
import { drawnTexture } from '../../three/textures'
import { box, cyl, deg, group, lathe, merged, panel, panelOn, tube } from '../kit'
import { p } from '../params'
import { hollowBox, hollowCylinder } from '../parts'
import { defineAsset } from '../types'

/** Small kitchen appliances that sit on racks, counters and shelves. */

const WHITES = ['#f4f4f2', '#e9e6df', '#2b2b2e', '#c9ccd0', '#c94a3c', '#9fb5a5']

export const microwave = defineAsset({
  type: 'microwave',
  label: '電子レンジ',
  category: 'kitchen',
  description: '電子レンジ・オーブンレンジ。レンジ台や棚の段、冷蔵庫の上に置く。上にも物を置ける',
  placement: 'onTop',
  params: {
    size: p.select('大きさ', { compact: '単機能 (17L)', oven: 'オーブンレンジ (26L)' }, 'compact', { group: 'サイズ' }),
    door: p.select('扉', { side: '横開き', drop: '縦開き（下に倒す）' }, 'side', { group: '形' }),
    open: p.number({ label: '扉の開き', min: 0, max: 1, step: 0.05, default: 0, group: '形' }),
    color: p.color('本体', '#f4f4f2', { swatches: WHITES }),
  },
  surfaces: ({ size }) => {
    const [W, , D] = microSize(size)
    return [{ y: microSize(size)[1], minX: -W / 2 + 15, maxX: W / 2 - 15, minZ: -D / 2 + 15, maxZ: D / 2 - 15, label: '天面' }]
  },
  build({ size, door, open, color }) {
    const [W, H, D] = microSize(size)
    const body = mat('powder', color)
    const dark = mat('plastic', '#1b1c1f', { roughness: 0.3 })
    const g = group()
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(cyl(10, 10, 8, mat('rubber', '#2a2a2a'), [sx * (W / 2 - 30), 4, sz * (D / 2 - 40)], { segments: 12 }))
    // Front: door with a dark window on the left, control panel on the right.
    const panelW = Math.min(120, W * 0.24)
    const doorW = W - panelW - 6
    const dx = -W / 2 + doorW / 2 + 3
    // Body: an enamel-lined cavity behind the door (hollow, so an open door shows the inside) and a
    // solid block behind the control panel.
    const cavW = doorW + 6
    const cav = hollowBox(cavW, H - 8, D - 20, 12, body, { inner: mat('matte', '#e8e6df'), edge: 6 })
    cav.position.set(-W / 2 + cavW / 2, 8, -10)
    g.add(cav)
    g.add(panelOn(W - cavW, H - 8, D - 20, body, W / 2 - (W - cavW) / 2, 8, -10, { edge: 6 }))
    // Turntable, its roller ring and the lamp.
    g.add(cyl(doorW * 0.34, doorW * 0.34, 4, mat('glass', '#cfe2ea', { opacity: 0.5 }), [dx, 34, -10], { segments: 40 }))
    g.add(cyl(doorW * 0.2, doorW * 0.2, 8, mat('plastic', '#5a5a5a'), [dx, 26, -10], { open: true, segments: 32 }))
    g.add(panelOn(40, 3, 30, mat('emissive', '#fff3dc', { intensity: open > 0.05 ? 1.5 : 0.05 }), dx + doorW * 0.3, H - 24, -D / 2 + 60, { edge: 1 }))
    g.add(panelOn(panelW - 6, H - 22, 6, dark, W / 2 - panelW / 2 - 3, 15, D / 2 - 20 + 3, { edge: 2 }))
    const print = new THREE.Mesh(new THREE.PlaneGeometry(panelW * 0.78, H * 0.62), microPanel(size))
    print.position.set(W / 2 - panelW / 2 - 3, H * 0.6, D / 2 - 13)
    g.add(print)
    g.add(cyl(18, 18, 8, mat('chrome', '#cfd2d5'), [W / 2 - panelW / 2 - 3, 50, D / 2 - 7], { rot: [Math.PI / 2, 0, 0], segments: 24 }))
    const leaf = new THREE.Group()
    const dh = H - 22
    leaf.add(panelOn(doorW, dh, 10, body, 0, 0, 5, { edge: 3 }))
    // The window: black glass, its perforated screen a shade lighter behind it.
    leaf.add(panelOn(doorW * 0.8, dh * 0.76, 3, mat('gloss', '#121316', { roughness: 0.12 }), -doorW * 0.06, dh * 0.12, 9.5, { edge: 1.2 }))
    leaf.add(panelOn(doorW * 0.62, dh * 0.52, 0.6, mat('gloss', '#26282c', { roughness: 0.25 }), -doorW * 0.06, dh * 0.24, 12.8, { edge: 0 }))
    // Handle: a vertical grip on side-opening doors, a bar on top for drop-down doors.
    if (door === 'side') leaf.add(panelOn(16, dh * 0.7, 14, body, doorW / 2 - 16, dh * 0.15, 14, { edge: 5 }))
    else leaf.add(panelOn(doorW * 0.7, 16, 14, body, 0, dh - 30, 14, { edge: 5 }))
    const pivot = new THREE.Group()
    if (door === 'side') {
      pivot.position.set(dx - doorW / 2, 15, D / 2 - 20)
      leaf.position.x = doorW / 2
      pivot.rotation.y = -deg(open * 95)
    } else {
      pivot.position.set(dx, 15, D / 2 - 20)
      pivot.rotation.x = deg(open * 88)
    }
    pivot.add(leaf)
    g.add(pivot)
    return g
  },
})

/** The printed control panel: a clock, a column of keys and the dial's ticks. */
function microPanel(size: string) {
  const keys = size === 'oven' ? ['あたため', 'オーブン', 'グリル', '解凍', 'とりけし'] : ['あたため', '飲みもの', '解凍', 'とりけし']
  return printedMat(
    `micro-${size}`,
    drawnTexture(`micro-${size}`, 192, 384, (ctx, w, h) => {
      ctx.fillStyle = '#17181b'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#0a120f'
      ctx.fillRect(16, 14, w - 32, 70)
      ctx.fillStyle = '#8fe8bd'
      ctx.font = 'bold 54px monospace'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('12:30', w / 2, 51)
      const step = (h - 110) / keys.length
      keys.forEach((k, i) => {
        const y = 104 + i * step
        ctx.strokeStyle = i ? '#6d7075' : '#e8835c'
        ctx.lineWidth = 2
        ctx.strokeRect(20, y, w - 40, step - 12)
        ctx.fillStyle = '#d9dcdf'
        ctx.font = '24px sans-serif'
        ctx.fillText(k, w / 2, y + (step - 12) / 2 + 1)
      })
    }),
    'gloss',
  )
}

function microSize(size: string): [number, number, number] {
  return size === 'oven' ? [490, 345, 420] : [460, 280, 350]
}

export const riceCooker = defineAsset({
  type: 'riceCooker',
  label: '炊飯器',
  category: 'kitchen',
  description: '炊飯器。レンジ台や棚、キッチンのカウンターに置く',
  placement: 'onTop',
  surfaces: () => [],
  params: {
    size: p.select('大きさ', { small: '3合', medium: '5.5合' }, 'small', { group: 'サイズ' }),
    open: p.bool('フタを開ける', false),
    color: p.color('本体', '#f4f4f2', { swatches: WHITES }),
  },
  build({ size, open, color }) {
    const s = size === 'medium' ? 1.15 : 1
    const W = 250 * s
    const D = 300 * s
    const H = 200 * s
    const body = mat('plastic', color, { roughness: 0.32 })
    const g = group()
    // Rounded body: a lathe profile scaled into an oval.
    const shell = lathe(
      [
        [0, 0],
        [0.44, 0],
        [0.5, 0.06],
        [0.5, 0.8],
        [0.46, 0.92],
        // A well for the inner pot, so the cooker is hollow when the lid opens.
        [0.4, 0.92],
        [0.4, 0.3],
        [0, 0.3],
      ],
      body,
      [0, 0, 0],
      { segments: 40 },
    )
    shell.scale.set(W, H, D)
    g.add(shell)
    // Front control panel with a small display.
    // A flush control panel on the curved front, with a small display.
    g.add(panel(W * 0.34, H * 0.24, 6, mat('plastic', '#2b2b2e', { roughness: 0.3 }), [0, H * 0.5, D / 2 - 2.5], { edge: 3 }))
    g.add(box(W * 0.2, H * 0.07, 1, mat('emissive', '#ffb36b', { intensity: 0.6 }), [0, H * 0.53, D / 2 + 1]))
    for (const s of [-1, 0, 1]) g.add(cyl(5, 5, 2, mat('plastic', '#d9dcdf'), [s * 22, H * 0.43, D / 2 + 1], { rot: [Math.PI / 2, 0, 0], segments: 12 }))
    // Lid with the release button; hinged at the back.
    const lid = new THREE.Group()
    const top = lathe(
      [
        [0, 0],
        [0.47, 0],
        [0.44, 0.06],
        [0.3, 0.1],
        [0, 0.11],
      ],
      body,
      [0, 0, 0],
      { segments: 40 },
    )
    top.scale.set(W, H, D)
    top.position.z = D / 2
    lid.add(top)
    lid.add(panel(W * 0.22, 14, 34, mat('plastic', '#d9dcdf'), [0, H * 0.04, D * 0.9], { edge: 6 }))
    lid.position.set(0, H * 0.92, -D / 2)
    lid.rotation.x = open ? -deg(80) : 0
    g.add(lid)
    // Inner pot (dark non-stick inside, a lip on the rim) with rice in it.
    const pot = hollowCylinder(W * 0.36, H * 0.6, 3, mat('metal', '#3a3b3e', { roughness: 0.45 }), { lip: 6 })
    pot.position.y = H * 0.3
    pot.scale.z = D / W
    g.add(pot)
    const rice = cyl(W * 0.355, W * 0.355, 4, mat('ceramic', '#f7f4ec', { roughness: 0.8 }), [0, H * 0.72, 0], { segments: 32 })
    rice.scale.z = D / W
    g.add(rice)
    return g
  },
})

export const kettle = defineAsset({
  type: 'kettle',
  label: '電気ケトル',
  category: 'kitchen',
  description: '電気ケトル（台座つき）。カウンターや棚に置く',
  placement: 'onTop',
  surfaces: () => [],
  params: {
    style: p.select('形', { round: '丸い', slim: 'ドリップ（細口）' }, 'round', { group: '形' }),
    color: p.color('本体', '#2b2b2e', { swatches: [...WHITES, '#d7d9dc'] }),
  },
  build({ style, color }) {
    const g = group()
    const body = color === '#d7d9dc' ? mat('stainless', color) : mat('plastic', color, { roughness: 0.3 })
    g.add(cyl(88, 92, 18, mat('plastic', '#1f1f22', { roughness: 0.4 }), [0, 9, 0], { segments: 36 }))
    if (style === 'round') {
      g.add(
        lathe(
          [
            [0, 18],
            [78, 18],
            [84, 60],
            [80, 170],
            [64, 200],
            [0, 205],
          ],
          body,
          [0, 0, 0],
          { segments: 40 },
        ),
      )
      g.add(cyl(30, 30, 14, mat('plastic', '#3a3b3e'), [0, 205, 0], { segments: 24 }))
      // Handle on the back, spout at the front.
      g.add(tube([[0, 55, -78], [0, 62, -128], [0, 165, -128], [0, 182, -66]], 13, mat('plastic', '#1f1f22', { roughness: 0.35 }), { segments: 28, tension: 0.4 }))
      // Spout: a short tapered tube rising forward from the upper front.
      const spout = cyl(9, 20, 80, body, [0, 0, 0], { segments: 18 })
      spout.position.set(0, 168, 92)
      spout.rotation.x = deg(52)
      g.add(spout)
    } else {
      g.add(cyl(62, 66, 160, body, [0, 98, 0], { segments: 36 }))
      g.add(cyl(52, 62, 14, body, [0, 185, 0], { segments: 36 }))
      g.add(cyl(14, 14, 18, mat('wood', '#6b4a34'), [0, 200, 0], { segments: 16 }))
      g.add(tube([[0, 70, -60], [0, 80, -100], [0, 170, -100], [0, 180, -58]], 10, mat('wood', '#6b4a34'), { segments: 24, tension: 0.4 }))
      // Gooseneck spout.
      g.add(tube([[0, 40, 60], [0, 60, 110], [0, 140, 140], [0, 190, 175]], 6, body, { segments: 30, tension: 0.5 }))
    }
    return g
  },
})

export const toaster = defineAsset({
  type: 'toaster',
  label: 'トースター',
  category: 'kitchen',
  description: 'オーブントースター。レンジ台や棚、カウンターに置く。上にも物を置ける',
  placement: 'onTop',
  params: {
    open: p.bool('扉を開ける', false),
    color: p.color('本体', '#f4f4f2', { swatches: WHITES }),
  },
  surfaces: () => [{ y: 220, minX: -150, maxX: 150, minZ: -110, maxZ: 110, label: '天面' }],
  build({ open, color }) {
    const g = group()
    const body = mat('powder', color)
    const W = 360
    const D = 280
    const chamberW = 270
    // Chamber (hollow, enamelled, with a wire rack and heater rods) and the control column.
    const ch = hollowBox(chamberW, 212, D, 10, body, { inner: mat('matte', '#3a3936'), edge: 5 })
    ch.position.set(-W / 2 + chamberW / 2, 8, 0)
    g.add(ch)
    g.add(panelOn(W - chamberW, 212, D, body, W / 2 - (W - chamberW) / 2, 8, 0, { edge: 5 }))
    const steel = mat('chrome', '#cfd2d5', { roughness: 0.2 })
    const rack: THREE.Mesh[] = []
    for (let x = -chamberW / 2 + 30; x < chamberW / 2 - 20; x += 18) rack.push(cyl(1.5, 1.5, D - 40, steel, [-W / 2 + chamberW / 2 + x, 80, 0], { rot: [Math.PI / 2, 0, 0], segments: 6 }))
    g.add(merged(rack, steel, { castShadow: false }))
    for (const y of [30, 190]) g.add(cyl(5, 5, chamberW - 30, mat('emissive', '#ff8a3d', { intensity: open ? 0.6 : 0.3 }), [-W / 2 + chamberW / 2, y, -40], { rot: [0, 0, Math.PI / 2], segments: 10 }))
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(cyl(8, 8, 8, mat('rubber', '#2a2a2a'), [sx * 150, 4, sz * 110], { segments: 12 }))
    // Drop-down glass door with its handle.
    const door = new THREE.Group()
    // A real window: a frame of four rails around smoked glass, the rack and the heaters showing through.
    const dw = chamberW - 6
    door.add(panelOn(dw, 24, 8, body, 0, 0, 4, { edge: 2 }), panelOn(dw, 40, 8, body, 0, 150, 4, { edge: 2 }))
    for (const s of [-1, 1]) door.add(panelOn(22, 126, 8, body, s * (dw / 2 - 11), 24, 4, { edge: 0 }))
    door.add(panelOn(dw - 40, 130, 2, mat('glass', '#3a2f28', { opacity: 0.32 }), 0, 22, 4, { edge: 0 }))
    door.add(panelOn(chamberW - 60, 12, 14, mat('stainless', '#c9ccd0'), 0, 165, 12, { edge: 5 }))
    const pivot = new THREE.Group()
    pivot.position.set(-W / 2 + chamberW / 2, 14, D / 2)
    pivot.rotation.x = open ? deg(85) : 0
    pivot.add(door)
    g.add(pivot)
    for (const y of [70, 130]) g.add(cyl(16, 16, 14, mat('plastic', '#2b2b2e'), [W / 2 - 45, y, D / 2 + 6], { rot: [Math.PI / 2, 0, 0], segments: 20 }))
    return g
  },
})

export const coffeeMaker = defineAsset({
  type: 'coffeeMaker',
  label: 'コーヒーメーカー',
  category: 'kitchen',
  description: 'コーヒーメーカー。ガラスポットのドリップ式・カプセル式・豆から挽く全自動。カウンターや棚に置く',
  placement: 'onTop',
  surfaces: () => [],
  params: {
    style: p.select('形', { drip: 'ドリップ（ガラスポット）', capsule: 'カプセル式', auto: '全自動（ミル付き）' }, 'drip', { group: '形' }),
    color: p.color('本体', '#2b2b2e', { swatches: [...WHITES, '#d7d9dc'] }),
    cup: p.bool('カップ', true, { hint: 'カプセル式・全自動の注ぎ口の下に置くカップ' }),
  },
  presets: [
    { name: '白いドリップ', params: { color: '#f4f4f2' } },
    { name: 'カプセル（赤）', params: { style: 'capsule', color: '#c94a3c' } },
    { name: '全自動（シルバー）', params: { style: 'auto', color: '#d7d9dc' } },
  ],
  build({ style, color, cup }) {
    const g = group()
    const body = color === '#d7d9dc' ? mat('stainless', color) : mat('plastic', color, { roughness: 0.32 })
    const dark = mat('plastic', '#1f1f22', { roughness: 0.4 })
    const steel = mat('stainless', '#d4d7da')
    const glass = mat('glass', '#e8eef0', { opacity: 0.35 })
    const coffee = mat('gloss', '#2a160c')
    const mug = (x: number, y: number, z: number) => {
      const m = hollowCylinder(38, 90, 4, mat('ceramic', '#f7f5f0'), { segments: 28 })
      m.position.set(x, y, z)
      g.add(m, tube([[x + 36, y + 70, z], [x + 62, y + 62, z], [x + 62, y + 30, z], [x + 36, y + 22, z]], 6, mat('ceramic', '#f7f5f0'), { segments: 16, tension: 0.4 }))
    }
    if (style === 'drip') {
      // Base with a warming plate, a tower at the back holding the tank, and a head over the jug.
      g.add(panelOn(180, 40, 240, body, 0, 0, 10, { edge: 8 }))
      g.add(cyl(62, 62, 3, dark, [0, 41.5, 45], { segments: 32 }))
      g.add(panelOn(180, 330, 90, body, 0, 0, -75, { edge: 10 }))
      g.add(panelOn(150, 200, 4, mat('acrylic', '#cfd9dc', { opacity: 0.5 }), 0, 90, -29, { edge: 2 })) // water window
      g.add(panelOn(190, 55, 230, body, 0, 300, 5, { edge: 12 }))
      g.add(cyl(48, 40, 30, dark, [0, 285, 45], { segments: 28 })) // filter basket
      // Glass jug with coffee inside, a black collar and a handle.
      g.add(lathe([[0, 0], [58, 0], [64, 30], [62, 120], [50, 150], [40, 165], [0, 165]], glass, [0, 43, 45], { segments: 36 }))
      g.add(lathe([[0, 0], [56, 0], [61, 28], [60, 70], [0, 70]], coffee, [0, 45, 45], { segments: 32 }))
      g.add(cyl(44, 52, 22, dark, [0, 43 + 150, 45], { segments: 32 }))
      g.add(tube([[0, 190, 95], [0, 185, 128], [0, 90, 128], [0, 80, 102]], 9, dark, { segments: 24, tension: 0.4 }))
      g.add(panelOn(16, 10, 6, mat('emissive', '#ff6b3d', { intensity: 1.2 }), 60, 20, 131, { edge: 1 }))
    } else if (style === 'capsule') {
      // Narrow upright body, a lever on top, a drip tray that folds out at the front.
      g.add(panelOn(130, 270, 240, body, 0, 0, -50, { edge: 18 }))
      g.add(panelOn(118, 50, 140, dark, 0, 270, 40, { edge: 14 })) // lever head
      g.add(cyl(14, 14, 50, steel, [0, 262, 105], { segments: 16 })) // spout
      g.add(panelOn(120, 14, 150, dark, 0, 18, 110, { edge: 3 }))
      g.add(panelOn(110, 2, 140, steel, 0, 32, 110, { edge: 1 }))
      g.add(panelOn(110, 160, 6, mat('acrylic', '#cfd9dc', { opacity: 0.5 }), 0, 60, -173, { edge: 2 })) // tank behind
      if (cup) mug(0, 34, 110)
    } else {
      // Fully automatic: a box with a bean hopper on top, a spout column and a display.
      g.add(panelOn(250, 340, 400, body, 0, 0, -10, { edge: 10 }))
      g.add(panelOn(170, 6, 330, dark, 0, 340, -20, { edge: 3 }))
      g.add(cyl(55, 55, 30, mat('acrylic', '#7a5a46', { opacity: 0.6 }), [-50, 360, -110], { segments: 28 })) // hopper lid
      g.add(panelOn(140, 120, 50, dark, 0, 120, 205, { edge: 6 })) // spout column front
      g.add(cyl(9, 9, 20, steel, [0, 110, 215], { segments: 16 }))
      g.add(panelOn(200, 12, 120, dark, 0, 0, 230, { edge: 3 })) // drip tray
      g.add(panelOn(196, 2, 116, steel, 0, 12, 230, { edge: 1 }))
      g.add(panelOn(160, 50, 2, mat('screen', '#2c3a48'), 0, 270, 191, { edge: 1 }))
      for (const s of [-1, 1]) g.add(cyl(10, 10, 6, steel, [s * 100, 295, 191], { rot: [Math.PI / 2, 0, 0], segments: 18 }))
      if (cup) mug(0, 14, 230)
    }
    return g
  },
})
