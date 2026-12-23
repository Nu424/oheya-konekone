import * as THREE from 'three'
import { mat, SWATCHES } from '../../three/materials'
import { cyl, deg, group, panelOn, panel, boxOn, merged } from '../kit'
import { duvet, pillow, upholstered } from '../soft'
import { p } from '../params'
import { rod } from '../parts'
import { defineAsset } from '../types'

const MATTRESS_W = { single: 970, semiDouble: 1200, double: 1400, queen: 1600 } as const

/** The inside of a duvet cover: the same colour, paler. */
const reverseSide = (color: string) => '#' + new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.5).getHexString()

/** Mattress, pillows and duvet on a deck at `deck` (mm). Returns the height of the mattress top. `foot` is how far the duvet hangs past the mattress. */
function bedding(g: THREE.Group, o: { mw: number; length: number; deck: number; mattress: number; sheetColor: string; beddingColor: string; duvet: boolean; foot?: number }) {
  const { mw, length, deck, mattress: mt } = o
  const sheet = mat('fabric', o.sheetColor)
  g.add(upholstered(mw, mt, length, sheet, [0, deck + mt / 2, 0], { grain: 'z', radius: Math.min(45, mt * 0.3), crown: 4, bulge: 3, slack: 2, piping: 'y' }))
  const top = deck + mt
  const pillows = mw >= 1400 ? 2 : 1
  const pw = Math.min(630, mw / pillows - 60)
  for (let i = 0; i < pillows; i++) {
    const x = pillows === 1 ? 0 : (i - 0.5) * (pw + 30)
    // Propped up a little towards the headboard.
    g.add(pillow(pw, 150, 420, sheet, [x, top + 62, -length / 2 + 245], { rot: [deg(7), deg(i ? -2 : 2), 0] }))
  }
  if (o.duvet) {
    const d = duvet(
      { width: mw, length: length * 0.72, loft: 48, drop: Math.min(mt + 40, 260), side: 45, foot: o.foot ?? 30, fold: 230 },
      mat('fabric', o.beddingColor),
      mat('fabric', reverseSide(o.beddingColor)),
    )
    d.position.set(0, top, length / 2)
    g.add(d)
  }
  return top
}

type BedParams = { size: keyof typeof MATTRESS_W; length: number; frame: string; legHeight: number; headboard: string; mattress: number }

/** Heights and the headboard's shelf, shared by the geometry and the surfaces. */
function bedLayout(q: BedParams) {
  const ft = q.frame === 'none' ? 0 : 30 // frame side thickness
  const W = MATTRESS_W[q.size] + ft * 2
  const L = q.length + ft * 2
  // Top of the slats the mattress rests on.
  const deck = q.frame === 'wood' || q.frame === 'steel' ? q.legHeight + 120 : q.frame === 'storage' ? 330 : q.frame === 'low' ? 140 : 0
  const shelf = q.headboard === 'shelf' && q.frame !== 'none' && q.frame !== 'steel'
  const hbH = deck + q.mattress + 380
  const hbD = q.headboard === 'shelf' ? 220 : 40
  const hbZ = -L / 2 - hbD / 2 + (q.frame === 'wood' ? 0 : 10)
  return { ft, W, L, deck, shelf, hbH, hbD, hbZ, niche: { y: hbH - 180, h: 140, wall: 30, back: 15 } }
}

export const bed = defineAsset({
  type: 'bed',
  label: 'ベッド',
  category: 'bed',
  description: 'ベッド。サイズ（シングル〜クイーン）、フレームの種類、脚の高さ、ヘッドボードの有無、寝具の色を変えられる。足元が正面(+Z)、頭側が背面',
  placement: 'floor',
  // Only the headboard's shelf holds things (a clock, a phone, a lamp).
  surfaces: (q) => {
    const { W, shelf, hbH, hbD, hbZ, niche: n } = bedLayout(q)
    if (!shelf) return []
    const z = { minZ: hbZ - hbD / 2, maxZ: hbZ + hbD / 2 }
    return [
      { y: hbH, minX: -W / 2, maxX: W / 2, ...z, label: 'ヘッドボードの上' },
      { y: n.y, minX: -W / 2 + n.wall, maxX: W / 2 - n.wall, minZ: z.minZ + n.back, maxZ: z.maxZ, clearance: n.h, label: 'ヘッドボードの棚' },
    ]
  },
  params: {
    size: p.select('サイズ', { single: 'シングル', semiDouble: 'セミダブル', double: 'ダブル', queen: 'クイーン' }, 'single', { group: 'サイズ' }),
    length: p.mm('長さ', 1950, 2150, 1950, { hint: 'マットレスの長さ。フレームはこれより少し長くなる' }),
    frame: p.select('フレーム', { wood: '木製・脚つき', steel: 'スチール', storage: '収納付き', low: 'ローベッド', none: 'マットレスのみ' }, 'wood'),
    legHeight: p.mm('脚の高さ', 0, 400, 180, { group: '形', hint: '木製・スチールのときに有効。高いと下に収納ケースが入る' }),
    headboard: p.select('ヘッドボード', { none: 'なし', panel: 'パネル', shelf: '棚付き' }, 'panel'),
    mattress: p.mm('マットレス厚', 100, 300, 200),
    frameColor: p.color('フレーム', '#b8875a', { swatches: SWATCHES.wood }),
    beddingColor: p.color('掛け布団', '#c9d6df', { swatches: SWATCHES.fabric }),
    sheetColor: p.color('シーツ・枕', '#f4f1ec', { swatches: SWATCHES.fabric }),
    duvet: p.bool('掛け布団', true),
  },
  presets: [
    { name: 'シングル・木製', params: { size: 'single', frame: 'wood' } },
    { name: 'セミダブル・収納付き', params: { size: 'semiDouble', frame: 'storage', frameColor: '#f1ece4', beddingColor: '#c9d6df' } },
    { name: 'ローベッド', params: { size: 'semiDouble', frame: 'low', headboard: 'none', frameColor: '#6b4a34', beddingColor: '#9fb59a' } },
    { name: 'アイアン', params: { frame: 'steel', legHeight: 300, frameColor: '#2b2b2b', beddingColor: '#d8a48f' } },
  ],
  build(q) {
    const { size, length, frame, legHeight, headboard, mattress: mt, frameColor, beddingColor, sheetColor, duvet: hasDuvet } = q
    const mw = MATTRESS_W[size]
    const { ft, W, L, deck, shelf, hbH, hbD, hbZ, niche } = bedLayout(q)
    const wood = frame === 'steel' ? mat('metal', frameColor, { roughness: 0.45 }) : mat('wood', frameColor)
    const g = group()

    if (frame === 'wood') {
      const railH = 160
      const ry = deck - railH + 60
      g.add(panelOn(ft, railH, L, wood, -W / 2 + ft / 2, ry, 0, { grain: 'z' }))
      g.add(panelOn(ft, railH, L, wood, W / 2 - ft / 2, ry, 0, { grain: 'z' }))
      g.add(panelOn(W, railH, ft, wood, 0, ry, L / 2 - ft / 2))
      g.add(panelOn(W, railH, ft, wood, 0, ry, -L / 2 + ft / 2))
      if (legHeight > 0) {
        const lh = ry
        for (const sx of [-1, 1])
          for (const sz of [-1, 1]) g.add(panelOn(60, lh, 60, wood, sx * (W / 2 - 30), 0, sz * (L / 2 - 30), { grain: 'y' }))
        if (mw >= 1400) for (const sz of [-1, 1]) g.add(panelOn(60, lh, 60, wood, 0, 0, sz * (L / 2 - 30)))
      }
    } else if (frame === 'steel') {
      const r = 14
      const top = deck - 20
      for (const sx of [-1, 1]) {
        g.add(cyl(r, r, L, wood, [sx * (W / 2 - r), top, 0], { rot: [Math.PI / 2, 0, 0] }))
        for (const sz of [-1, 1]) g.add(cyl(r, r, top, wood, [sx * (W / 2 - r), top / 2, sz * (L / 2 - r)]))
      }
      for (const sz of [-1, 1]) g.add(cyl(r, r, W, wood, [0, top, sz * (L / 2 - r)], { rot: [0, 0, Math.PI / 2] }))
      // Footboard bars
      for (let i = 0; i < 5; i++) {
        const x = -W / 2 + r + ((W - 2 * r) / 4) * i
        g.add(cyl(8, 8, 260, wood, [x, top + 130, L / 2 - r]))
      }
      g.add(cyl(r, r, W, wood, [0, top + 260, L / 2 - r], { rot: [0, 0, Math.PI / 2] }))
    } else if (frame === 'storage' || frame === 'low') {
      g.add(panelOn(W, deck, L, wood, 0, 0, 0, { grain: 'z' }))
      if (frame === 'storage') {
        // Two drawers on the +X side
        const dl = (L - 200) / 2 - 20
        const front = mat('wood', frameColor, { roughness: 0.5 })
        for (const i of [0, 1]) {
          const z = L / 2 - 100 - dl / 2 - i * (dl + 20)
          g.add(panelOn(16, deck - 80, dl, front, W / 2 + 6, 30, z))
          g.add(panelOn(10, 22, 160, mat('metal', '#a7aaae'), W / 2 + 18, deck - 120, z))
        }
        g.add(panelOn(W - 20, 30, L - 20, mat('matte', '#2b2420'), 0, 0, 0)) // plinth shadow gap
      }
    }

    const top = bedding(g, { mw, length, deck, mattress: mt, sheetColor, beddingColor, duvet: hasDuvet, foot: frame === 'wood' ? 22 : frame === 'steel' ? 30 : 37 }) // tucked behind the foot rail

    // Headboard
    if (headboard !== 'none' && frame === 'steel') {
      // Iron bars headboard
      const hbH = top + 420
      const z = -L / 2 + 14
      for (const sx of [-1, 1]) g.add(cyl(14, 14, hbH, wood, [sx * (W / 2 - 14), hbH / 2, z]))
      g.add(cyl(14, 14, W, wood, [0, hbH, z], { rot: [0, 0, Math.PI / 2] }))
      g.add(cyl(12, 12, W, wood, [0, top + 60, z], { rot: [0, 0, Math.PI / 2] }))
      const n = Math.round(W / 140)
      for (let i = 1; i < n; i++) g.add(cyl(7, 7, hbH - top - 60, wood, [-W / 2 + (W / n) * i, (hbH + top + 60) / 2, z]))
    } else if (headboard !== 'none' && frame !== 'none') {
      if (!shelf) g.add(panelOn(W, hbH, hbD, wood, 0, 0, hbZ, { grain: 'x' }))
      else {
        // An open shelf along the top: the box below, a board above, two ends and a back.
        const n = niche
        g.add(panelOn(W, n.y, hbD, wood, 0, 0, hbZ, { grain: 'x' }))
        g.add(panelOn(W, hbH - n.y - n.h, hbD, wood, 0, n.y + n.h, hbZ, { grain: 'x' }))
        for (const s of [-1, 1]) g.add(panelOn(n.wall, n.h, hbD, wood, s * (W / 2 - n.wall / 2), n.y, hbZ, { grain: 'y' }))
        g.add(panelOn(W - n.wall * 2, n.h, n.back, wood, 0, n.y, hbZ - hbD / 2 + n.back / 2, { grain: 'x' }))
      }
    }
    return g
  },
})

export const futon = defineAsset({
  type: 'futon',
  label: '敷布団',
  category: 'bed',
  description: '床に敷く布団。たたんだ状態にもできる',
  placement: 'floor',
  // Nothing is meant to stand on it.
  surfaces: () => [],
  params: {
    width: p.mm('幅', 900, 1500, 1000),
    length: p.mm('長さ', 1900, 2200, 2100),
    thickness: p.mm('厚み', 40, 150, 80),
    folded: p.bool('三つ折りにたたむ', false),
    color: p.color('布団の色', '#f1ede6', { swatches: SWATCHES.fabric }),
    coverColor: p.color('掛け布団', '#c9d6df', { swatches: SWATCHES.fabric }),
  },
  build({ width, length, thickness, folded, color, coverColor }) {
    const fab = mat('fabric', color)
    const cover = mat('fabric', coverColor)
    const g = group()
    if (folded) {
      const fl = length / 3
      for (let i = 0; i < 3; i++) g.add(upholstered(width, thickness, fl, fab, [0, thickness * (i + 0.5), 0], { grain: 'x', radius: thickness * 0.45, crown: 3, slack: 6 }))
      for (let i = 0; i < 2; i++) g.add(upholstered(width + 40, 70, fl + 20, cover, [0, thickness * 3 + 35 + i * 70, 0], { grain: 'x', radius: 32, crown: 5, slack: 10 }))
      g.add(pillow(560, 120, 360, fab, [0, thickness * 3 + 140 + 50, 0]))
      return g
    }
    g.add(upholstered(width, thickness, length, fab, [0, thickness / 2, 0], { grain: 'z', radius: thickness * 0.45, crown: 5, slack: 6, piping: 'y' }))
    // The cover spreads over the futon and ends in soft folds just above the floor.
    const over = duvet({ width, length: length * 0.7, loft: 44, drop: thickness - 6, side: 48, foot: 20, fold: 200 }, cover, mat('fabric', reverseSide(coverColor)))
    over.position.set(0, thickness, length / 2)
    g.add(over)
    g.add(pillow(560, 120, 360, fab, [0, thickness + 50, -length / 2 + 215]))
    return g
  },
})

type LoftParams = { size: 'single' | 'semiDouble'; length: number; deckHeight: number; frame: string; ladder: string; ladderSide: string; guard: number; mattress: number }

/** Outer size, post size and where the ladder goes, shared by the geometry and the solid parts. */
function loftLayout(q: LoftParams) {
  const post = q.frame === 'wood' ? 60 : 40
  const W = MATTRESS_W[q.size] + post * 2
  const L = q.length + post * 2
  const top = q.deckHeight + q.guard
  const lw = 360
  const slant = q.ladder === 'slant' ? Math.min(520, q.deckHeight * 0.32) : 0
  // Ladder rectangle in the bed's frame (x across, z along), standing outside the frame.
  const side = q.ladderSide
  const along = side === 'end' ? 'x' : 'z'
  const out = 50 + slant
  const ladder =
    side === 'end'
      ? { minX: W / 2 - post - lw, maxX: W / 2 - post, minZ: L / 2, maxZ: L / 2 + out }
      : side === 'right'
        ? { minX: W / 2, maxX: W / 2 + out, minZ: L / 2 - post - lw - 150, maxZ: L / 2 - post - 150 }
        : { minX: -W / 2 - out, maxX: -W / 2, minZ: L / 2 - post - lw - 150, maxZ: L / 2 - post - 150 }
  return { post, W, L, top, lw, slant, ladder, along }
}

/**
 * The bars that keep the posts from racking: two between the posts at either end, and two along the back. The front
 * (the ladder's side; the right when the ladder is at the foot) stays open so furniture can go under the deck.
 */
function loftBraces(q: LoftParams) {
  const { post, W, L } = loftLayout(q)
  const r = q.frame === 'wood' ? 14 : 12
  const levels = q.deckHeight > 1150 ? [190, Math.round(q.deckHeight * 0.58)] : q.deckHeight > 850 ? [190] : []
  const back = q.ladderSide === 'left' ? 1 : -1
  return { r, levels, back, x: W / 2 - post / 2, z: L / 2 - post / 2, h: q.frame === 'wood' ? 70 : r * 2 }
}

export const loftBed = defineAsset({
  type: 'loftBed',
  label: 'ロフトベッド',
  category: 'bed',
  description:
    '床板が高いベッド。下の空いたところにデスク・ソファ・収納を置ける（柱・はしご以外はぶつからない）。ミドルは床板 800〜1000、ハイは 1400〜1600。天井とマットレスのあいだは 700 くらい空けると起き上がれる。足元が正面(+Z)',
  placement: 'floor',
  surfaces: () => [],
  params: {
    size: p.select('サイズ', { single: 'シングル', semiDouble: 'セミダブル' }, 'single', { group: 'サイズ' }),
    length: p.mm('長さ', 1950, 2100, 1950, { hardMax: 2200, hint: 'マットレスの長さ' }),
    deckHeight: p.mm('床板の高さ', 700, 1700, 1450, { hardMax: 1800, hint: '床から床板の上面まで。下に入れる物の高さ＋100 くらい' }),
    frame: p.select('フレーム', { steel: 'スチールパイプ', wood: '木製' }, 'steel'),
    ladder: p.select('はしご', { straight: 'まっすぐ', slant: 'ななめ（上りやすい）' }, 'straight'),
    ladderSide: p.select('はしごの位置', { right: '右の側面', left: '左の側面', end: '足元' }, 'right', { hint: '足元側から見た左右' }),
    guard: p.mm('柵の高さ', 200, 450, 320, { group: '形', hardMax: 500, hint: '床板の上面から' }),
    mattress: p.mm('マットレス厚', 60, 200, 100),
    frameColor: p.color('フレーム', '#f4f4f2', { swatches: ['#f4f4f2', '#2b2b2e', '#8e9196', ...SWATCHES.wood.slice(0, 5)] }),
    beddingColor: p.color('掛け布団', '#9fb59a', { swatches: SWATCHES.fabric }),
    sheetColor: p.color('シーツ・枕', '#f4f1ec', { swatches: SWATCHES.fabric }),
    duvet: p.bool('掛け布団', true),
  },
  presets: [
    { name: 'ハイ（黒）', params: { deckHeight: 1550, frameColor: '#2b2b2e', beddingColor: '#d9d2c5' } },
    { name: 'ミドル', params: { deckHeight: 900, ladder: 'slant', ladderSide: 'end', beddingColor: '#c9d6df' } },
    { name: '木製', params: { frame: 'wood', frameColor: '#b8875a', ladder: 'slant', deckHeight: 1400, beddingColor: '#e8c76a' } },
    { name: 'セミダブル', params: { size: 'semiDouble', deckHeight: 1500, frameColor: '#8e9196' } },
  ],
  solids: (q) => {
    const { post, W, L, top, ladder } = loftLayout(q)
    const parts = []
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const x = sx * (W / 2 - post / 2)
        const z = sz * (L / 2 - post / 2)
        parts.push({ min: { x: x - post / 2, y: 0, z: z - post / 2 }, max: { x: x + post / 2, y: top, z: z + post / 2 } })
      }
    // The deck with its rails and the bedding; the space under it is free.
    parts.push({ min: { x: -W / 2, y: q.deckHeight - 90, z: -L / 2 }, max: { x: W / 2, y: top, z: L / 2 } })
    const b = loftBraces(q)
    for (const y of b.levels) {
      for (const s of [-1, 1]) parts.push({ min: { x: -b.x, y: y - b.h / 2, z: s * b.z - b.r }, max: { x: b.x, y: y + b.h / 2, z: s * b.z + b.r } })
      parts.push({ min: { x: b.back * b.x - b.r, y: y - b.h / 2, z: -b.z }, max: { x: b.back * b.x + b.r, y: y + b.h / 2, z: b.z } })
    }
    parts.push({ min: { x: ladder.minX, y: 0, z: ladder.minZ }, max: { x: ladder.maxX, y: top, z: ladder.maxZ } })
    return parts
  },
  build(q) {
    const { post, W, L, top, lw, slant, ladder, along } = loftLayout(q)
    const steel = q.frame === 'steel'
    const fm = steel ? mat('powder', q.frameColor) : mat('wood', q.frameColor)
    const g = group()
    const deck = q.deckHeight
    const px = W / 2 - post / 2
    const pz = L / 2 - post / 2
    const cap = mat('rubber', '#2a2a2a')
    /** A bar between two points: steel tube, or a board on edge (`h` high). */
    const bar = (a: [number, number, number], b: [number, number, number], r: number, h: number) => {
      if (steel) return rod(a, b, r, fm)
      const m = panel(24, h, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), fm, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], { edge: 2, grain: 'z' })
      m.lookAt(b[0], b[1], b[2])
      return m
    }
    // Posts with a foot and a cap.
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        if (steel) {
          g.add(cyl(19, 19, top - 14, fm, [sx * px, 8 + (top - 14) / 2, sz * pz], { segments: 20 }))
          g.add(cyl(21, 22, 26, cap, [sx * px, 13, sz * pz], { segments: 20 }), cyl(14, 20, 8, cap, [sx * px, top - 4, sz * pz], { segments: 20 }))
        } else g.add(panelOn(post, top - 6, post, fm, sx * px, 6, sz * pz, { edge: 4, grain: 'y' }), panelOn(post - 6, 6, post - 6, cap, sx * px, 0, sz * pz))
      }
    // Deck frame: deep rails bolted to the posts, and slats across them.
    const railH = steel ? 60 : 95
    const railT = steel ? 24 : 30
    for (const sx of [-1, 1]) g.add(panelOn(railT, railH, L - post - 8, fm, sx * px, deck - railH, 0, { edge: steel ? 4 : 2, grain: 'z' }))
    for (const sz of [-1, 1]) g.add(panelOn(W - post - 8, railH, railT, fm, 0, deck - railH, sz * pz, { edge: steel ? 4 : 2, grain: 'x' }))
    const slats: THREE.Mesh[] = []
    const n = Math.round((L - post * 2) / (steel ? 125 : 165))
    const sm = steel ? fm : mat('wood', '#d9c3a0')
    for (let i = 0; i <= n; i++) slats.push(boxOn(W - post, 14, steel ? 38 : 75, sm, 0, deck - 14, (L - post * 2 - 80) * (i / n - 0.5), { grain: 'x' }))
    slats.push(boxOn(40, 26, L - post, sm, 0, deck - 40, 0, { grain: 'z' }))
    g.add(merged(slats, sm))
    // Braces under the deck (see loftBraces), and short struts in the open front corners.
    const br = loftBraces(q)
    for (const y of br.levels) {
      for (const s of [-1, 1]) g.add(bar([-px, y, s * pz], [px, y, s * pz], br.r, br.h))
      g.add(bar([br.back * px, y, -pz], [br.back * px, y, pz], br.r, br.h))
    }
    const strut = Math.min(230, deck * 0.18)
    for (const sz of [-1, 1]) {
      const x = -br.back * px
      g.add(bar([x, deck - railH - strut, sz * (pz - 8)], [x, deck - railH + 14, sz * (pz - 8 - strut)], 9, 44))
      for (const s of [-1, 1]) g.add(bar([s * (px - 8), deck - railH - strut, sz * pz], [s * (px - 8 - strut), deck - railH + 14, sz * pz], 9, 44))
    }
    // Guard rails: a top bar, a middle bar and uprights on every side, open over the ladder.
    const lo = along === 'z' ? ladder.minZ : ladder.minX
    const hi = along === 'z' ? ladder.maxZ : ladder.maxX
    const guard = (from: number, to: number, at: (t: number, y: number) => [number, number, number], ends: [boolean, boolean]) => {
      if (to - from < 60) return
      const r = steel ? 12 : 0
      const y1 = top - (steel ? 16 : 34)
      for (const y of [deck + (y1 - deck) * 0.5, y1]) g.add(bar(at(from, y), at(to, y), y === y1 ? r : 9, y === y1 ? 56 : 44))
      const k = Math.max(1, Math.round((to - from) / 420))
      for (let i = 0; i <= k; i++) {
        if ((i === 0 && !ends[0]) || (i === k && !ends[1])) continue
        const t = from + ((to - from) * i) / k
        const [a, b] = [at(t, deck - 20), at(t, y1 + (steel ? 0 : 20))]
        g.add(steel ? rod(a, b, 8, fm) : panelOn(along === 'x' && at(0, 0)[2] !== at(1, 0)[2] ? 20 : 30, b[1] - a[1], 30, fm, a[0], a[1], a[2], { edge: 2, grain: 'y' }))
      }
    }
    for (const s of [-1, 1]) {
      const long = (t: number, y: number): [number, number, number] => [s * px, y, t]
      if ((s > 0 && q.ladderSide === 'right') || (s < 0 && q.ladderSide === 'left')) {
        guard(-pz, lo, long, [false, true])
        guard(hi, pz, long, [true, false])
      } else guard(-pz, pz, long, [false, false])
      const across = (t: number, y: number): [number, number, number] => [t, y, s * pz]
      if (s > 0 && q.ladderSide === 'end') guard(-px, lo, across, [false, true])
      else guard(-px, px, across, [false, false])
    }
    // Ladder: two stiles hooked onto the deck rail, and flat treads every ~260 mm; it leans out by `slant`.
    const side = q.ladderSide === 'left' ? -1 : 1
    const mid = (lo + hi) / 2
    /** Point on the ladder: `t` across it, `y` up, `o` further out from the bed. */
    const on = (t: number, y: number, o = 0): [number, number, number] => {
      const out = 25 + slant * (1 - y / top) + o
      return along === 'z' ? [side * (W / 2 + out), y, mid + t] : [mid + t, y, L / 2 + out]
    }
    for (const s of [-1, 1]) {
      const t = (s * (lw - 30)) / 2
      g.add(bar(on(t, 6), on(t, top), 14, 60))
      const foot = on(t, 0)
      g.add(cyl(16, 18, 20, cap, [foot[0], 10, foot[2]], { segments: 14 }))
      const hook = on(t, deck - railH / 2)
      const inner: [number, number, number] = along === 'z' ? [side * px, hook[1], hook[2]] : [hook[0], hook[1], pz]
      g.add(rod(hook, inner, 7, steel ? fm : mat('metal', '#8e9196')))
    }
    for (let y = 260; y < deck - 60; y += 260) {
      const c = on(0, y)
      g.add(panel(along === 'x' ? lw - 34 : steel ? 34 : 70, steel ? 20 : 24, along === 'z' ? lw - 34 : steel ? 34 : 70, fm, c, { edge: 4, grain: along === 'x' ? 'x' : 'z' }))
    }
    bedding(g, { mw: MATTRESS_W[q.size], length: q.length, deck, mattress: q.mattress, sheetColor: q.sheetColor, beddingColor: q.beddingColor, duvet: q.duvet })
    return g
  },
})
