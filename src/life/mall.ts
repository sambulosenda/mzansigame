/** The car-free part of Church Street, between Long and Burg, where First Thursdays happens. */
import type { Pt } from '../shared/geometry'

/** Along the mall away from Long Street, and across it. The coffee cart stands on the same lines. */
export const ALONG: Pt = [0.754, 0.657], ACROSS: Pt = [-0.657, 0.754]
const START: Pt = [-1.6, 17.2]
/** Metres down the mall from Long Street, and across from its middle. */
export const mallAt = (s: number, t: number): Pt => [START[0] + ALONG[0] * s + ACROSS[0] * t, START[1] + ALONG[1] * s + ACROSS[1] * t]
export const mallLine = ([x, z]: Pt) => ({ s: (x - START[0]) * ALONG[0] + (z - START[1]) * ALONG[1], t: (x - START[0]) * ACROSS[0] + (z - START[1]) * ACROSS[1] })

/** How far along each gallery hangs its pictures, and on which side. */
export const HANGS: { s: number; side: 1 | -1 }[] = [{ s: 12.4, side: 1 }, { s: 26, side: 1 }, { s: 42, side: -1 }, { s: 58, side: -1 }]
export const BRAAI = { s: 33.5, t: -3.1 }, BAND = { s: 50, t: 3.1 }

/** Where the wall is on one side. */
export function wallAt(solid: (x: number, y: number, z: number) => boolean, s: number, side: number) {
  let t = 3
  while (t < 7 && !solid(...at(s, t * side))) t += 0.05
  return t
}
const at = (s: number, t: number): [number, number, number] => { const [x, z] = mallAt(s, t); return [x, 0, z] }
/** Metres from the wall to the front of the boards the pictures hang on. */
export const BOARD = 0.4

export type Role = 'look' | 'talk' | 'queue' | 'listen' | 'play' | 'cook' | 'stroll'
export type Guest = { role: Role; s: number; t: number; /** The way they face. */ ds: number; dt: number; /** Comes when the street is this full, from 0 to 1. */ from: number }

/** Everyone who comes out for the night. `walls` holds the wall beside each gallery. */
export function guests(walls: number[], few: boolean): Guest[] {
  const out: Guest[] = []
  const add = (role: Role, s: number, t: number, atS: number, atT: number) => {
    const d = Math.hypot(atS - s, atT - t) || 1, n = out.length
    out.push({ role, s, t, ds: (atS - s) / d, dt: (atT - t) / d, from: role === 'play' || role === 'cook' ? 0 : ((n * 7) % 19) / 20 })
  }
  const pair = (s: number, t: number) => { add('talk', s - 0.42, t, s + 1, t + 0.25); add('talk', s + 0.42, t + 0.12, s - 1, t - 0.1) }
  HANGS.forEach(({ s, side }, i) => {
    const front = (walls[i] - BOARD) * side
    add('look', s - 1.35, front - 2.05 * side, s - 0.9, front)
    if (!few || i % 2) add('look', s + 1.5, front - 2.3 * side, s + 0.8, front)
    if (!few || i < 2) pair(s + 3.4, front - 1.7 * side)
  })
  add('cook', BRAAI.s, BRAAI.t - 0.75, BRAAI.s, BRAAI.t + 1)
  add('queue', BRAAI.s - 1.3, BRAAI.t + 1.45, BRAAI.s - 0.4, BRAAI.t)
  if (!few) add('queue', BRAAI.s - 2.1, BRAAI.t + 1.6, BRAAI.s - 0.6, BRAAI.t + 0.9)
  add('play', BAND.s - 0.75, BAND.t + 0.35, BAND.s - 0.75, BAND.t - 3)
  add('play', BAND.s + 0.95, BAND.t + 0.3, BAND.s + 0.6, BAND.t - 3)
  // A half circle round the band, with a gap for the player.
  for (const a of few ? [-66, -34, 34, 66] : [-74, -50, -27, 27, 48, 72]) { const k = (a * Math.PI) / 180, far = 3 + (Math.abs(a) % 3) * 0.2; add('listen', BAND.s + Math.sin(k) * far, BAND.t - Math.cos(k) * far, BAND.s, BAND.t) }
  pair(20.8, 2.9)
  if (!few) { pair(8.5, -2.9); pair(50.5, -3); pair(64, 1.6) }
  for (let i = 0; i < (few ? 4 : 8); i++) add('stroll', 6 + i * (few ? 15 : 7.4), -1.15 + ((i * 5) % 8) * 0.2, i % 2 ? 99 : -99, 0)
  return out
}
