/** The rooms behind the places to eat on Long Street: which shopfronts they have, how far back they go, and what stands in them. */
import { HEROES, WALL } from '../shared/format'
import { distance, inside, nearestOnSegment } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { daytime } from '../store'
import { bayRow } from './bays'
import type { Bay, Footprint, Opening } from './bays'
import type { Solid } from './collider'
import type { Ground } from './ground'
import { edgeOf } from './kit'
import { EATERIES } from './listing'
import type { Eatery } from './listing'
import type { Edge } from './kit'
import type { V3 } from './mesher'

export { BOARDS, EATERIES, PLACES_TO_EAT } from './listing'
export const isServing = ({ opens, closes }: Pick<Eatery, 'opens' | 'closes'>, minutes = daytime.minutes) => minutes >= opens && minutes < closes

const SKIN = 0.32, WALLS = 0.14
export const isImperial = (b: Footprint) => b.hero !== undefined && HEROES[b.hero] === 'imperial'

/** Which bays of which front a place has. Worked out from the building alone, so the front and the room agree. */
export type Plan = { index: number; spec: Eatery; edge: number; row: Bay[]; from: number; to: number; door: number }
const plans = new WeakMap<object, Plan[]>()
export function plansOf(b: Footprint): Plan[] {
  const had = plans.get(b.ring)
  if (had) return had
  const out: Plan[] = []
  EATERIES.forEach((spec, index) => {
    let edge = -1, best = 1.5
    b.ring.forEach((_, i) => {
      if (Number(b.w[i]) < WALL.street) return
      const e = edgeOf(b.ring, i), d = distance(spec.door, nearestOnSegment(spec.door, e.a, e.b))
      if (d < best) { best = d; edge = i }
    })
    if (edge < 0) return
    const e = edgeOf(b.ring, edge), row = bayRow(b, edge, isImperial(b)), s = (e.b[0] - spec.door[0]) * e.dir[0] + (e.b[1] - spec.door[1]) * e.dir[1]
    const n = Math.min(spec.bays, row.length), door = row.reduce((a, bay, k) => (Math.abs((bay.s0 + bay.s1) / 2 - s) < Math.abs((row[a].s0 + row[a].s1) / 2 - s) ? k : a), 0)
    // The Imperial's doorways in its stone front are where they are.
    const stone = isImperial(b) && Number(b.w[edge]) !== WALL.longStreet
    const opening = stone ? row.map((_, k) => k).filter((k) => (row.length - 1 - k) % 4 === 0).reduce((a, k) => (Math.abs(k - door) < Math.abs(a - door) ? k : a), row.length - 1) : door
    const from = Math.min(Math.max(0, opening - Math.floor(n / 2)), row.length - n)
    const to = from + n - 1
    // A door against the end wall of the building would open into the slant of it.
    const inner = n > 1 && !stone ? (from === 0 && opening === from ? from + 1 : to === row.length - 1 && opening === to ? to - 1 : opening) : opening
    out.push({ index, spec, edge, row, from, to, door: inner })
  })
  plans.set(b.ring, out)
  return out
}
/** The place behind one bay of a front, and whether that bay is its door. */
export function behind(b: Footprint, edge: number, s: number) {
  for (const p of plansOf(b)) if (p.edge === edge && s > p.row[p.from].s0 && s < p.row[p.to].s1) return { plan: p, door: s > p.row[p.door].s0 && s < p.row[p.door].s1 }
  return null
}

const spot = (e: Edge, s: number, t: number): Pt => [e.b[0] - e.dir[0] * s - e.out[0] * t, e.b[1] - e.dir[1] * s - e.out[1] * t]
/** A cut into a building from one of its fronts: metres from the left, and how far in. */
export type Cut = { edge: number; s0: number; s1: number; deep: number }
/** The building's outline with rooms cut out of it, so everything round them stays solid. */
export const carve = (ring: Pt[], cuts: Cut[]): Pt[] => ring.flatMap((p, i) => {
  const e = edgeOf(ring, i)
  // An outline runs right to left as seen from the street.
  return [p, ...cuts.filter((c) => c.edge === i).sort((a, b) => b.s0 - a.s0).flatMap(({ s0, s1, deep }) => [spot(e, s1, 0), spot(e, s1, deep), spot(e, s0, deep), spot(e, s0, 0)])]
})

/** How far a room can go back before it meets another wall. */
function depth({ ring, w }: Footprint, edge: number, s0: number, s1: number, most: number) {
  const e = edgeOf(ring, edge), others = ring.map((_, i) => i).filter((i) => i !== edge)
  const free = (p: Pt) => inside(p, ring) && others.every((i) => distance(p, nearestOnSegment(p, ring[i], ring[(i + 1) % ring.length])) > (Number(w[i]) >= WALL.street ? 0.8 : Number(w[i]) === WALL.side ? 0.3 : 0.1))
  let deep = 0
  for (let t = 0.4; t <= most + 0.01; t += 0.2) {
    for (let k = 0; k <= 12; k++) if (!free(spot(e, s0 + ((s1 - s0) * k) / 12, t))) return deep
    deep = t
  }
  return deep
}
/** The roomiest box behind these bays. Old plots are rarely square, so a side wall may stand in from the edge of its bay. */
function fit(b: Footprint, p: Plan) {
  const from = p.row[p.from].s0 + WALLS, to = p.row[p.to].s1 - WALLS, door = p.row[p.door].door, best = { left: 0, right: 0, deep: 0, size: 0 }
  for (let l = from; l <= Math.min(from + 1.6, door.s1 - 1.5); l += 0.2) for (let r = to; r >= Math.max(to - 1.6, door.s0 + 1.5); r -= 0.2) {
    const deep = depth(b, p.edge, l - 0.05, r + 0.05, 8), size = Math.min(deep, 7) * (r - l)
    if (deep >= 3.6 && size > best.size) Object.assign(best, { left: l, right: r, deep, size })
  }
  return best.size ? best : null
}

export type Seat = { s: number; t: number }
/** How far the middle of a chair stands from the middle of its table. */
export const APART = 0.62

export type EatIn = ReturnType<typeof roomOf> & object
export function roomOf(b: Footprint, p: Plan, ground: Ground) {
  const e = edgeOf(b.ring, p.edge), box = fit(b, p)
  if (!box) return null
  const { left, right, deep } = box
  const { spec, index } = p, wide = right - left, floor = Math.max(ground.heightAt(...e.a), ground.heightAt(...e.b)) + 0.16
  const along: Pt = [-e.dir[0], -e.dir[1]], into: Pt = [-e.out[0], -e.out[1]]
  const flat = (s: number, t: number) => spot(e, left + s, t), at = (s: number, y: number, t: number): V3 => { const [x, z] = flat(s, t); return [x, floor + y, z] }
  const block = (s0: number, s1: number, t0: number, t1: number) => [flat(s0, t0), flat(s1, t0), flat(s1, t1), flat(s0, t1)]
  const openings = p.row.slice(p.from, p.to + 1).map((bay, k): Opening & { door: boolean } => { const door = p.from + k === p.door, o = door ? bay.door : bay.window; return { ...o, s0: Math.max(0.05, o.s0 - left), s1: Math.min(wide - 0.05, o.s1 - left), door } }).filter((o) => o.s1 - o.s0 > 0.3)
  const door = openings.find((o) => o.door)!, mid = (door.s0 + door.s1) / 2, high = isImperial(b) ? 4.05 : Math.max(...openings.map((o) => o.y1)) + 0.34
  const counter = { t0: deep - 2.15, t1: deep - 1.5 }, low = floor + 1, top = b.base + b.height
  // Tables stand either side of the way from the door to the counter.
  const tables: Seat[] = [], half = APART + 0.24
  for (const [from, to] of [[0.12, mid - 0.72], [mid + 0.72, wide - 0.12]]) {
    const n = Math.floor((to - from) / (half * 2 + 0.06))
    for (let k = 0; k < n; k++) for (let t = 1.05; t <= counter.t0 - 1.45; t += 2.1) tables.push({ s: from + ((k + 0.5) * (to - from)) / n, t })
  }
  const solids: Solid[] = [
    { ring: block(0, door.s0, 0, SKIN + 0.05), top }, { ring: block(door.s1, wide, 0, SKIN + 0.05), top },
    { ring: block(door.s0, door.s1, 0, SKIN), top, when: () => !isServing(spec) },
    { ring: block(0, wide, counter.t0, deep), top: low },
    ...tables.map(({ s, t }) => ({ ring: block(s - half, s + half, t - 0.36, t + 0.36), top: low })),
  ]
  return {
    index, spec, ring: b.ring, edge: e, wide, deep, high, floor, along, into, openings, door, counter, tables, solids, flat, at,
    /** The bays in front, measured along the whole building's front. */
    row: p.row.slice(p.from, p.to + 1), left, name: spec.name, serving: () => isServing(spec),
    /** How far the floor stands above the pavement at the door. */
    step: floor - ground.heightAt(...flat(mid, -0.6)) - 0.16,
    cut: { edge: p.edge, s0: left, s1: right, deep } as Cut,
    holds: (x: number, z: number) => {
      const dx = x - e.b[0], dz = z - e.b[1], s = dx * along[0] + dz * along[1] - left, t = dx * into[0] + dz * into[1]
      return s > 0 && s < wide && t > 0 && t < deep
    },
    outside: flat(mid, -1.1), entrance: flat(mid, 1), till: flat(mid, counter.t0 - 0.62),
    /** Where to stand to sit down at a table: beside it, nearest the way in. */
    beside: ({ s, t }: Seat) => flat(s, t + 1.05),
    lamps: [at(wide * 0.3, high - 0.9, deep * 0.35), at(wide * 0.7, high - 0.9, deep * 0.7)],
  }
}

export const createRooms = (near: Footprint[], ground: Ground) => near.flatMap((b) => plansOf(b).flatMap((p) => { const room = roomOf(b, p, ground); return room ? [{ ...room, of: b }] : [] })).sort((a, b) => a.index - b.index)
export type EatRoom = ReturnType<typeof createRooms>[number]

/** Which chair the player takes, and where the camera stands to see them and the street behind. */
export function chairAt(room: EatRoom, table: number) {
  const { s, t } = room.tables[table], k = s < room.wide / 2 ? 1 : -1
  return {
    chair: room.at(s - k * APART, 0, t), way: [room.along[0] * k, room.along[1] * k] as Pt, plate: room.at(s - k * 0.2, 0.746, t),
    eye: room.at(Math.min(room.wide - 0.3, Math.max(0.3, s + k * 1.5)), 1.6, Math.min(room.counter.t0 - 0.2, t + 1.35)), look: room.at(s - k * 0.4, 0.92, t - 0.25),
  }
}
