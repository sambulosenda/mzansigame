/** The taxi's loop: up Long Street with the one-way traffic, across at the top, and back down Loop Street. */
import { distance, nearestOnSegment } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import type { City } from '../city/data'
import { approaches } from '../city/layout'
import { createPath } from '../city/props'

/** Taxis keep left, clear of the parked cars, and private cars take the other lane. */
const TAXI_LANE = -1.6, CAR_LANE = 1.6
/** Where the loop leaves and rejoins Long Street: Riebeek Street at the bottom. */
const FOOT: Pt = [345.8, -372.8]

/** Strings a street's separate pieces together, starting from the end nearest `from`. */
function strand(city: Pick<City, 'streets'>, name: string, from: Pt, to: Pt): Pt[] {
  const pieces = city.streets.filter((s) => s.name === name && s.kind === 'road').map((s) => s.line)
  // Sort every corner by how far along the way from `from` to `to` it lies.
  const len = distance(from, to), along = (p: Pt) => ((p[0] - from[0]) * (to[0] - from[0]) + (p[1] - from[1]) * (to[1] - from[1])) / len
  return pieces.flat().filter((p) => along(p) >= -1 && along(p) <= len + 1).sort((a, b) => along(a) - along(b)).filter((p, i, all) => !i || distance(p, all[i - 1]) > 1)
}

export type Stop = { name: string; d: number; wait: Pt }

export const STOPS: { name: string; near: Pt }[] = [
  { name: 'Long and Castle', near: [198, -210] },
  { name: 'Long and Longmarket', near: [58, -57] },
  { name: 'Long and Bloem', near: [-238, 268] },
  { name: 'Top of Long', near: [-378, 420] },
  { name: 'Loop and Bloem', near: [-326, 245] },
  { name: 'Loop and Longmarket', near: [-54, -52] },
  { name: 'Loop and Castle', near: [135, -260] },
]

type Streets = Pick<City, 'streets' | 'route'> & { props: { signals: number[] } }
/** One lane round the loop: its line, how fast each metre can be taken, and where to wait for robots. */
export type Lane = { path: ReturnType<typeof createPath>; limit: Float32Array; robots: { d: number; street: string | undefined }[] }

/** Comfortable speed at each metre: slow through corners, and braking in time for them. */
function speeds(path: Lane['path']) {
  const n = Math.floor(path.length), limit = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const a = path.sample(i - 4), b = path.sample(i + 4), bend = Math.abs(Math.atan2(a.dx * b.dz - a.dz * b.dx, a.dx * b.dx + a.dz * b.dz)) / 8
    limit[i] = Math.max(3.2, Math.sqrt(2.4 / Math.max(bend, 1e-3)))
  }
  for (let i = n * 2; i-- > 0;) limit[i % n] = Math.min(limit[i % n], Math.sqrt(limit[(i + 1) % n] ** 2 + 2 * 2.2))
  return limit
}

export function buildLane(city: Streets, off: number): Lane {
  const turn = city.route.findIndex((p) => distance(p, FOOT) < 3)
  const up = city.route.slice(turn)
  const down = strand(city, 'Loop Street', [-494, 457.5], [286, -425.1])
  const across = strand(city, 'Riebeek Street', [286, -425.1], FOOT)
  return layLane(city, [...up, ...down, ...across, up[0]], off)
}

/** Shifts a loop of road sideways into a lane, and finds the robots along it. */
export function layLane(city: Streets, line: Pt[], off: number): Lane {
  const middle = createPath(line)
  // Shift into the lane, then round off the corners by averaging nearby points.
  const n = Math.round(middle.length / 2)
  const lane = Array.from({ length: n }, (_, i): Pt => { const p = middle.sample((i / n) * middle.length); return [p.x - p.dz * off, p.z + p.dx * off] })
  const smooth = lane.map((_, i): Pt => {
    let x = 0, z = 0
    for (let k = -3; k <= 3; k++) { const p = lane[(i + k + n) % n]; x += p[0]; z += p[1] }
    return [x / 7, z / 7]
  })
  const path = createPath([...smooth, smooth[0]])
  const robots: Lane['robots'] = []
  for (const { at, to, street } of approaches(city as City)) {
    let best = Infinity, d = 0
    for (let k = 0; k < path.length; k++) { const p = path.sample(k), gap = distance([p.x, p.z], at); if (gap < best) { best = gap; d = k } }
    const p = path.sample(d)
    // Only robots that face this lane.
    if (best < 5 && p.dx * to[0] + p.dz * to[1] > 0.7 && !robots.some((r) => Math.abs(r.d - d) < 8)) robots.push({ d: (d - 4.2 + path.length) % path.length, street: street.name })
  }
  return { path, limit: speeds(path), robots }
}

export function buildLoop(city: Streets & Pick<City, 'collider'>) {
  const lane = buildLane(city, TAXI_LANE), { path } = lane
  const stops = STOPS.map(({ name, near }): Stop => {
    let best = Infinity, d = 0
    for (let k = 0; k < path.length; k += 1) { const p = path.sample(k), gap = distance([p.x, p.z], near); if (gap < best) { best = gap; d = k } }
    const p = path.sample(d)
    // Step left from the lane until clear of the road, but not into a wall.
    let wait: Pt = [p.x, p.z]
    for (let out = 3; out < 8; out += 0.25) {
      wait = [p.x + p.dz * out, p.z - p.dx * out]
      const clear = city.streets.every((s) => s.kind === 'foot' || s.line.every((q, i) => !i || distance(wait, nearestOnSegment(wait, s.line[i - 1], q)) > s.width / 2 + 0.7))
      if (clear) break
    }
    return { name, d, wait: city.collider.resolve(wait[0], wait[1], 0.4) }
  })
  return { ...lane, stops, cars: buildLane(city, CAR_LANE) }
}

/** The roads on this street that run from `from` to `to`, leaving out the ones that carry traffic back. */
const oneWay = (city: Streets, name: string, from: Pt, to: Pt) => strand({
  streets: city.streets.filter((s) => { const a = s.line[0], b = s.line[s.line.length - 1]; return s.oneway && (b[0] - a[0]) * (to[0] - from[0]) + (b[1] - a[1]) * (to[1] - from[1]) > 0 }),
}, name, from, to)

/**
 * The second loop, for traffic that only passes by: up Adderley Street, along Wale Street to Buitengracht, and back the same
 * way on the other side. It meets the taxis' loop only at robots, where Wale Street crosses Long and Loop.
 */
export function buildPassing(city: Streets) {
  const line = [
    ...oneWay(city, 'Adderley Street', [650, -298], [161, 213]), ...oneWay(city, 'Wale Street', [161, 213], [-268, -106]),
    ...oneWay(city, 'Wale Street', [-268, -106], [154, 206]), ...oneWay(city, 'Adderley Street', [154, 206], [607, -319]),
    // Round the bottom, where Hans Strijdom Avenue crosses.
    [617, -331], [634, -332], [648, -320], [650, -298],
  ] as Pt[]
  return [layLane(city, line, -PASS_LANE), layLane(city, line, PASS_LANE)]
}
/** Both lanes, a touch closer together than painted, so Wale Street's parked cars keep their mirrors. */
const PASS_LANE = 1.45

export type Loop = ReturnType<typeof buildLoop>
/** How far ahead `to` is of `from`, going round. */
export const ahead = (loop: Pick<Lane, 'path'>, from: number, to: number) => ((to - from) % loop.path.length + loop.path.length) % loop.path.length
