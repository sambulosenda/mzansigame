/** The inside of Mama Zola's: an open kitchen, mismatched chairs and windows onto the real street. */
import type { BufferGeometry } from 'three'
import { Mesher, hex, shade } from '../city/mesher'
import type { Rgb, V3 } from '../city/mesher'
import { LAYER } from '../city/surfaces'
import { BAYS, CHAIR, COUNTER, DOOR_BAY, HEAD, HIGH, POST, SIDE_BAYS, SILL, SKIN, TABLES } from '../city/venue'
import type { Venue } from '../city/venue'

const TEAL = hex(0x1f6f6b), OCHRE = hex(0xe2b052), WHITE = hex(0xece6d8), WOOD = hex(0x8a5f3c), DARK = hex(0x2a2622), STEEL = hex(0xb4b8bb), CLAY = hex(0xa8482e)
const CHAIRS = [0x2f7f8c, 0xd98a2b, 0xb23a3a, 0x3f7a4d, 0xe6d9b8, 0x3c5a8a].map(hex), CLOTHS = [0xf2ede0, 0x9fc4c9, 0xe9b3a0, 0xf0d28a].map(hex)
type Hole = [number, number, number, number]

export function buildDiner(v: Venue) {
  const m = new Mesher(), { at, wide, deep, bay } = v
  const S0 = SKIN, S1 = wide - SKIN - 0.1, T0 = SKIN, T1 = deep - SKIN - 0.1, sideBay = deep / SIDE_BAYS
  // Daylight from every window, worked out once and painted into the colours.
  const panes = [
    ...Array.from({ length: BAYS }, (_, k) => ({ p: [(k + 0.5) * bay, 2, T0] as V3, n: [0, 0, 1] as V3 })),
    ...Array.from({ length: SIDE_BAYS - 1 }, (_, k) => ({ p: [S1, 2, (k + 0.5) * sideBay] as V3, n: [-1, 0, 0] as V3 })),
  ]
  const light = (s: number, y: number, t: number, n: V3) => {
    let sum = 0.42
    for (const w of panes) {
      const d: V3 = [w.p[0] - s, w.p[1] - y, w.p[2] - t], len = Math.hypot(...d) || 1
      const facing = (n[0] * d[0] + n[1] * d[1] + n[2] * d[2]) / len, out = -(w.n[0] * d[0] + w.n[1] * d[1] + w.n[2] * d[2]) / len
      sum += (1.6 * Math.max(0, facing * 0.8 + 0.2) * Math.max(0.05, out)) / (len * len + 2.2)
    }
    // Corners gather shade.
    const edge = (gap: number) => 0.72 + 0.28 * Math.min(1, Math.max(0, gap) / 0.7)
    const near = [n[0] ? 1 : edge(Math.min(s - S0, S1 - s)), n[1] ? 1 : edge(Math.min(y, HIGH - y)), n[2] ? 1 : edge(Math.min(t - T0, T1 - t))]
    return Math.min(0.95, sum) * near[0] * near[1] * near[2]
  }
  /** A wall, floor or ceiling cut into small squares so the light can vary across it, with openings left out. */
  const sheet = (from: V3, u: V3, w: V3, wideBy: number, highBy: number, colour: Rgb, layer: number, holes: Hole[] = []) => {
    const n: V3 = [-(u[1] * w[2] - u[2] * w[1]), -(u[2] * w[0] - u[0] * w[2]), -(u[0] * w[1] - u[1] * w[0])]
    const cuts = (len: number, edges: number[]) => {
      const all = [0, len, ...edges.filter((x) => x > 0.001 && x < len - 0.001)].sort((a, b) => a - b).filter((x, i, l) => !i || x - l[i - 1] > 0.001)
      return all.flatMap((x, i) => { if (!i) return [x]; const a = all[i - 1], k = Math.ceil((x - a) / 0.6); return Array.from({ length: k }, (_, j) => a + ((x - a) * (j + 1)) / k) })
    }
    const us = cuts(wideBy, holes.flatMap((h) => [h[0], h[2]])), vs = cuts(highBy, holes.flatMap((h) => [h[1], h[3]]))
    const turned: V3 = [v.along[0] * n[0] + v.into[0] * n[2], n[1], v.along[1] * n[0] + v.into[1] * n[2]]
    const put = (a: number, b: number) => {
      const p: V3 = [from[0] + u[0] * a + w[0] * b, from[1] + u[1] * a + w[1] * b, from[2] + u[2] * a + w[2] * b]
      return m.vertex(at(...p), turned, shade(colour, light(...p, n)), a, b, layer)
    }
    for (let i = 1; i < us.length; i++) for (let j = 1; j < vs.length; j++) {
      const a = (us[i] + us[i - 1]) / 2, b = (vs[j] + vs[j - 1]) / 2
      if (holes.some((h) => a > h[0] && a < h[2] && b > h[1] && b < h[3])) continue
      const q = [put(us[i - 1], vs[j - 1]), put(us[i], vs[j - 1]), put(us[i], vs[j]), put(us[i - 1], vs[j])]
      m.tri(q[0], q[1], q[2])
      m.tri(q[0], q[2], q[3])
    }
  }
  const box = (s: number, y: number, t: number, size: V3, colour: Rgb, layer: number = LAYER.plain) =>
    m.box(at(s, y, t), v.along, size, shade(colour, 0.12 + 0.95 * light(s, y + size[1] / 2, t, [0, 1, 0])), 'fblrtu', layer)
  const post = (s: number, y: number, t: number, low: number, top: number, high: number, colour: Rgb, layer: number = LAYER.plain, sides = 10) =>
    m.column(at(s, y, t), low, top, high, shade(colour, 0.12 + 0.95 * light(s, y + high, t, [0, 1, 0])), sides, true, layer)

  // Shell. Each wall is teal to waist height and ochre above.
  const front: Hole[] = Array.from({ length: BAYS }, (_, k) => [S1 - (k + 1) * bay + POST, k === DOOR_BAY ? 0 : SILL, S1 - k * bay - POST, HEAD])
  const side: Hole[] = Array.from({ length: SIDE_BAYS }, (_, k) => [deep - (k + 1) * sideBay + POST, SILL, deep - k * sideBay - POST, HEAD])
  const DADO = 1.15
  const wall = (from: V3, u: V3, len: number, holes: Hole[] = []) => {
    sheet(from, u, [0, 1, 0], len, DADO, TEAL, LAYER.plaster, holes)
    sheet([from[0], DADO, from[2]], u, [0, 1, 0], len, HIGH - DADO, OCHRE, LAYER.plaster, holes.map(([a, b, c, d]) => [a, Math.max(0, b - DADO), c, d - DADO]))
  }
  wall([S1, 0, T0], [-1, 0, 0], S1 - S0, front)
  wall([S0, 0, T1], [1, 0, 0], S1 - S0)
  wall([S0, 0, T0], [0, 0, 1], T1 - T0)
  wall([S1, 0, T1], [0, 0, -1], T1 - T0, side.map(([a, b, c, d]) => [a - (deep - T1), b, c - (deep - T1), d]))
  sheet([S0 - 0.1, 0.012, 0.05], [1, 0, 0], [0, 0, 1], S1 - S0 + 0.2, T1, hex(0xa9764d), LAYER.planks)
  sheet([S0, HIGH, T0], [0, 0, 1], [1, 0, 0], T1 - T0, S1 - S0, WHITE, LAYER.stucco)
  for (let s = 1.6; s < S1; s += 2.4) box(s, HIGH - 0.16, (T0 + T1) / 2, [0.12, 0.16, T1 - T0], shade(WOOD, 0.75), LAYER.planks)
  // Rail between the two paints, broken at the windows, and skirting.
  const rail = (s: number, t: number, size: V3) => { box(s, DADO - 0.03, t, [size[0], 0.07, size[2]], shade(WOOD, 0.8), LAYER.planks); box(s, 0.012, t, [size[0], 0.13, size[2]], shade(WOOD, 0.6), LAYER.planks) }
  rail((S0 + S1) / 2, T1 - 0.02, [S1 - S0, 0, 0.04])
  rail(S0 + 0.02, (T0 + T1) / 2, [0.04, 0, T1 - T0])
  // Window sills and frames, seen from inside.
  const frame = hex(0xf0ebdd)
  for (let k = 0; k < BAYS; k++) {
    const a = k * bay + POST, b = (k + 1) * bay - POST, mid = (a + b) / 2, t = 0.27
    if (k !== DOOR_BAY) box(mid, SILL - 0.05, T0 + 0.07, [b - a + 0.16, 0.05, 0.3], WHITE, LAYER.gloss)
    if (k !== DOOR_BAY) for (const s of [a + 0.03, a + (b - a) / 3, b - (b - a) / 3, b - 0.03]) box(s, SILL, t, [0.055, HEAD - SILL, 0.05], frame, LAYER.gloss)
    for (const y of k === DOOR_BAY ? [HEAD - 0.62, HEAD - 0.06] : [SILL, HEAD - 0.62, HEAD - 0.06]) box(mid, y, t, [b - a, 0.06, 0.05], frame, LAYER.gloss)
  }
  for (let k = 0; k < SIDE_BAYS; k++) {
    const a = k * sideBay + POST, b = (k + 1) * sideBay - POST, s = wide - 0.27
    box(S1 - 0.07, SILL - 0.05, (a + b) / 2, [0.3, 0.05, b - a + 0.1], WHITE, LAYER.gloss)
    for (const t of [a + 0.03, a + (b - a) / 3, b - (b - a) / 3, b - 0.03]) box(s, SILL, t, [0.05, HEAD - SILL, 0.055], frame, LAYER.gloss)
    for (const y of [SILL, HEAD - 0.62, HEAD - 0.06]) box(s, y, (a + b) / 2, [0.05, 0.06, b - a], frame, LAYER.gloss)
  }

  // Tables with a cloth, chairs that don't match, and what stands on them.
  TABLES.forEach(({ s, t }, i) => {
    post(s, 0, t, 0.26, 0.22, 0.04, DARK, LAYER.metal, 12)
    post(s, 0.04, t, 0.04, 0.035, 0.68, DARK, LAYER.metal, 8)
    const cloth = CLOTHS[i % CLOTHS.length]
    box(s, 0.68, t, [0.84, 0.065, 0.84], cloth, i % 2 ? LAYER.stripes : LAYER.stucco)
    box(s, 0.672, t, [0.848, 0.012, 0.848], CLAY)
    // Hot sauce, salt, and flowers in an enamel mug.
    post(s, 0.745, t - 0.3, 0.032, 0.03, 0.13, CLAY, LAYER.gloss, 8)
    post(s, 0.875, t - 0.3, 0.012, 0.014, 0.05, hex(0x2f6b3a), LAYER.gloss, 6)
    post(s + 0.09, 0.745, t - 0.31, 0.022, 0.018, 0.07, WHITE, LAYER.gloss, 8)
    post(s - 0.12, 0.745, t - 0.29, 0.04, 0.043, 0.085, hex(0xe9ecec), LAYER.gloss, 10)
    for (let k = 0; k < 5; k++) {
      const a = k * 1.26 + i, x = s - 0.12 + Math.cos(a) * 0.045, z = t - 0.29 + Math.sin(a) * 0.045
      post(x, 0.82, z, 0.004, 0.004, 0.08 + (k % 2) * 0.03, hex(0x3d6b34), LAYER.plain, 4)
      post(x, 0.9 + (k % 2) * 0.03, z, 0.012, 0.028, 0.025, [hex(0xe4572e), hex(0xf3c23c), hex(0xd94f8a)][(k + i) % 3], LAYER.plain, 7)
    }
    for (const k of [-1, 1]) {
      const c = CHAIRS[(i * 2 + (k > 0 ? 1 : 0)) % CHAIRS.length], x = s + k * CHAIR
      box(x, 0.42, t, [0.42, 0.035, 0.42], c, LAYER.gloss)
      for (const a of [-0.18, 0.18]) for (const b of [-0.18, 0.18]) box(x + a, 0, t + b, [0.035, 0.42, 0.035], shade(c, 0.8), LAYER.gloss)
      for (const b of [-0.18, 0.18]) box(x + k * 0.2, 0.455, t + b, [0.03, 0.46, 0.035], c, LAYER.gloss)
      for (const y of [0.62, 0.8]) box(x + k * 0.2, y, t, [0.025, 0.09, 0.4], c, LAYER.gloss)
      // A glass and a paper napkin at each place.
      post(s + k * 0.2, 0.745, t + k * 0.27, 0.03, 0.036, 0.11, hex(0xcfdcdc), LAYER.gloss, 10)
      box(s + k * 0.27, 0.746, t - k * 0.2, [0.11, 0.004, 0.09], WHITE)
    }
  })

  // Lamps over the room.
  for (const [s, t] of [[2, 1.75], [5, 1.75], [8, 1.75], [10.8, 1.75], [16.3, 1.9], [3.4, 4.5], [6.6, 4.5], [9.8, 4.5], [13.5, 4.4], [16.2, 4.8], [12.1, 7.6], [15.5, 7.6], [3.2, 6.95], [5.2, 6.95], [7.2, 6.95]]) {
    box(s, 2.7, t, [0.012, HIGH - 2.7, 0.012], DARK)
    post(s, 2.5, t, 0.2, 0.05, 0.2, hex([0x1f6f6b, 0xb23a3a, 0xe2b052][Math.round(s * 3) % 3]), LAYER.gloss, 14)
    post(s, 2.45, t, 0.05, 0.06, 0.07, [1, 0.85, 0.6], LAYER.glow, 10)
  }

  // Counter and open kitchen.
  const { s0, s1, t0, t1 } = COUNTER, mid = (s0 + s1) / 2
  box(mid, 0, (t0 + t1) / 2, [s1 - s0, 1.02, t1 - t0 - 0.1], TEAL, LAYER.gloss)
  for (let s = s0 + 0.1; s < s1 - 0.1; s += 0.2) for (let r = 0; r < 4; r++) if ((Math.round((s - s0) / 0.2) + r) % 2) box(s + 0.1, 0.12 + r * 0.2, t0 + 0.045, [0.19, 0.19, 0.01], [WHITE, OCHRE][r % 2], LAYER.gloss)
  box(mid, 1.02, (t0 + t1) / 2, [s1 - s0 + 0.1, 0.05, t1 - t0 + 0.06], WOOD, LAYER.planks)
  box(s0 / 2 + 0.2, 0, (t0 + t1) / 2, [s0 - S0, 0.95, 0.06], WOOD, LAYER.planks)
  // Till, pastry dome, stacked plates and jars.
  box(8.3, 1.07, 7.02, [0.36, 0.2, 0.34], DARK, LAYER.gloss)
  box(8.3, 1.27, 7.12, [0.32, 0.2, 0.04], hex(0x1c2b33), LAYER.gloss)
  for (let i = 0; i < 9; i++) post(6.6, 1.07 + i * 0.018, 7.05, 0.1, 0.13, 0.016, WHITE, LAYER.gloss, 14)
  for (let i = 0; i < 5; i++) { post(4.3 + i * 0.22, 1.07, 7.12, 0.07, 0.07, 0.2, [OCHRE, CLAY, hex(0x5a7a3a), hex(0x7a3b2b), WHITE][i], LAYER.gloss, 10); post(4.3 + i * 0.22, 1.27, 7.12, 0.074, 0.074, 0.025, DARK, LAYER.metal, 10) }
  // Stove, pots, hood, and shelves of crockery on the back wall.
  box(3.1, 0, T1 - 0.4, [1.9, 0.9, 0.7], hex(0x8b9093), LAYER.metal)
  for (let i = 0; i < 3; i++) box(2.5 + i * 0.6, 0.2, T1 - 0.76, [0.5, 0.45, 0.02], DARK, LAYER.gloss)
  for (const [s, r, h, c] of [[2.5, 0.2, 0.3, STEEL], [3.1, 0.17, 0.2, CLAY], [3.7, 0.22, 0.26, STEEL]] as const) { post(s, 0.92, T1 - 0.4, r, r, h, c, LAYER.metal, 16); post(s, 0.92 + h, T1 - 0.4, r + 0.01, 0.03, 0.04, c, LAYER.metal, 16) }
  box(3.1, 2.05, T1 - 0.38, [2.1, 0.35, 0.7], STEEL, LAYER.metal)
  box(3.1, 2.4, T1 - 0.2, [0.5, HIGH - 2.4, 0.3], STEEL, LAYER.metal)
  box(6.6, 0, T1 - 0.33, [4.2, 0.9, 0.6], WOOD, LAYER.planks)
  box(6.6, 0.9, T1 - 0.33, [4.3, 0.04, 0.64], WHITE, LAYER.gloss)
  for (const y of [1.45, 1.85, 2.25]) {
    box(6.6, y, T1 - 0.16, [4.1, 0.035, 0.28], WOOD, LAYER.planks)
    for (let i = 0; i < 19; i++) {
      const s = 4.68 + i * 0.213, k = (i * 7 + Math.round(y * 10)) % 5
      if (k === 4) continue
      const c = [WHITE, hex(0x2f7f8c), OCHRE, CLAY][(i * 3 + Math.round(y * 5)) % 4]
      if (k < 2) post(s, y + 0.035, T1 - 0.15, 0.045, 0.06, 0.1, c, LAYER.gloss, 10)
      else post(s, y + 0.035, T1 - 0.15, 0.042, 0.03, 0.2, k === 2 ? hex(0x2f5a34) : hex(0x6a3a1e), LAYER.gloss, 8)
    }
  }
  // Drinks fridge at the end of the counter.
  box(9.6, 0, T1 - 0.4, [0.85, 1.95, 0.7], CLAY, LAYER.gloss)
  box(9.6, 0.25, T1 - 0.755, [0.7, 1.4, 0.02], hex(0x1d2a2e), LAYER.gloss)
  for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) post(9.33 + i * 0.108, 0.32 + r * 0.33, T1 - 0.785, 0.035, 0.03, 0.2, hex([0xd9822b, 0x3f8f4d, 0xc23b35, 0xe9d9a0][(r + (i >> 1)) % 4]), LAYER.gloss, 7)

  // On the walls: the menu board, framed prints with the mountain in them, and mirrors.
  const menu = (s: number) => {
    box(s, 1.55, T1 - 0.03, [1.5, 1.15, 0.05], WOOD, LAYER.planks)
    box(s, 1.61, T1 - 0.05, [1.38, 1.03, 0.05], hex(0x26302c))
    for (let i = 0; i < 6; i++) { const w = 0.6 + ((i * 37) % 30) / 100; box(s + 0.55 - w / 2, 2.4 - i * 0.14, T1 - 0.08, [w, 0.035, 0.01], hex(0xf4efe0)); box(s - 0.5, 2.4 - i * 0.14, T1 - 0.08, [0.16, 0.035, 0.01], OCHRE) }
  }
  menu(11.6)
  const print = (y: number, t: number, w: number, h: number, sky: number) => {
    const s = S0 + 0.02
    box(s, y, t, [0.04, h, w], DARK, LAYER.gloss)
    box(s + 0.012, y + 0.05, t, [0.04, h - 0.1, w - 0.1], hex(sky))
    box(s + 0.02, y + 0.05, t, [0.04, (h - 0.1) * 0.3, w - 0.1], hex(0x2f5d5a))
    box(s + 0.024, y + 0.05 + (h - 0.1) * 0.3, t, [0.04, (h - 0.1) * 0.24, w * 0.6], hex(0x5b4a63))
    box(s + 0.024, y + 0.05 + (h - 0.1) * 0.3, t + w * 0.36, [0.04, (h - 0.1) * 0.13, w * 0.14], hex(0x5b4a63))
  }
  print(1.55, 1.5, 0.9, 0.7, 0xf0b27a)
  print(1.6, 2.75, 0.6, 0.8, 0x9fc9d9)
  print(1.5, 4.2, 1.2, 0.85, 0xe9d3a4)
  print(1.65, 5.6, 0.7, 0.6, 0xd98f8f)
  for (const [i, s] of [13.4, 14.5, 15.6, 16.7].entries()) {
    // Woven bowls hung in a row, the way many homes show them off.
    const y = 2.15 + (i % 2) * 0.2
    for (let r = 0; r < 4; r++) {
      const n = 20, R = 0.36 - r * 0.09, c = [CLAY, WHITE, DARK, OCHRE][(r + i) % 4], t = T1 - 0.03 - r * 0.012
      const ring = Array.from({ length: n }, (_, k): V3 => at(s + Math.cos((k / n) * 6.2832) * R, y + Math.sin((k / n) * 6.2832) * R, t)), hub = at(s, y, t)
      const lit = shade(c, 0.12 + light(s, y, t, [0, 0, -1]))
      ring.forEach((p, k) => m.face(hub, p, ring[(k + 1) % n], lit, LAYER.stucco))
    }
  }
  // Potted plants in the corners by the windows.
  for (const [s, t] of [[0.85, 3.2], [11.7, 0.75], [15.15, 0.7], [17.2, 6.3]]) {
    post(s, 0, t, 0.17, 0.23, 0.42, CLAY, LAYER.stucco, 14)
    for (let k = 0; k < 16; k++) {
      const a = k * 2.4, r = 0.24 + (k % 3) * 0.1, h = 0.75 + (k % 4) * 0.17, c = shade(hex([0x3f7a3d, 0x2f6233, 0x5a8f45][k % 3]), 0.35 + light(s, 1, t, [0, 1, 0]))
      const foot = at(s, 0.4, t), tip = at(s + Math.cos(a) * r * 1.6, 0.4 + h * 0.75, t + Math.sin(a) * r * 1.6), l = at(s + Math.cos(a + 0.2) * r, 0.4 + h * 0.62, t + Math.sin(a + 0.2) * r), q = at(s + Math.cos(a - 0.2) * r, 0.4 + h * 0.62, t + Math.sin(a - 0.2) * r)
      for (const [x, y, z] of [[foot, l, q], [foot, q, l], [l, tip, q], [l, q, tip]]) m.face(x, y, z, c)
    }
  }
  // A rush mat at the door.
  box((v.door.s0 + v.door.s1) / 2, 0.013, 1.0, [1.7, 0.012, 0.9], hex(0x9a7a4a), LAYER.stucco)
  return m.build()
}

/** The two door leaves: folded back when open, across the opening when shut. */
export function buildDoors(v: Venue, open: boolean) {
  const m = new Mesher(), { s0, s1 } = v.door, half = (s1 - s0) / 2, paint = hex(0x1f6f6b)
  for (const k of [0, 1]) {
    const put = (from: number, y: number, w: number, h: number, thick: number, c: Rgb, layer: number) => {
      const c0 = from + w / 2
      if (open) m.box(v.at(k ? s1 - 0.03 : s0 + 0.03, y, SKIN + c0), v.into, [w, h, thick], shade(c, 0.6), 'fblrtu', layer)
      else m.box(v.at(k ? s1 - c0 : s0 + c0, y, 0.2), v.along, [w, h, thick], c, 'fblrtu', layer)
    }
    put(0, 0.03, half, 0.75, 0.05, paint, LAYER.gloss)
    put(0, 0.78, 0.13, 1.92, 0.05, paint, LAYER.gloss)
    put(half - 0.13, 0.78, 0.13, 1.92, 0.05, paint, LAYER.gloss)
    put(0, 2.7, half, 0.14, 0.05, paint, LAYER.gloss)
    put(0, 1.7, half, 0.05, 0.05, paint, LAYER.gloss)
    put(half - 0.1, 1.1, 0.04, 0.22, 0.12, hex(0xc9a24a), LAYER.metal)
  }
  return m.build()
}

/** What arrives on a plate, centred on the plate. */
export const DISHES = ['bobotie', 'samp', 'hake', 'malva', 'tea'] as const
export type Dish = (typeof DISHES)[number]
export function buildDish(dish: Dish): BufferGeometry {
  const m = new Mesher(), up = (x: number, y: number, z: number): V3 => [x, y, z], AX: [number, number] = [1, 0]
  const blob = (x: number, z: number, r: number, h: number, c: number) => { m.column(up(x, 0.02, z), r, r * 0.72, h * 0.6, hex(c), 10, false); m.column(up(x, 0.02 + h * 0.6, z), r * 0.72, r * 0.2, h * 0.4, shade(hex(c), 1.1), 10, true) }
  if (dish === 'tea') {
    m.column(up(0, 0, 0), 0.06, 0.08, 0.012, hex(0xf3efe6), 16, true, LAYER.gloss)
    m.column(up(0, 0.012, 0), 0.03, 0.045, 0.07, hex(0x2f7f8c), 16, false, LAYER.gloss)
    m.column(up(0, 0.066, 0), 0.041, 0.041, 0.008, hex(0x8a2f12), 16, true, LAYER.gloss)
    m.box(up(-0.055, 0.03, 0), AX, [0.025, 0.035, 0.01], hex(0x2f7f8c), 'fblrtu', LAYER.gloss)
    return m.build()
  }
  m.column(up(0, 0, 0), 0.09, 0.145, 0.018, hex(0xf3efe6), 22, true, LAYER.gloss)
  m.column(up(0, 0.0185, 0), 0.142, 0.142, 0.001, hex(0x2f7f8c), 22, true, LAYER.gloss)
  m.column(up(0, 0.0195, 0), 0.128, 0.128, 0.001, hex(0xf3efe6), 22, true, LAYER.gloss)
  if (dish === 'bobotie') {
    // Baked mince under golden custard, yellow rice and a bay leaf.
    m.box(up(0.035, 0.02, 0.02), [0.9, 0.436], [0.12, 0.034, 0.09], hex(0x6b3a1c), 'fblrt')
    m.box(up(0.035, 0.054, 0.02), [0.9, 0.436], [0.122, 0.012, 0.092], hex(0xe7b23e), 'fblrt', LAYER.gloss)
    m.box(up(0.035, 0.067, 0.02), [0.6, 0.8], [0.05, 0.003, 0.016], hex(0x4a5c2a))
    blob(-0.06, -0.03, 0.055, 0.05, 0xf0c23a)
    blob(-0.02, 0.085, 0.024, 0.02, 0xc4601f)
  } else if (dish === 'samp') {
    // Umngqusho: samp and beans with lamb stew.
    blob(-0.035, 0.01, 0.075, 0.05, 0xe6d6b4)
    for (let i = 0; i < 14; i++) m.column(up(-0.035 + Math.cos(i * 2.4) * 0.05 * ((i % 4) / 3), 0.05 + (3 - (i % 4)) * 0.006, 0.01 + Math.sin(i * 2.4) * 0.05 * ((i % 4) / 3)), 0.008, 0.006, 0.01, hex(0x7a2f22), 6, true)
    for (const [x, z] of [[0.06, -0.03], [0.075, 0.03], [0.045, 0.065]]) blob(x, z, 0.032, 0.036, 0x5a2a14)
  } else if (dish === 'hake') {
    m.box(up(0.03, 0.02, 0.02), [0.8, 0.6], [0.19, 0.03, 0.07], hex(0xd9922f), 'fblrt')
    for (let i = 0; i < 16; i++) { const a = i * 1.9; m.box(up(-0.06 + Math.cos(a) * 0.03, 0.02 + (i % 4) * 0.013, -0.045 + Math.sin(a) * 0.03), [Math.cos(a), Math.sin(a)], [0.075, 0.013, 0.013], hex(0xe8bc58), 'fblrt') }
    blob(0.06, 0.09, 0.02, 0.018, 0xf2e27a)
  } else {
    m.box(up(0, 0.02, 0), [0.95, 0.31], [0.1, 0.045, 0.085], hex(0x8a4513), 'fblrt', LAYER.gloss)
    m.column(up(0, 0.0205, 0), 0.105, 0.105, 0.002, hex(0xf0cf62), 18, true, LAYER.gloss)
    blob(0.005, 0, 0.034, 0.075, 0xf7efd8)
  }
  return m.build()
}
