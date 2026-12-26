/** The player's home, from one rented room to the whole top floor: a real window with the real mountain behind it, set above the rooftops. */
import type { BufferGeometry } from 'three'
import type { City } from '../city/data'
import { isPicture } from './art'
import { Mesher, hex, shade } from '../city/mesher'
import type { Rgb, V3 } from '../city/mesher'
import { LAYER } from '../city/surfaces'
import { tube } from '../city/loft'
import type { Pt } from '../shared/geometry'
import type { Home } from './path'
import { thing } from './things'
import type { Decor, Piece, RoomSlot } from './things'

/** Compass bearing of the window, towards Table Mountain. */
const BEARING = (205 * Math.PI) / 180
/** How big each of the three homes is, how much higher up than the first, and its window: from, sill, to, and top. */
const SIZES = [
  { wide: 4.4, deep: 4.2, high: 2.95, up: 0, pane: [-0.95, 0.95, 1.05, 2.6], floor: 0x9a7350 },
  { wide: 6.4, deep: 5.4, high: 2.95, up: 3, pane: [-1.7, 0.95, 1.75, 2.6], floor: 0xa9835c },
  { wide: 8.4, deep: 6.2, high: 3.2, up: 6, pane: [-3.0, 0.5, 3.1, 2.9], floor: 0xb8946a },
]

/** Where the player stands, which way they face, and the camera for it. */
type Stand = { at: V3; face: Pt; eye: V3; look: V3 }
export type RoomView = { geometry: BufferGeometry; frame: V3[]; eye: V3; look: V3; lamp: V3; /** Where to look to see each thing. */ spots: Record<RoomSlot, V3>; /** For dressing on a wide screen, and on a phone, which needs the camera further back. */ stand: Stand; tall: Stand }

export function buildRoom(city: City, near: Pt, decor: Decor, home: Home = 0): RoomView {
  const { wide: WIDE, deep: DEEP, high: HIGH, up, pane: [l, sill, r, head], floor: BOARDS } = SIZES[home]
  const m = new Mesher(), out: Pt = [Math.sin(BEARING), -Math.cos(BEARING)], axis: Pt = [-out[1], out[0]]
  // High enough that no roof between here and the mountain blocks the view.
  const tall = Math.max(...city.near.filter((b) => Math.hypot(b.ring[0][0] - near[0], b.ring[0][1] - near[1]) < 60).map((b) => b.base + b.height))
  const floor = tall + 7 + up
  // Everything was measured out for the first room. In a bigger one, what stands by a wall moves out with it.
  const gapS = WIDE / 2 - SIZES[0].wide / 2, gapT = DEEP / 2 - SIZES[0].deep / 2
  let shiftS = 0, shiftT = 0
  /** What is drawn next stands by the left wall (-1), the right (1) or neither, and by the window or not. */
  const by = (wall: -1 | 0 | 1, window = false) => { shiftS = wall * gapS; shiftT = window ? gapT : 0 }
  /** Metres right of the middle, up from the floor, and towards the window. */
  const at = (s: number, y: number, t: number): V3 => { const a = s + shiftS, b = t + shiftT; return [near[0] + axis[0] * a + out[0] * b, floor + y, near[1] + axis[1] * a + out[1] * b] }
  const box = (s: number, y: number, t: number, size: V3, colour: Rgb, layer: number = LAYER.plain) => m.box(at(s, y, t), axis, size, colour, 'fblrtu', layer)
  const WALL = hex(colourOf(decor, 'walls')), WHITE = hex(0xe4dfd2), WOOD = hex(0x7a5638), DARK = hex(0x2c2a28)
  const back = -DEEP / 2, front = DEEP / 2, side = WIDE / 2
  box(0, -0.2, 0, [WIDE + 0.4, 0.2, DEEP + 0.4], hex(BOARDS), LAYER.planks)
  box(0, HIGH, 0, [WIDE + 0.4, 0.2, DEEP + 0.4], shade(WHITE, 0.6), LAYER.stucco)
  for (const k of [-1, 1]) box(k * (side + 0.1), 0, 0, [0.2, HIGH, DEEP + 0.4], shade(WALL, k > 0 ? 0.6 : 0.72), LAYER.plaster)
  box(0, 0, back - 0.1, [WIDE, HIGH, 0.2], shade(WALL, 0.55), LAYER.plaster)
  // Window wall, built round a wide opening.
  const wall = shade(WALL, 0.5)
  box((-side + l) / 2, 0, front + 0.1, [l + side, HIGH, 0.2], wall, LAYER.plaster)
  box((side + r) / 2, 0, front + 0.1, [side - r, HIGH, 0.2], wall, LAYER.plaster)
  box((l + r) / 2, 0, front + 0.1, [r - l, sill, 0.2], wall, LAYER.plaster)
  box((l + r) / 2, head, front + 0.1, [r - l, HIGH - head, 0.2], wall, LAYER.plaster)
  box((l + r) / 2, sill - 0.05, front - 0.02, [r - l + 0.2, 0.05, 0.3], WHITE, LAYER.stucco)
  const bars = 2 + home
  for (let i = 0; i <= bars; i++) { const x = l + 0.03 + ((r - l - 0.06) * i) / bars; box(x, sill, front + 0.08, [0.06, head - sill, 0.06], WHITE) }
  for (const y of home === 2 ? [sill, head - 0.06] : [sill, 1.72, head - 0.06]) box((l + r) / 2, y, front + 0.08, [r - l, 0.06, 0.06], WHITE)
  // Curtains on a rail.
  box((l + r) / 2, head + 0.13, front - 0.08, [r - l + 1.1, 0.03, 0.03], DARK, LAYER.metal)
  for (const k of [-1, 1]) for (let i = 0; i < 5; i++) box((k < 0 ? l - 0.08 : r + 0.08) + k * i * 0.085, 0.75, front - 0.1 + (i % 2) * 0.04, [0.09, 1.98, 0.05], shade(hex(0xa8552f), i % 2 ? 0.62 : 0.85), LAYER.stucco)
  by(-1, true)
  // Bed along the left wall. A good mattress is thicker, with a duvet and two pillows.
  const cover = hex(colourOf(decor, 'bed'))
  box(-1.62, 0.12, 0.75, [1.05, 0.2, 2.1], WOOD, LAYER.planks)
  if (decor.bed === 'bedBlue') {
    box(-1.62, 0.32, 0.75, [1.0, 0.2, 2.05], WHITE, LAYER.stucco)
    box(-1.61, 0.44, 0.42, [1.08, 0.13, 1.42], cover, LAYER.stucco)
    box(-1.61, 0.572, -0.05, [1.085, 0.012, 0.3], hex(0xd9a441), LAYER.stucco)
    box(-1.62, 0.52, 1.48, [0.7, 0.14, 0.42], shade(WHITE, 0.95), LAYER.stucco)
  } else {
    box(-1.62, 0.32, 0.75, [1.02, 0.3, 2.06], WHITE, LAYER.stucco)
    // Rounded edges make it look soft.
    box(-1.6, 0.42, 0.36, [1.16, 0.2, 1.34], cover, LAYER.stucco)
    box(-1.6, 0.6, 0.36, [1.08, 0.06, 1.28], shade(cover, 1.06), LAYER.stucco)
    box(-1.6, 0.645, 0.86, [1.09, 0.03, 0.32], shade(WHITE, 0.95), LAYER.stucco)
    for (const k of [-1, 1]) box(-1.62 + k * 0.24, 0.62, 1.42, [0.44, 0.15, 0.4], k < 0 ? WHITE : shade(cover, 1.2), LAYER.stucco)
    box(-1.62, 0.32, 1.8, [1.08, 0.72, 0.06], shade(WOOD, 0.9), LAYER.planks)
  }
  by(1, true)
  // Table under the window with a kettle, a mug and something to listen to, and a stool.
  box(1.45, 0.72, 1.55, [1.2, 0.05, 0.75], WOOD, LAYER.planks)
  for (const x of [0.9, 2.0]) for (const z of [1.25, 1.86]) box(x, 0, z, [0.05, 0.72, 0.05], shade(WOOD, 0.7), LAYER.planks)
  m.column(at(1.8, 0.77, 1.6), 0.1, 0.075, 0.2, hex(0xb4b8bb), 12, true, LAYER.metal)
  m.column(at(1.8, 0.97, 1.6), 0.03, 0.02, 0.03, DARK, 8, true)
  m.column(at(1.42, 0.77, 1.42), 0.04, 0.045, 0.09, hex(0xc4472f), 12, true, LAYER.gloss)
  if (decor.music) {
    const TEAK = hex(colourOf(decor, 'music'))
    box(1.12, 0.77, 1.55, [0.44, 0.12, 0.36], TEAK, LAYER.planks)
    m.column(at(1.08, 0.89, 1.54), 0.15, 0.15, 0.012, DARK, 24, true, LAYER.gloss)
    m.column(at(1.08, 0.902, 1.54), 0.05, 0.05, 0.002, hex(0xc4472f), 16, true)
    box(1.29, 0.9, 1.52, [0.012, 0.012, 0.2], hex(0xb4b8bb), LAYER.metal)
    box(1.12, 0.89, 1.74, [0.44, 0.3, 0.02], shade(TEAK, 0.8), LAYER.planks)
  } else box(1.12, 0.77, 1.65, [0.34, 0.2, 0.1], hex(0x35424c), LAYER.gloss)
  m.column(at(1.2, 0, 0.75), 0.13, 0.13, 0.46, shade(WOOD, 0.85), 12, true, LAYER.planks)
  by(0)
  // Rug, travel bag, and a shelf of books.
  if (decor.rug === 'rugOld') {
    box(0.1, 0, 0.2, [1.7, 0.015, 1.2], hex(colourOf(decor, 'rug')), LAYER.stucco)
    box(0.1, 0.015, 0.2, [1.4, 0.004, 0.9], hex(0xb98a55), LAYER.stucco)
  } else if (decor.rug) {
    const WOOL = hex(colourOf(decor, 'rug')), INK = hex(0x33302e), RUST = hex(0xa94f2c)
    box(0.1, 0, 0.25, [2.0, 0.018, 1.5], WOOL, LAYER.stucco)
    for (const k of [-1, 1]) { box(0.1, 0.018, 0.25 + k * 0.62, [1.9, 0.003, 0.05], INK, LAYER.stucco); box(0.1, 0.018, 0.25 + k * 0.5, [1.9, 0.003, 0.1], RUST, LAYER.stucco) }
    // A row of diamonds down the middle.
    for (let i = 0; i < 6; i++) for (const [r, c, y] of [[0.17, INK, 0.021], [0.1, RUST, 0.0235]] as const) {
      const s = -0.7 + i * 0.32
      m.quad(at(s - r, y, 0.25), at(s, y, 0.25 - r * 1.7), at(s + r, y, 0.25), at(s, y, 0.25 + r * 1.7), c, LAYER.stucco)
      m.quad(at(s, y, 0.25 + r * 1.7), at(s + r, y, 0.25), at(s, y, 0.25 - r * 1.7), at(s - r, y, 0.25), c, LAYER.stucco)
    }
  }
  by(-1, true)
  box(-0.72, 0, 1.75, [0.5, 0.42, 0.28], hex(0x7d2f28), LAYER.stucco)
  by(0)
  box(side - 0.12, 1.5, 0.2, [0.24, 0.04, 1.2], WOOD, LAYER.planks)
  for (let i = 0; i < 9; i++) box(side - 0.12, 1.54, -0.3 + i * 0.075, [0.16, 0.2 + (i % 3) * 0.03, 0.055], shade(hex([0x9c4a3c, 0x274a66, 0xc79a45, 0x3d5a3c][i % 4]), 0.8), LAYER.stucco)
  by(0, true)
  // The picture over the bed.
  if (decor.print === 'printOld') {
    box(-side + 0.02, 1.35, 0.7, [0.03, 0.6, 0.85], DARK)
    box(-side + 0.035, 1.39, 0.7, [0.03, 0.52, 0.77], hex(colourOf(decor, 'print')))
    box(-side + 0.05, 1.39, 0.7, [0.03, 0.2, 0.77], hex(0x5c6b52))
    box(-side + 0.055, 1.59, 0.7, [0.03, 0.12, 0.5], hex(0x6d6a60))
  } else if (isPicture(decor.print)) {
    box(-side + 0.02, 1.2, 0.7, [0.04, 0.86, 1.1], DARK, LAYER.planks)
    box(-side + 0.035, 1.23, 0.7, [0.04, 0.8, 1.04], hex(colourOf(decor, 'print')), LAYER.stucco)
  } else if (decor.print) {
    box(-side + 0.02, 1.22, 0.7, [0.04, 1.0, 0.8], WOOD, LAYER.planks)
    box(-side + 0.035, 1.27, 0.7, [0.04, 0.9, 0.7], hex(colourOf(decor, 'print')), LAYER.stucco)
    // Layers of pointed petals round a pale heart, on a stalk with long leaves.
    const flat = (a: Pt, b: Pt, c: Pt, x: number, colour: Rgb) => { const p = ([t, y]: Pt) => at(-side + 0.056 + x, 1.7 + y, 0.7 + t); m.face(p(a), p(b), p(c), colour); m.face(p(c), p(b), p(a), colour) }
    const leaf = (from: Pt, a: number, long: number, wide: number, x: number, colour: Rgb) => {
      const tip: Pt = [from[0] + Math.sin(a) * long, from[1] + Math.cos(a) * long], mid = (k: number): Pt => [from[0] + Math.sin(a) * long * 0.55 + Math.cos(a) * wide * k, from[1] + Math.cos(a) * long * 0.55 - Math.sin(a) * wide * k]
      flat(from, mid(1), tip, x, colour); flat(from, tip, mid(-1), x, shade(colour, 0.85))
    }
    flat([-0.012, -0.4], [0.012, -0.4], [0, -0.05], 0, hex(0x5a6b3a))
    for (const [y, a] of [[-0.34, -0.9], [-0.3, 0.95], [-0.24, -0.7], [-0.2, 0.75]]) leaf([0, y], a, 0.24, 0.035, 0.001, hex(0x5f7d4f))
    for (let i = 0; i < 9; i++) leaf([0, -0.08], (i - 4) * 0.36, 0.36 - Math.abs(i - 4) * 0.012, 0.045, 0.002 + (i % 2) * 0.001, hex(i % 2 ? 0xc65d78 : 0xb04562))
    for (let i = 0; i < 7; i++) leaf([0, -0.07], (i - 3) * 0.32, 0.27, 0.042, 0.004 + (i % 2) * 0.001, hex(i % 2 ? 0xe59aa8 : 0xd87d90))
    for (let i = 0; i < 7; i++) leaf([0, -0.06], (i - 3) * 0.2, 0.19, 0.03, 0.006 + (i % 2) * 0.001, hex(i % 2 ? 0xf3e3d8 : 0xe9cfc4))
  }
  by(0)
  // Spekboom on the windowsill: thick red stems and small round leaves.
  if (decor.plant) {
    const [s, y, t] = [0.72, sill, front - 0.04]
    m.column(at(s, y, t), 0.07, 0.095, 0.15, hex(0xb5623a), 14, false, LAYER.stucco)
    m.column(at(s, y + 0.13, t), 0.09, 0.09, 0.004, hex(0x3a2a1f), 14, true)
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, out = 0.05 + (i % 3) * 0.05, high = 0.36 - out * 0.9 + (i % 2) * 0.05
      for (let k = 0; k <= 7; k++) {
        const f = k / 7, x = s + Math.cos(a) * out * f, z = t + Math.sin(a) * out * f * 0.6, h = y + 0.13 + high * f, p = at(x, h, z)
        if (k < 7) tube(m, [[p[0], p[1], p[2], 0.006, 0.006], [p[0], p[1] + high / 6, p[2], 0.005, 0.005]], hex(0x7a3b30), LAYER.plain, 5)
        if (k > 1) for (const j of [0, 1, 2]) {
          const b = a + k * 1.3 + j * 2.1, q = at(x + Math.cos(b) * 0.022, h + j * 0.008, z + Math.sin(b) * 0.022), w = 0.015
          tube(m, [[q[0], q[1] - 0.008, q[2], 0.002, 0.002], [q[0], q[1], q[2], w, w], [q[0], q[1] + 0.009, q[2], 0.002, 0.002]], shade(hex(colourOf(decor, 'plant')), 0.8 + 0.12 * ((i + k + j) % 4)), LAYER.plain, 6)
        }
      }
    }
  }
  by(-1, true)
  if (decor.lamp) {
    m.column(at(-0.93, 0, 1.3), 0.14, 0.13, 0.03, DARK, 18, true, LAYER.metal)
    m.column(at(-0.93, 0.03, 1.3), 0.012, 0.012, 1.33, DARK, 8, false, LAYER.metal)
    m.column(at(-0.93, 1.3, 1.3), 0.19, 0.12, 0.26, hex(colourOf(decor, 'lamp')), 20, false, LAYER.glow)
  }
  by(0)
  if (decor.lights) for (let i = 0; i <= 22; i++) {
    const f = i / 22, sag = 0.07 * Math.sin(f * Math.PI * 4) ** 2, p = at(l - 0.5 + (r - l + 1) * f, head + 0.17 - sag, front - 0.16)
    tube(m, [[p[0], p[1] - 0.02, p[2], 0.003, 0.003], [p[0], p[1], p[2], 0.014, 0.014], [p[0], p[1] + 0.018, p[2], 0.003, 0.003]], hex(colourOf(decor, 'lights')), LAYER.glow, 7)
    if (i < 22) { const g = (i + 1) / 22, q = at(l - 0.5 + (r - l + 1) * g, head + 0.19 - 0.07 * Math.sin(g * Math.PI * 4) ** 2, front - 0.16); m.quad([p[0], p[1] + 0.017, p[2]], q, [q[0], q[1] + 0.005, q[2]], [p[0], p[1] + 0.022, p[2]], DARK); m.quad(q, [p[0], p[1] + 0.017, p[2]], [p[0], p[1] + 0.022, p[2]], [q[0], q[1] + 0.005, q[2]], DARK) }
  }
  // Armchair turned towards the room, on four short legs.
  const seat: Pt = home ? [1.55, 0.4] : [0.42, 1.0]
  if (decor.chair) {
    const C = hex(colourOf(decor, 'chair')), a = 0.5, right: Pt = [axis[0] * Math.cos(a) + out[0] * Math.sin(a), axis[1] * Math.cos(a) + out[1] * Math.sin(a)]
    const part = (s: number, y: number, t: number, size: V3, colour: Rgb, layer: number = LAYER.stucco) => m.box(at(seat[0] + s * Math.cos(a) - t * Math.sin(a), y, seat[1] + s * Math.sin(a) + t * Math.cos(a)), right, size, colour, 'fblrtu', layer)
    for (const s of [-1, 1]) for (const t of [-1, 1]) part(s * 0.28, 0, t * 0.26, [0.04, 0.14, 0.04], WOOD, LAYER.planks)
    part(0, 0.14, 0, [0.68, 0.16, 0.64], shade(C, 0.8))
    part(0, 0.3, -0.05, [0.48, 0.13, 0.54], C)
    part(0, 0.41, -0.05, [0.44, 0.03, 0.5], shade(C, 1.08))
    part(0, 0.28, 0.27, [0.6, 0.52, 0.13], C)
    part(0, 0.42, 0.2, [0.44, 0.34, 0.08], shade(C, 1.08))
    for (const s of [-1, 1]) { part(s * 0.3, 0.28, -0.02, [0.1, 0.26, 0.6], shade(C, 0.92)); part(s * 0.3, 0.54, -0.02, [0.12, 0.03, 0.62], WOOD, LAYER.planks) }
  }
  // Two hot plates and a pot on a small cupboard against the right wall.
  if (decor.cooker) {
    const s = side - 0.27, t = 0.35, STEEL = hex(0xb4b8bb)
    box(s, 0, t, [0.5, 0.72, 0.62], shade(WOOD, 0.95), LAYER.planks)
    for (const k of [-1, 1]) { box(s - 0.255, 0.06, t + k * 0.15, [0.012, 0.6, 0.28], WOOD, LAYER.planks); box(s - 0.27, 0.4, t + k * 0.03, [0.02, 0.09, 0.015], STEEL, LAYER.metal) }
    box(s, 0.72, t, [0.34, 0.09, 0.54], hex(colourOf(decor, 'cooker')), LAYER.gloss)
    for (const k of [-1, 1]) { m.column(at(s, 0.81, t + k * 0.13), 0.1, 0.1, 0.012, DARK, 20, true, LAYER.metal); m.column(at(s - 0.175, 0.765, t + k * 0.13), 0.018, 0.018, 0.012, DARK, 10, true) }
    m.column(at(s, 0.822, t + 0.13), 0.1, 0.105, 0.15, STEEL, 22, true, LAYER.metal)
    m.column(at(s, 0.972, t + 0.13), 0.018, 0.012, 0.025, DARK, 10, true)
    for (const k of [-1, 1]) box(s, 0.93, t + 0.13 + k * 0.125, [0.05, 0.015, 0.04], DARK)
  }
  if (home) bigger()
  /** What only fits from the flat upwards. The camera stands at the back, so it all faces that way or the window. */
  function bigger() {
    const STEEL = hex(0xb4b8bb), k = side - 0.3
    // A kitchen along the right wall: cupboards, a worktop, a sink and two shelves.
    box(k, 0, back + 1.15, [0.58, 0.86, 2.1], hex(0xd9d3c3), LAYER.plain)
    box(k - 0.01, 0.86, back + 1.15, [0.62, 0.04, 2.14], shade(WOOD, 1.15), LAYER.planks)
    for (let i = 0; i < 4; i++) { box(k - 0.295, 0.08, back + 0.37 + i * 0.52, [0.012, 0.74, 0.48], hex(0x47604f), LAYER.plain); box(k - 0.31, 0.7, back + 0.37 + i * 0.52, [0.02, 0.02, 0.16], STEEL, LAYER.metal) }
    box(k, 0.89, back + 1.5, [0.4, 0.015, 0.5], STEEL, LAYER.metal)
    m.column(at(k + 0.2, 0.9, back + 1.5), 0.015, 0.015, 0.26, STEEL, 8, true, LAYER.metal)
    box(k + 0.1, 1.14, back + 1.5, [0.2, 0.02, 0.02], STEEL, LAYER.metal)
    box(k, 0.9, back + 0.6, [0.5, 0.02, 0.56], DARK, LAYER.gloss)
    box(side - 0.13, 1.5, back + 1.15, [0.24, 0.03, 1.9], WOOD, LAYER.planks)
    for (let i = 0; i < 9; i++) m.column(at(side - 0.13, 1.53, back + 0.35 + i * 0.2), 0.045, 0.05, 0.1 + (i % 3) * 0.05, hex([0xc4472f, 0xe4dfd2, 0x3f7f86, 0xd9a441][i % 4]), 10, true, LAYER.gloss)
    if (decor.sofa) {
      const C = hex(colourOf(decor, 'sofa')), s = -0.5, t = front - 0.72
      for (const a of [-0.95, 0.95]) for (const b of [-0.3, 0.3]) box(s + a, 0, t + b, [0.05, 0.13, 0.05], WOOD, LAYER.planks)
      box(s, 0.13, t, [2.1, 0.2, 0.84], shade(C, 0.75), LAYER.stucco)
      for (const a of [-0.6, 0, 0.6]) { box(s + a, 0.33, t - 0.06, [0.585, 0.13, 0.66], C, LAYER.stucco); box(s + a, 0.45, t - 0.06, [0.54, 0.025, 0.61], shade(C, 1.08), LAYER.stucco); box(s + a, 0.44, t + 0.22, [0.575, 0.38, 0.16], shade(C, 1.04), LAYER.stucco) }
      box(s, 0.3, t + 0.35, [2.1, 0.5, 0.14], shade(C, 0.85), LAYER.stucco)
      for (const a of [-1, 1]) box(s + a * 0.98, 0.28, t, [0.16, 0.34, 0.84], shade(C, 0.9), LAYER.stucco)
      box(s - 0.68, 0.47, t + 0.04, [0.38, 0.34, 0.12], hex(0xa94f2c), LAYER.stucco)
      box(s + 0.7, 0.47, t + 0.05, [0.36, 0.32, 0.12], hex(0xe4dfd2), LAYER.stucco)
    }
    if (decor.dining) {
      const W = hex(colourOf(decor, 'dining')), s = home === 2 ? 2.1 : 1.45, t = -0.75
      box(s, 0.71, t, [1.3, 0.045, 0.78], W, LAYER.planks)
      for (const a of [-0.57, 0.57]) for (const b of [-0.31, 0.31]) box(s + a, 0, t + b, [0.06, 0.71, 0.06], shade(W, 0.75), LAYER.planks)
      for (const [a, b, d] of [[-0.32, 0.6, 1], [0.32, 0.6, 1], [-0.32, -0.6, -1], [0.32, -0.6, -1]]) {
        box(s + a, 0.42, t + b, [0.4, 0.035, 0.38], shade(W, 0.92), LAYER.planks)
        for (const u of [-0.17, 0.17]) { box(s + a + u, 0, t + b - d * 0.16, [0.035, 0.42, 0.035], shade(W, 0.7), LAYER.planks); box(s + a + u, 0, t + b + d * 0.17, [0.035, 0.86, 0.035], shade(W, 0.7), LAYER.planks) }
        for (const y of [0.6, 0.76]) box(s + a, y, t + b + d * 0.17, [0.36, 0.07, 0.02], shade(W, 0.9), LAYER.planks)
      }
      // A bowl of naartjies.
      m.column(at(s, 0.755, t), 0.07, 0.15, 0.07, hex(0x3f7f86), 18, false, LAYER.gloss)
      for (let i = 0; i < 6; i++) { const a = i * 1.05, p = at(s + Math.cos(a) * 0.075, 0.82, t + Math.sin(a) * 0.075); tube(m, [[p[0], p[1] - 0.035, p[2], 0.012, 0.012], [p[0], p[1], p[2], 0.04, 0.04], [p[0], p[1] + 0.03, p[2], 0.014, 0.014]], hex(0xe58a1f), LAYER.gloss, 8) }
    }
    if (decor.shelf) {
      const W = hex(colourOf(decor, 'shelf')), s = -side + 0.17, t = home === 2 ? -0.5 : -0.75
      for (const b of [-0.6, 0.6]) box(s, 0, t + b, [0.3, 2.1, 0.04], W, LAYER.planks)
      box(s - 0.14, 0, t, [0.02, 2.1, 1.2], shade(W, 0.6), LAYER.planks)
      for (let row = 0; row < 6; row++) {
        box(s, 0.06 + row * 0.4, t, [0.3, 0.03, 1.2], W, LAYER.planks)
        if (row < 5) for (let i = 0; i < 17; i++) if ((i * 7 + row * 5) % 11 > 1) box(s + 0.02, 0.09 + row * 0.4, t - 0.53 + i * 0.066, [0.2, 0.22 + ((i * 3 + row) % 4) * 0.025, 0.05], shade(hex([0x9c4a3c, 0x274a66, 0xc79a45, 0x3d5a3c, 0xd8cdb4, 0x6b5a80][(i * 5 + row) % 6]), 0.75 + (i % 3) * 0.12), LAYER.stucco)
      }
    }
    if (decor.jungle) {
      const s = 1.0, t = front - 0.5, G = hex(colourOf(decor, 'jungle'))
      m.column(at(s, 0, t), 0.17, 0.22, 0.36, hex(0xe4dfd2), 20, false, LAYER.stucco)
      m.column(at(s, 0.33, t), 0.21, 0.21, 0.005, hex(0x3a2a1f), 20, true)
      for (let i = 0; i < 13; i++) {
        const a = i * 2.4, reach = 0.18 + (i % 4) * 0.09, high = 0.75 + ((i * 5) % 7) * 0.13, big = 0.17 + (i % 3) * 0.035
        const foot = at(s, 0.33, t), tip = at(s + Math.cos(a) * reach, high, t + Math.sin(a) * reach)
        tube(m, [[...foot, 0.012, 0.012], [(foot[0] + tip[0]) / 2, foot[1] + (tip[1] - foot[1]) * 0.6, (foot[2] + tip[2]) / 2, 0.01, 0.01], [...tip, 0.007, 0.007]], shade(G, 0.8), LAYER.plain, 6)
        // A heart-shaped leaf, tilted down and out, cut on both sides.
        const edge = [[0, 0.12], [0.75, -0.12], [1, 0.3], [0.62, 0.42], [0.95, 0.62], [0.55, 0.78], [0.6, 1.02], [0, 1.35]]
        const leaf = (u: number, v: number): V3 => at(s + Math.cos(a) * (reach + v * big) - Math.sin(a) * u * big, high - v * v * big * 0.45 + Math.abs(u) * 0.02, t + Math.sin(a) * (reach + v * big) + Math.cos(a) * u * big)
        for (const k of [-1, 1]) for (let j = 1; j < edge.length; j++) { const p = leaf(0, 0.12), q = leaf(edge[j - 1][0] * k, edge[j - 1][1]), w = leaf(edge[j][0] * k, edge[j][1]), c = shade(G, 0.85 + (i % 4) * 0.12); m.face(p, q, w, c); m.face(p, w, q, c) }
      }
    }
    if (decor.scope && home === 2) {
      const s = 2.05, t = front - 0.95, B = hex(colourOf(decor, 'scope')), top = at(s, 1.18, t)
      for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, p = at(s + Math.cos(a) * 0.36, 0, t + Math.sin(a) * 0.36); tube(m, [[...p, 0.014, 0.014], [...top, 0.018, 0.018]], WOOD, LAYER.planks, 7) }
      const line = (u: number): V3 => at(s - u * 0.25, 1.24 + u * 0.22, t + u), tubes: [number, number, number][] = [[-0.42, -0.2, 0.024], [-0.2, 0.12, 0.036], [0.12, 0.5, 0.05]]
      for (const [a, b, w] of tubes) tube(m, [[...line(a), w, w], [...line(b), w, w]], B, LAYER.metal, 14)
      for (const u of [-0.42, -0.2, 0.12, 0.5]) tube(m, [[...line(u - 0.012), 0.056, 0.056], [...line(u + 0.012), 0.056, 0.056]], shade(B, 0.7), LAYER.metal, 14)
    }
  }
  by(0)
  const middle = at(-0.05, home === 2 ? 1.35 : 1.5, front), a = -gapS, b = gapT
  const stand = ([s, t]: Pt, [es, et]: Pt, look: number): Stand => {
    const x = es - s, z = et - t, far = Math.hypot(x, z)
    return { at: at(s, 0.02, t), face: [(axis[0] * x + out[0] * z) / far, (axis[1] * x + out[1] * z) / far], eye: at(es, 1.35, et), look: at(s, look, t) }
  }
  /** Corners of a gallery picture, from the bottom left as you face it. */
  const frame = [[-0.46, 1.285], [0.46, 1.285], [0.46, 1.975], [-0.46, 1.975]].map(([t, y]) => at(-side + 0.06, y, 0.7 + gapT + t))
  return {
    geometry: m.build(), frame, eye: at(home ? 0.35 : 0.75, home ? 1.5 : 1.3, back + 0.25), look: middle, lamp: at(0.2, HIGH - 0.45, -0.2),
    spots: {
      bed: at(-1.4 + a, 0.7, 0.7 + b), walls: at(-1.3 + a, 1.5, front), rug: at(0.05, 0.1, 0.6), print: at(-side, 1.5, 0.7 + b), plant: at(0.7, sill + 0.2, front), lamp: at(-0.9 + a, 1.15, 1.35 + b), chair: at(seat[0], 0.6, seat[1]), cooker: at(side - 0.3, 0.85, 0.4), lights: at(0.05, 2.35, front), music: at(1.1 - a, 0.9, 1.55 + b),
      sofa: at(-0.5, 0.6, front - 0.7), dining: at(home === 2 ? 2.0 : 1.4, 0.7, -0.5), shelf: at(-side, 1.0, -0.4), jungle: at(1.0, 0.9, front - 0.5), scope: at(1.9, 1.1, front - 0.9),
    },
    stand: stand([-0.2, 0.35], [0.85, -1.9], 0.95),
    tall: stand([-0.55, 0.6], [1.95, -1.9], 0.9),
  }
}

const colourOf = (decor: Decor, slot: RoomSlot) => (thing(decor[slot] ?? '') as Piece | undefined)?.colour ?? 0xffffff
