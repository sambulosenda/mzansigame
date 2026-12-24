/** Where the taxi to the other part of the city stands at the kerb, how it pulls out into its lane, and how it pulls in again. */
import { distance } from '../shared/geometry'
import type { Pt, Ring } from '../shared/geometry'
import { ahead } from './route'
import type { Lane } from './route'

/** `left` of the lane and `on` past the sign is where it stands. It drives in from `from` metres back, and is gone after `to`. */
type Stand = { left: number; on: number; from: number; to: number }
/** Between the parked cars at Long and Castle. The way in starts just past the robot before it. */
export const TOWN: Stand = { left: 2.8, on: 2, from: 50, to: 95 }
/** Beside the car park at Sea Point, just short of the robot. */
export const SEA: Stand = { left: 2.2, on: 0, from: 110, to: 120 }

export type Bay = Stand & { lane: Lane; /** Metres along the lane. */ d: number }
export function bayAt(lane: Lane, sign: Pt, stand: Stand): Bay {
  let best = Infinity, at = 0
  for (let d = 0; d < lane.path.length; d += 0.5) { const p = lane.path.sample(d), gap = distance([p.x, p.z], sign); if (gap < best) { best = gap; at = d } }
  return { ...stand, lane, d: at + stand.on }
}

/** How far past the bay `d` is, less than nothing before it. */
export const past = ({ lane, d: at }: Bay, d: number) => { const gap = ahead(lane, at, d); return gap > lane.path.length / 2 ? gap - lane.path.length : gap }
const ease = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k) }
/** Metres left of the lane, coming in and going out. */
export const swing = (bay: Bay, d: number) => { const by = past(bay, d); return bay.left * (by < 0 ? ease(-12.5, -2.5, by) : 1 - ease(2.5, 14, by)) }

/** The ground under the taxi while it stands there. */
export function underTaxi(bay: Bay): Ring {
  const { x, z, dx, dz } = bay.lane.path.sample(bay.d), mx = x + dz * bay.left, mz = z - dx * bay.left
  return [[-2.7, -0.92], [2.7, -0.92], [2.7, 0.92], [-2.7, 0.92]].map(([a, b]): Pt => [mx + dx * a - dz * b, mz + dz * a + dx * b])
}
