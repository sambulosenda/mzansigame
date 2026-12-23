/**
 * Well-known Long Street fronts, dressed from what photographs show instead of from the rules for the street.
 * Footprints and heights still come from the map. Shop signs stay invented: real names need a signed deal.
 */
import { inside } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import type { Building } from './data'
import { Face, edgeOf, windowBay } from './kit'
import type { Edge, Skin } from './kit'
import { hex, shade } from './mesher'
import type { Mesher, Rgb, V3 } from './mesher'
import { LAYER } from './surfaces'
import type { Look } from './buildings'

const WHITE = hex(0xf6f3ea), SLATE: Rgb = [0.3, 0.32, 0.36]

export type Portrait = {
  /** Any point inside the footprint, in world metres. */
  at: Pt
  look: Partial<Look>
  /** Veranda carries on round the corner into the side street. */
  wraps?: boolean
  /** Painted band at each floor line. */
  band?: Rgb
  /** Steep slate roof with gabled windows. */
  dormers?: boolean
  /** Eight-sided tower on the cut-off corner. */
  turret?: boolean
}

/** Fresh paint looks like plastic in this light: pull it towards grey. */
const weathered = (c: Rgb): Rgb => {
  const grey = c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1
  return c.map((v) => (v * 0.72 + grey * 0.28) * 0.92) as Rgb
}
const skin = (colour: number, frame: number, trim: Rgb = WHITE): Skin => ({ colour: weathered(hex(colour)), layer: LAYER.stucco, trim, frame: hex(frame) })

const PORTRAITS: Portrait[] = [
  { // Blue Lodge, 206-208 Long Street: placed by its photographs' map tags and the hostel's address at the Bloem Street corner.
    at: [-296, 310], wraps: true, band: hex(0xd9a441), dormers: true, turret: true,
    look: { skin: skin(0x5b8fb8, 0xf3efe6), upper: 'sash', shopFrame: hex(0xd9692a), gable: 'none', balconies: 2, sign: 2, grand: false, iron: WHITE, ironRoof: hex(0x9fb4bf) },
  },
  { // The long yellow building at 223 Long Street.
    at: [-242, 292],
    look: { skin: skin(0xffc200, 0x2a2622, hex(0xf7d560)), upper: 'sash', gable: 'stepped', balconies: 1, sign: 3, grand: false, iron: hex(0x24211e), ironRoof: hex(0x5b5f60) },
  },
  { // Long Street Backpackers, 209 Long Street.
    at: [-207, 262],
    look: { skin: skin(0xd4502a, 0xf3efe6), upper: 'sash', gable: 'pediment', balconies: 1, sign: 7, grand: true, iron: WHITE, ironRoof: hex(0x7c2f2b) },
  },
]

export const portraitOf = (b: Building) => PORTRAITS.find((p) => inside(p.at, b.ring))

const setBack = (e: Edge, by: number): Edge =>
  ({ ...e, a: [e.a[0] - e.out[0] * by, e.a[1] - e.out[1] * by], b: [e.b[0] - e.out[0] * by, e.b[1] - e.out[1] * by] })

/** Slate slope above one street front, with a white gabled window every few metres. */
export function dormerRoof(m: Mesher, e: Edge, y: number, look: Skin, detail: boolean) {
  const f = new Face(m, e), L = e.len, high = 3, deep = 2.4
  m.quad(f.at(0, y, -0.3), f.at(L, y, -0.3), f.at(L, y + high, -deep), f.at(0, y + high, -deep), SLATE, LAYER.slates)
  m.quad(f.at(L, y, -deep), f.at(0, y, -deep), f.at(0, y + high, -deep), f.at(L, y + high, -deep), SLATE, LAYER.slates)
  m.face(f.at(0, y, -deep), f.at(0, y, -0.3), f.at(0, y + high, -deep), look.colour, look.layer)
  m.face(f.at(L, y, -0.3), f.at(L, y, -deep), f.at(L, y + high, -deep), look.colour, look.layer)
  const n = Math.max(1, Math.round(L / 3.6)), wide = 0.85, wall = 1.9, ridge = wall + 0.85
  const front = new Face(m, setBack(e, 0.55)), white: Skin = { ...look, colour: WHITE }
  for (let i = 0; i < n; i++) {
    const s = ((i + 0.5) * L) / n, l = s - wide, r = s + wide, back = -deep
    if (detail) windowBay(front, l, r, y + 0.1, y + wall, 'sash', white, i * 17, false)
    else front.panel(l, r, y + 0.1, y + wall, 0, WHITE, LAYER.sashRow, [0, 0, 1, 1])
    front.block(l, r, y + 0.1, y + wall, back, 0, WHITE, 'lr', LAYER.stucco)
    m.face(front.at(l - 0.12, y + wall, 0.02), front.at(r + 0.12, y + wall, 0.02), front.at(s, y + ridge, 0.02), WHITE, LAYER.stucco)
    const [L0, R0] = [l - 0.2, r + 0.2], eave = y + wall - 0.08, top = y + ridge + 0.03
    m.quad(front.at(L0, eave, back), front.at(L0, eave, 0.18), front.at(s, top, 0.18), front.at(s, top, back), SLATE, LAYER.slates)
    m.quad(front.at(R0, eave, 0.18), front.at(R0, eave, back), front.at(s, top, back), front.at(s, top, 0.18), SLATE, LAYER.slates)
  }
}

/** Tower over a cut-off corner, from the first floor up past the roof, under a pointed slate cap. */
export function turret(m: Mesher, e: Edge, from: number, top: number, storeys: number, look: Skin, band: Rgb, detail: boolean) {
  const radius = Math.min(2.3, e.len * 0.55), c: Pt = [(e.a[0] + e.b[0]) / 2 - e.out[0] * radius * 0.78, (e.a[1] + e.b[1]) / 2 - e.out[1] * radius * 0.78]
  // One flat side faces the corner. Clockwise from above, like every footprint.
  const turn = Math.atan2(e.out[1], e.out[0]) + Math.PI / 8
  const ring = Array.from({ length: 8 }, (_, i): Pt => [c[0] + Math.cos(turn + (i * Math.PI) / 4) * radius, c[1] + Math.sin(turn + (i * Math.PI) / 4) * radius])
  const high = (top - from) / storeys, crown = top + 3
  ring.forEach((_, i) => {
    const f = new Face(m, edgeOf(ring, i)), L = f.len
    const seen = f.e.out[0] * e.out[0] + f.e.out[1] * e.out[1] > 0.3
    for (let s = 0; s <= storeys; s++) {
      const y0 = from + s * high, y1 = s === storeys ? crown : y0 + high
      if (detail && (seen || s === storeys)) windowBay(f, 0, L, y0, y1, 'sash', look, i * 7 + s * 11, false)
      else f.panel(0, L, y0, y1, 0, look.colour, look.layer)
      f.block(-0.03, L + 0.03, y0 - 0.12, y0 + 0.12, 0, 0.08, band, 'ftu', LAYER.stucco)
    }
    f.block(-0.08, L + 0.08, crown - 0.15, crown + 0.15, 0, 0.28, look.trim, 'ftu', LAYER.stucco)
  })
  const at = (y: number): V3 => [c[0], y, c[1]]
  m.column(at(crown + 0.12), radius + 0.35, 0, 4.2, SLATE, 8, false, LAYER.slates)
  m.column(at(crown + 4), 0.14, 0.14, 0.3, look.trim, 8, true, LAYER.gloss)
  m.column(at(crown + 4.3), 0.05, 0.02, 1.3, shade(look.trim, 0.6), 6, false, LAYER.metal)
}
