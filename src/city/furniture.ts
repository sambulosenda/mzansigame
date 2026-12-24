/** Robots (traffic lights), street name plates, bus stops, benches and bins. */
import { distance } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import type { City, Street } from './data'
import { approaches, hasParking, junctions, leftOf, onRoad, once } from './layout'
import { Mesher, hex, shade } from './mesher'
import type { Rgb, V3 } from './mesher'
import { stopPlate, streetPlate, symbolPlate } from './plates'
import { LAYER } from './surfaces'

const YELLOW = hex(0xe0a81c), BLACK = hex(0x17191b), WHITE = hex(0xf2f1ec), POLE = hex(0x8f9698), GREEN = hex(0x1f6b45), WOOD = hex(0x7d5f42)
const PAINT: Rgb = [1, 1, 1]
type Area = [number, number, number, number]

const step = (p: Pt, d: Pt, by: number): Pt => [p[0] + d[0] * by, p[1] + d[1] * by]
const isFree = (city: City, [x, z]: Pt) => !city.collider.solidAt(x, city.ground.heightAt(x, z) + 1, z)

export type RobotPost = { at: Pt; foot: number; /** The way its lenses look. */ back: Pt; street: Street; /** The way across the road from here. */ over: Pt; /** Where its traffic waits. */ line: Pt; to: Pt }

/** Robots stand on both kerbs, facing the traffic they stop. */
export const robotPosts = once((city: City): RobotPost[] => {
  const out: RobotPost[] = []
  for (const { at: line, to, street } of approaches(city))
    for (const side of [1, -1]) {
      const at = step(line, leftOf(to), (street.width / 2 + 0.55) * side)
      if (isFree(city, at) && !out.some((o) => distance(o.at, at) < 1.2)) out.push({ at, foot: city.ground.heightAt(...at) + 0.18, back: [-to[0], -to[1]], over: step([0, 0], leftOf(to), -side), street, line, to })
    }
  return out
})

export const LENSES = [0x2fd47a, 0xf0a828, 0xe23b38], LENS = 0.12
/** The small head below, for people on foot. It looks across the road at the other kerb. The green man is below the red one. */
export const MAN = { up: 2.0, apart: 0.27, size: 0.125 }
/** Middle of the man `k` (0 green, 1 red) on a robot's pole. */
export const manAt = ({ at, foot, over }: RobotPost, k: number, out: number): V3 => [at[0] + over[0] * out, foot + MAN.up + 0.17 + k * MAN.apart, at[1] + over[1] * out]
/** Middle of lens `k` (green, orange, red from the bottom), `out` metres in front of the pole. */
export const lensAt = ({ at, foot, back }: RobotPost, k: number, out: number): V3 => [at[0] + back[0] * out, foot + 2.79 + k * 0.33, at[1] + back[1] * out]

export function addFurniture(city: City, area: (x: number, z: number) => { m: Mesher }) {
  const { ground, props } = city
  const free = (p: Pt) => isFree(city, p)
  const y = ([x, z]: Pt) => ground.heightAt(x, z) + 0.18
  const pole = (m: Mesher, p: Pt, high: number, r: number, colour: Rgb) => m.column([p[0], y(p), p[1]], r, r, high, colour, 8, true, LAYER.metal)
  /** Flat sign at height `up`, readable from both sides. `face` is the way its front looks. */
  const plate = (m: Mesher, p: Pt, face: Pt, up: number, wide: number, high: number, front: Area, back: Area | null = front) => {
    const right: Pt = [face[1], -face[0]], base = y(p) + up
    const at = (s: number, h: number, o: number): V3 => [p[0] + right[0] * s + face[0] * o, base + h, p[1] + right[1] * s + face[1] * o]
    const w = wide / 2
    m.quad(at(-w, 0, 0.02), at(w, 0, 0.02), at(w, high, 0.02), at(-w, high, 0.02), PAINT, LAYER.plates, front)
    if (back) m.quad(at(w, 0, -0.02), at(-w, 0, -0.02), at(-w, high, -0.02), at(w, high, -0.02), PAINT, LAYER.plates, back)
    else m.quad(at(w, 0, -0.02), at(-w, 0, -0.02), at(-w, high, -0.02), at(w, high, -0.02), POLE, LAYER.metal)
  }
  const meets = junctions(city), taken: Pt[] = robotPosts(city).map((r) => r.at)
  const claim = (p: Pt, room = 1.2) => free(p) && !taken.some((t) => distance(t, p) < room) && !!taken.push(p)

  // Yellow poles with white-rimmed black heads. The lit lens is drawn by RobotLights, since it changes.
  for (const post of robotPosts(city)) {
    const { at: p, foot, back, street, line, to } = post, left = leftOf(to), { m } = area(...p), right: Pt = [back[1], -back[0]]
    pole(m, p, 3.7, 0.06, YELLOW)
    m.box([p[0], foot + 2.55, p[1]], left, [0.46, 1.16, 0.07], WHITE, 'fblrt', LAYER.gloss)
    const head = step(p, back, 0.12)
    m.box([head[0], foot + 2.6, head[1]], left, [0.36, 1.06, 0.2], BLACK, 'fblrt', LAYER.gloss)
    LENSES.forEach((c, k) => {
      const [x, h, z] = lensAt(post, k, 0.225)
      const rim = Array.from({ length: 10 }, (_, i): V3 => { const a = (i / 10) * Math.PI * 2; return [x + right[0] * Math.cos(a) * LENS, h + Math.sin(a) * LENS, z + right[1] * Math.cos(a) * LENS] })
      rim.forEach((v, i) => i > 1 && m.face(rim[0], rim[i - 1], v, shade(hex(c), 0.12), LAYER.plain))
    })
    const { over } = post, box = step(p, over, 0.13)
    m.box([box[0], foot + MAN.up, box[1]], back, [0.3, 0.62, 0.14], BLACK, 'fblrtu', LAYER.gloss)
    // One-way arrow for drivers about to turn into Long Street's traffic.
    const cross = meets.find((j) => distance(j.at, line) < 22 && [j.a, j.b].some((r) => r.street.name === street.name))
    const other = cross && [cross.a, cross.b].find((r) => r.street.name !== street.name)
    if (other?.street.oneway) plate(m, step(p, back, 0.1), back, 1.95, 0.62, 0.3, symbolPlate('oneway', other.dir[0] * left[0] + other.dir[1] * left[1] > 0), null)
  }

  // A pole on one corner of each junction, carrying the names of both streets.
  for (const { at, a, b } of meets) {
    const corner = [[1, 1], [-1, -1], [1, -1], [-1, 1]].map(([s, t]) => step(step(at, a.dir, s * (b.street.width / 2 + 1.3)), b.dir, t * (a.street.width / 2 + 1.3)))
      .find((p) => (onRoad(city, p)?.d ?? 0) > 0 && onKerb(city, p) && claim(p, 0.6))
    if (!corner) continue
    const { m } = area(...corner)
    pole(m, corner, 2.95, 0.04, POLE)
    ;[a, b].forEach(({ street, dir }, k) => {
      const name = streetPlate(street.name)
      if (name) plate(m, step(corner, dir, 0.62), [-dir[1], dir[0]], 2.62 - k * 0.3, 1.16, 0.28, name)
    })
  }

  for (const stop of props.stops) {
    const on = onRoad(city, [stop.x / 10, stop.z / 10])
    if (!on || on.d > 14) continue
    const here: Pt = [stop.x / 10, stop.z / 10], side = Math.sign((here[0] - on.at[0]) * on.dir[1] - (here[1] - on.at[1]) * on.dir[0]) || 1
    const out: Pt = [on.dir[1] * side, -on.dir[0] * side], kerb = step(on.at, out, on.street.width / 2 + 0.6), { m } = area(...kerb)
    if (!claim(kerb)) continue
    pole(m, kerb, 2.9, 0.05, POLE)
    const name = stopPlate(stop.n)
    if (name) plate(m, step(kerb, out, 0.6), on.dir, 2.5, 1.12, 0.28, name)
    // Glass shelter with a bench, where the pavement is wide enough.
    const middle = step(step(kerb, on.dir, 3), out, 1.1), u = on.dir
    if (![-1.7, 0, 1.7].every((s) => [0, 0.9].every((o) => free(step(step(middle, u, s), out, o))))) continue
    const box = (s: number, o: number, up: number, size: V3, colour: Rgb, layer: number) => { const q = step(step(middle, u, s), out, o); m.box([q[0], y(middle) + up, q[1]], u, size, colour, 'fblrtu', layer) }
    for (const s of [-1.6, 1.6]) box(s, 0.55, 0, [0.09, 2.4, 0.09], POLE, LAYER.metal)
    box(0, 0, 2.4, [3.6, 0.1, 1.5], hex(0x2c3f55), LAYER.metal)
    for (const s of [-0.8, 0.8]) box(s, 0.6, 0.45, [1.5, 1.7, 0.03], hex(0x9fb6bd), LAYER.gloss)
    box(0, 0.25, 0.42, [2.4, 0.07, 0.38], WOOD, LAYER.planks)
    for (const s of [-0.9, 0.9]) box(s, 0.25, 0, [0.08, 0.42, 0.3], POLE, LAYER.metal)
  }

  for (let i = 0; i < props.benches.length; i += 2) {
    const p: Pt = [props.benches[i] / 10, props.benches[i + 1] / 10], u = onRoad(city, p, () => true)?.dir ?? [1, 0]
    if (!claim(p)) continue
    const { m } = area(...p), n = leftOf(u)
    const box = (s: number, o: number, up: number, size: V3, colour: Rgb, layer: number) => { const q = step(step(p, u, s), n, o); m.box([q[0], y(p) + up, q[1]], u, size, colour, 'fblrtu', layer) }
    for (const o of [-0.16, 0, 0.16]) box(0, o, 0.42, [1.7, 0.05, 0.13], WOOD, LAYER.planks)
    for (const h of [0.62, 0.8]) box(0, 0.26, h, [1.7, 0.13, 0.05], WOOD, LAYER.planks)
    for (const s of [-0.7, 0.7]) box(s, 0.05, 0, [0.07, 0.42, 0.42], BLACK, LAYER.metal)
  }

  const bin = (p: Pt) => {
    if (!claim(p)) return
    const { m } = area(...p), h = y(p)
    pole(m, p, 1.15, 0.035, POLE)
    m.column([p[0], h + 0.3, p[1]], 0.2, 0.24, 0.62, GREEN, 10, true, LAYER.gloss)
    m.column([p[0], h + 0.92, p[1]], 0.26, 0.2, 0.09, shade(GREEN, 0.8), 10, true, LAYER.gloss)
  }
  for (let i = 0; i < props.bins.length; i += 2) bin([props.bins[i] / 10, props.bins[i + 1] / 10])
  // Green bins on Long Street's corners, and blue parking signs between them.
  for (const { at, a, b } of meets) {
    const [long, side] = a.street.name === 'Long Street' ? [a, b] : [b, a]
    if (long.street.name !== 'Long Street') continue
    const out = leftOf(long.dir), over = long.street.width / 2 + 0.6
    for (const s of [1, -1]) {
      bin(step(step(at, long.dir, (side.street.width / 2 + 4) * s), out, over * s))
      const p = step(step(at, long.dir, side.street.width / 2 + 16), out, over * s)
      if (!hasParking(long.street) || !onKerb(city, p) || !claim(p)) continue
      const { m } = area(...p)
      pole(m, p, 2.7, 0.035, POLE)
      plate(m, p, [-long.dir[0], -long.dir[1]], 2.2, 0.42, 0.42, symbolPlate('parking'))
    }
  }
}

/** True on the pavement: off every road, but beside one. */
const onKerb = (city: City, p: Pt) => { const on = onRoad(city, p, (s) => s.kind !== 'foot'); return !!on && on.d > on.street.width / 2 + 0.3 }
