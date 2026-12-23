/**
 * Landmarks get their own shape. These are stylised stand-ins on the real
 * footprints until someone can photograph the originals and model them properly.
 */
import { HEROES } from '../shared/format'
import { orientedBox } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { edgeOf, hipRoof, roof, wall } from './buildings'
import type { Building } from './data'
import { LAYER } from './facades'
import { Mesher, hex, shade } from './mesher'
import type { Rgb, V3 } from './mesher'

const WHITE = hex(0xf7f3ea), STONE = hex(0xcdbd9c), GREEN = hex(0x1f5a41), SLATE = hex(0x59616a), GOLD = hex(0xd9a93b)

type Look = { colour: Rgb; layer: number; storeys: number; height?: number; roof?: Rgb; rise?: number; extra?: (m: Mesher, at: Frame, top: number, base: number) => void }
/** Positions along the building's long side (s) and across it (t), from -1 to 1. */
type Frame = { p: (s: number, t: number, y: number) => V3; axis: Pt; half: Pt }

function minaret(m: Mesher, at: V3, high: number, colour: Rgb, cap: Rgb) {
  m.column(at, 1.3, 1.1, high, colour, 8)
  m.column([at[0], at[1] + high, at[2]], 1.7, 1.7, 0.5, WHITE, 8, true)
  m.column([at[0], at[1] + high + 0.5, at[2]], 0.9, 0.9, 1.8, colour, 8)
  m.column([at[0], at[1] + high + 2.3, at[2]], 1.2, 0, 1.8, cap, 8)
}

function spire(m: Mesher, at: V3, axis: Pt, wide: number, tower: number, point: number, colour: Rgb) {
  m.box(at, axis, [wide, tower, wide], colour, 'fblr', LAYER.lancet)
  m.box([at[0], at[1] + tower, at[2]], axis, [wide + 0.5, 0.6, wide + 0.5], WHITE, 'fblrt')
  m.column([at[0], at[1] + tower + 0.6, at[2]], wide * 0.6, 0, point, SLATE, 8)
}

const LOOKS: Record<(typeof HEROES)[number], Look> = {
  baths: {
    colour: hex(0xf3e6c8), layer: LAYER.sash, storeys: 2, roof: hex(0xa8563c),
    extra: (m, f, top) => { for (const s of [-0.85, 0.85]) minaret(m, f.p(s, 0.8, top - 1), 4, hex(0xf3e6c8), hex(0x3d8a80)) },
  },
  palmMosque: { colour: hex(0xf4efe2), layer: LAYER.capeDutch, storeys: 2, height: 7.8 },
  townHouse: {
    colour: WHITE, layer: LAYER.capeDutch, storeys: 2, height: 10,
    extra(m, f, top) {
      m.box(f.p(0, 0, top), f.axis, [3.4, 3, 3.4], WHITE, 'fblr', LAYER.sash)
      m.column(f.p(0, 0, top + 3), 2, 1.4, 1.2, GREEN, 8, true)
      m.column(f.p(0, 0, top + 4.2), 1.1, 0, 2.2, GREEN, 8)
      m.column(f.p(0, 0, top + 6.2), 0.12, 0.05, 1.4, GOLD, 4)
    },
  },
  methodist: { colour: STONE, layer: LAYER.lancet, storeys: 1, height: 13, roof: SLATE, rise: 7, extra: (m, f, _top, base) => spire(m, f.p(0.82, 0.78, base), f.axis, 5, 23, 17, STONE) },
  sendinggestig: { colour: hex(0xf6e3b0), layer: LAYER.lancet, storeys: 1, height: 9, roof: SLATE, rise: 4 },
  lutheran: { colour: WHITE, layer: LAYER.lancet, storeys: 1, height: 11, roof: SLATE, rise: 4, extra: (m, f, _top, base) => spire(m, f.p(0.8, 0, base), f.axis, 5.5, 18, 6, WHITE) },
  stGeorges: { colour: STONE, layer: LAYER.lancet, storeys: 1, height: 16, roof: hex(0x9c5a44), rise: 7 },
  mutual: {
    colour: hex(0xcbb896), layer: LAYER.officeWindow, storeys: 18, height: 72,
    extra(m, f, top) {
      m.box(f.p(0, 0, top), f.axis, [f.half[0] * 1.2, 7, f.half[1] * 1.2], hex(0xcbb896), 'fblrt', LAYER.officeWindow)
      m.box(f.p(0, 0, top + 7), f.axis, [f.half[0] * 0.6, 6, f.half[1] * 0.6], hex(0xd8c8a8))
    },
  },
  auwal: { colour: hex(0xe9f2ea), layer: LAYER.sash, storeys: 2, height: 7, extra: (m, f, _top, base) => minaret(m, f.p(0.7, 0.7, base), 11, WHITE, GREEN) },
}

export function addHero(m: Mesher, b: Building, heightAt: (x: number, z: number) => number) {
  const look = LOOKS[HEROES[b.hero!]]
  if (!look) return false
  const top = b.base + (look.height ?? b.height)
  const { centre, axis, half } = orientedBox(b.ring)
  b.ring.forEach((_, i) => {
    const e = edgeOf(b.ring, i)
    const level = Math.min(heightAt(...e.a), heightAt(...e.b))
    wall(m, e, level - 0.4, level, shade(look.colour, 0.6))
    const plain = b.w[i] === '0' || e.len < 2
    wall(m, e, level, top, look.colour, plain ? LAYER.blank : look.layer, [0, 0, Math.max(1, Math.round(e.len / 3.6)), look.storeys], 0.88)
    if (!plain) m.box([(e.a[0] + e.b[0]) / 2 + e.out[0] * 0.15, top - 0.3, (e.a[1] + e.b[1]) / 2 + e.out[1] * 0.15], [-e.dir[0], -e.dir[1]], [e.len + 0.3, 0.5, 0.5], WHITE, 'fblrt')
  })
  roof(m, b.ring, top, hex(0xa9a49a))
  if (look.roof) hipRoof(m, b.ring, top, look.roof, look.rise)
  look.extra?.(m, {
    p: (s, t, y) => [centre[0] + axis[0] * half[0] * s - axis[1] * half[1] * t, y, centre[1] + axis[1] * half[0] * s + axis[0] * half[1] * t],
    axis, half,
  }, top, b.base)
  return true
}
