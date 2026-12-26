/** Sheets, strips and mirrors laid over a rounded vehicle body. Used by the taxi, and by the finer cars in `src/fine`. */
import type { Pt } from '../shared/geometry'
import { loft } from './loft'
import { hex } from './mesher'
import type { Mesher, Rgb, V3 } from './mesher'
import { LAYER } from './surfaces'

const AXIS: Pt = [1, 0], PAINT: Rgb = [1, 1, 1], RUBBER = hex(0x101112)

export type Curve = Pt[]
/** Height along a line of points, rounded off where it bends. */
export function smooth(points: Curve) {
  const at = (x: number) => {
    let i = 0
    while (i < points.length - 2 && x < points[i + 1][0]) i++
    const [a, b] = [points[i], points[i + 1]], t = Math.min(1, Math.max(0, (a[0] - x) / (a[0] - b[0])))
    return a[1] + (b[1] - a[1]) * t
  }
  return (x: number, soft = 0.07) => { let s = 0; for (let k = -3; k <= 3; k++) s += at(x + (k / 3) * soft) * (4 - Math.abs(k)); return s / 16 }
}

/** How round the front and back are, seen from above. */
export const DEEP = 0.34, ROUND = 4.2
export const corner = (z: number, wide: number, deep = DEEP) => deep * Math.min(1, Math.abs(z) / wide) ** ROUND

/** What a sheet needs to know about the body under it. */
export type Panel = {
  plan: { nose: number; tail: number; wide: number; low: number; cabin: Pt; /** How far back the front and back corners curve, when they aren't both `DEEP`. */ deep?: Pt; /** How far apart the body's outlines are where it runs straight. */ step?: number }
  /** How far out the side is at a height, and half the width of whatever is on top. */
  side: (x: number, y: number) => number
  upper: (x: number) => number
  /** Height of the bonnet, windscreen or roof, `s` of the way out from the middle. */
  over: (x: number, s: number) => number
  /** The body's outline at `x`, from the underside on the right, over the top, to the left. */
  ring: (x: number, low: number) => V3[]
}
type Axles = { front: number; back: number; r: number }

/** The painted skin. `cut` leaves out patches between the lines in `at`, for a doorway. `few` draws it with a quarter of the shapes, and `far` with fewer still. */
export function skin(m: Mesher, s: Panel, { front, back, r }: Axles, few = false, at: number[] = [], cut?: (x: number, y: number, left: boolean) => boolean, far = false) {
  const { nose, tail, deep = [DEEP, DEEP] } = s.plan, wide = r + 0.05, xs = new Set(at)
  for (const k of few ? [0, 0.006, 0.1, 0.4, 1] : [0, 0.006, 0.035, 0.1, 0.235, 0.44, 0.7, 1]) { xs.add(nose - k * deep[0]); xs.add(tail + k * deep[1]) }
  const step = far ? 1.2 : few ? 0.36 : s.plan.step ?? 0.1
  for (let x = nose - deep[0] - step * 0.8; x > tail + deep[1] + step * 0.2; x -= step) xs.add(x)
  const bows = far ? 4 : few ? 6 : 16
  for (const at of [front, back]) for (let k = 0; k <= bows; k++) xs.add(at + Math.cos((k / bows) * Math.PI) * wide)
  // Lines nearly on top of each other are drawn once, but never the ones asked for.
  const list = [...xs].sort((a, b) => b - a).filter((x, i, all) => at.includes(x) || i === 0 || (all[i - 1] - x > 0.0015 && !(few && at.some((a) => Math.abs(a - x) < 0.05))))
  const rings = list.map((x) => {
    const at = [front, back].find((a) => Math.abs(x - a) <= wide + 1e-6)
    return s.ring(x, at === undefined ? s.plan.low : Math.max(s.plan.low, r + Math.sqrt(Math.max(0, wide ** 2 - (x - at) ** 2))))
  })
  const last = rings[0].length - 1
  loft(m, rings, (i, j) => {
    const left = j >= last / 2, a = rings[i][j], b = rings[i + 1][Math.min(last, j + 1)]
    if (cut?.((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, left)) return null
    return j === 0 || j === last - 1 ? { colour: RUBBER } : { colour: PAINT, layer: LAYER.gloss }
  }, false)
}

/** A sheet laid on the body: `at(u, v)` gives its place, with u running back along the car or across it. */
export function sheet(m: Mesher, nu: number, nv: number, at: (u: number, v: number) => V3, colour: Rgb, layer: number, flip: boolean) {
  const rings = Array.from({ length: nu + 1 }, (_, i) => Array.from({ length: nv + 1 }, (_, j) => at(i / nu, flip ? 1 - j / nv : j / nv)))
  loft(m, rings, () => ({ colour, layer }), false)
}

export type Edge = (x: number) => number
/** Something laid on both sides between two lines, `out` proud of the paint. */
export function onSides(m: Mesher, s: Panel, x0: number, x1: number, low: Edge, high: Edge, colour: Rgb, layer: number, out: number, sides: number[] = [1, -1], cols = Math.max(1, Math.ceil(Math.abs(x0 - x1) / 0.09)), rows = 5) {
  for (const k of sides) sheet(m, cols, rows, (u, v) => { const x = x0 + (x1 - x0) * u, a = low(x), y = a + Math.max(0.001, high(x) - a) * v; return [x, y, (s.side(x, y) + out) * k] }, colour, layer, k < 0)
}
/** Something laid across the bonnet, windscreen or roof. */
export function onTop(m: Mesher, s: Panel, x0: number, x1: number, half: number, colour: Rgb, layer: number, out: number, [nu, nv]: Pt = [8, 12]) {
  sheet(m, nu, nv, (u, v) => { const x = x0 + (x1 - x0) * u, z = 1 - v * 2; return [x + out * 0.6 * Math.sign(x0 + x1 - 2 * s.plan.cabin[1] - 1), s.over(x, z * half) + out, z * half * s.upper(x)] }, colour, layer, false)
}
/** A place on the rounded front or back, `out` proud of it. */
export function endAt(s: Panel, end: 1 | -1, z: number, y: number, out: number): V3 {
  const { nose, tail, wide, deep = [DEEP, DEEP] } = s.plan, tip = end > 0 ? nose : tail, d = deep[end > 0 ? 0 : 1], share = Math.min(0.999, Math.abs(z) / wide), bend = share ** ROUND
  const steep = (d * ROUND * share ** (ROUND - 1)) / wide, len = Math.hypot(1, steep)
  return [tip - end * d * bend + (end * out) / len, y, z + (out * Math.sign(z) * steep) / len]
}
/** A strip that follows the rounded front or back, between two heights and from `z0` to `z1` out from the middle. */
export function onEnd(m: Mesher, s: Panel, end: 1 | -1, z0: number, z1: number, low: number | Edge, high: number | Edge, colour: Rgb, layer: number, out: number, both = true, [across, up]: Pt = [0.06, 3]) {
  const line = (e: number | Edge, z: number) => (typeof e === 'number' ? e : e(z))
  for (const k of both ? [1, -1] : [1]) sheet(m, Math.max(2, Math.ceil(Math.abs(z1 - z0) / across)), up, (u, v) => {
    const z = z0 + (z1 - z0) * u, a = line(low, z), [x, y, w] = endAt(s, end, z, a + (line(high, z) - a) * v, out)
    return [x, y, w * k]
  }, colour, layer, end * k < 0)
}
/** Rounds off the ends of a pane: how much lower its top edge, or higher its bottom edge, is at `v`. */
export const rounding = (v: number, a: number, b: number, r: number) => { const d = Math.min(Math.abs(v - a), Math.abs(b - v)); return d >= r ? 0 : r - Math.sqrt(Math.max(0, r * r - (r - d) ** 2)) }

/** A printed sticker: `at` as for a sheet, `area` the part of the picture it shows, left, bottom, right, top. `flip` as for a sheet. */
export function printed(m: Mesher, nu: number, nv: number, at: (u: number, v: number) => V3, area: readonly number[], flip: boolean) {
  // A hair inside the edges, or the neighbours show from far away.
  const [x0, y0, x1, y1] = area, by = 0.0022, l = x0 + by * Math.sign(x1 - x0), r = x1 - by * Math.sign(x1 - x0), b = y0 + by, t = y1 - by
  const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], ids: number[][] = []
  for (let i = 0; i <= nu; i++) {
    ids.push([])
    for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv, p = minus(at(Math.min(1, u + 0.01), v), at(Math.max(0, u - 0.01), v)), q = minus(at(u, Math.min(1, v + 0.01)), at(u, Math.max(0, v - 0.01))), k = flip ? -1 : 1
      const n: V3 = [(q[1] * p[2] - q[2] * p[1]) * k, (q[2] * p[0] - q[0] * p[2]) * k, (q[0] * p[1] - q[1] * p[0]) * k], len = Math.hypot(...n) || 1
      ids[i].push(m.vertex(at(u, v), [n[0] / len, n[1] / len, n[2] / len], PAINT, l + (r - l) * u, b + (t - b) * v, LAYER.stickers))
    }
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const [a, b, c, d] = [ids[i][j], ids[i][j + 1], ids[i + 1][j + 1], ids[i + 1][j]]
    if (flip) { m.tri(a, c, b); m.tri(a, d, c) } else { m.tri(a, b, c); m.tri(a, c, d) }
  }
}

export const seam = (m: Mesher, s: Panel, x: number, y0: number, y1: number, sides?: number[]) => onSides(m, s, x + 0.005, x - 0.005, () => y0, () => y1, RUBBER, LAYER.plain, 0.0025, sides, 1)
export const handle = (m: Mesher, s: Panel, x: number, y: number, sides: number[] = [1, -1], colour = PAINT) => { for (const k of sides) m.box([x, y, (s.side(x, y) + 0.014) * k], AXIS, [0.17, 0.024, 0.022], colour, 'fblrtu', LAYER.gloss) }

/** The mirror on a door: a rounded shell on a stalk, with its glass facing back. */
export function mirror(m: Mesher, s: Panel, x: number, y: number, size: number, colour: Rgb) {
  for (const k of [1, -1]) {
    const z = s.side(x, y)
    m.box([x - 0.02, y - 0.01, (z + 0.03) * k], AXIS, [0.06, 0.03, 0.1], RUBBER, 'fblrtu')
    const rings = [[0.075, 0.3], [0.05, 0.82], [0, 1], [-0.045, 1]].map(([dx, r]) => Array.from({ length: 12 }, (_, i): V3 => {
      const a = (-i / 12) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), q = (v: number) => Math.sign(v) * Math.abs(v) ** 0.6
      return [x + dx, y + 0.07 * size + q(c) * 0.075 * size * r, (z + 0.12 * size) * k + q(d) * 0.1 * size * r]
    }))
    loft(m, rings.reverse(), () => ({ colour, layer: LAYER.gloss }))
    const tip = rings[3], end: V3 = [x + 0.077, y + 0.07 * size, (z + 0.12 * size) * k]
    tip.forEach((p, i) => m.face(end, p, tip[(i + 1) % 12], colour, LAYER.gloss))
    const last = rings[0], c: V3 = [x - 0.046, y + 0.07 * size, (z + 0.12 * size) * k]
    last.forEach((p, i) => m.face(c, last[(i + 1) % 12], p, hex(0x3a4146), LAYER.gloss))
  }
}

