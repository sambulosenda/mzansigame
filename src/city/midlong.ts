/** Shapes for the fronts between Longmarket and Wale Street that the rules for the street can't make. docs/reference-photos.md says which photographs they follow. */
import type { Pt } from '../shared/geometry'
import type { Building } from './data'
import { Face, balusters, bars, edgeOf, pane, pierced, windowBay } from './kit'
import type { Hole, Skin } from './kit'
import { hex, shade } from './mesher'
import type { Mesher, Rgb } from './mesher'
import { LAYER } from './surfaces'
import { WALL } from '../shared/format'

/** Small railed balcony in front of one window. */
export function juliet(f: Face, c: number, wide: number, y: number, deep: number, slab: Rgb, iron: Rgb) {
  const l = c - wide / 2, r = c + wide / 2
  f.block(l, r, y - 0.14, y, 0, deep, slab, 'flrtu', LAYER.stucco)
  for (const s of [l + 0.16, r - 0.3]) f.block(s, s + 0.14, y - 0.42, y - 0.14, 0, deep * 0.6, slab, 'flru', LAYER.stucco)
  balusters(f, l + 0.03, r - 0.03, y, y + 0.88, deep - 0.05, iron, 0.14, 0.016)
  f.block(l, r, y + 0.86, y + 0.92, deep - 0.08, deep - 0.02, iron, 'fbtu', LAYER.gloss)
  for (const s of [l, r - 0.04]) for (const h of [0.3, 0.86]) f.block(s, s + 0.04, y + h, y + h + 0.05, 0, deep - 0.04, iron, 'lrtu', LAYER.gloss)
}

/** Wide round-headed window with a fan of small panes, filling one bay. */
export function fanlight(f: Face, s0: number, s1: number, y0: number, y1: number, skin: Skin, seed: number) {
  const c = (s0 + s1) / 2, w = (s1 - s0) * 0.33, h: Hole = { l: c - w, r: c + w, b: y0 + 0.45, t: y1 - 0.35, deep: 0.25, arch: true }, spring = h.t - w * 0.9, o = -0.17
  pierced(f, s0, s1, y0, y1, h, skin)
  pane(f, h, -0.22, [s0, y0, s1 - s0, y1 - y0, seed % 97, 0])
  bars(f, h, o, 6, 1, 0.04, skin.frame, LAYER.metal)
  for (let y = h.b + 0.5; y < spring; y += 0.5) f.block(h.l, h.r, y - 0.02, y + 0.02, o - 0.02, o + 0.015, skin.frame, 'ftu', LAYER.metal)
  const ray = (a: number, k: number, out: number) => f.at(c + Math.cos(a) * w * k, spring + Math.sin(a) * w * 0.9 * k, out)
  for (let i = 0; i < 10; i++) {
    const [a, b] = [(i / 10) * Math.PI, ((i + 1) / 10) * Math.PI]
    f.m.quad(ray(a, 0.6, o + 0.02), ray(a, 0.66, o + 0.02), ray(b, 0.66, o + 0.02), ray(b, 0.6, o + 0.02), skin.frame, LAYER.metal)
    // Heavy blocks of the arch, standing out by turns.
    f.m.quad(ray(a, 1, 0.1), ray(a, 1.24, 0.1), ray(b, 1.24, 0.1), ray(b, 1, 0.1), shade(skin.colour, i % 2 ? 1.12 : 1), skin.layer)
    f.m.quad(ray(a, 1.24, 0.1), ray(a, 1.24, 0), ray(b, 1.24, 0), ray(b, 1.24, 0.1), shade(skin.colour, 0.9), skin.layer)
  }
}

/** Upper floor of the old bank at 102 Long Street: a deep porch behind two tall columns, with a balconied window and a barred half-moon each side. */
export function bankFloor(f: Face, y0: number, y1: number, skin: Skin, iron: Rgb, seed: number) {
  const L = f.len, a = L * 0.33, b = L * 0.67, { m } = f, { trim, colour } = skin, sill = y0 + 1.55
  for (const [s0, s1, i] of [[0, a, 0], [b, L, 1]]) {
    const c = (s0 + s1) / 2
    windowBay(f, s0, s1, y0, sill, 'arched', { ...skin, colour }, seed + i, false)
    f.block(c - 0.24, c + 0.24, sill - 0.32, sill + 0.35, 0, 0.12, trim, 'flrtu', LAYER.stucco)
    // Lines between the courses of stone.
    for (let y = y0 + 0.5; y < y1 - 0.5; y += 0.52) for (const [l, r] of [[s0, c - 1.05], [c + 1.05, s1]]) f.panel(l, r, y, y + 0.03, 0.004, shade(colour, 0.62), LAYER.stucco)
    const h: Hole = { l: c - 0.62, r: c + 0.62, b: sill + 0.5, t: y1 - 0.85, deep: 0.22 }
    pierced(f, s0, s1, sill, y1, h, skin)
    pane(f, h, -0.2, [s0, sill, s1 - s0, y1 - sill, seed % 91, i])
    bars(f, h, -0.165, 3, 4, 0.04, skin.frame, LAYER.metal)
    juliet(f, c, 1.9, sill + 0.5, 0.6, trim, iron)
  }
  const deep = 1.3, h: Hole = { l: a + 0.1, r: b - 0.1, b: y0 + 0.05, t: y1 - 0.5, deep }
  pierced(f, a, b, y0, y1, h, skin)
  f.shelf(h.l, h.r, h.b + 0.01, -deep, 0, shade(colour, 0.7), LAYER.concrete)
  const back = new Face(m, { ...f.e, a: [f.e.a[0] - f.e.out[0] * deep, f.e.a[1] - f.e.out[1] * deep], b: [f.e.b[0] - f.e.out[0] * deep, f.e.b[1] - f.e.out[1] * deep] })
  for (let k = 0; k < 3; k++) windowBay(back, h.l + (k * (h.r - h.l)) / 3, h.l + ((k + 1) * (h.r - h.l)) / 3, h.b, h.t, 'arched', skin, seed + k * 7, false)
  for (const s of [h.l + 0.5, h.r - 0.5]) {
    const at = (y: number) => f.at(s, y, -0.38)
    m.column(at(h.b), 0.42, 0.42, 0.25, trim, 12, true, LAYER.stucco)
    m.column(at(h.b + 0.25), 0.33, 0.27, h.t - h.b - 0.85, trim, 14, false, LAYER.stucco)
    m.column(at(h.t - 0.6), 0.27, 0.46, 0.45, trim, 10, false, LAYER.stucco)
    f.block(s - 0.45, s + 0.45, h.t - 0.15, h.t, -0.83, 0.05, trim, 'flru', LAYER.stucco)
  }
}

/** The part of a clockwise outline further than `by` metres behind one of its edges, and which edge each wall came from (-1 for the cut). */
function behindEdge(ring: Pt[], edge: number, by: number) {
  const e = edgeOf(ring, edge), depth = (p: Pt) => (e.a[0] - p[0]) * e.out[0] + (e.a[1] - p[1]) * e.out[1] - by
  const out: { p: Pt; from: number }[] = []
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], [a, b] = [depth(p), depth(q)], cut = (): Pt => [p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)]
    if (a >= 0) out.push({ p, from: i })
    if (a >= 0 !== b >= 0) out.push({ p: cut(), from: a >= 0 ? -1 : i })
  })
  return out
}

/** The block at the corner of Wale Street: a blank granite base with thin slots, and offices behind upright concrete fins set back above it. */
export function graniteBlock(m: Mesher, b: Building, heightAt: (x: number, z: number) => number, roof: (m: Mesher, ring: Pt[], y: number, colour: Rgb, layer?: number) => void, detail: boolean) {
  const stone = hex(0x78746d), pale = hex(0xc9c5bb), wall = hex(0x8d8375), dark = hex(0x25211e), brown = hex(0x7d6750), steel = hex(0x8b8d8c)
  const base = b.base + 8.4, top = b.base + b.height, long = b.ring.findIndex((_, i) => Number(b.w[i]) === WALL.longStreet)
  b.ring.forEach((_, i) => {
    const e = edgeOf(b.ring, i), f = new Face(m, e), L = e.len, level = Math.max(heightAt(...e.a), heightAt(...e.b)) + 0.16, bottom = Math.min(heightAt(...e.a), heightAt(...e.b)) - 0.4
    f.panel(0, L, bottom, base, 0, stone, LAYER.granite)
    if (Number(b.w[i]) < WALL.street) return
    f.block(0, L, base, base + 0.25, -0.3, 0.06, stone, 'fbtu', LAYER.granite)
    if (!detail) return
    for (let y = level + 2; y < base; y += 2.05) f.panel(0, L, y, y + 0.03, 0.004, dark, LAYER.metal)
    const mid = level + 3.85, garage = i === long ? [L - 11, L - 4.2] : [L, L]
    f.block(0, L, mid - 0.45, mid, 0, 0.05, shade(stone, 1.08), 'ftu', LAYER.granite)
    for (let s = i === long ? 6.2 : 1; s < L - 0.5; s += 1.55) f.panel(s, s + 0.24, mid + 0.25, base - 0.35, 0.01, dark, LAYER.metal)
    if (i === long) {
      // Projecting brown fins at the Wale Street end.
      for (let s = 0.4; s < 5; s += 0.42) f.block(s, s + 0.12, mid - (Math.floor(s / 1.7) % 2 ? 0.1 : 1.1), base + 0.05, 0, 0.5, brown, 'flrtu', LAYER.metal)
      for (const s of [6.4, 8.4, 10.4]) { f.panel(s, s + 1.5, mid - 1.2, mid - 0.65, 0.01, dark, LAYER.metal); f.block(s, s + 1.5, mid - 1.25, mid - 1.17, 0, 0.16, pale, 'flrtu', LAYER.metal) }
      const roll = (l: number, r: number, colour: Rgb, across: boolean) => {
        f.panel(l, r, level, mid - 0.5, 0.012, shade(colour, 0.55), LAYER.metal)
        if (across) for (let y = level + 0.05; y < mid - 0.6; y += 0.14) f.block(l, r, y, y + 0.09, 0, 0.05, colour, 'ft', LAYER.metal)
        else for (let s = l + 0.05; s < r - 0.1; s += 0.32) f.block(s, s + 0.26, level, mid - 0.5, 0, 0.04, colour, 'flr', LAYER.metal)
      }
      roll(garage[0], garage[1], steel, true)
      roll(L - 3.7, L - 0.7, brown, false)
    }
    for (let s = 1; s < Math.min(L, i === long ? garage[0] - 1 : L) - 1; s += 1.7) f.panel(s, s + 0.9, level + 0.12, level + 0.42, 0.01, dark, LAYER.metal)
    f.block(0.1, L - 0.1, base + 1.1, base + 1.16, -0.2, -0.14, pale, 'fbtu', LAYER.metal)
    for (let s = 0.1; s < L; s += 1.5) f.block(s, s + 0.05, base + 0.25, base + 1.1, -0.2, -0.14, pale, 'fblr', LAYER.metal)
  })
  roof(m, b.ring, base, hex(0x9a958a))
  const cut = behindEdge(b.ring, long, 3.4), ring = cut.map((c) => c.p), skin: Skin = { colour: wall, layer: LAYER.concrete, trim: pale, frame: hex(0x3a3f42) }
  const storeys = Math.round((top - base) / 3.05), high = (top - base) / storeys
  cut.forEach(({ from }, i) => {
    const e = edgeOf(ring, i), L = e.len
    if (L < 0.05) return
    const f = new Face(m, e), kind = from < 0 ? WALL.longStreet : Number(b.w[from])
    if (kind < WALL.street) return f.panel(0, L, base, top, 0, pale, LAYER.concrete)
    const n = Math.max(1, Math.round(L / 3.8)), wide = L / n
    if (!detail) f.panel(0, L, base, top, 0, pale, LAYER.officeRow, [0, 0, n, storeys])
    else for (let s = 0; s < storeys; s++) {
      const y = base + s * high
      for (let k = 0; k < n; k++) windowBay(f, k * wide, (k + 1) * wide, y, y + high, 'strip', skin, k * 13 + s * 29, false)
      const each = wide / 3
      for (let k = 0; k <= n * 3; k++) { const at = Math.min(L - 0.14, k * each + (s % 2 ? each * 0.5 : 0)); f.block(at, at + 0.14, y + 0.1, y + high - 0.12, 0, 0.62, pale, 'flrtu', LAYER.concrete) }
      f.block(0, L, y - 0.14, y + 0.1, 0, 0.16, pale, 'flrtu', LAYER.concrete)
    }
    f.block(0, L, top, top + 0.8, -0.25, 0.12, pale, 'fblrtu', LAYER.concrete)
  })
  roof(m, ring, top + 0.02, hex(0xa9a49a))
}
