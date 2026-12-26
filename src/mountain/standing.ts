/** Where the people to talk to at the top stand. */
import type { City } from '../city/data'
import { boundsOf } from '../player/bounds'
import { distance, nearestOnSegment } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import type { Way } from './load'
import { LOCALS, isUp } from './people'
import { dirOf, go, left } from './top'

/** Where each of them really stands: on open ground, facing the nearest path. */
export function standAll(city: City, ways: Way[], time: () => number) {
  const paths = ways.filter((w) => w.up && w.kind !== 'wild')
  return LOCALS.map((who) => {
    const at = boundsOf(city).free(...who.at)
    let on: Pt = at, gap = Infinity
    for (const { line } of paths) for (let i = 1; i < line.length; i++) { const q = nearestOnSegment(at, line[i - 1], line[i]), d = distance(at, q); if (d < gap && d > 0.7) { gap = d; on = q } }
    const way = dirOf(at, on), side = left(way)
    // Whoever is with them stands beside them, half turned towards them.
    const beside = [1, -1].map((s) => go(go(at, side, s * 0.85), way, 0.15)).find((p) => boundsOf(city).clear(...p)) ?? go(at, side, 0.85)
    return { who, at, way, beside, turned: dirOf(beside, go(at, way, 1.4)), front: go(at, way, 1.3), there: () => isUp(who, time()) }
  })
}
