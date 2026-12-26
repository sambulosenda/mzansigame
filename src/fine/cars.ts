/** Cars with rounded bodies, set-in windows and shaped lamps, for the high-quality look. Same sizes and axles as the light ones. The taxi is in `src/city/minibus.ts`. */
import type { BufferGeometry } from 'three'
import type { Pt } from '../shared/geometry'
import { arch, axlesOf, wheel } from '../city/loft'
import { DEEP, ROUND, handle, mirror, onEnd, onSides, onTop, seam, sheet, skin, smooth } from '../city/panels'
import type { Curve, Edge } from '../city/panels'
import type { CarShape } from '../city/loft'
import { Mesher, hex } from '../city/mesher'
import type { Rgb, V3 } from '../city/mesher'
import { LAYER } from '../city/surfaces'

const AXIS: Pt = [1, 0], PAINT: Rgb = [1, 1, 1], GLASS = hex(0x0b0f12), RUBBER = hex(0x101112), TRIM = hex(0x1c1e20), CHROME = hex(0xc3c7ca), LENS = hex(0xe9eef1), RED = hex(0x8c0f12), AMBER = hex(0xd07a18), PLATE = hex(0xecebe2)

type Plan = {
  nose: number; tail: number; wide: number
  /** Heights from nose to tail: underside, shoulder line below the windows, and the middle of bonnet, glass and roof. */
  low: number; belt: Curve; top: Curve
  /** Half the width of the roof, and where bonnet and boot give way to the cabin. */
  roof: number; cabin: [number, number]
}
const PLANS: Record<CarShape, Plan> = {
  hatch: { nose: 2.0, tail: -1.95, wide: 0.86, low: 0.2, belt: [[2.0, 0.62], [1.5, 0.78], [0.9, 0.87], [-1.3, 0.96], [-1.95, 0.94]], top: [[2.0, 0.7], [1.75, 0.8], [1.0, 0.95], [0.86, 0.985], [0.1, 1.4], [-0.35, 1.47], [-0.9, 1.46], [-1.38, 1.39], [-1.82, 1.0], [-1.95, 0.92]], roof: 0.6, cabin: [0.9, -1.82] },
  sedan: { nose: 2.0, tail: -2.25, wide: 0.86, low: 0.2, belt: [[2.0, 0.6], [1.5, 0.76], [0.9, 0.86], [-1.4, 0.94], [-2.25, 0.9]], top: [[2.0, 0.68], [1.75, 0.78], [1.0, 0.93], [0.86, 0.965], [0.0, 1.38], [-0.4, 1.445], [-0.85, 1.43], [-1.1, 1.38], [-1.72, 1.03], [-2.15, 1.0], [-2.25, 0.93]], roof: 0.59, cabin: [0.9, -1.72] },
  suv: { nose: 2.0, tail: -1.95, wide: 0.87, low: 0.38, belt: [[2.0, 0.86], [1.5, 0.98], [0.9, 1.06], [-1.95, 1.12]], top: [[2.0, 0.95], [1.8, 1.03], [1.0, 1.12], [0.88, 1.15], [0.2, 1.62], [-0.2, 1.71], [-1.0, 1.72], [-1.6, 1.68], [-1.88, 1.18], [-1.95, 1.08]], roof: 0.64, cabin: [0.92, -1.88] },
}

export function shell(shape: CarShape) {
  const plan = PLANS[shape], belt = smooth(plan.belt), top = smooth(plan.top), { nose, tail, wide } = plan
  const near = (x: number) => Math.min(nose - x, x - tail)
  /** Half the body's width at `x`. */
  const width = (x: number) => wide * Math.min(1, (Math.max(0, near(x)) / DEEP) ** (1 / ROUND))
  /** Half the width of whatever is on top: the bonnet is nearly as wide as the car, the roof isn't. */
  const upper = (x: number) => {
    const b = belt(x), full = Math.max(...plan.top.map((p) => p[1])), k = Math.min(1, Math.max(0, (top(x) - b - 0.08) / (full - b - 0.08)))
    return width(x) * 0.9 + (Math.min(plan.roof, width(x) * 0.9) - width(x) * 0.9) * k
  }
  /** How far out the side is at a height. */
  const side = (x: number, y: number) => {
    const w = width(x), b = belt(x), low = plan.low
    if (y <= b) { const t = Math.min(1, Math.max(0, (y - low) / (b - low))); return w * (0.93 + 0.07 * Math.sin(Math.min(1, t * 1.6) * 1.571) - 0.045 * Math.max(0, (t - 0.72) / 0.28) ** 2) }
    const edge = top(x) - 0.06, t = Math.min(1, (y - b) / Math.max(0.02, edge - b))
    return w * 0.955 + (upper(x) - w * 0.955) * t + 0.022 * Math.sin(t * Math.PI)
  }
  /** Height of the bonnet, windscreen or roof, `s` of the way out from the middle. */
  const over = (x: number, s: number) => top(x) + 0.018 - 0.05 * Math.abs(s) ** 3
  const ring = (x: number, low: number): V3[] => {
    const b = Math.max(low + 0.05, belt(x)), t = top(x), u = upper(x), half: [number, number][] = []
    const from = Math.min(low, b - 0.05)
    half.push([from, side(x, from) - 0.05])
    for (const k of [0.03, 0.16, 0.34, 0.52, 0.7, 0.86, 0.96]) { const y = from + (b - from) * k; half.push([y, side(x, y)]) }
    const edge = Math.max(b + 0.004, t - 0.06)
    for (const k of [0.04, 0.25, 0.5, 0.75, 1]) { const y = b + (edge - b) * k; half.push([y, side(x, y)]) }
    half.push([Math.max(edge, t - 0.03) + 0.004, u * 0.965], [over(x, 0.86), u * 0.86], [over(x, 0.55), u * 0.55], [over(x, 0), 0])
    return [...half.map(([y, z]): V3 => [x, y, z]), ...half.slice(0, -1).reverse().map(([y, z]): V3 => [x, y, -z])]
  }
  return { plan, belt, top, width, upper, side, over, ring }
}
type Shell = ReturnType<typeof shell>

/** Side windows between pillars, each in a dark rubber frame. */
function windows(m: Mesher, s: Shell, panes: [number, number][], from: Edge, sides?: number[]) {
  const rim = 0.075
  const high = (x: number) => s.top(x) - rim
  const [a, b] = [panes[0][0], panes[panes.length - 1][1]]
  if (!sides) onSides(m, s, a + 0.02, b - 0.02, (x) => from(x) - 0.012, (x) => Math.max(from(x), high(x) + 0.014), RUBBER, LAYER.plain, 0.003)
  for (const [x0, x1] of panes) onSides(m, s, x0, x1, from, (x) => Math.max(from(x) + 0.002, high(x)), GLASS, LAYER.gloss, 0.006, sides)
}
/** Bumpers, grille, lamps and number plates. */
function ends(m: Mesher, s: Shell, o: { lamp: number; high: number; tailLamp: number; tailHigh: number; bumper: number; black: boolean; grille: number }) {
  const w = s.plan.wide, low = s.plan.low, bumper = o.black ? TRIM : PAINT, layer = o.black ? LAYER.stucco : LAYER.gloss
  for (const end of [1, -1] as const) {
    onEnd(m, s, end, -w * 0.985, w * 0.985, low - 0.02, o.bumper, bumper, layer, 0.035, false)
    // The top of the bumper, back to the body.
    sheet(m, 28, 1, (u, v) => {
      const z = (u * 2 - 1) * w * 0.985, bend = Math.min(0.999, Math.abs(z) / w) ** ROUND, tip = end > 0 ? s.plan.nose : s.plan.tail
      return [tip - end * DEEP * bend + end * (0.035 - v * 0.06), o.bumper + v * 0.012, z]
    }, bumper, layer, end < 0)
    onEnd(m, s, end, -0.27, 0.27, end > 0 ? o.bumper - 0.16 : o.bumper + 0.09, end > 0 ? o.bumper - 0.05 : o.bumper + 0.2, PLATE, LAYER.plain, end > 0 ? 0.046 : 0.012, false)
  }
  // Air intake and fog lamps low in the front bumper, and a strip of black under the back one.
  onEnd(m, s, 1, -0.5, 0.5, low + 0.03, o.bumper - 0.18, RUBBER, LAYER.plain, 0.039, false)
  onEnd(m, s, 1, 0.6, 0.74, low + 0.08, low + 0.17, LENS, LAYER.gloss, 0.041)
  onEnd(m, s, -1, -0.6, 0.6, low - 0.01, low + 0.07, RUBBER, LAYER.plain, 0.039, false)
  // Grille with bright bars.
  onEnd(m, s, 1, -0.43, 0.43, o.lamp + 0.015, o.lamp + o.grille, RUBBER, LAYER.plain, 0.005, false)
  for (let k = 0; k < 3; k++) { const y = o.lamp + 0.03 + ((o.grille - 0.05) * k) / 2; onEnd(m, s, 1, -0.42, 0.42, y, y + 0.012, CHROME, LAYER.metal, 0.012, false) }
  onEnd(m, s, 1, -0.045, 0.045, o.lamp + o.grille * 0.22, o.lamp + o.grille * 0.8, CHROME, LAYER.metal, 0.018, false)
  // Headlamps: dark housing, bright bowls, clear outer edge and an orange corner, wrapping round to the wing.
  onEnd(m, s, 1, 0.44, w * 0.975, o.lamp - 0.01, o.high + 0.01, RUBBER, LAYER.plain, 0.006)
  onEnd(m, s, 1, 0.46, w * 0.93, o.lamp, o.high, hex(0x59626a), LAYER.gloss, 0.01)
  for (const [z0, z1] of [[0.49, 0.585], [0.62, 0.71]]) onEnd(m, s, 1, z0, z1, o.lamp + 0.022, o.high - 0.02, LENS, LAYER.gloss, 0.015)
  onEnd(m, s, 1, w * 0.93, w * 0.97, o.lamp + 0.01, o.high - 0.01, AMBER, LAYER.gloss, 0.011)
  onEnd(m, s, -1, w * 0.62, w * 0.985, o.tailLamp - 0.01, o.tailHigh + 0.01, RUBBER, LAYER.plain, 0.005)
  onEnd(m, s, -1, w * 0.64, w * 0.98, o.tailLamp, o.tailHigh, RED, LAYER.gloss, 0.012)
  onEnd(m, s, -1, w * 0.66, w * 0.9, o.tailLamp + 0.02, o.tailLamp + (o.tailHigh - o.tailLamp) * 0.32, hex(0xdcd8d2), LAYER.gloss, 0.015)
}

/** Wheel hollows with a dark lip round each arch. */
function hollows(m: Mesher, s: Shell, shape: CarShape, turning: boolean) {
  const { front, back, out, r } = axlesOf(shape), wide = r + 0.05
  for (const x of [front, back]) for (const k of [-1, 1]) {
    arch(m, x, out * k, r)
    if (!turning) wheel(m, x, out * k, r)
    sheet(m, 16, 1, (u, v) => { const a = u * Math.PI, d = wide + v * 0.028, px = x + Math.cos(a) * d, y = r + Math.sin(a) * d; return [px, y, (s.side(px, y) + 0.004) * k] }, shape === 'suv' ? TRIM : PAINT, shape === 'suv' ? LAYER.stucco : LAYER.gloss, k < 0)
  }
}

export function fineCar(shape: CarShape, moving: boolean): BufferGeometry {
  const m = new Mesher(), s = shell(shape), up = shape === 'suv' ? 0.22 : 0, { cabin: [fore, aft] } = s.plan, boot = shape === 'sedan'
  skin(m, s, axlesOf(shape))
  hollows(m, s, shape, moving)
  const line = (x: number) => s.belt(x) + 0.02, mid = -0.42
  windows(m, s, boot ? [[0.62, mid + 0.04], [mid - 0.04, -1.2], [-1.24, -1.42]] : [[0.62, mid + 0.04], [mid - 0.04, -1.16], [-1.24, shape === 'suv' ? -1.72 : -1.56]], line)
  // Windscreen and back window, in their black borders.
  const peak = shape === 'suv' ? 0.12 : boot ? 0.03 : 0.08, rear = boot ? [-1.14, aft + 0.05] : shape === 'suv' ? [-1.65, aft + 0.03] : [-1.42, aft + 0.06]
  onTop(m, s, fore - 0.05, peak, 0.94, RUBBER, LAYER.gloss, 0.003)
  onTop(m, s, fore - 0.1, peak + 0.05, 0.89, GLASS, LAYER.gloss, 0.007)
  onTop(m, s, rear[0], rear[1], 0.92, RUBBER, LAYER.gloss, 0.003)
  onTop(m, s, rear[0] - 0.03, rear[1] + 0.03, 0.86, GLASS, LAYER.gloss, 0.007)
  // Wipers rest at the foot of the windscreen.
  for (const z of [0.12, -0.42]) m.box([fore - 0.13, s.over(fore - 0.13, 0) + 0.012, z], [-0.25, 0.97], [0.5, 0.014, 0.014], RUBBER, 'fblrt')
  ends(m, s, shape === 'suv' ? { lamp: 0.72, high: 0.88, tailLamp: 0.86, tailHigh: 1.08, bumper: 0.62, black: false, grille: 0.17 } : { lamp: 0.52, high: 0.655, tailLamp: 0.68, tailHigh: boot ? 0.84 : 0.88, bumper: 0.47, black: false, grille: 0.11 })
  // Doors.
  const sill = s.plan.low + 0.1, y = (x: number) => line(x) - 0.015
  seam(m, s, 0.8, sill, y(0.8)); seam(m, s, mid, sill, y(mid)); seam(m, s, -1.2, 0.68 + up, y(-1.2))
  onSides(m, s, 0.8, -0.86, () => sill - 0.006, () => sill + 0.003, RUBBER, LAYER.plain, 0.0025)
  handle(m, s, -0.2, 0.79 + up); handle(m, s, -1.0, 0.81 + up)
  // The line of the bonnet, and of the boot lid.
  onTop(m, s, 1.62, 1.61, 0.86, RUBBER, LAYER.plain, 0.0025)
  mirror(m, s, 0.56, line(0.56) + 0.02, 1, PAINT)
  if (shape === 'suv') for (const k of [1, -1]) m.box([-0.7, s.top(-0.7) + 0.02, 0.56 * k], AXIS, [1.5, 0.035, 0.03], TRIM, 'fblrtu', LAYER.metal)
  m.box([-1.0, s.top(-1.0) + 0.01, 0], [0.8, 0], [0.02, 0.2, 0.008], RUBBER, 'fblrt')
  return m.build()
}
