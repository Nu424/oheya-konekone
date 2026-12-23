import * as THREE from 'three'
import { mat, SWATCHES } from '../../three/materials'
import { cyl, deg, extrude, group, panelOn, tube, bentPanel, panel, endsFine } from '../kit'
import { p } from '../params'
import { caster, rod } from '../parts'
import { pillow, roundCushion, upholstered } from '../soft'
import { defineAsset } from '../types'

export const sofa = defineAsset({
  type: 'sofa',
  label: 'ソファ',
  category: 'sofa',
  description: 'ソファ。幅で1〜3人掛けを表現。ひじ掛けや脚の形、布の色を変えられる。座る側が正面',
  placement: 'floor',
  // Nothing is meant to stand on it.
  surfaces: () => [],
  params: {
    width: p.mm('幅', 700, 2400, 1600, { hint: '1人掛け≈800、2人掛け≈1400〜1600、3人掛け≈1900以上' }),
    depth: p.mm('奥行き', 650, 1000, 800),
    seatHeight: p.mm('座面の高さ', 250, 480, 400, { hint: 'ローソファは300前後' }),
    arms: p.select('ひじ掛け', { square: '角型', round: '丸型', thin: '細め', none: 'なし' }, 'square'),
    legs: p.select('脚', { wood: '木の脚', metal: '金属の脚', none: '脚なし' }, 'wood'),
    fabric: p.color('布の色', '#b9b0a3', { swatches: SWATCHES.fabric }),
    legColor: p.color('脚の色', '#6b4a34', { swatches: [...SWATCHES.wood, ...SWATCHES.metal] }),
    cushions: p.bool('クッション', true),
    cushionColor: p.color('クッションの色', '#e8c76a', { swatches: SWATCHES.fabric }),
  },
  presets: [
    { name: '1人掛け', params: { width: 850 } },
    { name: '2人掛け', params: { width: 1450 } },
    { name: '3人掛け', params: { width: 2000, depth: 880 } },
    { name: 'ローソファ', params: { width: 1300, seatHeight: 300, legs: 'none', arms: 'round', fabric: '#8fa9bf' } },
  ],
  build({ width: W, depth: D, seatHeight: sh, arms, legs, fabric, legColor, cushions, cushionColor }) {
    const fab = mat('fabric', fabric)
    const g = group()
    const legH = legs === 'none' ? 0 : Math.min(160, sh * 0.35)
    const armW = arms === 'none' ? 0 : arms === 'thin' ? 70 : 170
    const backT = 200
    const baseH = sh - legH - 130 // frame height below the seat cushions
    const baseY = legH
    const armH = sh + 200 - legH
    const backH = sh + 420 - legH

    // Base frame
    g.add(upholstered(W - 10, baseH, D - 10, fab, [0, baseY + baseH / 2, 0], { radius: 26, crown: 2, bulge: 3, slack: 1.5 }))
    // Back
    g.add(upholstered(W - armW * 2 + (arms === 'none' ? 0 : 40), backH, backT, fab, [0, baseY + backH / 2, -D / 2 + backT / 2], { radius: 45, crown: 10, piping: 'z' }))
    // Arms
    if (arms !== 'none') {
      const r = arms === 'round' ? Math.min(armW / 2, 80) : arms === 'thin' ? 22 : 30
      for (const s of [-1, 1]) g.add(upholstered(armW, armH, D, fab, [s * (W / 2 - armW / 2), baseY + armH / 2, 0], { grain: 'z', radius: r, crown: 6, bulge: 7, piping: arms === 'round' ? undefined : 'z' }))
    }
    // Seat cushions
    const inner = W - armW * 2 - 10
    const n = Math.max(1, Math.min(3, Math.round(inner / 650)))
    const cw = inner / n
    const cd = D - backT - 10
    for (let i = 0; i < n; i++) {
      const x = -inner / 2 + cw * (i + 0.5)
      g.add(upholstered(cw - 4, 164, cd, fab, [x, sh - 66, D / 2 - cd / 2 - 3], { radius: 26, crown: 18, bulge: 6, slack: 5, piping: 'y' }))
      // Back cushions
      g.add(upholstered(cw - 6, Math.min(470, backH - baseH - 50), 190, fab, [x, sh + 205, -D / 2 + backT + 60], { radius: 40, crown: 40, bulge: 10, slack: 9, piping: 'z', rot: [deg(-10), 0, 0] }))
    }
    // Throw cushions
    if (cushions) {
      const cm = mat('fabric', cushionColor)
      const xs = n === 1 ? [0] : [-inner / 2 + 230, inner / 2 - 230]
      xs.forEach((x, i) => g.add(pillow(420, 170, 420, cm, [x, sh + 188, -D / 2 + backT + 186], { draw: 0.07, rot: [deg(90 - 16), deg(i ? 4 : -4), deg(i ? 12 : -12)] })))
    }
    // Legs
    if (legs !== 'none') {
      const lm = legs === 'wood' ? mat('wood', legColor) : mat('metal', legColor, { roughness: 0.35 })
      const ix = W / 2 - 60
      const iz = D / 2 - 60
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          if (legs === 'wood') g.add(cyl(20, 14, legH, lm, [sx * ix, legH / 2, sz * iz], { rot: [sz * deg(6), 0, -sx * deg(6)] }))
          else g.add(panelOn(16, legH, 40, lm, sx * ix, 0, sz * iz))
        }
    }
    return g
  },
})

export const floorChair = defineAsset({
  type: 'floorChair',
  label: '座椅子',
  category: 'sofa',
  description: '床に置く座椅子。背もたれの角度を変えられる',
  placement: 'floor',
  // Nothing is meant to stand on it.
  surfaces: () => [],
  params: {
    width: p.mm('幅', 450, 700, 550),
    recline: p.number({ label: '背もたれの角度', min: 95, max: 160, step: 1, default: 110, unit: '°', group: '形' }),
    arms: p.bool('ひじ掛け', false),
    fabric: p.color('布の色', '#4d4f53', { swatches: SWATCHES.fabric }),
  },
  build({ width: W, recline, arms, fabric }) {
    const fab = mat('fabric', fabric)
    const g = group()
    const seatD = 520
    g.add(upholstered(W, 120, seatD, fab, [0, 60, 60], { radius: 34, crown: 16, slack: 5, piping: 'y' }))
    const back = new THREE.Group()
    // Quilted across: the padding is sewn down into three rolls.
    for (let i = 0; i < 3; i++) back.add(upholstered(W - 20, 204, 104, fab, [0, 92 + i * 168, 0], { radius: 38, crown: 14, slack: 4 }))
    back.add(upholstered(W - 70, 150, 76, fab, [0, 556, 30], { radius: 30, crown: 10 })) // head cushion
    back.position.set(0, 70, 60 - seatD / 2 + 20)
    back.rotation.x = -deg(recline - 90)
    g.add(back)
    if (arms) for (const s of [-1, 1]) g.add(upholstered(90, 160, 380, fab, [s * (W / 2 + 30), 160, 40], { grain: 'z', radius: 30, crown: 5 }))
    return g
  },
})

export const beanbag = defineAsset({
  type: 'beanbag',
  label: 'ビーズクッション',
  category: 'sofa',
  description: '体が沈み込む大きなビーズクッション',
  placement: 'floor',
  // Nothing is meant to stand on it.
  surfaces: () => [],
  params: {
    size: p.mm('直径', 500, 1100, 700),
    height: p.mm('高さ', 300, 800, 620),
    color: p.color('布の色', '#d8a48f', { swatches: SWATCHES.fabric }),
  },
  build({ size, height, color }) {
    const fab = mat('fabric', color, { roughness: 0.85 })
    // A slouched bag: wide flat bottom, the back standing taller than the front, a seat hollow
    // pressed in towards the front, and soft wrinkles. Deformed from a sphere.
    const r = size / 2
    const h = height
    const geo = new THREE.SphereGeometry(1, 56, 36)
    const pos = geo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const y = Math.max(-0.82, pos.getY(i))
      const z = pos.getZ(i)
      const t = (y + 0.82) / 1.82 // 0 at the floor, 1 at the top
      const top = h * (0.72 - 0.28 * z) // taller at the back (-z), low in front
      const bulge = 1 + 0.1 * Math.sin(t * Math.PI) - 0.06 * t
      const dent = y > 0 ? Math.exp(-((x / 0.5) ** 2 + ((z - 0.25) / 0.45) ** 2)) * 0.28 * h * y : 0
      const wrinkle = 1 + 0.018 * Math.sin(Math.atan2(z, x) * 9 + t * 7) * Math.sin(t * Math.PI)
      pos.setXYZ(i, x * r * bulge * wrinkle, t * top - dent, z * r * 0.94 * bulge * wrinkle)
    }
    geo.computeVertexNormals()
    const uv = geo.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * size * 0.0031, uv.getY(i) * h * 0.002)
    const m = new THREE.Mesh(geo, fab)
    m.castShadow = true
    m.receiveShadow = true
    return group(m)
  },
})

export const officeChair = defineAsset({
  type: 'officeChair',
  label: 'オフィスチェア',
  category: 'work',
  description: 'キャスター付きのデスクチェア。座る人が正面(+Z)を向く',
  placement: 'floor',
  // Nothing is meant to stand on it.
  surfaces: () => [],
  params: {
    seatHeight: p.mm('座面の高さ', 380, 520, 450),
    back: p.select('背もたれ', { mesh: 'メッシュ', fabric: 'ファブリック', high: 'ハイバック' }, 'mesh'),
    arms: p.bool('ひじ掛け', true),
    color: p.color('座面・背もたれ', '#3a3b3e', { swatches: SWATCHES.fabric }),
    frameColor: p.color('フレーム', '#2b2b2b', { swatches: ['#2b2b2b', '#d7d9dc', '#f2efe9'] }),
  },
  presets: [
    { name: 'ゲーミング風', params: { back: 'high', color: '#c5687a' } },
    { name: 'ホワイト', params: { color: '#e7e2da', frameColor: '#f2efe9' } },
  ],
  build({ seatHeight: sh, back, arms, color, frameColor }) {
    const g = group()
    const frame = mat('plastic', frameColor, { roughness: 0.35 })
    const chrome = mat('metal', '#c9ccd0', { roughness: 0.2 })
    const seatM = mat('fabric', color)
    // Five-star base with casters
    const taper = new THREE.Shape()
    taper.moveTo(20, 62)
    taper.lineTo(300, 56)
    taper.lineTo(306, 74)
    taper.lineTo(20, 104)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2
      // Arms of the base slope down and narrow towards the casters.
      const arm = extrude(taper, 44, frame, [0, 0, 0], { bevel: 5 })
      arm.rotation.y = -a
      g.add(arm)
      const wheel = caster(62, { color: '#1e1e1e', turn: a * 2.3 + 0.6 })
      wheel.position.set(Math.cos(a) * 285, 0, Math.sin(a) * 285)
      g.add(wheel)
    }
    g.add(cyl(34, 42, 56, frame, [0, 84, 0]))
    // Gas lift: a painted sleeve with the bright piston running out of it.
    const lift = sh - 100 - 110
    g.add(cyl(27, 27, lift * 0.55, frame, [0, 110 + lift * 0.275, 0], { segments: 20 }))
    g.add(cyl(15, 15, lift * 0.5, chrome, [0, 110 + lift * 0.75, 0], { segments: 16 }))
    // Seat: dished for sitting, the front edge rolling down.
    const seat = (q: THREE.Vector3) => {
      q.y += 16 * Math.pow(Math.abs(q.x) / 245, 2.4) - 26 * Math.pow(Math.max(0, q.z - 90) / 150, 2)
    }
    g.add(upholstered(490, 78, 480, seatM, [0, sh - 20, 20], { radius: 26, crown: 6, slack: 2, piping: 'y', shape: seat }))
    g.add(panelOn(420, 14, 400, frame, 0, sh - 72, 5, { edge: 6 }))
    g.add(panelOn(200, 44, 230, frame, 0, sh - 110, 0, { edge: 10 }))
    g.add(cyl(6, 6, 130, chrome, [150, sh - 88, 40], { rot: [0, 0, Math.PI / 2], segments: 12 }), cyl(10, 10, 50, frame, [225, sh - 88, 40], { rot: [0, 0, Math.PI / 2], segments: 12 }))
    // Back: hugs the sitter from side to side and fills the small of the back.
    const backH = back === 'high' ? 820 : 540
    const backG = new THREE.Group()
    const curve = (q: THREE.Vector3) => {
      const y = (q.y + backH / 2) / backH
      q.z += 46 * Math.pow(Math.abs(q.x) / 235, 2) + 26 * Math.sin(Math.min(1, y * 1.5) * Math.PI) - 20
    }
    if (back === 'mesh') {
      // A mesh stretched in a plastic frame, with a lumbar pad behind it.
      const net = mat('mesh', color)
      backG.add(upholstered(430, backH - 24, 8, net, [0, backH / 2, 0], { radius: 3, crown: 1, bulge: 0, slack: 0, shape: curve }))
      const loop: [number, number, number][] = []
      const hw = 222
      const hh = backH / 2 - 8
      const rr = 60
      for (const [cx, cy, a0] of [[hw - rr, hh - rr, 0], [-hw + rr, hh - rr, 1], [-hw + rr, -hh + rr, 2], [hw - rr, -hh + rr, 3]] as const) {
        for (let k = 0; k <= 4; k++) {
          const t = ((a0 + k / 4) * Math.PI) / 2
          const q = new THREE.Vector3(cx + Math.cos(t) * rr, cy + Math.sin(t) * rr, 0)
          curve(q)
          loop.push([q.x, q.y + backH / 2, q.z])
        }
        for (let k = 1; k < 4; k++) {
          const vertical = a0 % 2 === 1
          const q = vertical ? new THREE.Vector3(a0 === 1 ? -hw : hw, (hh - rr) * (1 - k / 2) * (a0 === 1 ? 1 : -1), 0) : new THREE.Vector3((hw - rr) * (1 - k / 2) * (a0 === 0 ? 1 : -1), a0 === 0 ? hh : -hh, 0)
          curve(q)
          loop.push([q.x, q.y + backH / 2, q.z])
        }
      }
      backG.add(tube(loop, 12, frame, { closed: true, segments: 72, tension: 0.5 }))
      const lumbar = (q: THREE.Vector3) => {
        q.z += 46 * Math.pow(Math.abs(q.x) / 235, 2)
      }
      backG.add(upholstered(400, 90, 22, frame, [0, backH * 0.32, -8], { radius: 9, crown: 2, bulge: 2, slack: 0, shape: lumbar }))
      backG.add(tube([[0, backH * 0.75, -28], [0, backH * 0.32, -34], [0, -10, -20]], 15, frame))
    } else {
      backG.add(upholstered(470, backH, 84, seatM, [0, backH / 2, 0], { radius: 32, crown: 12, slack: 3, piping: 'z', shape: curve }))
      if (back === 'high') {
        backG.add(pillow(300, 90, 170, seatM, [0, backH - 110, 62], { rot: [deg(90), 0, 0], draw: 0.03 }))
      }
      backG.add(upholstered(380, backH * 0.5, 26, frame, [0, backH * 0.3, -44], { radius: 10, crown: 3, slack: 0, shape: (q) => void (q.z += 46 * Math.pow(Math.abs(q.x) / 235, 2)) }))
    }
    backG.position.set(0, sh + 50, -230)
    backG.rotation.x = deg(-8)
    g.add(backG)
    // The spine carrying the back curves up from under the seat.
    g.add(tube([[0, sh - 92, -60], [0, sh - 92, -200], [0, sh - 40, -258], [0, sh + 70, -262]], 17, frame, { tension: 0.5 }))
    if (arms) {
      for (const s of [-1, 1]) {
        g.add(tube([[s * 230, sh - 40, -40], [s * 250, sh + 120, -60], [s * 250, sh + 200, 40]], 14, frame))
        g.add(upholstered(78, 32, 250, mat('rubber', '#2b2b2b'), [s * 250, sh + 210, 30], { grain: 'z', radius: 13, crown: 3, bulge: 3, slack: 0 }))
      }
    }
    return g
  },
})

export const diningChair = defineAsset({
  type: 'diningChair',
  label: 'チェア',
  category: 'table',
  description: 'ダイニングチェア。木製・カフェ風（金属の脚）・シェル（背と座が一体の樹脂）。座る人が正面(+Z)を向く。背もたれのない物は「スツール」',
  placement: 'floor',
  // Nothing is meant to stand on it.
  surfaces: () => [],
  params: {
    style: p.select('スタイル', { wood: '木製', cafe: 'カフェ（金属の脚）', shell: 'シェル（樹脂の一体型）' }, 'wood'),
    seatHeight: p.mm('座面の高さ', 380, 750, 440, { hint: 'カウンタースツールなら650前後' }),
    frameColor: p.color('フレーム', '#b8875a', { swatches: [...SWATCHES.wood, ...SWATCHES.metal] }),
    seatColor: p.color('座面', '#d9d2c5', { swatches: SWATCHES.fabric }),
  },
  presets: [
    { name: 'カフェチェア', params: { style: 'cafe', frameColor: '#2b2b2b', seatColor: '#b8875a' } },
    { name: 'シェルチェア', params: { style: 'shell', frameColor: '#d2ad7c', seatColor: '#f4f1ec' } },
    { name: 'カウンターチェア', params: { style: 'cafe', seatHeight: 650, frameColor: '#2b2b2b', seatColor: '#8f5f3d' } },
  ],
  build({ style, seatHeight: sh, frameColor, seatColor }) {
    const g = group()
    if (style === 'shell') {
      // One moulded shell: a dished seat that sweeps up into the back, its sides curling in.
      const line = new THREE.CatmullRomCurve3(
        ([[222, -14], [180, -2], [40, -12], [-90, -20], [-172, 12], [-206, 120], [-222, 250], [-236, 372]] as const).map(([z, y]) => new THREE.Vector3(0, sh + y, z)),
      )
      const plastic = mat('plastic', seatColor, { roughness: 0.42 })
      g.add(
        bentPanel(
          (u, w) => {
            const v = endsFine(w)
            const c = line.getPoint(v)
            const s = u * 2 - 1
            const back = Math.min(1, Math.max(0, (v - 0.42) / 0.25))
            // Rounded corners at the front edge and the top.
            const round = Math.pow(1 - Math.pow(Math.abs(v * 2 - 1), 12), 0.5)
            const half = (226 - 26 * back) * (0.72 + 0.28 * round)
            const curl = Math.pow(Math.abs(s), 2.6)
            return [s * half, c.y + curl * (34 * (1 - back) + 4), c.z + curl * 62 * back]
          },
          14,
          26,
          7,
          plastic,
        ),
      )
      // Splayed dowel legs on a steel cradle, tied by crossing rods.
      const wood = SWATCHES.wood.includes(frameColor) ? mat('wood', frameColor) : mat('metal', frameColor, { roughness: 0.4 })
      const steel = mat('powder', '#2b2b2e')
      const y1 = sh - 34
      const foot = (sx: number, sz: number, y: number): [number, number, number] => {
        const k = 1 - y / y1
        return [sx * (138 + 70 * k), y, sz * (128 + 78 * k) - 6]
      }
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          g.add(tube([foot(sx, sz, 0), foot(sx, sz, y1)], 13, wood, { segments: 2 }))
          g.add(rod(foot(sx, sz, y1 * 0.72), foot(-sx, sz, y1 - 4), 4, steel))
          g.add(cyl(18, 18, 12, steel, [...foot(sx, sz, y1 + 2)], { segments: 14 }))
        }
      for (const s of [-1, 1]) g.add(rod(foot(s, -1, y1 * 0.72), foot(s, 1, y1 - 4), 4, steel), rod(foot(s, 1, y1 * 0.72), foot(s, -1, y1 - 4), 4, steel), rod(foot(s, -1, y1), foot(s, 1, y1), 7, steel), rod(foot(-1, s, y1), foot(1, s, y1), 7, steel))
      g.add(cyl(34, 34, 12, steel, [0, sh - 29, -20], { segments: 18 }), rod(foot(-1, -1, y1), foot(1, 1, y1), 6, steel), rod(foot(1, -1, y1), foot(-1, 1, y1), 6, steel))
      return g
    }
    if (style === 'cafe') {
      // Bent steel tube: each back post is one tube from the floor to the top of the back.
      const fm = mat('metal', frameColor === '#b8875a' ? '#2b2b2b' : frameColor, { roughness: 0.4 })
      const wood = mat('wood', seatColor === '#d9d2c5' ? '#b8875a' : seatColor)
      const r = 10
      g.add(
        bentPanel(
          (u, v) => {
            const [s, t] = [u * 2 - 1, v * 2 - 1]
            const corner = 1 - 0.1 * Math.pow(Math.abs(s), 6) * Math.pow(Math.abs(t), 6)
            return [s * 205 * corner, sh - 7 - 9 * (1 - s * s) * (1 - t * t) - (v < 0.12 ? 60 * (0.12 - v) : 0), 205 - 400 * v * corner - (1 - corner) * 200]
          },
          12,
          12,
          13,
          wood,
        ),
      )
      for (const s of [-1, 1]) {
        g.add(tube([[s * 200, 0, -218], [s * 190, sh * 0.5, -188], [s * 186, sh, -192], [s * 184, sh + 170, -206], [s * 180, sh + 385, -240]], r, fm, { segments: 26, tension: 0.4 }))
        g.add(tube([[s * 200, 0, 212], [s * 186, sh - 40, 178], [s * 184, sh - 24, 160], [s * 184, sh - 24, -190]], r, fm, { segments: 26, tension: 0.15 }))
        g.add(rod([s * 195, sh * 0.32, 202], [s * 194, sh * 0.32, -199], 7, fm))
        for (const z of [-218, 212]) g.add(cyl(12, 12, 14, mat('rubber', '#2a2a2a'), [s * 200, 7, z], { segments: 12 }))
      }
      for (const z of [165, -150]) g.add(rod([-184, sh - 24, z], [184, sh - 24, z], 8, fm))
      g.add(rod([-194, sh * 0.32, 0], [194, sh * 0.32, 0], 7, fm))
      // A back rest of bent plywood that wraps between the posts.
      g.add(
        bentPanel(
          (u, v) => {
            const s = u * 2 - 1
            const bow = 26 * (1 - s * s)
            const h = 150 * (1 - 0.2 * Math.pow(Math.abs(s), 5))
            return [s * 196, sh + 305 + (v - 0.5) * h, -214 - (v - 0.5) * 18 - bow]
          },
          16,
          5,
          12,
          wood,
        ),
      )
      return g
    }
    const fm = mat('wood', frameColor)
    const W = 420
    const D = 440
    const x = W / 2 - 22
    g.add(upholstered(W - 6, 46, D - 4, mat('fabric', seatColor), [0, sh - 21, 2], { radius: 14, crown: 8, bulge: 2, slack: 1, piping: 'y' }))
    // Tapered front legs; the back posts lean back above the seat.
    const lean = -34
    for (const s of [-1, 1]) {
      g.add(panelOn(34, sh - 38, 34, fm, s * x, 0, D / 2 - 22, { edge: 3, grain: 'y' }), panelOn(34, sh + 10, 34, fm, s * x, 0, -D / 2 + 22, { edge: 3, grain: 'y' }))
      const post = panel(32, 402, 30, fm, [s * x, sh + 198, -D / 2 + 22 + lean / 2], { edge: 4, grain: 'y' })
      post.rotation.x = Math.atan2(lean, 400)
      g.add(post)
      g.add(panelOn(18, 60, D - 60, fm, s * x, sh - 104, 0, { edge: 2, grain: 'z' }), panelOn(18, 30, D - 60, fm, s * x, sh * 0.3, 0, { edge: 2, grain: 'z' }))
    }
    for (const s of [-1, 1]) g.add(panelOn(W - 60, 60, 18, fm, 0, sh - 104, s * (D / 2 - 22), { edge: 2, grain: 'x' }))
    g.add(panelOn(W - 60, 30, 18, fm, 0, sh * 0.3, 0, { edge: 2, grain: 'x' }))
    // Back slats, bowed to fit a back.
    for (const [y, h] of [[330, 78], [215, 44], [125, 44]])
      g.add(bentPanel((u, v) => [(u - 0.5) * (W - 50), sh + y + (v - 0.5) * h, -D / 2 + 22 + (lean * (y + (v - 0.5) * h)) / 400 - 20 * (1 - (u * 2 - 1) ** 2)], 14, 2, 16, fm))
    return g
  },
})

export const stool = defineAsset({
  type: 'stool',
  label: 'スツール',
  category: 'table',
  description: 'スツール・オットマン・カウンタースツール。高さで使い分ける（座面 400 前後がふつう、650〜750 がカウンター用）。上に物を置いてサイドテーブル代わりにもできる',
  placement: 'floor',
  params: {
    kind: p.select('種類', { wood: '木の脚', ottoman: 'オットマン（布張り）', counter: 'カウンタースツール（足置き付き）' }, 'wood', { group: '形' }),
    shape: p.select('座面', { round: '丸', square: '四角' }, 'round', { group: '形' }),
    size: p.mm('座面の大きさ', 280, 600, 340),
    height: p.mm('高さ', 250, 800, 450, { hardMax: 900 }),
    color: p.color('座面', '#b8875a', { swatches: [...SWATCHES.wood.slice(0, 5), ...SWATCHES.fabric.slice(0, 6)] }),
    frame: p.color('脚', '#6b4a34', { swatches: [...SWATCHES.wood.slice(0, 5), '#2b2b2e', '#d7d9dc'] }),
  },
  presets: [
    { name: 'オットマン', params: { kind: 'ottoman', shape: 'square', size: 450, height: 400, color: '#d9d2c5' } },
    { name: 'カウンタースツール', params: { kind: 'counter', size: 360, height: 700, color: '#6b4a34', frame: '#2b2b2e' } },
    { name: '丸い布のスツール', params: { kind: 'ottoman', size: 380, height: 420, color: '#9fb59a' } },
  ],
  surfaces: (q) => {
    const r = q.size / 2
    return [{ y: q.height, minX: -r * 0.8, maxX: r * 0.8, minZ: -r * 0.8, maxZ: r * 0.8, label: '座面' }]
  },
  build({ kind, shape, size, height: H, color, frame }) {
    const g = group()
    const r = size / 2
    const round = shape === 'round'
    if (kind === 'ottoman') {
      const fab = mat('fabric', color)
      if (round) g.add(roundCushion(r, H - 20, fab, [0, 20 + (H - 20) / 2, 0], { radius: 26, crown: 14, flatBottom: true }), cyl(r - 15, r - 15, 20, mat('wood', frame), [0, 10, 0], { segments: 32 }))
      else g.add(upholstered(size, H - 20, size, fab, [0, 20 + (H - 20) / 2, 0], { radius: 24, crown: 14, bulge: 4, piping: 'y' }), panelOn(size - 40, 20, size - 40, mat('wood', frame), 0, 0, 0, { edge: 2 }))
      return g
    }
    const wood = frame === '#2b2b2e' || frame === '#d7d9dc' ? mat('powder', frame) : mat('wood', frame)
    const seatT = kind === 'counter' ? 40 : 30
    const seatM = kind === 'counter' && !SWATCHES.wood.includes(color) ? mat('leather', color) : mat('wood', color)
    if (round) g.add(cyl(r, r, seatT, seatM, [0, H - seatT / 2, 0], { segments: 40 }))
    else g.add(panelOn(size, seatT, size, seatM, 0, H - seatT, 0, { edge: 4 }))
    // Four splayed legs, a stretcher ring (a footrest on a counter stool).
    const legTop = H - seatT
    const spread = r * 0.68
    const foot = r * 0.95
    const legR = kind === 'counter' ? 12 : 16
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2
      const top: [number, number, number] = [Math.cos(a) * spread, legTop, Math.sin(a) * spread]
      const bot: [number, number, number] = [Math.cos(a) * foot, 0, Math.sin(a) * foot]
      const dir = new THREE.Vector3(bot[0] - top[0], bot[1] - top[1], bot[2] - top[2])
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(legR, legR * 0.75, dir.length(), 12), wood)
      leg.position.set((top[0] + bot[0]) / 2, (top[1] + bot[1]) / 2, (top[2] + bot[2]) / 2)
      leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize())
      leg.castShadow = true
      g.add(leg)
    }
    const ringY = kind === 'counter' ? H * 0.3 : H * 0.35
    const k = ringY / legTop
    const ringR = spread + (foot - spread) * (1 - k)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(ringR, kind === 'counter' ? 9 : 7, 8, 32), wood)
    ring.rotation.x = Math.PI / 2
    ring.position.y = ringY
    g.add(ring)
    return g
  },
})
