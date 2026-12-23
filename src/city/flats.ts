/** Blocks of flats facing the sea: white and cream, with a balcony for almost everyone and wide windows behind. */
import type { Pt } from '../shared/geometry'
import { orientedBox } from '../shared/geometry'
import { WALL } from '../shared/format'
import type { Building } from './data'
import { Face, bars, edgeOf, pane, pierced, windowBay } from './kit'
import type { Hole, Skin } from './kit'
import { Mesher, hex, shade } from './mesher'
import type { Rgb, V3 } from './mesher'
import { LAYER } from './surfaces'

const PAINT = [0xf4f1e9, 0xebe4d5, 0xf6f5f1, 0xe6dfcf, 0xe2dcd4, 0xf0e8d8], TRIM = [0xfbfaf6, 0xfbfaf6, 0xd9cdb8, 0xb9a58c]
const STOREY = 3.05, LOBBY = 3.4
type Style = 'bands' | 'boxes' | 'glass' | 'brick' | 'plain'
const STYLES: Style[] = ['bands', 'boxes', 'bands', 'glass', 'brick', 'plain', 'boxes']

type Tools = { heightAt: (x: number, z: number) => number; detail: boolean; r: () => number; roof: (m: Mesher, ring: Pt[], y: number, colour: Rgb, layer?: number) => void }

export function addFlats(m: Mesher, b: Building, { heightAt, detail, r, roof }: Tools) {
  const pick = <T,>(list: readonly T[]) => list[Math.floor(r() * list.length) % list.length]
  const style = b.height < 14 ? pick(['boxes', 'plain', 'brick'] as const) : pick(STYLES)
  const colour = shade(hex(pick(PAINT)), 0.88 + r() * 0.1), trim = hex(pick(TRIM)), dark = r() > 0.5
  const skin: Skin = { colour, layer: LAYER.stucco, trim, frame: hex(dark ? 0x3a4046 : 0xeef0ee) }
  const top = b.base + b.height, seed = Math.floor(r() * 900), deep = 1.15 + r() * 0.35
  const rail: { colour: Rgb; layer: number } = style === 'brick' ? { colour: [0.95, 0.9, 0.86], layer: LAYER.brick } : { colour: trim, layer: LAYER.stucco }

  b.ring.forEach((_, i) => {
    const e = edgeOf(b.ring, i), L = e.len
    if (L < 0.05) return
    const f = new Face(m, e), faces = Number(b.w[i]), ends = [heightAt(...e.a), heightAt(...e.b)]
    const level = Math.max(...ends) + 0.16, bottom = Math.min(...ends) - 0.4
    if (faces === WALL.party || L < 1.8) return f.panel(0, L, bottom, top, 0, colour, skin.layer)
    const first = Math.min(level + LOBBY, top - 1), storeys = Math.max(1, Math.round((top - first) / STOREY)), high = (top - first) / storeys
    const front = faces >= WALL.street, bays = Math.max(1, Math.round(L / (front ? 3.9 : 4.6))), wide = L / bays
    const balconies = front && L > 6
    /** Whether bay `k` has balconies, so blocks and gaps alternate in a rhythm. */
    const has = (k: number) => balconies && (style === 'bands' || style === 'glass' ? L < 14 || (k > 0 && k < bays - 1) : style === 'plain' ? k % 3 === 1 : (k + seed) % 3 !== 2)

    f.panel(0, L, bottom, level, 0, shade(colour, 0.7), skin.layer)
    if (!detail) {
      f.panel(0, L, level, first, 0, shade(colour, 0.8), front ? LAYER.officeRow : skin.layer, front ? [0, 0, bays, 1] : undefined)
      if (front) f.panel(0, L, first, top, 0, colour, LAYER.officeRow, [0, 0, bays, storeys])
      else for (let k = 0; k < bays; k++) f.panel(k * wide, (k + 1) * wide, first, top, 0, colour, k % 2 ? skin.layer : LAYER.officeRow, k % 2 ? undefined : [k, 0, k + 1, storeys])
    } else {
      for (let k = 0; k < bays; k++) {
        const s0 = k * wide, s1 = s0 + wide
        // The ground floor is an entrance hall, garages or plain wall.
        if (front && (k + seed) % 4 === 1) windowBay(f, s0, s1, level, first, 'strip', { ...skin, layer: LAYER.granite, colour: hex(0x8d8a84) }, seed + k, false)
        else if (front && style !== 'glass' && (k + seed) % 4 === 3) garage(f, s0, s1, level, first, skin)
        else if (front) windowBay(f, s0, s1, level, first, 'casement', skin, seed + k * 7, false)
        else f.panel(s0, s1, level, first, 0, colour, skin.layer)
        for (let s = 0; s < storeys; s++) {
          const y0 = first + s * high, y1 = y0 + high
          if (has(k)) {
            // Sliding doors nearly the width of the balcony.
            const h: Hole = { l: s0 + 0.3, r: s1 - 0.3, b: y0 + 0.08, t: y1 - 0.5, deep: 0.14 }
            pierced(f, s0, s1, y0, y1, h, skin)
            pane(f, h, -0.12, [s0, y0, wide, high, (seed + k * 5) % 97, (seed + s * 3) % 61])
            bars(f, h, -0.08, 3, 1, 0.05, skin.frame, LAYER.metal, 0.05)
          } else if (front || k % 2 === 0) windowBay(f, s0, s1, y0, y1, front && style === 'glass' ? 'strip' : 'casement', skin, seed + k * 13 + s * 29, false)
          else f.panel(s0, s1, y0, y1, 0, colour, skin.layer)
        }
      }
    }
    // Balconies are drawn far off too: their bands are what makes these fronts.
    for (let k = 0; k < bays; k++) {
      if (!has(k)) continue
      let to = k
      if (style !== 'boxes') while (has(to + 1) && to + 1 < bays) to++
      const l = k * wide + (style === 'boxes' ? 0.12 : 0), rr = (to + 1) * wide - (style === 'boxes' ? 0.12 : 0), sides = detail ? 'fblrtu' : 'flrtu'
      for (let s = 0; s < storeys; s++) {
        const y = first + s * high
        f.block(l, rr, y - 0.12, y + 0.05, 0, deep, shade(trim, 0.96), sides, LAYER.stucco)
        if (style === 'glass') {
          f.block(l, rr, y + 0.05, y + 0.95, deep - 0.06, deep - 0.03, hex(0x9db7bd), detail ? 'fb' : 'f', LAYER.gloss)
          f.block(l, rr, y + 0.95, y + 1.02, deep - 0.09, deep, hex(0xc9cdcc), detail ? 'fbtu' : 'ft', LAYER.metal)
        } else f.block(l, rr, y + 0.05, y + (style === 'plain' ? 0.85 : 1), deep - 0.12, deep, rail.colour, detail ? 'fbt' : 'ft', rail.layer)
        for (const s of [l + 0.06, rr - 0.06]) f.block(s - 0.06, s + 0.06, y + 0.05, y + 1, 0, deep - 0.12, rail.colour, 'lr', rail.layer)
        // Walls between neighbours.
        if (detail && style !== 'boxes') for (let n = k + 1; n <= to; n++) f.block(n * wide - 0.06, n * wide + 0.06, y + 0.05, y + high - 0.12, 0, deep - 0.14, colour, 'flr', LAYER.stucco)
      }
      f.block(l, rr, top - 0.12, top + 0.06, 0, deep, trim, sides, LAYER.stucco)
      k = to
    }
    f.block(0, L, top, top + 0.9, -0.22, 0, colour, 'fblrt', skin.layer)
    f.block(-0.02, L + 0.02, top + 0.9, top + 0.98, -0.26, 0.05, trim, 'fbt', LAYER.stucco)
  })
  roof(m, b.ring, top + 0.02, hex(0xb7b1a5), LAYER.bitumen)
  const { centre, axis, half } = orientedBox(b.ring)
  if (half[1] < 4) return
  const put = (s: number, t: number, size: V3, c: Rgb, layer: number) => m.box([centre[0] + axis[0] * s - axis[1] * t, top, centre[1] + axis[1] * s + axis[0] * t], axis, size, c, 'fblrt', layer)
  // The lift room, and water tanks beside it.
  put((r() - 0.5) * half[0] * 0.5, 0, [Math.min(8, half[0] * 0.6), 3.2, Math.min(5, half[1] * 0.7)], colour, LAYER.stucco)
  if (detail) for (let i = 0; i < 3; i++) put((r() - 0.5) * half[0], (r() - 0.5) * half[1], [1.2, 1.2, 1.2], hex(0xd4d6d3), LAYER.metal)
}

/** A roll-up garage door, set back a little. */
function garage(f: Face, s0: number, s1: number, y0: number, y1: number, skin: Skin) {
  const h: Hole = { l: s0 + 0.45, r: s1 - 0.45, b: y0, t: y0 + (y1 - y0) * 0.72, deep: 0.25 }
  pierced(f, s0, s1, y0, y1, h, skin)
  f.panel(h.l, h.r, h.b, h.t, -h.deep + 0.02, hex(0xdcdad3), LAYER.iron)
}
