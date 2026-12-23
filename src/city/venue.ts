/** A building on the street that players can really walk into: open shopfronts, solid walls and furniture, and a floor of its own. */
import { inside } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { WALL } from '../shared/format'
import { daytime } from '../store'
import { createCollider } from './collider'
import type { Ground } from './ground'
import { edgeOf } from './kit'
import type { V3 } from './mesher'

/** A point inside the blue corner building whose board says Mama Zola's. */
const AT: Pt = [14, 13]
export const isVenue = (b: { ring: Pt[] }) => inside(AT, b.ring)
/** Shopfront bays along Long Street, counted from the left as you face them, and the one with the door. */
export const BAYS = 6, DOOR_BAY = 4
export const SIDE_BAYS = 3
/** Thickness of the walls, floor to ceiling, and the shopfront openings measured up from the floor. */
export const SKIN = 0.32, HIGH = 3.8, SILL = 0.5, HEAD = 3.46, POST = 0.24
export const HOURS = { opens: 11 * 60, closes: 22 * 60 }
export const isOpen = (minutes = daytime.minutes) => minutes >= HOURS.opens && minutes < HOURS.closes

export type Table = { s: number; t: number }
/** Metres from the left wall as you face the front, and metres in from the street. */
export const TABLES: Table[] = [
  { s: 2, t: 1.75 }, { s: 5, t: 1.75 }, { s: 8, t: 1.75 }, { s: 10.8, t: 1.75 }, { s: 16.3, t: 1.9 },
  { s: 3.4, t: 4.5 }, { s: 6.6, t: 4.5 }, { s: 9.8, t: 4.5 }, { s: 16.2, t: 4.8 }, { s: 12.1, t: 7.6 }, { s: 15.5, t: 7.6 },
]
/** Counter in front of the open kitchen: from, to, and its near and far sides. */
export const COUNTER = { s0: 1.3, s1: 8.9, t0: 6.7, t1: 7.35 }
/** How far the middle of a chair stands from the middle of its table. */
export const CHAIR = 0.74

type Footprint = { ring: Pt[]; w: string; base: number; height: number }
export function createVenue(near: Footprint[], ground: Ground) {
  const b = near.find(isVenue)
  if (!b) return null
  const i = b.ring.findIndex((_, k) => Number(b.w[k]) === WALL.longStreet), e = edgeOf(b.ring, i)
  const wide = e.len, deep = edgeOf(b.ring, (i + 1) % b.ring.length).len
  const floor = Math.max(ground.heightAt(...e.a), ground.heightAt(...e.b)) + 0.16
  const along: Pt = [-e.dir[0], -e.dir[1]], into: Pt = [-e.out[0], -e.out[1]]
  const flat = (s: number, t: number): Pt => [e.b[0] + along[0] * s + into[0] * t, e.b[1] + along[1] * s + into[1] * t]
  const at = (s: number, y: number, t: number): V3 => { const [x, z] = flat(s, t); return [x, floor + y, z] }
  const block = (s0: number, s1: number, t0: number, t1: number) => [flat(s0, t0), flat(s1, t0), flat(s1, t1), flat(s0, t1)]
  const bay = wide / BAYS, door = { s0: DOOR_BAY * bay + POST, s1: (DOOR_BAY + 1) * bay - POST }, top = b.base + b.height, low = floor + 1
  const solids = [
    { ring: block(0, door.s0, 0, SKIN + 0.05), top }, { ring: block(door.s1, wide, 0, SKIN + 0.05), top },
    { ring: block(0, SKIN, 0, deep), top }, { ring: block(wide - SKIN - 0.1, wide, 0, deep), top }, { ring: block(0, wide, deep - SKIN - 0.1, deep), top },
    { ring: block(door.s0, door.s1, 0, SKIN), top, when: () => !isOpen() },
    { ring: block(SKIN, COUNTER.s1, COUNTER.t0, deep), top: low },
    { ring: block(COUNTER.s1, 10.3, 8.4, deep), top: floor + 2 },
    ...TABLES.map(({ s, t }) => ({ ring: block(s - 0.98, s + 0.98, t - 0.42, t + 0.42), top: low })),
  ]
  return {
    ring: b.ring, wide, deep, floor, along, into, bay, door, flat, at,
    /** The street with this building's walls and furniture in place of a solid block. */
    walls: createCollider([...near.filter((o) => o !== b).map((o) => ({ ring: o.ring, top: o.base + o.height })), ...solids]),
    holds: (x: number, z: number) => inside([x, z], b.ring),
    /** On the pavement in front of the door, and just inside it. */
    outside: flat((door.s0 + door.s1) / 2, -1.1), entrance: flat((door.s0 + door.s1) / 2, 1.4),
    lamps: ([[3.4, 3.1], [8, 3.1], [13.5, 4], [5, 7], [14, 7.4]] as Pt[]).map(([s, t]) => at(s, 2.75, t)),
  }
}
export type Venue = NonNullable<ReturnType<typeof createVenue>>
