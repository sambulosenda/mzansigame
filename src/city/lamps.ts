/** Street lamps: where they stand, and which ones light the player's surroundings. */
import type { Pt } from '../shared/geometry'
import type { City } from './data'
import { onRoad } from './layout'
import type { V3 } from './mesher'
import { walkLine } from './props'

export type LampPost = { foot: V3; /** Unit step from the post towards the road. */ over: Pt; head: V3 }

/** Lamps put up for an evening, such as the strings over First Thursdays. `power` is a share of a street lamp's. */
export const festive: { at: V3; power: number }[] = []

/** Down both sides of Long Street in turn. */
export function lampPosts(city: City): LampPost[] {
  const out: LampPost[] = []
  walkLine(city.route, 32, (p, d, i) => {
    const side = i % 2 ? 1 : -1, x = p[0] - d[1] * 6.1 * side, z = p[1] + d[0] * 6.1 * side, y = city.ground.heightAt(x, z)
    const road = onRoad(city, [x, z])
    if (city.collider.solidAt(x, y + 1, z) || (road && road.d < road.street.width / 2 + 0.2)) return
    const over: Pt = [d[1] * side, -d[0] * side]
    out.push({ foot: [x, y, z], over, head: [x + over[0] * 1.55, y + 7.05, z + over[1] * 1.55] })
  })
  return out
}
