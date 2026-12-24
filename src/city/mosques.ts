/**
 * Bo-Kaap's mosques, shaped from photographs of their street sides (docs/reference-photos.md).
 * They are places of worship in use: no shop signs, stalls or game jobs belong on them, and nobody goes inside.
 */
import type { Pt } from '../shared/geometry'
import { roof } from './buildings'
import type { Building } from './data'
import { Face, edgeOf, pierced } from './kit'
import type { Edge, Hole, Skin } from './kit'
import { Mesher, hex, shade } from './mesher'
import type { Rgb, V3 } from './mesher'
import { LAYER } from './surfaces'

type HeightAt = (x: number, z: number) => number
const WHITE = hex(0xf0eee6), CREAM = hex(0xe9e6d6), GREY = hex(0xadb0a9), BAND = hex(0x9da19d), OLIVE = hex(0x8b8d75), SHUTTER = hex(0x6a3a2c), PLAQUE = hex(0xd9d0be), DARK = hex(0x24221f), SLATE = hex(0x3b4149)

const looks = (e: Edge, way: Pt) => e.out[0] * way[0] + e.out[1] * way[1]
const ground = (e: Edge, heightAt: HeightAt) => ({ low: Math.min(heightAt(...e.a), heightAt(...e.b)) - 0.4, floor: Math.max(heightAt(...e.a), heightAt(...e.b)) + 0.16 })

/** Tall pointed window or doorway standing on the wall, under a moulding that follows its head. `s` is its middle. */
function lancet(f: Face, s: number, y: number, wide: number, high: number, trim: Rgb, hood: boolean) {
  const w = wide / 2, spring = y + high - wide * 0.95, n = 6
  /** Right half of a pointed arch, from the springing to the tip. */
  const curve = (grow: number) => Array.from({ length: n + 1 }, (_, i): [number, number] => { const t = i / n; return [(w + grow) * Math.cos((t * Math.PI) / 2) ** 0.8, spring + (wide * 0.95 + grow * 1.25) * Math.sin((t * Math.PI) / 2) ** 0.9] })
  const inner = curve(0)
  f.panel(s - w, s + w, y, spring, 0.015, [0, 0, 0], LAYER.glass, [0.1, 0.1, 0.9, 0.6])
  for (const side of [1, -1]) for (let i = 0; i < n; i++) {
    const [p, q] = side > 0 ? [inner[i], inner[i + 1]] : [inner[i + 1], inner[i]]
    f.m.face(f.at(s, spring, 0.015), f.at(s + side * p[0], p[1], 0.015), f.at(s + side * q[0], q[1], 0.015), [0, 0, 0], LAYER.glass, [[0.5, 0.6], [0.9, 0.7], [0.5, 0.9]])
  }
  for (const k of [-0.33, 0.33]) f.panel(s + k * wide * 0.5 - 0.025, s + k * wide * 0.5 + 0.025, y, spring + wide * 0.5, 0.03, DARK, LAYER.gloss)
  for (let h = y + 0.5; h < spring; h += 0.55) f.panel(s - w, s + w, h - 0.02, h + 0.02, 0.028, DARK, LAYER.gloss)
  for (const side of [-1, 1]) f.block(s + side * (w + 0.05) - 0.06, s + side * (w + 0.05) + 0.06, y, spring, 0, 0.07, trim, 'flr', LAYER.stucco)
  f.block(s - w - 0.14, s + w + 0.14, y - 0.12, y, 0, 0.14, trim, 'flrtu', LAYER.stucco)
  const near = curve(hood ? 0.2 : 0.02), far = curve(hood ? 0.42 : 0.14), o = hood ? 0.13 : 0.08
  for (const side of [1, -1]) for (let i = 0; i < n; i++) {
    const at = ([x, h]: [number, number], out: number) => f.at(s + side * x, h, out), [a, b, c, d] = [near[i], far[i], far[i + 1], near[i + 1]]
    if (side > 0) { f.m.quad(at(a, o), at(b, o), at(c, o), at(d, o), trim, LAYER.stucco); f.m.quad(at(b, o), at(b, 0), at(c, 0), at(c, o), trim, LAYER.stucco) }
    else { f.m.quad(at(b, o), at(a, o), at(d, o), at(c, o), trim, LAYER.stucco); f.m.quad(at(b, 0), at(b, o), at(c, o), at(c, 0), trim, LAYER.stucco) }
  }
}

/** Onion dome: bulges out over its drum, then draws in to a point. */
function onion(m: Mesher, at: V3, r: number, colour: Rgb) {
  const shape = [[0.86, 0], [1.08, 0.3], [1.1, 0.62], [0.92, 0.98], [0.55, 1.32], [0.2, 1.62], [0.05, 1.95]]
  for (let i = 0; i + 1 < shape.length; i++) m.column([at[0], at[1] + shape[i][1] * r, at[2]], shape[i][0] * r, shape[i + 1][0] * r, (shape[i + 1][1] - shape[i][1]) * r, colour, 12, false, LAYER.stucco)
  m.column([at[0], at[1] + 1.9 * r, at[2]], 0.035, 0.015, 0.7, shade(colour, 1.2), 6, false, LAYER.metal)
}

/** Mosque Shafee, Chiappini Street: a gabled hall with pointed windows, and a round tower in three tiers under a slate cone. */
function shafee(m: Mesher, b: Building, heightAt: HeightAt, detail: boolean) {
  const EAST: Pt = [0.72, 0.69], eaves = b.base + 8.6, edges = b.ring.map((_, i) => edgeOf(b.ring, i))
  const front = edges.filter((e) => looks(e, EAST) > 0.93 && e.len > 4).sort((p, q) => q.b[1] - p.b[1])[0]
  edges.forEach((e, i) => {
    if (e.len < 0.05) return
    const f = new Face(m, e), { low, floor } = ground(e, heightAt), sill = floor + 1.5, street = Number(b.w[i]) >= 2
    f.panel(0, e.len, low, sill, 0, GREY, LAYER.stucco, undefined, 0.85)
    f.panel(0, e.len, sill, eaves, 0, CREAM, LAYER.stucco)
    f.block(0, e.len, sill - 0.08, sill + 0.1, 0, 0.09, BAND, 'flrtu', LAYER.stucco)
    f.block(0, e.len, eaves - 0.3, eaves, 0, 0.16, BAND, 'flrtu', LAYER.stucco)
    f.block(0, e.len, eaves, eaves + 0.5, -0.22, 0, CREAM, 'fbt', LAYER.stucco)
    if (e === front || !street || e.len < 3.4 || !detail) return
    const n = Math.floor(e.len / 3.6)
    for (let k = 0; k < n; k++) lancet(f, ((k + 0.5) * e.len) / n, sill + 0.5, 1.15, 3.4, BAND, true)
  })
  roof(m, b.ring, eaves, hex(0xa9a49a))
  if (front) {
    const f = new Face(m, front), { low, floor } = ground(front, heightAt), c = front.len / 2, half = Math.min(4.3, c), top = eaves + 3.4
    // The gable, with a pair of slim windows in it, and the red roof running back behind.
    m.face(f.at(c - half, eaves, 0.02), f.at(c + half, eaves, 0.02), f.at(c, top, 0.02), CREAM, LAYER.stucco, [[0, 0], [half * 2, 0], [half, 3.4]])
    m.face(f.at(c + half, eaves, -0.25), f.at(c - half, eaves, -0.25), f.at(c, top, -0.25), CREAM, LAYER.stucco, [[0, 0], [half * 2, 0], [half, 3.4]])
    for (const [p, q] of [[[c - half - 0.25, eaves - 0.12], [c, top + 0.05]], [[c, top + 0.05], [c + half + 0.25, eaves - 0.12]]]) {
      m.quad(f.at(p[0], p[1], 0.2), f.at(q[0], q[1], 0.2), f.at(q[0], q[1] + 0.42, 0.2), f.at(p[0], p[1] + 0.42, 0.2), BAND, LAYER.stucco)
      m.quad(f.at(p[0], p[1] + 0.42, 0.2), f.at(q[0], q[1] + 0.42, 0.2), f.at(q[0], q[1] + 0.42, -0.3), f.at(p[0], p[1] + 0.42, -0.3), WHITE, LAYER.stucco)
    }
    const deep = -15, red = hex(0x8e4a40)
    m.quad(f.at(c - half, eaves, deep), f.at(c - half, eaves, -0.25), f.at(c, top, -0.25), f.at(c, top, deep), red, LAYER.iron)
    m.quad(f.at(c + half, eaves, -0.25), f.at(c + half, eaves, deep), f.at(c, top, deep), f.at(c, top, -0.25), red, LAYER.iron)
    m.face(f.at(c + half, eaves, deep), f.at(c - half, eaves, deep), f.at(c, top, deep), CREAM, LAYER.stucco)
    if (detail) {
      for (const s of [-0.42, 0.42]) lancet(f, c + s, eaves + 0.55, 0.42, 1.5, BAND, false)
      for (const s of [-2.7, 2.7]) lancet(f, c + s, floor + 2, 1.35, 3.5, BAND, true)
      // Doorway under a flat hood, up a few steps, with a blind pointed arch over it.
      f.block(c - 1, c + 1, floor + 0.7, floor + 3, 0, 0.05, hex(0x5a3626), 'flrt', LAYER.planks)
      f.block(c - 0.03, c + 0.03, floor + 0.7, floor + 3, 0.05, 0.07, DARK, 'f', LAYER.gloss)
      f.block(c - 1.35, c + 1.35, floor + 3.05, floor + 3.25, 0, 0.75, GREY, 'flrtu', LAYER.stucco)
      lancet(f, c, floor + 3.4, 1.5, 1.9, BAND, true)
    }
    for (let k = 0; k < 4; k++) f.block(c - 1.4, c + 1.4, low, floor + 0.7 - k * 0.175, 0, 0.4 + k * 0.3, hex(0x9a958c), 'flrt', LAYER.concrete)
  }
  // The tower stands where the map draws a bulge in the wall.
  const at: Pt = [-355.8, -277.9], lift = (y: number): V3 => [at[0], y, at[1]]
  const drum = (y: number, r0: number, r1: number, high: number, colour: Rgb, cap = true) => m.column(lift(y), r0, r1, high, colour, 18, cap, LAYER.stucco)
  drum(b.base, 2, 2, eaves + 1.4 - b.base, CREAM)
  let y = eaves + 1.4
  for (const [r, high] of [[1.75, 2.1], [1.3, 1.9]]) {
    drum(y, r + 0.05, r + 0.6, 0.35, BAND)
    drum(y + 0.35, r + 0.6, r + 0.6, 0.75, CREAM)
    drum(y + 1.1, r + 0.68, r + 0.68, 0.14, BAND)
    drum(y + 1.1, r, r, high, CREAM)
    if (detail) for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2, p = lift(y + 1.6); m.box([p[0] + Math.cos(a) * r, p[1], p[2] + Math.sin(a) * r], [-Math.sin(a), Math.cos(a)], [0.36, 0.75, 0.05], DARK, 'fblrt', LAYER.gloss) }
    y += 1.1 + high
  }
  drum(y, 1.45, 1.45, 0.16, BAND)
  m.column(lift(y + 0.16), 1.5, 0, 2, SLATE, 18, false, LAYER.slates)
}

/** A square-headed window between louvred shutters. */
function shuttered(f: Face, s: number, y: number, wide: number, high: number) {
  const w = wide / 2
  f.panel(s - w, s + w, y, y + high, 0.015, [0, 0, 0], LAYER.glass, [0.15, 0.2, 0.85, 0.8])
  for (const h of [0.02, 0.5, 0.97]) f.panel(s - w, s + w, y + high * h - 0.025, y + high * h + 0.025, 0.032, SHUTTER, LAYER.gloss)
  for (let k = 0; k <= 5; k++) f.panel(s - w + (wide * k) / 5 - 0.012, s - w + (wide * k) / 5 + 0.012, y, y + high, 0.03, SHUTTER, LAYER.gloss)
  f.block(s - w - 0.05, s + w + 0.05, y + high, y + high + 0.1, 0, 0.1, WHITE, 'flrtu', LAYER.stucco)
  f.block(s - w - 0.08, s + w + 0.08, y - 0.1, y, 0, 0.12, WHITE, 'flrtu', LAYER.stucco)
  for (const [a, b] of [[s - w - w - 0.02, s - w - 0.02], [s + w + 0.02, s + w + w + 0.02]]) {
    f.block(a, b, y, y + high, 0, 0.05, SHUTTER, 'flrtu', LAYER.gloss)
    for (let h = y + 0.1; h < y + high - 0.1; h += 0.12) f.panel(a + 0.05, b - 0.05, h, h + 0.035, 0.053, shade(SHUTTER, 0.5), LAYER.gloss)
  }
}

/** The Auwal Mosque, Dorp Street, 1794: long olive roughcast walls, a white-framed doorway, and a slim tower behind. */
function auwal(m: Mesher, b: Building, heightAt: HeightAt, detail: boolean) {
  const NORTH: Pt = [0.68, -0.73], skin: Skin = { colour: OLIVE, layer: LAYER.stucco, trim: WHITE, frame: SHUTTER }
  const edges = b.ring.map((_, i) => edgeOf(b.ring, i)), high = Math.max(...b.ring.map((p) => heightAt(...p))), top = high + 7.4, belt = high + 4.1
  edges.forEach((e, i) => {
    if (e.len < 0.05) return
    const f = new Face(m, e), { low, floor } = ground(e, heightAt), front = looks(e, NORTH) > 0.9
    f.panel(0, e.len, low, floor, 0, OLIVE, LAYER.stucco, undefined, 0.75)
    f.block(0, e.len, top, top + 0.1, -0.22, 0.06, WHITE, 'fbtu', LAYER.stucco)
    f.block(0, e.len, belt - 0.06, belt + 0.06, 0, 0.07, WHITE, 'flrtu', LAYER.stucco)
    // The doorway is the short piece of wall that stands forward.
    if (front && e.len > 2.6 && e.len < 7) {
      const c = e.len / 2, h: Hole = { l: c - 0.72, r: c + 0.72, b: floor, t: floor + 2.75, deep: 0.45, arch: true }
      pierced(f, 0, e.len, floor, belt, h, skin)
      f.panel(h.l, h.r, h.b, h.t, -0.45, DARK, LAYER.stucco)
      f.panel(0, e.len, belt, top, 0, OLIVE, LAYER.stucco)
      if (!detail) return
      for (let k = 0; k <= 10; k++) f.block(h.l + 0.05 + k * 0.133, h.l + 0.075 + k * 0.133, floor, floor + 1.65, -0.2, -0.17, DARK, 'flr', LAYER.metal)
      for (const y of [0.12, 0.95, 1.62]) f.block(h.l, h.r, floor + y, floor + y + 0.04, -0.21, -0.165, DARK, 'ftu', LAYER.metal)
      for (const s of [c - 1.12, c + 1.12]) f.block(s - 0.12, s + 0.12, floor, floor + 3.1, 0, 0.09, WHITE, 'flrt', LAYER.stucco)
      f.block(c - 1.3, c + 1.3, floor + 3, floor + 3.24, 0, 0.13, WHITE, 'flrtu', LAYER.stucco)
      // The real plaque carries the mosque's name; ours stays plain until someone from the mosque has been asked.
      f.block(c - 0.62, c + 0.62, floor + 3.28, floor + 3.8, 0, 0.05, PLAQUE, 'flrtu', LAYER.stucco)
      f.block(c - 0.36, c + 0.36, floor + 3.8, floor + 3.95, 0, 0.05, PLAQUE, 'flrt', LAYER.stucco)
      for (const s of [c - 1.95, c + 1.95]) f.block(s - 0.13, s + 0.13, floor + 2, floor + 2.26, 0, 0.16, WHITE, 'flrtu', LAYER.gloss)
      f.block(c - 0.13, c + 0.13, belt + 0.3, belt + 1.9, 0, 0.03, SHUTTER, 'flrtu', LAYER.gloss)
      f.panel(c - 0.09, c + 0.09, belt + 0.35, belt + 1.85, 0.035, [0, 0, 0], LAYER.glass, [0.2, 0.2, 0.4, 0.8])
      return
    }
    f.panel(0, e.len, floor, top, 0, OLIVE, LAYER.stucco)
    if (!detail || Number(b.w[i]) < 2 || e.len < 5) return
    const n = Math.floor(e.len / 3.6)
    for (let k = 0; k < n; k++) shuttered(f, ((k + 0.5) * e.len) / n, floor + 0.95, 1.1, 1.75)
  })
  roof(m, b.ring, top - 0.4, hex(0xa9a49a))
  // Square below, eight-sided above, with a white balcony between.
  const at: Pt = [-346.5, -53.5], axis: Pt = [0.73, 0.68], y = top - 0.4, p = (up: number): V3 => [at[0], y + up, at[1]]
  m.box(p(0), axis, [2.7, 3.6, 2.7], OLIVE, 'fblrt', LAYER.stucco)
  m.box(p(3.6), axis, [3.7, 0.22, 3.7], WHITE, 'fblrtu', LAYER.stucco)
  for (const [s, t, long, deep] of [[0, 1.78, 3.7, 0.06], [0, -1.78, 3.7, 0.06], [1.78, 0, 0.06, 3.7], [-1.78, 0, 0.06, 3.7]]) {
    const q: V3 = [at[0] + axis[0] * s - axis[1] * t, y + 4.6, at[1] + axis[1] * s + axis[0] * t]
    m.box(q, axis, [long, 0.07, deep], WHITE, 'fblrtu', LAYER.metal)
    if (detail) for (let k = 0; k < 9; k++) { const u = (k / 8 - 0.5) * 3.6; m.box([q[0] + (long > 1 ? axis[0] : -axis[1]) * u, y + 3.8, q[2] + (long > 1 ? axis[1] : axis[0]) * u], axis, [0.03, 0.82, 0.03], WHITE, 'fblr', LAYER.metal) }
  }
  m.column(p(3.8), 1.18, 1.1, 4.3, OLIVE, 8, true, LAYER.stucco)
  if (detail) for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2, n: Pt = [Math.cos(a), Math.sin(a)], r = 1.07, side: Pt = [n[1], -n[0]]
    const f = new Face(m, { a: [at[0] + n[0] * r - side[0] * 0.4, at[1] + n[1] * r - side[1] * 0.4], b: [at[0] + n[0] * r + side[0] * 0.4, at[1] + n[1] * r + side[1] * 0.4], len: 0.8, dir: [-n[1], n[0]], out: n })
    lancet(f, 0.4, y + 5.2, 0.34, 1.5, WHITE, false)
  }
  m.column(p(8.1), 1.2, 1.45, 0.25, WHITE, 8, true, LAYER.stucco)
  m.column(p(8.35), 0.92, 0.88, 1.1, OLIVE, 8, true, LAYER.stucco)
  m.column(p(9.45), 0.95, 1.05, 0.14, WHITE, 8, true, LAYER.stucco)
  onion(m, p(9.55), 0.95, hex(0x7a6c5c))
}

/** Round-headed opening whose head swells past its sides, under a beaded moulding. `spring` is where the head begins. */
function horseshoe(f: Face, s: number, y: number, wide: number, spring: number, trim: Rgb, door: boolean) {
  const w = wide / 2, r = w * 1.14, cy = spring + r * 0.48, n = 14, from = -0.5, span = Math.PI + 1
  const wood = hex(0x6a2418), at = (k: number, grow: number, o: number) => { const t = from + (span * k) / n; return f.at(s + Math.cos(t) * (r + grow), cy + Math.sin(t) * (r + grow), o) }
  if (door) {
    f.panel(s - w, s + w, y, spring + 0.1, 0.015, wood, LAYER.gloss)
    f.panel(s - 0.015, s + 0.015, y, spring, 0.022, DARK, LAYER.gloss)
    for (const side of [-1, 1]) for (const [a, b] of [[0.2, 1], [1.15, 1.6]]) f.block(s + side * w * 0.5 - w * 0.33, s + side * w * 0.5 + w * 0.33, y + a, y + b, 0, 0.035, shade(wood, 1.25), 'flrtu', LAYER.gloss)
  } else f.panel(s - w, s + w, y, spring + 0.1, 0.015, [0, 0, 0], LAYER.glass, [0.1, 0.1, 0.9, 0.6])
  for (let k = 0; k < n; k++) {
    f.m.face(f.at(s, cy, 0.018), at(k, 0, 0.018), at(k + 1, 0, 0.018), [0, 0, 0], LAYER.glass, [[0.5, 0.6], [0.9, 0.7], [0.5, 0.9]])
    f.m.quad(at(k, 0, 0.07), at(k, 0.17, 0.07), at(k + 1, 0.17, 0.07), at(k + 1, 0, 0.07), trim, LAYER.stucco)
    f.m.quad(at(k, 0.17, 0.07), at(k, 0.17, 0), at(k + 1, 0.17, 0), at(k + 1, 0.17, 0.07), trim, LAYER.stucco)
    const t = from + (span * (k + 0.5)) / n, x = s + Math.cos(t) * (r + 0.19), h = cy + Math.sin(t) * (r + 0.19)
    f.block(x - 0.055, x + 0.055, h - 0.055, h + 0.055, 0, 0.1, trim, 'flrtu', LAYER.stucco)
  }
  f.panel(s - w, s + w, spring - 0.03, spring + 0.03, 0.03, wood, LAYER.gloss)
  for (const k of [-0.94, 0.94]) f.panel(s + k * w - 0.04, s + k * w + 0.04, y, spring, 0.03, wood, LAYER.gloss)
  // Slim columns either side, and a carved leaf on top.
  for (const side of [-1, 1]) {
    const x = s + side * (w + 0.16)
    f.block(x - 0.07, x + 0.07, y, spring - 0.12, 0, 0.12, trim, 'flr', LAYER.stucco)
    f.block(x - 0.16, x + 0.16, spring - 0.12, spring + 0.02, 0, 0.17, trim, 'flrtu', LAYER.stucco)
  }
  for (const [half, y0, y1] of [[0.24, 0.12, 0.3], [0.15, 0.3, 0.48], [0.06, 0.48, 0.64]]) f.block(s - half, s + half, cy + r + y0, cy + r + y1, 0, 0.09, trim, 'flrtu', LAYER.stucco)
}

/** The Noor el Hamedia Mosque, Long and Dorp Street, 1884: grey walls with white mouldings, and a tower over its door. */
function noor(m: Mesher, b: Building, heightAt: HeightAt, detail: boolean) {
  const wall = hex(0x6d686b), plinth = hex(0x2b2d33), LONG: Pt = [0.745, 0.667]
  const edges = b.ring.map((_, i) => edgeOf(b.ring, i)), high = Math.max(...b.ring.map((p) => heightAt(...p))) + 0.16, foot = high + 1.45, belt = high + 5.7, top = high + 7.1
  edges.forEach((e) => {
    if (e.len < 0.05) return
    const f = new Face(m, e), { low } = ground(e, heightAt)
    f.panel(0, e.len, low, foot, 0, plinth, LAYER.stucco, undefined, 0.8)
    f.panel(0, e.len, foot, top, 0, wall, LAYER.stucco)
    f.block(-0.03, e.len + 0.03, foot, foot + 0.09, 0, 0.06, WHITE, 'flrtu', LAYER.stucco)
    f.block(-0.05, e.len + 0.05, belt, belt + 0.14, 0, 0.1, WHITE, 'flrtu', LAYER.stucco)
    f.block(-0.1, e.len + 0.1, belt + 0.14, belt + 0.34, 0, 0.24, WHITE, 'flrtu', LAYER.stucco)
    f.block(0, e.len, top, top + 0.12, -0.24, 0.07, WHITE, 'fbtu', LAYER.stucco)
    if (!detail || e.len < 1) return
    for (let s = 0.12; s < e.len; s += 0.24) f.block(s - 0.05, s + 0.05, belt - 0.13, belt, 0, 0.07, WHITE, 'flru', LAYER.stucco)
  })
  roof(m, b.ring, top - 0.4, hex(0xa9a49a))
  // Long Street's front is one short wall each side of a middle piece that stands forward.
  const front = edges.filter((e) => looks(e, LONG) > 0.97 && e.len > 1 && e.a[1] > 114), floor = Math.max(...front.map((e) => ground(e, heightAt).floor))
  const span = (e: Edge[]): Edge => { const a = e[0].a, z = e[e.length - 1].b, len = Math.hypot(z[0] - a[0], z[1] - a[1]), dir: Pt = [(z[0] - a[0]) / len, (z[1] - a[1]) / len]; return { a, b: z, len, dir, out: [dir[1], -dir[0]] } }
  const middle = new Face(m, span(front.filter((e) => e.len < 2))), c = middle.len / 2
  if (detail) {
    horseshoe(middle, c, floor + 0.2, 1.4, floor + 3, WHITE, true)
    // The real stone over the door is lettered; ours stays plain until someone from the mosque has been asked.
    middle.block(c - 0.5, c + 0.5, belt - 0.75, belt - 0.32, 0, 0.05, PLAQUE, 'flrtu', LAYER.stucco)
    for (const e of front.filter((e) => e.len > 2)) {
      const f = new Face(m, e), outer = e.b[1] > 121
      horseshoe(f, f.len / 2 + (outer ? 0.25 : -0.25), foot + 0.65, 1, floor + 3.3, WHITE, false)
      for (let y = foot + 0.12, i = 0; y + 0.4 < belt - 0.2; y += 0.44, i++) f.block(outer ? 0 : f.len - 0.55, outer ? 0.55 : f.len, y, y + 0.4, 0, 0.05, WHITE, 'flrtu', LAYER.stucco)
    }
    for (const s of [c - 0.75, c, c + 0.75]) middle.block(s - 0.27, s + 0.27, top - 0.62, top - 0.15, 0, 0.04, WHITE, 'flrtu', LAYER.stucco)
  }
  for (let k = 0; k < 2; k++) middle.block(c - 1.1, c + 1.1, floor - 0.6, floor + 0.2 - k * 0.17, 0, 0.35 + k * 0.3, hex(0x55565a), 'flrt', LAYER.concrete)
  // The tower: eight sides, one of them facing Long Street, with a door onto the roof edge.
  const p = middle.at(c, 0, -1.5), turn = Math.atan2(middle.e.out[1], middle.e.out[0]) + Math.PI / 8
  const drum = (y: number, r0: number, r1: number, up: number, colour: Rgb) => {
    const ring = (r: number, k: number, h: number): V3 => [p[0] + Math.cos(turn + (k * Math.PI) / 4) * r, h, p[2] + Math.sin(turn + (k * Math.PI) / 4) * r]
    for (let k = 0; k < 8; k++) {
      m.quad(ring(r0, k + 1, y), ring(r0, k, y), ring(r1, k, y + up), ring(r1, k + 1, y + up), colour, LAYER.stucco)
      m.face(ring(r1, k + 1, y + up), ring(r1, k, y + up), [p[0], y + up, p[2]], colour, LAYER.stucco)
    }
  }
  drum(top - 0.4, 1.4, 1.36, 3.3, wall)
  drum(top + 2.75, 1.4, 1.62, 0.18, WHITE)
  drum(top + 2.93, 1.62, 1.62, 0.12, WHITE)
  drum(top + 3.05, 1.3, 1.22, 2.3, wall)
  drum(top + 5.25, 1.26, 1.45, 0.2, WHITE)
  drum(top + 5.45, 1.45, 1.45, 0.3, wall)
  drum(top + 5.75, 1.5, 1.5, 0.1, WHITE)
  if (detail) {
    const deep = 1.5 - 1.38 * Math.cos(Math.PI / 8), tower = new Face(m, { ...middle.e, a: [middle.e.a[0] - middle.e.out[0] * deep, middle.e.a[1] - middle.e.out[1] * deep], b: [middle.e.b[0] - middle.e.out[0] * deep, middle.e.b[1] - middle.e.out[1] * deep] })
    horseshoe(tower, c, top + 0.15, 0.62, top + 1.75, WHITE, true)
    for (let k = 1; k <= 4; k++) middle.block(0, middle.len, top + 0.1 + k * 0.24, top + 0.13 + k * 0.24, -0.1, -0.07, hex(0x8d9092), 'fbtu', LAYER.metal)
    for (let k = 0; k <= 4; k++) middle.block((k * (middle.len - 0.04)) / 4, (k * (middle.len - 0.04)) / 4 + 0.04, top, top + 1.1, -0.1, -0.06, hex(0x8d9092), 'fblr', LAYER.metal)
  }
  const black = hex(0x26282b), dome = top + 5.85, r = 0.98
  const shape = [[0.8, 0], [1, 0.22], [1.06, 0.5], [0.98, 0.8], [0.72, 1.08], [0.36, 1.25], [0.06, 1.32]]
  for (let i = 0; i + 1 < shape.length; i++) m.column([p[0], dome + shape[i][1] * r, p[2]], shape[i][0] * r, shape[i + 1][0] * r, (shape[i + 1][1] - shape[i][1]) * r, black, 14, false, LAYER.gloss)
  m.column([p[0], dome + 1.28 * r, p[2]], 0.035, 0.02, 1.15, black, 6, false, LAYER.metal)
  for (const y of [1.6, 1.85]) m.box([p[0], dome + y, p[2]], [1, 0], [0.12, 0.12, 0.12], black, 'fblrtu', LAYER.metal)
  // The crescent, open side up.
  for (let k = 0; k < 8; k++) {
    const t = Math.PI * (0.95 + (k * 1.1) / 7.5), q = middle.at(c + Math.cos(t) * 0.15, dome + 2.55 + Math.sin(t) * 0.15, -1.5)
    m.box(q, middle.along, [0.07, 0.06, 0.04], black, 'fblrtu', LAYER.metal)
  }
}

export const MOSQUES = { shafee, auwal, noor }
