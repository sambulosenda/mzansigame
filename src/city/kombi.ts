/** The inside of a minibus taxi, for riding in it: walls with real openings for windows, seats, dashboard and wheel. Faces +x like the outside, driver on the right. */
import { Matrix4 } from 'three'
import type { Pt } from '../shared/geometry'
import { DOORWAY, TAXI_FLOOR } from './cab'
import { loft } from './loft'
import { Mesher, hex, shade } from './mesher'
import type { Rgb, V3 } from './mesher'
import { LAYER } from './surfaces'

const AXIS: Pt = [1, 0], FLOOR = TAXI_FLOOR
const LINING = hex(0xbcbdb8), PANEL = hex(0x85878a), RUBBER = hex(0x141516), CLOTH = hex(0x4a4e56), WEAVE = hex(0x6b7079), TRIM = hex(0x33363b), YELLOW = hex(0xd99a14), DASH = hex(0x4b4e52), COVER = hex(0x51473c), STEEL = hex(0xb9bdc0)

/** Heights of the window openings, the roof, and how the walls lean in above `BELT`. The shader below uses the same numbers. */
const [SILL, HEAD, ROOF, BELT, WALL, LEAN, BACK] = [1.28, 1.87, 2.18, 1.22, 0.875, 0.145, -2.46]
/** The windscreen's foot, and its slope: `RISE` up and `FALL` back for each metre along it. */
const FOOT: Pt = [2.14, 1.3], RISE = 0.668, FALL = 0.744
const SCREEN = { half: 0.74, low: 0.06, high: 0.94 }, REAR = { half: 0.66, low: 1.32, high: 1.8 }
/** Front windows lean with the windscreen, so they are measured from the pillar at `POST`, as if `LONG` metres reached the glass. */
const POST = 0.5, LONG = 1.45, FRONT: Pt = [0.06, 1.24]
/** Windows behind the front doors, back to front. The first of these is the sliding door on the left. */
const PANES: Pt[] = [[-0.66, 0.34], [-1.7, -0.8], [-2.36, -1.8]]
const DOOR_PANE: Pt = [DOORWAY.back + 0.1, DOORWAY.front - 0.1]

const wall = (y: number) => WALL - Math.max(0, y - BELT) * LEAN
const glassAt = (y: number) => FOOT[0] - Math.max(0, y - FOOT[1]) * (FALL / RISE)
const lean = (a: number, y: number) => POST + (a / LONG) * (glassAt(Math.min(y, 1.985)) - POST)

/** Joins rings into a skin that shows its face towards `side`. */
function skin(m: Mesher, rings: V3[][], side: (p: V3) => V3, paint: (p: V3) => { colour: Rgb; layer?: number } | null, closed = false) {
  const i = Math.floor((rings.length - 1) / 2), j = Math.floor((rings[0].length - 1) / 2), a = rings[i][j], b = rings[i + 1][j], c = rings[i][j + 1]
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], s = side(a)
  const turned = (v[1] * u[2] - v[2] * u[1]) * s[0] + (v[2] * u[0] - v[0] * u[2]) * s[1] + (v[0] * u[1] - v[1] * u[0]) * s[2] < 0
  const all = turned ? rings.map((r) => [...r].reverse()) : rings, n = all[0].length
  loft(m, all, (r, k) => { const p = all[r][k], q = all[r + 1][(k + 1) % n]; return paint([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]) }, closed)
}

/** A box with every edge rounded. `tip` leans its top back, in radians. */
function pillow(m: Mesher, [cx, cy, cz]: V3, [w, h, d]: V3, r: number, colour: Rgb, tip = 0, layer: number = LAYER.plain) {
  const c = Math.cos(tip), s = Math.sin(tip), rows: Pt[] = [[-h / 2, 9], ...[0, 0.5, 1].map((k): Pt => [-h / 2 + r * (1 - Math.cos(k * 1.571)), r * (1 - Math.sin(k * 1.571))])]
  const all = [...rows, ...rows.slice().reverse().map(([y, i]): Pt => [-y, i])]
  skin(m, all.map(([y, inset]) => {
    // Never quite to a point, or the light there has no direction to go by.
    const least = inset > 8 ? 0.0006 : 0.004, hx = Math.max(least, w / 2 - inset), hz = Math.max(least, d / 2 - inset), q = Math.min(r, hx, hz) * 0.98
    return [0, 1, 2, 3].flatMap((k) => [0, 0.5, 1].map((t): V3 => {
      const a = (k + t) * 1.571, x = Math.cos(a) * q + (k === 0 || k === 3 ? 1 : -1) * (hx - q), z = Math.sin(a) * q + (k < 2 ? 1 : -1) * (hz - q)
      return [cx + x * c - y * s, cy + x * s + y * c, cz + z]
    }))
  }), (p) => [p[0] - cx, p[1] - cy, p[2] - cz], () => ({ colour, layer }), true)
}

/** A round bar between two points. */
function rod(m: Mesher, a: V3, b: V3, r: number, colour: Rgb, layer: number = LAYER.metal) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), [x, y, z] = d.map((v) => v / l)
  const p: V3 = Math.abs(y) > 0.9 ? [1, 0, 0] : [0, 1, 0], u = [y * p[2] - z * p[1], z * p[0] - x * p[2], x * p[1] - y * p[0]], k = Math.hypot(...u), [e, f, g] = u.map((v) => v / k), w = [y * g - z * f, z * e - x * g, x * f - y * e]
  const ring = (c: V3) => Array.from({ length: 8 }, (_, i): V3 => { const t = (i / 8) * Math.PI * 2, s = Math.sin(t) * r, q = Math.cos(t) * r; return [c[0] + e * q + w[0] * s, c[1] + f * q + w[1] * s, c[2] + g * q + w[2] * s] })
  skin(m, [ring(a), ring(b)], (v) => { const t = (v[0] - a[0]) * x + (v[1] - a[1]) * y + (v[2] - a[2]) * z; return [v[0] - a[0] - x * t, v[1] - a[1] - y * t, v[2] - a[2] - z * t] }, () => ({ colour, layer }), true)
}

/** Places on a wall or window: across, up, and how far out of the kombi. */
type Face = (a: number, b: number, out: number) => V3
/** The rubber round a window. It rounds the corners of the square hole behind it. */
function gasket(m: Mesher, at: Face, [a0, a1]: Pt, [b0, b1]: Pt, r = 0.085, wide = 0.03) {
  const ring = (grow: number, round: number, out: number) => [[a1, b1, 0], [a0, b1, 1], [a0, b0, 2], [a1, b0, 3]].flatMap(([a, b, k]) => Array.from({ length: 5 }, (_, i): V3 => {
    const t = (k + i / 4) * 1.5708, x = k === 0 || k === 3 ? 1 : -1, y = k < 2 ? 1 : -1
    return at(a + x * (grow - round) + Math.cos(t) * round, b + y * (grow - round) + Math.sin(t) * round, out)
  }))
  const [o, i] = [at(a0, b0, 0), at(a0, b0, -1)], inward: V3 = [i[0] - o[0], i[1] - o[1], i[2] - o[2]]
  skin(m, [ring(wide, 0.02, 0.002), ring(wide - 0.006, 0.02, -0.014), ring(0.004, r, -0.014)], () => inward, () => ({ colour: RUBBER }), true)
  // The edge of the hole, out to the glass.
  const mid = at((a0 + a1) / 2, (b0 + b1) / 2, 0)
  skin(m, [ring(0.004, r, -0.014), ring(0, r, 0.045)], (p) => [mid[0] - p[0], mid[1] - p[1], mid[2] - p[2]], () => ({ colour: RUBBER }), true)
}
const sideFace = (s: number): Face => (a, b, out) => [a, b, (wall(b) + out) * s]
const frontFace = (s: number): Face => (a, b, out) => [lean(a, b), b, (wall(b) + out) * s]
const screenFace: Face = (a, b, out) => [FOOT[0] - b * FALL + out * RISE, FOOT[1] + b * RISE + out * FALL, a]
const rearFace: Face = (a, b, out) => [BACK - out, b, a]

/** Flat panels round an opening, facing in. */
function round(m: Mesher, at: Face, [a0, a1]: Pt, [b0, b1]: Pt, [A0, A1]: Pt, [B0, B1]: Pt, colour: Rgb) {
  const o = at(0, b0, 0), i = at(0, b0, -1)
  for (const [x0, x1, y0, y1] of [[A0, a0, B0, B1], [a1, A1, B0, B1], [a0, a1, B0, b0], [a0, a1, b1, B1]]) skin(m, [[at(x0, y0, 0), at(x0, y1, 0)], [at(x1, y0, 0), at(x1, y1, 0)]], () => [i[0] - o[0], i[1] - o[1], i[2] - o[2]], () => ({ colour }))
}

const inside = (v: number, [a, b]: Pt) => v > a && v < b
/** From the floor up one side to the middle of the roof. */
const HALF: [number, number | null][] = [[FLOOR, null], [0.8, null], [BELT, null], [SILL, null], [HEAD, null], [1.93, null], [1.985, null], [2.08, 0.7], [2.14, 0.6], [2.165, 0.42], [ROOF, 0]]
const outline = (x: (y: number) => number, inset = 0): V3[] => {
  const half = HALF.map(([y, z]): V3 => { const w = z ?? wall(y); return [x(y), y - (y > 1.9 ? inset : 0), Math.max(0, w - inset)] })
  return [...half, ...half.slice(0, -1).reverse().map(([a, y, z]): V3 => [a, y, -z])]
}
const middle = (p: V3): V3 => [0, 1.2 - p[1], -p[2]]
const lined = ([, y]: V3) => ({ colour: y < 0.8 ? shade(PANEL, 0.7) : y < BELT ? PANEL : LINING })

/** Seats: how far along each row is, and where people sit across it. The row where the player sits is lower, so it never hides the view. */
const ROWS: { x: number; at: number[]; low?: boolean }[] = [{ x: 0.2, at: [0.19, 0.62], low: true }, { x: -0.62, at: [0.19, 0.62] }, { x: -1.42, at: [-0.36, 0.6] }, { x: -2.08, at: [-0.6, -0.2, 0.2, 0.6] }, { x: 1.12, at: [-0.5, 0.42] }]
/** Seats that fold out of the way to let people through to the back. */
const FOLDED: Pt[] = [[0.2, -0.27], [-0.62, -0.25], [-1.42, 0.12]]
export const DRIVER: Pt = [1.12, 0.42]
/** Passengers' places, in the order they fill up. The last is beside the driver. */
export const PLACES: Pt[] = [[-0.62, 0.62], [-1.42, 0.6], [-1.42, -0.36], [-2.08, 0.6], [-2.08, -0.6], [1.12, -0.5]]

/** Where friends sit, best seen first: beside the driver, then the rows ahead of the back one, where the player gets in. */
export const MATES: Pt[] = [[1.12, -0.5], [-0.62, 0.19], [-0.62, 0.62], [-1.42, -0.36], [-1.42, 0.6], [-2.08, -0.6], [-2.08, 0.6]]
/** Where the friend beside the driver goes when the player takes that seat. */
export const SPARE: Pt = [-2.08, 0]

/** Where the player's eyes are, in their own seat and beside the driver. */
export const EYES: Record<'seat' | 'front', V3> = { seat: [0.26, 1.63, -0.02], front: [0.98, 1.61, -0.42] }
/** Getting in: from the back row, up between the seats, to the player's own. Forward, up and across, then how far the head is turned. */
const WAY_IN: [number, number, number, number][] = [[-2.0, 1.7, 0.12, 0.4], [-1.5, 1.71, 0.07, 0.26], [-0.85, 1.69, -0.22, 0.08], [-0.3, 1.66, -0.16, 0.02], [...EYES.seat, 0]]
/** Seconds the way in takes. */
export const LASTS = 4.4

/** A smooth line through the points of the way in, `t` from 0 to 1. */
export function wayIn(t: number) {
  const at = Math.min(0.9999, Math.max(0, t)) * (WAY_IN.length - 1), i = Math.floor(at), k = at - i, p = (n: number) => WAY_IN[Math.min(WAY_IN.length - 1, Math.max(0, n))]
  return WAY_IN[0].map((_, n) => { const [a, b, c, d] = [p(i - 1)[n], p(i)[n], p(i + 1)[n], p(i + 2)[n]]; return b + 0.5 * k * (c - a + k * (2 * a - 5 * b + 4 * c - d + k * (3 * (b - c) + d - a))) })
}

function seat(m: Mesher, x: number, z: number, wide: number, high = 0.68, headrest = true) {
  const top = high - 0.68, y = FLOOR + top / 2
  pillow(m, [x + 0.03, FLOOR + 0.4, z], [0.5, 0.15, wide], 0.05, CLOTH)
  pillow(m, [x - 0.27, y + 0.76, z], [0.11, high, wide], 0.05, CLOTH, 0.12)
  // A paler panel down the middle of the cloth, and a hard back.
  const half = wide * 0.29, up = high / 2 - 0.09, face = (h: number, k: number): V3 => [x - 0.27 + 0.0585 - h * 0.12, y + 0.76 + h, z + half * k]
  m.quad(face(-up, 1), face(-up, -1), face(up, -1), face(up, 1), WEAVE)
  m.quad([x - 0.14, FLOOR + 0.478, z + half], [x + 0.23, FLOOR + 0.478, z + half], [x + 0.23, FLOOR + 0.478, z - half], [x - 0.14, FLOOR + 0.478, z - half], WEAVE)
  pillow(m, [x - 0.312, y + 0.75, z], [0.065, high + 0.015, wide + 0.006], 0.03, TRIM, 0.12)
  if (headrest) {
    for (const k of [-0.06, 0.06]) rod(m, [x - 0.31, FLOOR + top + 1.08, z + k], [x - 0.33, FLOOR + 1.18, z + k], 0.007, STEEL)
    pillow(m, [x - 0.33, FLOOR + 1.2, z], [0.085, 0.15, 0.25], 0.035, CLOTH, 0.12)
  }
  m.box([x + 0.01, FLOOR, z], AXIS, [0.36, 0.34, wide - 0.14], TRIM, 'fblr')
}

/** Everything that stays put, without the sliding door and the steering wheel. */
export function kombiGeometry(wipers: boolean) {
  const m = new Mesher(), { front, back } = DOORWAY
  // Front doors lean forward with the windscreen. Behind them the walls run straight to the back.
  skin(m, [LONG, FRONT[1], 0.9, 0.5, FRONT[0], 0].map((a) => outline((y) => lean(a, y))), middle, (p) => {
    const a = ((p[0] - POST) / (lean(LONG, p[1]) - POST)) * LONG
    return inside(p[1], [SILL, HEAD]) && inside(a, FRONT) ? null : lined(p)
  })
  const xs = [...new Set([POST, front, back, ...PANES.flat(), -1.25, -2.1, BACK - 0.02])].sort((a, b) => b - a)
  skin(m, xs.map((x) => outline(() => x)), middle, (p) => (inside(p[1], [SILL, HEAD]) && PANES.some((w) => inside(p[0], w)) && (p[2] > 0 || p[0] < back)) || (p[2] < 0 && p[1] < 1.985 && inside(p[0], [back, front])) ? null : lined(p))
  for (const s of [1, -1]) {
    gasket(m, frontFace(s), FRONT, [SILL, HEAD])
    for (const w of s > 0 ? PANES : PANES.slice(1)) gasket(m, sideFace(s), w, [SILL, HEAD])
    // A yellow line under the windows, and an armrest and winder on each front door.
    for (const [x0, x1] of s > 0 ? [[2.0, BACK]] : [[2.0, front], [back, BACK]]) m.box([(x0 + x1) / 2, 1.185, (WALL - 0.004) * s], AXIS, [x0 - x1, 0.03, 0.012], TRIM, 'fblrtu')
    pillow(m, [1.2, 1.0, (WALL - 0.035) * s], [0.5, 0.06, 0.08], 0.025, TRIM)
    rod(m, [1.62, 0.95, (WALL - 0.01) * s], [1.62, 0.95, (WALL - 0.05) * s], 0.02, TRIM, LAYER.plain)
    rod(m, [1.62, 0.95, (WALL - 0.045) * s], [1.52, 0.9, (WALL - 0.045) * s], 0.009, STEEL)
    // Handles over the doors.
    rod(m, [0.95, 1.925, (wall(1.925) - 0.05) * s], [0.68, 1.925, (wall(1.925) - 0.05) * s], 0.012, TRIM, LAYER.plain)
    // Sun visors.
    pillow(m, [1.24, 1.965, 0.4 * s], [0.2, 0.022, 0.46], 0.01, shade(LINING, 0.8), 0.18)
  }
  // Edges of the doorway and the step.
  for (const [x, face] of [[front + 0.012, 'l'], [back - 0.012, 'r']] as const) m.box([x, FLOOR, -0.9], AXIS, [0.024, 1.58, 0.1], shade(LINING, 0.8), `${face}f`)
  m.box([(front + back) / 2, FLOOR - 0.012, -0.9], AXIS, [front - back, 0.02, 0.12], YELLOW, 'bftu')
  // Windscreen, its pillars and header, and the back wall.
  const glass: Pt = [SCREEN.low, SCREEN.high], across: Pt = [-SCREEN.half, SCREEN.half]
  round(m, screenFace, across, glass, [-0.9, 0.9], [-0.1, 1.33], LINING)
  gasket(m, screenFace, across, glass, 0.09)
  round(m, rearFace, [-REAR.half, REAR.half], [REAR.low, REAR.high], [-0.9, 0.9], [FLOOR, ROOF], LINING)
  gasket(m, rearFace, [-REAR.half, REAR.half], [REAR.low, REAR.high])
  // Ribs across the roof, a lamp, and a rail to hold on to.
  for (const x of [0.42, -0.75, -1.75]) {
    const cut = (o: number, inset: number) => outline(() => x + o, inset).slice(5, -5)
    skin(m, [cut(0.035, 0), cut(0.025, 0.014), cut(-0.025, 0.014), cut(-0.035, 0)], middle, () => ({ colour: shade(LINING, 0.82) }))
  }
  pillow(m, [-0.2, ROOF - 0.012, 0], [0.24, 0.03, 0.12], 0.012, hex(0xf4ecd8), 0, LAYER.glow)
  rod(m, [0.3, 1.99, -0.5], [-2.2, 1.99, -0.5], 0.013, STEEL)
  for (const x of [0.25, -0.75, -1.75]) rod(m, [x, 1.99, -0.5], [x, 2.15, -0.5], 0.01, STEEL)
  // Ribbed rubber floor.
  m.quad([BACK, FLOOR, 0.9], [2.1, FLOOR, 0.9], [2.1, FLOOR, -0.9], [BACK, FLOOR, -0.9], hex(0x26272a))
  for (let z = -0.8; z < 0.85; z += 0.1) m.box([-0.15, FLOOR, z], AXIS, [4.4, 0.006, 0.03], hex(0x33353a), 'fbt')
  for (const { x, at, low } of ROWS) for (const z of at) seat(m, x, z, x > 1 ? 0.5 : at.length > 3 ? 0.39 : 0.43, x > 0 ? 0.54 : 0.68, !low)
  // Between the driver and the front passenger sits whoever holds the money.
  seat(m, 1.12, -0.05, 0.36, 0.42, false)
  for (const [x, z] of FOLDED) {
    pillow(m, [x - 0.2, FLOOR + 0.4, z], [0.09, 0.42, 0.36], 0.035, CLOTH, 0.06)
    pillow(m, [x - 0.27, FLOOR + 0.42, z], [0.05, 0.46, 0.36], 0.02, TRIM, 0.06)
    rod(m, [x - 0.24, FLOOR, z], [x - 0.24, FLOOR + 0.24, z], 0.016, STEEL)
  }
  // Frames of the sliding panes.
  for (const [a, b, sides] of [[-0.02, -0.4, [1]], [-1.3, -1.62, [1, -1]]] as const) for (const k of sides) {
    for (const x of [a, (a + b) / 2, b]) m.quad([x + 0.012, SILL, (wall(SILL) + 0.012) * k], [x - 0.012, SILL, (wall(SILL) + 0.012) * k], [x - 0.012, HEAD, (wall(HEAD) + 0.012) * k], [x + 0.012, HEAD, (wall(HEAD) + 0.012) * k], RUBBER)
    if (k < 0) for (const x of [a, (a + b) / 2, b]) m.quad([x - 0.012, SILL, -wall(SILL) - 0.012], [x + 0.012, SILL, -wall(SILL) - 0.012], [x + 0.012, HEAD, -wall(HEAD) - 0.012], [x - 0.012, HEAD, -wall(HEAD) - 0.012], RUBBER)
  }
  // The way out through the roof, with its red handle.
  for (const [w, d, y, colour] of [[0.62, 0.58, 0.014, shade(LINING, 0.72)], [0.54, 0.5, 0.024, shade(LINING, 0.94)]] as const) pillow(m, [-1.25, ROOF - y, 0], [w, 0.02, d], 0.009, colour)
  pillow(m, [-1.05, ROOF - 0.05, 0], [0.03, 0.03, 0.22], 0.012, hex(0xb3202a))
  // The back of the cardboard that tells people outside where the taxi is going.
  const card = [[-0.28, 0.2], [-0.68, 0.2], [-0.68, 0.34], [-0.28, 0.34]].map(([a, b]) => screenFace(a, b, 0.012))
  m.quad(card[1], card[0], card[3], card[2], hex(0xa98a5e))

  // Dashboard, rolled over at the top, with a cloth cover.
  const line: Pt[] = [[1.92, FLOOR], [1.86, 0.62], [1.76, 0.82], [1.7, 0.9], [1.68, 1.02], [1.7, 1.11], [1.74, 1.16], [1.82, 1.19], [1.98, 1.215], [2.2, 1.24]]
  skin(m, [-0.9, -0.45, 0, 0.45, 0.9].map((z) => line.map(([x, y]): V3 => [x, y, z])), () => [-1, 0.5, 0], ([, y]) => ({ colour: y > 1.135 ? COVER : y < 0.87 ? shade(DASH, 0.7) : DASH }))
  const facing = (x: number, y: number, z: number, h: number, w: number, colour: Rgb, layer: number = LAYER.plain) => m.box([x, y, z], AXIS, [0.02, h, w], colour, 'fbltu', layer)
  pillow(m, [1.79, 1.2, 0.42], [0.2, 0.13, 0.42], 0.045, DASH)
  facing(1.688, 1.155, 0.42, 0.085, 0.34, hex(0x0c0d0e))
  for (const z of [0.33, 0.51]) facing(1.682, 1.163, z, 0.066, 0.1, hex(0x2d5b57), LAYER.glow)
  for (const z of [0.34, 0.5]) m.box([1.676, 1.17, z], AXIS, [0.012, 0.045, 0.008], hex(0xc4491c), 'fbltu', LAYER.glow)
  // Radio, vents, knobs, glovebox.
  facing(1.68, 0.95, 0, 0.075, 0.24, hex(0x0f1012)); facing(1.676, 0.985, 0.0, 0.025, 0.13, hex(0x2f86b5), LAYER.glow)
  for (const z of [-0.1, 0.1]) rod(m, [1.69, 0.985, z], [1.655, 0.985, z], 0.014, STEEL)
  for (const z of [-0.12, 0.0, 0.12, -0.74, 0.74]) { facing(1.688, 1.045, z, 0.055, 0.1, hex(0x0c0d0e)); for (const k of [0.012, 0.03]) m.box([1.678, 1.045 + k, z], AXIS, [0.012, 0.005, 0.095], hex(0x44474b), 'ltu') }
  facing(1.695, 0.915, -0.45, 0.09, 0.4, shade(DASH, 1.25)); m.box([1.68, 0.985, -0.45], AXIS, [0.012, 0.012, 0.07], STEEL, 'ltu', LAYER.metal)
  // Gear lever, which grows out of the dashboard, steering column, and the mirror on the windscreen.
  pillow(m, [1.7, 0.86, 0.17], [0.1, 0.13, 0.13], 0.03, TRIM); rod(m, [1.68, 0.88, 0.17], [1.53, 1.0, 0.17], 0.011, STEEL); pillow(m, [1.52, 1.01, 0.17], [0.05, 0.06, 0.05], 0.022, RUBBER)
  rod(m, [WHEEL.at[0], WHEEL.at[1], WHEEL.at[2]], [1.86, 0.86, WHEEL.at[2]], 0.035, TRIM, LAYER.plain)
  rod(m, [1.5, 1.93, 0], [1.44, 1.85, 0], 0.008, TRIM, LAYER.plain)
  pillow(m, [1.44, 1.835, 0], [0.03, 0.075, 0.23], 0.014, RUBBER, 0.1)
  skin(m, [[[1.418, 1.805, -0.1], [1.4185, 1.866, -0.1]], [[1.418, 1.805, 0.1], [1.4185, 1.866, 0.1]]], () => [-1, 0, 0], () => ({ colour: hex(0x20262a), layer: LAYER.gloss }))
  // Wipers. The rounder taxi for computers has its own.
  if (wipers) for (const z of [0.1, -0.52]) rod(m, [2.17, 1.33, z], [1.93, 1.57, z + 0.5], 0.008, RUBBER, LAYER.plain)
  return m.build()
}

/** The sliding door from the inside, where it sits when shut. */
export function kombiDoorGeometry() {
  const m = new Mesher(), { front, back } = DOORWAY, ys = [FLOOR, 0.8, BELT, SILL, HEAD, 1.985]
  // It sits a finger's width outside the wall and laps over the edges of the doorway.
  skin(m, [front + 0.02, DOOR_PANE[1], DOOR_PANE[0], back - 0.02].map((x) => ys.map((y): V3 => [x, y, -wall(y) - 0.008])), () => [0, 0, 1], (p) => (inside(p[1], [SILL, HEAD]) && inside(p[0], DOOR_PANE) ? null : lined(p)))
  gasket(m, sideFace(-1), DOOR_PANE, [SILL, HEAD])
  m.box([(front + back) / 2, 1.185, -(WALL - 0.004)], AXIS, [front - back - 0.03, 0.03, 0.012], TRIM, 'fblrtu')
  rod(m, [front - 0.12, 1.1, -(WALL - 0.045)], [front - 0.12, 0.88, -(WALL - 0.045)], 0.014, TRIM, LAYER.plain)
  return m.build()
}

/** Where the steering wheel is, and how far it leans from lying flat. */
export const WHEEL = { at: [1.56, 1.13, DRIVER[1]] as V3, tip: 0.82 }
/** Lies flat about the origin, so it can turn. */
export function wheelGeometry() {
  const m = new Mesher(), n = 28, R = 0.195, r = 0.014
  skin(m, Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI * 2; return Array.from({ length: 8 }, (_, j): V3 => { const b = (j / 8) * Math.PI * 2, q = R + Math.cos(b) * r; return [Math.cos(a) * q, Math.sin(b) * r, Math.sin(a) * q] }) }), (p) => { const l = Math.hypot(p[0], p[2]); return [p[0] - (p[0] / l) * R, p[1], p[2] - (p[2] / l) * R] }, () => ({ colour: RUBBER }), true)
  for (const a of [0.55, -0.55, 2.35, -2.35]) rod(m, [0, -0.02, 0], [Math.cos(a) * R, 0, Math.sin(a) * R], 0.013, TRIM, LAYER.plain)
  pillow(m, [0, -0.01, 0], [0.13, 0.04, 0.15], 0.018, TRIM)
  return m.build()
}

/** The windscreen's glass. `uv` is across and up it, from 0 to 1. */
export const windscreen = () => {
  const { half, low, high } = SCREEN, m = new Mesher(), [a, b, c, d] = [screenFace(-half, low, 0.03), screenFace(half, low, 0.03), screenFace(half, high, 0.03), screenFace(-half, high, 0.03)]
  m.quad(a, b, c, d, [1, 1, 1], LAYER.plain, [0, 0, 1, 1])
  return m.build()
}

/** The kombi the player sits in: the way from the street into it, and how far its door is open. Shared by everything drawn inside. */
export const KOMBI = { in: { value: new Matrix4() }, open: { value: 0 } }

const f = (v: number) => v.toFixed(4)
const pane = (v: string, [a, b]: Pt) => `pane(${v}, ${f(a)}, ${f(b)})`
/**
 * Light inside. The street's shadows are too coarse and too seldom drawn for a room on wheels, so the sun is followed back from
 * each point to see whether it came through a window, and light from the sky depends on how near and how big the windows are.
 */
export const KOMBI_LIGHT = {
  head: /* glsl */ `
    uniform mat4 kombi; uniform float kombiOpen;
    float pane(float v, float a, float b) { return smoothstep(a - 0.012, a + 0.012, v) * (1.0 - smoothstep(b - 0.012, b + 0.012, v)); }
    float throughWindow(vec3 p, vec3 s) {
      const float FAR = 99.0;
      float side = s.z < 0.0 ? -1.0 : 1.0, lean = ${f(LEAN)}, up = max(s.y, 0.0001);
      float tSide = (${f(WALL + LEAN * BELT)} - p.z * side - lean * p.y) / max(0.0001, abs(s.z) + lean * s.y);
      float tRoof = (${f(ROOF)} - p.y) / up;
      float d = ${f(RISE)} * s.x + ${f(FALL)} * s.y, tGlass = d > 0.0001 ? (${f(RISE * FOOT[0] + FALL * FOOT[1])} - ${f(RISE)} * p.x - ${f(FALL)} * p.y) / d : FAR;
      float tBack = s.x < -0.0001 ? (${f(BACK)} - p.x) / s.x : FAR;
      float t = min(min(tSide, tRoof), min(tGlass, tBack));
      vec3 h = p + s * max(t, 0.0);
      if (t == tRoof) return 0.0;
      if (t == tGlass) return ${pane('h.z', [-SCREEN.half, SCREEN.half])} * ${pane('h.y', [FOOT[1] + SCREEN.low * RISE, FOOT[1] + SCREEN.high * RISE])};
      if (t == tBack) return ${pane('h.z', [-REAR.half, REAR.half])} * ${pane('h.y', [REAR.low, REAR.high])};
      float a = (h.x - ${f(POST)}) * ${f(LONG)} / (${f(FOOT[0] - POST)} - max(0.0, h.y - ${f(FOOT[1])}) * ${f(FALL / RISE)});
      float across = ${pane('a', FRONT)} + ${PANES.slice(1).map((w) => pane('h.x', w)).join(' + ')} + (side > 0.0 ? ${pane('h.x', PANES[0])} : ${pane('h.x', DOOR_PANE)} * (1.0 - kombiOpen));
      float light = across * ${pane('h.y', [SILL, HEAD])};
      return side < 0.0 ? max(light, kombiOpen * ${pane('h.x', [DOORWAY.back, DOORWAY.front])} * ${pane('h.y', [FLOOR, 1.98])}) : light;
    }
    float fromWindow(vec3 p, vec3 n, vec3 a, vec3 b, float size) {
      vec3 to = clamp(p, a, b) - p;
      float d2 = dot(to, to);
      return size * (0.32 + 0.68 * dot(n, to) / sqrt(d2 + 0.0004)) / (d2 + 0.42);
    }
    /** How much of the sky's light gets to a point facing \`n\`, next to standing outside. */
    float skyInside(vec3 p, vec3 n) {
      float sum = fromWindow(p, n, vec3(-2.36, 1.28, 0.82), vec3(1.7, 1.87, 0.82), 0.3) + fromWindow(p, n, vec3(-2.36, 1.28, -0.82), vec3(1.7, 1.87, -0.82), 0.3)
        + fromWindow(p, n, vec3(1.75, 1.34, -0.74), vec3(1.75, 1.92, 0.74), 0.3) + fromWindow(p, n, vec3(-2.46, 1.32, -0.66), vec3(-2.46, 1.8, 0.66), 0.16)
        + fromWindow(p, n, vec3(-0.7, 0.4, -0.87), vec3(0.35, 1.9, -0.87), 0.35) * kombiOpen;
      return 0.5 + sum * 2.1;
    }`,
  /** Goes after every light has been added up. */
  end: /* glsl */ `
    vec3 seat = (kombi * vec4(vPlace, 1.0)).xyz, seatFacing = normalize(mat3(kombi) * inverseTransformDirection(normal, viewMatrix));
    #if NUM_DIR_LIGHTS > 0
      float beam = throughWindow(seat, normalize(mat3(kombi) * inverseTransformDirection(directionalLights[0].direction, viewMatrix)));
      // What the sun lights up lights the rest: seats and floor throw some of it back at the roof.
      vec3 thrown = directionalLights[0].color * (0.035 + 0.04 * max(0.0, -seatFacing.y));
      reflectedLight.directDiffuse *= beam;
      reflectedLight.directSpecular *= beam;
    #endif
    float reaches = skyInside(seat, seatFacing);
    reflectedLight.indirectDiffuse *= reaches;
    reflectedLight.indirectSpecular *= mix(reaches * reaches, 1.0, mirror);
    #if NUM_DIR_LIGHTS > 0
      reflectedLight.indirectDiffuse += diffuseColor.rgb * thrown * vec3(1.0, 0.9, 0.76) * (1.0 - lamps);
    #endif
    // After dark the lamp in the roof burns low.
    vec3 toLamp = vec3(-0.2, 2.1, 0.0) - seat;
    reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.72, 0.42) * lamps * 0.17 * (0.35 + 0.65 * saturate(dot(seatFacing, normalize(toLamp)))) / (0.35 + dot(toLamp, toLamp));`,
}
