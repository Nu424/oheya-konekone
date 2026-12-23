import * as THREE from 'three'
import { mat, SWATCHES } from '../../three/materials'
import { cyl, deg, group, lathe, panelOn, sphere, tube, panel } from '../kit'
import { p } from '../params'
import { rod } from '../parts'
import { defineAsset } from '../types'

const WARM = '#ffd9a8'

/** Lamp shade. Built around the origin: top rim at y=0, opening downward. */
function shade(style: string, d: number, color: string) {
  const r = d / 2
  const outer = style === 'paper' ? mat('fabric', color, { side: THREE.DoubleSide, roughness: 0.95 }) : mat('plastic', color, { side: THREE.DoubleSide, roughness: 0.45 })
  const g = new THREE.Group()
  switch (style) {
    case 'globe': {
      const glass = new THREE.MeshPhysicalMaterial({ color: '#ffffff', emissive: WARM, emissiveIntensity: 0.6, roughness: 0.5, transmission: 0, transparent: true, opacity: 0.92 })
      g.add(sphere(r, glass, [0, -r, 0], { segments: 40 }))
      break
    }
    case 'cone':
      g.add(lathe([[r * 0.18, 0], [r * 0.25, -r * 0.1], [r, -r * 0.9], [r * 0.98, -r * 0.92]], outer, [0, 0, 0], { segments: 48 }))
      break
    case 'paper': {
      // Ribbed paper lantern
      const pts: [number, number][] = []
      for (let i = 0; i <= 40; i++) {
        const t = i / 40
        const y = -t * d * 0.9
        const rib = 1 - 0.035 * Math.abs(Math.sin(t * Math.PI * 12))
        pts.push([Math.max(r * 0.2, Math.sin(t * Math.PI) * r) * rib, y])
      }
      const lantern = lathe(pts, mat('emissive', '#fff1dc', { intensity: 0.7, side: THREE.DoubleSide }), [0, 0, 0], { segments: 48 })
      g.add(lantern)
      break
    }
    default:
      // dome
      g.add(lathe([[r * 0.15, 0], [r * 0.5, -r * 0.08], [r * 0.85, -r * 0.3], [r, -r * 0.6], [r * 0.99, -r * 0.62]], outer, [0, 0, 0], { segments: 48 }))
  }
  if (style !== 'globe' && style !== 'paper') {
    g.add(sphere(Math.min(45, r * 0.35), mat('emissive', '#fff4e0', { intensity: 4 }), [0, -r * 0.4, 0], { segments: 20 }))
  }
  // The holder at the top: a cap that closes the shade, and the socket down to the bulb.
  const cap = mat('metal', '#8e9196', { roughness: 0.4 })
  g.add(cyl(Math.min(16, r * 0.2), r * (style === 'cone' ? 0.19 : style === 'dome' ? 0.16 : 0.21), 12, cap, [0, 3, 0], { segments: 24 }))
  if (style !== 'globe' && style !== 'paper') g.add(cyl(Math.min(17, r * 0.15), Math.min(17, r * 0.15), r * 0.4, cap, [0, -r * 0.14, 0], { segments: 18 }))
  g.traverse((m) => {
    if (m instanceof THREE.Mesh && (m.material as THREE.MeshStandardMaterial).emissiveIntensity > 1) m.userData.noShadow = true
  })
  return g
}

export const pendantLight = defineAsset({
  type: 'pendantLight',
  label: 'ペンダントライト',
  category: 'light',
  description: '天井から吊るす照明。position yは無視され天井から吊るされる。x,zで位置を決める',
  placement: 'ceiling',
  contactShadow: false,
  params: {
    style: p.select('シェード', { dome: 'ドーム', globe: 'ガラス球', cone: 'コーン', paper: '提灯（和紙）' }, 'dome'),
    diameter: p.mm('直径', 200, 600, 350),
    drop: p.mm('吊り下げの長さ', 300, 1400, 800),
    color: p.color('シェードの色', '#f2efe9', { swatches: [...SWATCHES.paint, '#c9a86a', '#3d4a5c', '#9fb5a5'] }),
  },
  build({ style, diameter, drop, color }) {
    const g = group()
    g.add(cyl(55, 55, 25, mat('plastic', '#f2efe9'), [0, -12, 0]))
    g.add(cyl(3, 3, drop, mat('matte', '#2b2b2b'), [0, -drop / 2, 0]))
    const s = shade(style, diameter, color)
    s.position.y = -drop
    g.add(s)
    return g
  },
  lights: ({ drop, diameter }) => [{ position: [0, -drop - diameter * 0.4, 0], color: '#ffd9a8', intensity: 1.2, distance: 6000 }],
})

export const ceilingLight = defineAsset({
  type: 'ceilingLight',
  label: 'シーリングライト',
  category: 'light',
  description: '天井に直付けする丸い照明。日本の賃貸の定番',
  placement: 'ceiling',
  hideWithCeiling: true,
  contactShadow: false,
  params: {
    diameter: p.mm('直径', 400, 900, 600),
    frame: p.select('縁', { none: 'なし', wood: '木枠' }, 'none'),
    frameColor: p.color('縁の色', '#b8875a', { swatches: SWATCHES.wood }),
  },
  build({ diameter, frame, frameColor }) {
    const r = diameter / 2
    const g = group()
    g.add(lathe([[r * 0.9, 0], [r, -40], [r * 0.95, -95], [0.5, -110]], mat('emissive', '#fffaf2', { intensity: 1.4 }), [0, 0, 0], { segments: 64 }))
    if (frame === 'wood') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 16, 10, 64), mat('wood', frameColor))
      ring.rotation.x = Math.PI / 2
      ring.position.y = -45
      g.add(ring)
    }
    g.traverse((m) => (m.userData.noShadow = true))
    return g
  },
  lights: ({ diameter }) => [{ position: [0, -200, 0], color: '#fff3e2', intensity: 2, distance: 8000 + diameter }],
})

export const floorLamp = defineAsset({
  type: 'floorLamp',
  label: 'フロアランプ',
  category: 'light',
  description: '床置きの照明。スタンド・アーチ・三脚',
  placement: 'floor',
  // Nothing is meant to stand on it.
  surfaces: () => [],
  params: {
    style: p.select('形', { stick: 'スタンド', arc: 'アーチ', tripod: '三脚' }, 'stick'),
    height: p.mm('高さ', 1000, 2000, 1500),
    shadeColor: p.color('シェード', '#f2ebe0', { swatches: [...SWATCHES.fabric] }),
    frameColor: p.color('フレーム', '#2b2b2b', { swatches: [...SWATCHES.metal, '#b8875a'] }),
  },
  build({ style, height: H, shadeColor, frameColor }) {
    const g = group()
    const fm = style === 'tripod' && frameColor === '#b8875a' ? mat('wood', frameColor) : mat('metal', frameColor, { roughness: 0.35 })
    const shadeM = mat('fabric', shadeColor, { side: THREE.DoubleSide })
    const bulb = mat('emissive', '#fff1dc', { intensity: 3 })
    const drum = (y: number, r: number, h: number) => {
      const s = new THREE.Group()
      s.add(cyl(r * 0.85, r, h, shadeM, [0, 0, 0], { open: true, segments: 40 }))
      const glow = sphere(r * 0.25, bulb, [0, -h * 0.1, 0], { segments: 16 })
      glow.userData.noShadow = true
      s.add(glow)
      // Wire rims, and a spider that carries the shade on the pole.
      const wire = mat('metal', '#b9bcc0')
      for (const [q, yy] of [[r * 0.85, h / 2], [r, -h / 2]] as const) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(q, 2.4, 6, 48), wire)
        ring.rotation.x = Math.PI / 2
        ring.position.y = yy
        s.add(ring)
      }
      for (let k = 0; k < 3; k++) s.add(rod([0, h * 0.32, 0], [Math.cos(k * 2.094) * r * 0.85, h / 2, Math.sin(k * 2.094) * r * 0.85], 2, wire))
      s.add(cyl(9, 9, h * 0.75, fm, [0, -h * 0.12, 0], { segments: 14 }), sphere(9, fm, [0, h * 0.34, 0], { segments: 12 }))
      s.position.y = y
      return s
    }
    if (style === 'stick') {
      g.add(lathe([[0, 0], [150, 0], [152, 5], [146, 14], [40, 22], [16, 34], [0, 34]], fm, [0, 0, 0], { segments: 48 }))
      g.add(cyl(10, 10, H - 200, fm, [0, (H - 200) / 2, 0]), cyl(13, 13, 40, fm, [0, H * 0.45, 0]))
      // Pull chain.
      g.add(cyl(1.5, 1.5, 150, mat('metal', '#c9a86a'), [60, H - 300, 0], { segments: 6 }), rod([0, H - 226, 0], [60, H - 226, 0], 2.5, fm), sphere(6, mat('metal', '#c9a86a'), [60, H - 376, 0], { segments: 10 }))
      g.add(drum(H - 140, 190, 280))
    } else if (style === 'tripod') {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2
        g.add(tube([[Math.cos(a) * 280, 0, Math.sin(a) * 280], [Math.cos(a) * 16, H - 330, Math.sin(a) * 16]], 14, fm, { segments: 4 }))
        const b = ((i + 1) / 3) * Math.PI * 2
        const k = 0.62
        g.add(rod([Math.cos(a) * 280 * k, (H - 330) * (1 - k), Math.sin(a) * 280 * k], [Math.cos(b) * 280 * k, (H - 330) * (1 - k), Math.sin(b) * 280 * k], 6, fm))
      }
      g.add(cyl(38, 38, 46, mat('metal', '#3a3b3e'), [0, H - 326, 0], { segments: 24 }))
      g.add(drum(H - 180, 230, 320))
    } else {
      g.add(panelOn(260, 60, 260, mat('ceramic', '#e9e4dc', { roughness: 0.3 }), 0, 0, -400, { edge: 8 }), cyl(26, 30, 26, fm, [0, 72, -400], { segments: 24 }), cyl(16, 16, 60, fm, [0, H * 0.55, -385], { segments: 18 }))
      const reach = Math.min(1400, H * 0.8)
      g.add(tube([[0, 60, -400], [0, H * 0.75, -380], [0, H, -100], [0, H * 0.92, reach - 400]], 12, fm, { segments: 60, tension: 0.5 }))
      const sh = shade('dome', 380, frameColor === '#2b2b2b' ? '#2b2b2b' : '#d7d9dc')
      sh.position.set(0, H * 0.92 - 8, reach - 400)
      g.add(sh)
    }
    return g
  },
  lights: ({ style, height }) => [
    style === 'arc'
      ? { position: [0, height * 0.92 - 150, Math.min(1400, height * 0.8) - 400], color: '#ffd9a8', intensity: 0.8, distance: 4000 }
      : { position: [0, height - 200, 0], color: '#ffd9a8', intensity: 0.8, distance: 4000 },
  ],
})

export const deskLamp = defineAsset({
  type: 'deskLamp',
  label: 'デスクライト',
  category: 'light',
  description: '机の上に置くライト。アーム式・細長い LED バー・机の奥に留めるワイドな LED・布シェード・きのこ型。クランプ式は背面(-Z)を机の奥の端に合わせる',
  placement: 'onTop',
  // Nothing is meant to stand on it.
  surfaces: () => [],
  elevation: 720,
  contactShadow: false,
  // Only what stands on the desk is in the way; the head hangs over it.
  body: ({ style }) =>
    style === 'clamp'
      ? { min: { x: -45, y: 0, z: -45 }, max: { x: 45, y: 520, z: 45 } }
      : style === 'arm' || style === 'bar'
        ? { min: { x: -90, y: 0, z: -90 }, max: { x: 90, y: style === 'arm' ? 470 : 430, z: 90 } }
        : { min: { x: -120, y: 0, z: -120 }, max: { x: 120, y: style === 'table' ? 420 : 300, z: 120 } },
  params: {
    style: p.select('形', { arm: 'アーム式', bar: '細長い LED バー', clamp: 'ワイド LED（クランプ式）', table: '布シェード', mushroom: 'きのこ型' }, 'arm', { group: '形' }),
    color: p.color('色', '#2b2b2b', { swatches: ['#2b2b2b', '#f2efe9', '#e8835c', '#9fb5a5', '#d7d9dc', '#c9a86a'] }),
  },
  presets: [
    { name: '細長い LED', params: { style: 'bar', color: '#f2efe9' } },
    { name: 'ワイド LED（クランプ）', params: { style: 'clamp' } },
    { name: '布シェードのランプ', params: { style: 'table', color: '#c9a86a' } },
    { name: 'きのこランプ', params: { style: 'mushroom', color: '#e8835c' } },
  ],
  build({ style, color }) {
    const m = mat('metal', color, { roughness: 0.4 })
    const joint = mat('metal', color === '#2b2b2b' ? '#8e9196' : '#3a3b3e', { roughness: 0.35 })
    const rubber = mat('rubber', '#1f1f20')
    const g = group()
    const base = () => g.add(lathe([[0, 0], [88, 0], [90, 4], [86, 13], [30, 18], [0, 18]], m, [0, 0, 0], { segments: 44 }))
    /** A knob through a joint, across the arm. */
    const knob = (y: number, z: number, w = 44) => g.add(cyl(13, 13, w, joint, [0, y, z], { rot: [0, 0, Math.PI / 2], segments: 22 }))
    /** A slim LED head: a bar with the light on its underside, along X. */
    const ledBar = (len: number, d: number) => {
      const lit = panel(len - 20, 2, d - 14, mat('emissive', '#fff6e6', { intensity: 2.4 }), [0, -6.4, 0], { edge: 0.6 })
      lit.userData.noShadow = true
      return group(panel(len, 12, d, m, [0, 0, 0], { edge: 4 }), lit)
    }
    if (style === 'arm') {
      // Balanced arm: paired rods with springs between three joints, and a spun shade on a swivel.
      base()
      const [a, b, c]: [number, number][] = [[34, 0], [262, -92], [398, 108]]
      g.add(cyl(11, 13, 26, m, [0, 26, 0], { segments: 20 }))
      for (const [q, w] of [[a, 44], [b, 50], [c, 40]] as const) knob(q[0], q[1], w)
      for (const [p0, p1] of [[a, b], [b, c]] as const) {
        for (const s of [-1, 1]) g.add(rod([s * 13, p0[0], p0[1]], [s * 13, p1[0], p1[1]], 4.5, m))
        // Spring along the lower half of each arm.
        const k0 = 0.12
        const k1 = 0.48
        const at = (k: number): [number, number, number] => [0, p0[0] + (p1[0] - p0[0]) * k, p0[1] + (p1[1] - p0[1]) * k]
        g.add(rod(at(k0), at(k1), 5.5, mat('stainless', '#c9ccd0')), rod(at(0), at(0.8), 3, joint))
      }
      const head = shade('cone', 150, color)
      head.position.set(0, 392, 138)
      head.rotation.x = -deg(24)
      g.add(head, rod([0, 398, 108], [0, 398, 138], 6, joint))
    } else if (style === 'bar') {
      // A disc base, a slim post and a long head that turns on it.
      base()
      g.add(cyl(8, 8, 390, m, [0, 205, -40], { segments: 20 }), cyl(12, 14, 20, m, [0, 22, -40], { segments: 20 }))
      g.add(cyl(13, 13, 24, joint, [0, 400, -40], { segments: 22 }))
      const head = ledBar(420, 34)
      head.position.set(150, 418, -40)
      g.add(head)
      g.add(cyl(9, 9, 2, mat('emissive', '#fff1dc', { intensity: 0.8 }), [0, 18.5, 44], { segments: 18 }))
    } else if (style === 'clamp') {
      // Clamped to the back edge of the desk: a wide LED head on a two-part arm.
      g.add(panelOn(58, 14, 78, m, 0, 0, 0, { edge: 3 }), panelOn(58, 62, 12, m, 0, -56, -42, { edge: 3 }), panelOn(58, 10, 56, m, 0, -58, -20, { edge: 3 }))
      g.add(cyl(5, 5, 26, joint, [0, -42, -10], { segments: 14 }), cyl(17, 17, 6, rubber, [0, -30, -10], { segments: 20 }))
      g.add(cyl(14, 16, 40, m, [0, 34, 0], { segments: 22 }))
      knob(60, 0)
      for (const s of [-1, 1]) {
        g.add(rod([s * 11, 60, 0], [s * 11, 300, -46], 6, m), rod([s * 11, 300, -46], [s * 11, 488, 150], 6, m))
      }
      g.add(cyl(11, 11, 30, m, [0, 55, 0], { segments: 18 }))
      knob(300, -46)
      knob(488, 150)
      g.add(cyl(9, 9, 30, joint, [0, 478, 158], { segments: 16 }))
      const head = ledBar(780, 52)
      head.position.set(0, 462, 160)
      g.add(head)
      g.add(panel(70, 4, 16, mat('plastic', '#1b1c1f'), [0, 469, 172], { edge: 1.4 }))
    } else if (style === 'table') {
      // A turned base with a pleated-look fabric shade that glows a little.
      g.add(lathe([[0, 0], [66, 0], [68, 6], [58, 12], [30, 24], [44, 62], [50, 96], [40, 134], [16, 160], [12, 176], [12, 214], [0, 214]], color === '#c9a86a' ? mat('metal', color, { roughness: 0.3 }) : mat('ceramic', color, { roughness: 0.3 }), [0, 0, 0], { segments: 44 }))
      const brass = mat('metal', '#c9a86a')
      g.add(cyl(15, 15, 44, brass, [0, 232, 0], { segments: 20 }))
      const bulb = sphere(26, mat('emissive', '#fff1dc', { intensity: 3 }), [0, 274, 0], { segments: 18 })
      bulb.userData.noShadow = true
      g.add(bulb)
      g.add(lathe([[118, 0], [76, 170]], mat('fabric', '#f4ead9', { side: THREE.DoubleSide }), [0, 236, 0], { segments: 48 }))
      for (const [q, y] of [[118, 236], [76, 406]] as const) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(q, 2.6, 6, 48), mat('fabric', '#d9c7a8'))
        ring.rotation.x = Math.PI / 2
        ring.position.y = y
        g.add(ring)
      }
      for (let k = 0; k < 3; k++) g.add(rod([0, 250, 0], [Math.cos(k * 2.094) * 114, 238, Math.sin(k * 2.094) * 114], 1.8, brass))
    } else {
      // Mushroom: one smooth stem and a domed cap, lit from underneath.
      const shell = mat('gloss', color, { roughness: 0.22 })
      g.add(lathe([[0, 0], [78, 0], [80, 5], [70, 16], [40, 40], [28, 90], [26, 150], [32, 190], [0, 190]], shell, [0, 0, 0], { segments: 44 }))
      const glow = lathe([[0, 0], [98, 0], [98, 6], [0, 10]], mat('emissive', '#fff0d8', { intensity: 1.6 }), [0, 184, 0], { segments: 44 })
      glow.userData.noShadow = true
      g.add(glow)
      g.add(lathe([[100, -6], [116, 0], [120, 12], [112, 44], [84, 80], [44, 100], [0, 106]], shell, [0, 184, 0], { segments: 56 }))
    }
    if (style !== 'clamp') g.add(tube([[0, 6, -70], [20, 4, -112], [70, 4, -118]], 3, rubber, { segments: 16, tension: 0.5 }))
    return g
  },
})
