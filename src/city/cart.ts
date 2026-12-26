/** The coffee cart in the Church Street mall: where it stands, its shape, and the ground it takes up. */
import type { Pt } from '../shared/geometry'
import type { Ground } from './ground'
import { Mesher, hex, shade } from './mesher'
import type { Rgb, V3 } from './mesher'
import { PAVEMENT } from './streets'
import { BOARDS } from './listing'
import { BOARDS_EACH, LAYER, boardLayer } from './surfaces'

/** Middle of the cart, near the Long Street end of the mall, with its back to the wall. */
const AT: Pt = [15, 27.7]
/** Along the counter, and out towards the people queueing. */
export const AXIS: Pt = [0.754, 0.657], OUT: Pt = [-0.657, 0.754]
/** Metres along the counter from the middle, and out from it. */
export const cartAt = (s: number, t: number): Pt => [AT[0] + AXIS[0] * s + OUT[0] * t, AT[1] + AXIS[1] * s + OUT[1] * t]
export const cartFloor = (ground: Ground) => ground.heightAt(...AT) + PAVEMENT + 0.02
export const cartRing = (): Pt[] => [cartAt(-1.3, -0.45), cartAt(1.3, -0.45), cartAt(1.3, 0.5), cartAt(-1.3, 0.5)]
/** Height of the counter, and where the machine's spout and the finished cups are. */
export const TOP = 1.0, SPOUT = { s: -0.28, t: -0.3 }, READY = { s: 0.42, t: 0.32 }

const WOOD = hex(0x8a5f3c), GREEN = hex(0x1f4a3d), STEEL = hex(0xb9bdbf), DARK = hex(0x24211e), WHITE = hex(0xf1ece0), BRASS = hex(0xb08d4a)

export function cartGeometry(ground: Ground) {
  const m = new Mesher(), y0 = cartFloor(ground)
  const p = (s: number, y: number, t: number): V3 => { const [x, z] = cartAt(s, t); return [x, y0 + y, z] }
  const box = (s: number, y: number, t: number, size: V3, c: Rgb, layer: number = LAYER.stucco, sides = 'fblrt') => m.box(p(s, y, t), AXIS, size, c, sides, layer)

  // The body: green panels in a wooden frame, on two big wheels.
  box(0, 0.3, 0, [2.4, 0.64, 0.82], GREEN, LAYER.gloss, 'fblru')
  for (const s of [-1.19, -0.4, 0.4, 1.19]) box(s, 0.28, 0, [0.06, 0.68, 0.86], WOOD, LAYER.planks)
  for (const y of [0.28, 0.88]) box(0, y, 0, [2.44, 0.06, 0.86], WOOD, LAYER.planks, 'fblrtu')
  box(0, 0.94, 0, [2.6, TOP - 0.94, 0.98], shade(WOOD, 1.25), LAYER.planks, 'fblrtu')
  for (const s of [-0.75, 0.75]) for (const k of [-1, 1]) wheel(m, p, s, 0.44 * k, k)
  for (const s of [-1.1, 1.1]) box(s, 0, 0.1, [0.06, 0.3, 0.06], DARK, LAYER.metal)
  // Name board on the front, then a chalk board of drinks at the end.
  const which = BOARDS.indexOf('KAAP KOFFIE'), row = BOARDS_EACH - 1 - (which % BOARDS_EACH)
  m.quad(p(-0.38, 0.45, 0.435), p(0.38, 0.45, 0.435), p(0.38, 0.577, 0.435), p(-0.38, 0.577, 0.435), [1, 1, 0.98], boardLayer(which), [0.004, (row + 0.02) / BOARDS_EACH, 0.996, (row + 0.98) / BOARDS_EACH])
  box(1.02, TOP, 0.2, [0.4, 0.5, 0.03], WOOD, LAYER.planks)
  m.quad(p(0.85, TOP + 0.03, 0.218), p(1.19, TOP + 0.03, 0.218), p(1.19, TOP + 0.47, 0.218), p(0.85, TOP + 0.47, 0.218), hex(0x20302a), LAYER.stucco)
  for (let i = 0; i < 6; i++) {
    const y = TOP + 0.39 - i * 0.06, w = 0.1 + ((i * 7) % 4) * 0.025
    m.quad(p(0.89, y, 0.221), p(0.89 + w, y, 0.221), p(0.89 + w, y + 0.016, 0.221), p(0.89, y + 0.016, 0.221), WHITE)
    m.quad(p(1.11, y, 0.221), p(1.15, y, 0.221), p(1.15, y + 0.016, 0.221), p(1.11, y + 0.016, 0.221), WHITE)
  }

  // Canopy on four posts.
  for (const s of [-1.2, 1.2]) for (const t of [-0.42, 0.42]) box(s, TOP, t, [0.045, 1.32, 0.045], WOOD, LAYER.planks, 'fblr')
  const eave = TOP + 1.22, ridge = eave + 0.34, cloth = hex(0xf0ece2), w = 1.45
  for (const k of [-1, 1]) {
    const d = 0.8 * k
    m.quad(p(-w * k, eave, d), p(w * k, eave, d), p(w * k, ridge, 0), p(-w * k, ridge, 0), cloth, LAYER.stripes, [0, 0, 3, 1])
    m.quad(p(-w * k, eave - 0.2, d), p(w * k, eave - 0.2, d), p(w * k, eave, d), p(-w * k, eave, d), cloth, LAYER.stripes, [0, 0, 3, 1])
    m.quad(p(w * k, eave - 0.2, d), p(-w * k, eave - 0.2, d), p(-w * k, eave, d), p(w * k, eave, d), shade(cloth, 0.6), LAYER.stripes, [0, 0, 3, 1])
    m.quad(p(w * k, eave - 0.01, d), p(-w * k, eave - 0.01, d), p(-w * k, ridge - 0.01, 0), p(w * k, ridge - 0.01, 0), shade(cloth, 0.55), LAYER.stripes, [0, 0, 3, 1])
    m.face(p(w * k, eave, d), p(w * k, eave, -d), p(w * k, ridge, 0), cloth, LAYER.stucco)
    m.face(p(w * k, eave, -d), p(w * k, eave, d), p(w * k, ridge, 0), shade(cloth, 0.6), LAYER.stucco)
  }

  // The machine: a steel body with two spouts on the barista's side, a warm rail of cups on top.
  box(-0.4, TOP + 0.05, 0.02, [0.78, 0.36, 0.4], STEEL, LAYER.metal)
  box(-0.4, TOP + 0.41, 0.02, [0.84, 0.03, 0.46], DARK, LAYER.metal, 'fblrtu')
  box(-0.4, TOP + 0.12, 0.225, [0.6, 0.2, 0.02], GREEN, LAYER.gloss)
  box(-0.4, TOP, -0.27, [0.7, 0.05, 0.22], shade(STEEL, 0.6), LAYER.metal)
  for (const s of [-0.58, SPOUT.s]) {
    m.column(p(s, TOP + 0.24, -0.27), 0.035, 0.045, 0.08, STEEL, 9, true, LAYER.metal)
    box(s, TOP + 0.23, -0.4, [0.03, 0.03, 0.2], DARK, LAYER.gloss, 'fblrtu')
  }
  m.column(p(-0.04, TOP + 0.08, -0.26), 0.008, 0.008, 0.26, STEEL, 6, false, LAYER.metal)
  for (let i = 0; i < 12; i++) cup(m, p(-0.72 + (i % 6) * 0.125, TOP + 0.44, i < 6 ? 0.1 : -0.06), WHITE, 0.07, true)
  // Grinder with its hopper of beans, sugar jar, syrup and stacks of takeaway cups.
  box(0.14, TOP, 0, [0.17, 0.3, 0.22], DARK, LAYER.gloss)
  m.column(p(0.14, TOP + 0.3, 0), 0.05, 0.1, 0.19, hex(0x3a2417), 10, true, LAYER.gloss)
  m.column(p(0.14, TOP + 0.49, 0), 0.105, 0.1, 0.02, DARK, 10, true, LAYER.gloss)
  m.column(p(0.72, TOP, 0.05), 0.05, 0.05, 0.12, WHITE, 10, true, LAYER.gloss)
  m.column(p(0.72, TOP + 0.12, 0.05), 0.052, 0.048, 0.025, BRASS, 10, true, LAYER.metal)
  for (const [s, t, n] of [[0.36, -0.12, 0.34], [0.47, -0.12, 0.26], [0.58, -0.12, 0.3]]) m.column(p(s, TOP, t), 0.03, 0.042, n, hex(0xc9a77c), 10, true, LAYER.stucco)
  m.column(p(0.02, TOP, 0.33), 0.055, 0.045, 0.13, STEEL, 10, true, LAYER.metal)
  // Tip jar at the front, and the gas bottle that keeps it all going when the power is off.
  m.column(p(0.72, TOP, 0.36), 0.05, 0.05, 0.11, hex(0x9db3b0), 10, true, LAYER.gloss)
  m.column(p(-1.5, 0, -0.25), 0.15, 0.15, 0.42, hex(0x8f9a9e), 12, true, LAYER.metal)
  m.column(p(-1.5, 0.42, -0.25), 0.15, 0.05, 0.09, hex(0x8f9a9e), 12, true, LAYER.metal)
  return m.build()
}

function cup(m: Mesher, at: V3, c: Rgb, high: number, down = false) { m.column(at, down ? 0.04 : 0.028, down ? 0.028 : 0.04, high, c, 9, true, LAYER.gloss) }

/** Spokes and a rim, facing out from one side of the cart. */
function wheel(m: Mesher, p: (s: number, y: number, t: number) => V3, s: number, t: number, k: number) {
  const N = 20, R = 0.34, at = (a: number, r: number, d: number) => p(s + Math.cos(a) * r, R + Math.sin(a) * r, t + d * k)
  const both = (a: V3, b: V3, c: V3, d: V3, colour: Rgb) => { m.quad(a, b, c, d, colour, LAYER.gloss); m.quad(b, a, d, c, colour, LAYER.gloss) }
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, b = ((i + 1) / N) * Math.PI * 2
    both(at(a, R, 0.04), at(b, R, 0.04), at(b, R - 0.05, 0.04), at(a, R - 0.05, 0.04), DARK)
    both(at(a, R, 0), at(b, R, 0), at(b, R, 0.04), at(a, R, 0.04), DARK)
    if (i % 2) continue
    const w = 0.012, dx = -Math.sin(a) * w, dy = Math.cos(a) * w, q = (r: number, e: number) => p(s + Math.cos(a) * r + dx * e, R + Math.sin(a) * r + dy * e, t + 0.03 * k)
    both(q(0.04, -1), q(R - 0.04, -1), q(R - 0.04, 1), q(0.04, 1), WOOD)
  }
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, b = ((i + 1) / 10) * Math.PI * 2; both(at(a, 0.055, 0.05), at(b, 0.055, 0.05), at(b, 0, 0.05), at(a, 0, 0.05), BRASS) }
}

/** A takeaway cup with its lid off, standing on the counter. Its drink is tinted when drawn. */
export function cupGeometry() {
  const m = new Mesher()
  m.column([0, 0, 0], 0.03, 0.043, 0.115, hex(0xe9dcc4), 14, false, LAYER.stucco)
  m.column([0, 0.03, 0], 0.0345, 0.0405, 0.05, GREEN, 14, false, LAYER.stucco)
  return m.build()
}
