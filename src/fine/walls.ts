/** What is screwed to blank walls on computers: air conditioners with their pipes, and drainpipes. */
import type { Face } from '../city/kit'
import { hex, shade } from '../city/mesher'
import { LAYER } from '../city/surfaces'

const CASE = hex(0xd9d7cd), DARK = hex(0x24272a), PIPE = hex(0xb9b6ab), RUST = hex(0x6d5a4a)
/** Always the same for the same place. */
const dice = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s) }

/** An outdoor unit on two brackets, `s` along the wall and `y` up it. */
function cooler(f: Face, s: number, y: number, old: number) {
  const body = shade(CASE, 0.72 + old * 0.3)
  f.block(s - 0.42, s + 0.42, y, y + 0.58, 0.12, 0.43, body, 'flrtu', LAYER.metal)
  // The fan behind its guard, as rings of flat pieces.
  const [cx, cy] = [s - 0.12, y + 0.29], ring = (r: number, o: number) => Array.from({ length: 9 }, (_, i) => f.at(cx + Math.cos((i / 8) * 6.283) * r, cy + Math.sin((i / 8) * 6.283) * r, o))
  const hub = f.at(cx, cy, 0.436), rim = ring(0.235, 0.436)
  for (let i = 1; i < 9; i++) f.m.face(hub, rim[i - 1], rim[i], DARK, LAYER.metal)
  f.block(cx - 0.05, cx + 0.05, cy - 0.05, cy + 0.05, 0.436, 0.446, body, 'f', LAYER.metal)
  for (const h of [-0.12, 0.12]) f.block(cx - 0.22, cx + 0.22, cy + h - 0.006, cy + h + 0.006, 0.436, 0.446, body, 'f', LAYER.metal)
  for (const k of [-0.32, 0.32]) f.block(s + k - 0.02, s + k + 0.02, y - 0.05, y, 0, 0.44, RUST, 'flru', LAYER.metal)
  // Its lagged pipe runs along and into the wall.
  f.block(s + 0.42, s + 0.62, y + 0.1, y + 0.15, 0.02, 0.07, PIPE, 'ftu', LAYER.metal)
  f.block(s + 0.57, s + 0.62, y + 0.1, y + 0.95, 0.02, 0.07, PIPE, 'flr', LAYER.metal)
  // Years of drips.
  f.panel(s - 0.05, s + 0.03, y - 1.3 - old, y - 0.05, 0.004, shade(RUST, 1.2), LAYER.stucco)
}

/** A stretch of side wall without a window. */
export function blankWall(f: Face, s0: number, s1: number, y0: number, y1: number, storeys: number) {
  const [x, , z] = f.at(s0, 0), high = (y1 - y0) / storeys, mid = (s0 + s1) / 2
  if (s1 - s0 < 1.5) return
  for (let k = 0; k < storeys; k++) if (high > 2.2 && dice(x + k * 3.1, z) < (k ? 0.4 : 0.12)) cooler(f, mid + (dice(z, x + k) - 0.5) * Math.max(0, s1 - s0 - 1.6), y0 + k * high + (k ? 0.5 : 2.3), dice(x, k + z))
}

/** Rainwater pipe from the gutter to the pavement, clipped to the wall. */
export function drainpipe(f: Face, s: number, y0: number, y1: number, colour: [number, number, number]) {
  const c = shade(colour, 0.7)
  f.block(s - 0.045, s + 0.045, y0, y1, 0.03, 0.12, c, 'flr', LAYER.metal)
  f.block(s - 0.12, s + 0.12, y1 - 0.22, y1, 0.02, 0.22, c, 'flru', LAYER.metal)
  for (let y = y0 + 1.1; y < y1 - 0.4; y += 2.6) f.block(s - 0.07, s + 0.07, y, y + 0.05, 0, 0.135, shade(c, 0.8), 'flr', LAYER.metal)
}
