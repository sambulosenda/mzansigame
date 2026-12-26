import type { City } from '../city/data'
import type { Pt } from '../shared/geometry'

/** The way a place's main street runs: Long Street in town, the longest street anywhere else. */
export function mainWay(city: City): Pt {
  const long = city.streets.filter((s) => s.name === 'Long Street').flatMap((s) => s.line)
  const size = (line: Pt[]) => Math.hypot(line[line.length - 1][0] - line[0][0], line[line.length - 1][1] - line[0][1])
  const line = long.length ? long : city.streets.reduce((p, q) => (size(q.line) > size(p.line) ? q : p)).line
  const a = line.reduce((p, q) => (q[1] < p[1] ? q : p)), b = line.reduce((p, q) => (q[1] > p[1] ? q : p)), len = Math.hypot(b[0] - a[0], b[1] - a[1])
  return [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
}

/** Furthest a wall is looked for, in metres. */
const FAR = 60
/** Metres to the walls ahead, behind, to the left and to the right. Each is the middle one of several looks, so an alley or a post doesn't count. */
export function wallsRound([x, z]: Pt, [ux, uz]: Pt, solid: (x: number, z: number) => boolean): [number, number, number, number] {
  const look = (dx: number, dz: number) => [-8, -4, 0, 4, 8].map((aside) => {
    let t = 0
    while (t < FAR && !solid(x - dz * aside + dx * t, z + dx * aside + dz * t)) t += 0.5
    return Math.max(2, t)
  }).sort((a, b) => a - b)[2]
  return [look(ux, uz), look(-ux, -uz), look(uz, -ux), look(-uz, ux)]
}
