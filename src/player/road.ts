/** What happens when a car gets too close, and the fall that follows. Nothing here draws, so it can be tested. */
import type { Mover } from './bounds'
import { RADIUS } from './bounds'
import type { Fall } from '../physics/fall'

/** A driver who had to brake hard, a stumble, and a proper fall. */
export type Bump = 'miss' | 'clip' | 'knock'

/** Metres a second at which a car does more than nudge, and at which it knocks you over. */
const CLIP = 1.5, KNOCK = 5.5
/** How fast and how close a car has to come for its driver to get a fright, in metres a second and metres. */
const FRIGHT = 4, CLOSE = 2.6
/** Seconds of peace after each one, so nobody is hit again while getting up. */
const PEACE = 6

export type Watch = { /** Seconds until something can happen again. */ quiet: number; /** The car that nearly hit, and the seconds left to see whether it does. */ near: Mover['of'] | null; left: number }
export const newWatch = (): Watch => ({ quiet: 0, near: null, left: 0 })

/** Looks at the cars round someone at x, z. Returns what one of them just did, and which. */
export function look(w: Watch, x: number, z: number, cars: Mover[], dt: number): { bump: Bump; car: Mover } | null {
  if (w.quiet > 0) { w.quiet -= dt; w.near = null; return null }
  for (const m of cars) {
    const { speed = 0 } = m, f = (x - m.x) * m.dx + (z - m.z) * m.dz - m.long, s = Math.abs((z - m.z) * m.dx - (x - m.x) * m.dz) - m.wide
    // Only its nose does harm. Walking into its side is walking into a wall.
    if (speed >= CLIP && s < RADIUS * 0.6 && f < RADIUS && f > -1.2) {
      Object.assign(w, { quiet: PEACE, near: null })
      return { bump: speed >= KNOCK ? 'knock' : 'clip', car: m }
    }
    if (!w.near && speed > FRIGHT && s < RADIUS && f >= RADIUS && f < CLOSE) { w.near = m.of; w.left = 0.7 }
  }
  if (!w.near) return null
  const car = cars.find((m) => m.of === w.near)
  if ((w.left -= dt) > 0 && car) return null
  w.near = null
  if (!car) return null
  w.quiet = PEACE
  return { bump: 'miss', car }
}

/** Metres a second at which a car takes someone's feet from under them. Below it they only stagger. */
export const TRIPS = 3.2

/** The fall going on now, or null. */
export const fall: { now: Fall | null } = { now: null }
/** The last thing a car did, for whoever makes the noise. */
export const fright: { id: number; bump: Bump; x: number; z: number } = { id: 0, bump: 'miss', x: 0, z: 0 }

/** What drivers shout, for a Capetonian to check. */
export const SHOUTS = {
  miss: ['Haibo! Look where you’re walking!', 'Yoh! You want to give me a heart attack?', 'Aweh, wake up my bru! This is a road!', 'Hey! The robot is there for a reason!', 'Jislaaik! Watch it, man!'],
  dark: ['Yoh! No robots, so look both ways!', 'Haibo! It’s load-shedding, my friend, open your eyes!'],
  clip: ['Eish, are you okay? You just stepped out!', 'Sorry, sorry! But you must look first, man!'],
}
