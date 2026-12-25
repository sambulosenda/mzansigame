/** Cars and minibus taxis with rounded bodies, set-in windows and shaped lamps, for the high-quality look. Same sizes and axles as the light ones. */
import type { BufferGeometry } from 'three'
import type { Pt } from '../shared/geometry'
import { DOORWAY, arch, axlesOf, cabin, loft, wheel } from '../city/loft'
import type { CarShape } from '../city/loft'
import { Mesher, hex } from '../city/mesher'
import type { Rgb, V3 } from '../city/mesher'
import { LAYER } from '../city/surfaces'

const AXIS: Pt = [1, 0], PAINT: Rgb = [1, 1, 1], GLASS = hex(0x0b0f12), RUBBER = hex(0x101112), TRIM = hex(0x1c1e20), CHROME = hex(0xc3c7ca), LENS = hex(0xe9eef1), RED = hex(0x8c0f12), AMBER = hex(0xd07a18), PLATE = hex(0xecebe2), YELLOW = hex(0xe8ae12)

type Curve = Pt[]
/** Height along a line of points, rounded off where it bends. */
function smooth(points: Curve) {
  const at = (x: number) => {
    let i = 0
    while (i < points.length - 2 && x < points[i + 1][0]) i++
    const [a, b] = [points[i], points[i + 1]], t = Math.min(1, Math.max(0, (a[0] - x) / (a[0] - b[0])))
    return a[1] + (b[1] - a[1]) * t
  }
  return (x: number, soft = 0.07) => { let s = 0; for (let k = -3; k <= 3; k++) s += at(x + (k / 3) * soft) * (4 - Math.abs(k)); return s / 16 }
}

type Plan = {
  nose: number; tail: number; wide: number
  /** Heights from nose to tail: underside, shoulder line below the windows, and the middle of bonnet, glass and roof. */
  low: number; belt: Curve; top: Curve
  /** Half the width of the roof, and where bonnet and boot give way to the cabin. */
  roof: number; cabin: [number, number]
}
/** How round the front and back are, seen from above. */
const DEEP = 0.34, ROUND = 4.2
export const corner = (z: number, wide: number) => DEEP * Math.min(1, Math.abs(z) / wide) ** ROUND

const PLANS: Record<CarShape | 'taxi', Plan> = {
  hatch: { nose: 2.0, tail: -1.95, wide: 0.86, low: 0.2, belt: [[2.0, 0.62], [1.5, 0.78], [0.9, 0.87], [-1.3, 0.96], [-1.95, 0.94]], top: [[2.0, 0.7], [1.75, 0.8], [1.0, 0.95], [0.86, 0.985], [0.1, 1.4], [-0.35, 1.47], [-0.9, 1.46], [-1.38, 1.39], [-1.82, 1.0], [-1.95, 0.92]], roof: 0.6, cabin: [0.9, -1.82] },
  sedan: { nose: 2.0, tail: -2.25, wide: 0.86, low: 0.2, belt: [[2.0, 0.6], [1.5, 0.76], [0.9, 0.86], [-1.4, 0.94], [-2.25, 0.9]], top: [[2.0, 0.68], [1.75, 0.78], [1.0, 0.93], [0.86, 0.965], [0.0, 1.38], [-0.4, 1.445], [-0.85, 1.43], [-1.1, 1.38], [-1.72, 1.03], [-2.15, 1.0], [-2.25, 0.93]], roof: 0.59, cabin: [0.9, -1.72] },
  suv: { nose: 2.0, tail: -1.95, wide: 0.87, low: 0.38, belt: [[2.0, 0.86], [1.5, 0.98], [0.9, 1.06], [-1.95, 1.12]], top: [[2.0, 0.95], [1.8, 1.03], [1.0, 1.12], [0.88, 1.15], [0.2, 1.62], [-0.2, 1.71], [-1.0, 1.72], [-1.6, 1.68], [-1.88, 1.18], [-1.95, 1.08]], roof: 0.64, cabin: [0.92, -1.88] },
  taxi: { nose: 2.68, tail: -2.68, wide: 0.945, low: 0.3, belt: [[2.68, 0.98], [2.3, 1.12], [1.9, 1.2], [-2.68, 1.2]], top: [[2.68, 1.05], [2.45, 1.18], [2.2, 1.3], [2.12, 1.36], [1.45, 1.98], [1.1, 2.1], [0.4, 2.13], [-2.2, 2.13], [-2.5, 2.08], [-2.68, 1.85]], roof: 0.79, cabin: [2.16, -2.6] },
}

export function shell(shape: CarShape | 'taxi') {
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

/** The painted skin. `cut` leaves out patches, for the taxi's doorway. */
function skin(m: Mesher, s: Shell, shape: CarShape | 'taxi', cut?: (x: number, y: number, left: boolean) => boolean) {
  const { front, back, r } = axlesOf(shape), { nose, tail } = s.plan, wide = r + 0.05, xs = new Set<number>()
  for (const k of [0, 0.002, 0.012, 0.035, 0.08, 0.15, 0.24, 0.34]) { xs.add(nose - k); xs.add(tail + k) }
  for (let x = nose - 0.42; x > tail + 0.36; x -= 0.1) xs.add(x)
  for (const at of [front, back]) for (let k = 0; k <= 16; k++) xs.add(at + Math.cos((k / 16) * Math.PI) * wide)
  if (cut) { xs.add(DOORWAY.front); xs.add(DOORWAY.back) }
  const list = [...xs].sort((a, b) => b - a).filter((x, i, all) => i === 0 || all[i - 1] - x > 0.0015)
  const rings = list.map((x) => {
    const at = [front, back].find((a) => Math.abs(x - a) <= wide + 1e-6)
    return s.ring(x, at === undefined ? s.plan.low : Math.max(s.plan.low, r + Math.sqrt(Math.max(0, wide ** 2 - (x - at) ** 2))))
  })
  const last = rings[0].length - 1
  loft(m, rings, (i, j) => {
    const left = j >= last / 2, a = rings[i][j], b = rings[i + 1][Math.min(last, j + 1)]
    if (cut?.((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, left)) return null
    return j === 0 || j === last - 1 ? { colour: TRIM } : { colour: PAINT, layer: LAYER.gloss }
  }, false)
}

/** A sheet laid on the body: `at(u, v)` gives its place, with u running back along the car or across it. */
function sheet(m: Mesher, nu: number, nv: number, at: (u: number, v: number) => V3, colour: Rgb, layer: number, flip: boolean) {
  const rings = Array.from({ length: nu + 1 }, (_, i) => Array.from({ length: nv + 1 }, (_, j) => at(i / nu, flip ? 1 - j / nv : j / nv)))
  loft(m, rings, () => ({ colour, layer }), false)
}

type Edge = (x: number) => number
/** Something laid on both sides between two lines, `out` proud of the paint. */
function onSides(m: Mesher, s: Shell, x0: number, x1: number, low: Edge, high: Edge, colour: Rgb, layer: number, out: number, sides: number[] = [1, -1], cols = Math.max(1, Math.ceil(Math.abs(x0 - x1) / 0.09))) {
  for (const k of sides) sheet(m, cols, 5, (u, v) => { const x = x0 + (x1 - x0) * u, a = low(x), y = a + Math.max(0.001, high(x) - a) * v; return [x, y, (s.side(x, y) + out) * k] }, colour, layer, k < 0)
}
/** Something laid across the bonnet, windscreen or roof. */
function onTop(m: Mesher, s: Shell, x0: number, x1: number, half: number, colour: Rgb, layer: number, out: number) {
  sheet(m, 8, 12, (u, v) => { const x = x0 + (x1 - x0) * u, z = 1 - v * 2; return [x + out * 0.6 * Math.sign(x0 + x1 - 2 * s.plan.cabin[1] - 1), s.over(x, z * half) + out, z * half * s.upper(x)] }, colour, layer, false)
}
/** A strip that follows the rounded front or back, between two heights and from `z0` to `z1` out from the middle. */
function onEnd(m: Mesher, s: Shell, end: 1 | -1, z0: number, z1: number, y0: number, y1: number, colour: Rgb, layer: number, out: number, both = true) {
  const { nose, tail, wide } = s.plan, tip = end > 0 ? nose : tail
  for (const k of both ? [1, -1] : [1]) sheet(m, Math.max(2, Math.ceil(Math.abs(z1 - z0) / 0.06)), 3, (u, v) => {
    const z = z0 + (z1 - z0) * u, share = Math.min(0.999, Math.abs(z) / wide), bend = share ** ROUND
    const nx = 1 - bend * 0.45, nz = Math.sign(z) * Math.min(1, share ** (ROUND - 1) * 1.15), len = Math.hypot(nx, nz)
    return [tip - end * DEEP * bend + (end * out * nx) / len, y0 + (y1 - y0) * v, (z + (out * nz) / len) * k]
  }, colour, layer, end * k < 0)
}

/** Side windows between pillars, each in a dark rubber frame. */
function windows(m: Mesher, s: Shell, panes: [number, number][], from: Edge, sides?: number[]) {
  const rim = 0.075
  const high = (x: number) => s.top(x) - rim
  const [a, b] = [panes[0][0], panes[panes.length - 1][1]]
  if (!sides) onSides(m, s, a + 0.02, b - 0.02, (x) => from(x) - 0.012, (x) => Math.max(from(x), high(x) + 0.014), RUBBER, LAYER.plain, 0.003)
  for (const [x0, x1] of panes) onSides(m, s, x0, x1, from, (x) => Math.max(from(x) + 0.002, high(x)), GLASS, LAYER.gloss, 0.006, sides)
}
const seam = (m: Mesher, s: Shell, x: number, y0: number, y1: number, sides?: number[]) => onSides(m, s, x + 0.005, x - 0.005, () => y0, () => y1, RUBBER, LAYER.plain, 0.0025, sides, 1)
const handle = (m: Mesher, s: Shell, x: number, y: number, sides: number[] = [1, -1]) => { for (const k of sides) m.box([x, y, (s.side(x, y) + 0.014) * k], AXIS, [0.17, 0.024, 0.022], PAINT, 'fblrtu', LAYER.gloss) }

/** The mirror on a door: a rounded shell on a stalk, with its glass facing back. */
function mirror(m: Mesher, s: Shell, x: number, y: number, size: number, colour: Rgb) {
  for (const k of [1, -1]) {
    const z = s.side(x, y)
    m.box([x - 0.02, y - 0.01, (z + 0.03) * k], AXIS, [0.06, 0.03, 0.1], RUBBER, 'fblrtu')
    const rings = [[0.075, 0.3], [0.05, 0.82], [0, 1], [-0.045, 1]].map(([dx, r]) => Array.from({ length: 12 }, (_, i): V3 => {
      const a = (-i / 12) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), q = (v: number) => Math.sign(v) * Math.abs(v) ** 0.6
      return [x + dx, y + 0.07 * size + q(c) * 0.075 * size * r, (z + 0.12 * size) * k + q(d) * 0.1 * size * r]
    }))
    loft(m, rings.reverse(), () => ({ colour, layer: LAYER.gloss }))
    const last = rings[0], c: V3 = [x - 0.046, y + 0.07 * size, (z + 0.12 * size) * k]
    last.forEach((p, i) => m.face(c, last[(i + 1) % 12], p, hex(0x3a4146), LAYER.gloss))
  }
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
function hollows(m: Mesher, s: Shell, shape: CarShape | 'taxi', turning: boolean) {
  const { front, back, out, r } = axlesOf(shape), wide = r + 0.05
  for (const x of [front, back]) for (const k of [-1, 1]) {
    arch(m, x, out * k, r)
    if (!turning) wheel(m, x, out * k, r)
    sheet(m, 16, 1, (u, v) => { const a = u * Math.PI, d = wide + v * 0.028, px = x + Math.cos(a) * d, y = r + Math.sin(a) * d; return [px, y, (s.side(px, y) + 0.004) * k] }, shape === 'suv' ? TRIM : PAINT, shape === 'suv' ? LAYER.stucco : LAYER.gloss, k < 0)
  }
}

export function fineCar(shape: CarShape, moving: boolean): BufferGeometry {
  const m = new Mesher(), s = shell(shape), up = shape === 'suv' ? 0.22 : 0, { cabin: [fore, aft] } = s.plan, boot = shape === 'sedan'
  skin(m, s, shape)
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

const inDoor = (x: number, y: number) => x < DOORWAY.front && x > DOORWAY.back && y > 0.36 && y < 2.03

export function fineTaxi(empty = false): BufferGeometry {
  const m = new Mesher(), s = shell('taxi'), line = () => 1.25
  skin(m, s, 'taxi', (x, y, left) => left && inDoor(x, y))
  hollows(m, s, 'taxi', true)
  windows(m, s, [[1.62, 0.5], [-0.8, -1.72], [-1.8, -2.5]], line, [-1])
  windows(m, s, [[1.62, 0.5], [0.38, -0.7], [-0.8, -1.72], [-1.8, -2.5]], line, [1])
  // The yellow stripe every taxi wears, broken by the open door.
  for (const [x0, x1, sides] of [[2.35, DOORWAY.front, [1, -1]], [DOORWAY.front, DOORWAY.back, [1]], [DOORWAY.back, -2.6, [1, -1]]] as const) onSides(m, s, x0, x1, () => 0.98, () => 1.1, YELLOW, LAYER.gloss, 0.004, [...sides])
  onEnd(m, s, -1, -0.93, 0.93, 0.98, 1.1, YELLOW, LAYER.gloss, 0.004, false)
  onTop(m, s, 2.14, 1.42, 0.95, RUBBER, LAYER.gloss, 0.003)
  onTop(m, s, 2.09, 1.47, 0.9, GLASS, LAYER.gloss, 0.007)
  // The back is nearly upright: one big window over the tailgate.
  onEnd(m, s, -1, -0.8, 0.8, 1.2, 1.8, RUBBER, LAYER.plain, 0.006, false)
  onEnd(m, s, -1, -0.76, 0.76, 1.24, 1.76, GLASS, LAYER.gloss, 0.01, false)
  for (const z of [0.2, -0.5]) m.box([2.08, s.over(2.08, 0) + 0.012, z], [-0.25, 0.97], [0.62, 0.016, 0.016], RUBBER, 'fblrt')
  ends(m, s, { lamp: 0.68, high: 0.86, tailLamp: 0.72, tailHigh: 0.95, bumper: 0.6, black: true, grille: 0.16 })
  seam(m, s, 1.55, 0.45, 1.23); seam(m, s, 0.42, 0.42, 1.96); seam(m, s, DOORWAY.back, 0.42, 1.96, [1])
  onSides(m, s, -0.8, -2.2, () => 0.925, () => 0.945, hex(0x8d9194), LAYER.metal, 0.008, [-1])
  handle(m, s, 0.66, 0.9)
  mirror(m, s, 1.62, 1.24, 1.5, RUBBER)
  // Luggage rails and rain gutters.
  for (const k of [1, -1]) m.box([-0.6, 2.075, 0.79 * k], AXIS, [3.5, 0.02, 0.025], PAINT, 'fblrtu', LAYER.gloss)
  if (!empty) cabin(m)
  return m.build()
}

export function fineTaxiDoor(): BufferGeometry {
  const m = new Mesher(), s = shell('taxi'), { front, back } = DOORWAY, a = front - 0.008, b = back + 0.008
  onSides(m, s, a, b, () => 0.36, () => 2.045, PAINT, LAYER.gloss, 0.001, [-1])
  onSides(m, s, a, b, () => 0.98, () => 1.1, YELLOW, LAYER.gloss, 0.004, [-1])
  onSides(m, s, a - 0.05, b + 0.05, () => 1.235, () => 1.99, RUBBER, LAYER.plain, 0.004, [-1])
  onSides(m, s, a - 0.09, b + 0.09, () => 1.27, () => 1.95, GLASS, LAYER.gloss, 0.008, [-1])
  handle(m, s, 0.2, 0.9, [-1])
  // The lining, seen when it is open.
  sheet(m, 4, 5, (u, v) => { const x = a + (b - a) * u, y = 0.36 + 1.64 * v; return [x, y, -(s.side(x, y) - 0.03)] }, hex(0x6f7072), LAYER.plain, false)
  for (const x of [a, b]) sheet(m, 1, 5, (u, v) => { const y = 0.36 + 1.64 * v; return [x, y, -(s.side(x, y) - 0.03 * u)] }, RUBBER, LAYER.plain, x === a)
  return m.build()
}
