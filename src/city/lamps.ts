/** Street lamps: where they stand, and which ones light the player's surroundings. */
import type { Pt } from '../shared/geometry'
import type { City } from './data'
import { onRoad } from './layout'
import type { V3 } from './mesher'
import { walkLine } from './props'

export type LampPost = { foot: V3; /** Unit step from the post towards the road. */ over: Pt; head: V3 }

/** Lamps put up for an evening, such as the strings over First Thursdays. `power` is a share of a street lamp's. */
export const festive: { at: V3; power: number }[] = []

/** Down both sides of Long Street in turn. Other places say where theirs are. */
export function lampPosts(city: City): LampPost[] {
  if (city.away) return city.away.posts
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

/** Bulbs of the tall double lamps down the middle of Adderley Street, and of the lanterns on St George's Mall. */
export function mallLamps({ props, ground }: City): [masts: V3[], lanterns: V3[]] {
  const each = (list: number[], bulbs: (x: number, y: number, z: number, out: Pt) => V3[]) => Array.from({ length: list.length / 3 }, (_, i) => {
    const x = list[i * 3] / 10, z = list[i * 3 + 1] / 10, a = (list[i * 3 + 2] * Math.PI) / 180
    return bulbs(x, ground.heightAt(x, z) + 0.2, z, [-Math.sin(a), Math.cos(a)])
  }).flat()
  return [each(props.masts, (x, y, z, out) => [-1.7, 1.7].map((t): V3 => [x + out[0] * t, y + 9.1, z + out[1] * t])), each(props.lanterns, (x, y, z) => [[x, y + 3.9, z]])]
}
