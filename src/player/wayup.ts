import type { City } from '../city/data'
import { createPath } from '../city/props'
import type { Pt } from '../shared/geometry'
import { boundsOf } from './bounds'

/** Metres of pavement to lay out: a little more than anyone covers. */
const REACH = 190, STEP = 0.5
/** How far from the middle of the road the way may wander, along the pavement. */
const ACROSS = Array.from({ length: 19 }, (_, i) => 5.6 + i * 0.2)

/** A way up the pavement towards the mountain that keeps clear of everything solid, moving sideways as little as it can. */
export function wayUp(city: City): Pt[] {
  const path = createPath(city.route), bounds = boundsOf(city), up = city.route[0][1] > city.route[city.route.length - 1][1] ? -1 : 1, from = path.length * (up < 0 ? 0.62 : 0.38)
  const at = (i: number, k: number): Pt => { const p = path.sample(from + i * STEP * up); return [p.x + p.dz * ACROSS[k], p.z - p.dx * ACROSS[k]] }
  const rows = Math.round(REACH / STEP), came: number[][] = []
  let cost = ACROSS.map((a) => Math.abs(a - 7))
  for (let i = 0; i < rows; i++) {
    const back: number[] = []
    cost = ACROSS.map((a, k) => {
      let best = Infinity
      for (const j of [k, k - 1, k + 1]) if (cost[j] + Math.abs(j - k) * 0.4 < best) { best = cost[j] + Math.abs(j - k) * 0.4; back[k] = j }
      return best + Math.abs(a - 7) * 0.02 + (bounds.clear(...at(i, k)) ? 0 : 50)
    })
    came.push(back)
  }
  let k = cost.indexOf(Math.min(...cost))
  const way: Pt[] = []
  for (let i = rows - 1; i >= 0; i--) { way.unshift(at(i, k)); k = came[i][k] ?? k }
  return way
}
