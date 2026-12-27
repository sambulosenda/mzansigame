/** The cars of the high-quality look as seen from far away: the same outline as in `cars.ts`, with the windows painted into the skin so nothing can tear. */
import { arch, axlesOf, loft } from '../city/loft'
import type { CarShape } from '../city/loft'
import { Mesher, hex } from '../city/mesher'
import type { Rgb, V3 } from '../city/mesher'
import { LAYER } from '../city/surfaces'
import { corner } from '../city/panels'
import { KEPT, lean, shell } from './cars'

const PAINT: Rgb = [1, 1, 1], GLASS = hex(0x0b0f12), RUBBER = hex(0x101112), RIM = hex(0x8f9396), LENS = hex(0x5d676e), RED = hex(0x8c0f12), PLATE = hex(0xecebe2)
/** Where among the kept outlines the side windows start and end. */
const SHOULDER = 3, GUTTER = 4

/** The arches, and unless the car is moving, each wheel as two flat discs. */
export function farWheels(m: Mesher, shape: CarShape, moving: boolean) {
  const { front, back, out, r } = axlesOf(shape)
  for (const x of [front, back]) for (const k of [-1, 1]) {
    arch(m, x, out * k, r)
    if (!moving) for (const [size, z, colour] of [[r, 0.02, RUBBER], [r * 0.66, 0.03, RIM]] as const) {
      const at = (i: number): V3 => [x + Math.cos((i / 10) * Math.PI * 2) * size, r + Math.sin((i / 10) * Math.PI * 2) * size, (out + z) * k]
      for (let i = 0; i < 10; i++) m.face([x, r, (out + z) * k], at(k > 0 ? i : i + 1), at(k > 0 ? i + 1 : i), colour)
    }
  }
}

export function farCar(shape: CarShape, moving: boolean) {
  const m = new Mesher(), s = shell(shape), { front, back, r } = axlesOf(shape), { nose, tail, low, cabin: [fore, aft], peak, rear, side: stop, bumper, lamp, tailLamp } = s.plan, wide = r + 0.05
  const sides = [0.62, stop]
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
  farWheels(m, shape, moving)
  // Lamps, grille and plates, a little proud of the paint.
  const strip = (end: 1 | -1, zs: number[], y0: number, y1: number, colour: Rgb) => {
    const at = (z: number, y: number): V3 => [(end > 0 ? nose : tail) + end * (0.02 - corner(z, s.plan.wide, s.plan.deep[end > 0 ? 0 : 1])), y, z]
    for (let i = 0; i + 1 < zs.length; i++) { const [a, b] = end > 0 ? [zs[i + 1], zs[i]] : [zs[i], zs[i + 1]]; m.quad(at(a, y0), at(b, y0), at(b, y1), at(a, y1), colour, LAYER.gloss) }
  }
  strip(1, [-0.4, -0.2, 0, 0.2, 0.4], lamp.low[0], lamp.high[0], RUBBER)
  strip(1, [-0.45, -0.22, 0, 0.22, 0.45], low + 0.07, bumper[0] - 0.15, RUBBER)
  strip(1, [-0.26, 0.26], bumper[0] - 0.12, bumper[0] - 0.026, PLATE)
  strip(-1, [-0.26, 0.26], bumper[1] + 0.1, bumper[1] + 0.2, PLATE)
  for (const k of [-1, 1]) {
    const span = (list: number[]) => (k > 0 ? list : list.map((z) => -z).reverse())
    strip(1, span([lamp.from, 0.53, 0.63, 0.72]), lamp.low[0], lamp.high[1] - 0.05, LENS)
    strip(-1, span([tailLamp.from, 0.7, 0.83]), tailLamp.low[0], tailLamp.high[0], RED)
  }
  lean(m, s)
  return m.build()
}
