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

export const MOSQUES = { shafee, auwal }
