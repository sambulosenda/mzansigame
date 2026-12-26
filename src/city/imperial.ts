/**
 * The old Imperial Hotel, Long and Shortmarket Street: rough sandstone below, grey walls above, and an
 * eight-sided tower on the corner. Shaped from photographs of the corner (docs/reference-photos.md).
 */
import type { Pt } from '../shared/geometry'
import { WALL } from '../shared/format'
import { IMPERIAL } from './bays'
import { roof } from './buildings'
import type { Building } from './data'
import { behind, plansOf } from './eateries'
import { Face, bars, board, edgeOf, pane, pierced, shopBay, veranda, windowBay } from './kit'
import type { Hole, Skin } from './kit'
import { hex, shade } from './mesher'
import type { Mesher, Rgb, V3 } from './mesher'
import { LAYER } from './surfaces'

const PAINT = hex(0x5c5b61), GREY = hex(0xe2e0da), SOOT = hex(0x2c2a2e), STONE = hex(0xc4a47c), RED = hex(0xb4574a), REDWOOD = hex(0x6e2428), SLATE = hex(0x57555a), DOME = hex(0xa9afb4), POST = hex(0x47679f), DARK = hex(0x1f1d1c)
const BAY = IMPERIAL.bay, ATTIC = 3.3

type Line = [number, number][]
/** Raised moulding following a line across the wall. */
function moulding(f: Face, c: number, y: number, line: Line, thick: number, o: number, colour: Rgb) {
  for (let i = 0; i + 1 < line.length; i++) {
    const [p, q] = [line[i], line[i + 1]], at = ([s, h]: [number, number], up: number, out: number) => f.at(c + s, y + h + up, out)
    f.m.quad(at(p, 0, o), at(q, 0, o), at(q, thick, o), at(p, thick, o), colour, LAYER.stucco)
    f.m.quad(at(p, thick, o), at(q, thick, o), at(q, thick, 0), at(p, thick, 0), colour, LAYER.stucco)
    f.m.quad(at(p, 0, 0), at(q, 0, 0), at(q, 0, o), at(p, 0, o), shade(colour, 0.7), LAYER.stucco)
  }
}
const mirrored = (half: Line): Line => [...half, ...half.slice(0, -1).reverse().map(([s, h]): [number, number] => [-s, h])]
/** The curling hood over each window. */
const hood = (f: Face, c: number, y: number, wide: number, colour: Rgb) => {
  moulding(f, c, y, mirrored([[-0.5, 0], [-0.46, 0.16], [-0.34, 0.19], [-0.27, 0.37], [-0.12, 0.42], [0, 0.55]].map(([s, h]): [number, number] => [s * wide, h])), 0.12, 0.13, colour)
  for (const s of [-0.5, 0.5]) f.block(c + s * wide - 0.1, c + s * wide + 0.1, y - 0.16, y + 0.06, 0, 0.16, colour, 'flrtu', LAYER.stucco)
}

/** Opening or plaque made of four overlapping rounds, taller than it is wide. `hole` puts dark glass in it. */
function quatrefoil(f: Face, c: number, y: number, high: number, rim: Rgb, hole: boolean) {
  const n = 28, at = (k: number, r: number, o: number) => {
    const t = (k / n) * Math.PI * 2, d = (0.68 + 0.32 * Math.abs(Math.cos(2 * t))) * high * 0.5 + r
    return f.at(c + Math.sin(t) * d * 0.72, y - Math.cos(t) * d, o)
  }
  for (let k = 0; k < n; k++) {
    if (hole) f.m.face(f.at(c, y, 0.015), at(k + 1, 0, 0.015), at(k, 0, 0.015), [0, 0, 0], LAYER.glass, [[0.5, 0.5], [0.8, 0.6], [0.6, 0.8]])
    for (const [r0, r1, o, colour] of [[0, hole ? 0.18 : 0.1, 0.09, hole ? shade(STONE, 1.15) : rim], ...(hole ? [[0.18, 0.4, 0.05, rim]] : [])] as [number, number, number, Rgb][]) {
      f.m.quad(at(k + 1, r0, o), at(k, r0, o), at(k, r1, o), at(k + 1, r1, o), colour, LAYER.stucco)
      f.m.quad(at(k + 1, r1, o), at(k, r1, o), at(k, r1, 0), at(k + 1, r1, 0), colour, LAYER.stucco)
    }
  }
  if (hole) for (const s of [-0.2, 0.2]) f.block(c + s - 0.02, c + s + 0.02, y - high * 0.42, y + high * 0.42, 0, 0.04, DARK, 'flr', LAYER.metal)
}

/** Small curved balcony between two turned columns, in front of a pair of doors. */
function balconette(f: Face, s0: number, s1: number, y: number, eaves: number, skin: Skin, trim: Rgb, seed: number) {
  const c = (s0 + s1) / 2, w = 0.95
  windowBay(f, s0, s1, y, eaves, 'doors', { ...skin, trim }, seed)
  f.block(c - w, c + w, y - 0.14, y, 0, 0.62, trim, 'flrtu', LAYER.stucco)
  f.block(c - w + 0.12, c + w - 0.12, y - 0.34, y - 0.14, 0, 0.42, trim, 'flru', LAYER.stucco)
  for (const s of [c - w + 0.12, c + w - 0.12]) {
    f.block(s - 0.14, s + 0.14, y - 0.62, y - 0.14, 0, 0.3, trim, 'flru', LAYER.stucco)
    f.m.column(f.at(s, y, 0.2), 0.13, 0.08, 0.7, trim, 6, false, LAYER.stucco)
    f.m.column(f.at(s, y + 0.7, 0.2), 0.11, 0.08, eaves - y - 1, trim, 6, false, LAYER.stucco)
    f.block(s - 0.16, s + 0.16, eaves - 0.3, eaves, 0, 0.36, trim, 'flru', LAYER.stucco)
  }
  for (let k = 0; k <= 9; k++) { const s = c - w + 0.05 + (k * (2 * w - 0.1)) / 9; f.block(s - 0.012, s + 0.012, y, y + 0.85, 0.56, 0.585, DARK, 'flr', LAYER.metal) }
  f.block(c - w, c + w, y + 0.85, y + 0.89, 0.55, 0.6, DARK, 'fbtu', LAYER.metal)
  for (const s of [c - w, c + w]) f.block(s - 0.015, s + 0.015, y + 0.85, y + 0.89, 0, 0.6, DARK, 'lrt', LAYER.metal)
}

/** Steep gable standing over one bay, with its own roof running back. */
function gable(f: Face, s0: number, s1: number, y: number) {
  const c = (s0 + s1) / 2, tip = y + 3.3, deep = -3.2, { m } = f
  const [l, r] = [s0 - 0.3, s1 + 0.3]
  m.face(f.at(l, y, 0.02), f.at(r, y, 0.02), f.at(c, tip + 0.3, 0.02), PAINT, LAYER.stucco, [[l, y], [r, y], [c, tip + 0.3]])
  for (const [p, q] of [[[l, y - 0.1], [c, tip + 0.15]], [[c, tip + 0.15], [r, y - 0.1]]]) {
    m.quad(f.at(p[0], p[1], 0.32), f.at(q[0], q[1], 0.32), f.at(q[0], q[1] + 0.42, 0.32), f.at(p[0], p[1] + 0.42, 0.32), SOOT, LAYER.stucco)
    m.quad(f.at(p[0], p[1], 0), f.at(q[0], q[1], 0), f.at(q[0], q[1], 0.32), f.at(p[0], p[1], 0.32), SOOT, LAYER.stucco)
    m.quad(f.at(p[0], p[1] + 0.42, 0.32), f.at(q[0], q[1] + 0.42, 0.32), f.at(q[0], q[1] + 0.42, deep), f.at(p[0], p[1] + 0.42, deep), SLATE, LAYER.slates)
  }
  m.face(f.at(s1, y, deep), f.at(s0, y, deep), f.at(c, tip + 0.5, deep), PAINT, LAYER.stucco)
}

export function imperial(m: Mesher, b: Building, heightAt: (x: number, z: number) => number, detail: boolean) {
  const edges = b.ring.map((_, i) => edgeOf(b.ring, i)), n = edges.length
  // Plain stone faces Shortmarket Street. The deck and the shopfronts are on Long Street.
  const side = edges.findIndex((_, i) => Number(b.w[i]) === WALL.longStreet), stony = (side + 1) % n, corner = edges[stony].a
  const floor = Math.max(heightAt(...edges[stony].a), heightAt(...edges[stony].b), heightAt(...edges[side].a)) + 0.16
  const first = floor + 4.6, second = first + 3.9, eaves = second + 3.5
  const wall: Skin = { colour: PAINT, layer: LAYER.stucco, trim: GREY, frame: hex(0xb9b8b4) }, stone: Skin = { colour: STONE, layer: LAYER.sandstone, trim: RED, frame: hex(0xd8d2c2) }

  /** Round-headed window in the stone, with a painted surround. */
  const arched = (f: Face, s0: number, s1: number, level: number, seed: number, open = false) => {
    const c = (s0 + s1) / 2, h: Hole = { l: c - 0.95, r: c + 0.95, b: level + 0.85, t: first - 0.75, deep: 0.35, arch: true }
    pierced(f, s0, s1, level, first, h, stone)
    if (!open) pane(f, h, -0.33, [s0, level, s1 - s0, first - level, seed, 3])
    bars(f, h, -0.28, 3, 4, 0.05, stone.frame)
    const spring = h.t - 0.95 * 0.9, arc: Line = Array.from({ length: 11 }, (_, k) => { const t = Math.PI - (k / 10) * Math.PI; return [Math.cos(t) * 1.13, Math.sin(t) * 1.02] })
    for (let k = 0; k < 10; k++) {
      const p = arc[k], q = arc[k + 1], put = ([s, y]: [number, number], grow: number) => f.at(c + s * grow, spring + y * grow, 0.06)
      m.quad(put(p, 0.84), put(q, 0.84), put(q, 1.06), put(p, 1.06), RED, LAYER.stucco)
    }
    for (const s of [-1.07, 1.07]) f.block(c + s - 0.12, c + s + 0.12, h.b, spring, 0, 0.06, RED, 'flr', LAYER.stucco)
    f.block(c - 1.25, c + 1.25, h.b - 0.16, h.b, 0, 0.14, RED, 'flrtu', LAYER.stucco)
  }

  edges.forEach((e, i) => {
    if (e.len < 0.05) return
    const f = new Face(m, e), L = e.len, low = Math.min(heightAt(...e.a), heightAt(...e.b)) - 0.4, front = i === stony || i === side
    if (!front) return f.panel(0, L, low, eaves, 0, hex(0xbdb6ab), LAYER.stucco, undefined, 0.8)
    f.panel(0, L, low, floor, 0, STONE, LAYER.sandstone, undefined, 0.8)
    f.block(0, L, first - 0.32, first, 0, 0.16, GREY, 'flrtu', LAYER.stucco)
    f.block(0, L, first - 0.1, first + 0.06, 0, 0.26, GREY, 'flrtu', LAYER.stucco)
    f.block(0, L, eaves - 0.22, eaves + 0.08, 0, 0.42, i === stony ? GREY : SOOT, 'flrtu', LAYER.stucco)
    // Slate slope behind the eaves, cut at the corner so the two sides meet.
    const cut = 4, up = eaves + 2.4, [l, r] = i === stony ? [0, L - cut] : [cut, L]
    m.quad(f.at(0, eaves + 0.08, 0.42), f.at(L, eaves + 0.08, 0.42), f.at(r, up, -cut), f.at(l, up, -cut), SLATE, LAYER.slates)
    m.quad(f.at(r, eaves, -cut), f.at(l, eaves, -cut), f.at(l, up, -cut), f.at(r, up, -cut), SLATE, LAYER.slates)
    if (i === stony) m.face(f.at(0, eaves, -cut), f.at(0, eaves, 0.42), f.at(0, up, -cut), PAINT, LAYER.stucco)
    else m.face(f.at(L, eaves, 0.42), f.at(L, eaves, -cut), f.at(L, up, -cut), PAINT, LAYER.stucco)
    if (!detail) {
      f.panel(0, L, floor, first, 0, STONE, LAYER.sandstone)
      return f.panel(0, L, first, eaves, 0, PAINT, LAYER.sashRow, [0, 0, Math.round(L / BAY), 2])
    }
    // Bays are counted away from the corner. The first piece is mostly behind the tower.
    const start = IMPERIAL.start, bays = Math.round((L - start) / BAY), wide = (L - start) / bays
    const span = (s0: number, s1: number): [number, number] => (i === stony ? [L - s1, L - s0] : [s0, s1])
    const [a, z] = span(0, start)
    f.panel(a, z, floor, first, 0, STONE, LAYER.sandstone)
    f.panel(a, z, first, eaves, 0, PAINT, LAYER.stucco)
    quatrefoil(f, (a + z) / 2, floor + 2.35, 1.75, RED, true)
    for (let k = 0; k < bays; k++) {
      const [s0, s1] = span(start + k * wide, start + (k + 1) * wide), c = (s0 + s1) / 2, seed = i * 41 + k * 13, eatery = behind(b, i, c)
      if (i === stony) {
        if (k % 4 === 0) {
          const h: Hole = { l: c - 0.6, r: c + 0.6, b: floor, t: floor + 3, deep: 0.4 }
          pierced(f, s0, s1, floor, first, h, stone)
          if (!eatery) f.panel(h.l, h.r, h.b, h.t, -0.38, DARK, LAYER.planks)
          for (const s of [-0.7, 0.7]) f.block(c + s - 0.12, c + s + 0.12, floor, floor + 3, 0, 0.08, shade(STONE, 1.15), 'flr', LAYER.stucco)
          f.block(c - 1, c + 1, floor + 3, floor + 3.25, 0, 0.22, shade(STONE, 1.15), 'flrtu', LAYER.stucco)
        } else arched(f, s0, s1, floor, seed, !!eatery)
        windowBay(f, s0, s1, first, second, 'sash', wall, seed)
        if (k % 2) {
          // Every second bay is framed in grey from the stone up to the balcony.
          for (const s of [c - 1.05, c + 1.05]) f.m.column(f.at(s, first + 0.06, 0.16), 0.13, 0.1, second - first - 0.6, GREY, 6, false, LAYER.stucco)
          f.block(c - 1.25, c + 1.25, second - 0.75, second - 0.5, 0, 0.34, GREY, 'flrtu', LAYER.stucco)
        }
        balconette(f, s0, s1, second, eaves, wall, GREY, seed + 5)
        continue
      }
      if (k === 0) arched(f, s0, s1, floor, seed)
      else shopBay(f, s0, s1, floor, first - 0.3, 'victorian', { ...stone, frame: REDWOOD }, k === 2 ? 1 : 0, seed, false, !!eatery)
      const dark: Skin = { ...wall, trim: SOOT, frame: SOOT }
      windowBay(f, s0, s1, first, second, 'doors', dark, seed)
      if (k > 0 && k < bays - 1) { balconette(f, s0, s1, second, eaves, dark, SOOT, seed + 5); continue }
      windowBay(f, s0, s1, second, eaves, 'arched', dark, seed + 5)
      hood(f, c, second + 2.75, 1.7, SOOT)
      for (const s of [s0 + 0.2, s1 - 0.2]) f.block(s - 0.2, s + 0.2, first, eaves + 0.3, 0, 0.12, GREY, 'flrt', LAYER.stucco)
      gable(f, s0, s1, eaves)
    }
  })
  // Names of the places to eat: over the door in the stone front, on the edge of the balcony on Long Street.
  if (detail) for (const p of plansOf(b)) board(new Face(m, edges[p.edge]), (p.row[p.from].s0 + p.row[p.to].s1) / 2, p.edge === stony ? first - 0.98 : first - 0.62, 3.8, p.index, p.edge === stony ? 0.24 : 2.42)
  roof(m, b.ring, eaves, hex(0xa9a49a))

  const f = new Face(m, edges[side])
  // The deck starts past the tower and runs to the end of the Long Street front.
  if (detail) {
    const { a, dir } = edges[side], len = f.len - 2.4, deck = new Face(m, { ...edges[side], len, b: [a[0] + dir[0] * len, a[1] + dir[1] * len] })
    veranda(deck, m, first, 3.9, { posts: POST, roof: GREY, tiers: 1, deep: 2.3, rail: 'none', open: true, columns: true, board: GREY }, (p) => heightAt(p[0], p[2]))
    for (let s = 0.05; s < len; s += 0.16) deck.block(s - 0.012, s + 0.012, first + 0.02, first + 1, 2.2, 2.225, DARK, 'flr', LAYER.metal)
    deck.block(0, len, first + 1, first + 1.05, 2.18, 2.24, DARK, 'fbtu', LAYER.metal)
    for (const s of [0.03, len - 0.03]) deck.block(s - 0.02, s + 0.02, first + 1, first + 1.05, 0, 2.2, DARK, 'lrt', LAYER.metal)
  }

  // The tower, with one flat side towards the crossing.
  const [p, q] = [edges[side].out, edges[stony].out], size = Math.hypot(p[0] + q[0], p[1] + q[1]), out: Pt = [(p[0] + q[0]) / size, (p[1] + q[1]) / size]
  const at: Pt = [corner[0] - out[0] * 1.2, corner[1] - out[1] * 1.2], turn = Math.atan2(out[1], out[0]) + Math.PI / 8, R = 2.35, top = eaves + ATTIC
  const ring = (r: number, k: number, y: number): V3 => [at[0] + Math.cos(turn + (k * Math.PI) / 4) * r, y, at[1] + Math.sin(turn + (k * Math.PI) / 4) * r]
  const drum = (y: number, r0: number, r1: number, up: number, colour: Rgb, layer: number = LAYER.stucco) => {
    for (let k = 0; k < 8; k++) {
      m.quad(ring(r0, k + 1, y), ring(r0, k, y), ring(r1, k, y + up), ring(r1, k + 1, y + up), colour, layer)
      m.face(ring(r1, k + 1, y + up), ring(r1, k, y + up), [at[0], y + up, at[1]], colour, layer)
      if (r1 > r0 || up < 0.5) m.face(ring(r0, k, y), ring(r0, k + 1, y), [at[0], y, at[1]], shade(colour, 0.7), layer)
    }
  }
  drum(first - 1.05, 1.5, 2.05, 0.45, GREY)
  drum(first - 0.6, 2.05, 2.4, 0.35, GREY)
  drum(first - 0.25, 2.5, 2.5, 0.3, GREY)
  const corners = Array.from({ length: 8 }, (_, k): Pt => { const [x, , z] = ring(R, k, 0); return [x, z] })
  corners.forEach((_, k) => {
    const e = edgeOf(corners, k), f = new Face(m, e), L = e.len, c = L / 2, turned = e.out[0] * out[0] + e.out[1] * out[1]
    if (!detail || turned < 0.3) f.panel(0, L, first, top, 0, PAINT, LAYER.stucco)
    else {
      f.panel(0, L, first, first + 0.7, 0, PAINT, LAYER.stucco)
      windowBay(f, 0, L, first + 0.7, second, 'sash', wall, k * 7, false)
      windowBay(f, 0, L, second, eaves, 'sash', wall, k * 7 + 3, false)
      for (const y of [first + 0.7 + (second - first - 0.7) * 0.86, second + (eaves - second) * 0.86]) hood(f, c, y, 1.25, GREY)
      f.panel(0, L, eaves, top, 0, PAINT, LAYER.stucco)
    }
    for (const s of [0.09, L - 0.09]) f.block(s - 0.09, s + 0.09, first, top, 0, 0.07, GREY, 'flr', LAYER.stucco)
    f.block(-0.02, L + 0.02, second - 0.1, second + 0.02, 0, 0.1, GREY, 'flrtu', LAYER.stucco)
    f.block(-0.02, L + 0.02, first + 0.64, first + 0.74, 0, 0.1, GREY, 'flrtu', LAYER.stucco)
    if (turned > 0.9 || turned < 0.3) return
    // The two sides in line with the streets have a small window, a plaque and a steep gable.
    if (detail) {
      quatrefoil(f, c, eaves + 1.05, 0.85, GREY, false)
      f.block(c - 0.36, c + 0.36, eaves + 1.85, eaves + 2.95, 0, 0.05, GREY, 'flrtu', LAYER.stucco)
      f.panel(c - 0.28, c + 0.28, eaves + 1.95, eaves + 2.87, 0.056, [0, 0, 0], LAYER.glass, [0.2, 0.2, 0.7, 0.8])
      for (const s of [-0.1, 0.1]) f.panel(c + s - 0.02, c + s + 0.02, eaves + 1.95, eaves + 2.87, 0.065, GREY, LAYER.gloss)
    }
    const tip = top + 1.45
    m.face(f.at(0, top, 0.1), f.at(L, top, 0.1), f.at(c, tip, 0.1), PAINT, LAYER.stucco)
    for (const [p, q] of [[[-0.15, top], [c, tip]], [[c, tip], [L + 0.15, top]]]) {
      m.quad(f.at(p[0], p[1], 0.3), f.at(q[0], q[1], 0.3), f.at(q[0], q[1] + 0.25, 0.3), f.at(p[0], p[1] + 0.25, 0.3), GREY, LAYER.stucco)
      m.quad(f.at(p[0], p[1], 0), f.at(q[0], q[1], 0), f.at(q[0], q[1], 0.3), f.at(p[0], p[1], 0.3), GREY, LAYER.stucco)
      m.quad(f.at(p[0], p[1] + 0.25, 0.3), f.at(q[0], q[1] + 0.25, 0.3), f.at(q[0], q[1] + 0.25, -1.6), f.at(p[0], p[1] + 0.25, -1.6), SLATE, LAYER.slates)
    }
  })
  drum(top - 0.12, 2.45, 2.65, 0.2, SOOT)
  drum(top + 0.08, 2.65, 2.65, 0.14, GREY)
  for (const [y, r0, r1, up] of [[0.22, 2.1, 2.05, 1.1], [1.32, 2.05, 1.65, 0.8], [2.12, 1.65, 0.95, 0.5], [2.62, 0.95, 0.3, 0.2]]) drum(top + y, r0, r1, up, DOME, LAYER.metal)
  m.column([at[0], top + 2.8, at[1]], 0.22, 0.26, 0.3, GREY, 8, true, LAYER.stucco)
  m.column([at[0], top + 3.1, at[1]], 0.1, 0.02, 1.1, GREY, 6, false, LAYER.metal)
}
