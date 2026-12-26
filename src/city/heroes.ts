/**
 * Landmarks get their own shape. These are stylised stand-ins on the real
 * footprints until someone can photograph the originals and model them properly.
 */
import { HEROES } from '../shared/format'
import type { Hero } from '../shared/format'
import { orientedBox } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { hipRoof, roof } from './buildings'
import type { Building } from './data'
import { Face, cornice, edgeOf, quoins, windowBay } from './kit'
import type { Skin, WindowStyle } from './kit'
import { imperial } from './imperial'
import { LANDMARKS } from './landmarks'
import { missionFront } from './mission'
import { MOSQUES } from './mosques'
import { Mesher, hex } from './mesher'
import type { Rgb, V3 } from './mesher'
import { LAYER } from './surfaces'

const WHITE = hex(0xf7f3ea), STONE = hex(0xb8a586), GREEN = hex(0x1f5a41), GOLD = hex(0xd9a93b)

type Look = { colour: Rgb; wall?: number; window: WindowStyle; bay?: number; storeys: number; height?: number; roof?: Rgb; roofing?: number; rise?: number; extra?: (m: Mesher, at: Frame, top: number, base: number) => void }
/** Positions along the building's long side (s) and across it (t), from -1 to 1. */
type Frame = { p: (s: number, t: number, y: number) => V3; axis: Pt; half: Pt }

function minaret(m: Mesher, at: V3, high: number, colour: Rgb, cap: Rgb) {
  m.column(at, 1.3, 1.1, high, colour, 8)
  m.column([at[0], at[1] + high, at[2]], 1.7, 1.7, 0.5, WHITE, 8, true)
  m.column([at[0], at[1] + high + 0.5, at[2]], 0.9, 0.9, 1.8, colour, 8)
  m.column([at[0], at[1] + high + 2.3, at[2]], 1.2, 0, 1.8, cap, 8)
}

function spire(m: Mesher, at: V3, axis: Pt, wide: number, tower: number, point: number, colour: Rgb, wall: number) {
  m.box(at, axis, [wide, tower, wide], colour, 'fblr', wall)
  m.box([at[0], at[1] + tower, at[2]], axis, [wide + 0.5, 0.6, wide + 0.5], WHITE, 'fblrt')
  m.column([at[0], at[1] + tower + 0.6, at[2]], wide * 0.6, 0, point, [0.35, 0.37, 0.4], 8, false, LAYER.slates)
}

const LOOKS: Record<Exclude<Hero, 'imperial' | keyof typeof LANDMARKS | keyof typeof MOSQUES>, Look> = {
  baths: {
    colour: hex(0xf3e6c8), window: 'arched', storeys: 2, roof: [1, 1, 1], roofing: LAYER.clayTiles,
    extra: (m, f, top) => { for (const s of [-0.85, 0.85]) minaret(m, f.p(s, 0.8, top - 1), 4, hex(0xf3e6c8), hex(0x3d8a80)) },
  },
  palmMosque: { colour: hex(0xd3dac6), window: 'sash', storeys: 2, height: 7.8 },
  townHouse: {
    colour: WHITE, window: 'sash', storeys: 2, height: 10,
    extra(m, f, top) {
      m.box(f.p(0, 0, top), f.axis, [3.4, 3, 3.4], WHITE, 'fblr', LAYER.stucco)
      m.column(f.p(0, 0, top + 3), 2, 1.4, 1.2, GREEN, 8, true)
      m.column(f.p(0, 0, top + 4.2), 1.1, 0, 2.2, GREEN, 8)
      m.column(f.p(0, 0, top + 6.2), 0.12, 0.05, 1.4, GOLD, 4)
    },
  },
  methodist: { colour: STONE, wall: LAYER.sandstone, window: 'arched', bay: 4.6, storeys: 1, height: 13, roof: [0.4, 0.42, 0.46], roofing: LAYER.slates, rise: 7, extra: (m, f, _top, base) => spire(m, f.p(0.82, 0.78, base), f.axis, 5, 23, 17, STONE, LAYER.sandstone) },
  sendinggestig: { colour: hex(0xd2bd92), window: 'arched', bay: 4.6, storeys: 1, height: 10.6, roof: [0.4, 0.42, 0.46], roofing: LAYER.slates, rise: 4 },
  lutheran: { colour: WHITE, window: 'arched', bay: 4.6, storeys: 1, height: 11, roof: [0.4, 0.42, 0.46], roofing: LAYER.slates, rise: 4, extra: (m, f, _top, base) => spire(m, f.p(0.8, 0, base), f.axis, 5.5, 18, 6, WHITE, LAYER.stucco) },
  stGeorges: { colour: STONE, wall: LAYER.sandstone, window: 'arched', bay: 4.6, storeys: 1, height: 16, roof: [1, 1, 1], roofing: LAYER.clayTiles, rise: 7 },
  mutual: {
    colour: hex(0xcbb896), wall: LAYER.stucco, window: 'sash', bay: 3.2, storeys: 18, height: 72,
    extra(m, f, top) {
      m.box(f.p(0, 0, top), f.axis, [f.half[0] * 1.2, 7, f.half[1] * 1.2], hex(0xcbb896), 'fblrt', LAYER.sandstone)
      m.box(f.p(0, 0, top + 7), f.axis, [f.half[0] * 0.6, 6, f.half[1] * 0.6], hex(0xd8c8a8))
    },
  },
}

export function addHero(m: Mesher, b: Building, heightAt: (x: number, z: number) => number, detail: boolean) {
  const name = HEROES[b.hero!]
  if (!name) return false
  if (name === 'standardBank' || name === 'grooteKerk') {
    LANDMARKS[name](m, b, heightAt, detail)
    return true
  }
  if (name === 'auwal' || name === 'shafee' || name === 'noor') {
    MOSQUES[name](m, b, heightAt, detail)
    return true
  }
  if (name === 'imperial') {
    imperial(m, b, heightAt, detail)
    return true
  }
  const look = LOOKS[name]
  const top = b.base + (look.height ?? b.height)
  const { centre, axis, half } = orientedBox(b.ring)
  const skin: Skin = { colour: look.colour, layer: look.wall ?? LAYER.stucco, trim: WHITE, frame: hex(0x24443a) }
  b.ring.forEach((_, i) => {
    const e = edgeOf(b.ring, i), f = new Face(m, e)
    const level = Math.max(heightAt(...e.a), heightAt(...e.b)) + 0.16
    f.panel(0, e.len, Math.min(heightAt(...e.a), heightAt(...e.b)) - 0.4, level, 0, look.colour, skin.layer, undefined, 0.6)
    if (name === 'sendinggestig' && b.w[i] === '3' && detail) return missionFront(f, Math.min(heightAt(...e.a), heightAt(...e.b)) - 0.4, level, top, i)
    if (b.w[i] === '0' || e.len < 2) return f.panel(0, e.len, level, top, 0, look.colour, skin.layer)
    const bays = Math.max(1, Math.round(e.len / (look.bay ?? 3.4))), wide = e.len / bays, high = (top - level) / look.storeys
    if (!detail) return f.panel(0, e.len, level, top, 0, look.colour, look.wall === LAYER.sandstone ? LAYER.sandstone : LAYER.sashRow, look.wall === LAYER.sandstone ? undefined : [0, 0, bays, look.storeys])
    for (let k = 0; k < bays; k++)
      for (let s = 0; s < look.storeys; s++) windowBay(f, k * wide, (k + 1) * wide, level + s * high, level + (s + 1) * high, look.window, skin, k * 13 + s * 7)
    cornice(f, top - 0.4, skin.trim, 1.2, true)
    if (e.len > 5) quoins(f, level, top - 0.5, look.wall === LAYER.sandstone ? hex(0xc9bb9f) : WHITE)
  })
  roof(m, b.ring, top, hex(0xa9a49a))
  if (look.roof) hipRoof(m, b.ring, top, look.roof, look.rise, look.roofing)
  look.extra?.(m, {
    p: (s, t, y) => [centre[0] + axis[0] * half[0] * s - axis[1] * half[1] * t, y, centre[1] + axis[1] * half[0] * s + axis[0] * half[1] * t],
    axis, half,
  }, top, b.base)
  return true
}
