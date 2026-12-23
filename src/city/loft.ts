/** Smooth shapes stretched over a row of outlines, for car bodies, people and tree trunks. */
import type { Pt } from '../shared/geometry'
import { Mesher, hex } from './mesher'
import type { Rgb, V3 } from './mesher'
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

function body(m: Mesher, stations: Station[], paint: (i: number, j: number) => Paint) {
  const rings = stations.map(([x, w, low, belt, top, rw]): V3[] => {
    const mid = low + (belt - low) * 0.5
    const half: [number, number][] = [[low, w * 0.86], [low + 0.09, w * 0.97], [mid, w], [belt - 0.05, w * 0.985], [belt, w * 0.955], [top - Math.min(0.07, (top - belt) * 0.3), rw], [top, rw * 0.72], [top + 0.012, 0]]
    return [...half.map(([y, z]): V3 => [x, y, z]), ...half.slice(0, -1).reverse().map(([y, z]): V3 => [x, y, -z])]
  })
  // Mirrored halves share the same paint rule.
  const last = rings[0].length - 2
  loft(m, rings, (i, j) => paint(i, j > last / 2 ? last - j : j), false)
  for (const [ring, face] of [[rings[0], 1], [rings[rings.length - 1], -1]] as const) {
    const y = (stations[face > 0 ? 0 : stations.length - 1][2] + stations[face > 0 ? 0 : stations.length - 1][4]) / 2, c: V3 = [ring[0][0], y, 0]
    for (let j = 0; j + 1 < ring.length; j++) face > 0 ? m.face(c, ring[j + 1], ring[j], WHITE, LAYER.gloss) : m.face(c, ring[j], ring[j + 1], WHITE, LAYER.gloss)
  }
}

function wheel(m: Mesher, x: number, z: number, r: number) {
  const side = Math.sign(z), n = 18
  const ring = (rad: number, out: number): V3[] => Array.from({ length: n }, (_, i): V3 => {
    const a = (i / n) * Math.PI * 2 * -side
    return [x + Math.cos(a) * rad, r + Math.sin(a) * rad, z + out * side]
  })
  const disc = (rad: number, out: number, colour: Rgb, layer: number) => ring(rad, out).forEach((p, i, all) => m.face([x, r, z + out * side], all[(i + 1) % n], p, colour, layer))
  // Dark wheel arch behind, then tyre, rim and spokes.
  ring(r + 0.055, -0.012).forEach((p, i, all) => m.face([x, r, z - 0.012 * side], all[(i + 1) % n], p, BLACK))
  loft(m, [ring(r * 0.6, -0.23), ring(r - 0.03, -0.22), ring(r, -0.18), ring(r, 0.0), ring(r - 0.03, 0.03), ring(r * 0.7, 0.035)], () => ({ colour: TYRE }))
  // Bright lip, dark well, then five pairs of spokes standing proud of it.
  loft(m, [ring(r * 0.7, 0.036), ring(r * 0.63, 0.034), ring(r * 0.6, 0.005)], () => ({ colour: RIM, layer: LAYER.metal }))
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

/** Lamps, grille, bumpers and plates. `nose` and `tail` are the ends of the body, `z` how far out the lamps sit. */
function lights(m: Mesher, nose: number, tail: number, y: number, z: number, back: number) {
  for (const s of [-1, 1]) {
    m.box([nose - 0.02, y - 0.02, z * s], AXIS, [0.2, 0.15, 0.34], hex(0xdfe6ea), 'frblt', LAYER.gloss)
    m.box([nose + 0.085, y + 0.015, z * s], AXIS, [0.01, 0.08, 0.2], hex(0x59646b), 'r', LAYER.metal)
    m.box([tail, back, z * s * 1.03], AXIS, [0.12, 0.2, 0.2], hex(0x8e1515), 'fblrt', LAYER.gloss)
    m.box([nose + 0.1, y - 0.27, z * s * 1.05], AXIS, [0.08, 0.08, 0.14], hex(0xc9cfd2), 'r', LAYER.gloss)
  }
  m.box([nose + 0.06, y, 0], AXIS, [0.1, 0.11, z * 1.25], BLACK, 'rtu')
  for (const k of [0.025, 0.065]) m.box([nose + 0.075, y + k, 0], AXIS, [0.08, 0.012, z * 1.2], RIM, 'rt', LAYER.metal)
  // Bumpers wrap the full width, so the car doesn't hang over its wheels.
  m.box([nose - 0.02, y - 0.36, 0], AXIS, [0.28, 0.25, z * 2.9], hex(0x1d1f21), 'rfbtlu', LAYER.stucco)
  m.box([tail + 0.03, back - 0.42, 0], AXIS, [0.24, 0.24, z * 2.9], hex(0x1d1f21), 'lfbtru', LAYER.stucco)
  for (const x of [nose + 0.125, tail - 0.1]) m.box([x, x > 0 ? y - 0.24 : back - 0.16, 0], AXIS, [0.03, 0.11, 0.5], hex(0xe8e6da), x > 0 ? 'r' : 'l')
}

export type CarShape = 'hatch' | 'sedan' | 'suv'

/** Parked car facing +x. White parts take each copy's own colour. */
export function carGeometry(shape: CarShape) {
  const m = new Mesher(), up = shape === 'suv' ? 0.2 : 0
  const cabin: Station[] = shape === 'sedan'
    ? [[0.25, 0.86, 0.22, 0.91, 1.4, 0.6], [-0.5, 0.86, 0.22, 0.92, 1.45, 0.62], [-0.6, 0.86, 0.22, 0.92, 1.45, 0.62], [-1.15, 0.86, 0.22, 0.93, 1.38, 0.59], [-1.75, 0.84, 0.23, 0.95, 1.0, 0.66], [-2.15, 0.8, 0.26, 0.93, 0.97, 0.64], [-2.25, 0.72, 0.34, 0.8, 0.84, 0.6]]
    : [[0.3, 0.85, 0.22 + up, 0.92 + up, 1.43 + up * 1.4, 0.62], [-0.45, 0.85, 0.22 + up, 0.94 + up, 1.49 + up * 1.4, 0.64], [-0.55, 0.85, 0.22 + up, 0.94 + up, 1.49 + up * 1.4, 0.64], [-1.4, 0.84, 0.22 + up, 0.97 + up, 1.43 + up * 1.4, 0.61], [-1.82, 0.8, 0.26 + up, 0.95 + up, 1.03 + up, 0.66], [-1.95, 0.72, 0.34 + up, 0.82 + up, 0.86 + up, 0.6]]
  const stations: Station[] = [
    [2.0, 0.62, 0.32 + up, 0.6 + up, 0.64 + up, 0.5], [1.92, 0.74, 0.25 + up, 0.69 + up, 0.73 + up, 0.6], [1.6, 0.82, 0.22 + up, 0.78 + up, 0.83 + up, 0.64], [1.02, 0.85, 0.22 + up, 0.88 + up, 0.93 + up, 0.68], ...cabin,
  ]
  const first = 3, end = first + cabin.length - 2 - (shape === 'sedan' ? 1 : 0)
  body(m, stations, (i, j) => {
    const inCabin = i >= first && i < end, pillar = i === first + 2
    if (inCabin && j === 4) return { colour: pillar ? BLACK : GLASS, layer: LAYER.gloss }
    if ((i === first || i === end - 1) && j >= 5) return { colour: GLASS, layer: LAYER.gloss }
    return j === 0 ? { colour: BLACK } : { colour: WHITE, layer: LAYER.gloss }
  })
  const back = shape === 'sedan' ? -2.17 : -1.86, r = shape === 'suv' ? 0.36 : 0.31
  for (const x of [1.22, shape === 'sedan' ? -1.35 : -1.18]) for (const s of [-1, 1]) wheel(m, x, 0.86 * s, r)
  lights(m, 1.86, back, 0.6 + up, 0.52, 0.72 + up)
  for (const s of [-1, 1]) {
    m.box([0.72, 0.9 + up, 0.93 * s], AXIS, [0.12, 0.13, 0.2], WHITE, 'fblrt', LAYER.gloss)
    for (const x of [-0.1, -0.95]) m.box([x, 0.76 + up, 0.856 * s], AXIS, [0.2, 0.03, 0.03], BLACK, 'fbt')
  }
  return m.build()
}

/** Minibus taxi: long white 16-seater with a yellow stripe, facing +x. */
export function taxiGeometry() {
  const m = new Mesher()
  const side = (x: number): Station => [x, 0.94, 0.3, 1.2, 2.12, 0.8]
  const stations: Station[] = [
    [2.68, 0.76, 0.42, 0.86, 0.92, 0.6], [2.6, 0.86, 0.33, 0.98, 1.06, 0.7], [2.25, 0.92, 0.3, 1.12, 1.24, 0.76], [1.5, 0.94, 0.3, 1.2, 2.02, 0.76], side(1.4), side(0.45), side(0.35), side(-0.7), side(-0.8), side(-1.8), side(-1.9), side(-2.45),
    [-2.62, 0.92, 0.32, 1.18, 2.0, 0.76], [-2.68, 0.86, 0.42, 1.05, 1.12, 0.74],
  ]
  body(m, stations, (i, j) => {
    const pillar = [3, 5, 7, 9, 11].includes(i)
    if (j === 4 && i >= 2 && i < 12) return { colour: pillar ? WHITE : GLASS, layer: LAYER.gloss }
    if ((i === 2 || i === 12) && j >= 5) return { colour: GLASS, layer: LAYER.gloss }
    return j === 0 ? { colour: BLACK } : { colour: j === 3 && i > 1 ? hex(0xe8ae12) : WHITE, layer: LAYER.gloss }
  })
  for (const x of [1.72, -1.6]) for (const s of [-1, 1]) wheel(m, x, 0.95 * s, 0.35)
  lights(m, 2.56, -2.62, 0.78, 0.6, 1.0)
  for (const s of [-1, 1]) m.box([2.0, 1.2, 1.05 * s], AXIS, [0.1, 0.28, 0.2], BLACK, 'fblrt', LAYER.gloss)
  return m.build()
}

/** Colours the person material swaps for each walker. */
export const SKIN: Rgb = [1, 0, 0], TROUSERS: Rgb = [0, 1, 0]

/**
 * A walker facing +x, 1.75 m tall. `uv` tells the shader how each part swings:
 * x is direction and strength, y the height of the joint.
 */
export function personGeometry(kind: 'man' | 'woman' | 'player') {
  const m = new Mesher(), woman = kind === 'woman'
  const shoes = hex(0x26221f), hair = hex(0x14100e), hip = woman ? 0.155 : 0.145, chest = woman ? 0.175 : 0.205
  for (const s of [-1, 1]) {
    const uv: [number, number] = [s * 0.5, 0.92], z = 0.088 * s
    tube(m, [[0.0, 0.08, z, 0.05, 0.048], [-0.012, 0.28, z, 0.06, 0.055], [0, 0.48, z, 0.062, 0.058], [0.004, 0.7, z, 0.082, 0.076], [0, 0.93, z * 0.9, 0.1, 0.09]], TROUSERS, LAYER.plain, 8, uv)
    tube(m, [[0.05, 0.0, z, 0.13, 0.045], [0.05, 0.05, z, 0.13, 0.05], [0.02, 0.1, z, 0.075, 0.048], [0, 0.12, z, 0.05, 0.04]], kind === 'player' ? hex(0xe9e6de) : shoes, LAYER.plain, 8, uv)
    const arm: [number, number] = [-s * 0.42, 1.4], a = (chest + 0.022) * s
    tube(m, [[0, 1.12, a * 1.06, 0.042, 0.04], [0, 1.28, a * 1.02, 0.052, 0.05], [0, 1.39, a * 0.94, 0.066, 0.06], [0, 1.455, a * 0.72, 0.055, 0.055], [0, 1.475, a * 0.5, 0.02, 0.03]], WHITE, LAYER.plain, 8, arm)
    tube(m, [[0.07, 0.76, a * 1.12, 0.018, 0.03], [0.07, 0.83, a * 1.13, 0.032, 0.026], [0.05, 0.89, a * 1.12, 0.026, 0.026], [0.01, 1.1, a * 1.07, 0.037, 0.036], [0, 1.14, a * 1.06, 0.036, 0.034]], SKIN, LAYER.plain, 8, arm)
  }
  const still: [number, number] = [0, 0]
  tube(m, [[0, 0.84, 0, 0.085, hip - 0.01], [0, 0.88, 0, 0.108, hip + 0.008], [0, 0.95, 0, 0.115, hip + 0.015]], TROUSERS, LAYER.plain, 12, still)
  tube(m, [[0, 0.95, 0, 0.115, hip + 0.015], [0.005, 1.08, 0, 0.1, woman ? 0.13 : 0.155], [0.015, 1.26, 0, 0.118, chest - 0.01], [0.005, 1.4, 0, 0.105, chest], [0, 1.47, 0, 0.07, chest * 0.62], [0, 1.5, 0, 0.055, 0.06]], WHITE, LAYER.plain, 12, still)
  tube(m, [[0, 1.46, 0, 0.05, 0.05], [0.012, 1.55, 0, 0.048, 0.048], [0.035, 1.575, 0, 0.065, 0.05], [0.03, 1.63, 0, 0.09, 0.068], [0.022, 1.7, 0, 0.096, 0.075], [0.01, 1.75, 0, 0.088, 0.07], [0, 1.79, 0, 0.04, 0.035]], SKIN, LAYER.plain, 12, still)
  tube(m, woman
    ? [[-0.075, 1.42, 0, 0.035, 0.075], [-0.06, 1.55, 0, 0.06, 0.088], [-0.03, 1.66, 0, 0.085, 0.09], [-0.012, 1.74, 0, 0.1, 0.086], [0, 1.795, 0, 0.066, 0.055], [0, 1.815, 0, 0.01, 0.01]]
    : [[-0.05, 1.62, 0, 0.055, 0.073], [-0.022, 1.7, 0, 0.088, 0.083], [-0.004, 1.755, 0, 0.1, 0.082], [0, 1.795, 0, 0.066, 0.055], [0, 1.81, 0, 0.01, 0.01]], hair, LAYER.plain, 12, still)
  // Face: nose, brows, eyes, mouth and ears, small enough to read as features rather than shapes.
  const dot = (x: number, y: number, z: number, rx: number, ry: number, rz: number, colour: Rgb) =>
    tube(m, [[x, y - ry, z, 0.001, 0.001], [x, y - ry * 0.6, z, rx * 0.8, rz * 0.8], [x, y, z, rx, rz], [x, y + ry * 0.6, z, rx * 0.8, rz * 0.8], [x, y + ry, z, 0.001, 0.001]], colour, LAYER.plain, 7, still)
  tube(m, [[0.112, 1.628, 0, 0.022, 0.019], [0.118, 1.642, 0, 0.022, 0.017], [0.112, 1.685, 0, 0.012, 0.009]], SKIN, LAYER.plain, 7, still)
  dot(0.106, 1.598, 0, 0.012, 0.008, 0.025, hex(0x5a2f29))
  for (const s of [-1, 1]) {
    dot(0.098, 1.684, 0.032 * s, 0.013, 0.006, 0.012, hex(0xb8aea4))
    dot(0.106, 1.684, 0.031 * s, 0.0075, 0.0065, 0.0065, hex(0x120c08))
    dot(0.103, 1.704, 0.033 * s, 0.012, 0.005, 0.02, hair)
    if (!woman) dot(0.014, 1.672, 0.078 * s, 0.018, 0.03, 0.01, SKIN)
    // A shirt collar breaks up the plain cloth.
    if (kind === 'man') dot(0.075, 1.487, 0.028 * s, 0.03, 0.02, 0.03, hex(0xe9e4d8))
  }
  tube(m, [[0, 0.925, 0, 0.119, hip + 0.017], [0, 0.965, 0, 0.12, hip + 0.017]], hex(0x2a1d14), LAYER.gloss, 12, still)
  if (kind !== 'man') tube(m, [[-0.17, 1.0, 0, 0.07, 0.12], [-0.19, 1.08, 0, 0.1, 0.15], [-0.18, 1.3, 0, 0.09, 0.145], [-0.15, 1.42, 0, 0.05, 0.1], [-0.15, 1.44, 0, 0.01, 0.02]], kind === 'player' ? hex(0x7d2f28) : hex(0x3b3f46), LAYER.plain, 10, still)
  return m.build()
}
