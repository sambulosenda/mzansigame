/** Where visitors stroll at the top: round loops made of the real paths. */
import { createPath } from '../city/props'
import type { Walk } from '../city/walks'
import { distance } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import type { Mountain, Way } from './load'

/** The shortest way along the paths between two places. */
export function route(ways: Way[], from: Pt, to: Pt): Pt[] {
  const spots: Pt[] = [], next: [number, number][][] = [], id = (p: Pt) => { let i = spots.findIndex((q) => distance(p, q) < 1.2); if (i < 0) { i = spots.length; spots.push(p); next.push([]) } return i }
  for (const { line } of ways) for (let i = 1; i < line.length; i++) { const a = id(line[i - 1]), b = id(line[i]), l = distance(line[i - 1], line[i]); if (a !== b) { next[a].push([b, l]); next[b].push([a, l]) } }
  const nearest = (p: Pt) => spots.reduce((best, q, i) => (next[i].length && distance(p, q) < distance(p, spots[best]) ? i : best), 0), start = nearest(from), end = nearest(to)
  const far = spots.map(() => Infinity), back = spots.map(() => -1), open = new Set([start])
  far[start] = 0
  while (open.size) {
    let i = -1
    for (const k of open) if (i < 0 || far[k] < far[i]) i = k
    open.delete(i)
    if (i === end) break
    for (const [k, l] of next[i]) if (far[i] + l < far[k]) { far[k] = far[i] + l; back[k] = i; open.add(k) }
  }
  const out: Pt[] = []
  for (let i = end; i >= 0; i = back[i]) out.unshift(spots[i])
  return out
}

/** Out of the station, past the café, round by the southern lookouts and back along the city side. */
const ROUND: Pt[] = [[-1449, 3856], [-1458, 3897], [-1456, 3911], [-1391, 3963.7], [-1352, 4003.7], [-1301, 4046.8], [-1271, 4044.5], [-1191, 3999], [-1239, 3941.6], [-1298.6, 3921.4], [-1358, 3951], [-1391, 3963.7], [-1424, 3929], [-1436, 3908], [-1442.3, 3875], [-1449, 3856]]
export function topWalks({ top }: Pick<Mountain, 'top'>): Walk[] {
  const ways = top.ways.filter((w) => w.up && w.kind !== 'wild'), join = (list: Pt[]) => list.slice(1).flatMap((p, i) => route(ways, list[i], p).slice(i ? 1 : 0))
  const both = (line: Pt[]) => createPath([...line, ...line.slice(0, -1).reverse()])
  return [{ path: createPath(join(ROUND)), each: 3, wide: 0.5 }, { path: both(join([ROUND[0], [-1442, 3897], ROUND[3]])), each: 1, wide: 0.5 }]
}
