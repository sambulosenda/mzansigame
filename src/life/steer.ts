/** Puts vehicles on the road where their lane is, and moves the player along with the one they are in. */
import type { Vector3 } from 'three'
import type { City } from '../city/data'
import { axlesOf } from '../city/loft'
import type { Axles } from '../city/loft'
import { ROAD } from '../city/streets'
import type { Unit } from '../city/vehicles'
import { input, player, useGame, view } from '../store'
import type { Lane } from './route'
import type { Taxi } from './taxis'

export const TAXI_AXLES = axlesOf('taxi')
/** Everything that drives in each lane, for a taxi that wants to join it. */
export const driving = new Map<Lane, Taxi[]>()
/** Traffic kept off the road while the taxi to the other part of the city is on it, because it doesn't know to brake for that one. */
export const cleared = new Set<Taxi>()
/** Metres under the road, where nobody sees them. */
const DEEP = 60

/** `left` is how far left of the lane the road is taken at each metre, for pulling in to the kerb. */
export function steer(u: Unit, lane: Lane, t: Taxi, city: City, axles: Axles, left?: (d: number) => number) {
  const low = cleared.has(t) ? DEEP : 0
  const put = (v: Vector3, d: number) => {
    const p = lane.path.sample(d), by = left?.(d) ?? 0, x = p.x + p.dz * by, z = p.z - p.dx * by
    v.set(x, city.ground.heightAt(x, z) + ROAD - low, z)
  }
  put(u.front, t.d + axles.front)
  put(u.back, t.d + axles.back)
  put(u.aim, t.d + axles.front + 3)
  const x = (u.front.x + u.back.x) / 2, z = (u.front.z + u.back.z) / 2, long = Math.hypot(u.front.x - u.back.x, u.front.z - u.back.z) || 1
  const sx = (-(u.front.z - u.back.z) / long) * axles.out, sz = ((u.front.x - u.back.x) / long) * axles.out
  u.tip = city.ground.heightAt(x + sx, z + sz) - city.ground.heightAt(x - sx, z - sz)
  u.speed = t.speed
}

export const facing = (u: Unit) => Math.atan2(u.front.x - u.back.x, -(u.front.z - u.back.z))
/** Takes the player along, and turns their view as the road turns. `was` is which way the taxi faced last time. Gives back which way it faces now. */
export function carry(u: Unit, was: number) {
  const now = facing(u)
  if (!view.ride) { view.ride = true; input.yaw = now; input.pitch = useGame.getState().ride === 'outside' ? 0.16 : 0.08; useGame.getState().set({ hidden: true }) }
  else input.yaw += Math.atan2(Math.sin(now - was), Math.cos(now - was))
  Object.assign(player, { x: (u.front.x + u.back.x) / 2, z: (u.front.z + u.back.z) / 2, facing: now })
  return now
}
