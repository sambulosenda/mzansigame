/** Cars for the high-quality look: pressed panels, swept lamps, windows you can see into. Same sizes and axles as the light ones. The taxi is in `src/city/minibus.ts`. */
import type { BufferGeometry } from 'three'
import type { Pt } from '../shared/geometry'
import { arch, axlesOf, wheel } from '../city/loft'
import { handle, mirror, onSides, onTop, sheet, skin, smooth } from '../city/panels'
import type { Curve, Edge, Panel } from '../city/panels'
import type { CarShape } from '../city/loft'
import { Mesher, hex } from '../city/mesher'
import type { Rgb, V3 } from '../city/mesher'
import { LAYER } from '../city/surfaces'

const PAINT: Rgb = [1, 1, 1], GLASS = hex(0x0b0f12), RUBBER = hex(0x101112), GAP = hex(0x050506), TRIM = hex(0x1c1e20), CHROME = hex(0xc3c7ca), LENS = hex(0xe9eef1), RED = hex(0x9a0d10), DEEP_RED = hex(0x4a0608), AMBER = hex(0xd07a18), PLATE = hex(0xecebe2), HOUSE = hex(0x20262b)

type Lamp = { /** Heights of the inner and outer ends, bottom then top, and where it starts and stops across the front. */ low: Pt; high: Pt; from: number; to: number }
type Plan = {
  nose: number; tail: number; wide: number
  /** Heights from nose to tail: underside, shoulder line below the windows, and the middle of bonnet, glass and roof. */
  low: number; belt: Curve; top: Curve
  /** Half the width of the roof, and where bonnet and boot give way to the cabin. */
  roof: number; cabin: [number, number]
  /** Where the windscreen meets the roof, where the back window starts, and where the side windows stop. */
  peak: number; rear: number; side: number
  /** How far the front and back lean away from the bumper, by height. */
  front: Curve; back: Curve
  /** Height of the bumpers' upper edges, and the lamps. */
  bumper: Pt; lamp: Lamp; tailLamp: Lamp
  /** How far things inside stand above where they would in a hatchback. */
  up: number
}
export const PLANS: Record<CarShape, Plan> = {
  hatch: {
    nose: 2.0, tail: -1.95, wide: 0.86, low: 0.2, up: 0, roof: 0.61, cabin: [0.92, -1.84], peak: 0.06, rear: -1.46, side: -1.53,
    belt: [[2.0, 0.66], [1.75, 0.74], [1.4, 0.82], [0.9, 0.9], [-0.4, 0.94], [-1.3, 0.985], [-1.95, 1.0]],
    top: [[2.0, 0.69], [1.86, 0.78], [1.5, 0.88], [1.0, 0.985], [0.9, 1.0], [0.04, 1.4], [-0.35, 1.47], [-0.9, 1.465], [-1.42, 1.4], [-1.84, 1.05], [-1.95, 0.99]],
    front: [[0.8, 0.2], [0.72, 0.13], [0.6, 0.055], [0.48, 0], [0.32, 0], [0.2, 0.06]], back: [[1.05, 0.15], [0.95, 0.09], [0.7, 0.05], [0.56, 0.035], [0.5, 0], [0.34, 0], [0.2, 0.07]],
    bumper: [0.5, 0.53], lamp: { low: [0.565, 0.6], high: [0.65, 0.775], from: 0.4, to: 0.85 }, tailLamp: { low: [0.72, 0.7], high: [0.86, 0.93], from: 0.5, to: 0.855 },
  },
  sedan: {
    nose: 2.0, tail: -2.25, wide: 0.86, low: 0.2, up: 0, roof: 0.6, cabin: [0.92, -1.74], peak: 0.0, rear: -1.12, side: -1.44,
    belt: [[2.0, 0.65], [1.75, 0.73], [1.4, 0.8], [0.9, 0.88], [-0.4, 0.92], [-1.4, 0.97], [-2.25, 0.96]],
    top: [[2.0, 0.68], [1.86, 0.77], [1.5, 0.86], [1.0, 0.96], [0.9, 0.98], [0.0, 1.38], [-0.4, 1.445], [-0.85, 1.435], [-1.1, 1.38], [-1.72, 1.06], [-2.1, 1.04], [-2.2, 1.03], [-2.25, 0.99]],
    front: [[0.8, 0.2], [0.72, 0.13], [0.6, 0.055], [0.48, 0], [0.32, 0], [0.2, 0.06]], back: [[1.03, 0.02], [0.95, 0.045], [0.75, 0.06], [0.56, 0.035], [0.5, 0], [0.34, 0], [0.2, 0.08]],
    bumper: [0.5, 0.53], lamp: { low: [0.555, 0.585], high: [0.64, 0.755], from: 0.38, to: 0.85 }, tailLamp: { low: [0.7, 0.66], high: [0.86, 0.9], from: 0.4, to: 0.855 },
  },
  suv: {
    nose: 2.0, tail: -1.95, wide: 0.87, low: 0.29, up: 0.17, roof: 0.65, cabin: [0.94, -1.86], peak: 0.14, rear: -1.62, side: -1.56,
    belt: [[2.0, 0.86], [1.75, 0.94], [1.4, 1.0], [0.9, 1.06], [-0.4, 1.1], [-1.3, 1.14], [-1.95, 1.15]],
    top: [[2.0, 0.9], [1.88, 1.0], [1.5, 1.07], [1.0, 1.15], [0.92, 1.17], [0.12, 1.6], [-0.25, 1.69], [-1.0, 1.7], [-1.58, 1.64], [-1.86, 1.2], [-1.95, 1.13]],
    front: [[1.0, 0.17], [0.92, 0.1], [0.78, 0.045], [0.62, 0], [0.42, 0], [0.29, 0.08]], back: [[1.2, 0.12], [1.1, 0.07], [0.85, 0.04], [0.68, 0.03], [0.62, 0], [0.44, 0], [0.29, 0.1]],
    bumper: [0.63, 0.66], lamp: { low: [0.755, 0.775], high: [0.845, 0.95], from: 0.42, to: 0.86 }, tailLamp: { low: [0.84, 0.82], high: [1.0, 1.09], from: 0.54, to: 0.865 },
  },
}
/** How far back the front and back corners curve, and how round they are, seen from above. */
const DEEP: Pt = [0.5, 0.32], ROUND: Pt = [3, 4.4]
/** Heights of the side's outlines, as shares of the way from the sill to the shoulder. Close together where the metal is creased. */
const SIDE = [0.03, 0.13, 0.17, 0.4, 0.62, 0.755, 0.8, 0.85, 0.96], GLAZED = [0.04, 0.3, 0.65, 1], ACROSS = [0.9, 0.72, 0.6, 0.5, 0.3, 0]
/** Which of a half's points matter from far away: sill, widest point, shoulder, gutter, roof. */
const ROOF = SIDE.length + GLAZED.length + 1
export const KEPT = [0, 2, 6, SIDE.length + 1, ROOF - 1, ROOF + 1, ROOF + ACROSS.length]

const soft = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

export function shell(shape: CarShape) {
  const plan = PLANS[shape], { front, back, r } = axlesOf(shape), belt = smooth(plan.belt), { nose, tail, wide, low } = plan, full = Math.max(...plan.top.map((p) => p[1]))
  const height = smooth(plan.top)
  /** Bonnet and boot roll over into the front and back. */
  const top = (x: number) => belt(x) + (height(x) - belt(x)) * Math.sqrt(Math.min(1, Math.max(0, Math.min(nose - x, x - tail)) / 0.07))
  const lean = [smooth(plan.front), smooth(plan.back)]
  /** Half the body's width at `x`. */
  const width = (x: number) => { const k = nose - x < x - tail ? 0 : 1, near = k ? x - tail : nose - x; return wide * Math.min(1, Math.max(0, near) / DEEP[k]) ** (1 / ROUND[k]) }
  /** Half the width of whatever is on top: the bonnet is nearly as wide as the car, the roof isn't. */
  const upper = (x: number) => {
    const b = belt(x), k = Math.min(1, Math.max(0, (top(x) - b - 0.1) / (full - b - 0.1)))
    return width(x) * 0.91 + (Math.min(plan.roof, width(x) * 0.91) - width(x) * 0.91) * k
  }
  /** Wings swell a little round the wheels. */
  const swell = (x: number, y: number) => Math.max(...[front, back].map((at) => 1 - soft(0.05, 0.19, Math.hypot(x - at, y - r) - r))) * 0.026
  /** How far out the side is at a height. */
  const side = (x: number, y: number) => {
    const w = width(x), b = belt(x)
    if (y <= b) {
      const t = Math.min(1, Math.max(0, (y - low) / (b - low)))
      // Out from the sill, hollow along the doors, out to the crease, and in to the glass.
      const press = 0.925 + 0.035 * soft(0, 0.15, t) + 0.034 * soft(0.3, 0.8, t) - 0.04 * soft(0.8, 1, t) - 0.012 * soft(0.13, 0.3, t) * (1 - soft(0.3, 0.6, t))
      return w * press + swell(x, y) * (w / wide) ** 4
    }
    const edge = top(x) - 0.05, t = Math.min(1, (y - b) / Math.max(0.02, edge - b)), from = w * 0.954
    return from + (upper(x) - from) * t + 0.03 * Math.sin(t * Math.PI)
  }
  /** Height of the bonnet, windscreen or roof, `s` of the way out from the middle. */
  const over = (x: number, s: number) => top(x) + 0.018 * soft(0, 0.12, Math.min(nose - x, x - tail)) - 0.045 * Math.abs(s) ** 3 * soft(0, 0.12, Math.min(nose - x, x - tail)) + 0.014 * (1 - soft(0.5, 0.62, Math.abs(s))) * soft(plan.cabin[0] - 0.05, plan.cabin[0] + 0.25, x) * (1 - soft(nose - 0.4, nose - 0.1, x))
  const ring = (x: number, from: number): V3[] => {
    const b = Math.max(from + 0.05, belt(x)), t = top(x), u = upper(x), half: [number, number][] = [], foot = Math.min(from, b - 0.05)
    half.push([foot, side(x, foot) - 0.05])
    for (const k of SIDE) { const y = foot + (b - foot) * k; half.push([y, side(x, y)]) }
    const edge = Math.max(b + 0.004, t - 0.05)
    for (const k of GLAZED) { const y = b + (edge - b) * k; half.push([y, side(x, y)]) }
    half.push([Math.max(edge, t - 0.028) + 0.004, u * 0.972])
    for (const s of ACROSS) half.push([over(x, s), u * s])
    return [...half.map(([y, z]): V3 => [x, y, z]), ...half.slice(0, -1).reverse().map(([y, z]): V3 => [x, y, -z])]
  }
  /** Leans the front and back away from the bumpers. Everything is built upright first, and bent once at the end. */
  const bend = (x: number, y: number) => x - lean[0](y) * soft(nose - 0.75, nose, x) + lean[1](y) * (1 - soft(tail, tail + 0.6, x))
  return { plan: { ...plan, deep: DEEP }, belt, top, width, upper, side, over, ring, bend }
}
export type Shell = ReturnType<typeof shell> & Panel

/** Works out which way the sides face from their shape itself. Neighbouring outlines are too unevenly spaced near the ends to tell. */
function polish(m: Mesher, s: Shell) {
  const { nose, tail } = s.plan
  for (let i = 0; i < m.pos.length; i += 3) {
    const [x, y, z] = [m.pos[i], m.pos[i + 1], m.pos[i + 2]], near = Math.min(nose - x, x - tail)
    if (y > s.belt(x) + 1e-4 || m.layer[i / 3] !== LAYER.gloss) continue
    let n: V3
    if (near < 0.004) n = [nose - x < x - tail ? 1 : -1, 0, 0]
    else {
      const h = Math.min(0.003, near / 2), dx = (s.side(x + h, y) - s.side(x - h, y)) / (2 * h), dy = (s.side(x, y - 0.001) - s.side(x, y - 0.007)) / 0.006, len = Math.hypot(1, dx, dy)
      n = [-dx / len, -dy / len, Math.sign(z) / len]
    }
    m.nor[i] = n[0]; m.nor[i + 1] = n[1]; m.nor[i + 2] = n[2]
  }
}

/** Leans the finished car's ends, and turns what they reflect with them. */
export function lean(m: Mesher, s: Shell) {
  for (let i = 0; i < m.pos.length; i += 3) {
    const [x, y] = [m.pos[i], m.pos[i + 1]], h = 0.004, dx = (s.bend(x + h, y) - s.bend(x - h, y)) / (2 * h), dy = (s.bend(x, y + h) - s.bend(x, y - h)) / (2 * h)
    const nx = m.nor[i] / Math.max(0.2, dx), ny = m.nor[i + 1] - nx * dy, nz = m.nor[i + 2], len = Math.hypot(nx, ny, nz) || 1
    m.pos[i] = s.bend(x, y); m.nor[i] = nx / len; m.nor[i + 1] = ny / len; m.nor[i + 2] = nz / len
  }
}

/** A place on the rounded front (1) or back (-1), `out` proud of it. */
function endAt(s: Shell, end: 1 | -1, z: number, y: number, out: number): V3 {
  const k = end > 0 ? 0 : 1, { nose, tail, wide } = s.plan, d = DEEP[k], round = ROUND[k], w = Math.max(0.3, s.side(end > 0 ? nose - d : tail + d, y)) , share = Math.min(0.9995, Math.abs(z) / Math.min(wide, w + 0.01)), steep = (d * round * share ** (round - 1)) / wide, len = Math.hypot(1, steep)
  return [(end > 0 ? nose : tail) - end * d * share ** round + (end * out) / len, y, z + (out * Math.sign(z) * steep) / len]
}
type Line = number | ((z: number) => number)
const at = (l: Line, z: number) => (typeof l === 'number' ? l : l(z))
/** A strip round the front or back, from `z0` to `z1` out from the middle. It never climbs over the edge of the bonnet or boot. */
function strip(m: Mesher, s: Shell, end: 1 | -1, z0: number, z1: number, low: Line, high: Line, colour: Rgb, layer: number, out: number, both = true, cols = Math.max(2, Math.ceil(Math.abs(z1 - z0) / 0.05)), rows = 3) {
  for (const k of both ? [1, -1] : [1]) sheet(m, cols, rows, (u, v) => {
    const z = z0 + (z1 - z0) * u, a = at(low, z), [x, y, w] = endAt(s, end, z, a + (at(high, z) - a) * v, out)
    return [x, y, w * k]
  }, colour, layer, end * k < 0)
}
/** A round lamp or badge on the front or back. */
function round(m: Mesher, s: Shell, end: 1 | -1, z: number, y: number, rz: number, ry: number, colour: Rgb, layer: number, out: number, inner = 0, both = true) {
  const from = m.pos.length
  for (const k of both ? [1, -1] : [1]) sheet(m, 11, 1, (u, v) => {
    const a = u * Math.PI * 2, d = inner + (1 - inner) * v, [x, h, w] = endAt(s, end, z + Math.cos(a) * rz * d, y + Math.sin(a) * ry * d, out)
    return [x, h, w * k]
  }, colour, layer, end * k > 0)
  // Everything on one lamp faces the same way as the body under it.
  for (let i = from; i < m.pos.length; i += 3) {
    const z0 = m.pos[i + 2], y0 = m.pos[i + 1], p = endAt(s, end, z0, y0, 0), q = endAt(s, end, z0, y0, 1), d = [q[0] - p[0], 0, q[2] - p[2]], len = Math.hypot(...d) || 1
    m.nor[i] = d[0] / len; m.nor[i + 1] = 0; m.nor[i + 2] = d[2] / len
  }
}
/** A shut line along both sides, through the points given as place along the car and height. */
function crack(m: Mesher, s: Shell, points: Pt[], wide = 0.009, colour = GAP) {
  const path: Pt[] = []
  points.forEach((p, i) => { const q = points[i + 1]; if (!q) { path.push(p); return } const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.09)); for (let k = 0; k < n; k++) path.push([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]) })
  const n = path.length - 1
  for (const k of [1, -1]) sheet(m, n, 1, (u, v) => {
    const i = Math.round(u * n), a = path[Math.max(0, i - 1)], b = path[Math.min(n, i + 1)], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, by = (v - 0.5) * wide, x = path[i][0] - ((b[1] - a[1]) / len) * by, y = path[i][1] + ((b[0] - a[0]) / len) * by
    return [x, y, (s.side(x, y) + 0.0022) * k]
  }, colour, LAYER.plain, k > 0)
}

/** Glass, which knows how high the seats behind it are and how far up the roof is. */
function glaze(m: Mesher, s: Shell, driven: boolean, draw: () => void) {
  const from = m.pos.length / 3
  draw()
  for (let i = from; i < m.pos.length / 3; i++) if (m.layer[i] === LAYER.carGlass) { m.uv[i * 2] = s.plan.up; m.uv[i * 2 + 1] = driven ? 1 : 0 }
}
/** Side windows between pillars, each in a dark rubber frame. */
function windows(m: Mesher, s: Shell, panes: [number, number][], from: Edge) {
  const high = (x: number) => s.top(x) - 0.068, [a, b] = [panes[0][0], panes[panes.length - 1][1]]
  onSides(m, s, a + 0.045, b - 0.03, (x) => from(x) - 0.016, (x) => Math.max(from(x), high(x) + 0.016), RUBBER, LAYER.gloss, 0.003)
  // A thin bright line along the foot of the glass.
  onSides(m, s, a + 0.04, b - 0.025, (x) => from(x) - 0.021, (x) => from(x) - 0.009, CHROME, LAYER.metal, 0.0045, undefined, undefined, 1)
  for (const [x0, x1] of panes) onSides(m, s, x0, x1, from, (x) => Math.max(from(x) + 0.002, high(x)), GLASS, LAYER.carGlass, 0.006)
}
const slope = (a: Pt, from: number, to: number, power = 1) => (z: number) => a[0] + (a[1] - a[0]) * Math.min(1, Math.max(0, (z - from) / (to - from))) ** power

/** Lamps, grille, air intakes, bumpers and number plates. */
function ends(m: Mesher, s: Shell, shape: CarShape) {
  const { low, bumper: [front, back], lamp: L, tailLamp: B, nose, wide } = s.plan, suv = shape === 'suv', mid = (L.low[0] + L.high[0]) / 2
  const capped = (l: (z: number) => number) => (z: number) => { const x = nose - DEEP[0] * (z / wide) ** ROUND[0]; return Math.min(l(z), s.belt(x) - 0.006) }
  // Front: a grille between the lamps, a wide mouth below the plate, and fog lamps in dark corners.
  const wing = (z: number) => Math.min(1, z / 0.4), top = (z: number) => L.high[0] + 0.004 - 0.012 * wing(z) ** 2, foot = (z: number) => L.low[0] - 0.01 + 0.012 * wing(z) ** 2
  const both = (f: (z: number) => number) => (z: number) => f(Math.abs(z))
  strip(m, s, 1, -L.from, L.from, both(foot), both(top), CHROME, LAYER.metal, 0.004, false)
  strip(m, s, 1, -L.from + 0.012, L.from - 0.012, both((z) => foot(z) + 0.008), both((z) => top(z) - 0.008), GAP, LAYER.plain, 0.007, false)
  const bars = suv ? 4 : 3
  for (let k = 1; k <= bars; k++) { const y = (z: number) => foot(z) + ((top(z) - foot(z)) * k) / (bars + 1); strip(m, s, 1, -L.from + 0.02, L.from - 0.02, both((z) => y(z) - 0.0045), both((z) => y(z) + 0.0045), suv ? CHROME : TRIM, suv ? LAYER.metal : LAYER.gloss, 0.014, false, 14, 1) }
  round(m, s, 1, 0, mid, 0.052, 0.034, CHROME, LAYER.metal, 0.02, 0, false)
  round(m, s, 1, 0, mid, 0.038, 0.022, hex(0x1b2a3c), LAYER.gloss, 0.022, 0, false)
  const mouth = [low + 0.07, front - 0.15]
  strip(m, s, 1, -0.5, 0.5, both((z) => mouth[0] + 0.03 * soft(0.36, 0.5, z)), both((z) => mouth[1] - 0.03 * soft(0.36, 0.5, z)), GAP, LAYER.plain, 0.004, false)
  for (let k = 1; k <= 3; k++) { const y = mouth[0] + ((mouth[1] - mouth[0]) * k) / 4; strip(m, s, 1, -0.45, 0.45, y - 0.004, y + 0.004, TRIM, LAYER.gloss, 0.01, false, 12, 1) }
  strip(m, s, 1, 0.56, 0.77, (z) => mouth[0] + 0.02 + 0.03 * soft(0.56, 0.77, z), (z) => mouth[1] + 0.02 - 0.05 * soft(0.77, 0.56, z), TRIM, LAYER.stucco, 0.004)
  round(m, s, 1, 0.67, (mouth[0] + mouth[1]) / 2 + 0.018, 0.042, 0.032, CHROME, LAYER.metal, 0.01)
  round(m, s, 1, 0.67, (mouth[0] + mouth[1]) / 2 + 0.018, 0.034, 0.026, hex(0x8f9aa2), LAYER.gloss, 0.013)
  strip(m, s, 1, -0.76, 0.76, low - 0.005, low + 0.045, TRIM, LAYER.stucco, 0.012, false)
  strip(m, s, 1, -0.27, 0.27, front - 0.128, front - 0.018, RUBBER, LAYER.plain, 0.012, false, 8, 1)
  strip(m, s, 1, -0.255, 0.255, front - 0.12, front - 0.026, PLATE, LAYER.plain, 0.017, false, 8, 1)
  // Headlamps: a smoked housing under clear glass, two bowls, and a bright strip along the foot.
  const l0 = slope(L.low, L.from, L.to), l1 = capped(slope(L.high, L.from, L.to, 0.9))
  strip(m, s, 1, L.from, L.to, (z) => l0(z) - 0.007, (z) => l1(z) + 0.005, GAP, LAYER.plain, 0.003, true, 14)
  strip(m, s, 1, L.from + 0.012, L.to, l0, l1, HOUSE, LAYER.gloss, 0.007, true, 14)
  for (const [z, r] of [[L.from + 0.12, 0.028], [L.from + 0.225, 0.034]]) {
    const y = (l0(z) + l1(z)) / 2 + 0.006
    round(m, s, 1, z, y, r * 1.12, r, hex(0x7d858b), LAYER.metal, 0.0095, 0.8)
    round(m, s, 1, z, y, r * 0.8, r * 0.72, hex(0x2f3a42), LAYER.gloss, 0.0095)
    round(m, s, 1, z, y, r * 0.4, r * 0.36, hex(0xb9c6cf), LAYER.gloss, 0.012)
  }
  strip(m, s, 1, L.from + 0.03, L.to - 0.06, (z) => l0(z) + 0.007, (z) => l0(z) + 0.02, LENS, LAYER.gloss, 0.011, true, 12, 1)
  strip(m, s, 1, L.to - 0.04, L.to - 0.008, (z) => l0(z) + 0.014, (z) => l0(z) + 0.06, AMBER, LAYER.gloss, 0.011, true, 3)
  // The gap above the bumper.
  strip(m, s, 1, -0.845, 0.845, both((z) => front + 0.018 + 0.03 * soft(0.4, 0.8, z) - 0.003), both((z) => front + 0.018 + 0.03 * soft(0.4, 0.8, z) + 0.003), GAP, LAYER.plain, 0.0025, false, 26, 1)

  // Back: lamps with a brighter ring of light in them, a plate in its hollow, and a dark skirt.
  const b0 = slope(B.low, B.from, B.to), b1 = (z: number) => Math.min(slope(B.high, B.from, B.to)(z), s.belt(s.plan.tail) - 0.012)
  strip(m, s, -1, B.from - 0.008, B.to, (z) => b0(z) - 0.007, (z) => b1(z) + 0.006, GAP, LAYER.plain, 0.003, true, 12)
  strip(m, s, -1, B.from, B.to, b0, b1, DEEP_RED, LAYER.gloss, 0.008, true, 12)
  const inside = (f: number) => (z: number) => b0(z) + (b1(z) - b0(z)) * f
  strip(m, s, -1, B.from + 0.02, B.to - 0.02, inside(0.12), inside(0.24), RED, LAYER.gloss, 0.0115, true, 10, 1)
  strip(m, s, -1, B.from + 0.02, B.to - 0.02, inside(0.76), inside(0.88), RED, LAYER.gloss, 0.0115, true, 10, 1)
  strip(m, s, -1, B.to - 0.05, B.to - 0.02, inside(0.12), inside(0.88), RED, LAYER.gloss, 0.0115, true, 2, 2)
  strip(m, s, -1, B.from + 0.03, B.from + 0.12, inside(0.38), inside(0.62), hex(0xd9d6d0), LAYER.gloss, 0.0115, true, 3, 1)
  strip(m, s, -1, B.from + 0.15, B.to - 0.07, inside(0.38), inside(0.62), hex(0xa8551a), LAYER.gloss, 0.0115, true, 4, 1)
  const plate = back + (shape === 'sedan' ? 0.09 : 0.1)
  strip(m, s, -1, -0.33, 0.33, plate - 0.02, plate + 0.15, hex(0x15171a), LAYER.stucco, 0.0045, false, 8)
  strip(m, s, -1, -0.255, 0.255, plate, plate + 0.1, PLATE, LAYER.plain, 0.009, false, 8, 1)
  strip(m, s, -1, -0.36, 0.36, plate + 0.15, plate + 0.17, CHROME, LAYER.metal, 0.014, false, 10, 1)
  strip(m, s, -1, -0.845, 0.845, back - 0.004 + 0.02, back + 0.004 + 0.02, GAP, LAYER.plain, 0.0025, false, 26, 1)
  strip(m, s, -1, -0.7, 0.7, low - 0.005, low + 0.11, TRIM, LAYER.stucco, 0.008, false, 16)
  strip(m, s, -1, 0.6, 0.76, low + 0.14, low + 0.17, RED, LAYER.gloss, 0.008, true, 4, 1)
  // Lid lines from the bumper up past the lamps.
  const lid = shape === 'sedan' ? B.from - 0.015 : B.from - 0.012
  strip(m, s, -1, lid - 0.004, lid + 0.004, back + 0.02, () => s.belt(s.plan.tail) - 0.01, GAP, LAYER.plain, 0.0028, true, 1, 6)
  m.box([s.plan.tail + 0.05, low - 0.03, 0.5], [1, 0], [0.12, 0.045, 0.06], hex(0x55595c), 'fblrtu', LAYER.metal)
}

/** Wheel hollows, with a rolled lip round each arch. */
function hollows(m: Mesher, s: Shell, shape: CarShape, turning: boolean) {
  const { front, back, out, r } = axlesOf(shape), wide = r + 0.05, suv = shape === 'suv', lip = suv ? 0.05 : 0.014
  for (const x of [front, back]) for (const k of [-1, 1]) {
    arch(m, x, out * k, r)
    if (!turning) wheel(m, x, out * k, r)
    sheet(m, 18, 2, (u, v) => { const a = u * Math.PI, d = wide - 0.004 + v * lip, px = x + Math.cos(a) * d, y = r + Math.sin(a) * d; return [px, y, (s.side(px, y) + (v === 0 ? -0.03 : suv ? 0.012 : 0.003)) * k] }, suv ? TRIM : PAINT, suv ? LAYER.stucco : LAYER.gloss, k < 0)
  }
}

export function fineCar(shape: CarShape, moving: boolean): BufferGeometry {
  const m = new Mesher(), s: Shell = shell(shape), axles = axlesOf(shape), { cabin: [fore, aft], peak, rear, side: stop, low, roof } = s.plan, boot = shape === 'sedan', suv = shape === 'suv', wide = axles.r + 0.05
  skin(m, s, axles, false, [axles.front, axles.back].flatMap((x) => [0.035, 0.085, 0.15].flatMap((d) => [x + wide + d, x - wide - d])))
  polish(m, s)
  hollows(m, s, shape, moving)
  const line = (x: number) => s.belt(x) + 0.022, mid = -0.42
  glaze(m, s, moving, () => {
    windows(m, s, [[0.66, mid + 0.035], [mid - 0.035, -1.17], [-1.21, stop]], line)
    // Windscreen and back window, in their black borders.
    onTop(m, s, fore - 0.045, peak, 0.95, RUBBER, LAYER.gloss, 0.003)
    onTop(m, s, fore - 0.1, peak + 0.045, 0.9, GLASS, LAYER.carGlass, 0.007)
    onTop(m, s, rear, aft + 0.045, 0.93, RUBBER, LAYER.gloss, 0.003)
    onTop(m, s, rear - 0.035, aft + 0.075, 0.87, GLASS, LAYER.carGlass, 0.007)
  })
  // Wipers rest at the foot of the windscreen.
  for (const z of [0.14, -0.42]) onTopLine(m, s, [fore - 0.125, z - 0.25], [fore - 0.155, z + 0.27])
  ends(m, s, shape)
  // Doors, the fuel flap, and the edge of the bonnet from the lamp to the windscreen.
  const sill = low + 0.085, y = (x: number) => line(x) - 0.024, { back, r } = axles, over = r + wide * 0.62
  crack(m, s, [[0.8, sill], [0.83, sill + 0.2], [0.8, y(0.8)]])
  crack(m, s, [[mid, sill], [mid, y(mid)]])
  crack(m, s, [[-0.74, sill], [back + wide * 0.93 + 0.05, over - 0.1], [back + wide * 0.62 + 0.02, over + 0.1], [-1.19, y(-1.19)]])
  crack(m, s, [[0.8, sill], [-0.74, sill]], 0.007)
  crack(m, s, [[1.6, s.belt(1.6) - 0.012], [1.3, s.belt(1.3) - 0.012], [0.93, s.belt(0.93) - 0.012]], 0.007)
  sheet(m, 26, 1, (u, v) => {
    const z = (u * 2 - 1) * s.plan.wide * 0.8, x = s.plan.nose - 0.075 - v * 0.007 - DEEP[0] * (Math.abs(z) / s.plan.wide) ** ROUND[0]
    return [x, s.over(x, z / s.upper(x)) + 0.002, z]
  }, GAP, LAYER.plain, true)
  handle(m, s, -0.24, line(-0.24) - 0.115); handle(m, s, -1.02, line(-1.02) - 0.115)
  for (const x of [-0.24, -1.02]) onSides(m, s, x + 0.06, x - 0.055, () => line(x) - 0.125, () => line(x) - 0.095, hex(0x1b1d20), LAYER.plain, 0.002, undefined, 2, 1)
  mirror(m, s, 0.6, line(0.6) + 0.02, 1, PAINT)
  // A dark sill, and side marker lamps on the front wings.
  onSides(m, s, axles.front - wide - 0.01, axles.back + wide + 0.01, () => low + 0.004, () => low + (suv ? 0.1 : 0.045), TRIM, LAYER.stucco, 0.005, undefined, 10, 1)
  onSides(m, s, 0.93, 0.86, () => s.belt(0.9) - 0.13, () => s.belt(0.9) - 0.112, AMBER, LAYER.gloss, 0.004, undefined, 2, 1)
  // Gutters along the roof, or rails on it.
  for (const k of [1, -1]) sheet(m, 14, 1, (u, v) => { const x = peak - 0.02 + (rear + 0.06 - peak) * u, z = roof * 0.93 + (v - 0.5) * 0.012; return [x, s.over(x, z / s.upper(x)) + 0.002, z * k] }, GAP, LAYER.plain, k > 0)
  if (suv) for (const k of [1, -1]) for (const [a, b, h] of [[-0.25, -1.5, 0.055]]) {
    sheet(m, 12, 6, (u, v) => { const x = a + (b - a) * u, t = v * Math.PI * 2, dip = h * (1 - (Math.abs(u - 0.5) * 2) ** 10), z = roof * 0.86 + Math.cos(t) * 0.016; return [x, s.over(x, 0.86) + dip + Math.sin(t) * 0.012, z * k] }, CHROME, LAYER.metal, k < 0)
  }
  m.box([rear + 0.3, s.over(rear + 0.3, 0) - 0.01, 0], [0.55, 0], [0.02, 0.2, 0.007], RUBBER, 'fblrt')
  // A lip over the back window, or along the boot.
  if (!boot) onTop(m, s, rear + 0.05, rear - 0.045, 0.9, PAINT, LAYER.gloss, 0.022, [2, 12])
  lean(m, s)
  return m.build()
}
/** A wiper: a thin dark line on the glass. */
function onTopLine(m: Mesher, s: Shell, a: Pt, b: Pt) {
  sheet(m, 6, 1, (u, v) => { const x = a[0] + (b[0] - a[0]) * u + (v - 0.5) * 0.018, z = a[1] + (b[1] - a[1]) * u; return [x + 0.01, s.over(x, z / s.upper(x)) + 0.02, z] }, RUBBER, LAYER.plain, false)
}
