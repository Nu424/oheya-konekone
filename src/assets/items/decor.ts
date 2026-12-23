import * as THREE from 'three'
import { mat, SWATCHES } from '../../three/materials'
import { HEADLESS, rng, pileTexture } from '../../three/textures'
import { cyl, deg, extrude, group, lathe, panelOn, roundedRect, tube, merged, panel } from '../kit'
import { p } from '../params'
import { drapery, pillow, roundCushion } from '../soft'
import { rod } from '../parts'
import { defineAsset } from '../types'

// ---------------------------------------------------------------------------
// Rug

const rugTextures = new Map<string, THREE.Texture>()
function rugTexture(pattern: string, color: string, accent: string, round: boolean) {
  const key = `${pattern}|${color}|${accent}|${round}`
  let t = rugTextures.get(key)
  if (t) return t
  if (HEADLESS) return new THREE.Texture()
  const s = 512
  const c = document.createElement('canvas')
  c.width = c.height = s
  const ctx = c.getContext('2d')!
  ctx.fillStyle = color
  ctx.fillRect(0, 0, s, s)
  ctx.strokeStyle = accent
  ctx.fillStyle = accent
  if (pattern === 'border') {
    ctx.lineWidth = 18
    if (round) {
      ctx.beginPath()
      ctx.arc(s / 2, s / 2, s / 2 - 40, 0, Math.PI * 2)
      ctx.stroke()
    } else ctx.strokeRect(36, 36, s - 72, s - 72)
    ctx.lineWidth = 5
    if (round) {
      ctx.beginPath()
      ctx.arc(s / 2, s / 2, s / 2 - 70, 0, Math.PI * 2)
      ctx.stroke()
    } else ctx.strokeRect(66, 66, s - 132, s - 132)
  } else if (pattern === 'stripe') {
    for (let i = 0; i < 9; i++) if (i % 2) ctx.fillRect(0, (s / 9) * i, s, s / 9)
  } else if (pattern === 'check') {
    ctx.globalAlpha = 0.55
    const n = 8
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) if ((i + j) % 2) ctx.fillRect((s / n) * i, (s / n) * j, s / n, s / n)
  } else if (pattern === 'kilim') {
    // Simple diamond motifs
    const n = 4
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const cx = (s / n) * (i + 0.5)
        const cy = (s / n) * (j + 0.5)
        const r = s / n / 2.6
        ctx.beginPath()
        ctx.moveTo(cx, cy - r)
        ctx.lineTo(cx + r, cy)
        ctx.lineTo(cx, cy + r)
        ctx.lineTo(cx - r, cy)
        ctx.closePath()
        ctx.lineWidth = 8
        ctx.stroke()
      }
    ctx.lineWidth = 14
    ctx.strokeRect(20, 20, s - 40, s - 40)
  }
  // Fibre noise
  const img = ctx.getImageData(0, 0, s, s)
  const r = rng(pattern.length * 31 + color.length)
  for (let i = 0; i < s * s; i++) {
    const k = 0.9 + r() * 0.18
    img.data[i * 4] *= k
    img.data[i * 4 + 1] *= k
    img.data[i * 4 + 2] *= k
  }
  ctx.putImageData(img, 0, 0)
  t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  rugTextures.set(key, t)
  return t
}

export const rug = defineAsset({
  type: 'rug',
  label: 'ラグ',
  category: 'decor',
  description: '床に敷くラグ。家具の下に敷いてよい（重なってもOK）',
  placement: 'floor',
  // Soft: furniture may stand on it or push it aside.
  blocks: false,
  // Furniture on the rug should not ride along when the rug moves.
  surfaces: () => [],
  contactShadow: false,
  params: {
    shape: p.select('形', { rect: '四角', round: '丸' }, 'rect'),
    width: p.mm('幅', 400, 3000, 1400),
    depth: p.mm('奥行き', 300, 3000, 2000, { hint: '丸の場合は幅＝直径' }),
    pattern: p.select('柄', { plain: '無地', border: 'ボーダー枠', stripe: 'ストライプ', check: 'チェック', kilim: 'キリム風' }, 'border'),
    pile: p.select('毛足', { flat: '薄手', shaggy: 'シャギー' }, 'flat'),
    color: p.color('ベース色', '#e7dfd2', { swatches: SWATCHES.fabric }),
    accent: p.color('柄の色', '#b9a58c', { swatches: SWATCHES.fabric }),
  },
  presets: [
    { name: '玄関マット', params: { width: 600, depth: 400, pattern: 'border', color: '#8c8a86', accent: '#4d4f53' } },
    { name: 'バスマット', params: { width: 600, depth: 450, pattern: 'plain', pile: 'shaggy', color: '#c9d6df' } },
    { name: 'キッチンマット', params: { width: 1800, depth: 450, pattern: 'stripe', color: '#efe9df', accent: '#9fb59a' } },
    { name: 'トイレマット', params: { width: 600, depth: 550, pattern: 'plain', pile: 'shaggy', color: '#e8c76a' } },
    { name: '丸いラグ', params: { shape: 'round', width: 1400, pattern: 'border' } },
  ],
  build({ shape, width, depth, pattern, pile, color, accent }) {
    const round = shape === 'round'
    const W = width
    const D = round ? width : depth
    const h = pile === 'shaggy' ? 28 : 10
    const tex = rugTexture(pattern, color, accent, round)
    const m = new THREE.MeshPhysicalMaterial({
      map: tex,
      // The pile: woven loops on a flat rug, long tufts on a shaggy one, at their real size whatever the rug's.
      bumpMap: pileTexture(pile === 'shaggy', W, D),
      bumpScale: pile === 'shaggy' ? 6 : 1.6,
      roughness: 1,
      sheen: pile === 'shaggy' ? 1 : 0.5,
      sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.3),
      sheenRoughness: 0.8,
    })
    const shapeGeo = round
      ? (() => {
          const s = new THREE.Shape()
          s.absarc(0, 0, W / 2, 0, Math.PI * 2, false)
          return s
        })()
      : roundedRect(W, D, 30)
    const mesh = extrude(shapeGeo, h, m, [0, h / 2, 0], { bevel: Math.min(4, h / 3), rot: [-Math.PI / 2, 0, 0] })
    // Remap UVs to 0..1 across the footprint so the pattern fits the rug.
    const uv = mesh.geometry.attributes.uv as THREE.BufferAttribute
    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / W + 0.5, pos.getY(i) / D + 0.5)
    mesh.castShadow = false
    mesh.userData.noShadow = true
    return group(mesh)
  },
})

// ---------------------------------------------------------------------------
// Curtain

export const curtain = defineAsset({
  type: 'curtain',
  label: 'カーテン',
  category: 'decor',
  description: '窓にかけるカーテンとレール。背面を窓のある壁につけ、position yはカーテンの下端（掃き出し窓なら10〜20、腰窓なら窓の下端-150くらい）',
  placement: 'wall',
  // Soft: furniture may stand on it or push it aside.
  blocks: false,
  elevation: 15,
  contactShadow: false,
  params: {
    width: p.mm('幅（レール）', 800, 3600, 1900),
    height: p.mm('丈', 800, 2600, 2100),
    open: p.number({ label: '開き具合', min: 0, max: 100, step: 1, default: 70, unit: '%', group: '形' }),
    lace: p.bool('レースカーテン', true),
    color: p.color('ドレープの色', '#9fb5a5', { swatches: SWATCHES.fabric }),
  },
  presets: [
    { name: '閉じた状態', params: { open: 0 } },
    { name: '腰窓用', params: { width: 1800, height: 1350 } },
  ],
  build({ width: W, height: H, open, lace, color }) {
    const g = group()
    const fab = mat('fabric', color, { side: THREE.DoubleSide })
    const o = open / 100
    // Rail
    const rail = mat('metal', '#d7d9dc', { roughness: 0.35 })
    g.add(panelOn(W + 100, 30, 40, rail, 0, H + 7, -40))
    for (const s of [-1, 1]) g.add(panelOn(20, 40, 80, rail, s * (W / 2 + 40), H + 7, -70))
    // Runners and hooks carry the cloth along the rail.
    const runners = (x0: number, x1: number, z: number) => {
      const n = Math.max(3, Math.round((x1 - x0) / 130))
      const hooks: THREE.Mesh[] = []
      const m = mat('plastic', '#eceae5')
      for (let i = 0; i <= n; i++) hooks.push(panel(7, 34, 4, m, [x0 + ((x1 - x0) * i) / n, H - 3, z], { edge: 1 }))
      return merged(hooks, m, { castShadow: false })
    }
    // Drape panels: each covers half the rail when closed, gathered toward the sides when open.
    const half = W / 2 + 30
    const pw = Math.max(W * 0.11, half * (1 - o * 0.82))
    const folds = Math.max(3, Math.round(half / 160))
    const amp = 18 + (half / pw) * 14
    for (const s of [-1, 1]) {
      const drape = drapery(pw, H, folds, Math.min(amp, 70), fab)
      drape.position.set(s * (W / 2 + 30 - pw / 2), H / 2, -15)
      g.add(drape, runners(drape.position.x - pw / 2 + 20, drape.position.x + pw / 2 - 20, -24))
    }
    if (lace) {
      const lm = mat('fabric', '#fbfaf6', { side: THREE.DoubleSide, roughness: 0.95 })
      const laceM = (lm as THREE.MeshPhysicalMaterial).clone()
      laceM.transparent = true
      laceM.opacity = 0.55
      laceM.depthWrite = false
      const lp = drapery(W + 40, H - 30, Math.round(W / 110), 14, laceM)
      lp.position.set(0, H / 2 + 15, -55)
      g.add(runners(-W / 2, W / 2, -55))
      lp.castShadow = false
      lp.userData.noShadow = true
      g.add(lp)
    }
    return g
  },
})

export const roomDivider = defineAsset({
  type: 'roomDivider',
  label: '間仕切りカーテン',
  category: 'decor',
  description:
    '天井のレールや突っ張り棒から下げて、部屋を区切るカーテン・のれん。天井から吊るす（position y は無視）。丈は天井高から 100 くらい引いた長さで床すれすれ。やわらかいので家具と重なってもよい',
  placement: 'ceiling',
  contactShadow: false,
  params: {
    width: p.mm('幅', 600, 3600, 1800),
    height: p.mm('丈', 300, 2600, 2300, { hardMax: 3100, hint: '天井から裾まで。床まで下げるなら天井高 −100、のれんなら 600〜1000' }),
    open: p.number({ label: '開き具合', min: 0, max: 100, step: 1, default: 0, unit: '%', group: '形' }),
    gather: p.select('寄せる側', { both: '両側', left: '左', right: '右' }, 'both', { group: '形' }),
    rail: p.select('レール', { ceiling: '天井のレール', rod: '突っ張り棒' }, 'ceiling', { group: '形' }),
    fabric: p.select('生地', { drape: 'ドレープ', lace: 'レース（透ける）', noren: 'のれん（切れ目）' }, 'drape', { group: '色・素材' }),
    color: p.color('色', '#d9d2c5', { swatches: SWATCHES.fabric }),
  },
  presets: [
    { name: '間仕切りカーテン', params: {} },
    { name: 'のれん', params: { width: 900, height: 900, fabric: 'noren', rail: 'rod', color: '#3d4a5c' } },
    { name: 'レースで仕切る', params: { fabric: 'lace', color: '#fbfaf6', open: 30, gather: 'left' } },
  ],
  build({ width: W, height: H, open, gather, rail, fabric, color }) {
    // Origin at the ceiling; everything hangs below it.
    const g = group()
    const metal = mat('metal', '#d7d9dc', { roughness: 0.35 })
    const top = rail === 'rod' ? -120 : -30
    if (rail === 'rod') {
      g.add(cyl(14, 14, W + 60, metal, [0, top, 0], { rot: [0, 0, Math.PI / 2], segments: 16 }))
      for (const s of [-1, 1]) g.add(cyl(22, 22, 30, mat('rubber', '#e9e6df'), [s * (W / 2 + 40), top, 0], { rot: [0, 0, Math.PI / 2], segments: 16 }))
    } else {
      g.add(panelOn(W + 40, 30, 40, metal, 0, -30, 0))
    }
    // The heading tucks into the rail, or wraps the rod.
    const hem = rail === 'rod' ? top + 12 : top + 3
    const drop = Math.max(100, H + hem)
    const lace = fabric === 'lace'
    const m0 = mat('fabric', color, { side: THREE.DoubleSide, roughness: lace ? 0.95 : undefined })
    let fab = m0
    if (lace) {
      const m = (m0 as THREE.MeshPhysicalMaterial).clone()
      m.transparent = true
      m.opacity = 0.55
      m.depthWrite = false
      fab = m
    }
    const o = open / 100
    if (fabric === 'noren') {
      // Flat panels with slits, slid aside by `open`.
      const n = W > 1200 ? 4 : W > 600 ? 3 : 2
      const pw = W / n - 8
      for (let i = 0; i < n; i++) {
        const x0 = -W / 2 + (W / n) * (i + 0.5)
        const x = gather === 'right' ? x0 + o * (W / 2 - x0) * 0.8 : gather === 'left' ? x0 - o * (x0 + W / 2) * 0.8 : x0 * (1 + o * 0.6)
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(pw, drop), fab)
        panel.position.set(Math.max(-W / 2 + pw / 2, Math.min(W / 2 - pw / 2, x)), hem - drop / 2, 0)
        g.add(panel)
      }
      return g
    }
    const panels = gather === 'both' ? [-1, 1] : [gather === 'left' ? -1 : 1]
    const share = W / panels.length + 20
    const pw = Math.max(W * 0.1, share * (1 - o * 0.82))
    const folds = Math.max(3, Math.round(share / 160))
    const amp = 18 + (share / pw) * 14
    for (const s of panels) {
      const d = drapery(pw, drop, folds, Math.min(amp, 70), fab)
      const edge = panels.length === 2 ? s * (W / 2 + 10) : s * (W / 2 + 10)
      d.position.set(edge - s * (pw / 2), hem - drop / 2, 0)
      if (lace) {
        d.castShadow = false
        d.userData.noShadow = true
      }
      g.add(d)
    }
    return g
  },
})

// ---------------------------------------------------------------------------
// Plants

function leafShape(len: number, wid: number, kind: 'heart' | 'oval' | 'sword' | 'split') {
  const s = new THREE.Shape()
  if (kind === 'sword') {
    s.moveTo(-wid / 2, 0)
    s.quadraticCurveTo(-wid / 2, len * 0.7, 0, len)
    s.quadraticCurveTo(wid / 2, len * 0.7, wid / 2, 0)
    s.closePath()
    return s
  }
  if (kind === 'split') {
    // Monstera: a heart whose edge is cut in towards the midrib between the side veins.
    const half: [number, number][] = [[wid * 0.06, len * 0.03], [wid * 0.2, -len * 0.05], [wid * 0.36, -len * 0.02], [wid * 0.47, len * 0.1]]
    const edge = (t: number): [number, number] => [(wid / 2) * Math.pow(Math.cos((t * Math.PI) / 2), 0.62), len * (0.18 + 0.82 * t)]
    for (let i = 0; i < 4; i++) {
      const t = 0.04 + i * 0.215
      half.push(edge(t), edge(t + 0.07), edge(t + 0.14))
      const [x, y] = edge(t + 0.165)
      if (i < 3) half.push([x * 0.42, y - len * 0.045], [x * 0.38, y - len * 0.02])
    }
    s.moveTo(0, len * 0.06)
    for (const [x, y] of half) s.lineTo(x, y)
    s.lineTo(0, len)
    for (const [x, y] of half.reverse()) s.lineTo(-x, y)
    s.closePath()
    return s
  }
  const lobe = kind === 'heart' ? wid * 0.15 : 0
  s.moveTo(0, lobe * 0.6)
  s.bezierCurveTo(-wid * 0.15, -lobe, -wid * 0.62, len * 0.05, -wid * 0.5, len * 0.45)
  s.bezierCurveTo(-wid * 0.4, len * 0.8, -wid * 0.1, len * 0.95, 0, len)
  s.bezierCurveTo(wid * 0.1, len * 0.95, wid * 0.4, len * 0.8, wid * 0.5, len * 0.45)
  s.bezierCurveTo(wid * 0.62, len * 0.05, wid * 0.15, -lobe, 0, lobe * 0.6)
  return s
}

function leafMesh(shape: THREE.Shape, len: number, curl: number, m: THREE.Material) {
  const geo = new THREE.ShapeGeometry(shape, 10)
  const pos = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    // Fold along the midrib and droop toward the tip.
    pos.setZ(i, -Math.abs(x) * 0.25 - Math.pow(y / len, 2) * curl)
  }
  geo.computeVertexNormals()
  const uv = geo.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / len + 0.5, pos.getY(i) / len)
  const mesh = new THREE.Mesh(geo, m)
  mesh.castShadow = true
  return mesh
}

/** Where the stalk joins a leaf: past the notch at its base. */
function onLeaf(leaf: THREE.Object3D, len: number): [number, number, number] {
  leaf.updateMatrix()
  return new THREE.Vector3(0, len * 0.14, 0).applyMatrix4(leaf.matrix).toArray()
}

export const plant = defineAsset({
  type: 'plant',
  label: '観葉植物',
  category: 'decor',
  description: '鉢植えの観葉植物。種類と高さを変えられる',
  placement: 'floor',
  // Nothing is meant to stand on it.
  surfaces: () => [],
  params: {
    kind: p.select('種類', { monstera: 'モンステラ', umbellata: 'ウンベラータ', sansevieria: 'サンスベリア', olive: 'オリーブ' }, 'monstera'),
    height: p.mm('高さ', 300, 1900, 900),
    potColor: p.color('鉢の色', '#e9e4dc', { swatches: ['#e9e4dc', '#c87f5c', '#2f2f31', '#8c8a86', '#b8875a', '#dfe8ec'] }),
    potStyle: p.select('鉢', { round: '丸', cylinder: '円筒', basket: 'バスケット' }, 'round'),
  },
  presets: [
    { name: '小さめ', params: { height: 450, kind: 'sansevieria', potColor: '#c87f5c' } },
    { name: '大きめ', params: { height: 1700, kind: 'umbellata', potStyle: 'basket' } },
  ],
  build({ kind, height: H, potColor, potStyle }) {
    const g = group()
    const r = rng(kind.length * 97 + Math.round(H))
    const potH = Math.max(150, Math.min(380, H * 0.28))
    const potR = potH * 0.62
    const pm = potStyle === 'basket' ? mat('fabric', '#c8b08a', { roughness: 1 }) : mat('ceramic', potColor, { roughness: 0.5 })
    if (potStyle === 'cylinder') g.add(cyl(potR, potR, potH, pm, [0, potH / 2, 0], { segments: 40 }))
    else if (potStyle === 'basket') {
      g.add(cyl(potR * 1.05, potR * 0.9, potH, pm, [0, potH / 2, 0], { segments: 40 }))
      const band = new THREE.Mesh(new THREE.TorusGeometry(potR * 1.05, 10, 6, 40), mat('fabric', '#a68a64'))
      band.rotation.x = Math.PI / 2
      band.position.y = potH
      g.add(band)
    } else
      g.add(
        lathe(
          [
            [potR * 0.6, 0],
            [potR * 0.95, potH * 0.35],
            [potR, potH * 0.8],
            [potR * 0.93, potH],
            [potR * 0.88, potH * 0.98],
          ],
          pm,
          [0, 0, 0],
          { segments: 40 },
        ),
      )
    g.add(cyl(potR * 0.88, potR * 0.88, 10, mat('matte', '#4a3a2c', { roughness: 1 }), [0, potH - 15, 0]))

    const leafGreen = kind === 'olive' ? '#7f9a6a' : kind === 'sansevieria' ? '#4f6e45' : '#3f6b3a'
    // New leaves are paler than old ones; every leaf gets one of three greens.
    const greens = [leafGreen, '#' + new THREE.Color(leafGreen).multiplyScalar(0.78).getHexString(), '#' + new THREE.Color(leafGreen).lerp(new THREE.Color('#9fc46a'), 0.35).getHexString()]
    const tone = () => mat('leaf', greens[Math.floor(r() * 3)], kind === 'olive' ? {} : { roughness: 0.4 })
    const stemM = mat('matte', kind === 'umbellata' || kind === 'olive' ? '#7a634d' : '#4f6e3a')
    const top = H - potH

    if (kind === 'sansevieria') {
      const n = 9
      for (let i = 0; i < n; i++) {
        const len = top * (0.6 + r() * 0.4)
        const leaf = leafMesh(leafShape(len, 70 + r() * 30, 'sword'), len, 30, mat('leaf', i % 3 ? '#4f6e45' : '#6f8c4a'))
        const a = (i / n) * Math.PI * 2 + r()
        leaf.position.set(Math.cos(a) * 40, potH - 10, Math.sin(a) * 40)
        leaf.rotation.set(0, -a + Math.PI / 2, 0)
        leaf.rotateX(-deg(6 + r() * 8))
        g.add(leaf)
      }
      return g
    }

    if (kind === 'monstera') {
      const n = Math.max(5, Math.round(top / 110))
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + r() * 0.6
        const reach = top * (0.35 + r() * 0.35)
        const stemTop: [number, number, number] = [Math.cos(a) * reach * 0.6, potH + top * (0.45 + r() * 0.45), Math.sin(a) * reach * 0.6]
        g.add(tube([[0, potH - 10, 0], [stemTop[0] * 0.4, (potH + stemTop[1]) / 2, stemTop[2] * 0.4], stemTop], 7, stemM))
        const len = Math.min(420, top * 0.45) * (0.7 + r() * 0.4)
        const leaf = leafMesh(leafShape(len, len * 0.95, len > 200 ? 'split' : 'heart'), len, len * 0.3, tone())
        leaf.position.set(...stemTop)
        leaf.rotation.order = 'YXZ'
        leaf.rotation.set(-deg(55 + r() * 25), -a + Math.PI / 2, 0)
        g.add(leaf, rod(stemTop, onLeaf(leaf, len), 5, stemM))
      }
      return g
    }

    // Tree types: trunk + leaves clustered at the top
    const trunkTop = potH + top * 0.55
    g.add(tube([[0, potH - 10, 0], [20, potH + top * 0.25, -10], [-10, trunkTop, 15]], kind === 'olive' ? 10 : 14, stemM))
    const crownY = potH + top * 0.72
    const twigs: THREE.Mesh[] = []
    const crownR = top * (kind === 'olive' ? 0.28 : 0.32)
    const n = kind === 'olive' ? 70 : Math.max(16, Math.round(top / 45))
    for (let i = 0; i < n; i++) {
      const u = r()
      const v = r()
      const th = u * Math.PI * 2
      const ph = Math.acos(2 * v - 1)
      const rr = crownR * (0.55 + r() * 0.45)
      const pos: [number, number, number] = [Math.sin(ph) * Math.cos(th) * rr, crownY + Math.cos(ph) * rr * 0.75, Math.sin(ph) * Math.sin(th) * rr]
      const len = kind === 'olive' ? 70 + r() * 20 : Math.min(320, top * 0.24) * (0.7 + r() * 0.4)
      const leaf = leafMesh(leafShape(len, kind === 'olive' ? len * 0.25 : len * 0.95, kind === 'olive' ? 'oval' : 'heart'), len, len * 0.2, tone())
      leaf.position.set(...pos)
      leaf.lookAt(pos[0] * 3, pos[1] + crownR, pos[2] * 3)
      leaf.rotateX(deg(70))
      g.add(leaf)
      // Every leaf hangs on something: a petiole of its own, or (olive) a twig shared by the leaves around it.
      if (kind === 'umbellata') g.add(tube([[-10, trunkTop - 40, 15], [pos[0] * 0.6, (trunkTop + pos[1]) / 2, pos[2] * 0.6], pos, onLeaf(leaf, len)], 5, stemM, { segments: 12 }))
      else twigs.push(tube([[-10, trunkTop - (i % 7) * top * 0.03, 15], [pos[0] * 0.55, trunkTop + (pos[1] - trunkTop) * 0.62, pos[2] * 0.55], pos], 2.4, stemM, { segments: 7 }))
    }
    if (twigs.length) g.add(merged(twigs, stemM))
    return g
  },
})

// ---------------------------------------------------------------------------
// Mirror, trash can, cushion

let mirrorMat: THREE.Material | undefined
/** Fake reflection: a soft gradient of wall and floor tones plus real env reflections on top. */
function mirrorMaterial() {
  if (mirrorMat) return mirrorMat
  if (HEADLESS) return new THREE.MeshStandardMaterial()
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 256
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 0, 256)
  g.addColorStop(0, '#d9dde0')
  g.addColorStop(0.55, '#e8e4dd')
  g.addColorStop(0.7, '#c9b49a')
  g.addColorStop(1, '#a88a6a')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 256)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  mirrorMat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.04, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.02, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.25 })
  return mirrorMat
}

export const mirror = defineAsset({
  type: 'mirror',
  label: '姿見',
  category: 'decor',
  description: '全身が映る鏡。壁に立てかける、左右の支柱で支えて角度を変えるスタンド式、後ろ脚で立てるイーゼル式',
  placement: 'floor',
  // Nothing is meant to stand on it.
  surfaces: () => [],
  params: {
    width: p.mm('幅', 300, 900, 450),
    height: p.mm('高さ', 1000, 1900, 1500),
    style: p.select('置き方', { lean: '壁に立てかけ', stand: 'スタンド（支柱ではさむ）', easel: 'イーゼル（後ろ脚）' }, 'lean'),
    tilt: p.number({ label: '傾き', min: 0, max: 15, step: 1, default: 6, unit: '°', group: '形', hint: '鏡を後ろに倒す角度' }),
    frame: p.select('フレーム', { thin: '細い', wide: '太い', none: 'なし' }, 'thin'),
    frameColor: p.color('フレームの色', '#b8875a', { swatches: [...SWATCHES.wood, ...SWATCHES.metal] }),
  },
  presets: [
    { name: 'スタンドミラー', params: { style: 'stand', tilt: 5 } },
    { name: 'イーゼル', params: { style: 'easel', frame: 'wide', frameColor: '#f1ece4' } },
    { name: '黒い細枠', params: { frameColor: '#2b2b2b', width: 400, height: 1600 } },
  ],
  body: ({ width: W, height: H, style, tilt }) => {
    // Footprint of the mirror on the floor: the frame plus how far its top leans back.
    const back = style === 'stand' ? 230 : Math.sin(deg(style === 'easel' ? 14 : tilt)) * H + 40
    const sideW = style === 'stand' ? W + 80 : W
    return { min: { x: -sideW / 2, y: 0, z: -back }, max: { x: sideW / 2, y: H + (style === 'stand' ? 80 : 0), z: 40 } }
  },
  build({ width: W, height: H, style, tilt, frame, frameColor }) {
    const g = group()
    const fw = frame === 'none' ? 0 : frame === 'thin' ? 25 : 60
    const metal = SWATCHES.metal.includes(frameColor)
    const fm = metal ? mat('powder', frameColor) : mat('wood', frameColor)
    const glass = mirrorMaterial()
    // The mirror panel, built with its bottom edge on its local origin and its face towards +Z.
    const m = new THREE.Group()
    const t = 30
    if (fw > 0) m.add(extrude(roundedRect(W, H, frame === 'wide' ? 6 : 3), t, fm, [0, H / 2, 0], { bevel: 2 }))
    else m.add(panelOn(W, H, 6, mat('plastic', '#c9ccd0'), 0, 0, -t / 2 + 3, { edge: 1 }))
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(W - fw * 2, H - fw * 2), glass)
    pane.position.set(0, H / 2, fw > 0 ? t / 2 + 0.5 : -t / 2 + 6.5)
    m.add(pane)
    if (style === 'lean') {
      // Leaning on the wall: the bottom edge stays on the floor in front, the top rests further back.
      m.rotation.x = -deg(tilt)
      g.add(m)
    } else if (style === 'easel') {
      // A fold-out leg from the upper back to the floor behind, with a stop strap.
      const a = deg(Math.max(8, tilt))
      m.rotation.x = -a
      g.add(m)
      const topY = H * 0.78 * Math.cos(a)
      const topZ = -H * 0.78 * Math.sin(a) - t / 2
      const footZ = topZ - topY * Math.tan(deg(20))
      g.add(tube([[0, topY, topZ], [0, 0, footZ]], 14, fm, { segments: 2 }))
      g.add(tube([[0, topY * 0.3, -H * 0.3 * Math.sin(a) - t / 2], [0, topY * 0.3, topZ - topY * 0.7 * Math.tan(deg(20))]], 3, mat('fabric', '#3a3b3e'), { segments: 2 }))
    } else {
      // Stand: two side posts on splayed feet hold the mirror by pivots at mid-height.
      const postX = W / 2 + 28
      const pivotY = 60 + H / 2
      const postH = H + 80
      for (const s of [-1, 1]) {
        g.add(panelOn(30, postH, 30, fm, s * postX, 0, 0, { edge: 3 }))
        g.add(panelOn(36, 26, 380, fm, s * postX, 0, -60, { edge: 4 }))
        g.add(cyl(16, 16, 22, mat('powder', '#2b2b2b'), [s * (postX - 22), pivotY, 0], { rot: [0, 0, Math.PI / 2], segments: 20 }))
      }
      g.add(panelOn(W + 56, 24, 24, fm, 0, 14, -80, { edge: 3 })) // stretcher
      const pivot = new THREE.Group()
      pivot.position.set(0, pivotY, 0)
      m.position.y = -H / 2
      pivot.add(m)
      pivot.rotation.x = -deg(tilt)
      g.add(pivot)
    }
    return g
  },
})

export const trashCan = defineAsset({
  type: 'trashCan',
  label: 'ゴミ箱',
  category: 'decor',
  description: 'ゴミ箱。丸・角・分別スリム。フタなし・スイング・ペダル・跳ね上げ。フタなしなら中が空洞でゴミ袋のふちが見える',
  placement: 'floor',
  // Nothing is meant to stand on it.
  surfaces: () => [],
  params: {
    shape: p.select('形', { round: '丸', square: '角', slim: '分別スリム（2 つ）' }, 'round'),
    height: p.mm('高さ', 250, 700, 380),
    lid: p.select('フタ', { none: 'なし', swing: 'スイング', pedal: 'ペダル式', flip: '跳ね上げ（開いた状態）' }, 'none'),
    bag: p.bool('ゴミ袋', true),
    color: p.color('色', '#f2efe9', { swatches: ['#f2efe9', '#2f2f31', '#c9ccd0', '#b8875a', '#9fb5a5', '#e8c76a'] }),
  },
  presets: [
    { name: 'ペダル式', params: { lid: 'pedal', height: 450, color: '#c9ccd0' } },
    { name: '分別スリム', params: { shape: 'slim', height: 600, lid: 'swing', color: '#2f2f31' } },
    { name: '木目の角型', params: { shape: 'square', color: '#b8875a' } },
  ],
  build({ shape, height: H, lid, bag, color }) {
    const g = group()
    const steel = color === '#c9ccd0'
    const m = steel ? mat('stainless', color) : color === '#b8875a' ? mat('wood', color) : mat('plastic', color, { roughness: 0.35 })
    const t = 4
    const bodyH = lid === 'none' || lid === 'flip' ? H : H - 28
    const bagM = mat('plastic', '#e9ece8', { roughness: 0.55 })
    const floorM = mat('matte', '#5a5752')
    // Footprint and opening, per shape.
    const round = shape === 'round'
    const w = shape === 'slim' ? 220 : 260
    const d = shape === 'slim' ? 420 : 260
    if (round) {
      // A hollow tapered tub: outer wall, rim, inner wall and floor in one lathe.
      g.add(
        lathe(
          [
            [0, 0],
            [112, 0],
            [116, 4],
            [130, bodyH - 4],
            [131, bodyH],
            [131 - t, bodyH],
            [112 - t, t + 6],
            [0, t + 6],
          ],
          m,
          [0, 0, 0],
          { segments: 48 },
        ),
      )
      g.add(cyl(104, 104, 1, floorM, [0, t + 7, 0], { segments: 32 }))
      if (bag && lid === 'none') {
        // The bag's edge folded over the rim, a little loose.
        g.add(new THREE.Mesh(new THREE.TorusGeometry(130, 3.5, 6, 48), bagM).translateY(bodyH - 6).rotateX(Math.PI / 2))
        g.add(cyl(131, 130, 22, bagM, [0, bodyH - 14, 0], { open: true, segments: 48 }))
      }
    } else {
      // Square / slim: four walls and a floor, with eased edges.
      g.add(panelOn(w, t + 6, d, m, 0, 0, 0, { edge: 4 }))
      for (const s of [-1, 1]) {
        g.add(panelOn(w, bodyH, t, m, 0, 0, s * (d / 2 - t / 2), { edge: 2 }))
        g.add(panelOn(t, bodyH, d - t * 2, m, s * (w / 2 - t / 2), 0, 0, { edge: 2 }))
      }
      g.add(panelOn(w - t * 2 - 2, 1, d - t * 2 - 2, floorM, 0, t + 6, 0))
      if (shape === 'slim') g.add(panelOn(w - t * 2, bodyH - 10, t, m, 0, 0, 0, { edge: 1.5 }))
      if (bag && lid === 'none')
        for (const s of shape === 'slim' ? [-1, 1] : [0]) {
          const dz = shape === 'slim' ? s * (d / 4) : 0
          const dd = shape === 'slim' ? d / 2 : d
          for (const k of [-1, 1]) {
            g.add(panelOn(w + 2, 20, 2, bagM, 0, bodyH - 18, dz + k * (dd / 2 - (shape === 'slim' && k === -s ? t : 0))))
          }
        }
    }
    const lidM = steel ? mat('stainless', color) : mat('plastic', color, { roughness: 0.3 })
    const dark = mat('plastic', '#2b2b2e', { roughness: 0.5 })
    const cells = shape === 'slim' ? [-1, 1] : [0]
    const cd = shape === 'slim' ? d / 2 : d
    /** One lid, its rim at y 0, centred on its bin. */
    const cap = () =>
      round
        ? group(lathe([[0, 0], [134, 0], [134, 10], [126, 22], [96, 31], [0, 34]], lidM, [0, 0, 0], { segments: 48 }))
        : group(panelOn(w + 6, 16, cd + (shape === 'slim' ? 2 : 6), lidM, 0, 0, 0, { edge: 5 }), panelOn(w - 34, 9, cd - 34, lidM, 0, 13, 0, { edge: 5 }))
    if (lid === 'swing') {
      // A domed hood with a flap on a pin across it, resting a little ajar.
      for (const s of cells) {
        const z = s * (d / 4)
        const [hw, hd] = round ? [92, 58] : [w / 2 - 32, cd / 2 - 34]
        const L = new THREE.Group()
        const s2 = round ? new THREE.Shape().absarc(0, 0, 134, 0, Math.PI * 2, false) : roundedRect(w + 6, cd + (shape === 'slim' ? 2 : 6), 14)
        const hole = new THREE.Path(roundedRect(hw * 2, hd * 2, 14).getPoints(8))
        ;(s2 as THREE.Shape).holes.push(hole)
        L.add(extrude(s2 as THREE.Shape, 26, lidM, [0, 13, 0], { rot: [-Math.PI / 2, 0, 0], bevel: 7 }))
        const flap = panel(hw * 2 - 5, 7, hd * 2 - 5, steel ? dark : lidM, [0, 17, 0], { edge: 3 })
        flap.rotation.x = deg(9)
        L.add(flap, cyl(4, 4, hw * 2 + 8, dark, [0, 14, 0], { rot: [0, 0, Math.PI / 2], segments: 10 }))
        L.position.set(0, bodyH, z)
        g.add(L)
      }
    } else if (lid === 'pedal') {
      const front = round ? 118 : d / 2
      const rear = round ? -118 : -d / 2
      for (const s of cells) {
        const L = cap()
        L.position.set(0, bodyH, s * (d / 4))
        g.add(L)
      }
      // The pedal sticks out of a dark plinth; its rod runs up the back to the hinge.
      if (round) g.add(cyl(122, 122, 26, dark, [0, 13, 0], { segments: 48 }))
      else g.add(panelOn(w + 3, 26, d + 3, dark, 0, 0, 0, { edge: 3 }))
      const pm = mat('stainless', '#c9ccd0')
      const pedal = panel(74, 5, 62, pm, [0, 16, front + 22], { edge: 2 })
      pedal.rotation.x = deg(-8)
      g.add(pedal)
      g.add(panelOn(76, 30, 18, dark, 0, bodyH - 8, rear - (round ? 12 : 4), { edge: 4 }), cyl(5, 5, 84, pm, [0, bodyH + 10, rear - (round ? 12 : 6)], { rot: [0, 0, Math.PI / 2], segments: 10 }))
      if (!steel) g.add(panelOn(60, 5, 8, dark, 0, bodyH + 4, (round ? 134 : d / 2 + 3) + 2, { edge: 2 }))
    } else if (lid === 'flip') {
      // Lids hinged at the back of each bin, standing open.
      const pivot = new THREE.Group()
      pivot.position.set(0, bodyH, round ? -130 : -d / 2)
      for (const s of cells) {
        const L = cap()
        L.position.z = (round ? 130 : d / 2) + s * (d / 4)
        pivot.add(L)
      }
      pivot.rotation.x = -deg(100)
      g.add(pivot)
      g.add(cyl(5, 5, 90, dark, [0, bodyH, round ? -130 : -d / 2], { rot: [0, 0, Math.PI / 2], segments: 10 }))
    }
    return g
  },
})

export const cushion = defineAsset({
  type: 'cushion',
  label: 'クッション',
  category: 'decor',
  description: '床やソファに置くクッション・座布団',
  placement: 'floor',
  // Soft: furniture may stand on it or push it aside.
  blocks: false,
  // Nothing is meant to stand on it.
  surfaces: () => [],
  params: {
    kind: p.select('種類', { square: '四角クッション', zabuton: '座布団', round: '丸クッション' }, 'zabuton'),
    size: p.mm('大きさ', 350, 650, 550),
    color: p.color('色', '#e8c76a', { swatches: SWATCHES.fabric }),
  },
  build({ kind, size, color }) {
    const m = mat('fabric', color)
    if (kind === 'round') return group(roundCushion(size / 2, 120, m, [0, 60, 0], { radius: 45, button: true }))
    if (kind === 'square') return group(pillow(size, size * 0.34, size, m, [0, size * 0.17, 0], { draw: 0.07 }))
        // Zabuton: thin and flat with a stitch in the middle and a tassel on every corner.
    const D = size * 1.06
    const g = group(pillow(size, 76, D, m, [0, 38, 0], { draw: 0.025, plump: 0.3 }))
    for (const s of [-1, 1]) {
      g.add(tube([[-14, 74, s * -14], [0, 77, 0], [14, 74, s * 14]], 1.6, m, { segments: 6 }))
      for (const t of [-1, 1]) for (let i = 0; i < 3; i++) g.add(tube([[s * (size / 2 - 6), 38, t * (D / 2 - 6)], [s * (size / 2 - 4 - i * 9), 12, t * (D / 2 - 22 + i * 9)]], 1.8, m, { segments: 4 }))
    }
    return g
  },
})
