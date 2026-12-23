/** The player's rented room: a real window with the real mountain behind it, set above the rooftops. */
import type { BufferGeometry } from 'three'
import type { City } from '../city/data'
import { Mesher, hex, shade } from '../city/mesher'
import type { Rgb, V3 } from '../city/mesher'
import { LAYER } from '../city/surfaces'
import type { Pt } from '../shared/geometry'

/** Compass bearing of the window, towards Table Mountain. */
const BEARING = (205 * Math.PI) / 180
const WIDE = 4.4, DEEP = 4.2, HIGH = 2.95

export function buildRoom(city: City, near: Pt): { geometry: BufferGeometry; eye: V3; look: V3; lamp: V3 } {
  const m = new Mesher(), out: Pt = [Math.sin(BEARING), -Math.cos(BEARING)], axis: Pt = [-out[1], out[0]]
  // High enough that no roof between here and the mountain blocks the view.
  const tall = Math.max(...city.near.filter((b) => Math.hypot(b.ring[0][0] - near[0], b.ring[0][1] - near[1]) < 60).map((b) => b.base + b.height))
  const floor = tall + 7
  /** Metres right of the middle, up from the floor, and towards the window. */
  const at = (s: number, y: number, t: number): V3 => [near[0] + axis[0] * s + out[0] * t, floor + y, near[1] + axis[1] * s + out[1] * t]
  const box = (s: number, y: number, t: number, size: V3, colour: Rgb, layer: number = LAYER.plain) => m.box(at(s, y, t), axis, size, colour, 'fblrtu', layer)
  const WALL = hex(0xc9bfa8), WHITE = hex(0xe4dfd2), WOOD = hex(0x7a5638), DARK = hex(0x2c2a28)
  const back = -DEEP / 2, front = DEEP / 2, side = WIDE / 2
  box(0, -0.2, 0, [WIDE + 0.4, 0.2, DEEP + 0.4], hex(0x9a7350), LAYER.planks)
  box(0, HIGH, 0, [WIDE + 0.4, 0.2, DEEP + 0.4], shade(WHITE, 0.6), LAYER.stucco)
  for (const k of [-1, 1]) box(k * (side + 0.1), 0, 0, [0.2, HIGH, DEEP + 0.4], shade(WALL, k > 0 ? 0.6 : 0.72), LAYER.plaster)
  box(0, 0, back - 0.1, [WIDE, HIGH, 0.2], shade(WALL, 0.55), LAYER.plaster)
  // Window wall, built round a wide opening.
  const [l, r, sill, head] = [-0.95, 1.05, 0.95, 2.6], wall = shade(WALL, 0.5)
  box((-side + l) / 2, 0, front + 0.1, [l + side, HIGH, 0.2], wall, LAYER.plaster)
  box((side + r) / 2, 0, front + 0.1, [side - r, HIGH, 0.2], wall, LAYER.plaster)
  box((l + r) / 2, 0, front + 0.1, [r - l, sill, 0.2], wall, LAYER.plaster)
  box((l + r) / 2, head, front + 0.1, [r - l, HIGH - head, 0.2], wall, LAYER.plaster)
  box((l + r) / 2, sill - 0.05, front - 0.02, [r - l + 0.2, 0.05, 0.3], WHITE, LAYER.stucco)
  for (const x of [l + 0.03, (l + r) / 2, r - 0.03]) box(x, sill, front + 0.08, [0.06, head - sill, 0.06], WHITE)
  for (const y of [sill, 1.72, head - 0.06]) box((l + r) / 2, y, front + 0.08, [r - l, 0.06, 0.06], WHITE)
  // Curtains on a rail.
  box((l + r) / 2, head + 0.13, front - 0.08, [r - l + 1.1, 0.03, 0.03], DARK, LAYER.metal)
  for (const k of [-1, 1]) for (let i = 0; i < 5; i++) box((k < 0 ? l - 0.08 : r + 0.08) + k * i * 0.085, 0.75, front - 0.1 + (i % 2) * 0.04, [0.09, 1.98, 0.05], shade(hex(0xa8552f), i % 2 ? 0.62 : 0.85), LAYER.stucco)
  // Bed along the left wall.
  box(-1.62, 0.12, 0.75, [1.05, 0.2, 2.1], WOOD, LAYER.planks)
  box(-1.62, 0.32, 0.75, [1.0, 0.2, 2.05], WHITE, LAYER.stucco)
  box(-1.61, 0.44, 0.42, [1.08, 0.13, 1.42], hex(0x2f5f7a), LAYER.stucco)
  box(-1.61, 0.572, -0.05, [1.085, 0.012, 0.3], hex(0xd9a441), LAYER.stucco)
  box(-1.62, 0.52, 1.48, [0.7, 0.14, 0.42], shade(WHITE, 0.95), LAYER.stucco)
  // Table under the window with a kettle, a mug and a radio, and a stool.
  box(1.45, 0.72, 1.55, [1.2, 0.05, 0.75], WOOD, LAYER.planks)
  for (const x of [0.9, 2.0]) for (const z of [1.25, 1.86]) box(x, 0, z, [0.05, 0.72, 0.05], shade(WOOD, 0.7), LAYER.planks)
  m.column(at(1.8, 0.77, 1.6), 0.1, 0.075, 0.2, hex(0xb4b8bb), 12, true, LAYER.metal)
  m.column(at(1.8, 0.97, 1.6), 0.03, 0.02, 0.03, DARK, 8, true)
  m.column(at(1.42, 0.77, 1.42), 0.04, 0.045, 0.09, hex(0xc4472f), 12, true, LAYER.gloss)
  box(1.12, 0.77, 1.65, [0.34, 0.2, 0.1], hex(0x35424c), LAYER.gloss)
  m.column(at(1.2, 0, 0.75), 0.13, 0.13, 0.46, shade(WOOD, 0.85), 12, true, LAYER.planks)
  // Rug, travel bag, a shelf of books, and a print of the mountain.
  box(0.1, 0, 0.2, [1.7, 0.015, 1.2], hex(0x7a2e2b), LAYER.stucco)
  box(0.1, 0.015, 0.2, [1.4, 0.004, 0.9], hex(0xb98a55), LAYER.stucco)
  box(-0.72, 0, 1.75, [0.5, 0.42, 0.28], hex(0x7d2f28), LAYER.stucco)
  box(side - 0.12, 1.5, 0.2, [0.24, 0.04, 1.2], WOOD, LAYER.planks)
  for (let i = 0; i < 9; i++) box(side - 0.12, 1.54, -0.3 + i * 0.075, [0.16, 0.2 + (i % 3) * 0.03, 0.055], shade(hex([0x9c4a3c, 0x274a66, 0xc79a45, 0x3d5a3c][i % 4]), 0.8), LAYER.stucco)
  box(-side + 0.02, 1.35, 0.7, [0.03, 0.6, 0.85], DARK)
  box(-side + 0.035, 1.39, 0.7, [0.03, 0.52, 0.77], hex(0x8fb4c8))
  box(-side + 0.05, 1.39, 0.7, [0.03, 0.2, 0.77], hex(0x5c6b52))
  box(-side + 0.055, 1.59, 0.7, [0.03, 0.12, 0.5], hex(0x6d6a60))
  return { geometry: m.build(), eye: at(0.75, 1.3, back + 0.25), look: at(-0.05, 1.5, front), lamp: at(0.2, HIGH - 0.45, -0.2) }
}
