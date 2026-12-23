/** The taxi's loop: up Long Street with the one-way traffic, across at the top, and back down Loop Street. */
import { distance, nearestOnSegment } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import type { City } from '../city/data'
import { createPath } from '../city/props'

/** Taxis keep left, clear of the parked cars. */
const LANE = -1.6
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

export function buildLoop(city: Pick<City, 'streets' | 'route' | 'collider'>) {
  const turn = city.route.findIndex((p) => distance(p, FOOT) < 3)
  const up = city.route.slice(turn), top = up[up.length - 1]
  const down = strand(city, 'Loop Street', [-494, 457.5], [286, -425.1])
  const across = strand(city, 'Riebeek Street', [286, -425.1], FOOT)
  const middle = createPath([...up, ...down, ...across, up[0]])
  // Shift into the lane, then round off the corners by averaging nearby points.
  const n = Math.round(middle.length / 2)
  const lane = Array.from({ length: n }, (_, i): Pt => { const p = middle.sample((i / n) * middle.length); return [p.x - p.dz * LANE, p.z + p.dx * LANE] })
  const smooth = lane.map((_, i): Pt => {
    let x = 0, z = 0
    for (let k = -3; k <= 3; k++) { const p = lane[(i + k + n) % n]; x += p[0]; z += p[1] }
    return [x / 7, z / 7]
  })
  const path = createPath([...smooth, smooth[0]])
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
  return { path, stops, top }
}

export type Loop = ReturnType<typeof buildLoop>
/** How far ahead `to` is of `from`, going round. */
export const ahead = (loop: Loop, from: number, to: number) => ((to - from) % loop.path.length + loop.path.length) % loop.path.length
