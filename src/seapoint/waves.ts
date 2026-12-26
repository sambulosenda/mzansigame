/** The same waves as the water's own shader in `sea.ts`, worked out for one spot: how high it stands there and which way it pulls. */
import { WIND } from '../city/daylight'
import { nearestOnSegment } from '../shared/geometry'
import type { Pt } from '../shared/geometry'

const fract = (v: number) => v - Math.floor(v)
const hash = (x: number, y: number) => { let a = fract(x * 0.1031), b = fract(y * 0.1031), c = a; const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fract((a + b) * c) }
const noise = (x: number, y: number) => {
  const i = Math.floor(x), k = Math.floor(y), u = x - i, v = y - k, fu = u * u * (3 - 2 * u), fv = v * v * (3 - 2 * v)
  const a = hash(i, k), b = hash(i + 1, k), c = hash(i, k + 1), d = hash(i + 1, k + 1)
  return (a + (b - a) * fu) * (1 - fv) + (c + (d - c) * fu) * fv
}
const smooth = (a: number, b: number, v: number) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k) }

/** A line of swell rolling in, from 0 to 1. */
function roller(x: number, z: number, away: number, time: number) {
  const k = away / 34 + time * 0.105 + (noise(x * 0.011, z * 0.011) - 0.5) * 1.7, c = 0.5 + 0.5 * Math.cos(6.2832 * k + 0.6 * Math.sin(6.2832 * k))
  return c ** 5 * smooth(0.35, 0.62, noise(Math.floor(k + 0.5) * 3.7, (x * 0.63 - z * 0.777) * 0.013))
}

/** Metres a second that a wave pushes towards the beach as it comes in, and pulls as it runs back. */
const PUSH = 1.9, PULL = 0.75
export function waterAt({ wall, bedAt }: { wall: Pt[]; bedAt: (x: number, z: number) => number }, x: number, z: number, time: number): readonly [number, number, number] | null {
  const depth = -bedAt(x, z)
  if (depth < -0.6) return null
  let away = Infinity, nx = 0, nz = 0
  for (let i = 1; i < wall.length; i++) { const q = nearestOnSegment([x, z], wall[i - 1], wall[i]), d = Math.hypot(x - q[0], z - q[1]); if (d < away) { away = d; nx = (q[0] - x) / (d || 1); nz = (q[1] - z) / (d || 1) } }
  const wind = WIND.strength.value, open = smooth(0.2, 3.5, depth), surf = (d: number) => smooth(8, 30, d) * (1 - smooth(70, 125, d)), crest = roller(x, z, away, time) * surf(away)
  const swell = 0.3 * Math.sin(x * 0.0697 + z * 0.0565 - time * 0.95) + 0.17 * Math.sin(x * 0.136 + z * 0.055 - time * 1.3 + 1) + 0.1 * Math.sin(x * 0.09 + z * 0.22 - time * 1.7)
  const high = swell * open * (0.8 + 0.6 * wind) + crest * 0.65 * open + 0.09 * Math.sin(time * 0.5 + x * 0.02) * (1 - open)
  // The wash runs up the sand and back, and each breaker gives a shove of its own.
  const wash = Math.cos(time * 0.5 + x * 0.02) * 0.35, back = roller(x, z, away + 9, time) * surf(away + 9), flow = wash + (crest + back * 0.6) * PUSH - (roller(x, z, away - 9, time) * surf(Math.max(0, away - 9))) * PULL
  return [high, nx * flow, nz * flow]
}
