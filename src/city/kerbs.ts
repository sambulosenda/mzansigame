/** Where people on foot cross a road that has robots, and how they wait for the green man. */
import { distance, nearestOnSegment } from '../shared/geometry'
import type { City } from './data'
import { approaches } from './layout'
import type { Path } from './props'
import { untilWalk } from './robots'

/** A stretch of someone's way, in metres along it, that lies on a road with robots. */
export type Crossing = { from: number; to: number; street: string | undefined }

/** Metres from a set of robots that a crossing still belongs to them. */
const NEAR = 28
/** Two halves of a road closer together than this have no room to wait between them. */
const STAND = 4.5
/** Every road with robots that a line `side` metres off a path crosses, in order. */
export function crossingsOn(city: City, path: Path, side: number): Crossing[] {
  const robots = approaches(city), found: Crossing[] = []
  for (let d = 0; d < path.length; d += 0.5) {
    const p = path.sample(d), x = p.x - p.dz * side, z = p.z + p.dx * side
    const names = new Set(robots.filter((r) => distance(r.at, [x, z]) < NEAR).map((r) => r.street.name))
    if (!names.size) continue
    const on = city.streets.find((s) => s.kind === 'road' && names.has(s.name) && s.line.some((b, i) => {
      if (!i) return false
      const a = s.line[i - 1], len = distance(a, b) || 1
      // Roads that run beside the way are not crossed.
      return distance([x, z], nearestOnSegment([x, z], a, b)) < s.width / 2 && Math.abs((p.dx * (b[0] - a[0]) + p.dz * (b[1] - a[1])) / len) < 0.75
    }))
    if (!on) continue
    const last = found[found.length - 1]
    if (last && last.street === on.name && d - last.to < STAND) last.to = d
    else found.push({ from: d, to: d, street: on.name })
  }
  // Clipping a corner is not crossing.
  return found.filter((c) => c.to - c.from > 2.5)
}

/** How far past the kerb someone steps off, so they aren't stopped by it again. */
export const OFF = 0.01
const round = (d: number, length: number) => ((d % length) + length) % length

/** The next kerb ahead: how many metres off, and whose robots it waits for. `back` is how far from the edge they stop. */
export function kerbAhead(crossings: Crossing[], length: number, d: number, way: number, back: number) {
  let best: { room: number; street: string | undefined; /** Metres across, from where they wait. */ long: number } | null = null
  for (const c of crossings) {
    const far = round(((way > 0 ? c.from - back : c.to + back) - d) * way, length)
    // Standing at the edge, give or take a rounding error.
    const room = far > length - OFF / 2 ? 0 : far
    if (!best || room < best.room) best = { room, street: c.street, long: c.to - c.from + back }
  }
  return best
}
/** The crossing someone is in the middle of. */
export const crossingAt = (crossings: Crossing[], d: number, length: number) => { const at = round(d, length); return crossings.find((c) => at > c.from && at < c.to) }

/** Nobody waits for longer than the widest road gives them. */
export const MOST = 17
/** Someone on a shared street. Where they are follows only from the time, so everyone sees them in the same place. */
export type Stroll = { t: number; d: number; walking: boolean }
/** Moves them on to `t` seconds, waiting for every green man on the way. */
export function strollTo(s: Stroll, t: number, crossings: Crossing[], length: number, way: number, pace: number, back: number) {
  while (s.t < t) {
    const kerb = kerbAhead(crossings, length, s.d, way, back), there = kerb ? s.t + kerb.room / pace : Infinity
    if (there > t) { s.d = round(s.d + pace * way * (t - s.t), length); s.t = t; s.walking = true; return s }
    s.d = round(s.d + kerb!.room * way, length)
    const leaves = there + untilWalk(kerb!.street, there, Math.min(MOST, kerb!.long / pace))
    if (leaves > t) { s.t = t; s.walking = false; return s }
    s.t = leaves
    s.d = round(s.d + OFF * way, length)
  }
  return s
}
