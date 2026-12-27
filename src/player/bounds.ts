/** Where the player can stand and walk: outside every building, and round everything in the street. */
import { createCollider } from '../city/collider'
import type { Solid } from '../city/collider'
import type { City } from '../city/data'
import { parkedCars } from '../city/parked'
import { buildFixtures } from '../city/props'
import type { Pt } from '../shared/geometry'

/** Half the width of a person. */
export const RADIUS = 0.4
/** Things that move, such as taxis, as the middle, the way they point, and half their length and width. */
export type Mover = { x: number; z: number; dx: number; dz: number; long: number; wide: number; /** Metres a second. */ speed?: number; /** Which one it is, the same from one picture to the next. */ of?: object }

const TOUCH = RADIUS - 0.005
/** Metres someone slips sideways in one short step. */
const SLIPS = 0.05
/** Half the width of someone up on something, beside what is no higher than their waist. */
const SLIM = 0.21

function create(city: City) {
  const still = createCollider([...city.walls.solids, ...city.far.map((b): Solid => ({ ring: b.ring, top: b.base + b.height })), ...parkedCars(city).solids, ...buildFixtures(city).flatMap((f) => f.footings)])
  const { resolve, add } = still, within = city.away?.within ?? (() => true)
  const clear = (x: number, z: number, radius: number, feet?: number, slim?: number) => within(x, z) && still.clear(x, z, radius, feet, slim)

  /** The nearest place to a point where someone fits. */
  const free = (x: number, z: number): Pt => {
    if (clear(x, z, TOUCH)) return [x, z]
    const slid = resolve(x, z, RADIUS)
    if (Math.hypot(slid[0] - x, slid[1] - z) < 1 && clear(...slid, TOUCH)) return slid
    for (let r = 0.2; r < 60; r += 0.2) for (let i = 0, n = Math.ceil(r * 12); i < n; i++) {
      const a = (i / n) * Math.PI * 2, p: Pt = [x + Math.cos(a) * r, z + Math.sin(a) * r]
      if (clear(...p, TOUCH)) return p
    }
    return [x, z]
  }

  /** One short step. It slides along what it meets, and never ends inside anything, so there is always a way back out. `feet` is how high theirs are, for getting onto and over low things, and `up` says they are off the ground. */
  const step = (x: number, z: number, dx: number, dz: number, feet?: number, up = false): Pt => {
    const slim = up ? SLIM : undefined
    if (!clear(x, z, TOUCH, feet, slim)) {
      // Coming down beside what they stood on, they slip off its edge rather than jump away from it.
      const out = free(x, z), far = Math.hypot(out[0] - x, out[1] - z), k = feet !== undefined && far < RADIUS ? Math.min(1, SLIPS / far) : 1
      return [x + (out[0] - x) * k, z + (out[1] - z) * k]
    }
    const far = Math.hypot(dx, dz)
    for (const [u, v] of [[dx, dz], [dx, 0], [0, dz]]) {
      const p = resolve(x + u, z + v, RADIUS, feet, slim && slim + 0.005)
      if (Math.hypot(p[0] - x, p[1] - z) <= far * 1.5 + 0.01 && clear(...p, TOUCH, feet, slim)) return p
    }
    return [x, z]
  }

  /** Moves someone out of the way of taxis and cars, unless there is a wall behind them. */
  const dodge = (x: number, z: number, movers: Mover[], feet?: number): Pt => {
    for (const m of movers) {
      const f = (x - m.x) * m.dx + (z - m.z) * m.dz, s = (z - m.z) * m.dx - (x - m.x) * m.dz, long = m.long + RADIUS - Math.abs(f), wide = m.wide + RADIUS - Math.abs(s)
      if (long <= 0 || wide <= 0) continue
      const [u, v] = long < wide ? [long * (Math.sign(f) || 1), 0] : [0, wide * (Math.sign(s) || 1)], p: Pt = [x + m.dx * u - m.dz * v, z + m.dz * u + m.dx * v]
      if (clear(...p, TOUCH, feet)) [x, z] = p
    }
    return [x, z]
  }
  const had = new Set<string>()
  let count = 0
  /** Adds things that only appear later, once each. `when` says whether they are there now. */
  const put = (key: string, solids: Solid[], when?: () => boolean) => { if (!had.has(key) && solids.length) count++; if (!had.has(key)) solids.forEach((s) => add(when ? { ...s, when } : s)); had.add(key) }
  return { clear: (x: number, z: number) => clear(x, z, TOUCH), /** Whether someone of this size fits, wherever they may go. */ fits: still.clear, /** The nearest place beside whatever someone of this size overlaps. */ beside: resolve, /** Goes up each time something is added. */ version: () => count, /** With a little to spare on every side. */ roomy: (x: number, z: number) => clear(x, z, RADIUS + 0.06), free, step, dodge, /** The top of what is under someone's feet, if it isn't the ground. */ topAt: still.topAt, add: put, /** Everything solid that may be within a metre of a point. */ near: still.near }
}

const known = new WeakMap<City, ReturnType<typeof create>>()
export const boundsOf = (city: City) => { const had = known.get(city) ?? create(city); known.set(city, had); return had }
