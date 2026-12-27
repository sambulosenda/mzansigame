/** Trees, stalls, lamps, cars and people: small low-poly shapes drawn many times. */
import { distance, nearestOnSegment } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { seeded } from './buildings'
import type { City } from './data'
import { finish } from './finish'
import { lampPosts } from './lamps'
import { addFurniture } from './furniture'
import { addMall } from './mall'
import { addWires } from './wires'
import { LAYER } from './surfaces'
import { footings, trunk } from './footing'
import { tube } from './loft'
import { Mesher, hex, shade } from './mesher'
import type { Rgb, V3 } from './mesher'

export const TRUNK = hex(0x8a7a66), LEAF = [0x6f8a4c, 0x7d9652, 0x5f7d48, 0x8a9a58], METAL = hex(0x3b4046)
const LAMP = hex(0x8d9496)

/** A leafy card centred on `at`, shaded as part of a round crown around `heart`. */
export function card(leaves: Mesher, at: V3, heart: V3, size: number, r: () => number, colour: Rgb) {
  const a = r() * 6.3, tilt = (r() - 0.5) * 1.8, roll = r() * 6.3
  const right: V3 = [Math.cos(a), 0, Math.sin(a)], up: V3 = [-Math.sin(a) * Math.sin(tilt), Math.cos(tilt), Math.cos(a) * Math.sin(tilt)]
  const out: V3 = [at[0] - heart[0], at[1] - heart[1] + 0.6, at[2] - heart[2]], len = Math.hypot(...out) || 1
  const i = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => {
    const s = (x * Math.cos(roll) - y * Math.sin(roll)) * size, t = (x * Math.sin(roll) + y * Math.cos(roll)) * size
    return leaves.vertex([at[0] + right[0] * s + up[0] * t, at[1] + up[1] * t, at[2] + right[2] * s + up[2] * t], [out[0] / len, out[1] / len, out[2] / len], colour, (x + 1) / 4, (y + 1) / 2, 0)
  })
  leaves.tri(i[0], i[1], i[2])
  leaves.tri(i[0], i[2], i[3])
}

/** A tree on a pavement or a square: where it stands, how high it is, and a number of its own. */
export type Tree = { at: V3; high: number; own: number }

function tree(m: Mesher, leaves: Mesher, at: V3, r: () => number, high: number) {
  const colour = hex(LEAF[Math.floor(r() * LEAF.length)]), lean = (r() - 0.5) * 0.6
  const fork = high * 0.36, wide = high * 0.36
  tube(m, [[at[0], at[1] - 0.1, at[2], 0.24, 0.24], [at[0], at[1] + 0.3, at[2], 0.17, 0.17], [at[0] + lean * 0.3, at[1] + fork * 0.6, at[2], 0.14, 0.14], [at[0] + lean, at[1] + fork, at[2], 0.13, 0.13]], TRUNK, LAYER.planks)
  const heart: V3 = [at[0] + lean, at[1] + high * 0.66, at[2]]
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.28 + r(), d = wide * (0.5 + r() * 0.35), y = at[1] + high * (0.58 + r() * 0.25)
    const tip: V3 = [heart[0] + Math.cos(a) * d, y, heart[2] + Math.sin(a) * d]
    tube(m, [[at[0] + lean, at[1] + fork - 0.1, at[2], 0.1, 0.1], [(at[0] + lean + tip[0]) / 2, (at[1] + fork + y) / 2 - 0.1, (at[2] + tip[2]) / 2, 0.06, 0.06], [...tip, 0.02, 0.02]], TRUNK, LAYER.planks, 5)
  }
  for (let i = 0; i < 110; i++) {
    // Mostly near the surface of a lumpy ball, thinner in the middle.
    const a = r() * 6.283, u = r() * 1.7 - 0.7, k = Math.cbrt(0.25 + r() * 0.75) * (0.85 + 0.25 * Math.sin(a * 3 + u * 4)), flat = Math.sqrt(Math.max(0, 1 - u * u))
    const p: V3 = [heart[0] + Math.cos(a) * flat * wide * k, heart[1] + u * high * 0.3 * k, heart[2] + Math.sin(a) * flat * wide * k]
    card(leaves, p, heart, 0.42 + r() * 0.3, r, shade(colour, 0.75 + (u + 0.7) * 0.25 + r() * 0.2))
  }
}

function palm(m: Mesher, leaves: Mesher, at: V3, high: number) {
  m.blocks.push(trunk(at, 0.3))
  const bend = (y: number) => Math.sin(y / high) * 0.5
  tube(m, Array.from({ length: 8 }, (_, i): [number, number, number, number, number] => { const y = (i / 7) * high; return [at[0] + bend(y), at[1] + y, at[2], 0.3 - 0.12 * (i / 7), 0.3 - 0.12 * (i / 7)] }), hex(0x8a7558), LAYER.planks, 9)
  const top: V3 = [at[0] + bend(high), at[1] + high, at[2]]
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, lift = 1.1 - (i / 26) * 1.9, dx = Math.cos(a), dz = Math.sin(a), long = 3.1
    let prev: [number, number] | null = null, px = 0, py = 0
    for (let k = 0; k <= 5; k++) {
      const t = k / 5, slope = lift - t * 1.7
      if (k) { px += Math.cos(slope) * long / 5; py += Math.sin(slope) * long / 5 }
      const row = [-0.62, 0.62].map((w, j) => leaves.vertex([top[0] + dx * px - dz * w, top[1] + py - Math.abs(w) * 0.25, top[2] + dz * px + dx * w], [dx * 0.5, 0.8, dz * 0.5], hex(0x6f8a4a), 0.5 + t * 0.5, j, 0)) as [number, number]
      if (prev) { leaves.tri(prev[0], prev[1], row[1]); leaves.tri(prev[0], row[1], row[0]) }
      prev = row
    }
  }
}

/** Mostly white canvas, as in photographs of the market. */
const AWNINGS = [0xf0ece2, 0xe6e1d4, 0xf3f1ea, 0xd9d4c6, 0xece8dc, 0x2c5f8a, 0xe9e5d9, 0xb9566f]

function stall(m: Mesher, at: V3, axis: Pt, colour: Rgb) {
  const side: Pt = [-axis[1], axis[0]]
  const p = (s: number, y: number, t: number): V3 => [at[0] + axis[0] * s + side[0] * t, at[1] + y, at[2] + axis[1] * s + side[1] * t]
  for (const s of [-1.6, 1.6]) for (const t of [-1.2, 1.2]) m.box(p(s, 0, t), axis, [0.07, 2.2, 0.07], METAL, 'fblr')
  m.quad(p(-1.8, 2.15, 1.4), p(1.8, 2.15, 1.4), p(1.8, 2.8, 0), p(-1.8, 2.8, 0), colour, LAYER.stripes, [0, 0, 3, 1])
  m.quad(p(1.8, 2.15, -1.4), p(-1.8, 2.15, -1.4), p(-1.8, 2.8, 0), p(1.8, 2.8, 0), colour, LAYER.stripes, [0, 0, 3, 1])
  for (const k of [-1, 1]) {
    m.quad(p(-1.8 * k, 1.93, 1.4 * k), p(1.8 * k, 1.93, 1.4 * k), p(1.8 * k, 2.15, 1.4 * k), p(-1.8 * k, 2.15, 1.4 * k), colour, LAYER.stripes, [0, 0, 3, 1])
    m.quad(p(1.8 * k, 2.12, 1.4 * k), p(-1.8 * k, 2.12, 1.4 * k), p(-1.8 * k, 2.77, 0), p(1.8 * k, 2.77, 0), shade(colour, 0.5), LAYER.stucco)
  }
  // Trestle table under a cloth, crowded with small goods in rows.
  const r = seeded(at[0], at[2]), cloth = hex([0x7a2e2b, 0x274a66, 0x3d5a3c, 0xd8cdb4, 0x1f1f22][Math.floor(r() * 5)])
  m.box(p(0, 0.12, 0.45), axis, [3.1, 0.72, 1.1], cloth, 'fblrt', LAYER.stucco)
  const goods = [0x9c4a3c, 0xc79a45, 0x4d7f78, 0x6b5a80, 0xd6cfbf, 0x5f4632, 0x35424c, 0xb98560, 0xa9a08c], kind = Math.floor(r() * 3)
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < 2; j++) {
      if (r() < 0.12) continue
      const c = shade(hex(goods[Math.floor(r() * goods.length)]), 0.7 + r() * 0.4), q = p(-1.4 + i * 0.255 + r() * 0.05, 0.84, 0.2 + j * 0.42), high = 0.05 + r() * 0.24
      if (kind === 0) m.column(q, 0.05 + r() * 0.04, 0.03 + r() * 0.07, high + 0.06, c, 5, true, LAYER.gloss)
      else if (kind === 1) m.box(q, axis, [0.2, high * 0.4, 0.27], c, 'fblrt', LAYER.stucco)
      else { m.column(q, 0.07, 0.05, high, c, 5, true, LAYER.planks); m.column([q[0], q[1] + high, q[2]], 0.055, 0.02, 0.1, shade(c, 0.7), 5, true, LAYER.planks) }
    }
  // Shirts and cloths hung along the back.
  m.block(p(0, 0.6, -1.1), axis, 3.2, 0.1, 1.4)
  m.box(p(0, 2.02, -1.1), axis, [3.3, 0.03, 0.03], METAL, 'fbtu')
  for (let i = 0; i < 9; i++) {
    const s = -1.4 + i * 0.35, long = 0.75 + r() * 0.6, c = shade(hex(goods[Math.floor(r() * goods.length)]), 0.75 + r() * 0.3), w = 0.16, t = -1.1 + (r() - 0.5) * 0.08
    m.quad(p(s - w, 2.02 - long, t), p(s + w, 2.02 - long, t + 0.03), p(s + w, 2.02, -1.1), p(s - w, 2.02, -1.1), c, LAYER.stucco)
    m.quad(p(s + w, 2.02 - long, t + 0.03), p(s - w, 2.02 - long, t), p(s - w, 2.02, -1.1), p(s + w, 2.02, -1.1), c, LAYER.stucco)
  }
  if (r() > 0.4) m.box(p(1.15, 0, -0.55), axis, [0.55, 0.38, 0.4], hex(0x9a7a54), 'fblrt', LAYER.planks)
}

const built = new WeakMap<City, ReturnType<typeof build>>()
/** Everything that stands still, merged by area so the camera can skip what it can't see, and the ground each thing takes up. */
export const buildFixtures = (city: City) => { const had = built.get(city) ?? build(city); built.set(city, had); return had }

function build(city: City) {
  // Computers swap these for finer ones once those have arrived, so there they are kept apart.
  const apart = !!finish.parts, areas = new Map<string, { m: Mesher; leaves: Mesher; wood: Mesher; crowns: Mesher; trees: Tree[] }>()
  const area = (x: number, z: number) => {
    const key = `${Math.floor(x / 400)},${Math.floor(z / 400)}`
    const m = areas.get(key) ?? { m: new Mesher(true), leaves: new Mesher(), wood: new Mesher(), crowns: new Mesher(), trees: [] }
    areas.set(key, m)
    return m
  }
  const { props, ground, collider } = city
  const at = (list: number[], i: number): V3 => [list[i] / 10, ground.heightAt(list[i] / 10, list[i + 1] / 10), list[i + 1] / 10]
  for (let i = 0; i < props.trees.length; i += 2) {
    const p = at(props.trees, i)
    if (collider.solidAt(p[0], p[1] + 1, p[2])) continue
    const a = area(p[0], p[2]), r = seeded(p[0], p[2]), high = 5.5 + r() * 3.5
    a.m.blocks.push(trunk(p, 0.2))
    a.trees.push({ at: p, high, own: seeded(p[2], p[0])() })
    tree(apart ? a.wood : a.m, apart ? a.crowns : a.leaves, p, r, high)
  }
  addFurniture(city, area)
  addMall(city, area, seeded)
  addWires(city, area)
  for (let i = 0; i < props.palms.length; i += 2) {
    const p = at(props.palms, i), a = area(p[0], p[2])
    palm(a.m, a.leaves, p, 8.5 + seeded(p[0], p[2])() * 3)
  }
  for (let i = 0; i < props.bollards.length; i += 2) {
    const p = at(props.bollards, i)
    area(p[0], p[2]).m.column([p[0], p[1] + 0.18, p[2]], 0.14, 0.1, 0.62, hex(0xd8d3c6), 7, true, LAYER.concrete)
  }
  for (let i = 0; i < props.stalls.length; i += 3) {
    const a = (props.stalls[i + 2] * Math.PI) / 180
    const p = at(props.stalls, i)
    stall(area(p[0], p[2]).m, p, [Math.cos(a), Math.sin(a)], hex(AWNINGS[Math.floor(seeded(p[0], p[2])() * AWNINGS.length)]))
  }
  // Lamp posts down both sides of Long Street, and the palm outside the Palm Tree Mosque.
  for (const { foot: [x, y, z], over: d } of lampPosts(city)) {
    const { m } = area(x, z)
    const reach = (t: number): V3 => [x + d[0] * t, 0, z + d[1] * t]
    m.column([x, y, z], 0.12, 0.1, 0.9, LAMP, 8, false, LAYER.metal)
    m.column([x, y + 0.9, z], 0.07, 0.05, 5.9, LAMP, 8, false, LAYER.metal)
    for (let k = 0; k < 4; k++) {
      const [p0, p1] = [reach(k * 0.35), reach((k + 1) * 0.35)], h = (t: number) => y + 6.75 + Math.sin(t * 1.1) * 0.35
      m.box([(p0[0] + p1[0]) / 2, h(k * 0.35 + 0.17), (p0[2] + p1[2]) / 2], d, [0.4, 0.06, 0.06], LAMP, 'fbtu', LAYER.metal)
    }
    const head = reach(1.55)
    m.box([head[0], y + 7.05, head[2]], d, [0.65, 0.11, 0.24], LAMP, 'fblrtu', LAYER.metal)
  }
  const mosque = city.near.find((b) => b.hero === 1)
  if (mosque) {
    const x = mosque.ring.reduce((s, p) => s + p[0], 0) / mosque.ring.length, z = mosque.ring.reduce((s, p) => s + p[1], 0) / mosque.ring.length
    const kerb = nearestOnRoute(city.route, [x, z]), len = distance(kerb.at, [x, z])
    const out: Pt = [(x - kerb.at[0]) / len, (z - kerb.at[1]) / len]
    const px = kerb.at[0] + out[0] * 7 - out[1] * 3.5, pz = kerb.at[1] + out[1] * 7 + out[0] * 3.5, a = area(px, pz)
    palm(a.m, a.leaves, [px, ground.heightAt(px, pz), pz], 10.5)
  }
  return [...areas.values()].map(({ m, leaves, wood, crowns, trees }) => ({ solid: m.build(), leaves: leaves.empty ? null : leaves.build(), trees, plain: wood.empty ? null : { solid: wood.build(), leaves: crowns.build() }, footings: footings(m.blocks, ground.heightAt) }))
}

function nearestOnRoute(route: Pt[], p: Pt) {
  let d = Infinity, at = route[0]
  for (let i = 1; i < route.length; i++) {
    const q = nearestOnSegment(p, route[i - 1], route[i])
    if (distance(p, q) < d) { d = distance(p, q); at = q }
  }
  return { at, d }
}

/** Calls back every `gap` metres along a line, with position and direction. */
export function walkLine(line: Pt[], gap: number, visit: (p: Pt, dir: Pt, i: number) => void, start = gap / 2) {
  let next = start, done = 0, n = 0
  for (let i = 1; i < line.length; i++) {
    const len = distance(line[i - 1], line[i]), d: Pt = [(line[i][0] - line[i - 1][0]) / len, (line[i][1] - line[i - 1][1]) / len]
    for (; next < done + len; next += gap) visit([line[i - 1][0] + d[0] * (next - done), line[i - 1][1] + d[1] * (next - done)], d, n++)
    done += len
  }
}

export type Path = ReturnType<typeof createPath>
/** Looks up a point by distance along a line. */
export function createPath(line: Pt[]) {
  const at = [0]
  for (let i = 1; i < line.length; i++) at.push(at[i - 1] + distance(line[i - 1], line[i]))
  const length = at[at.length - 1]
  return {
    length,
    sample(d: number) {
      const s = ((d % length) + length) % length
      let i = 1, last = at.length - 1
      while (i < last) { const mid = (i + last) >> 1; if (at[mid] < s) i = mid + 1; else last = mid }
      const t = (s - at[i - 1]) / (at[i] - at[i - 1] || 1), a = line[i - 1], b = line[i], len = distance(a, b) || 1
      return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / len, dz: (b[1] - a[1]) / len }
    },
  }
}
