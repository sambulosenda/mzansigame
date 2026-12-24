/** What stands on St George's Mall and Adderley Street: kiosks, lanterns, tall lamps, flower sellers and the piece of the Berlin Wall. */
import type { Pt } from '../shared/geometry'
import { unpackRing } from '../shared/format'
import type { City } from './data'
import { KIOSK } from './kiosks'
import { flowerRoof } from './landmarks'
import { Mesher, hex, shade } from './mesher'
import type { Rgb, V3 } from './mesher'
import { placePlate } from './plates'
import { LAYER } from './surfaces'

const NAVY = hex(0x1d2733), YELLOW = hex(0xd9a02a), RED = hex(0x9c4038), DARK = hex(0x1f2224), GLASS = hex(0xf4ecd2)
const PETALS = [0xe04f7c, 0xf3c231, 0xf2f0ea, 0xd6402f, 0xf08a3a, 0x9a5cb8, 0xf4a9c0, 0xffe07a]

type Spot = { at: V3; axis: Pt; p: (s: number, y: number, t: number) => V3 }
/** Reads a list of x, z, angle. `t` points to the front. */
function spots(city: City, list: number[]): Spot[] {
  const out: Spot[] = []
  for (let i = 0; i < list.length; i += 3) {
    const x = list[i] / 10, z = list[i + 1] / 10, a = (list[i + 2] * Math.PI) / 180, axis: Pt = [Math.cos(a), Math.sin(a)], y = city.ground.heightAt(x, z) + 0.2
    out.push({ at: [x, y, z], axis, p: (s, h, t) => [x + axis[0] * s - axis[1] * t, y + h, z + axis[1] * s + axis[0] * t] })
  }
  return out
}
/** Takeaway kiosk: yellow posts, a hatch on both long sides and a red tin roof. */
function kiosk(m: Mesher, { p, axis }: Spot, n: number) {
  const [w, d] = KIOSK, body = hex([0x24282b, 0x7c2f2b, 0x2d5a4a][n % 3]), name = placePlate(n % 2 ? 'GATSBY & SLAP CHIPS' : 'KAAPSE KIOSK')
  m.box(p(0, 0, 0), axis, [w * 2, 1.05, d * 2], body, 'fblr', LAYER.gloss)
  m.box(p(0, 1.05, 0), axis, [w * 2 + 0.3, 0.06, d * 2 + 0.3], hex(0xc4c8c8), 'fblrtu', LAYER.metal)
  // Open on both long sides, with someone standing inside (Bystanders.tsx): tiled ends, a fryer, sauces and rolls.
  for (const s of [-w + 0.12, w - 0.12]) m.box(p(s, 1.11, 0), axis, [0.08, 1.27, d * 2 - 0.3], hex(0xe8dfc4), 'fblr', LAYER.stucco)
  m.box(p(-1.05, 1.11, 0), axis, [0.7, 0.34, 1.1], hex(0xaeb4b5), 'fblrt', LAYER.metal)
  for (const k of [1, -1]) {
    m.box(p(-0.95, 1.11, 1.05 * k), axis, [0.5, 0.2, 0.42], hex(0xc99a55), 'fblrt', LAYER.stucco)
    for (const [i, c] of [0xb8281f, 0xe0b52c, 0x8a2f1c].entries()) m.column(p(1 + i * 0.13, 1.11, 1.15 * k), 0.04, 0.015, 0.24, hex(c), 7, true, LAYER.gloss)
  }
  m.box(p(1.3, 1.11, 0), axis, [0.4, 0.95, 0.9], hex(0x9c2a24), 'fblrt', LAYER.gloss)
  for (const s of [-w, w]) for (const t of [-d, d]) m.column(p(s, 0, t), 0.07, 0.07, 2.75, YELLOW, 8, false, LAYER.gloss)
  m.box(p(0, 2.36, 0), axis, [w * 2, 0.42, d * 2], DARK, 'fblru', LAYER.gloss)
  const flat = (y0: number, y1: number, s: number, t: number, k: number, area: [number, number, number, number]) => m.quad(p(-s * k, y0, t * k), p(s * k, y0, t * k), p(s * k, y1, t * k), p(-s * k, y1, t * k), [1, 1, 1], LAYER.plates, area)
  for (const k of [1, -1]) {
    flat(2.38, 2.76, 1.15, d + 0.02, k, name)
    // Menu boards beside the hatch.
    for (const s of [-1.25, 1.25]) m.box(p(s, 1.3, (d - 0.2) * k), axis, [0.55, 0.85, 0.04], hex([0x7fa83a, 0xd9a02a][n % 2]), 'fblr', LAYER.gloss)
  }
  const o = 0.55, eave = 2.78, ridge = 3.75, a = p(-w - o, eave, d + o), b = p(w + o, eave, d + o), c = p(w + o, eave, -d - o), e = p(-w - o, eave, -d - o), tip = p(0, ridge, 0)
  for (const [q, r] of [[a, b], [b, c], [c, e], [e, a]]) {
    m.face(q, r, tip, RED, LAYER.iron, [[0, 0], [4, 0], [2, 2]])
    m.face(r, q, [tip[0], tip[1] - 0.05, tip[2]], shade(RED, 0.5), LAYER.stucco)
  }
  m.column(tip, 0.07, 0.02, 0.4, RED, 6, false, LAYER.gloss)
}

/** Dark blue post with a glass lantern and two hanging baskets of flowers. */
function lantern(m: Mesher, { at, p }: Spot, r: () => number) {
  m.column(at, 0.13, 0.11, 0.9, NAVY, 8, true, LAYER.gloss)
  m.column(p(0, 0.9, 0), 0.06, 0.05, 2.7, NAVY, 8, false, LAYER.gloss)
  m.column(p(0, 3.6, 0), 0.13, 0.22, 0.42, GLASS, 6, false, LAYER.gloss)
  m.column(p(0, 4.02, 0), 0.27, 0.05, 0.24, NAVY, 6, true, LAYER.gloss)
  for (const s of [-0.55, 0.55]) {
    const [a, b] = [p(0, 3.12, 0), p(s, 3.12, 0)]
    m.box([(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2], [(b[0] - a[0]) / Math.abs(s), (b[2] - a[2]) / Math.abs(s)], [Math.abs(s), 0.04, 0.04], NAVY, 'fbtu', LAYER.metal)
    m.column(p(s, 2.62, 0), 0.08, 0.3, 0.26, hex(0x4a3a28), 8, true, LAYER.planks)
    blooms(m, (u, v) => p(s + u * 0.3, 2.86 + (1 - u * u - v * v) * 0.12, v * 0.3), 9, 0.1, r)
  }
}

/** Low coloured domes standing in for flower heads. `where` takes two numbers from -1 to 1. */
function blooms(m: Mesher, where: (u: number, v: number) => V3, n: number, size: number, r: () => number, one?: Rgb) {
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()), k = one && r() < 0.8 ? one : hex(PETALS[Math.floor(r() * PETALS.length)])
    m.column(where(Math.cos(a) * d, Math.sin(a) * d), size, 0, size * (0.6 + r() * 0.5), shade(r() < 0.08 ? hex(0x4f7a3a) : k, 0.75 + r() * 0.3), 5, false, LAYER.stucco)
  }
}

/** Flower seller: a tent of green canvas over tiers of white buckets packed with flowers. */
function flowers(m: Mesher, { p, axis }: Spot, canvas: Rgb, tent: boolean, r: () => number) {
  for (let row = 0; row < (tent ? 3 : 2); row++) {
    if (row) m.box(p(0, 0, 0.5 - row * 0.55), axis, [3.2, row * 0.28, 0.5], hex(0x4a4238), 'fblrt', LAYER.planks)
    for (let i = 0; i < 7; i++) {
      const s = -1.4 + i * 0.47, t = 0.5 - row * 0.55, y = row * 0.28, one = hex(PETALS[Math.floor(r() * PETALS.length)])
      m.column(p(s, y, t), 0.14, 0.18, 0.34, hex([0xe9e7df, 0xe9e7df, 0x2a2d30][Math.floor(r() * 3)]), 6, false, LAYER.gloss)
      m.column(p(s, y + 0.3, t), 0.2, 0, 0.24, hex(0x4c7038), 6, false, LAYER.stucco)
      blooms(m, (u, v) => p(s + u * 0.21, y + 0.5 + (1 - u * u - v * v) * 0.12, t + v * 0.21), 9, 0.095, r, one)
    }
  }
  if (!tent) return
  for (const s of [-1.75, 1.75]) for (const t of [-1.2, 1.3]) m.box(p(s, 0, t), axis, [0.05, 2.15, 0.05], hex(0xc9cccb), 'fblr', LAYER.metal)
  for (const k of [1, -1]) {
    const q = (s: number, y: number, t: number) => p(s * k, y, 0.05 + t * k)
    m.quad(q(-1.95, 2.1, 1.45), q(1.95, 2.1, 1.45), q(1.95, 2.85, 0), q(-1.95, 2.85, 0), canvas, LAYER.stucco)
    m.quad(q(1.95, 2.07, 1.45), q(-1.95, 2.07, 1.45), q(-1.95, 2.82, 0), q(1.95, 2.82, 0), shade(canvas, 0.6), LAYER.stucco)
    m.quad(q(-1.95, 1.85, 1.46), q(1.95, 1.85, 1.46), q(1.95, 2.1, 1.45), q(-1.95, 2.1, 1.45), canvas, LAYER.stucco)
  }
}

/** Tall dark mast in the middle of the road, with a lamp out over each side. */
function mast(m: Mesher, { at, p, axis }: Spot) {
  m.column(at, 0.17, 0.14, 1.1, NAVY, 8, true, LAYER.gloss)
  m.column(p(0, 1.1, 0), 0.1, 0.07, 8.4, NAVY, 8, true, LAYER.gloss)
  for (const t of [-1, 1]) {
    m.box(p(0, 9.2, t * 0.75), axis, [0.07, 0.07, 1.5], NAVY, 'lrtu', LAYER.metal)
    m.box(p(0, 9.15, t * 1.7), axis, [0.28, 0.13, 0.75], NAVY, 'fblrtu', LAYER.metal)
    m.box(p(0, 9.13, t * 1.7), axis, [0.2, 0.02, 0.55], GLASS, 'u', LAYER.gloss)
  }
}

/** The slab of the Berlin Wall that stands at the mountain end of the Mall, without its graffiti. */
const WALL_AT: Pt = [77.5, 167.5]
function berlinWall(m: Mesher, city: City) {
  const [x, z] = WALL_AT, y = city.ground.heightAt(x, z) + 0.2, axis: Pt = [0.67, -0.742], grey = hex(0xb9b3a4)
  const p = (s: number, h: number, t: number): V3 => [x + axis[0] * s - axis[1] * t, y + h, z + axis[1] * s + axis[0] * t]
  m.box(p(0, 0, 0), axis, [1.2, 3.55, 0.2], grey, 'fblrt', LAYER.concrete)
  m.quad(p(-0.6, 0.02, 1.4), p(0.6, 0.02, 1.4), p(0.6, 0.3, 0.1), p(-0.6, 0.3, 0.1), grey, LAYER.concrete)
  for (const s of [-0.6, 0.6]) { m.face(p(s, 0, 0.1), p(s, 0.02, 1.4), p(s, 0.3, 0.1), grey, LAYER.concrete); m.face(p(s, 0.02, 1.4), p(s, 0, 0.1), p(s, 0.3, 0.1), grey, LAYER.concrete) }
}

export function addMall(city: City, area: (x: number, z: number) => { m: Mesher }, seeded: (a: number, b: number) => () => number) {
  const { props } = city, on = (s: Spot) => area(s.at[0], s.at[2]).m, dice = (s: Spot) => seeded(s.at[0], s.at[2])
  spots(city, props.kiosks).forEach((s, i) => kiosk(on(s), s, i))
  for (const s of spots(city, props.lanterns)) lantern(on(s), s, dice(s))
  for (const s of spots(city, props.masts)) mast(on(s), s)
  const roofed = unpackRing(props.flowerMarket)
  // Tents stand out on the pavement; under the roof there are only the flowers.
  spots(city, props.flowers).forEach((s, i, all) => flowers(on(s), s, hex([0x7f9a5a, 0x2f7d6a, 0x9cc0b8][i % 3]), i >= all.length - 3, dice(s)))
  if (roofed.length) flowerRoof(area(...roofed[0]).m, roofed, city.ground.heightAt)
  berlinWall(area(...WALL_AT).m, city)
}
