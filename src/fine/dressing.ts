/** Where plants, boxes, tables and other things stand on computers. Kept apart from the drawing so it can be tested. */
import { boundsOf } from '../player/bounds'
import { byMosque, scatter } from '../physics/things'
import { seeded } from '../city/buildings'
import type { Solid } from '../city/collider'
import type { City } from '../city/data'
import { junctions } from '../city/layout'
import { PAVEMENT, ROAD } from '../city/streets'
import { findPlaces } from '../life/places'
import { distance } from '../shared/geometry'
import type { Pt } from '../shared/geometry'

/** Half the length along the wall and half the depth, in metres. Things without a size are flat enough to walk over. */
export const THINGS = {
  planter: [0.64, 0.26], tree: [0.42, 0.36], pot: [0.3, 0.3], fern: [0.26, 0.26], bags: [0.6, 0.4], bag: [0.27, 0.27], boxes: [0.55, 0.28], meter: [0.27, 0.22], cabinet: [0.47, 0.22],
  board: [0.34, 0.28], table: [0.42, 0.9], chair: [0.33, 0.33], can: [0.3, 0.3], trolley: [0.31, 0.38], manhole: null, weed: null,
} as const satisfies Record<string, readonly [number, number] | null>
export type ThingName = keyof typeof THINGS
export type Spot = { name: ThingName; x: number; y: number; z: number; /** Radians. */ turn: number; size: number }

/** Outside a shop, and at the back of the pavement where nobody looks after it. */
const TIDY: ThingName[] = ['planter', 'pot', 'tree', 'fern', 'pot', 'planter', 'tree', 'board', 'chair', 'table'], ROUGH: ThingName[] = ['bags', 'meter', 'boxes', 'bag', 'cabinet', 'can', 'trolley', 'meter', 'bags', 'boxes']
/** Metres kept clear for walking, round doors and stops, and at corners. */
const WALK = 1.7, CLEAR = 3.4, CORNER = 7

export type Clutter = { spots: Spot[]; solids: Solid[] }
/** All of it at once. */
export function findClutter(city: City): Clutter { const work = placeClutter(city); for (;;) { const { done, value } = work.next(); if (done) return value } }

/** The same places on every visit. It stops for breath after every few metres of street, so the game can carry on meanwhile. */
export function* placeClutter(city: City): Generator<void, Clutter> {
  const out: Spot[] = [], solids: Solid[] = [], r = seeded(83, 29), bounds = boundsOf(city), { heightAt } = city.ground
  if (city.away) return { spots: out, solids }
  yield
  const homes = scatter(city)
  yield
  const places = (Object.values(findPlaces(city)).flat() as unknown[]).flatMap((p) => { const at = (p as { at?: unknown } | null)?.at; return Array.isArray(at) ? [at as Pt] : [] })
  yield
  const meets = junctions(city)
  // Looked up by ten metre squares, as there are thousands.
  const cells = new Map<string, Pt[]>(), cell = (x: number, z: number) => `${Math.floor(x / 10)},${Math.floor(z / 10)}`
  const note = (p: Pt) => { const key = cell(...p), had = cells.get(key); if (had) had.push(p); else cells.set(key, [p]) }
  const crowded = ([x, z]: Pt, room: number) => [-room, room].some((a) => [-room, room].some((b) => cells.get(cell(x + a, z + b))?.some((q) => distance(q, [x, z]) < room)))
  homes.forEach((h) => note([h.x, h.z]))
  const turnOf = ([x, z]: Pt) => Math.atan2(x, z)
  const free = (p: Pt, room: number) => bounds.fits(p[0], p[1], room) && !places.some((s) => distance(s, p) < CLEAR) && !crowded(p, room + 0.75)
  const stand = (name: ThingName, p: Pt, /** The way its front looks. */ face: Pt, size = 1) => {
    const [a, b] = THINGS[name]!, u: Pt = [face[1], -face[0]]
    out.push({ name, x: p[0], y: heightAt(...p) + PAVEMENT, z: p[1], turn: turnOf(face), size })
    for (const k of [-1, 0, 1]) note([p[0] + u[0] * a * k, p[1] + u[1] * a * k])
    solids.push({ ring: [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([s, t]): Pt => [p[0] + (u[0] * a * s + face[0] * b * t) * size, p[1] + (u[1] * a * s + face[1] * b * t) * size]), top: 1e4 })
  }
  // Long Street first, as that is where everyone starts.
  for (const s of [...city.streets].sort((a, b) => Number(b.name === 'Long Street') - Number(a.name === 'Long Street'))) {
    if (s.kind === 'foot' || !s.name) continue
    const half = s.width / 2, main = s.name === 'Long Street' || s.name === 'Church Street'
    for (let i = 1; i < s.line.length; i++) {
      const a = s.line[i - 1], b = s.line[i], long = distance(a, b), u: Pt = [(b[0] - a[0]) / long, (b[1] - a[1]) / long]
      const at = (d: number, off: number, side: number): Pt => [a[0] + u[0] * d - u[1] * off * side, a[1] + u[1] * d + u[0] * off * side]
      // Covers in the road, off the middle.
      for (let d = 9 + r() * 20; d < long - 6; d += 24 + r() * 30) { const p = at(d, half * (0.15 + r() * 0.4), r() > 0.5 ? 1 : -1); out.push({ name: 'manhole', x: p[0], y: heightAt(...p) + ROAD - 0.018, z: p[1], turn: r() * 6.3, size: 1.05 }) }
      for (const side of [-1, 1]) {
        const face: Pt = [u[1] * side, -u[0] * side]
        for (let d = 2 + r() * 5; d < long - 2; d += main ? 1.8 + r() * 2.6 : 3.2 + r() * 4.5) {
          const roll = r(), kind = r(), size = 0.92 + r() * 0.16, last = r()
          if (roll > 0.62 && roll < 0.8) continue
          const corner = meets.some((m) => distance(m.at, at(d, half, side)) < half + CORNER)
          if (corner && roll < 0.8) continue
          yield
          // From the kerb towards the wall until something is in the way, in strides and then in small steps.
          let off = half + 0.5
          for (const by of [0.4, 0.1]) while (off < half + 7 && bounds.fits(...at(d, off + by, side), 0.12)) off += by
          if (off < half + WALK || off >= half + 7) continue
          const holy = byMosque(city, at(d, off, side)) || byMosque(city, at(d, half, side))
          if (roll > 0.8 && !holy) { const p = at(d, off + 0.02, side); out.push({ name: 'weed', x: p[0], y: heightAt(...p) + PAVEMENT, z: p[1], turn: r() * 6.3, size: 0.8 + r() * 0.7 }); continue }
          if (holy || roll > 0.62) continue
          const list = r() < (main ? 0.68 : 0.4) ? TIDY : ROUGH
          const name = list[Math.floor(kind * list.length)], [wide, deep] = THINGS[name]!
          const back = off + 0.1 - deep * size, room = back - deep * size - half
          if (room < WALK - 0.35 || (name === 'table' && room < WALK)) continue
          const p = at(d, back, side)
          // Its whole length has to be against the wall, with nobody's door or parcel there.
          if (![-1, 0, 1].every((k) => free([p[0] + u[0] * wide * k, p[1] + u[1] * wide * k], Math.min(deep, 0.26) * size - 0.04))) continue
          stand(name, p, face, name === 'table' || name === 'cabinet' || name === 'meter' ? 1 : size)
          // Doorways often have a plant on either side.
          if ((name === 'pot' || name === 'tree') && last < 0.6) { const q = at(d + 1.9, back, side); if (free(q, 0.3) && !byMosque(city, q)) stand(name, q, face, size) }
        }
      }
    }
  }
  return { spots: out, solids }
}
