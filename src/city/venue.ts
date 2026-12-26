/** A building on the street that players can really walk into: open shopfronts, solid walls and furniture, and a floor of its own. */
import { RESTAURANT } from './listing'
import { inside } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { WALL } from '../shared/format'
import { daytime } from '../store'
import type { Solid } from './collider'
import type { Ground } from './ground'
import { bayRow } from './bays'
import type { Footprint } from './bays'
import { edgeOf } from './kit'
import type { V3 } from './mesher'

/** A point inside the building at Long and Pepper where a restaurant with African food has stood for decades. */
const AT: Pt = [-245, 252]
export const isVenue = (b: { ring: Pt[] }) => inside(AT, b.ring)
/** The shopfront bay with the door, counted from the left as you face Long Street, and how far back the room goes along the side street. */
export const DOOR_BAY = 4
const DEPTH = 11.5
/** The front on Long Street, and the one before it round the corner. */
export const frontsOf = (b: Pick<Footprint, 'ring' | 'w'>) => { const front = b.ring.findIndex((_, k) => Number(b.w[k]) === WALL.longStreet); return { front, side: (front + b.ring.length - 1) % b.ring.length } }
/** Bays of the side street front that belong to the restaurant. */
export function sideBays(b: Footprint) {
  const row = bayRow(b, frontsOf(b).side, false)
  return row.slice(0, Math.round(DEPTH / row[0].s1))
}
/** Thickness of the walls, and floor to ceiling. */
export const SKIN = 0.32, HIGH = 3.8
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

export function createVenue(near: Footprint[], ground: Ground) {
  const b = near.find(isVenue)
  if (!b) return null
  const { front: i } = frontsOf(b), e = edgeOf(b.ring, i), front = bayRow(b, i, false), beside = sideBays(b), n = b.ring.length
  const wide = e.len, deep = beside[beside.length - 1].s1
  const floor = Math.max(ground.heightAt(...e.a), ground.heightAt(...e.b)) + 0.16
  const along: Pt = [-e.dir[0], -e.dir[1]], into: Pt = [-e.out[0], -e.out[1]]
  const flat = (s: number, t: number): Pt => [e.b[0] + along[0] * s + into[0] * t, e.b[1] + along[1] * s + into[1] * t]
  const at = (s: number, y: number, t: number): V3 => { const [x, z] = flat(s, t); return [x, floor + y, z] }
  const block = (s0: number, s1: number, t0: number, t1: number) => [flat(s0, t0), flat(s1, t0), flat(s1, t1), flat(s0, t1)]
  const door = front[DOOR_BAY].door, top = b.base + b.height, low = floor + 1
  // The rest of the building, behind the room, stays a solid block.
  const behind = b.ring.flatMap((p, k): Pt[] => (k === i ? [flat(wide, deep), flat(0, deep)] : k === (i + 1) % n ? [] : [p]))
  const solids: Solid[] = [
    { ring: behind, top },
    { ring: block(0, door.s0, 0, SKIN + 0.05), top }, { ring: block(door.s1, wide, 0, SKIN + 0.05), top },
    { ring: block(0, SKIN, 0, deep), top }, { ring: block(wide - SKIN - 0.1, wide, 0, deep), top }, { ring: block(0, wide, deep - SKIN - 0.1, deep), top },
    { ring: block(door.s0, door.s1, 0, SKIN), top, when: () => !isOpen() },
    { ring: block(SKIN, COUNTER.s1, COUNTER.t0, deep), top: low },
    { ring: block(COUNTER.s1, 10.3, 8.4, deep), top: floor + 2 },
    ...TABLES.map(({ s, t }) => ({ ring: block(s - 0.98, s + 0.98, t - 0.42, t + 0.42), top: low })),
  ]
  return {
    ring: b.ring, wide, deep, floor, along, into, front, beside, door, flat, at,
    /** The building these walls and furniture take the place of. */
    of: b, solids, serving: () => isOpen(), name: RESTAURANT, high: HIGH,
    holds: (x: number, z: number) => {
      const dx = x - e.b[0], dz = z - e.b[1], s = dx * along[0] + dz * along[1], t = dx * into[0] + dz * into[1]
      return s > 0 && s < wide && t > 0 && t < deep
    },
    /** On the pavement in front of the door, and just inside it. */
    outside: flat((door.s0 + door.s1) / 2, -1.1), entrance: flat((door.s0 + door.s1) / 2, 1.4),
    lamps: ([[3.4, 3.1], [8, 3.1], [13.5, 4], [5, 7], [14, 7.4]] as Pt[]).map(([s, t]) => at(s, 2.75, t)),
  }
}
export type Venue = NonNullable<ReturnType<typeof createVenue>>
