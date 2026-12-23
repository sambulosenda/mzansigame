/** Trees, stalls, lamps, cars and people: small low-poly shapes drawn many times. */
import { distance, nearestOnSegment } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { seeded } from './buildings'
import type { City } from './data'
import { LAYER } from './surfaces'
import { Mesher, hex, shade } from './mesher'
import type { Rgb, V3 } from './mesher'

const TRUNK = hex(0x6e5a45), LEAF = [0x5f7f3f, 0x6f8f45, 0x517440, 0x7b9450], METAL = hex(0x3b4046), WHITE = hex(0xffffff)
const AXIS: Pt = [1, 0]

function tree(m: Mesher, at: V3, r: () => number) {
  const high = 5 + r() * 3.5, colour = hex(LEAF[Math.floor(r() * LEAF.length)])
  m.column(at, 0.22, 0.14, high * 0.5, TRUNK, 5)
  for (let i = 0; i < 3; i++) {
    const a = r() * 6.3, d = r() * 0.9, s = 1.5 + r() * 0.8
    const c: V3 = [at[0] + Math.cos(a) * d, at[1] + high * (0.42 + i * 0.16), at[2] + Math.sin(a) * d]
    m.column(c, s * 0.65, s, s * 0.7, shade(colour, 0.82 + i * 0.08), 6)
    m.column([c[0], c[1] + s * 0.7, c[2]], s, 0, s * 0.9, shade(colour, 0.95 + i * 0.1), 6)
  }
}

function palm(m: Mesher, at: V3, high: number) {
  m.column(at, 0.32, 0.2, high, hex(0x8a7558), 6)
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a), y = at[1] + high
    const p = (out: number, h: number, side: number): V3 => [at[0] + dx * out - dz * side, y + h, at[2] + dz * out + dx * side]
    for (const flip of [1, -1]) {
      const strip = (o0: number, h0: number, w0: number, o1: number, h1: number, w1: number) => {
        const q: [V3, V3, V3, V3] = [p(o0, h0, -w0), p(o0, h0, w0), p(o1, h1, w1), p(o1, h1, -w1)]
        if (flip > 0) m.quad(q[1], q[0], q[3], q[2], hex(0x5d8a45))
        else m.quad(...q, hex(0x46703a))
      }
      strip(0.1, 0.1, 0.15, 1.5, 0.55, 0.42)
      strip(1.5, 0.55, 0.42, 3, -0.7, 0.08)
    }
  }
}

function stall(m: Mesher, at: V3, axis: Pt, colour: Rgb) {
  const side: Pt = [-axis[1], axis[0]]
  const p = (s: number, y: number, t: number): V3 => [at[0] + axis[0] * s + side[0] * t, at[1] + y, at[2] + axis[1] * s + side[1] * t]
  for (const s of [-1.6, 1.6]) for (const t of [-1.2, 1.2]) m.box(p(s, 0, t), axis, [0.07, 2.2, 0.07], METAL, 'fblr')
  m.quad(p(-1.8, 2.15, 1.4), p(1.8, 2.15, 1.4), p(1.8, 2.8, 0), p(-1.8, 2.8, 0), colour, LAYER.stripes, [0, 0, 3, 1])
  m.quad(p(1.8, 2.15, -1.4), p(-1.8, 2.15, -1.4), p(-1.8, 2.8, 0), p(1.8, 2.8, 0), colour, LAYER.stripes, [0, 0, 3, 1])
  m.box(p(0, 0, 0.5), axis, [3, 0.85, 1], hex(0x8a6b4d), 'fblrt')
  for (let i = 0; i < 5; i++) m.box(p(-1.2 + i * 0.6, 0.85, 0.5), axis, [0.4, 0.15 + (i % 3) * 0.14, 0.6], hex([0xd9483b, 0xf0b429, 0x2f8f83, 0x7a4fa3, 0xe0e0d8][i]), 'fblrt')
}

/** Everything that stands still, merged by area so the camera can skip what it can't see. */
export function buildFixtures(city: City) {
  const areas = new Map<string, Mesher>()
  const area = (x: number, z: number) => {
    const key = `${Math.floor(x / 400)},${Math.floor(z / 400)}`
    const m = areas.get(key) ?? new Mesher()
    areas.set(key, m)
    return m
  }
  const { props, ground, collider } = city
  const at = (list: number[], i: number): V3 => [list[i] / 10, ground.heightAt(list[i] / 10, list[i + 1] / 10), list[i + 1] / 10]
  for (let i = 0; i < props.trees.length; i += 2) {
    const p = at(props.trees, i)
    if (!collider.solidAt(p[0], p[1] + 1, p[2])) tree(area(p[0], p[2]), p, seeded(p[0], p[2]))
  }
  for (let i = 0; i < props.signals.length; i += 2) {
    const p = at(props.signals, i)
    // Signals are mapped in the middle of the road; stand them on the kerb.
    const [x, z] = toKerb(city, [p[0], p[2]])
    if (collider.solidAt(x, p[1] + 1, z)) continue
    const y = ground.heightAt(x, z), m = area(x, z)
    m.box([x, y, z], AXIS, [0.12, 3, 0.12], METAL, 'fblr')
    m.box([x, y + 2.7, z], AXIS, [0.34, 0.95, 0.34], hex(0x1d1f22), 'fblrt')
    for (const [k, c] of [0x3bd16f, 0xf2b632, 0xe5484d].entries()) m.box([x, y + 2.78 + k * 0.29, z], AXIS, [0.38, 0.2, 0.38], hex(c), 'fblr')
  }
  for (let i = 0; i < props.stalls.length; i += 3) {
    const a = (props.stalls[i + 2] * Math.PI) / 180
    const p = at(props.stalls, i)
    stall(area(p[0], p[2]), p, [Math.cos(a), Math.sin(a)], hex([0xc8372d, 0x1f6fb2, 0x2e8b57, 0xe39b2d][(i / 3) % 4]))
  }
  // Lamp posts down both sides of Long Street, and the palms outside the Palm Tree Mosque.
  walkLine(city.route, 32, (p, d, i) => {
    const side = i % 2 ? 1 : -1, x = p[0] - d[1] * 6.1 * side, z = p[1] + d[0] * 6.1 * side, y = ground.heightAt(x, z)
    if (collider.solidAt(x, y + 1, z)) return
    const m = area(x, z)
    m.column([x, y, z], 0.1, 0.06, 6, METAL, 5)
    m.box([x + d[1] * 0.6 * side, y + 5.95, z - d[0] * 0.6 * side], [d[1], -d[0]], [1.4, 0.12, 0.22], METAL, 'fblrtu')
  })
  const mosque = city.near.find((b) => b.hero === 1)
  if (mosque) {
    const x = mosque.ring.reduce((s, p) => s + p[0], 0) / mosque.ring.length, z = mosque.ring.reduce((s, p) => s + p[1], 0) / mosque.ring.length
    const kerb = nearestOnRoute(city.route, [x, z]), len = distance(kerb.at, [x, z])
    const out: Pt = [(x - kerb.at[0]) / len, (z - kerb.at[1]) / len]
    for (const s of [-3.5, 3.5]) {
      const px = kerb.at[0] + out[0] * 7 - out[1] * s, pz = kerb.at[1] + out[1] * 7 + out[0] * s
      palm(area(px, pz), [px, ground.heightAt(px, pz), pz], 9 + s * 0.2)
    }
  }
  return [...areas.values()].map((m) => m.build())
}

function toKerb(city: City, p: Pt): Pt {
  let best = Infinity, out: Pt = p
  for (const s of city.streets)
    for (let i = 1; i < s.line.length; i++) {
      const q = nearestOnSegment(p, s.line[i - 1], s.line[i]), d = distance(p, q)
      if (d >= best) continue
      best = d
      const len = distance(s.line[i - 1], s.line[i]) || 1
      const n: Pt = [-(s.line[i][1] - s.line[i - 1][1]) / len, (s.line[i][0] - s.line[i - 1][0]) / len]
      out = [q[0] + n[0] * (s.width / 2 + 0.7), q[1] + n[1] * (s.width / 2 + 0.7)]
    }
  return out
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
      let i = 1
      while (i < at.length - 1 && at[i] < s) i++
      const t = (s - at[i - 1]) / (at[i] - at[i - 1] || 1), a = line[i - 1], b = line[i], len = distance(a, b) || 1
      return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / len, dz: (b[1] - a[1]) / len }
    },
  }
}

const GLASS = hex(0x2a3640), TYRE = hex(0x1c1d20)
function wheels(m: Mesher, x: number, z: number, r = 0.33) {
  for (const s of [-1, 1]) for (const t of [-1, 1]) m.box([x * s, 0, z * t], AXIS, [r * 2, r * 2, 0.22], TYRE, 'fblr')
}

/** Small hatchback, 3.9 m long, facing +x. White so each copy can be tinted. */
export function carGeometry() {
  const m = new Mesher()
  wheels(m, 1.2, 0.72)
  m.box([0, 0.3, 0], AXIS, [3.9, 0.55, 1.64], WHITE)
  m.box([-0.25, 0.85, 0], AXIS, [2.3, 0.5, 1.46], GLASS)
  m.box([-0.25, 1.35, 0], AXIS, [2, 0.07, 1.4], WHITE)
  m.box([1.96, 0.5, 0], AXIS, [0.04, 0.16, 1.4], hex(0xf3efdf), 'r')
  m.box([-1.96, 0.55, 0], AXIS, [0.04, 0.16, 1.4], hex(0xb3261e), 'l')
  return m.build()
}

/** Minibus taxi: long white 16-seater with a yellow stripe, facing +x. */
export function taxiGeometry() {
  const m = new Mesher()
  wheels(m, 1.65, 0.82, 0.36)
  m.box([0, 0.35, 0], AXIS, [5.3, 0.85, 1.88], WHITE)
  m.box([-0.12, 1.2, 0], AXIS, [4.9, 0.62, 1.8], GLASS)
  for (const x of [-2.5, -1.2, 0, 1.1]) m.box([x, 1.2, 0], AXIS, [0.12, 0.62, 1.84], WHITE)
  m.box([-0.2, 1.82, 0], AXIS, [4.7, 0.36, 1.8], WHITE)
  m.box([0, 0.92, 0], AXIS, [5.33, 0.14, 1.91], hex(0xf2b705), 'fblr')
  m.box([2.66, 0.55, 0], AXIS, [0.04, 0.2, 1.6], hex(0xf3efdf), 'r')
  m.box([-2.66, 0.7, 0], AXIS, [0.04, 0.24, 1.6], hex(0xb3261e), 'l')
  m.box([1.2, 2.18, 0], AXIS, [0.3, 0.22, 0.9], hex(0xf2b705), 'fblrt')
  return m.build()
}

/** A person facing +x. The top is white so each copy can be tinted. */
export function personGeometry() {
  const m = new Mesher()
  const skin = hex(0x7a4f35), jeans = hex(0x2f3b52)
  for (const s of [-0.11, 0.11]) m.box([s * 1.4, 0, s], AXIS, [0.17, 0.82, 0.17], jeans, 'fblr')
  m.box([0, 0.8, 0], AXIS, [0.26, 0.62, 0.44], WHITE)
  for (const s of [-0.28, 0.28]) m.box([-s * 0.3, 0.82, s], AXIS, [0.13, 0.56, 0.12], skin)
  m.box([0, 1.45, 0], AXIS, [0.22, 0.25, 0.21], skin)
  m.box([-0.02, 1.66, 0], AXIS, [0.27, 0.1, 0.25], hex(0x201713))
  return m.build()
}
