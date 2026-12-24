/** How the streets are used: lanes, parking bays, junctions and where traffic must stop. */
import { distance, nearestOnSegment } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import type { City, Street } from './data'
import { walkLine } from './props'

/** South Africa drives on the left. */
export const leftOf = ([dx, dz]: Pt): Pt => [dz, -dx]

const PARKED = ['Long Street', 'Loop Street', 'Bree Street', 'Church Street', 'Wale Street', 'Chiappini Street', 'Rose Street', 'Burg Street']
/** Width of a kerbside bay, and the length of one. */
export const BAY = 2.1, BAY_LENGTH = 6.2
/** Wale Street carries two lanes one way, so its narrow stretch by the cathedral has no room for bays. */
export const hasParking = (s: Street) => !!s.name && PARKED.includes(s.name) && s.width >= (s.name === 'Wale Street' && s.oneway ? 8.5 : 7)
/** Moving lanes between the parked cars. */
export const lanesOf = (s: Street) => Math.max(1, Math.round((s.width - (hasParking(s) ? BAY * 2 : 0)) / 3.4))

/** Works each answer out once per city: the search is slow on phones. */
export function once<T>(work: (city: City) => T) {
  const known = new WeakMap<City, T>()
  return (city: City): T => {
    const had = known.get(city) ?? work(city)
    known.set(city, had)
    return had
  }
}

export type Bay = { x: number; z: number; dx: number; dz: number; side: 1 | -1 }

/** Every kerbside parking bay, kept clear of corners. */
export const parkingBays = once((city: City): Bay[] => {
  const bays: Bay[] = []
  for (const s of city.streets) {
    if (!hasParking(s)) continue
    walkLine(s.line, BAY_LENGTH, ([x, z], [dx, dz]) => {
      for (const side of [-1, 1] as const) {
        const off = s.width / 2 - BAY / 2, px = x - dz * off * side, pz = z + dx * off * side
        if (city.streets.some((o) => o.name !== s.name && o.kind !== 'service' && o.line.some((q) => Math.hypot(q[0] - px, q[1] - pz) < 13))) continue
        bays.push({ x: px, z: pz, dx, dz, side })
      }
    }, 5)
  }
  return bays
})

export type On = { street: Street; at: Pt; dir: Pt; d: number }

/** Nearest point on a road people can drive on. */
export function onRoad(city: City, p: Pt, accept: (s: Street) => boolean = (s) => s.kind === 'road'): On | null {
  let best: On | null = null
  for (const street of city.streets) {
    if (!accept(street)) continue
    for (let i = 1; i < street.line.length; i++) {
      const a = street.line[i - 1], b = street.line[i], at = nearestOnSegment(p, a, b), d = distance(p, at), len = distance(a, b)
      if (len > 0.1 && (!best || d < best.d)) best = { street, at, dir: [(b[0] - a[0]) / len, (b[1] - a[1]) / len], d }
    }
  }
  return best
}

export type Junction = { at: Pt; a: { street: Street; dir: Pt }; b: { street: Street; dir: Pt } }

/** Places where two differently named roads meet, once each. */
export const junctions = once((city: City): Junction[] => {
  const seen = new Map<string, { street: Street; dir: Pt }[]>(), found: (Junction & { key: string })[] = []
  for (const street of city.streets) {
    if (street.kind !== 'road' || !street.name) continue
    street.line.forEach((p, i) => {
      const [q, r] = [street.line[Math.max(0, i - 1)], street.line[Math.min(street.line.length - 1, i + 1)]], len = distance(q, r) || 1
      const key = p.map((v) => Math.round(v * 5)).join(), here = { street, dir: [(r[0] - q[0]) / len, (r[1] - q[1]) / len] as Pt }
      for (const other of seen.get(key) ?? []) {
        const pair = [street.name, other.street.name].sort().join('|')
        if (other.street.name === street.name || found.some((f) => f.key === pair && distance(f.at, p) < 25)) continue
        found.push({ key: pair, at: p, a: other, b: here })
      }
      seen.set(key, [...(seen.get(key) ?? []), here])
    })
  }
  return found
})

export type Approach = On & { /** The way traffic is heading. */ to: Pt }

/** Where traffic waits at each mapped set of lights. */
export const approaches = once((city: City): Approach[] => {
  const { signals } = city.props, meets = junctions(city), out: Approach[] = []
  for (let i = 0; i < signals.length; i += 2) {
    const on = onRoad(city, [signals[i] / 10, signals[i + 1] / 10])
    if (!on || on.d > 6) continue
    let to = on.dir
    if (!on.street.oneway) {
      const near = meets.filter((j) => j.a.street.name === on.street.name || j.b.street.name === on.street.name)
        .map((j) => ({ at: j.at, d: distance(j.at, on.at) })).filter((j) => j.d > 0.5 && j.d < 40).sort((p, q) => p.d - q.d)[0]
      if (near && (near.at[0] - on.at[0]) * to[0] + (near.at[1] - on.at[1]) * to[1] < 0) to = [-to[0], -to[1]]
    }
    if (!out.some((o) => distance(o.at, on.at) < 5 && o.to[0] * to[0] + o.to[1] * to[1] > 0.7)) out.push({ ...on, to })
  }
  return out
})
