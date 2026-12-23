import * as THREE from 'three'
import { mat, printedMat } from '../../three/materials'
import { drawnTexture } from '../../three/textures'
import { cyl, deg, group, lathe, merged, panel, panelOn, tube } from '../kit'
import { p } from '../params'
import { hollowBox, hollowCylinder, roundedBody, printedFace } from '../parts'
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
    g.add(panelOn(40, 3, 30, mat('emissive', '#fff3dc', { intensity: open > 0.05 ? 1.5 : 0.05 }), dx + doorW * 0.3, H - 15.5, -D / 2 + 60, { edge: 1 }))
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
    const s = size === 'medium' ? 1.12 : 1
    const W = 248 * s
    const D = 300 * s
    const H = 168 * s
    const R = 78 * s
    const light = !['#2b2b2e', '#c94a3c'].includes(color)
    const body = color === '#c9ccd0' ? mat('stainless', color) : mat('plastic', color, { roughness: 0.28 })
    const trim = mat('plastic', light ? '#b9bcbf' : '#1c1c1f', { roughness: 0.4 })
    const g = group()
    // Body: rounded corners, a slight belly, and a well for the pot.
    g.add(roundedBody(W, D, R, [[W / 2 - 1, 0], [22, 0], [16, 3], [6, 16], [1, 50], [0, 90], [2, H - 14], [5, H - 4], [10, H], [22, H], [26, H - 4], [27, 40], [40, 32], [W / 2 - 1, 30]], body))
    g.add(roundedBody(W + 2, D + 2, R, [[14, 1], [9, 6], [3.5, 20], [4.5, 21]], trim))
    // Steam-side hinge housing at the back.
    g.add(panelOn(W * 0.46, 40, 26, body, 0, H - 24, -D / 2 + 6, { edge: 8 }))
    // Carrying handle: an arch lying back along the sides.
    const hy = H - 26
    g.add(tube([[-W / 2 - 3, hy, 10], [-W / 2 - 5, hy + 8, -D * 0.3], [-W * 0.4, hy + 14, -D / 2 - 14], [0, hy + 16, -D / 2 - 22], [W * 0.4, hy + 14, -D / 2 - 14], [W / 2 + 5, hy + 8, -D * 0.3], [W / 2 + 3, hy, 10]], 6.5, trim, { segments: 60, tension: 0.5 }))
    for (const e of [-1, 1]) g.add(cyl(13, 13, 8, trim, [e * (W / 2 + 1), hy, 10], { rot: [0, 0, Math.PI / 2], segments: 20 }))
    // Inner pot: thick walled, a rolled rim, grey ceramic inside, with rice in it.
    const pot = hollowCylinder(W * 0.355, H - 40, 4, mat('metal', '#4a4644', { roughness: 0.4 }), { lip: 9 })
    pot.position.y = 38
    pot.scale.z = (D - 62) / (W - 62)
    g.add(pot)
    const rice = lathe([[0, 6], [W * 0.2, 5], [W * 0.33, 0], [W * 0.34, -4], [0, -4]], mat('ceramic', '#f7f4ec', { roughness: 0.85 }), [0, H * 0.66, 0], { segments: 32 })
    rice.scale.z = pot.scale.z
    g.add(rice)
    // Lid: a gently domed cap that overhangs the body, with the controls printed on its sloping front.
    const lid = new THREE.Group()
    const cap = roundedBody(W, D, R, [[W / 2 - 1, 2], [9, 2], [3, 5], [1, 14], [4, 26], [13, 37], [30, 43], [60, 46], [W / 2 - 1, 47]], body)
    cap.position.z = D / 2
    lid.add(cap)
    const pw = W * 0.6
    const ph = 74 * s
    const plate = panel(pw + 10, ph + 10, 3, mat('gloss', light ? '#24262a' : '#101114', { roughness: 0.2 }), [0, 47.5, D * 0.76], { edge: 1.4 })
    plate.rotation.x = -Math.PI / 2 + 0.09
    lid.add(plate)
    const face = printedFace('rice-cooker', pw, ph, (ctx, w, h) => {
      ctx.fillStyle = '#1b1d20'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#c5d3c4'
      ctx.fillRect(w * 0.3, h * 0.1, w * 0.4, h * 0.46)
      ctx.fillStyle = '#20302a'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = `bold ${h * 0.26}px monospace`
      ctx.fillText('7:00', w / 2, h * 0.35)
      ctx.font = `${h * 0.1}px sans-serif`
      const key = (x: number, y: number, t: string, c: string) => {
        ctx.strokeStyle = c
        ctx.lineWidth = 2.5
        ctx.beginPath()
        ctx.ellipse(x, y, w * 0.095, h * 0.13, 0, 0, Math.PI * 2)
        ctx.stroke()
        ctx.fillStyle = c
        ctx.fillText(t, x, y)
      }
      key(w * 0.14, h * 0.34, '保温', '#d9dcdf')
      key(w * 0.86, h * 0.34, '炊飯', '#ef8f62')
      ;['予約', 'お米', 'メニュー', '時', '分'].forEach((t, i) => key(w * (0.14 + i * 0.18), h * 0.79, t, '#aeb3b8'))
    })
    face.position.set(0, 47.5 + 1.8, D * 0.76 + 0.15)
    face.rotation.x = -Math.PI / 2 + 0.09
    lid.add(face)
    // Steam vent towards the back, and the catch at the front.
    lid.add(roundedBody(W * 0.34, 52, 16, [[20, 0], [4, 0], [0, 3], [0, 8], [5, 11], [25, 11]], trim).translateY(43).translateZ(D * 0.3))
    const vents: THREE.Mesh[] = []
    for (let k = 0; k < 5; k++) vents.push(panel(5, 2, 22, mat('matte', '#17181a'), [(k - 2) * 12, 54, D * 0.3], { edge: 0.6 }))
    lid.add(merged(vents, mat('matte', '#17181a'), { castShadow: false }))
    lid.add(panel(W * 0.26, 13, 22, trim, [0, 17, D - 6], { edge: 5 }))
    // Inside of the lid: a steel plate with its packing.
    const under = cyl(W * 0.36, W * 0.36, 6, mat('stainless', '#c9ccd0'), [0, 0, D / 2], { segments: 40 })
    under.scale.z = pot.scale.z
    const seal = new THREE.Mesh(new THREE.TorusGeometry(W * 0.36, 5, 8, 48), mat('rubber', '#55585c'))
    seal.rotation.x = Math.PI / 2
    seal.scale.y = pot.scale.z
    seal.position.set(0, 0, D / 2)
    lid.add(under, seal)
    lid.position.set(0, H, -D / 2)
    lid.rotation.x = open ? -deg(82) : 0
    g.add(lid)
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
    const black = mat('plastic', '#1f1f22', { roughness: 0.4 })
    // Power base: a flat dish with a cable leaving at the back, and the coupling in the middle.
    g.add(lathe([[0, 0], [90, 0], [92, 5], [88, 13], [74, 17], [0, 17]], black, [0, 0, 0], { segments: 44 }), cyl(24, 24, 8, black, [0, 19, 0], { segments: 24 }))
    g.add(tube([[0, 6, -86], [14, 4, -112], [46, 4, -120], [70, 4, -108]], 3.5, black, { segments: 24, tension: 0.5 }))
    if (style === 'round') {
      // The jug: a smooth belly whose rim is drawn out into a beak at the front.
      const jug = lathe([[0, 20], [70, 20], [79, 24], [83, 40], [84, 70], [80, 120], [72, 165], [67, 190], [66, 202], [62, 203], [61, 196], [0, 194]], body, [0, 0, 0], { segments: 64 })
      const pos = jug.geometry.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < pos.count; i++) {
        const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)]
        const q = Math.hypot(x, z)
        if (y < 118 || q < 40) continue
        const k = Math.exp(-Math.pow(Math.atan2(x, z) / 0.36, 2)) * Math.pow((y - 118) / 84, 1.5)
        pos.setXYZ(i, x * (1 - 0.1 * k), y + 5 * k, z + 42 * k)
      }
      jug.geometry.computeVertexNormals()
      g.add(jug)
      // Lid with a push button, handle with the switch at its foot, water window on the side.
      g.add(lathe([[0, 0], [60, 0], [61, 6], [50, 13], [0, 17]], black, [0, 194, 0], { segments: 40 }), panelOn(34, 7, 22, mat('plastic', '#3a3b3e'), 0, 208, -34, { edge: 3 }))
      g.add(tube([[0, 200, -56], [0, 210, -92], [0, 196, -124], [0, 120, -134], [0, 60, -118], [0, 42, -78]], 12, black, { segments: 44, tension: 0.5 }))
      g.add(panel(20, 8, 24, mat('emissive', '#7db4e8', { intensity: 0.5 }), [0, 44, -112], { edge: 3 }))
      const win = panel(14, 92, 4, mat('gloss', '#5e6b74', { roughness: 0.15 }), [80, 98, 0], { edge: 1.8 })
      win.rotation.set(0, Math.PI / 2, 0)
      win.rotateX(-0.06)
      g.add(win)
      for (const [y, x] of [[70, 83], [98, 81.5], [126, 79.5]]) g.add(panel(1.5, 1.5, 9, mat('plastic', '#e9edf0'), [x + 1, y, 0], { edge: 0 }))
    } else {
      // Drip kettle: a low cone with a long gooseneck that starts near the bottom and tapers.
      g.add(lathe([[0, 20], [76, 20], [80, 26], [78, 50], [58, 148], [54, 158], [50, 159], [0, 158]], body, [0, 0, 0], { segments: 48 }))
      g.add(lathe([[0, 0], [49, 0], [47, 6], [14, 11], [0, 11]], body, [0, 159, 0], { segments: 40 }), cyl(5, 5, 10, black, [0, 173, 0], { segments: 12 }), lathe([[0, 0], [10, 0], [15, 8], [13, 19], [0, 22]], mat('wood', '#6b4a34'), [0, 176, 0], { segments: 20 }))
      const wood = mat('wood', '#6b4a34')
      g.add(tube([[0, 146, -52], [0, 158, -76], [0, 156, -100]], 5, body, { segments: 14, tension: 0.5 }), tube([[0, 160, -84], [0, 160, -112], [0, 130, -124], [0, 72, -118]], 10, wood, { segments: 30, tension: 0.5 }))
      const neck = new THREE.CatmullRomCurve3(([[0, 44, 66], [0, 48, 98], [0, 88, 124], [0, 140, 132], [0, 172, 150], [0, 176, 172], [0, 166, 186]] as const).map((q) => new THREE.Vector3(...q)), false, 'catmullrom', 0.5)
      const geo = new THREE.TubeGeometry(neck, 50, 6, 14, false)
      const pos = geo.attributes.position as THREE.BufferAttribute
      const nor = geo.attributes.normal as THREE.BufferAttribute
      for (let i = 0; i < pos.count; i++) {
        const k = 6 * Math.pow(1 - Math.floor(i / 15) / 50, 2)
        pos.setXYZ(i, pos.getX(i) + nor.getX(i) * k, pos.getY(i) + nor.getY(i) * k, pos.getZ(i) + nor.getZ(i) * k)
      }
      const spout = new THREE.Mesh(geo, body)
      spout.castShadow = true
      g.add(spout)
      // Temperature control on the base.
      const ui = printedFace('kettle-ui', 60, 14, (ctx, w, h) => {
        ctx.fillStyle = '#101113'
        ctx.fillRect(0, 0, w, h)
        ctx.fillStyle = '#ffb37a'
        ctx.font = `bold ${h * 0.7}px monospace`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('− 92℃ +', w / 2, h / 2)
      })
      ui.position.set(0, 16, 82.5)
      ui.rotation.x = -deg(74)
      g.add(ui)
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
    for (const z of [-D / 2 + 34, D / 2 - 34]) rack.push(cyl(2, 2, chamberW - 20, steel, [-W / 2 + chamberW / 2, 78, z], { rot: [0, 0, Math.PI / 2], segments: 6 }))
    g.add(merged(rack, steel, { castShadow: false }))
    for (const y of [30, 190]) g.add(cyl(5, 5, chamberW - 20, mat('emissive', '#ff8a3d', { intensity: open ? 0.6 : 0.3 }), [-W / 2 + chamberW / 2, y, -40], { rot: [0, 0, Math.PI / 2], segments: 10 }))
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
