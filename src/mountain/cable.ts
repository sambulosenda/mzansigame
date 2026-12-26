/** The cableway's own line: two ropes from the lower station to the upper one, with a car on each. When one goes up the other comes down. */
import type { V3 } from '../city/mesher'

/** Where the ropes leave the lower station and where they end, from the map: a kilometre apart and seven hundred metres higher. */
export const FOOT_STATION: V3 = [-1445.6, 367, 2842], TOP_STATION: V3 = [-1455.3, 1067, 3824]
/** Metres from the middle to each rope. */
const APART = 4.6
/** Metres the rope hangs down halfway. */
const SAG = 34
/** The cabin's floor hangs this far under the rope. */
export const HANG = 7.6

const long = Math.hypot(TOP_STATION[0] - FOOT_STATION[0], TOP_STATION[2] - FOOT_STATION[2])
/** The way up, level. */
export const WAY: [number, number] = [(TOP_STATION[0] - FOOT_STATION[0]) / long, (TOP_STATION[2] - FOOT_STATION[2]) / long]
/** A point on a rope. `t` runs from 0 at the bottom to 1 at the top, and `side` is -1 or 1. */
export function ropeAt(t: number, side: number): V3 {
  const [a, b] = [FOOT_STATION, TOP_STATION]
  return [a[0] + (b[0] - a[0]) * t - WAY[1] * APART * side, a[1] + (b[1] - a[1]) * t - SAG * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t + WAY[0] * APART * side]
}

/** Seconds a ride takes. The real one is over five minutes. */
export const RIDE = 80
/** How far along the rope after so many seconds: it eases out of one station and into the other. */
export function along(seconds: number, ride = RIDE) {
  const s = Math.min(1, Math.max(0, seconds / ride)), e = 0.12, v = 1 / (1 - e)
  return s < e ? (v * s * s) / (2 * e) : s > 1 - e ? 1 - (v * (1 - s) ** 2) / (2 * e) : v * (s - e / 2)
}
/** The floor turns once round on each ride, in radians. */
export const turned = (seconds: number, ride = RIDE) => along(seconds, ride) * Math.PI * 2
