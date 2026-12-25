/** The cars of the high-quality look as seen from far away: the same outline as in `cars.ts`, with the windows painted into the skin so nothing can tear. */
import { arch, axlesOf, loft } from '../city/loft'
import type { CarShape } from '../city/loft'
import { Mesher, hex } from '../city/mesher'
import type { Rgb, V3 } from '../city/mesher'
import { LAYER } from '../city/surfaces'
import { corner } from '../city/panels'
import { shell } from './cars'

const PAINT: Rgb = [1, 1, 1], GLASS = hex(0x0b0f12), RUBBER = hex(0x101112), RIM = hex(0x8f9396), LENS = hex(0xc9d0d4), RED = hex(0x8c0f12), PLATE = hex(0xecebe2)
/** Which points of the full outline are kept, from the underside to the middle of the roof: sill, widest point, shoulder, gutter, roof. */
const KEPT = [0, 2, 5, 8, 12, 14, 16], SHOULDER = 3, GUTTER = 4

export function farCar(shape: CarShape, moving: boolean) {
  const m = new Mesher(), s = shell(shape), { front, back, out, r } = axlesOf(shape), { nose, tail, low, cabin: [fore, aft] } = s.plan, wide = r + 0.05
  const sedan = shape === 'sedan', suv = shape === 'suv'
  /** Where the windscreen ends, where the back window begins, and where the side windows start and stop. */
  const peak = suv ? 0.12 : sedan ? 0.03 : 0.08, rear = sedan ? -1.14 : suv ? -1.65 : -1.42, sides = [0.62, sedan ? -1.42 : suv ? -1.72 : -1.56]
  const xs = new Set([nose, nose - 0.012, nose - 0.1, nose - 0.34, fore - 0.08, peak, ...sides, rear, aft + 0.06, tail + 0.34, tail + 0.1, tail + 0.012, tail])
  for (const at of [front, back]) for (let k = 0; k <= 6; k++) xs.add(at + Math.cos((k / 6) * Math.PI) * wide)
  const keep = new Set([nose, tail, fore - 0.08, peak, ...sides, rear, aft + 0.06])
  // Lines nearly on top of each other are drawn once, but never those a window ends on.
  const list = [...xs].sort((a, b) => b - a).filter((x) => keep.has(x) || ![...keep].some((k) => Math.abs(k - x) < 0.01))
  const rings = list.map((x) => {
    const at = [front, back].find((a) => Math.abs(x - a) <= wide + 1e-6), all = s.ring(x, at === undefined ? low : Math.max(low, r + Math.sqrt(Math.max(0, wide ** 2 - (x - at) ** 2)))), end = all.length - 1
    return [...KEPT, ...KEPT.slice(0, -1).reverse().map((j) => end - j)].map((j) => all[j])
  })
  const last = rings[0].length - 2
  loft(m, rings, (i, j) => {
    const x = (list[i] + list[i + 1]) / 2, up = Math.min(j, last - j)
    const side = up === SHOULDER && x < sides[0] && x > sides[1]
    const pane = up >= GUTTER && ((x < fore - 0.08 && x > peak) || (x < rear && x > aft + 0.06))
    return up === 0 ? { colour: RUBBER } : { colour: side || pane ? GLASS : PAINT, layer: LAYER.gloss }
  }, false)
  for (const x of [front, back]) for (const k of [-1, 1]) {
    arch(m, x, out * k, r)
    if (!moving) for (const [size, z, colour] of [[r, 0.02, RUBBER], [r * 0.66, 0.03, RIM]] as const) {
      const at = (i: number): V3 => [x + Math.cos((i / 10) * Math.PI * 2) * size, r + Math.sin((i / 10) * Math.PI * 2) * size, (out + z) * k]
      for (let i = 0; i < 10; i++) m.face([x, r, (out + z) * k], at(k > 0 ? i : i + 1), at(k > 0 ? i + 1 : i), colour)
    }
  }
  // Lamps, grille and plates, a little proud of the paint.
  const [lamp, high, tailLow, tailHigh] = suv ? [0.72, 0.88, 0.86, 1.08] : [0.52, 0.655, 0.68, sedan ? 0.84 : 0.88]
  const strip = (end: 1 | -1, zs: number[], y0: number, y1: number, colour: Rgb) => {
    const at = (z: number, y: number): V3 => [(end > 0 ? nose : tail) + end * (0.03 - corner(z, s.plan.wide)), y, z]
    for (let i = 0; i + 1 < zs.length; i++) { const [a, b] = end > 0 ? [zs[i + 1], zs[i]] : [zs[i], zs[i + 1]]; m.quad(at(a, y0), at(b, y0), at(b, y1), at(a, y1), colour, LAYER.gloss) }
  }
  strip(1, [-0.43, 0.43], lamp, high - 0.02, RUBBER)
  strip(1, [-0.26, 0.26], lamp - 0.21, lamp - 0.1, PLATE)
  strip(-1, [-0.26, 0.26], lamp + 0.04, lamp + 0.15, PLATE)
  for (const k of [-1, 1]) {
    const span = (list: number[]) => (k > 0 ? list : list.map((z) => -z).reverse())
    strip(1, span([0.46, 0.66, 0.8]), lamp, high, LENS)
    strip(-1, span([0.55, 0.7, 0.83]), tailLow, tailHigh, RED)
  }
  return m.build()
}
