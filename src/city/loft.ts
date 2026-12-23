/** Smooth shapes stretched over a row of outlines, for car bodies, people and tree trunks. */
import type { Pt } from '../shared/geometry'
import { PART } from './gait'
import { Mesher, hex, shade } from './mesher'
import type { Rgb, V3 } from './mesher'
import { dress } from './people'
import type { Worn } from './people'
import { TONES } from '../life/things'
import type { Cut, Dressed } from '../life/things'
import { LAYER } from './surfaces'

export type Paint = { colour: Rgb; layer?: number; uv?: [number, number] } | null

/**
 * Joins rings of equal length into a skin with rounded shading. Rings run anticlockwise
 * seen from the end the loft grows towards. `paint` colours each patch; null leaves a gap.
 */
export function loft(m: Mesher, rings: V3[][], paint: (i: number, j: number) => Paint, closed = true) {
  const n = rings[0].length, wrap = (j: number) => (closed ? (j + n) % n : Math.min(n - 1, Math.max(0, j)))
  const normals = rings.map((ring, i) => ring.map((_, j): V3 => {
    const a = rings[Math.max(0, i - 1)][j], b = rings[Math.min(rings.length - 1, i + 1)][j], c = ring[wrap(j - 1)], d = ring[wrap(j + 1)]
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]]
    const k: V3 = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]]
    const len = Math.hypot(...k) || 1
    return [k[0] / len, k[1] / len, k[2] / len]
  }))
  for (let i = 0; i + 1 < rings.length; i++)
    for (let j = 0; j < (closed ? n : n - 1); j++) {
      const p = paint(i, j)
      if (!p) continue
      const k = wrap(j + 1), [u, v] = p.uv ?? [0, 0], layer = p.layer ?? LAYER.plain
      const put = (r: number, c: number) => m.vertex(rings[r][c], normals[r][c], p.colour, p.uv ? u : j * 0.3, p.uv ? v : i * 0.6, layer)
      const a = put(i, j), b = put(i, k), c = put(i + 1, k), d = put(i + 1, j)
      m.tri(a, b, c)
      m.tri(a, c, d)
    }
}

/** Upright tube through [x, y, z, half width along x, half width along z]. */
export function tube(m: Mesher, spine: [number, number, number, number, number][], colour: Rgb, layer: number = LAYER.plain, sides = 8, uv?: [number, number]) {
  loft(m, spine.map(([x, y, z, rx, rz]) => Array.from({ length: sides }, (_, i): V3 => {
    const a = -(i / sides) * Math.PI * 2
    return [x + Math.cos(a) * rx, y, z + Math.sin(a) * rz]
  })), () => ({ colour, layer, uv }))
}

const AXIS: Pt = [1, 0]
const WHITE: Rgb = [1, 1, 1], GLASS = hex(0x11171b), BLACK = hex(0x17181a), TYRE = hex(0x1b1b1c), RIM = hex(0xb4b8bb)

/** [x, half width, bottom, belt line, roof, roof half width] from nose to tail. */
type Station = [number, number, number, number, number, number]

/** How much wider than the wheel its arch is. */
const CLEAR = 0.05
/** Adds outlines round each wheel, with the bottom edge lifted over it, so the arches are really cut out of the sides. */
function withArches(stations: Station[], { front, back, r }: Axles) {
  const wide = r + CLEAR, cuts: { x: number; low: number | null }[] = []
  for (const at of [front, back]) {
    cuts.push({ x: at + wide + 0.002, low: null }, { x: at - wide - 0.002, low: null })
    for (let k = 0; k <= 12; k++) { const a = (k / 12) * Math.PI; cuts.push({ x: at + Math.cos(a) * wide, low: r + Math.sin(a) * wide }) }
  }
  const out: { s: Station; from: number; cut: boolean }[] = []
  stations.forEach((s, i) => {
    const arch = [front, back].find((at) => Math.abs(s[0] - at) < wide)
    out.push({ s: arch === undefined ? s : [s[0], s[1], r + Math.sqrt(wide ** 2 - (s[0] - arch) ** 2), s[3], s[4], s[5]], from: i, cut: arch !== undefined })
    const next = stations[i + 1]
    if (!next) return
    for (const c of cuts.filter((c) => c.x < s[0] && c.x > next[0]).sort((p, q) => q.x - p.x)) {
      const k = (s[0] - c.x) / (s[0] - next[0]), mix = s.map((v, n) => v + (next[n] - v) * k) as Station
      out.push({ s: [c.x, mix[1], c.low ?? mix[2], mix[3], mix[4], mix[5]], from: i, cut: c.low !== null })
    }
  })
  return out
}

/** Outline of a body where it is `x` along, from the sill on the right, over the roof, to the sill on the left. */
function outlineOf([x, w, low, belt, top, rw]: Station, cut = false): V3[] {
    const mid = low + (belt - low) * 0.5, sill = Math.min(cut ? 0.035 : 0.09, (belt - low) * 0.3)
    const half: [number, number][] = [[low, w * (cut ? 0.96 : 0.86)], [low + sill, w * 0.98], [mid, w], [belt - 0.05, w * 0.985], [belt, w * 0.955], [top - Math.min(0.07, (top - belt) * 0.3), rw], [top, rw * 0.72], [top + 0.012, 0]]
    return [...half.map(([y, z]): V3 => [x, y, z]), ...half.slice(0, -1).reverse().map(([y, z]): V3 => [x, y, -z])]
}

/** `paint` gets the station a patch starts at, how far up the side it is, and whether it is on the left. */
function body(m: Mesher, stations: Station[], axles: Axles, paint: (i: number, j: number, left: boolean) => Paint) {
  const outline = withArches(stations, axles), rings = outline.map(({ s, cut }) => outlineOf(s, cut))
  // Mirrored halves share the same paint rule.
  const last = rings[0].length - 2
  loft(m, rings, (i, j) => paint(outline[i].from, j > last / 2 ? last - j : j, j > last / 2), false)
  for (const [ring, face] of [[rings[0], 1], [rings[rings.length - 1], -1]] as const) {
    const y = (stations[face > 0 ? 0 : stations.length - 1][2] + stations[face > 0 ? 0 : stations.length - 1][4]) / 2, c: V3 = [ring[0][0], y, 0]
    // The last piece closes the gap along the bottom.
    ring.forEach((p, j) => { const q = ring[(j + 1) % ring.length]; m.face(c, face > 0 ? q : p, face > 0 ? p : q, WHITE, LAYER.gloss) })
  }
}

/** The dark hollow a wheel sits in, part of the body. `z` is where the wheel's face is. */
function arch(m: Mesher, x: number, z: number, r: number) {
  const side = Math.sign(z), wide = r + CLEAR, inner = z - 0.34 * side, outer = z + 0.02 * side, n = 12
  const at = (i: number, d: number): V3 => { const a = (i / n) * Math.PI; return [x + Math.cos(a) * wide, r + Math.sin(a) * wide, d] }
  const floor = (px: number, d: number): V3 => [px, r - 0.1, d]
  const quad = (a: V3, b: V3, c: V3, d: V3) => (side > 0 ? m.quad(a, b, c, d, BLACK) : m.quad(b, a, d, c, BLACK))
  for (let i = 0; i < n; i++) {
    quad(at(i, inner), at(i, outer), at(i + 1, outer), at(i + 1, inner))
    const p = at(i, inner), q = at(i + 1, inner)
    quad(floor(q[0], inner), floor(p[0], inner), p, q)
  }
}

/** `blurred` smears the spokes into a soft disc, the way they look at speed. */
function wheel(m: Mesher, x: number, z: number, r: number, blurred = false) {
  const side = Math.sign(z), n = 18
  const ring = (rad: number, out: number): V3[] => Array.from({ length: n }, (_, i): V3 => {
    const a = (i / n) * Math.PI * 2 * side
    return [x + Math.cos(a) * rad, r + Math.sin(a) * rad, z + out * side]
  })
  const disc = (rad: number, out: number, colour: Rgb, layer: number) => ring(rad, out).forEach((p, i, all) => m.face([x, r, z + out * side], p, all[(i + 1) % n], colour, layer))
  // Tyre, then rim and spokes.
  loft(m, [ring(r * 0.6, -0.23), ring(r - 0.03, -0.22), ring(r, -0.18), ring(r, 0.0), ring(r - 0.03, 0.03), ring(r * 0.7, 0.035)], () => ({ colour: TYRE }))
  // Bright lip, dark well, then five pairs of spokes standing proud of it.
  loft(m, [ring(r * 0.7, 0.036), ring(r * 0.63, 0.034), ring(r * 0.6, 0.005)], () => ({ colour: RIM, layer: LAYER.metal }))
  if (blurred) {
    ring(r * 0.62, 0.02).forEach((p, i, all) => m.face([x, r, z + 0.024 * side], p, all[(i + 1) % n], hex(i % 6 < 2 ? 0x6d7174 : 0x7b7f82), LAYER.metal))
    disc(r * 0.17, 0.036, RIM, LAYER.metal)
    return
  }
  disc(r * 0.62, 0.006, hex(0x2a2c2e), LAYER.metal)
  for (let k = 0; k < 10; k++) {
    const a = (Math.floor(k / 2) / 5) * Math.PI * 2 + (k % 2 ? 0.2 : -0.2), c = Math.cos(a), s = Math.sin(a), w = r * 0.055
    const at = (d: number, e: number): V3 => [x + c * d - s * e, r + s * d + c * e, z + (0.036 - 0.01 * (d / r)) * side]
    const q: [V3, V3, V3, V3] = [at(0, -w), at(r * 0.64, -w * 1.3), at(r * 0.64, w * 1.3), at(0, w)]
    if (side > 0) m.quad(...q, RIM, LAYER.metal)
    else m.quad(q[1], q[0], q[3], q[2], RIM, LAYER.metal)
  }
  disc(r * 0.17, 0.036, RIM, LAYER.metal)
}

/** One wheel turning about the origin, its face towards +z. */
export function wheelGeometry(r: number, blurred = false) {
  const m = new Mesher()
  wheel(m, 0, 1e-6, r, blurred)
  return m.build().translate(0, -r, 0)
}
/** Where a vehicle's wheels sit: front and back axles, how far out the wheels' faces are, and the radius. */
export type Axles = { front: number; back: number; out: number; r: number }
export const axlesOf = (shape: CarShape | 'taxi'): Axles =>
  shape === 'taxi' ? { front: 1.72, back: -1.6, out: 0.875, r: 0.35 } : { front: 1.22, back: shape === 'sedan' ? -1.35 : -1.18, out: 0.79, r: shape === 'suv' ? 0.36 : 0.31 }
function wheels(m: Mesher, { front, back, out, r }: Axles, turning: boolean) {
  for (const x of [front, back]) for (const s of [-1, 1]) { arch(m, x, out * s, r); if (!turning) wheel(m, x, out * s, r) }
}

/** Lamps, grille, bumpers and plates, standing just proud of the flat ends of the body at `nose` and `tail`. `wide` is half the bumper. */
function lights(m: Mesher, nose: number, tail: number, y: number, z: number, back: number, wide: number) {
  for (const s of [-1, 1]) {
    // Headlamp: dark housing, clear lens, orange corner.
    m.box([nose - 0.09, y - 0.03, z * s], AXIS, [0.22, 0.17, 0.34], hex(0x3a3f43), 'frblt', LAYER.gloss)
    m.box([nose - 0.075, y - 0.012, (z - 0.03) * s], AXIS, [0.2, 0.134, 0.24], hex(0xeef2f4), 'rt', LAYER.gloss)
    m.box([nose - 0.085, y - 0.012, (z + 0.13) * s], AXIS, [0.22, 0.134, 0.06], hex(0xd8821e), 'frbt', LAYER.gloss)
    m.box([tail + 0.08, back, (z + 0.06) * s], AXIS, [0.2, 0.2, 0.22], hex(0x8e1515), 'fblrt', LAYER.gloss)
    m.box([tail + 0.078, back + 0.02, (z - 0.02) * s], AXIS, [0.2, 0.06, 0.05], hex(0xe6e2da), 'l', LAYER.gloss)
  }
  m.box([nose - 0.03, y - 0.02, 0], AXIS, [0.1, 0.14, (z - 0.18) * 2], BLACK, 'rtu')
  for (const k of [0.015, 0.055, 0.095]) m.box([nose - 0.02, y - 0.02 + k, 0], AXIS, [0.1, 0.012, (z - 0.18) * 1.94], RIM, 'rt', LAYER.metal)
  // Bumpers wrap round the corners, so the car doesn't hang over its wheels.
  m.box([nose - 0.13, y - 0.34, 0], AXIS, [0.36, 0.27, wide * 2], hex(0x1d1f21), 'rfbtlu', LAYER.stucco)
  m.box([tail + 0.13, back - 0.38, 0], AXIS, [0.36, 0.27, wide * 2], hex(0x1d1f21), 'lfbtru', LAYER.stucco)
  m.box([nose + 0.05, y - 0.22, 0], AXIS, [0.03, 0.11, 0.5], hex(0xe8e6da), 'r')
  m.box([tail - 0.05, back - 0.24, 0], AXIS, [0.03, 0.11, 0.5], hex(0xe8e6da), 'l')
}

export type CarShape = 'hatch' | 'sedan' | 'suv'

/** Car facing +x. White parts take each copy's own colour. Leave the wheels off a moving car, so they can turn. */
export function carGeometry(shape: CarShape, moving = false) {
  const m = new Mesher(), up = shape === 'suv' ? 0.2 : 0
  const cabin: Station[] = shape === 'sedan'
    ? [[0.25, 0.86, 0.22, 0.91, 1.4, 0.6], [-0.5, 0.86, 0.22, 0.92, 1.45, 0.62], [-0.6, 0.86, 0.22, 0.92, 1.45, 0.62], [-1.15, 0.86, 0.22, 0.93, 1.38, 0.59], [-1.75, 0.84, 0.23, 0.95, 1.0, 0.66], [-2.15, 0.8, 0.26, 0.93, 0.97, 0.64], [-2.25, 0.72, 0.34, 0.8, 0.84, 0.6]]
    : [[0.3, 0.85, 0.22 + up, 0.92 + up, 1.43 + up * 1.4, 0.62], [-0.45, 0.85, 0.22 + up, 0.94 + up, 1.49 + up * 1.4, 0.64], [-0.55, 0.85, 0.22 + up, 0.94 + up, 1.49 + up * 1.4, 0.64], [-1.4, 0.84, 0.22 + up, 0.97 + up, 1.43 + up * 1.4, 0.61], [-1.82, 0.8, 0.26 + up, 0.95 + up, 1.03 + up, 0.66], [-1.95, 0.72, 0.34 + up, 0.82 + up, 0.86 + up, 0.6]]
  const stations: Station[] = [
    [2.0, 0.62, 0.32 + up, 0.6 + up, 0.64 + up, 0.5], [1.92, 0.74, 0.25 + up, 0.69 + up, 0.73 + up, 0.6], [1.6, 0.82, 0.22 + up, 0.78 + up, 0.83 + up, 0.64], [1.02, 0.85, 0.22 + up, 0.88 + up, 0.93 + up, 0.68], ...cabin,
  ]
  const first = 3, end = first + cabin.length - 2 - (shape === 'sedan' ? 1 : 0)
  body(m, stations, axlesOf(shape), (i, j) => {
    const inCabin = i >= first && i < end, pillar = i === first + 2
    if (inCabin && j === 4) return { colour: pillar ? BLACK : GLASS, layer: LAYER.gloss }
    if ((i === first || i === end) && j >= 5) return { colour: GLASS, layer: LAYER.gloss }
    return j === 0 ? { colour: BLACK } : { colour: WHITE, layer: LAYER.gloss }
  })
  const back = shape === 'sedan' ? -2.17 : -1.87
  wheels(m, axlesOf(shape), moving)
  lights(m, 2.0, back - 0.08, 0.5 + up, 0.5, 0.6 + up, 0.83)
  // Gaps round the doors.
  const seam = (x: number, y0: number, y1: number) => { for (const s of [-1, 1]) m.box([x, y0 + up, 0.846 * s], AXIS, [0.014, y1 - y0, 0.03], BLACK, 'fb') }
  for (const x of [0.86, -0.5, shape === 'sedan' ? -1.3 : -1.25]) seam(x, x < -1 ? 0.7 : 0.33, 0.87)
  for (const s of [-1, 1]) {
    m.box([0.72, 0.9 + up, 0.93 * s], AXIS, [0.12, 0.13, 0.2], WHITE, 'fblrt', LAYER.gloss)
    for (const x of [-0.1, -0.95]) m.box([x, 0.76 + up, 0.856 * s], AXIS, [0.2, 0.03, 0.03], BLACK, 'fbt')
  }
  return m.build()
}

const taxiSide = (x: number): Station => [x, 0.94, 0.3, 1.2, 2.12, 0.8]
const YELLOW = hex(0xe8ae12)
/** The doorway behind the front seats, from its front edge to its back edge, and how far the door slides. */
export const DOORWAY = { front: 0.35, back: -0.7, slide: 1.08, out: 0.075 }
/** Height of the taxi's floor and where its passengers sit, nearest the doorway first. */
export const TAXI_FLOOR = 0.4, TAXI_SEATS: Pt[] = [[-0.62, 0.05], [-0.62, 0.55], [-1.42, -0.2]]

/** Minibus taxi: long white 16-seater with a yellow stripe, facing +x, without its wheels and sliding door. */
export function taxiGeometry() {
  const m = new Mesher(), side = taxiSide, { front, back } = DOORWAY
  const stations: Station[] = [
    [2.68, 0.76, 0.42, 0.86, 0.92, 0.6], [2.6, 0.86, 0.33, 0.98, 1.06, 0.7], [2.25, 0.92, 0.3, 1.12, 1.24, 0.76], [1.5, 0.94, 0.3, 1.2, 2.02, 0.76], side(1.4), side(0.45), side(front), side(back), side(-0.8), side(-1.8), side(-1.9), side(-2.45),
    [-2.62, 0.92, 0.32, 1.18, 2.0, 0.76], [-2.68, 0.86, 0.42, 1.05, 1.12, 0.74],
  ]
  body(m, stations, axlesOf('taxi'), (i, j, left) => {
    if (left && i === 6 && j >= 1 && j <= 4) return null
    const pillar = [3, 5, 7, 9, 11].includes(i)
    if (j === 4 && i >= 2 && i < 12) return { colour: pillar ? WHITE : GLASS, layer: LAYER.gloss }
    if ((i === 2 || i === 12) && j >= 5) return { colour: GLASS, layer: LAYER.gloss }
    return j === 0 ? { colour: BLACK } : { colour: j === 3 && i > 1 ? YELLOW : WHITE, layer: LAYER.gloss }
  })
  wheels(m, axlesOf('taxi'), true)
  lights(m, 2.68, -2.68, 0.7, 0.58, 0.78, 0.92)
  for (const s of [-1, 1]) m.box([1.42, 0.42, 0.932 * s], AXIS, [0.014, 0.74, 0.03], BLACK, 'fb')
  m.box([0.4, 0.42, 0.932], AXIS, [0.014, 0.74, 0.03], BLACK, 'fb')
  // The rail the door slides along, and the handles.
  m.box([-1.35, 0.95, -0.94], AXIS, [1.1, 0.03, 0.02], hex(0x9a9ea1), 'fbt')
  for (const z of [-1, 1]) m.box([0.62, 0.98, 0.945 * z], AXIS, [0.2, 0.035, 0.035], BLACK, 'fbt')
  for (const s of [-1, 1]) m.box([2.0, 1.2, 1.05 * s], AXIS, [0.1, 0.28, 0.2], BLACK, 'fblrt', LAYER.gloss)
  cabin(m)
  return m.build()
}

/** What shows through the open door: floor, lining, a step, and rows of seats. */
function cabin(m: Mesher) {
  const LINING = hex(0x6f7072), FLOOR = hex(0x2b2c2e), CLOTH = hex(0x37415a), y = TAXI_FLOOR, x0 = -2.4, x1 = 1.0, wide = 0.86, top = 2.02, sill = 1.22, mid = (x0 + x1) / 2, long = x1 - x0
  m.box([mid, y - 0.04, 0], AXIS, [long, 0.04, wide * 2 + 0.06], FLOOR, 't')
  m.quad([x0, top, -0.78], [x1, top, -0.78], [x1, top, 0.78], [x0, top, 0.78], hex(0x8f8f8c))
  // The far wall, its windows, and both ends.
  m.quad([x1, y, wide], [x0, y, wide], [x0, sill, wide], [x1, sill, wide], LINING)
  m.quad([x1, sill, wide], [x0, sill, wide], [x0, top, 0.78], [x1, top, 0.78], hex(0x9fb2ba), LAYER.gloss)
  for (const x of [0.4, -0.75, -1.85]) m.quad([x + 0.05, sill, wide - 0.012], [x - 0.05, sill, wide - 0.012], [x - 0.05, top, 0.768], [x + 0.05, top, 0.768], LINING)
  m.quad([x0, y, wide], [x0, y, -wide], [x0, top, -0.78], [x0, top, 0.78], LINING)
  m.quad([x1, y, -wide], [x1, y, wide], [x1, top, 0.78], [x1, top, -0.78], LINING)
  // Edges of the doorway, and the bright step.
  for (const [x, face] of [[DOORWAY.front + 0.01, 'l'], [DOORWAY.back - 0.01, 'r']] as const) m.box([x, y, -0.885], AXIS, [0.02, top - y - 0.08, 0.09], hex(0xd9d9d4), face)
  m.box([(DOORWAY.front + DOORWAY.back) / 2, y - 0.005, -0.88], AXIS, [DOORWAY.front - DOORWAY.back, 0.012, 0.1], YELLOW, 'bt')
  const row = (x: number, from: number, to: number) => {
    const z = (from + to) / 2, w = to - from
    m.box([x, y, z], AXIS, [0.4, 0.4, w - 0.1], FLOOR, 'fblr')
    m.box([x + 0.02, y + 0.36, z], AXIS, [0.48, 0.12, w], CLOTH, 'fblrtu')
    m.box([x - 0.25, y + 0.42, z], AXIS, [0.12, 0.62, w], CLOTH, 'fblrt')
    for (let k = from + 0.25; k < to; k += 0.5) m.box([x - 0.26, y + 1.06, k], AXIS, [0.1, 0.17, 0.26], CLOTH, 'fblrtu')
  }
  row(-0.62, -0.28, 0.82)
  row(-1.42, -0.5, 0.82)
  row(-2.1, -0.8, 0.82)
  // Backs of the driver's row.
  for (const z of [-0.5, 0.42]) m.box([0.88, y + 0.3, z], AXIS, [0.14, 0.95, 0.5], CLOTH, 'fblrt')
}

/** The sliding door, where it sits when shut. */
export function taxiDoorGeometry() {
  const m = new Mesher(), { front, back } = DOORWAY, rings = [outlineOf(taxiSide(front - 0.008)), outlineOf(taxiSide(back + 0.008))], last = rings[0].length - 2
  loft(m, rings, (_, k) => {
    const j = last - k
    return k <= last / 2 || j < 1 || j > 4 ? null : { colour: j === 4 ? GLASS : j === 3 ? YELLOW : WHITE, layer: LAYER.gloss }
  }, false)
  const [a, b] = rings, inner = ([x, y, z]: V3): V3 => [x, y, z + 0.03]
  // The inside face, and the thickness at the front and back edges.
  for (let k = last - 4; k < last; k++) {
    const dark = k === last - 4 ? hex(0x7f9199) : hex(0x6f7072)
    m.quad(inner(a[k + 1]), inner(b[k + 1]), inner(b[k]), inner(a[k]), dark)
    m.quad(inner(a[k + 1]), inner(a[k]), a[k], a[k + 1], BLACK)
    m.quad(b[k + 1], b[k], inner(b[k]), inner(b[k + 1]), BLACK)
  }
  m.box([0.2, 0.98, -0.945], AXIS, [0.2, 0.035, 0.035], BLACK, 'fbt')
  return m.build()
}

/** A colour the person material swaps for each walker's own trousers. */
const TROUSERS: Rgb = [0, 1, 0]

type Shape = 'man' | 'woman'
type Face = 'A' | 'B' | 'C' | 'D'
type Look = { shape: Shape; /** Face C is an older person. */ face: Face; skin: number; hair: string; grey?: boolean; top: Cut['style'] | 'sweater'; legs: 'long' | 'shorts' | 'skirt'; hat?: Cut; bag?: number; shoes?: number }

/** The people of the street. Shirts take each copy's own colour. */
const LOOKS = {
  man: { shape: 'man', face: 'A', skin: 0, hair: 'short04', top: 'tee', legs: 'long' },
  woman: { shape: 'woman', face: 'A', skin: 1, hair: 'braid01', top: 'tee', legs: 'long', bag: 0x3b3f46 },
  jacket: { shape: 'man', face: 'B', skin: 2, hair: 'short04', top: 'jacket', legs: 'long', hat: { style: 'cap', colour: 0x1f3a5c } },
  skirt: { shape: 'woman', face: 'C', skin: 1, hair: 'none', top: 'sweater', legs: 'skirt', hat: { style: 'doek', colour: 0xb5472e } },
  bob: { shape: 'woman', face: 'B', skin: 2, hair: 'bob02', top: 'jacket', legs: 'long', shoes: 0xd9d4c8 },
  elder: { shape: 'man', face: 'C', skin: 1, hair: 'short02', grey: true, top: 'sweater', legs: 'long' },
  runner: { shape: 'man', face: 'D', skin: 3, hair: 'afro01', top: 'tee', legs: 'shorts', shoes: 0xe0ddd6 },
  long: { shape: 'woman', face: 'D', skin: 3, hair: 'long01', top: 'sweater', legs: 'long', bag: 0x5a3a28 },
} satisfies Record<string, Look>
export type PersonKind = keyof typeof LOOKS | 'player'
/** Everyone who can be met in the street. */
export const WALKERS = Object.keys(LOOKS) as (keyof typeof LOOKS)[]

/** What the player looks like: a face and hair to go with each skin tone. */
const MINE: Record<Shape, { face: Face; hair: string }[]> = {
  man: [{ face: 'A', hair: 'short04' }, { face: 'A', hair: 'afro01' }, { face: 'B', hair: 'short02' }, { face: 'D', hair: 'short04' }],
  woman: [{ face: 'A', hair: 'afro01' }, { face: 'A', hair: 'braid01' }, { face: 'B', hair: 'bob02' }, { face: 'D', hair: 'long01' }],
}

/** A skirt with a print fine enough to read as shweshwe. */
function skirt(m: Mesher, colour: Rgb, print?: Rgb) {
  const rows: [number, number, number, number][] = [[0.47, 0.015, 0.2, 0.225], [0.66, 0.0, 0.175, 0.21], [0.82, -0.01, 0.152, 0.196], [0.94, 0.0, 0.122, 0.166], [1.0, 0.008, 0.1, 0.14]]
  const rings: V3[][] = [], round = print ? 56 : 20
  rows.forEach((to, i) => {
    const from = rows[Math.max(0, i - 1)], n = i ? (print ? Math.round((to[0] - from[0]) / 0.018) : 1) : 1
    for (let k = 1; k <= n; k++) {
      const [y, x, rx, rz] = from.map((v, c) => v + ((to[c] - v) * k) / n)
      rings.push(Array.from({ length: round }, (_, j): V3 => { const a = -(j / round) * Math.PI * 2, fold = 1 + 0.035 * Math.sin(a * 9) * Math.max(0, (0.95 - y) / 0.48); return [x + Math.cos(a) * rx * fold, y, Math.sin(a) * rz * fold] }))
    }
  })
  loft(m, rings, (i, j) => ({ colour: print && i % 3 === 1 && (j + (i % 6 > 2 ? 1 : 0)) % 2 ? print : colour, uv: [PART.skirt, 0] }))
}

function hatOn(m: Mesher, hat: Cut, shape: Shape) {
  const felt = hex(hat.colour), still: [number, number] = [0, 0], x = shape === 'man' ? 0.054 : 0.028
  const on = (spine: [number, number, number, number][], colour = felt, sides = 18) => tube(m, spine.map(([dx, y, rx, rz]) => [x + dx, y, 0, rx, rz]), colour, LAYER.plain, sides, still)
  if (hat.style === 'cap') {
    on([[0, 1.728, 0.116, 0.095], [-0.002, 1.775, 0.111, 0.092], [-0.004, 1.815, 0.085, 0.072], [-0.004, 1.838, 0.045, 0.04], [-0.004, 1.843, 0.01, 0.01]])
    on([[0.09, 1.726, 0.1, 0.075], [0.09, 1.738, 0.1, 0.075], [0.09, 1.74, 0.01, 0.01]])
    on([[0.09, 1.738, 0.1, 0.075], [0.09, 1.726, 0.1, 0.075]], shade(felt, 0.6))
  } else if (hat.style === 'beanie') {
    on([[-0.006, 1.727, 0.119, 0.097], [-0.006, 1.747, 0.123, 0.102], [-0.006, 1.777, 0.12, 0.1]], shade(felt, 0.75), 22)
    on([[-0.006, 1.774, 0.116, 0.096], [-0.01, 1.822, 0.104, 0.088], [-0.016, 1.862, 0.074, 0.064], [-0.02, 1.880, 0.036, 0.032], [-0.02, 1.884, 0.01, 0.01]], felt, 22)
  } else if (hat.style === 'bucket') {
    // The brim has an underside, so it doesn't vanish from below.
    on([[0, 1.74, 0.112, 0.094], [0, 1.705, 0.18, 0.162]], shade(felt, 0.8), 24)
    on([[0, 1.705, 0.181, 0.163], [0, 1.745, 0.12, 0.102], [0, 1.815, 0.108, 0.092], [0, 1.836, 0.09, 0.078], [0, 1.84, 0.01, 0.01]], felt, 24)
  } else if (hat.style === 'doek') {
    on([[-0.055, 1.6, 0.05, 0.062], [-0.05, 1.65, 0.066, 0.09], [-0.04, 1.71, 0.09, 0.1], [-0.006, 1.758, 0.123, 0.101], [-0.012, 1.8, 0.11, 0.092], [-0.03, 1.845, 0.072, 0.066], [-0.035, 1.86, 0.01, 0.01]], felt, 22)
    // The knot at the back.
    on([[-0.115, 1.655, 0.012, 0.02], [-0.125, 1.675, 0.03, 0.045], [-0.12, 1.7, 0.03, 0.045], [-0.11, 1.72, 0.01, 0.015]], shade(felt, 0.85), 12)
  }
}

/** A walker facing +x, about 1.76 m tall. `far` gives the light copy for people a street away. */
export function personGeometry(kind: PersonKind, bag = true, wear?: Dressed, far = false) {
  const m = new Mesher(), look: Look = kind === 'player' ? { shape: 'man', face: 'A', skin: 1, hair: 'afro01', top: 'tee', legs: 'long' } : LOOKS[kind]
  const shape = wear?.shape ?? look.shape, own = wear && MINE[shape][wear.skin], face = own?.face ?? look.face
  const skin = hex(TONES[wear?.skin ?? look.skin]), top = wear?.top.style ?? look.top, legs = wear?.legs.style ?? look.legs, shirt: Rgb = wear ? hex(wear.top.colour) : WHITE, trousers = wear ? hex(wear.legs.colour) : TROUSERS
  const hat = wear ? wear.hat : look.hat, covered = hat && hat.style !== 'none'
  let hair = own?.hair ?? look.hair
  // Big hair is tied back or cut close under a hat.
  if (covered) hair = hat.style === 'doek' ? 'none' : shape === 'man' ? 'short04' : 'ponytail01'
  const worn: Worn[] = [], put = (piece: string, colour: Rgb, print?: string) => { worn.push({ piece: `${shape}.${piece}`, colour, print: print && `${shape}.${print}` }) }
  put(`head${face}`, skin); put(`neck${face}`, skin); put(`eyes${face}`, hex(0xfafafa)); put('hands', skin)
  if (hair !== 'none') put(hair, look.grey && !wear ? hex(0x8a8580) : hex(0x1a1411))
  if (top === 'jacket') { put('jacket', shirt); put('vest', hex(wear?.top.print?.[0] ?? 0xe9e4d8)) }
  else if (top === 'hoodie' || top === 'sweater') put('sweater', shirt)
  // Printed cloth has its own colours, so it is never dyed.
  else { const print = top === 'jersey' ? 'jersey' : top === 'shirt' ? 'wax' : undefined; put('tee', print ? [0.96, 0.96, 0.96] : shirt, print); put('arms', skin) }
  if (legs === 'long') { put('jeans', trousers); put('ankles', hex(0x8d8a84)) }
  else { put('legs', skin); if (legs === 'shorts') put('shorts', trousers); else skirt(m, trousers, wear?.legs.print && hex(wear.legs.print[0])) }
  put('shoes', hex(wear?.shoes.colour ?? look.shoes ?? 0x2e2925))
  const still: [number, number] = [0, 0]
  if (covered) hatOn(m, hat, shape)
  if (top === 'hoodie') tube(m, [[-0.1, 1.4, 0, 0.02, 0.05], [-0.115, 1.44, 0, 0.05, 0.1], [-0.095, 1.5, 0, 0.066, 0.115], [-0.07, 1.55, 0, 0.05, 0.095], [-0.06, 1.57, 0, 0.02, 0.05]], shirt, LAYER.plain, 14, still)
  if (bag && (kind === 'player' || look.bag)) {
    const cloth = hex(look.bag ?? 0x7d2f28)
    tube(m, [[-0.17, 1.02, 0, 0.05, 0.11], [-0.195, 1.06, 0, 0.09, 0.14], [-0.2, 1.2, 0, 0.1, 0.15], [-0.19, 1.36, 0, 0.09, 0.14], [-0.17, 1.44, 0, 0.055, 0.1], [-0.165, 1.46, 0, 0.01, 0.02]], cloth, LAYER.plain, 14, still)
    // A pocket on the back of it.
    tube(m, [[-0.27, 1.06, 0, 0.01, 0.05], [-0.275, 1.09, 0, 0.035, 0.1], [-0.28, 1.2, 0, 0.035, 0.1], [-0.27, 1.24, 0, 0.01, 0.06]], shade(cloth, 0.8), LAYER.plain, 10, still)
  }
  return dress(worn, m.build(), far)
}
