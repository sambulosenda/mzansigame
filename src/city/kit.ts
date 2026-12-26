/** Building parts with real depth: windows set into the wall, shopfronts, balconies and mouldings. */
import type { Pt } from '../shared/geometry'
import { Mesher, hex, shade } from './mesher'
import type { Rgb, V3 } from './mesher'
import { BOARDS_EACH, BOARD_SHAPE, LAYER, boardLayer } from './surfaces'

export type Edge = { a: Pt; b: Pt; len: number; dir: Pt; out: Pt }
export function edgeOf(ring: Pt[], i: number): Edge {
  const a = ring[i], b = ring[(i + 1) % ring.length]
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6
  const dir: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
  return { a, b, len, dir, out: [dir[1], -dir[0]] }
}

/** One wall, measured the way you see it from the street: `s` from the left end, `y` up, `o` out towards you. */
export class Face {
  /** Direction from left to right, as seen from outside. */
  readonly along: Pt
  constructor(readonly m: Mesher, readonly e: Edge) { this.along = [-e.dir[0], -e.dir[1]] }
  get len() { return this.e.len }

  at(s: number, y: number, o = 0): V3 {
    const { b, dir, out } = this.e
    return [b[0] - dir[0] * s + out[0] * o, y, b[1] - dir[1] * s + out[1] * o]
  }
  /** Flat panel facing the street. */
  panel(s0: number, s1: number, y0: number, y1: number, o: number, colour: Rgb, layer: number = LAYER.plain, uv?: [number, number, number, number], low = 1) {
    if (s1 - s0 < 0.005 || y1 - y0 < 0.005) return
    this.m.quad(this.at(s0, y0, o), this.at(s1, y0, o), this.at(s1, y1, o), this.at(s0, y1, o), colour, layer, uv ?? [s0, y0, s1, y1], low)
  }
  /** Block standing out from `o0` to `o1`. Sides as in Mesher.box. */
  block(s0: number, s1: number, y0: number, y1: number, o0: number, o1: number, colour: Rgb, sides = 'flrtu', layer: number = LAYER.plain) {
    if (s1 - s0 < 0.005) return
    const c = this.at((s0 + s1) / 2, y0, (o0 + o1) / 2)
    this.m.box(c, this.along, [s1 - s0, y1 - y0, o1 - o0], colour, sides, layer)
  }
  /** Horizontal strip, seen from above (or from below when `under`). */
  shelf(s0: number, s1: number, y: number, o0: number, o1: number, colour: Rgb, layer: number = LAYER.plain, under = false) {
    if (under) this.m.quad(this.at(s0, y, o0), this.at(s1, y, o0), this.at(s1, y, o1), this.at(s0, y, o1), colour, layer)
    else this.m.quad(this.at(s0, y, o1), this.at(s1, y, o1), this.at(s1, y, o0), this.at(s0, y, o0), colour, layer)
  }
}

export type Skin = { colour: Rgb; layer: number; trim: Rgb; frame: Rgb; /** Low wall under the shop windows. */ plinth?: Rgb }
export type Hole = { l: number; r: number; b: number; t: number; deep: number; arch?: boolean }

const ARCH = 7
const archPoint = (h: Hole, k: number): [number, number] => {
  const a = Math.PI - (k / ARCH) * Math.PI, w = (h.r - h.l) / 2
  return [(h.l + h.r) / 2 + Math.cos(a) * w, h.t - w * 0.9 + Math.sin(a) * w * 0.9]
}
const spring = (h: Hole) => (h.arch ? h.t - ((h.r - h.l) / 2) * 0.9 : h.t)

/** Wall between s0..s1 and y0..y1 with an opening cut through it, including the depth of the opening. */
export function pierced(f: Face, s0: number, s1: number, y0: number, y1: number, h: Hole, skin: Skin) {
  const { colour, layer } = skin
  f.panel(s0, h.l, y0, y1, 0, colour, layer)
  f.panel(h.r, s1, y0, y1, 0, colour, layer)
  f.panel(h.l, h.r, y0, h.b, 0, colour, layer)
  const inner = shade(colour, 0.72), top = spring(h), m = f.m
  const back = (s: number, y: number) => f.at(s, y, -h.deep), front = (s: number, y: number) => f.at(s, y, 0)
  m.quad(front(h.l, h.b), back(h.l, h.b), back(h.l, top), front(h.l, top), inner, layer)
  m.quad(back(h.r, h.b), front(h.r, h.b), front(h.r, top), back(h.r, top), inner, layer)
  m.quad(front(h.l, h.b), front(h.r, h.b), back(h.r, h.b), back(h.l, h.b), colour, layer)
  if (!h.arch) {
    f.panel(h.l, h.r, h.t, y1, 0, colour, layer)
    m.quad(back(h.l, h.t), back(h.r, h.t), front(h.r, h.t), front(h.l, h.t), shade(colour, 0.5), layer)
    return
  }
  for (let k = 0; k < ARCH; k++) {
    const [ax, ay] = archPoint(h, k), [bx, by] = archPoint(h, k + 1)
    const i = m.vertex(front(ax, ay), [f.e.out[0], 0, f.e.out[1]], colour, ax, ay, layer)
    for (const [x, y] of [[bx, by], [bx, y1], [ax, y1]]) m.vertex(front(x, y), [f.e.out[0], 0, f.e.out[1]], colour, x, y, layer)
    m.tri(i, i + 1, i + 2)
    m.tri(i, i + 2, i + 3)
    m.quad(back(ax, ay), back(bx, by), front(bx, by), front(ax, ay), shade(colour, 0.6), layer)
  }
}

/** Glass filling an opening. `cell` maps the wall to rooms: [left, bottom, room width, storey height]. */
export function pane(f: Face, h: Hole, o: number, cell: number[], shop = false) {
  const u = (s: number) => (s - cell[0]) / cell[2] + cell[4], v = (y: number) => (y - cell[1]) / cell[3] + cell[5]
  const layer = shop ? LAYER.shopGlass : LAYER.glass, top = spring(h)
  f.panel(h.l, h.r, h.b, top, o, [0, 0, 0], layer, [u(h.l), v(h.b), u(h.r), v(top)])
  if (!h.arch) return
  const mid = (h.l + h.r) / 2
  for (let k = 0; k < ARCH; k++) {
    const p = archPoint(h, k), q = archPoint(h, k + 1)
    f.m.face(f.at(mid, top, o), f.at(q[0], q[1], o), f.at(p[0], p[1], o), [0, 0, 0], layer, [[u(mid), v(top)], [u(q[0]), v(q[1])], [u(p[0]), v(p[1])]])
  }
}

/** Timber or steel bars: `cols` and `rows` are the number of panes. */
export function bars(f: Face, h: Hole, o: number, cols: number, rows: number, wide: number, colour: Rgb, layer: number = LAYER.gloss, edge = 0.07) {
  const top = spring(h)
  f.panel(h.l, h.l + edge, h.b, top, o, colour, layer)
  f.panel(h.r - edge, h.r, h.b, top, o, colour, layer)
  f.panel(h.l, h.r, h.b, h.b + edge * 1.3, o, colour, layer)
  if (!h.arch) f.panel(h.l, h.r, h.t - edge, h.t, o, colour, layer)
  for (let i = 1; i < cols; i++) {
    const s = h.l + ((h.r - h.l) * i) / cols
    f.block(s - wide / 2, s + wide / 2, h.b, h.arch ? h.t - 0.03 : h.t, o - 0.03, o + 0.012, colour, 'flr', layer)
  }
  for (let i = 1; i < rows; i++) {
    const y = h.b + ((h.t - h.b) * i) / rows
    f.block(h.l, h.r, y - wide / 2, y + wide / 2, o - 0.03, o + 0.015, colour, 'ftu', layer)
  }
}

export type WindowStyle = 'sash' | 'arched' | 'doors' | 'casement' | 'steel' | 'strip' | 'cottage'

/** One bay of wall with its window. `seed` varies the room behind the glass. */
export function windowBay(f: Face, s0: number, s1: number, y0: number, y1: number, style: WindowStyle, skin: Skin, seed: number, rich = true) {
  const w = s1 - s0, tall = y1 - y0, mid = (s0 + s1) / 2, { trim, frame } = skin
  const cell = [s0, y0, w, tall, seed % 97, seed % 61]
  const size: Record<WindowStyle, [number, number, number, number]> = {
    // Width, bottom, top (as shares of the storey) and depth.
    sash: [Math.min(1.15, w * 0.46), 0.24, 0.82, 0.17], arched: [Math.min(1.2, w * 0.48), 0.22, 0.84, 0.2],
    doors: [Math.min(1.35, w * 0.52), 0.02, 0.8, 0.2], casement: [Math.min(1.7, w * 0.56), 0.32, 0.76, 0.13],
    steel: [w * 0.7, 0.28, 0.8, 0.14], strip: [w * 0.92, 0.28, 0.82, 0.18], cottage: [Math.min(1, w * 0.36), 0.28, 0.76, 0.2],
  }
  const [wide, low, high, deep] = size[style]
  const h: Hole = { l: mid - wide / 2, r: mid + wide / 2, b: y0 + tall * low, t: y0 + tall * high, deep, arch: style === 'arched' }
  pierced(f, s0, s1, y0, y1, h, skin)
  pane(f, h, -deep + 0.02, cell)
  const o = -deep + 0.055
  if (style === 'sash' || style === 'cottage') bars(f, h, o, 2, style === 'cottage' ? 4 : 2, 0.035, frame)
  else if (style === 'arched') bars(f, h, o, 2, 2, 0.045, frame)
  else if (style === 'casement') bars(f, h, o, wide > 1.4 ? 3 : 2, 1, 0.05, frame)
  else if (style === 'steel') bars(f, h, o, Math.max(3, Math.round(wide / 0.55)), 3, 0.03, frame, LAYER.metal, 0.05)
  else if (style === 'strip') bars(f, h, o, Math.max(2, Math.round(wide / 1.3)), 1, 0.06, frame, LAYER.metal, 0.05)
  else {
    // Double doors onto the balcony, solid below and glazed above.
    bars(f, h, o, 2, 1, 0.07, frame)
    f.block(h.l, h.r, h.t - 0.5, h.t - 0.44, o - 0.03, o + 0.015, frame, 'ftu', LAYER.gloss)
    f.block(h.l + 0.07, h.r - 0.07, h.b, h.b + 0.65, o - 0.04, o + 0.01, shade(frame, 0.92), 'ft', LAYER.gloss)
  }
  if (!rich) return
  if (style === 'sash' || style === 'arched' || style === 'cottage' || style === 'casement')
    f.block(h.l - 0.12, h.r + 0.12, h.b - 0.1, h.b, 0, 0.13, trim, 'flrtu', LAYER.stucco)
  if (style === 'sash' || style === 'doors') {
    for (const [a, b] of [[h.l - 0.15, h.l], [h.r, h.r + 0.15]]) f.block(a, b, h.b, h.t + 0.15, 0, 0.05, trim, 'flr', LAYER.stucco)
    f.block(h.l, h.r, h.t, h.t + 0.15, 0, 0.05, trim, 'fu', LAYER.stucco)
    f.block(h.l - 0.24, h.r + 0.24, h.t + 0.15, h.t + 0.27, 0, 0.17, trim, 'flrtu', LAYER.stucco)
  }
  if (style === 'arched') {
    for (let k = 0; k < ARCH; k++) {
      const p = archPoint(h, k), q = archPoint(h, k + 1), grow = ([x, y]: number[]): [number, number] => {
        const cy = spring(h), k2 = 1 + 0.16 / (wide / 2)
        return [mid + (x - mid) * k2, cy + (y - cy) * k2]
      }
      const [P, Q] = [grow(p), grow(q)]
      f.m.quad(f.at(p[0], p[1], 0.05), f.at(q[0], q[1], 0.05), f.at(Q[0], Q[1], 0.05), f.at(P[0], P[1], 0.05), trim, LAYER.stucco)
      f.m.quad(f.at(P[0], P[1], 0.05), f.at(Q[0], Q[1], 0.05), f.at(Q[0], Q[1], 0), f.at(P[0], P[1], 0), trim, LAYER.stucco)
    }
    f.block(mid - 0.1, mid + 0.1, h.t - 0.02, h.t + 0.3, 0, 0.1, trim, 'flrtu', LAYER.stucco)
  }
}

/** Windows standing out from the wall on slanted sides, over one or more storeys, with a moulded cap. */
export function oriel(f: Face, c: number, wide: number, y0: number, high: number, storeys: number, skin: Skin, seed: number) {
  const { m } = f, deep = 0.75, l = c - wide / 2, r = c + wide / 2, y1 = y0 + high * storeys
  const across = (s: number, o: number): Pt => { const p = f.at(s, 0, o); return [p[0], p[2]] }
  const plan = [across(l, 0), across(l + deep, deep), across(r - deep, deep), across(r, 0)]
  for (let i = 0; i < 3; i++) {
    // An edge runs right to left as seen from the street.
    const [b, a] = [plan[i], plan[i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), dir: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
    const side = new Face(m, { a, b, len, dir, out: [dir[1], -dir[0]] })
    for (let s = 0; s < storeys; s++) windowBay(side, 0, len, y0 + s * high, y0 + (s + 1) * high, 'sash', skin, seed + i * 11 + s * 23, false)
    side.block(-0.05, len + 0.05, y1 - 0.12, y1 + 0.1, 0, 0.14, skin.trim, 'flrtu', LAYER.stucco)
  }
  const cap = plan.map(([x, z]): V3 => [x, y1 + 0.1, z]), foot = plan.map(([x, z]): V3 => [x, y0, z])
  for (const k of [1, 2]) {
    m.face(cap[0], cap[k], cap[k + 1], skin.trim, LAYER.stucco)
    m.face(foot[0], foot[k + 1], foot[k], shade(skin.colour, 0.6), skin.layer)
  }
}

export type ShopStyle = 'victorian' | 'modern' | 'arcade' | 'lobby'

/** Street-level bay: glass over a low plinth, a set-back door in every third bay, pilasters and a name board. */
export function shopBay(f: Face, s0: number, s1: number, y0: number, y1: number, style: ShopStyle, skin: Skin, i: number, seed: number, shutter: boolean, /** No glass: there is a real room behind it. */ open = false) {
  const w = s1 - s0, { trim, frame } = skin, board = Math.min(0.62, (y1 - y0) * 0.17)
  const post = style === 'lobby' ? 0.18 : 0.24, head = y1 - board - 0.12
  const door = i % 3 === 1 || w < 2.2
  const deep = door && !open ? 0.75 : style === 'modern' ? 0.18 : 0.28
  const h: Hole = { l: s0 + post, r: s1 - post, b: y0 + (door ? 0.03 : style === 'lobby' ? 0.12 : 0.5), t: head, deep }
  const wall: Skin = style === 'lobby' ? { ...skin, layer: LAYER.granite, colour: hex(0x6d6a66) } : skin
  pierced(f, s0, s1, y0, y1, h, wall)
  const cell = [s0, y0, w, y1 - y0, seed % 89, seed % 53]
  const o = -deep + 0.05
  if (shutter && !door) {
    // Rolled-down steel shutter.
    for (let y = h.b; y < h.t - 0.05; y += 0.11) {
      f.m.quad(f.at(h.l, y, o), f.at(h.r, y, o), f.at(h.r, y + 0.08, o + 0.03), f.at(h.l, y + 0.08, o + 0.03), hex(0x9a9d9c), LAYER.metal)
      f.m.quad(f.at(h.l, y + 0.08, o + 0.03), f.at(h.r, y + 0.08, o + 0.03), f.at(h.r, y + 0.11, o), f.at(h.l, y + 0.11, o), hex(0x6e7170), LAYER.metal)
    }
  } else {
    if (!open) pane(f, h, -deep + 0.02, cell, true)
    const cols = door ? 2 : w > 3 ? 3 : 2
    if (!open || !door) bars(f, h, o, cols, 1, 0.05, frame, style === 'victorian' ? LAYER.gloss : LAYER.metal)
    f.block(h.l, h.r, h.t - 0.62, h.t - 0.56, o - 0.03, o + 0.02, frame, 'ftu', LAYER.gloss)
    if (door && !open) f.block(h.l + 0.05, h.r - 0.05, h.b, h.b + 0.3, o - 0.03, o + 0.01, frame, 'ft', LAYER.gloss)
  }
  if (style === 'lobby') return
  if (!door && skin.layer === LAYER.mosaic) f.panel(h.l, h.r, y0, h.b, 0.012, [1, 1, 1], LAYER.mosaic)
  else if (!door) f.block(h.l, h.r, y0, h.b, -0.05, 0.03, skin.plinth ?? shade(frame, 0.8), 'ft', LAYER.gloss)
  if (skin.layer === LAYER.mosaic) return f.panel(s0, s0 + post, y0, head, 0.012, [1, 1, 1], LAYER.mosaic)
  // Pilaster with a little base and cap.
  f.block(s0 - post / 2, s0 + post, y0, head, 0, 0.07, trim, 'flr', LAYER.stucco)
  f.block(s0 - post / 2 - 0.03, s0 + post + 0.03, y0, y0 + 0.35, 0, 0.11, shade(trim, 0.85), 'flrt', LAYER.stucco)
  f.block(s0 - post / 2 - 0.04, s0 + post + 0.04, head - 0.14, head, 0, 0.13, trim, 'flrtu', LAYER.stucco)
}

/** Name board and the small cornice that throws rain off it. */
export function fascia(f: Face, y1: number, high: number, colour: Rgb, trim: Rgb) {
  f.block(0, f.len, y1 - high - 0.1, y1 - 0.1, 0, 0.09, colour, 'flru', LAYER.gloss)
  f.block(0, f.len, y1 - 0.1, y1, 0, 0.2, trim, 'flrtu', LAYER.stucco)
}

/** Stepped cornice, with a row of small blocks beneath it on the grander fronts. */
export function cornice(f: Face, y: number, trim: Rgb, big: number, teeth: boolean) {
  f.block(-0.02, f.len + 0.02, y, y + 0.12 * big, 0, 0.1 * big, trim, 'flru', LAYER.stucco)
  f.block(-0.05, f.len + 0.05, y + 0.12 * big, y + 0.26 * big, 0, 0.24 * big, trim, 'flrtu', LAYER.stucco)
  f.block(-0.08, f.len + 0.08, y + 0.26 * big, y + 0.34 * big, 0, 0.34 * big, trim, 'flrtu', LAYER.stucco)
  if (!teeth) return
  const n = Math.floor(f.len / 0.42)
  for (let i = 0; i < n; i++) {
    const s = ((i + 0.5) * f.len) / n
    f.block(s - 0.08, s + 0.08, y - 0.13, y + 0.02, 0, 0.17 * big, trim, 'flru', LAYER.stucco)
  }
}

/** Corner stones, alternately long and short. */
export function quoins(f: Face, y0: number, y1: number, trim: Rgb) {
  for (let y = y0, i = 0; y + 0.36 < y1; y += 0.4, i++) {
    const w = i % 2 ? 0.34 : 0.52
    f.block(0, w, y, y + 0.36, 0, 0.05, trim, 'frtu', LAYER.stucco)
    f.block(f.len - w, f.len, y, y + 0.36, 0, 0.05, trim, 'fltu', LAYER.stucco)
  }
}

export type GableStyle = 'none' | 'pediment' | 'curved' | 'stepped' | 'board'

/** Low wall hiding the roof, with piers, coping and sometimes a row of gables. `open` makes it a row of balusters. */
export function parapet(f: Face, y: number, high: number, skin: Skin, gable: GableStyle, gables = 1, open = false, /** Where a single gable stands, 0 to 1 along the front. */ gableAt = 0.5) {
  const { colour, layer, trim } = skin, L = f.len
  if (open) balusters(f, 0.2, L - 0.2, y, y + high, -0.12, trim, 0.36, 0.09)
  else f.block(0, L, y, y + high, -0.24, 0, colour, 'fblr', layer)
  f.block(-0.04, L + 0.04, y + high, y + high + 0.1, -0.3, 0.07, trim, 'fblrtu', LAYER.stucco)
  const piers = Math.max(1, Math.round(L / 4.5))
  for (let i = 0; i <= piers; i++) {
    const s = Math.min(L - 0.2, Math.max(0.2, (i * L) / piers))
    f.block(s - 0.2, s + 0.2, y, y + high + 0.28, -0.3, 0.06, trim, 'fblr', LAYER.stucco)
    f.block(s - 0.26, s + 0.26, y + high + 0.28, y + high + 0.38, -0.36, 0.12, trim, 'fblrtu', LAYER.stucco)
  }
  if (gable === 'none' || L < 5) return
  for (let i = 0; i < gables; i++) gableOn(f, ((i + (gables > 1 ? 0.5 : gableAt)) * L) / gables, Math.min(5.5, (L / gables) * (gables > 1 ? 0.66 : 0.5)), y + high + 0.1, skin, gable)
}

/** One gable of width `w`, centred at `c`, standing on the parapet. */
function gableOn(f: Face, c: number, w: number, base: number, { colour, layer, trim }: Skin, gable: Exclude<GableStyle, 'none'>) {
  const half: [number, number][] = gable === 'pediment' ? [[w / 2, 0], [w / 2, 0.12], [0, w * 0.24]]
    : gable === 'board' ? [[w / 2, 0], [w / 2, 0.95], [0, 0.95]]
    : gable === 'stepped' ? [[w / 2, 0], [w / 2, 0.45], [w * 0.3, 0.45], [w * 0.3, 0.95], [w * 0.13, 0.95], [w * 0.13, 1.4], [0, 1.4]]
      : [[w / 2, 0], [w / 2, 0.3], [w * 0.4, 0.42], [w * 0.31, 0.75], [w * 0.27, 1.05], [w * 0.2, 1.25], [w * 0.1, 1.5], [0, 1.58]]
  const outline = [...half, ...half.slice(0, -1).reverse().map(([s, h]): [number, number] => [-s, h])]
  const put = ([s, h]: [number, number], o: number) => f.at(c + s, base + h, o)
  const uv = ([s, h]: [number, number]): [number, number] => [c + s, base + h]
  for (let i = 0; i + 1 < outline.length; i++) {
    const p = outline[i], q = outline[i + 1], foot: [number, number] = [0, 0]
    f.m.face(put(foot, 0.02), put(p, 0.02), put(q, 0.02), colour, layer, [uv(foot), uv(p), uv(q)])
    f.m.face(put(foot, -0.24), put(q, -0.24), put(p, -0.24), colour, layer, [uv(foot), uv(q), uv(p)])
    if (p[1] === q[1] && p[1] === 0) continue
    f.m.quad(put(p, 0.1), put(p, -0.28), put(q, -0.28), put(q, 0.1), trim, LAYER.stucco)
    // Thick rim following the edge of the gable.
    const pull = ([s, h]: [number, number]): [number, number] => [s * 0.92, h * 0.92 - 0.04]
    f.m.quad(put(pull(p), 0.1), put(p, 0.1), put(q, 0.1), put(pull(q), 0.1), trim, LAYER.stucco)
  }
  if (gable === 'board') return
  // Urn or ball on top.
  const top = Math.max(...outline.map((p) => p[1]))
  f.m.column(f.at(c, base + top, -0.1), 0.16, 0.1, 0.18, trim, 8, false, LAYER.stucco)
  f.m.column(f.at(c, base + top + 0.18, -0.1), 0.08, 0.17, 0.16, trim, 8, false, LAYER.stucco)
  f.m.column(f.at(c, base + top + 0.34, -0.1), 0.17, 0.02, 0.24, trim, 8, false, LAYER.stucco)
}

/** Louvred shutters folded back either side of a sash window drawn by windowBay. */
export function shutters(f: Face, s0: number, s1: number, y0: number, y1: number, colour: Rgb) {
  const wide = Math.min(1.15, (s1 - s0) * 0.46), c = (s0 + s1) / 2, tall = y1 - y0, [b, t] = [y0 + tall * 0.24, y0 + tall * 0.82]
  for (const side of [-1, 1]) {
    const m = c + side * wide * 0.76
    f.block(m - wide * 0.25, m + wide * 0.25, b, t, 0, 0.09, colour, 'flrtu', LAYER.gloss)
    for (let y = b + 0.12; y < t - 0.1; y += 0.14) f.panel(m - wide * 0.19, m + wide * 0.19, y, y + 0.04, 0.094, shade(colour, 0.5), LAYER.gloss)
  }
}

/** Tall round-headed recess running through two floors: a window in each, with a white panel between them. */
export function giantArch(f: Face, s0: number, s1: number, y0: number, y1: number, skin: Skin, seed: number) {
  const c = (s0 + s1) / 2, w = Math.min(1.05, (s1 - s0) * 0.32), tall = y1 - y0, { trim, frame } = skin
  const h: Hole = { l: c - w, r: c + w, b: y0 + 0.5, t: y0 + tall * 0.74, deep: 0.22, arch: true }, spring = h.t - w * 0.9, o = -h.deep + 0.02
  pierced(f, s0, s1, y0, y1, h, skin)
  // Blind head, upper window, panel, lower window.
  for (let k = 0; k < 8; k++) {
    const at = (i: number) => { const a = (i / 8) * Math.PI; return f.at(c + Math.cos(a) * w, spring + Math.sin(a) * w * 0.9, o) }
    f.m.face(f.at(c, spring, o), at(k), at(k + 1), skin.colour, skin.layer)
  }
  const mid = h.b + (spring - h.b) * 0.38, up = mid + (spring - h.b) * 0.24
  f.panel(h.l, h.r, mid, up, o, trim, LAYER.stucco)
  for (const [b, t, i] of [[h.b, mid, 0], [up, spring, 1]]) {
    const g: Hole = { l: h.l, r: h.r, b, t, deep: h.deep }
    pane(f, g, o, [s0, y0, s1 - s0, tall / 2, seed % 97, i])
    bars(f, g, o + 0.035, 4, 3, 0.045, frame)
  }
  for (let k = 0; k < 10; k++) {
    const at = (i: number, r: number, out: number) => { const a = (i / 10) * Math.PI; return f.at(c + Math.cos(a) * (w + r), spring + Math.sin(a) * (w * 0.9 + r), out) }
    f.m.quad(at(k, 0, 0.09), at(k, 0.2, 0.09), at(k + 1, 0.2, 0.09), at(k + 1, 0, 0.09), trim, LAYER.stucco)
    f.m.quad(at(k, 0.2, 0.09), at(k, 0.2, 0), at(k + 1, 0.2, 0), at(k + 1, 0.2, 0.09), trim, LAYER.stucco)
  }
  for (const s of [h.l - 0.1, h.r + 0.1]) f.block(s - 0.1, s + 0.1, h.b, spring, 0, 0.09, trim, 'flr', LAYER.stucco)
  f.block(c - 0.13, c + 0.13, h.t - 0.02, h.t + 0.32, 0, 0.15, trim, 'flrtu', LAYER.stucco)
}

/** Row of upright bars or small stone posts. */
export function balusters(f: Face, s0: number, s1: number, y0: number, y1: number, o: number, colour: Rgb, gap: number, thick: number) {
  const n = Math.max(1, Math.round((s1 - s0) / gap))
  for (let i = 0; i < n; i++) f.m.column(f.at(s0 + ((i + 0.5) * (s1 - s0)) / n, y0, o), thick, thick, y1 - y0, colour, 4, false, LAYER.stucco)
}

export type Iron = {
  posts: Rgb; roof: Rgb; tiers: number; deep: number
  /** What stops you falling off: iron lace unless said otherwise. */
  rail?: 'lace' | 'solid' | 'bars' | 'none'
  /** The top tier is a deck under the sky, with no posts or roof above it. */
  open?: boolean
  /** Round masonry columns at street level in place of slim iron posts. */
  columns?: boolean
  /** Square masonry pillars at street level, with caps and plinth lines in this colour. */
  pillars?: Rgb
  /** Hangs from the wall, with nothing standing on the pavement. */
  hung?: boolean
  /** The deck is closed in with small-paned windows, in timber of this colour. */
  glazed?: Rgb
  /** Iron lace under the deck, also where there is no lace rail. */
  brackets?: boolean
  /** Colour of the painted board along each deck, and of a solid balcony wall. */
  board?: Rgb
}

/** Iron veranda over the pavement: the thing people remember about Long Street. `grow` widens its outer edge at the left and right ends. */
export function veranda(f: Face, lace: Mesher, street: number, storey: number, iron: Iron, groundAt: (p: V3) => number, grow: [number, number] = [0, 0]) {
  const { posts, roof, tiers, deep, rail = 'lace', open = false, columns = false, pillars, board, hung = false, glazed, brackets = false } = iron, L = f.len, { m } = f
  // Where it carries on round a corner, each end spreads so the two outer edges meet.
  const l = (o: number) => (-grow[0] * o) / deep, r = (o: number) => L + (grow[1] * o) / deep, l1 = l(deep), r1 = r(deep), wide = r1 - l1
  const bays = Math.max(1, Math.round(wide / (pillars ? 3.6 : 3.1))), top = street + storey * tiers - 0.35
  const web = (s0: number, s1: number, y0: number, y1: number, o0: number, o1: number, n: number, v0 = 0, v1 = 1) =>
    lace.quad(f.at(s0, y0, o0), f.at(s1, y0, o1), f.at(s1, y1, o1), f.at(s0, y1, o0), posts, 0, [0, v0, n, v1])
  for (let i = 0; i <= bays; i++) {
    const s = Math.min(r1 - (grow[1] ? 0 : 0.12), Math.max(l1 + (grow[0] ? 0 : 0.12), l1 + (i * wide) / bays)), o = deep - 0.12
    const foot = f.at(s, 0, o), y = groundAt(foot) + 0.16
    if (hung) { /* Nothing stands here. */ } else if (pillars) {
      const stand = (up: number, wide: number, high: number, colour: Rgb) => m.box([foot[0], up, foot[2]], f.along, [wide, high, wide], colour, 'fblrtu', LAYER.stucco)
      stand(y, 0.46, 0.75, posts)
      stand(y + 0.75, 0.52, 0.1, pillars)
      stand(y + 0.85, 0.36, street - y - 1.6, posts)
      stand(street - 0.75, 0.52, 0.12, pillars)
      stand(street - 0.63, 0.64, 0.16, pillars)
    } else if (columns) {
      m.column([foot[0], y, foot[2]], 0.21, 0.21, 0.35, posts, 8, true, LAYER.stucco)
      m.column([foot[0], y + 0.35, foot[2]], 0.15, 0.125, street - y - 0.75, posts, 8, false, LAYER.stucco)
      m.column([foot[0], street - 0.4, foot[2]], 0.13, 0.22, 0.2, posts, 8, false, LAYER.stucco)
    } else {
      m.column([foot[0], y, foot[2]], 0.13, 0.1, 0.5, posts, 8, true, LAYER.gloss)
      m.column([foot[0], y + 0.5, foot[2]], 0.062, 0.052, street - y - 0.62, posts, 8, false, LAYER.gloss)
      m.column([foot[0], street - 0.42, foot[2]], 0.06, 0.12, 0.16, posts, 8, false, LAYER.gloss)
    }
    for (let t = 0; t < (open || glazed ? tiers - 1 : tiers); t++) m.column([foot[0], street + storey * t, foot[2]], 0.055, 0.05, storey - (t === tiers - 1 ? 0.35 : 0), posts, 8, false, LAYER.gloss)
  }
  for (let t = 0; t < tiers; t++) {
    const y = street + storey * t, cap = t === tiers - 1 ? top : y + storey - 0.16
    f.block(l1, r1, y - (board ? 0.5 : 0.2), y + 0.02, deep - 0.09, deep, board ?? posts, 'fblrtu', LAYER.gloss)
    m.quad(f.at(l1, y + 0.03, deep), f.at(r1, y + 0.03, deep), f.at(L, y + 0.03, 0), f.at(0, y + 0.03, 0), hex(0xa08a70), LAYER.planks, [l1, 0, r1, deep])
    m.quad(f.at(0, y - 0.05, 0), f.at(L, y - 0.05, 0), f.at(r1, y - 0.05, deep), f.at(l1, y - 0.05, deep), hex(0xcabfa8), LAYER.planks, [l1, 0, r1, deep])
    for (let s = 0.4; s < L; s += 0.8) f.block(s - 0.04, s + 0.04, y - 0.17, y - 0.05, 0, deep - 0.08, hex(0xb7ab93), 'lru')
    const n = Math.max(1, Math.round(wide / 1.05))
    const ends = [[0.03, grow[0]], [L - 0.03, grow[1]]].filter(([, joined]) => !joined).map(([s]) => s)
    if (rail === 'solid') {
      f.block(l1, r1, y, y + 0.98, deep - 0.12, deep, board ?? posts, 'fblr', LAYER.stucco)
      for (const s of ends) f.block(s - 0.05, s + 0.05, y, y + 0.98, 0, deep, board ?? posts, 'lr', LAYER.stucco)
    } else if (rail !== 'none') {
      if (rail === 'bars') balusters(f, l1, r1, y + 0.05, y + 1.05, deep - 0.05, posts, 0.17, 0.018)
      else web(l1, r1, y + 0.05, y + 1.05, deep - 0.05, deep - 0.05, n)
      for (const s of ends) web(s, s, y + 0.05, y + 1.05, deep, 0, 2)
    }
    if (rail !== 'none') f.block(l1, r1, y + 1.02, y + 1.08, deep - 0.085, deep - 0.015, posts, 'fbtu', LAYER.gloss)
    // Frieze under the eaves, dropping lower beside each post.
    if (brackets) web(l1, r1, y - (board ? 0.9 : 0.6), y - (board ? 0.5 : 0.2), deep - 0.05, deep - 0.05, n * 2, 0.55, 1)
    if (glazed && t === tiers - 1) {
      const n2 = Math.max(2, Math.round(wide / 1.5)), low = y + 0.98
      for (let k = 0; k < n2; k++) {
        const h: Hole = { l: l1 + (k * wide) / n2, r: l1 + ((k + 1) * wide) / n2, b: low, t: cap, deep: 0 }
        pane(f, h, deep - 0.1, [h.l, y, wide / n2, storey, k, 3])
        bars(f, h, deep - 0.06, 3, 3, 0.05, glazed, LAYER.gloss, 0.09)
      }
      for (const s of [l1 + 0.04, r1 - 0.04]) f.block(s - 0.04, s + 0.04, low, cap, 0, deep - 0.05, glazed, 'lr', LAYER.gloss)
    }
    if (rail !== 'lace') continue
    if (!open || t < tiers - 1) web(l1, r1, cap - 0.42, cap, deep - 0.05, deep - 0.05, n * 2, 0.55, 1)
    if (!board) web(l1, r1, y - 0.55, y - 0.2, deep - 0.05, deep - 0.05, n * 2, 0.55, 1)
  }
  if (open) return
  // Rounded corrugated-iron roof.
  const steps = 5, rise = 0.75, lip = deep + 0.22, lap = grow.map((g) => (g ? 0 : 0.05))
  const curve = (k: number): [number, number] => [lip * Math.cos((k / steps) * Math.PI / 2) ** 0.9, top + 0.02 + rise * Math.sin((k / steps) * Math.PI / 2) * 0.95]
  for (let k = 0; k < steps; k++) {
    const [o0, y0] = curve(k), [o1, y1] = curve(k + 1), r0 = k * 0.6, r1 = r0 + 0.6
    m.quad(f.at(l(o0) - lap[0], y0, o0), f.at(r(o0) + lap[1], y0, o0), f.at(r(o1) + lap[1], y1, o1), f.at(l(o1) - lap[0], y1, o1), roof, LAYER.iron, [0, r0, L, r1])
    m.quad(f.at(l(o0) - lap[0], y0 - 0.03, o0), f.at(l(o1) - lap[0], y1 - 0.03, o1), f.at(r(o1) + lap[1], y1 - 0.03, o1), f.at(r(o0) + lap[1], y0 - 0.03, o0), hex(0xd4cbb8), LAYER.planks)
  }
  f.block(l(lip) - lap[0], r(lip) + lap[1], top - 0.09, top + 0.06, lip - 0.03, lip + 0.05, posts, 'fblrtu', LAYER.gloss)
}

/** Flat concrete canopy over the pavement, as on the lower street's offices. */
export function canopy(f: Face, y: number, deep: number, colour: Rgb) {
  f.block(0.02, f.len - 0.02, y, y + 0.32, 0, deep, colour, 'flrtu', LAYER.concrete)
  f.block(0, f.len, y - 0.03, y + 0.36, deep, deep + 0.05, shade(colour, 0.75), 'flrtu', LAYER.metal)
  for (let s = 1.4; s < f.len - 0.6; s += 2.8) f.shelf(s - 0.3, s + 0.3, y - 0.01, deep * 0.4, deep * 0.4 + 0.3, hex(0xfff3d6), LAYER.plain, true)
}

export function awning(f: Face, y: number, colour: Rgb, striped: boolean) {
  const l = 0.25, h = f.len - 0.25, deep = 1.45, layer = striped ? LAYER.stripes : LAYER.stucco
  const { m } = f, uv: [number, number, number, number] = [0, 0, (h - l) / 1.2, 1]
  m.quad(f.at(l, y - 0.75, deep), f.at(h, y - 0.75, deep), f.at(h, y, 0.02), f.at(l, y, 0.02), colour, layer, striped ? uv : undefined)
  m.quad(f.at(l, y - 1, deep), f.at(h, y - 1, deep), f.at(h, y - 0.75, deep), f.at(l, y - 0.75, deep), colour, layer, striped ? uv : undefined)
  m.quad(f.at(l, y - 0.78, deep), f.at(l, y - 0.03, 0.02), f.at(h, y - 0.03, 0.02), f.at(h, y - 0.78, deep), shade(colour, 0.55), LAYER.stucco)
  for (const s of [l, h]) {
    m.face(f.at(s, y - 0.75, deep), f.at(s, y, 0.02), f.at(s, y - 0.75, 0.02), shade(colour, 0.8), LAYER.stucco)
    m.face(f.at(s, y - 0.75, deep), f.at(s, y - 0.75, 0.02), f.at(s, y, 0.02), shade(colour, 0.8), LAYER.stucco)
  }
}

/** Name board of a place to eat, by its row in BOARDS. */
export function board(f: Face, c: number, y: number, wide: number, which: number, o = 0.13) {
  const high = wide / BOARD_SHAPE, i = which % BOARDS_EACH
  f.block(c - wide / 2, c + wide / 2, y, y + high, Math.max(0, o - 0.12), o - 0.01, hex(0x2a2622), 'lrtu')
  f.panel(c - wide / 2, c + wide / 2, y, y + high, o, [1, 1, 0.98], boardLayer(which), [0.004, (BOARDS_EACH - 1 - i) / BOARDS_EACH + 0.002, 0.996, (BOARDS_EACH - i) / BOARDS_EACH - 0.002])
}

export function sign(f: Face, y: number, wide: number, which: number, o = 0.13) {
  const high = wide / 4, c = f.len / 2, i = which % 4
  f.block(c - wide / 2, c + wide / 2, y, y + high, 0, o - 0.01, hex(0x2a2622), 'lrtu')
  f.panel(c - wide / 2, c + wide / 2, y, y + high, o, [1, 1, 0.98], which < 4 ? LAYER.signsA : LAYER.signsB, [0.005, (3 - i) / 4 + 0.004, 0.995, (4 - i) / 4 - 0.004])
}
