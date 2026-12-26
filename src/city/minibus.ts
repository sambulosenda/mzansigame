/**
 * The minibus taxi: a long 16-seater with a high roof, facing +x, driver on the right. Its size is the real one's: 5.38 m long, 1.88 m wide,
 * 2.285 m high, with 3.11 m between the axles. Computers get more shapes from the same outline.
 */
import { DOORWAY, TAXI_FLOOR } from './cab'
import { finish } from './finish'
import { OWN, STICKERS } from './livery'
import { arch, axlesOf, loft } from './loft'
import { Mesher, hex } from './mesher'
import type { Rgb, V3 } from './mesher'
import { endAt, handle, mirror, onEnd, onSides, onTop, printed, rounding, sheet, skin, smooth } from './panels'
import type { Panel } from './panels'
import { LAYER } from './surfaces'
import type { Pt } from '../shared/geometry'

const AXIS: Pt = [1, 0], PAINT: Rgb = [1, 1, 1], GLASS = hex(0x0b0f12), RUBBER = hex(0x101112), TRIM = hex(0x1c1e20), CHROME = hex(0xc3c7ca), LENS = hex(0xe9eef1), RED = hex(0x8c0f12), AMBER = hex(0xd07a18), YELLOW = hex(0xf0a818)
const { gloss: GLOSS, plain: PLAIN } = LAYER

/** Heights of the glass, of the gutter where the roof starts to curve in, and of the yellow tape under the windows. */
const SILL = 1.2, HEAD = 1.86, GUTTER = 1.97, TAPE: Pt = [1.085, 1.14]
/** The top and bottom of the sliding door. */
const DOOR: Pt = [0.36, 1.985]
const PLAN = { nose: 2.69, tail: -2.69, wide: 0.94, low: 0.3, cabin: [2.2, -2.6] as Pt, deep: [0.36, 0.17] as Pt, step: 0.17 }
/** How sharply the corners turn, the same as for the sheets laid on them. */
const ROUND = 4.2

function shell(fine: boolean, far = false): Panel & { top: (x: number) => number } {
  const { nose, tail, wide, low, deep } = PLAN
  const belt = smooth([[2.69, 0.88], [2.5, 1.0], [2.25, 1.12], [1.95, 1.17], [-2.69, 1.17]])
  const top = smooth([[2.69, 0.97], [2.63, 1.03], [2.34, 1.26], [2.2, 1.335], [1.36, 2.0], [1.12, 2.14], [0.8, 2.235], [0.4, 2.27], [-1.8, 2.27], [-2.4, 2.255], [-2.58, 2.22], [-2.69, 2.12]])
  const width = (x: number) => wide * Math.min(1, (Math.max(0, x > 0 ? (nose - x) / deep[0] : (x - tail) / deep[1])) ** (1 / ROUND))
  /** The sides lean in a little above the shoulder. */
  const lean = (x: number, y: number) => width(x) * (0.957 - Math.max(0, y - belt(x)) * 0.088)
  const crown = (x: number) => Math.min(1, Math.max(0, (top(x) - GUTTER) / 0.28))
  const upper = (x: number) => { const k = crown(x); return lean(x, Math.min(GUTTER, Math.max(belt(x), top(x) - 0.04))) * (1 - 0.17 * k) }
  const over = (x: number, s: number) => top(x) + 0.013 - 0.046 * Math.abs(s) ** 3
  const side = (x: number, y: number) => {
    const b = belt(x), w = width(x)
    // Fullest just under the tape, tucked in at the sill, with a soft crease above the wheels.
    if (y <= b) { const t = Math.min(1, Math.max(0, (y - low) / (b - low))); return w * (0.945 + 0.055 * Math.sin(Math.min(1, t * 1.5) * 1.571) - 0.043 * Math.max(0, (t - 0.8) / 0.2) ** 2) }
    const edge = over(x, 1)
    if (y <= GUTTER || edge <= GUTTER) return lean(x, y)
    const q = Math.min(1, (y - GUTTER) / (edge - GUTTER)), l = lean(x, GUTTER)
    return l - (l - upper(x)) * (1 - Math.sqrt(Math.max(0, 1 - q * q)))
  }
  const below = fine ? [0.03, 0.069, 0.2, 0.36, 0.52, 0.68, 0.8, 0.9, 1] : far ? [0.069, 1] : [0.069, 0.4, 0.8, 1], above = fine ? [0.04, 0.22, 0.42, 0.62, 0.757, 0.84, 0.91, 0.965, 1] : [0.38, 0.757, 0.92, 1], across = fine ? [0.86, 0.62, 0.32, 0] : [0.6, 0]
  const ring = (x: number, under: number): V3[] => {
    const b = Math.max(under + 0.05, belt(x)), edge = Math.max(b + 0.004, over(x, 1)), u = upper(x), half: [number, number][] = [[under, side(x, under) - 0.05]]
    for (const k of below) { const y = under + (b - under) * k; half.push([y, side(x, y)]) }
    for (const k of above) { const y = b + (edge - b) * k; half.push([y, side(x, y)]) }
    for (const s of across) half.push([Math.max(edge, over(x, s)) + (1 - s) * 0.0005, u * s])
    return [...half.map(([y, z]): V3 => [x, y, z]), ...half.slice(0, -1).reverse().map(([y, z]): V3 => [x, y, -z])]
  }
  return { plan: PLAN, side, upper, over, ring, top }
}

type Side = 1 | -1
/** A pane in the side with rounded corners, from `x0` back to `x1`. */
function pane(m: Mesher, s: Panel, k: Side, x0: number, x1: number, low: (x: number) => number, high: (x: number) => number, r: number, fine: boolean, colour = GLASS, layer: number = GLOSS, out = fine ? 0.006 : 0.012) {
  const turns = fine ? [0, 0.04, 0.15, 0.36, 0.65, 1] : [0, 0.3, 1], step = fine ? 0.3 : 0.9, n = Math.max(1, Math.ceil((x0 - x1 - 2 * r) / step))
  const xs = [...turns.map((t) => x0 - t * r), ...Array.from({ length: n - 1 }, (_, i) => x0 - r - ((x0 - x1 - 2 * r) * (i + 1)) / n), ...turns.slice().reverse().map((t) => x1 + t * r)]
  sheet(m, xs.length - 1, fine ? 4 : 2, (u, v) => {
    const x = xs[Math.round(u * (xs.length - 1))], cut = rounding(x, x1, x0, r), a = low(x) + cut, y = a + Math.max(0.002, high(x) - cut - a) * v
    return [x, y, (s.side(x, y) + out) * k]
  }, colour, layer, k < 0)
}
/** A line down the side, for the gaps round doors and between panes. */
const gap = (m: Mesher, s: Panel, x: number, y0: number, y1: number, sides: Side[], fine: boolean, out = fine ? 0.0045 : 0.012, colour = RUBBER, wide = 0.01) =>
  onSides(m, s, x + wide / 2, x - wide / 2, () => y0, () => y1, colour, PLAIN, out, sides, 1, fine ? 12 : 3)
/** Lettering on the side. It always reads from left to right, whichever side it is on. */
function sideText(m: Mesher, s: Panel, k: Side, front: number, back: number, low: number, high: number, area: readonly number[], out: number) {
  const [l, b, r, t] = area
  printed(m, 1, 1, (u, v) => { const x = front + (back - front) * u, y = low + (high - low) * v; return [x, y, (s.side(x, y) + out) * k] }, k > 0 ? [r, b, l, t] : area, k < 0)
}
/** Lettering on the front or back. */
function endText(m: Mesher, s: Panel, end: Side, z0: number, z1: number, low: number, high: number, area: readonly number[], out: number, cols = 1) {
  printed(m, cols, 1, (u, v) => endAt(s, end, z0 + (z1 - z0) * u, low + (high - low) * v, out), end > 0 ? [area[2], area[1], area[0], area[3]] : area, end < 0)
}

/** Where the flag's ribbon starts, on the front doors, and where its tails end. */
const RIBBON: Pt = [2.26, -0.24], HIGH: Pt = [0.83, 1.03]
/** The part of the ribbon between two places along the side. */
function ribbon(m: Mesher, s: Panel, k: Side, x0: number, x1: number, out: number, fine: boolean) {
  const at = (x: number) => (RIBBON[0] - x) / (RIBBON[0] - RIBBON[1]), [, b, , t] = STICKERS.ribbon
  printed(m, Math.max(1, Math.ceil((x0 - x1) / (fine ? 0.2 : 0.5))), fine ? 2 : 1, (u, v) => { const x = x0 + (x1 - x0) * u, y = HIGH[0] + (HIGH[1] - HIGH[0]) * v; return [x, y, (s.side(x, y) + out) * k] }, [at(x0), b, at(x1), t], k < 0)
}
/** A length of yellow reflecting tape along the side. */
function tape(m: Mesher, s: Panel, k: Side, x0: number, x1: number, out = 0.004) {
  const [l, b, r, t] = STICKERS.tape
  printed(m, Math.max(1, Math.ceil((x0 - x1) / 0.7)), 1, (u, v) => { const x = x0 + (x1 - x0) * u, y = TAPE[0] + (TAPE[1] - TAPE[0]) * v; return [x, y, (s.side(x, y) + out) * k] }, [l, b, l + (r - l) * Math.min(1, (x0 - x1) / 1.4), t], k < 0)
}

const inDoorway = (x: number, y: number) => x < DOORWAY.front && x > DOORWAY.back && y > DOOR[0] - 0.01 && y < DOOR[1]
/** The dark band of windows behind the front doors, on the right, and behind the sliding door, on the left. */
const BAND: Pt = [0.27, -2.47], AFTER: Pt = [-0.8, -2.47], IN_DOOR: Pt = [DOORWAY.front - 0.07, DOORWAY.back + 0.07]

/** The sliding pane in a window: a black frame round a gap that shows the glass behind it. */
function slider(m: Mesher, s: Panel, k: Side, x0: number, x1: number, fine: boolean) {
  const bar = (a: number, b: number, low: number, high: number) => onSides(m, s, a, b, () => low, () => high, RUBBER, LAYER.stucco, fine ? 0.013 : 0.019, [k], 1, 1)
  bar(x0, x1, SILL + 0.035, SILL + 0.07); bar(x0, x1, HEAD - 0.09, HEAD - 0.06)
  for (const x of fine ? [x0, (x0 + x1) / 2, x1] : [x0, x1]) bar(x + 0.014, x - 0.014, SILL + 0.035, HEAD - 0.06)
}

/**
 * The taxi without its wheels and sliding door. Taxis that can be ridden keep what is inside them apart.
 * `far` is for taxis down the road: the phones' shape, without what is too small to see from there.
 */
export function taxiGeometry(empty = false, fine = !!finish.parts, far = false) {
  if (far) fine = false
  const m = new Mesher(), s = shell(fine, far), { front, back } = DOORWAY, axles = axlesOf('taxi'), all: Side[] = [1, -1]
  skin(m, s, axles, !fine, fine ? [front, back] : [front, back, 2.02, 2.16, 2.3], (x, y, left) => left && inDoorway(x, y), far)
  for (const x of [axles.front, axles.back]) for (const k of all) {
    arch(m, x, axles.out * k, axles.r)
    // The pressed lip round each wheel.
    const wide = axles.r + 0.05
    if (fine) sheet(m, 14, 1, (u, v) => { const a = u * Math.PI, d = wide + v * 0.05, px = x + Math.cos(a) * d, y = axles.r + Math.sin(a) * d; return [px, y, (s.side(px, y) + 0.012 * (1 - v)) * k] }, PAINT, GLOSS, k < 0)
  }

  // The body narrows to a line at its very front and back, so each gets a flat middle.
  for (const end of all) { const tip = end > 0 ? PLAN.nose : PLAN.tail; onEnd(m, s, end, -0.46, 0.46, 0.3, (z) => s.over(tip, z / 0.46) + 0.006, PAINT, GLOSS, 0.002, false, [fine ? 0.12 : 0.23, 1]) }

  // Front doors: the sill dips below the other windows, and the glass follows the windscreen's slope.
  const sill = (x: number) => 1.175 - 0.022 * Math.min(1, Math.max(0, (0.9 - x) / -0.5)), roofline = (x: number) => Math.min(HEAD + 0.02, s.top(x) - 0.175)
  for (const k of all) {
    pane(m, s, k, 1.86, 0.5, (x) => sill(x) - 0.01, (x) => Math.max(sill(x), roofline(x) + 0.02), 0.05, fine, RUBBER, PLAIN, 0.003)
    pane(m, s, k, 1.83, 0.525, sill, (x) => Math.max(sill(x) + 0.004, roofline(x)), 0.05, fine)
    if (far) continue
    // The black corner the mirror stands on.
    onSides(m, s, 1.83, 1.6, sill, (x) => Math.max(sill(x) + 0.002, Math.min(roofline(x), sill(x) + 0.15)), RUBBER, PLAIN, fine ? 0.009 : 0.015, [k], fine ? 3 : 1, 1)
  }
  pane(m, s, 1, ...BAND, () => SILL, () => HEAD, 0.075, fine)
  pane(m, s, -1, ...AFTER, () => SILL, () => HEAD, 0.075, fine)
  if (!far) { slider(m, s, 1, -0.02, -0.4, fine); slider(m, s, 1, -1.55, -1.95, fine); slider(m, s, -1, -1.3, -1.7, fine) }
  if (!far) for (const x of fine ? [-0.66, -1.12, -2.02] : [-1.12]) gap(m, s, x, SILL + 0.01, HEAD - 0.01, x > AFTER[0] - 0.2 ? [1] : all, fine, fine ? 0.0075 : 0.0145, hex(0x32383c), 0.007)
  if (!far) sideText(m, s, 1, 0.18, -0.24 + 0.14, HEAD - 0.055, HEAD - 0.018, STICKERS.uitgang, fine ? 0.0085 : 0.0155)
  if (!far) sideText(m, s, 1, -0.7, -1.08, HEAD - 0.06, HEAD - 0.018, STICKERS.exit, fine ? 0.0085 : 0.0155)
  if (!far) sideText(m, s, -1, -0.88, -1.24, HEAD - 0.06, HEAD - 0.018, STICKERS.exit, fine ? 0.0085 : 0.0155)

  // Windscreen and back window.
  const [few, plenty]: [Pt, Pt] = [[3, 6], [7, 12]]
  onTop(m, s, 2.2, 1.375, 0.985, RUBBER, GLOSS, fine ? 0.004 : 0.016, fine ? plenty : few)
  onTop(m, s, 2.13, 1.43, 0.92, GLASS, GLOSS, fine ? 0.008 : 0.022, fine ? plenty : few)
  const edge = (grow: number, r: number) => { const w = 0.775 + grow; return { w, low: (z: number) => SILL + 0.02 - grow + rounding(z, -w, w, r), high: (z: number) => HEAD + 0.02 + grow - rounding(z, -w, w, r) } }
  const rear = edge(0.02, 0.1), glass = edge(0, 0.09), grid: Pt = [fine ? 0.05 : 0.2, fine ? 3 : 1], thin: Pt = [fine ? 0.08 : 0.25, 1]
  if (fine) onEnd(m, s, -1, -rear.w, rear.w, rear.low, rear.high, RUBBER, PLAIN, 0.004, false, grid)
  onEnd(m, s, -1, -glass.w, glass.w, glass.low, glass.high, GLASS, GLOSS, 0.008, false, grid)
  if (!far) for (const z of [0.12, -0.55]) m.box([2.06, s.over(2.06, 0) + 0.012, z], [-0.3, 0.95], [0.62, 0.016, 0.016], RUBBER, 'fblrt')
  if (fine) m.box([-2.706, SILL + 0.06, -0.12], [0, 1], [0.46, 0.014, 0.012], RUBBER, 'fblrtu')

  // Tape and ribbon, broken by the gaps round the doors and by the open doorway.
  for (const k of all) {
    tape(m, s, k, 1.98, 0.5); tape(m, s, k, 0.4, front)
    if (k > 0) tape(m, s, k, front, -1.0)
    tape(m, s, k, k > 0 ? -1.02 : back - 0.02, -2.46)
    ribbon(m, s, k, RIBBON[0], front, fine ? 0.003 : 0.014, fine)
    if (k > 0) ribbon(m, s, k, front, RIBBON[1], fine ? 0.003 : 0.014, fine)
    if (!far) sideText(m, s, k, 2.24, 2.06, 0.6, 0.74, STICKERS.permit, 0.004)
  }
  endText(m, s, -1, -0.74, 0.74, 0.985, 1.17, STICKERS.braid, 0.006, 8)
  endText(m, s, -1, -0.82, 0.82, 0.6, 0.655, STICKERS.tape, 0.006, 8)

  // Back: lamps down the corners, a black handle over the plate, the brake lamp above the glass, and the bumper with its step.
  const lamp = (z: number) => 0.004 + 0.05 * Math.max(0, (0.845 - z) / 0.065)
  onEnd(m, s, -1, 0.785, 0.937, (z) => 0.58 + lamp(z), (z) => 1.15 - lamp(z), RED, GLOSS, 0.014, true, [fine ? 0.025 : 0.08, fine ? 3 : 1])
  onEnd(m, s, -1, 0.8, 0.932, 0.625, 0.79, hex(0xc9b9b4), GLOSS, 0.018, true, [fine ? 0.033 : 0.08, 1])
  onEnd(m, s, -1, 0.8, 0.932, 0.7, 0.718, RED, GLOSS, 0.02, true, [fine ? 0.033 : 0.08, 1])
  onEnd(m, s, -1, -0.34, 0.34, 0.9, 0.95, TRIM, GLOSS, 0.028, false, [0.35, 1])
  if (fine) { m.box([-2.704, 0.95, 0], AXIS, [0.028, 0.004, 0.68], TRIM, 'tlfb'); m.box([-2.704, 0.896, 0], AXIS, [0.028, 0.004, 0.68], TRIM, 'ulfb') }
  endText(m, s, -1, -0.25, 0.25, 0.77, 0.88, OWN.plate, 0.012)
  endText(m, s, -1, 0.52, 0.7, 0.7, 0.88, STICKERS.hundred, 0.006)
  endText(m, s, -1, -0.72, -0.58, 0.7, 0.84, STICKERS.union, 0.006)
  endText(m, s, -1, -0.42, 0.42, SILL + 0.09, SILL + 0.27, OWN.slogan, 0.013, fine ? 4 : 2)
  // The owner's name, over the brake lamp.
  endText(m, s, -1, -0.38, 0.38, 1.97, 2.1, OWN.owner, 0.008, fine ? 4 : 2)
  m.box([-2.7, 1.925, 0], AXIS, [0.05, 0.035, 0.2], RED, 'lfbtu', GLOSS)
  onEnd(m, s, -1, -0.925, 0.925, 0.34, 0.57, TRIM, LAYER.stucco, 0.05, false, grid)
  sheet(m, fine ? 20 : 8, 1, (u, v) => { const z = (u * 2 - 1) * 0.925, [x, , w] = endAt(s, -1, z, 0.57, 0.05 - v * 0.07); return [x, 0.57 + v * 0.006, w] }, TRIM, LAYER.stucco, true)
  if (fine) {
    // Pipe step and tow ball.
    for (const y of [0.42, 0.52]) tube(m, [-2.81, y, -0.72], [-2.81, y, 0.72], 0.026)
    for (const z of [-0.72, 0.72, -0.3, 0.3]) { tube(m, [-2.81, 0.42, z], [-2.81, 0.52, z], 0.022); tube(m, [-2.72, 0.47, z], [-2.81, 0.47, z], 0.022) }
    tube(m, [-2.8, 0.5, 0], [-2.8, 0.62, 0], 0.024, CHROME)
  }

  // Front: big clear lamps on the corners, a silver panel with two dark slots between them, and a black bumper that climbs to the lamps.
  const upTo = (z: number) => 0.94 + 0.02 * Math.min(1, Math.max(0, (z - 0.5) / 0.4)), SILVER = hex(0x8f9599)
  onEnd(m, s, 1, 0.468, 0.936, 0.718, (z) => upTo(z) + 0.008, RUBBER, PLAIN, 0.004, true, grid)
  onEnd(m, s, 1, 0.478, 0.93, 0.727, upTo, hex(0xaeb8bd), GLOSS, 0.01, true, grid)
  if (fine) for (const [z0, z1] of [[0.52, 0.665], [0.7, 0.81]]) onEnd(m, s, 1, z0, z1, 0.755, 0.905, hex(0x6a747a), GLOSS, 0.013, true, thin)
  onEnd(m, s, 1, 0.54, 0.645, 0.775, 0.885, LENS, GLOSS, 0.016, true, thin)
  onEnd(m, s, 1, 0.72, 0.79, 0.785, 0.88, LENS, GLOSS, 0.016, true, thin)
  onEnd(m, s, 1, 0.885, 0.928, 0.78, 0.94, AMBER, GLOSS, 0.014, true, thin)
  const taper = (z: number) => 0.64 + 0.09 * Math.max(0, (Math.abs(z) - 0.36) / 0.1)
  onEnd(m, s, 1, -0.462, 0.462, taper, 0.905, SILVER, GLOSS, 0.022, false, thin)
  onEnd(m, s, 1, -0.462, 0.462, 0.905, 0.945, RUBBER, PLAIN, 0.01, false, thin)
  onEnd(m, s, 1, -0.4, 0.4, 0.79, 0.835, RUBBER, PLAIN, 0.026, false, thin)
  onEnd(m, s, 1, -0.93, 0.93, 0.25, (z) => 0.66 + 0.055 * Math.min(1, Math.max(0, (Math.abs(z) - 0.38) / 0.08)), TRIM, LAYER.stucco, 0.04, false, grid)
  sheet(m, fine ? 24 : 8, 1, (u, v) => { const z = (u * 2 - 1) * 0.93, y = 0.66 + 0.055 * Math.min(1, Math.max(0, (Math.abs(z) - 0.38) / 0.08)), [x, , w] = endAt(s, 1, z, y, 0.04 - v * 0.05); return [x, y + v * 0.006, w] }, TRIM, LAYER.stucco, false)
  // Slats of the intake, and the vents where other vans have fog lamps.
  onEnd(m, s, 1, -0.5, 0.5, 0.49, 0.62, RUBBER, PLAIN, fine ? 0.043 : 0.052, false, thin)
  if (fine) for (const y of [0.52, 0.555, 0.59]) onEnd(m, s, 1, -0.49, 0.49, y, y + 0.008, hex(0x3a3d40), PLAIN, 0.046, false, thin)
  onEnd(m, s, 1, 0.64, 0.78, 0.42, 0.56, hex(0x08090a), PLAIN, fine ? 0.043 : 0.052, true, thin)
  if (fine) for (const y of [0.45, 0.485, 0.52]) onEnd(m, s, 1, 0.645, 0.775, y, y + 0.01, hex(0x3a3d40), PLAIN, 0.046, true, thin)
  onEnd(m, s, 1, -0.6, 0.6, 0.27, 0.35, RUBBER, PLAIN, fine ? 0.043 : 0.052, false, thin)
  endText(m, s, 1, -0.25, 0.25, 0.375, 0.485, OWN.plate, fine ? 0.052 : 0.062, 2)
  // The association's sticker, on the bonnet on the passenger's side.
  printed(m, 1, 1, (u, v) => { const x = 2.5 - 0.16 * v, z = -0.68 + 0.16 * u; return [x + 0.004, s.over(x, z / s.upper(x)) + 0.006, z] }, [STICKERS.union[2], STICKERS.union[1], STICKERS.union[0], STICKERS.union[3]], false)
  // The number again on the roof, in the big letters the rules ask for, without the plate's frame. It reads from behind.
  const [l, b, r, t] = OWN.plate
  printed(m, 4, 2, (u, v) => { const x = -0.6 + 0.42 * v, z = -0.62 + 1.24 * u; return [x, s.over(x, z / s.upper(x)) + 0.012, z] }, [l + 0.012, b + 0.007, r - 0.012, t - 0.007], true)
  // Cardboard with the driver's route, behind the glass.
  printed(m, 1, 1, (u, v) => { const x = 1.99 - 0.13 * v, z = -0.68 + 0.4 * u; return [x + 0.007, s.over(x, z / s.upper(x)) + (fine ? 0.011 : 0.055), z] }, [OWN.card[2], OWN.card[1], OWN.card[0], OWN.card[3]], false)

  // Gaps round the doors, handles, mirrors, mudguards, and the rail the door slides along.
  if (!far) { gap(m, s, 0.45, 0.42, 2.03, all, fine); gap(m, s, back, DOOR[0], DOOR[1], [1], fine) }
  if (fine) { gap(m, s, 2.02, 0.76, 1.12, all, fine); onTop(m, s, 2.36, 2.352, 0.93, RUBBER, PLAIN, 0.003); onEnd(m, s, -1, -0.83, 0.83, 0.578, 0.584, RUBBER, PLAIN, 0.004, false); for (const z of [0.765, -0.765]) onEnd(m, s, -1, z - 0.004, z + 0.004, 0.58, 2.05, RUBBER, PLAIN, 0.004, false) }
  onSides(m, s, -0.8, -2.25, () => 0.995, () => 1.02, hex(0x565b5f), LAYER.metal, 0.009, [-1], 3, 1)
  if (!far) handle(m, s, 0.62, 1.02, all, TRIM)
  if (!far) mirror(m, s, 1.7, 1.19, 1.55, TRIM)
  if (!far) for (const k of all) {
    m.box([axles.back - 0.43, 0.13, 0.8 * k], AXIS, [0.02, 0.3, 0.24], RUBBER, 'lrfb')
    m.box([axles.front - 0.43, 0.16, 0.8 * k], AXIS, [0.02, 0.24, 0.2], RUBBER, 'lrfb')
    // Gutter along the edge of the roof.
    onSides(m, s, 1.2, -2.5, () => GUTTER, () => GUTTER + 0.012, hex(0x8b9093), PLAIN, 0.007, [k], fine ? 12 : 3, 1)
  }
  if (!empty) cabin(m)
  return m.build()
}

/** A black pipe between two points. */
function tube(m: Mesher, a: V3, b: V3, r: number, colour = TRIM) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], up = Math.abs(d[1]) > Math.abs(d[0]) + Math.abs(d[2]), long = Math.abs(d[2]) > Math.abs(d[0])
  const ring = (c: V3) => Array.from({ length: 7 }, (_, i): V3 => { const t = (-i / 7) * Math.PI * 2, p = Math.cos(t) * r, q = Math.sin(t) * r; return up ? [c[0] + p, c[1], c[2] + q] : long ? [c[0] - p, c[1] + q, c[2]] : [c[0], c[1] + q, c[2] + p] })
  loft(m, (up ? a[1] < b[1] : long ? a[2] < b[2] : a[0] < b[0]) ? [ring(a), ring(b)] : [ring(b), ring(a)], () => ({ colour, layer: LAYER.metal }))
}

/** What a taxi shows through its door, by itself. */
export function cabinGeometry() {
  const m = new Mesher()
  cabin(m)
  return m.build()
}

/** What shows through the open door: floor, lining, a step, and rows of seats. */
function cabin(m: Mesher) {
  const LINING = hex(0x8f9190), PANEL = hex(0x5d6063), FLOOR = hex(0x2b2c2e), CLOTH = hex(0x3c4047), y = TAXI_FLOOR, x0 = -2.4, x1 = 1.0, wide = 0.86, top = 2.12, sill = 1.22, mid = (x0 + x1) / 2, long = x1 - x0
  m.box([mid, y - 0.04, 0], AXIS, [long, 0.04, wide * 2 + 0.06], FLOOR, 't')
  m.quad([x0, top, -0.72], [x1, top, -0.72], [x1, top, 0.72], [x0, top, 0.72], hex(0x9b9d9b))
  // The far wall, its windows, and both ends.
  m.quad([x1, y, wide], [x0, y, wide], [x0, sill, wide], [x1, sill, wide], PANEL)
  m.quad([x1, sill, wide], [x0, sill, wide], [x0, HEAD, 0.78], [x1, HEAD, 0.78], hex(0x7d8e95), GLOSS)
  m.quad([x1, HEAD, 0.78], [x0, HEAD, 0.78], [x0, top, 0.72], [x1, top, 0.72], LINING)
  for (const x of [0.4, -0.75, -1.85]) m.quad([x + 0.05, sill, wide - 0.012], [x - 0.05, sill, wide - 0.012], [x - 0.05, HEAD, 0.768], [x + 0.05, HEAD, 0.768], LINING)
  m.quad([x0, y, wide], [x0, y, -wide], [x0, top, -0.72], [x0, top, 0.72], LINING)
  m.quad([x1, y, -wide], [x1, y, wide], [x1, top, 0.72], [x1, top, -0.72], PANEL)
  // Edges of the doorway, and the bright step.
  for (const [x, face] of [[DOORWAY.front + 0.01, 'l'], [DOORWAY.back - 0.01, 'r']] as const) m.box([x, y, -0.875], AXIS, [0.02, 1.985 - y, 0.09], hex(0xd9d9d4), face)
  m.box([(DOORWAY.front + DOORWAY.back) / 2, y - 0.005, -0.88], AXIS, [DOORWAY.front - DOORWAY.back, 0.012, 0.1], YELLOW, 'bt')
  const row = (x: number, from: number, to: number) => {
    const z = (from + to) / 2, w = to - from
    m.box([x, y, z], AXIS, [0.4, 0.4, w - 0.1], FLOOR, 'fblr')
    m.box([x + 0.02, y + 0.36, z], AXIS, [0.48, 0.12, w], CLOTH, 'fblrtu')
    for (let k = from; k < to - 0.2; k += 0.45) {
      m.box([x - 0.25, y + 0.42, k + 0.215], AXIS, [0.12, 0.62, 0.42], CLOTH, 'fblrt')
      m.box([x - 0.26, y + 1.06, k + 0.215], AXIS, [0.1, 0.17, 0.26], CLOTH, 'fblrtu')
    }
  }
  row(0.2, -0.06, 0.84)
  row(-0.62, -0.06, 0.84)
  row(-1.42, -0.51, 0.84)
  row(-2.1, -0.9, 0.9)
  // Backs of the driver's row.
  for (const z of [-0.5, 0.42]) m.box([0.88, y + 0.3, z], AXIS, [0.14, 0.95, 0.5], CLOTH, 'fblrt')
}

/** The sliding door, where it sits when shut. */
export function taxiDoorGeometry(fine = !!finish.parts) {
  const m = new Mesher(), s = shell(fine), { front, back } = DOORWAY, a = front - 0.008, b = back + 0.008, rows = fine ? 9 : 5
  onSides(m, s, a, b, () => DOOR[0], () => DOOR[1] + 0.02, PAINT, GLOSS, 0.001, [-1], fine ? 6 : 1, rows)
  pane(m, s, -1, ...IN_DOOR, () => SILL, () => HEAD, 0.075, fine)
  slider(m, s, -1, 0.12, -0.3, fine)
  sideText(m, s, -1, -0.32, -0.62, HEAD - 0.058, HEAD - 0.018, STICKERS.uitgang, fine ? 0.0085 : 0.0155)
  tape(m, s, -1, a - 0.01, b + 0.01)
  ribbon(m, s, -1, a, RIBBON[1], 0.003, fine)
  handle(m, s, 0.22, 1.02, [-1], TRIM)
  // The lining, seen when it is open, and the door's thickness.
  const tall = DOOR[1] + 0.02 - DOOR[0]
  sheet(m, 1, 5, (u, v) => { const x = a + (b - a) * u, y = DOOR[0] + tall * v; return [x, y, -(s.side(x, y) - 0.03)] }, hex(0x6f7072), PLAIN, false)
  for (const x of [a, b]) sheet(m, 1, rows, (u, v) => { const y = DOOR[0] + tall * v; return [x, y, -(s.side(x, y) - 0.03 * u)] }, RUBBER, PLAIN, x === a)
  return m.build()
}
