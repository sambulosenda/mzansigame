/** The inside of the smaller places to eat: a counter with the kitchen behind it, tables, and what tells one kind from another. */
import { Mesher, hex, shade } from '../city/mesher'
import type { Rgb, V3 } from '../city/mesher'
import { APART } from '../city/eateries'
import type { EatRoom } from '../city/eateries'
import type { Kitchen } from '../city/listing'
import { LAYER } from '../city/surfaces'
import { indoors } from './indoors'
import type { Hole } from './indoors'

const SKIN = 0.32, DADO = 1.05
const WHITE = hex(0xefeae0), DARK = hex(0x25211e), STEEL = hex(0xb7bbbe), WOOD = hex(0x9a6b43), PALE = hex(0xc9a679), CLAY = hex(0xa8482e), CREAM = hex(0xf3e6c8), LEAF = hex(0x3f7a3d), GOLD = hex(0xc9973f), WARM: Rgb = [1, 0.82, 0.55], HEAT: Rgb = [1, 0.42, 0.12]

type Style = { low: number; high: number; floor: number; ground: 'planks' | 'granite' | 'concrete' | 'slabs' | 'clayTiles' | 'mosaic'; counter: number; top: number; chair: number; shade: number; /** Tiles behind the counter instead of paint. */ tiled?: boolean }
const STYLE: Record<Kitchen, Style> = {
  buffet: { low: 0x5d7f4f, high: 0xf2ead6, floor: 0xcfc6b4, ground: 'slabs', counter: 0x3f5f3a, top: 0xb7bbbe, chair: 0x3f5f3a, shade: 0xf2ead6 },
  coffee: { low: 0x3a2c25, high: 0xe9dfcf, floor: 0xa9764d, ground: 'planks', counter: 0x2f2723, top: 0xc09467, chair: 0x2b2725, shade: 0x1d1b1a, tiled: true },
  brunch: { low: 0xdfe5dc, high: 0xf6f1e6, floor: 0xb98a5d, ground: 'planks', counter: 0x6f8f86, top: 0xefeae0, chair: 0xd9a441, shade: 0xc98f3c },
  summit: { low: 0x6d675c, high: 0xefe8da, floor: 0x9a6f4a, ground: 'planks', counter: 0x4f5b4a, top: 0xb98a5d, chair: 0x8a5f3c, shade: 0x33413c },
  burgers: { low: 0x2a2624, high: 0xd9cdb9, floor: 0x7d7a76, ground: 'concrete', counter: 0x9b2a22, top: 0x2b2826, chair: 0x9b2a22, shade: 0x9b2a22, tiled: true },
  chicken: { low: 0xb3202a, high: 0xf7efe0, floor: 0xc9c4ba, ground: 'slabs', counter: 0xb3202a, top: 0xefeae0, chair: 0xd98a2b, shade: 0xe9b02e, tiled: true },
  grill: { low: 0x3d4a45, high: 0xc7b79c, floor: 0x8a6040, ground: 'planks', counter: 0x33413c, top: 0x8a5f3c, chair: 0x6a4630, shade: 0x22262a },
  lemon: { low: 0x3e6a7a, high: 0xf4efe2, floor: 0xb9a68a, ground: 'slabs', counter: 0x3e6a7a, top: 0xefeae0, chair: 0x7d8f4a, shade: 0xd9b23a, tiled: true },
  injera: { low: 0x6b3a22, high: 0xd9a65a, floor: 0x7a4f31, ground: 'planks', counter: 0x5a3a26, top: 0x8a5f3c, chair: 0x6b4327, shade: 0xc48a3f },
  sushi: { low: 0x1f2a30, high: 0xe9e4d8, floor: 0x5b5148, ground: 'planks', counter: 0x23211f, top: 0xc9a679, chair: 0x23211f, shade: 0xf4ead2 },
  curry: { low: 0x7a1f3d, high: 0xf0c67a, floor: 0xa35a3c, ground: 'slabs', counter: 0x7a1f3d, top: 0x5a3325, chair: 0x5a3325, shade: 0xc9973f },
  shawarma: { low: 0x8f2f24, high: 0xf3e3c3, floor: 0xb8afa0, ground: 'slabs', counter: 0x2b2725, top: 0xb7bbbe, chair: 0x8f2f24, shade: 0xc9973f, tiled: true },
  gelato: { low: 0xf0b8c4, high: 0xfaf4ea, floor: 0xd9d2c4, ground: 'slabs', counter: 0xf3f0e9, top: 0xefeae0, chair: 0x7fb8a8, shade: 0xf0b8c4 },
  fish: { low: 0x2a5a80, high: 0xf0ece0, floor: 0xb9bfc0, ground: 'slabs', counter: 0x2a5a80, top: 0xb7bbbe, chair: 0xefeae0, shade: 0x2a5a80, tiled: true },
}

export function buildEatery(room: EatRoom) {
  const { wide, deep, high, openings, counter, tables, at, spec: { kitchen } } = room, style = STYLE[kitchen], T0 = SKIN, back = deep
  const { m, light, sheet, box, post } = indoors({ at, along: room.along, into: room.into, s0: 0, s1: wide, t0: T0, t1: back, high, panes: openings.map((o) => ({ p: [(o.s0 + o.s1) / 2, 2, T0], n: [0, 0, 1] })) })
  const [low, above, front, top, chair, lamp] = [style.low, style.high, style.counter, style.top, style.chair, style.shade].map(hex)
  const mid = (counter.t0 + counter.t1) / 2, door = (room.door.s0 + room.door.s1) / 2

  // Walls in two paints, the floor and the ceiling.
  const wall = (from: V3, u: V3, len: number, holes: Hole[] = []) => {
    sheet(from, u, [0, 1, 0], len, DADO, low, LAYER.plaster, holes)
    sheet([from[0], DADO, from[2]], u, [0, 1, 0], len, high - DADO, above, LAYER.plaster, holes.map(([a, b, c, d]) => [a, Math.max(0, b - DADO), c, d - DADO]))
  }
  wall([wide, 0, T0], [-1, 0, 0], wide, openings.map((o) => [wide - o.s1, o.y0, wide - o.s0, o.y1]))
  wall([0, 0, back], [1, 0, 0], wide)
  wall([0, 0, T0], [0, 0, 1], back - T0)
  wall([wide, 0, back], [0, 0, -1], back - T0)
  sheet([-0.02, 0.012, 0.04], [1, 0, 0], [0, 0, 1], wide + 0.04, back, hex(style.floor), LAYER[style.ground])
  sheet([0, high, T0], [0, 0, 1], [1, 0, 0], back - T0, wide, WHITE, LAYER.plain)
  // Where the plot narrows, a wall closes what is left of the shopfront.
  for (const { s0, s1, y1 } of [{ ...room.row[0].window, s1: room.left }, { ...room.row[room.row.length - 1].window, s0: room.left + wide }]) if (s1 - s0 > 0.02) {
    const a = s0 - room.left, b = s1 - room.left
    m.quad(at(a, 0, 0.3), at(b, 0, 0.3), at(b, y1 + 0.1, 0.3), at(a, y1 + 0.1, 0.3), shade(low, 0.6), LAYER.plaster)
  }
  // Frames and sills, seen from inside.
  for (const { s0, s1, y0, y1, door } of openings) {
    const c = (s0 + s1) / 2, w = s1 - s0, frame = shade(front, 0.9)
    if (!door) box(c, y0 - 0.05, T0 + 0.05, [w + 0.12, 0.05, 0.26], top, LAYER.gloss)
    for (const y of door ? [y1 - 0.62, y1 - 0.06] : [y0, y1 - 0.62, y1 - 0.06]) box(c, y, 0.27, [w, 0.06, 0.05], frame, LAYER.gloss)
    for (const s of door ? [s0 + 0.03, s1 - 0.03] : [s0 + 0.03, c, s1 - 0.03]) box(s, y0, 0.27, [0.05, y1 - y0, 0.05], frame, LAYER.gloss)
  }
  // A step up from the pavement, where the street falls away.
  const rise = room.step
  if (rise > 0.2) for (let k = 0, n = Math.ceil(rise / 0.2) - 1; k < n; k++) m.box(at(door, -rise - 0.3, -0.16 - k * 0.3), room.along, [room.door.s1 - room.door.s0 + 0.3, 0.3 + (rise * (n - k)) / (n + 1), 0.32 + k * 0.02], hex(0xb3aca0), 'fblrtu', LAYER.concrete)
  box(door, 0.013, 0.95, [1.5, 0.012, 0.8], shade(DARK, 1.6), LAYER.stucco)

  // Tables, chairs and what stands on them.
  tables.forEach(({ s, t }, i) => {
    if (kitchen === 'injera') {
      // Woven basket tables.
      post(s, 0, t, 0.3, 0.17, 0.36, PALE, LAYER.stucco, 14)
      post(s, 0.36, t, 0.17, 0.4, 0.34, i % 2 ? PALE : CLAY, LAYER.stucco, 18)
      post(s, 0.7, t, 0.41, 0.41, 0.04, PALE, LAYER.stucco, 18)
    } else {
      post(s, 0, t, 0.22, 0.2, 0.03, DARK, LAYER.metal, 12)
      post(s, 0.03, t, 0.035, 0.03, 0.68, DARK, LAYER.metal, 8)
      box(s, 0.7, t, [0.7, 0.04, 0.7], top, style.top === 0xb7bbbe ? LAYER.metal : LAYER.gloss)
    }
    post(s - 0.05, 0.74, t - 0.27, 0.028, 0.026, 0.13, [CLAY, GOLD][i % 2], LAYER.gloss, 8)
    post(s + 0.05, 0.74, t - 0.27, 0.02, 0.018, 0.07, WHITE, LAYER.gloss, 8)
    box(s + 0.15, 0.74, t - 0.27, [0.09, 0.08, 0.05], WHITE)
    for (const k of [-1, 1]) {
      const x = s + k * APART
      box(x, 0.42, t, [0.38, 0.035, 0.38], chair, LAYER.gloss)
      for (const a of [-0.16, 0.16]) for (const b of [-0.16, 0.16]) box(x + a, 0, t + b, [0.028, 0.42, 0.028], DARK, LAYER.metal)
      for (const b of [-0.15, 0.15]) box(x + k * 0.18, 0.455, t + b, [0.025, 0.36, 0.028], DARK, LAYER.metal)
      box(x + k * 0.18, 0.64, t, [0.025, 0.19, 0.38], chair, LAYER.gloss)
    }
  })

  // Lamps: a row over the counter and one over each table.
  const hang = (s: number, t: number, y: number, r: number) => {
    box(s, y, t, [0.012, high - y, 0.012], DARK)
    if (kitchen === 'sushi') { post(s, y - 0.3, t, r * 0.7, r, 0.14, WARM, LAYER.glow, 12); post(s, y - 0.16, t, r, r * 0.7, 0.14, WARM, LAYER.glow, 12); return }
    post(s, y - 0.18, t, r, r * 0.25, 0.18, lamp, LAYER.gloss, 14)
    post(s, y - 0.22, t, 0.05, 0.06, 0.06, WARM, LAYER.glow, 8)
  }
  const roof = Math.min(2.75, high - 0.5)
  for (const { s, t } of tables) hang(s, t, roof, 0.19)
  for (let n = Math.max(2, Math.round(wide / 1.9)), k = 0; k < n; k++) hang(((k + 0.5) * wide) / n, mid, roof, 0.15)

  // The counter, its till, and the units along the back wall.
  const flat = (s0: number, s1: number, y: number, h: number, t: number, d: number, c: Rgb, layer: number = LAYER.gloss) => box((s0 + s1) / 2, y, t, [s1 - s0, h, d], c, layer)
  flat(0, wide, 0, 1, mid, 0.55, front)
  for (let s = 0.06; s < wide - 0.1; s += 0.16) box(s + 0.08, 0.1, counter.t0 + 0.045, [0.13, 0.82, 0.015], shade(front, 1.18), kitchen === 'coffee' || kitchen === 'grill' ? LAYER.planks : LAYER.gloss)
  flat(0, wide, 1, 0.05, mid, 0.68, top, style.top === 0xb7bbbe ? LAYER.metal : LAYER.gloss)
  const till = Math.min(wide - 0.5, door + 0.42)
  box(till, 1.05, mid + 0.05, [0.3, 0.05, 0.28], DARK, LAYER.gloss)
  box(till, 1.1, mid + 0.1, [0.32, 0.24, 0.03], hex(0x1c2b33), LAYER.gloss)
  flat(0, wide, 0, 0.9, back - 0.29, 0.56, STEEL, LAYER.metal)
  flat(0, wide, 0.9, 0.035, back - 0.3, 0.6, shade(STEEL, 1.1), LAYER.metal)
  if (style.tiled) sheet([0, 0.93, back - 0.012], [1, 0, 0], [0, 1, 0], wide, 0.95, WHITE, LAYER.mosaic)
  // The menu over the back wall, lit from inside at the quick places.
  const quick = ['burgers', 'chicken', 'fish', 'shawarma', 'gelato', 'buffet', 'curry'].includes(kitchen), boards = Math.max(2, Math.floor(wide / 1.7)), each = Math.min(1.5, (wide - 0.6) / boards)
  for (let b = 0; b < boards; b++) {
    const c = wide / 2 + (b - (boards - 1) / 2) * (each + 0.06), y = Math.min(2.15, high - 1.05), ink = quick ? DARK : CREAM
    box(c, y, back - 0.05, [each, 0.82, 0.07], quick ? shade(front, 0.8) : WOOD, LAYER.gloss)
    box(c, y + 0.05, back - 0.09, [each - 0.1, 0.72, 0.02], quick ? CREAM : hex(0x24302b), LAYER.plain)
    for (let i = 0; i < 5; i++) {
      const w = (0.34 + ((i * 37 + b * 23) % 30) / 100) * (each - 0.2), right = c + (each - 0.2) / 2
      box(right - w / 2, y + 0.66 - i * 0.125, back - 0.105, [w, 0.03, 0.008], ink)
      box(c - (each - 0.2) / 2 + 0.07, y + 0.66 - i * 0.125, back - 0.105, [0.13, 0.03, 0.008], quick ? CLAY : GOLD)
    }
  }

  // What the place is known for. `left` and `right` are free stretches of the counter either side of the till.
  const blob = (s: number, y: number, t: number, r: number, h: number, c: Rgb, layer: number = LAYER.plain) => { post(s, y, t, r, r * 0.75, h * 0.6, c, layer, 9); post(s, y + h * 0.6, t, r * 0.75, r * 0.25, h * 0.4, c, layer, 9) }
  const span: [number, number] = till > wide / 2 ? [0.25, till - 0.4] : [till + 0.4, wide - 0.25], long = span[1] - span[0], C = 1.05
  /** A chilled case along the counter, open to the staff side, with `fill` putting things in it. */
  const glassCase = (s0: number, s1: number, h: number, fill: (s: number, y: number, i: number, r: number) => void, shelves = 1) => {
    flat(s0, s1, C, 0.05, mid, 0.56, STEEL, LAYER.metal)
    flat(s0, s1, C + h, 0.025, mid, 0.5, STEEL, LAYER.metal)
    for (const s of [s0 + 0.012, s1 - 0.012]) for (const t of [mid - 0.24, mid + 0.24]) box(s, C, t, [0.02, h, 0.02], STEEL, LAYER.metal)
    flat(s0 + 0.03, s1 - 0.03, C + h - 0.025, 0.02, mid - 0.2, 0.03, WARM, LAYER.glow)
    for (let r = 0; r < shelves; r++) {
      const y = C + 0.055 + (r * (h - 0.06)) / shelves
      if (r) flat(s0, s1, y - 0.015, 0.012, mid, 0.46, hex(0xcfdcdc), LAYER.gloss)
      for (let n = Math.floor((s1 - s0 - 0.08) / 0.2), i = 0; i < n; i++) fill(s0 + 0.04 + ((i + 0.5) * (s1 - s0 - 0.08)) / n, y, i, r)
    }
  }
  const cups = (s: number, y: number, t: number, n: number) => { for (let i = 0; i < n; i++) post(s + (i % 5) * 0.085, y + Math.floor(i / 5) * 0.07, t, 0.026, 0.036, 0.065, WHITE, LAYER.gloss, 9) }
  const espresso = (s: number) => {
    // Faces the barista, so guests see its polished back.
    box(s, C, mid + 0.02, [0.78, 0.12, 0.46], DARK, LAYER.gloss)
    box(s, C + 0.12, mid - 0.08, [0.74, 0.3, 0.26], STEEL, LAYER.metal)
    box(s, C + 0.42, mid, [0.8, 0.06, 0.48], front, LAYER.gloss)
    for (const k of [-0.2, 0.2]) { post(s + k, C + 0.27, mid + 0.14, 0.045, 0.045, 0.09, STEEL, LAYER.metal, 10); box(s + k, C + 0.25, mid + 0.26, [0.03, 0.025, 0.16], DARK, LAYER.gloss) }
    cups(s - 0.17, C + 0.48, mid - 0.1, 10); cups(s - 0.17, C + 0.48, mid + 0.06, 10)
    box(s + 0.56, C, mid, [0.17, 0.32, 0.24], DARK, LAYER.gloss)
    post(s + 0.56, C + 0.32, mid, 0.05, 0.1, 0.2, hex(0x5a3a22), LAYER.gloss, 12)
  }
  const cakes = (s: number, y: number, i: number, r: number) => { const c = [hex(0xe8d4a0), hex(0x6a3a20), hex(0xc9793a), hex(0xf0c9c9), hex(0xb0422f)][(i * 2 + r) % 5]; if ((i + r) % 2) post(s, y, mid, 0.085, 0.085, 0.07, c, LAYER.stucco, 12); else for (const t of [-0.12, 0.02, 0.14]) blob(s, y, mid + t, 0.05, 0.07, c) }
  const shelves = (s0: number, s1: number) => {
    for (const y of [1.25, 1.62]) {
      flat(s0, s1, y, 0.03, back - 0.14, 0.24, WOOD, LAYER.planks)
      for (let s = s0 + 0.12, i = 0; s < s1 - 0.08; s += 0.17, i++) {
        const k = (i * 7 + Math.round(y * 10)) % 5, c = [WHITE, lamp, GOLD, LEAF][(i * 3 + Math.round(y * 5)) % 4]
        if (k < 3) post(s, y + 0.03, back - 0.13, 0.04, 0.05, 0.1 + k * 0.03, c, LAYER.gloss, 9)
        else post(s, y + 0.03, back - 0.13, 0.038, 0.026, 0.21, c, LAYER.gloss, 8)
      }
    }
  }
  const fryers = (s: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const x = s + i * 0.55
      box(x, 0.935, back - 0.3, [0.5, 0.06, 0.52], STEEL, LAYER.metal)
      box(x, 0.98, back - 0.3, [0.4, 0.02, 0.38], hex(0x8a5a1a), LAYER.gloss)
      box(x, 0.99, back - 0.36, [0.28, 0.12, 0.2], shade(DARK, 1.5), LAYER.metal)
      for (let k = 0; k < 6; k++) box(x - 0.1 + (k % 3) * 0.1, 1.09, back - 0.42 + Math.floor(k / 3) * 0.1, [0.075, 0.03, 0.03], hex(0xe0a83c))
      box(x, 1.13, back - 0.56, [0.025, 0.025, 0.2], DARK)
    }
    flat(s - 0.32, s + n * 0.55 - 0.23, 1.75, 0.3, back - 0.35, 0.68, STEEL, LAYER.metal)
  }
  const warmer = (s0: number, s1: number, fill: (s: number, y: number, i: number) => void) => {
    flat(s0, s1, C, 0.03, mid, 0.42, STEEL, LAYER.metal)
    for (const s of [s0 + 0.02, s1 - 0.02]) box(s, C, mid, [0.03, 0.44, 0.03], STEEL, LAYER.metal)
    flat(s0, s1, C + 0.44, 0.06, mid, 0.34, STEEL, LAYER.metal)
    flat(s0 + 0.05, s1 - 0.05, C + 0.42, 0.02, mid, 0.08, HEAT, LAYER.glow)
    for (let n = Math.floor((s1 - s0) / 0.19), i = 0; i < n; i++) fill(s0 + ((i + 0.5) * (s1 - s0)) / n, C + 0.03, i)
  }
  /** A row of steel tubs sunk in the counter. */
  const tubs = (s0: number, s1: number, colours: number[], heap = 0.06) => {
    flat(s0, s1, C, 0.05, mid, 0.52, STEEL, LAYER.metal)
    const n = Math.max(3, Math.floor((s1 - s0) / 0.24))
    for (let i = 0; i < n; i++) for (const t of [-0.12, 0.12]) {
      const s = s0 + ((i + 0.5) * (s1 - s0)) / n, c = hex(colours[(i * 2 + (t > 0 ? 1 : 0)) % colours.length])
      box(s, C + 0.05, mid + t, [(s1 - s0) / n - 0.03, 0.012, 0.21], shade(STEEL, 0.7), LAYER.metal)
      for (const [a, b] of [[-0.04, -0.03], [0.045, 0.02], [-0.01, 0.045]]) blob(s + a, C + 0.055, mid + t + b, 0.065, heap, c, LAYER.stucco)
    }
  }
  const fridge = (s: number) => {
    box(s, 0, back - 0.36, [0.72, 1.95, 0.66], front, LAYER.gloss)
    box(s, 0.25, back - 0.695, [0.6, 1.5, 0.02], hex(0x1d2a2e), LAYER.gloss)
    for (let r = 0; r < 4; r++) for (let i = 0; i < 5; i++) post(s - 0.22 + i * 0.11, 0.32 + r * 0.35, back - 0.725, 0.034, 0.028, 0.2, hex([0xd9822b, 0x3f8f4d, 0xc23b35, 0xe9d9a0][(r + (i >> 1)) % 4]), LAYER.gloss, 7)
  }
  const plant = (s: number, t: number) => {
    post(s, 0, t, 0.14, 0.19, 0.36, CLAY, LAYER.stucco, 12)
    for (let k = 0; k < 14; k++) {
      const a = k * 2.4, r = 0.2 + (k % 3) * 0.08, h = 0.65 + (k % 4) * 0.15, c = shade(k % 2 ? LEAF : hex(0x5a8f45), 0.35 + light(s, 1, t, [0, 1, 0]))
      const p = (turn: number, far: number, up: number) => at(s + Math.cos(a + turn) * far, 0.34 + up, t + Math.sin(a + turn) * far), foot = at(s, 0.34, t), tip = p(0, r * 1.5, h * 0.75), l = p(0.2, r, h * 0.62), q = p(-0.2, r, h * 0.62)
      for (const [x, y, z] of [[foot, l, q], [foot, q, l], [l, tip, q], [l, q, tip]]) m.face(x, y, z, c)
    }
  }
  /** Round woven or painted plates hung on a side wall. */
  const plates = (colours: Rgb[]) => {
    for (const [i, t] of [1.2, 2.1, 3, 3.9].entries()) if (t < counter.t0 - 0.4) for (const s of [0.02, wide - 0.02]) {
      const y = 1.85 + (i % 2) * 0.25, k = s < 1 ? 1 : -1
      for (let r = 0; r < 3; r++) {
        const R = 0.3 - r * 0.09, hub = at(s + k * 0.012 * r, y, t), rim = Array.from({ length: 16 }, (_, j) => at(s + k * 0.012 * r, y + Math.sin((j / 16) * 6.2832) * R, t + Math.cos((j / 16) * 6.2832) * R)), c = shade(colours[(r + i) % colours.length], 0.15 + light(s, y, t, [k, 0, 0]))
        rim.forEach((p, j) => (k > 0 ? m.face(hub, rim[(j + 1) % 16], p, c, LAYER.stucco) : m.face(hub, p, rim[(j + 1) % 16], c, LAYER.stucco)))
      }
    }
  }
  /** Framed pictures on a side wall, plain shapes only. */
  const prints = (skies: number[]) => {
    for (const [i, t] of [1.3, 2.7, 4.1].entries()) if (t < counter.t0 - 0.5) for (const s of [0.02, wide - 0.02]) {
      const k = s < 1 ? 1 : -1, w = i % 2 ? 0.6 : 0.9
      box(s, 1.55, t, [0.04, 0.7, w], DARK, LAYER.gloss)
      box(s + k * 0.012, 1.6, t, [0.04, 0.6, w - 0.1], hex(skies[i % skies.length]))
      box(s + k * 0.02, 1.6, t, [0.04, 0.2, w - 0.1], shade(front, 0.9))
      box(s + k * 0.024, 1.8, t, [0.04, 0.16, w * 0.5], shade(low, 1.2))
    }
  }

  const other: [number, number] = till > wide / 2 ? [till + 0.3, wide - 0.2] : [0.2, till - 0.3]
  if (kitchen === 'coffee' || kitchen === 'brunch' || kitchen === 'summit') {
    espresso(span[0] + 0.5)
    if (long > 2) glassCase(span[0] + 1.25, Math.min(span[1], span[0] + 2.7), 0.42, cakes, 2)
    shelves(0.3, wide - 0.3)
    plant(0.4, 0.75)
    if (kitchen === 'brunch') { plant(wide - 0.4, 0.75); for (let i = 0; i < 9; i++) blob(span[1] - 0.2 + (i % 3) * 0.07, C + 0.02 + Math.floor(i / 5) * 0.05, mid - 0.1 + (i % 2) * 0.08, 0.038, 0.07, hex(0xe88a1f)) }
    prints([0xf0b27a, 0x9fc9d9, 0xe9d3a4])
  } else if (kitchen === 'burgers' || kitchen === 'chicken' || kitchen === 'fish') {
    fryers(0.6, Math.min(3, Math.floor(wide / 2)))
    // A flat grill with something on it.
    box(wide - 1.35, 0.935, back - 0.3, [1, 0.05, 0.5], DARK, LAYER.metal)
    for (let i = 0; i < 6; i++) post(wide - 1.68 + (i % 3) * 0.3, 0.985, back - 0.42 + Math.floor(i / 3) * 0.22, 0.065, 0.06, 0.025, kitchen === 'burgers' ? hex(0x5a2d1a) : kitchen === 'fish' ? hex(0xe8cf9a) : hex(0xb8642a), LAYER.stucco, 10)
    warmer(span[0], Math.min(span[1], span[0] + 1.9), (s, y, i) => {
      if (kitchen === 'burgers') { post(s, y, mid - 0.05, 0.055, 0.058, 0.03, hex(0xd9a45a), LAYER.plain, 10); post(s, y + 0.03, mid - 0.05, 0.062, 0.062, 0.02, hex(0x5a2d1a), LAYER.plain, 10); blob(s, y + 0.05, mid - 0.05, 0.06, 0.05, hex(0xc98a3f)) }
      else for (const t of [-0.1, 0.02, 0.12]) box(s, y, mid + t, [0.13, 0.05, 0.07], i % 2 ? hex(0xc87a2c) : hex(0xb8642a), LAYER.stucco)
    })
    fridge(wide - 0.42)
    prints([0xf0c36a, 0xe9e0d0, 0xf0c36a])
  } else if (kitchen === 'grill') {
    // A domed oven with a fire in it.
    const s = Math.max(0.95, wide * 0.28), t = back - 0.75
    post(s, 0.93, t, 0.72, 0.72, 0.28, hex(0xb5674a), LAYER.brick, 20); post(s, 1.21, t, 0.72, 0.55, 0.3, hex(0xb5674a), LAYER.brick, 20); post(s, 1.51, t, 0.55, 0.12, 0.22, hex(0xb5674a), LAYER.brick, 20); post(s, 1.7, t, 0.11, 0.11, high - 1.7, DARK, LAYER.metal, 10)
    box(s, 1, t - 0.69, [0.52, 0.26, 0.05], DARK)
    box(s, 1.02, t - 0.72, [0.4, 0.13, 0.02], HEAT, LAYER.glow)
    shelves(s + 1, wide - 0.3)
    for (let i = 0; i < 6; i++) blob(span[0] + 0.2 + i * 0.2, C, mid, 0.075, 0.05, WHITE, LAYER.stucco)
    prints([0x8aa8a0, 0xd9b27a, 0x8aa8a0]); plant(wide - 0.4, 0.75)
  } else if (kitchen === 'shawarma' || kitchen === 'lemon') {
    for (const [i, s] of [0.7, 1.45].entries()) {
      box(s, 0.935, back - 0.18, [0.5, 1.0, 0.1], STEEL, LAYER.metal)
      for (const k of [-0.13, 0, 0.13]) box(s + k, 1.05, back - 0.24, [0.05, 0.75, 0.02], HEAT, LAYER.glow)
      post(s, 0.95, back - 0.42, 0.2, 0.2, 0.02, STEEL, LAYER.metal, 14)
      for (let r = 0; r < 9; r++) post(s, 1.02 + r * 0.075, back - 0.42, 0.075 + r * 0.009, 0.085 + r * 0.009, 0.07, shade(hex(i ? 0x8a4a26 : 0xb8743a), r % 2 ? 1 : 0.85), LAYER.stucco, 12)
      post(s, 1.7, back - 0.42, 0.012, 0.012, 0.14, STEEL, LAYER.metal, 6)
    }
    tubs(span[0], Math.min(span[1], span[0] + 2.3), [0x9bbf5a, 0xd2453a, 0xeadfb0, 0x7a3a66, 0xe0c9a0, 0x4f6f2f, 0xf1efe6, 0xe3862f])
    shelves(2.1, wide - 0.9)
    fridge(wide - 0.42)
    if (kitchen === 'lemon') { plates([hex(0x2f6f8f), WHITE, hex(0xd9b23a)]); plant(0.4, 0.75) } else prints([0xe9c27a, 0xd98a5a, 0xe9c27a])
  } else if (kitchen === 'injera') {
    for (const s of [span[0] + 0.3, span[0] + 0.75]) { blob(s, C, mid, 0.09, 0.16, DARK, LAYER.stucco); post(s, C + 0.13, mid, 0.025, 0.03, 0.12, DARK, LAYER.stucco, 8) }
    cups(span[0] + 1.05, C, mid, 5)
    for (let i = 0; i < 3; i++) { post(0.8 + i * 0.75, 0.935, back - 0.3, 0.27, 0.27, 0.05, DARK, LAYER.metal, 18); post(0.8 + i * 0.75, 0.985, back - 0.3, 0.25, 0.25, 0.012, hex(0xd6c3a0), LAYER.stucco, 18) }
    shelves(wide * 0.5, wide - 0.3)
    plates([CLAY, PALE, DARK, GOLD])
    // Branches across the ceiling, like sitting in a tree.
    for (let i = 0; i < 26; i++) { const s = 0.4 + ((i * 37) % 100) / 100 * (wide - 0.8), t = 0.7 + ((i * 61) % 100) / 100 * (counter.t0 - 1.2); for (let k = 0; k < 3; k++) blob(s + k * 0.16, high - 0.2 - (i % 3) * 0.08, t + (k % 2) * 0.14, 0.13, 0.13, k % 2 ? LEAF : hex(0x5a8f45), LAYER.stucco) }
    for (const s of [wide * 0.25, wide * 0.75]) box(s, high - 0.14, back / 2, [0.12, 0.12, back - 0.5], WOOD, LAYER.planks)
  } else if (kitchen === 'sushi') {
    glassCase(span[0], Math.min(span[1], span[0] + 2.4), 0.34, (s, y, i) => { for (const t of [-0.14, 0, 0.14]) { box(s, y, mid + t, [0.11, 0.035, 0.06], WHITE, LAYER.stucco); box(s, y + 0.035, mid + t, [0.12, 0.016, 0.064], hex([0xf0793f, 0xd8455a, 0xf6e6c0, 0xf0793f][(i + Math.round(t * 10)) & 3])) } })
    shelves(0.3, wide - 0.3)
    for (let i = 0; i < 4; i++) { const s = room.door.s0 + ((i + 0.5) * (room.door.s1 - room.door.s0)) / 4; box(s, room.door.y1 - 0.62, T0 + 0.12, [(room.door.s1 - room.door.s0) / 4 - 0.03, 0.5, 0.012], hex(0x23405a), LAYER.stucco) }
    prints([0xe9d3a4, 0xc9d9d9, 0xe9d3a4]); plant(0.4, 0.75)
  } else if (kitchen === 'curry') {
    for (let i = 0, n = Math.floor(long / 0.36); i < Math.min(7, n); i++) { const s = span[0] + 0.2 + i * 0.36; blob(s, C + 0.14, mid, 0.01, 0.01, GOLD); post(s, C, mid, 0.1, 0.145, 0.13, hex(0xb4703a), LAYER.metal, 14); post(s, C + 0.13, mid, 0.15, 0.15, 0.012, hex(0xb4703a), LAYER.metal, 14); post(s, C + 0.142, mid, 0.125, 0.12, 0.012, hex([0xd9691f, 0xc23a1a, 0xe0b23a, 0x5a7a2f, 0x8a3a1a][i % 5]), LAYER.gloss, 14) }
    for (const s of [0.7, 1.5]) { post(s, 0.93, back - 0.32, 0.27, 0.22, 0.4, CLAY, LAYER.stucco, 16); post(s, 1.32, back - 0.32, 0.17, 0.17, 0.015, HEAT, LAYER.glow, 14) }
    shelves(2.1, wide - 0.9); fridge(wide - 0.42)
    plates([GOLD, hex(0x7a1f3d), hex(0x2f8f83)])
  } else if (kitchen === 'gelato') {
    tubs(span[0], span[1], [0xf7eed6, 0xf2a7b5, 0x6a4028, 0xb9d99a, 0xf3d24a, 0xe05a5a, 0xc9a37a, 0x9fd3d9, 0xf39a3f, 0x8a5fa8], 0.11)
    for (let i = 0; i < 3; i++) post(till - 0.32, C + i * 0.13, mid + 0.16, 0.012, 0.045, 0.14, hex(0xd9a45a), LAYER.stucco, 9)
    if (other[1] - other[0] > 0.9) espresso((other[0] + other[1]) / 2)
    shelves(0.3, wide - 0.3); prints([0xf6c9d1, 0xbfe0d6, 0xf6dfa8])
  } else {
    // The buffet: hot trays, then the scale by the till.
    tubs(span[0], span[1], [0xd98a2b, 0xf0e6c8, 0x5f8f3a, 0xb0422f, 0x8a5a2a, 0xe8c04a, 0xd9b48c, 0x7a3a22, 0xf4efe2, 0x3f6f2f], 0.07)
    flat(span[0], span[1], C + 0.42, 0.03, mid - 0.1, 0.4, hex(0xcfdcdc), LAYER.gloss)
    for (const s of [span[0] + 0.03, span[1] - 0.03]) box(s, C, mid - 0.1, [0.03, 0.42, 0.03], STEEL, LAYER.metal)
    if (other[1] - other[0] > 0.4) { box((other[0] + other[1]) / 2, C, mid, [0.32, 0.07, 0.3], WHITE, LAYER.gloss); box((other[0] + other[1]) / 2, C + 0.07, mid, [0.28, 0.015, 0.26], STEEL, LAYER.metal) }
    for (let i = 0; i < 12; i++) post(span[0] - 0.08, C + i * 0.014, mid, 0.09, 0.115, 0.012, WHITE, LAYER.gloss, 14)
    shelves(0.3, wide - 1); fridge(wide - 0.42); prints([0xf0b27a, 0xa9c98a, 0xe9d3a4]); plant(0.4, 0.75)
  }
  return m.build()
}

/** What fills the shopfront when nobody can see in: glass, and a shut door. */
export function buildShut(room: EatRoom) {
  const m = new Mesher(), { at } = room, frame = hex(STYLE[room.spec.kitchen].counter)
  for (const { s0, s1, y0, y1, door } of room.openings) {
    const u = [room.index * 7 + s0 / 3, 0.1, room.index * 7 + s1 / 3, 0.85] as [number, number, number, number]
    m.quad(at(s0, y0, 0.24), at(s1, y0, 0.24), at(s1, y1, 0.24), at(s0, y1, 0.24), [0, 0, 0], LAYER.shopGlass, u)
    if (!door) continue
    const c = (s0 + s1) / 2, bar = (s: number, y: number, w: number, h: number) => m.box(at(s, y, 0.2), room.along, [w, h, 0.05], frame, 'fblrtu', LAYER.gloss)
    for (const s of [s0 + 0.04, c - 0.05, c + 0.05, s1 - 0.04]) bar(s, 0, 0.08, y1 - 0.6)
    bar(c, 0, s1 - s0, 0.3)
    bar(c, y1 - 0.68, s1 - s0, 0.08)
  }
  return m.build()
}
