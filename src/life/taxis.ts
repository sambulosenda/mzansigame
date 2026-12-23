/** Moves the taxis round their loop. Kept outside React because it changes every frame. */
import type { Loop } from './route'
import { ahead } from './route'

export const TAXIS = 9
const CRUISE = 9, HURRY = 14, GAP = 8

export type Taxi = { d: number; speed: number; /** Seconds left at a stop. */ halt: number; /** Stop just served, so it isn't served twice. */ last: number }

/** Where each taxi is drawn, for anything that needs to hear or see them. */
export const fleet: { x: number; z: number; speed: number; halt: number; blocked: boolean }[] = []

export const startTaxis = (loop: Loop): Taxi[] =>
  Array.from({ length: TAXIS }, (_, i) => ({ d: (loop.path.length * (i + 0.35)) / TAXIS, speed: CRUISE, halt: 0, last: -1 }))

export type Demand = {
  /** Stop where the player is waiting, or -1. */
  waiting: number
  /** Taxi the player is in, or -1, and the stop where they asked to get off, or -1. */
  riding: number
  off: number
  /** True when someone is standing in the road in front of this taxi. */
  blocked: (i: number) => boolean
}

export function moveTaxis(loop: Loop, taxis: Taxi[], dt: number, want: Demand) {
  taxis.forEach((t, i) => {
    if (t.halt > 0) { t.halt -= dt; t.speed = 0; return }
    const mine = i === want.riding, stop = mine ? want.off : want.riding < 0 ? want.waiting : -1
    let room = Infinity
    if (stop >= 0 && stop !== t.last) {
      const left = ahead(loop, t.d, loop.stops[stop].d)
      if (left < 0.6) { t.halt = 9; t.last = stop; t.speed = 0; return }
      room = left
    }
    if (t.last >= 0 && ahead(loop, loop.stops[t.last].d, t.d) > 20) t.last = -1
    taxis.forEach((o, k) => { if (k !== i) room = Math.min(room, Math.max(0, ahead(loop, t.d, o.d) - GAP)) })
    if (want.blocked(i)) room = 0
    // Brake early enough to stop in the space that is left.
    const top = Math.min(mine ? HURRY : CRUISE, Math.sqrt(2 * 4 * room) + (room > 0.3 ? 0.4 : 0))
    t.speed = t.speed > top ? top : Math.min(top, t.speed + dt * 3.5)
    t.d = (t.d + t.speed * dt) % loop.path.length
  })
}
