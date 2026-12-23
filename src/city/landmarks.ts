/** Adderley Street's two best-known old buildings, shaped from photographs (docs/reference-photos.md). */
import { distance } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { roof } from './buildings'
import type { Building } from './data'
import { Face, cornice, edgeOf, windowBay } from './kit'
import type { Edge, Skin, WindowStyle } from './kit'
import { Mesher, hex, shade } from './mesher'
import type { Rgb, V3 } from './mesher'
import { placePlate } from './plates'
import { LAYER } from './surfaces'

type HeightAt = (x: number, z: number) => number
const BLACK = hex(0x1c1d1f), DARK = hex(0x2a2622), WHITE = hex(0xf0ede4)

const lineEdge = (a: Pt, b: Pt): Edge => edgeOf([a, b], 0)
const longest = (ring: Pt[]) => ring.map((_, i) => i)
/** The wall whose middle is closest to a point in the street. */
const facing = (ring: Pt[], p: Pt) => longest(ring).sort((i, j) => {
  const mid = (k: number): Pt => { const { a, b } = edgeOf(ring, k); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }
  return distance(mid(i), p) - distance(mid(j), p)
})[0]

/** Triangle over the middle of a wall, with a thick sloping rim. */
function pediment(f: Face, c: number, wide: number, y: number, high: number, o0: number, o1: number, wall: Rgb, trim: Rgb, layer: number) {
  const l = c - wide / 2, r = c + wide / 2, { m } = f
  m.face(f.at(l, y, o1 - 0.35), f.at(r, y, o1 - 0.35), f.at(c, y + high, o1 - 0.35), wall, layer, [[l, 0], [r, 0], [c, high]])
  m.face(f.at(r, y, o0), f.at(l, y, o0), f.at(c, y + high, o0), wall, layer, [[r, 0], [l, 0], [c, high]])
  for (const [s, k] of [[l - 0.3, 1], [r + 0.3, -1]]) {
    const up = 0.55, a = (h: number, o: number) => f.at(s, y + h, o), b = (h: number, o: number) => f.at(c, y + high + h, o)
    const [p, q] = k > 0 ? [a, b] : [b, a]
    m.quad(p(-0.05, o1), q(-0.05, o1), q(up, o1), p(up, o1), trim, LAYER.stucco)
    m.quad(p(up, o1), q(up, o1), q(up, o0), p(up, o0), trim, LAYER.stucco)
    m.quad(q(-0.05, o1), p(-0.05, o1), p(-0.05, o1 - 0.35), q(-0.05, o1 - 0.35), shade(trim, 0.6), LAYER.stucco)
  }
}

/** Fluted-looking column on a square base, with a flared capital. */
function pillar(m: Mesher, foot: V3, axis: Pt, r: number, high: number, colour: Rgb) {
  m.box(foot, axis, [r * 2.9, 0.5, r * 2.9], colour, 'fblrt', LAYER.stucco)
  m.column([foot[0], foot[1] + 0.5, foot[2]], r * 1.25, r * 1.05, 0.25, colour, 12, true, LAYER.stucco)
  m.column([foot[0], foot[1] + 0.75, foot[2]], r, r * 0.84, high - 1.65, colour, 12, false, LAYER.stucco)
  m.column([foot[0], foot[1] + high - 0.9, foot[2]], r * 0.86, r * 1.3, 0.65, colour, 12, false, LAYER.stucco)
  m.box([foot[0], foot[1] + high - 0.25, foot[2]], axis, [r * 2.9, 0.25, r * 2.9], colour, 'fblru', LAYER.stucco)
}

/** Half ball in rings, for domes. */
function dome(m: Mesher, at: V3, r: number, high: number, colour: Rgb, sides: number) {
  for (let k = 0; k < 5; k++) {
    const [a, b] = [(k * Math.PI) / 10, ((k + 1) * Math.PI) / 10]
    m.column([at[0], at[1] + Math.sin(a) * high, at[2]], Math.cos(a) * r, Math.max(0.15, Math.cos(b) * r), (Math.sin(b) - Math.sin(a)) * high, colour, sides, k === 4, LAYER.metal)
  }
}

/** A robed figure about `high` metres tall: enough to read as a statue from the street. */
export function statue(m: Mesher, foot: V3, high: number, colour: Rgb) {
  const k = high / 2, up = (y: number): V3 => [foot[0], foot[1] + y * k, foot[2]]
  m.column(up(0), 0.34 * k, 0.24 * k, 1.1 * k, colour, 8, false, LAYER.stucco)
  m.column(up(1.1), 0.24 * k, 0.3 * k, 0.4 * k, colour, 8, false, LAYER.stucco)
  m.column(up(1.5), 0.3 * k, 0.08 * k, 0.14 * k, colour, 8, false, LAYER.stucco)
  m.column(up(1.62), 0.1 * k, 0.14 * k, 0.16 * k, colour, 8, false, LAYER.stucco)
  m.column(up(1.78), 0.14 * k, 0.06 * k, 0.18 * k, colour, 8, true, LAYER.stucco)
}

/** The old Standard Bank: arches below, a two-storey columned porch, and the dome with its seated figure. */
function standardBank(m: Mesher, b: Building, heightAt: HeightAt, detail: boolean) {
  const stone = hex(0xd9c797), trim = hex(0xb7a377), lead = hex(0x5d6b70)
  const skin: Skin = { colour: stone, layer: LAYER.stucco, trim, frame: DARK }
  // The porch is the part of the footprint that steps out into the pavement: the walls run straight behind it.
  const bump = facing(b.ring, [307.9, 59]), n = b.ring.length, porch = edgeOf(b.ring, bump)
  const gone = new Set([-1, 0, 1, 2, -2, -3].map((k) => (bump + k + n) % n).filter((i) => {
    const p = b.ring[i], from = b.ring[(bump + n - 5) % n]
    return i !== (bump + n - 5) % n && (p[0] - from[0]) * porch.out[0] + (p[1] - from[1]) * porch.out[1] > -3 && distance(p, [307.9, 59]) < 10
  }))
  const ring = b.ring.filter((_, i) => !gone.has(i)), front = facing(ring, [307.9, 59])
  const base = b.base, floors: [number, WindowStyle][] = [[5.4, 'arched'], [4.6, 'sash'], [4.2, 'sash'], [4, 'sash']]
  const top = base + floors.reduce((t, [h]) => t + h, 0) + 0.2
  ring.forEach((_, i) => {
    const e = edgeOf(ring, i), f = new Face(m, e), L = e.len
    if (L < 0.05) return
    const level = Math.max(heightAt(...e.a), heightAt(...e.b)) + 0.16
    f.panel(0, L, Math.min(heightAt(...e.a), heightAt(...e.b)) - 0.4, level, 0, trim, LAYER.granite, undefined, 0.7)
    const bays = Math.max(1, Math.round(L / 3.3)), wide = L / bays
    if (L < 2) return f.panel(0, L, level, top, 0, stone, LAYER.stucco)
    if (!detail) f.panel(0, L, level, top, 0, stone, LAYER.sashRow, [0, 0, bays, 4])
    else {
      let y = base + 0.2
      floors.forEach(([high, style], s) => {
        const y0 = s ? y : level, wall: Skin = s ? skin : { ...skin, colour: shade(stone, 0.92), layer: LAYER.sandstone }
        for (let k = 0; k < bays; k++) windowBay(f, k * wide, (k + 1) * wide, y0, y + high, (k === 0 || k === bays - 1) && s === 3 ? 'arched' : style, wall, k * 13 + s * 7)
        y += high
        // Deep grooves between the courses of the street floor.
        if (!s) for (let g = level + 0.5; g < y - 0.4; g += 0.62) for (let k = 0; k <= bays; k++) f.block(Math.max(0, k * wide - 0.75), Math.min(L, k * wide + 0.75), g, g + 0.5, 0, 0.07, shade(stone, 0.95), 'flrtu', LAYER.sandstone)
        if (s < 3) f.block(-0.1, L + 0.1, y - 0.2, y + 0.18, 0, s === 2 ? 0.55 : 0.22, trim, 'flrtu', LAYER.stucco)
        if (s === 2) for (let d = 0.4; d < L; d += 0.8) f.block(d - 0.12, d + 0.12, y - 0.5, y - 0.2, 0, 0.42, trim, 'flru', LAYER.stucco)
      })
    }
    cornice(f, top - 0.4, trim, 1.4, detail)
    f.block(0, L, top, top + 0.9, -0.3, 0, stone, 'fblrt', LAYER.stucco)
    // Raised ends with a round-headed panel, over the corner bays.
    if (L > 14) for (const s of [wide / 2, L - wide / 2]) {
      f.block(s - 1.6, s + 1.6, top + 0.9, top + 2.1, -1.4, 0.12, stone, 'fblrt', LAYER.stucco)
      f.block(s - 1.8, s + 1.8, top + 2.1, top + 2.4, -1.6, 0.35, trim, 'fblrtu', LAYER.stucco)
      m.column(f.at(s, top + 2.4, -0.7), 1.5, 0.4, 0.6, stone, 12, true, LAYER.stucco)
    }
  })
  roof(m, ring, top + 0.05, hex(0x9a958b))

  const f = new Face(m, porch), L = f.len, street = Math.max(heightAt(...porch.a), heightAt(...porch.b)) + 0.16
  const behind = new Face(m, edgeOf(ring, front)), deep = Math.max(2.5, (porch.a[0] - behind.e.a[0]) * porch.out[0] + (porch.a[1] - behind.e.a[1]) * porch.out[1])
  const plinth = street + 1.1, high = 9.4
  f.block(0, L, street - 0.5, plinth, -deep, 0, trim, 'flrt', LAYER.granite)
  for (let k = 0; k < 5; k++) f.block(L / 2 - 2, L / 2 + 2, street - 0.2, street + 1.1 - k * 0.22, 0, 0.3 + k * 0.3, shade(trim, 0.9), 'flrt', LAYER.granite)
  // Doubled at the ends, single either side of the door.
  for (const s of [0.75, 2.5, L / 2 - 2.1, L / 2 + 2.1, L - 2.5, L - 0.75]) pillar(m, f.at(s, plinth, -0.8), f.along, 0.52, high, stone)
  const y = plinth + high
  f.block(0, L, y, y + 1.3, -deep, 0, stone, 'flrtu', LAYER.stucco)
  f.block(-0.3, L + 0.3, y + 1.3, y + 1.6, -deep, 0.35, trim, 'flrtu', LAYER.stucco)
  f.panel(L / 2 - 1.7, L / 2 + 1.7, y + 0.25, y + 1.05, 0.03, [1, 1, 1], LAYER.plates, placePlate('BANK'))
  pediment(f, L / 2, L, y + 1.6, 2.9, -deep, 0.3, stone, trim, LAYER.stucco)
  // Tall arched door at the back of the porch.
  if (detail) {
    const c = (porch.a[0] + porch.b[0]) / 2, z = (porch.a[1] + porch.b[1]) / 2, { b: end, dir } = behind.e, s = -((c - end[0]) * dir[0] + (z - end[1]) * dir[1])
    behind.block(s - 2.3, s + 2.3, plinth, plinth + 5.6, 0, 0.35, trim, 'flrt', LAYER.stucco)
    behind.panel(s - 1.5, s + 1.5, plinth, plinth + 3.6, 0.38, DARK, LAYER.planks)
    m.face(behind.at(s - 1.5, plinth + 3.6, 0.38), behind.at(s + 1.5, plinth + 3.6, 0.38), behind.at(s, plinth + 5, 0.38), DARK, LAYER.planks)
    for (const k of [-1.03, 1.03]) m.face(behind.at(s + (k < 0 ? -1.5 : 0), plinth + (k < 0 ? 3.6 : 5), 0.38), behind.at(s + (k < 0 ? 0 : 1.5), plinth + (k < 0 ? 5 : 3.6), 0.38), behind.at(s + k, plinth + 4.7, 0.38), DARK, LAYER.planks)
  }

  // Dome on an eight-sided drum, over the middle of the front.
  const mid = behind.at(behind.len / 2, top, -6.5), turn = Math.atan2(behind.e.out[1], behind.e.out[0]) + Math.PI / 8
  m.box([mid[0], top, mid[2]], behind.along, [12.5, 3, 12.5], stone, 'fblrt', LAYER.stucco)
  const drum = Array.from({ length: 8 }, (_, i): Pt => [mid[0] + Math.cos(turn + (i * Math.PI) / 4) * 4.9, mid[2] + Math.sin(turn + (i * Math.PI) / 4) * 4.9])
  drum.forEach((_, i) => {
    const d = new Face(m, edgeOf(drum, i))
    if (detail) for (let k = 0; k < 2; k++) windowBay(d, (k * d.len) / 2, ((k + 1) * d.len) / 2, top + 3, top + 7, 'sash', skin, i * 3 + k, false)
    else d.panel(0, d.len, top + 3, top + 7, 0, stone, LAYER.sashRow, [0, 0, 2, 1])
    d.block(-0.15, d.len + 0.15, top + 7, top + 7.5, -0.4, 0.4, trim, 'flrtu', LAYER.stucco)
  })
  dome(m, [mid[0], top + 7.5, mid[2]], 4.7, 4.1, lead, 16)
  for (let i = 0; i < 8; i++) for (let k = 0; k < 4; k++) {
    const a = turn + ((i + 0.5) * Math.PI) / 4, at = (t: number): V3 => [mid[0] + Math.cos(a) * Math.cos(t) * 4.75, top + 7.5 + Math.sin(t) * 4.15, mid[2] + Math.sin(a) * Math.cos(t) * 4.75]
    const p = at((k * Math.PI) / 9), q = at(((k + 1) * Math.PI) / 9), w = 0.12, side = [-Math.sin(a) * w, Math.cos(a) * w]
    m.quad([p[0] + side[0], p[1], p[2] + side[1]], [p[0] - side[0], p[1], p[2] - side[1]], [q[0] - side[0], q[1], q[2] - side[1]], [q[0] + side[0], q[1], q[2] + side[1]], shade(lead, 1.5), LAYER.metal)
  }
  m.column([mid[0], top + 11.5, mid[2]], 1.1, 0.9, 0.7, stone, 10, true, LAYER.stucco)
  statue(m, [mid[0], top + 12.2, mid[2]], 2, trim)
  const staff = f.at(0, 0, 0.7), foot = f.at(0, 0, 0)
  m.column([mid[0] + staff[0] - foot[0], top + 12.2, mid[2] + staff[2] - foot[2]], 0.05, 0.04, 2.9, DARK, 5, false, LAYER.metal)
}

/** One tall pointed window, or the door, set in a white surround. */
function pointed(f: Face, c: number, wide: number, y0: number, y1: number, fill: Rgb, layer: number, trim: Rgb, seed: number) {
  const { m } = f, rise = wide * 0.95, spring = y1 - rise, arc = (w: number, h: number) => Array.from({ length: 7 }, (_, k): [number, number] => {
    // Two arcs that meet in a point.
    const t = k / 6, side = t < 0.5 ? -1 : 1, u = side < 0 ? t * 2 : (1 - t) * 2
    return [c + side * (w / 2) * (1 - u ** 1.9), spring + h * Math.sin((u * Math.PI) / 2)]
  })
  const glass = (s: number, y: number): [number, number] => [(s - c) / wide + seed + 0.5, (y - y0) / (y1 - y0)]
  f.panel(c - wide / 2, c + wide / 2, y0, spring, 0.03, fill, layer, layer === LAYER.glass ? [seed, 0, seed + 1, (spring - y0) / (y1 - y0)] : undefined)
  const inner = arc(wide, rise), outer = arc(wide + 0.9, rise + 0.5)
  inner.slice(1).forEach(([s, y], i) => {
    const [r, x] = inner[i], [os, oy] = outer[i + 1], [or, ox] = outer[i]
    m.face(f.at(c, spring, 0.03), f.at(s, y, 0.03), f.at(r, x, 0.03), fill, layer, [glass(c, spring), glass(s, y), glass(r, x)])
    m.quad(f.at(r, x, 0.16), f.at(s, y, 0.16), f.at(os, oy, 0.16), f.at(or, ox, 0.16), trim, LAYER.stucco)
  })
  for (const k of [-1, 1]) { const s = c + (k * (wide + 0.45)) / 2; f.block(s - 0.225, s + 0.225, y0, spring, 0, 0.16, trim, 'flr', LAYER.stucco) }
  f.block(c - wide / 2 - 0.55, c + wide / 2 + 0.55, y0 - 0.2, y0, 0, 0.25, trim, 'flrtu', LAYER.stucco)
  if (layer !== LAYER.glass) return
  // White glazing bars.
  for (let k = 1; k < 4; k++) { const s = c - wide / 2 + (wide * k) / 4; f.panel(s - 0.035, s + 0.035, y0, spring + rise * (k === 2 ? 0.92 : 0.62), 0.06, trim, LAYER.gloss) }
  for (let y = y0 + 0.65; y < spring; y += 0.65) f.panel(c - wide / 2, c + wide / 2, y - 0.03, y + 0.03, 0.06, trim, LAYER.gloss)
}

/** Groote Kerk: a broad temple front with pointed windows and pinnacles, and the old dark clock tower beside it. */
function grooteKerk(m: Mesher, b: Building, heightAt: HeightAt, detail: boolean) {
  const wall = hex(0xa59a87), dark = hex(0x6d675e), front = facing(b.ring, [188, 204]), top = b.base + 13.4
  b.ring.forEach((_, i) => {
    const e = edgeOf(b.ring, i), f = new Face(m, e), L = e.len
    if (L < 0.05) return
    const level = Math.max(heightAt(...e.a), heightAt(...e.b)) + 0.16
    f.panel(0, L, Math.min(heightAt(...e.a), heightAt(...e.b)) - 0.4, level, 0, wall, LAYER.stucco, undefined, 0.7)
    f.panel(0, L, level, top, 0, wall, LAYER.stucco)
    if (L < 4) return
    const bays = i === front ? 5 : Math.max(1, Math.round(L / 5.2)), wide = L / bays
    for (let k = 0; k < bays; k++) {
      const c = (k + 0.5) * wide
      if (i === front && k === 2) {
        pointed(f, c, 2.4, level, level + 4.6, hex(0x7a3420), LAYER.planks, WHITE, 1)
        f.block(c - 2, c + 2, level + 5.4, level + 5.7, 0, 0.5, WHITE, 'flrtu', LAYER.stucco)
        pointed(f, c, 1.9, level + 5.9, level + 10.3, [0, 0, 0], LAYER.glass, WHITE, k + 7)
      } else {
        pointed(f, c, 1.9, level + 3.6, level + 10.3, [0, 0, 0], LAYER.glass, WHITE, k + i * 7)
        if (detail && i === front) windowBay(f, c - 1, c + 1, level + 0.9, level + 2.7, 'cottage', { colour: wall, layer: LAYER.stucco, trim: WHITE, frame: WHITE }, k)
      }
    }
    // Flat piers between the windows, carrying the band under the roof.
    for (let k = 0; k <= bays; k++) {
      const s = Math.min(L - 0.5, Math.max(0.5, k * wide))
      f.block(s - 0.5, s + 0.5, level, top - 1.9, 0, 0.28, wall, 'flr', LAYER.stucco)
      f.block(s - 0.65, s + 0.65, top - 2.1, top - 1.8, 0, 0.45, wall, 'flrtu', LAYER.stucco)
      f.block(s - 0.3, s + 0.3, top - 1.2, top - 0.6, 0, 0.14, WHITE, 'flrtu', LAYER.stucco)
    }
    f.block(0, L, top - 1.8, top - 1.5, 0, 0.35, wall, 'flrtu', LAYER.stucco)
    cornice(f, top - 0.35, WHITE, 1.3, false)
    if (i !== front) f.block(0, L, top, top + 0.7, -0.3, 0, wall, 'fblrt', LAYER.stucco)
  })
  roof(m, b.ring, top + 0.02, hex(0x9a958b))
  const f = new Face(m, edgeOf(b.ring, front)), L = f.len
  pediment(f, L / 2, L, top, 4.2, -1.6, 0.4, wall, WHITE, LAYER.stucco)
  pointed(new Face(m, { ...f.e, a: [f.e.a[0] + f.e.out[0] * 0.06, f.e.a[1] + f.e.out[1] * 0.06], b: [f.e.b[0] + f.e.out[0] * 0.06, f.e.b[1] + f.e.out[1] * 0.06] }), L / 2, 1.5, top + 0.9, top + 2.7, [0, 0, 0], LAYER.glass, WHITE, 3)
  // Stepped wall behind the slope, with six pinnacles.
  const slope = (s: number) => top + 0.5 + 4.2 * (1 - Math.abs(s - L / 2) / (L / 2))
  for (let k = 0; k < 18; k++) { const s = ((k + 0.5) * L) / 18; f.block(s - L / 36, s + L / 36, top, slope(s) + (k % 2 ? 0.45 : 0.9), -1.9, -1.3, wall, 'fblrt', LAYER.stucco) }
  f.block(L / 2 - 2.6, L / 2 + 2.6, top + 4, top + 5.9, -2, -1.2, wall, 'fblrt', LAYER.stucco)
  for (const k of [0.04, 0.2, 0.36, 0.64, 0.8, 0.96]) {
    const p = f.at(L * k, slope(L * k) + 0.5, -1.6)
    m.box(p, f.along, [0.8, 0.8, 0.8], wall, 'fblrt', LAYER.stucco)
    m.column([p[0], p[1] + 0.8, p[2]], 0.36, 0, 2.3, wall, 6, false, LAYER.stucco)
  }

  // The tower of the older church, at the sea end and a little back from the street.
  const t: Pt = [213.4, 203.6], y = heightAt(...t) - 0.3, axis = f.along, size = 5.4
  m.box([t[0], y, t[1]], axis, [size, 18, size], dark, 'fblr', LAYER.stucco)
  for (const h of [6, 12, 17.7]) m.box([t[0], y + h, t[1]], axis, [size + 0.4, 0.35, size + 0.4], shade(dark, 1.2), 'fblrtu', LAYER.stucco)
  const half = size / 2, corner = (s: number, o: number): Pt => [t[0] + axis[0] * s - axis[1] * o, t[1] + axis[1] * s + axis[0] * o]
  const sides: Edge[] = [[1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1], [1, -1, 1, 1]].map(([a, c, d, g]) => lineEdge(corner(a * half, c * half), corner(d * half, g * half)))
  for (const e of sides) {
    // Whichever way round the corners run, look outwards.
    const mid: Pt = [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2], outward = (mid[0] - t[0]) * e.out[0] + (mid[1] - t[1]) * e.out[1] > 0
    const w = new Face(m, outward ? e : lineEdge(e.b, e.a)), c = w.len / 2
    for (const h of [7.3, 2.4]) pointed(w, c, 1.1, y + h, y + h + 2.6, BLACK, LAYER.gloss, shade(dark, 1.15), 2)
    const ring = (r: number, o: number, colour: Rgb) => Array.from({ length: 16 }, (_, i) => {
      const p = (i / 16) * Math.PI * 2, q = ((i + 1) / 16) * Math.PI * 2
      m.face(w.at(c, y + 15, o), w.at(c + Math.cos(p) * r, y + 15 + Math.sin(p) * r, o), w.at(c + Math.cos(q) * r, y + 15 + Math.sin(q) * r, o), colour, LAYER.gloss)
    })
    ring(1.35, 0.05, hex(0xd9a93b))
    ring(1.2, 0.08, BLACK)
    w.panel(c - 0.05, c + 0.05, y + 15, y + 15.95, 0.11, hex(0xd9a93b), LAYER.gloss)
    w.panel(c, c + 0.65, y + 14.95, y + 15.05, 0.11, hex(0xd9a93b), LAYER.gloss)
  }
  m.column([t[0], y + 18.05, t[1]], 3.7, 1.5, 3, BLACK, 8, false, LAYER.slates)
  m.column([t[0], y + 21.05, t[1]], 1.5, 0, 6, BLACK, 8, false, LAYER.slates)
  m.column([t[0], y + 26.6, t[1]], 0.05, 0.03, 2.2, hex(0xd9a93b), 5, false, LAYER.metal)

  // Railings between stone posts, and the figure on its plinth by the gate.
  if (!detail) return
  const foot = (s: number, o: number) => { const p = f.at(s, 0, o); return heightAt(p[0], p[2]) + 0.17 }
  for (let k = 0; k < 9; k++) {
    if (k === 4) continue
    const s = 0.4 + (k * (L - 0.8)) / 8, g = foot(s, 2.6)
    f.block(s - 0.3, s + 0.3, g - 0.2, g + 1.7, 2.3, 2.9, hex(0x8b8a86), 'fblrt', LAYER.granite)
    if (k === 8 || k === 3) continue
    const long = (L - 0.8) / 8
    for (const h of [0.35, 1.35]) f.block(s, s + long, g + h, g + h + 0.05, 2.57, 2.62, BLACK, 'fbtu', LAYER.metal)
    for (let x = s + 0.45; x < s + long - 0.3; x += 0.17) m.column(f.at(x, g + 0.05, 2.6), 0.016, 0.012, 1.5, BLACK, 4, false, LAYER.metal)
  }
  const at = f.at(L * 0.83, foot(L * 0.83, 1.3), 1.3)
  m.box(at, f.along, [1.1, 1.7, 1.1], hex(0x77746e), 'fblrt', LAYER.granite)
  statue(m, [at[0], at[1] + 1.7, at[2]], 2.1, hex(0xb9b4a8))
}

export const LANDMARKS = { standardBank, grooteKerk }

/** Long low roof on black steel posts over the flower sellers' passage, open at both ends. */
export function flowerRoof(m: Mesher, ring: Pt[], heightAt: HeightAt) {
  const i = facing(ring, [327.5, 42]), f = new Face(m, edgeOf(ring, i)), L = f.len, long = edgeOf(ring, (i + 1) % ring.length).len
  const p = f.at(L / 2, 0, 0), y = heightAt(p[0], p[2]) + 0.17, STEEL = hex(0x1d2022), at = (s: number, h: number, o: number) => f.at(s, y + h, o)
  const eave = 5, ridge = 6.4, out = 3.2
  for (const [s0, s1, h0, h1] of [[-0.6, L / 2, eave, ridge], [L / 2, L + 0.6, ridge, eave]]) {
    m.quad(at(s0, h0, out), at(s0, h0, -long), at(s1, h1, -long), at(s1, h1, out), hex(0x4b5557), LAYER.iron)
    m.quad(at(s0, h0, out), at(s1, h1, out), at(s1, h1, -long), at(s0, h0, -long), hex(0x4b5557), LAYER.iron)
    m.quad(at(s0, h0 - 0.06, out), at(s1, h1 - 0.06, out), at(s1, h1 - 0.06, -long), at(s0, h0 - 0.06, -long), STEEL, LAYER.planks)
    m.quad(at(s0, h0 - 0.45, out), at(s1, h1 - 0.45, out), at(s1, h1, out), at(s0, h0, out), STEEL, LAYER.metal)
  }
  f.panel(L / 2 - 3.4, L / 2 + 3.4, y + eave - 0.85, y + eave + 0.05, out + 0.05, [1, 1, 1], LAYER.plates, placePlate('TRAFALGAR PLACE'))
  f.block(L / 2 - 3.6, L / 2 + 3.6, y + eave - 0.9, y + eave + 0.1, out - 0.1, out + 0.03, STEEL, 'fblrtu', LAYER.metal)
  for (let o = out - 0.6; o > -long; o -= 5.2) {
    for (const s of [0.25, L - 0.25]) { const q = at(s, 0, o); m.column([q[0], heightAt(q[0], q[2]) + 0.1, q[2]], 0.11, 0.11, y + eave - heightAt(q[0], q[2]) - 0.1, STEEL, 8, false, LAYER.metal) }
    m.box(at(L / 2, eave - 0.3, o), f.along, [L, 0.2, 0.12], STEEL, 'fbtu', LAYER.metal)
    // Round lamps hang from every beam.
    for (const s of [L / 2 - 0.8, L / 2 + 0.8]) { m.column(at(s, eave - 0.75, o), 0.1, 0.2, 0.17, hex(0xf6e7bd), 8, false, LAYER.gloss); m.column(at(s, eave - 0.58, o), 0.2, 0.08, 0.2, hex(0xf6e7bd), 8, true, LAYER.gloss) }
  }
}

