/** Where people walk on St George's Mall and Adderley Street: loops down one side and back up the other, round whatever stands in the way. */
import { distance } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { unpackRing } from '../shared/format'
import type { PropsFile } from '../shared/format'
import type { City } from './data'
import { createPath } from './props'
import type { Path } from './props'

export type Walk = { path: Path; /** People of each kind on it. */ each: number; /** Metres they spread across it, half a metre unless it says so. */ wide?: number; /** How many times faster than a walk runners go here. */ run?: number }

/** Mountain to sea. */
const DOWN: Pt = [0.65, -0.76]

type Thing = { at: Pt; r: number }
/** Everything on the pavement worth walking round, and how far to keep from its middle. */
export function thingsInTheWay(props: PropsFile): Thing[] {
  const read = (list: number[], size: 2 | 3, r: number) => Array.from({ length: list.length / size }, (_, i): Thing => ({ at: [list[i * size] / 10, list[i * size + 1] / 10], r }))
  return [
    ...read(props.kiosks, 3, 2.7), ...read(props.flowers, 3, 2.1), ...read(props.lanterns, 3, 0.55), ...read(props.trees, 2, 0.6), ...read(props.palms, 2, 0.6),
    ...read(props.bollards, 2, 0.45), ...read(props.bins, 2, 0.6),
  ]
}

/** The middle of the paving in pieces that run this way, joined into one line. */
function middleOf(city: Pick<City, 'props'>, kind: 'mall' | 'side', way: Pt): Pt[] {
  const along = (p: Pt) => p[0] * way[0] + p[1] * way[1]
  return city.props.paved.filter((p) => p.k === kind)
    .map(({ l, r }) => { const right = unpackRing(r); return unpackRing(l).map((p, i): Pt => [(p[0] + right[i][0]) / 2, (p[1] + right[i][1]) / 2]) })
    .filter((line) => line.length > 2 && (along(line[line.length - 1]) - along(line[0])) / distance(line[0], line[line.length - 1]) > 0.7)
    .sort((a, b) => along(a[0]) - along(b[0])).flat()
}

/** A loop `half` metres either side of a line, bent round things and kept off walls. */
export function loopRound(line: Pt[], half: number, things: Thing[], solid: (x: number, y: number, z: number) => boolean): Path {
  const middle = createPath(line), n = Math.floor(middle.length)
  const at = Array.from({ length: n }, (_, i) => middle.sample(i + 0.5))
  const side = (k: 1 | -1) => {
    const near = things.map((t) => {
      let best = Infinity, d = 0
      at.forEach((p, i) => { const gap = distance([p.x, p.z], t.at); if (gap < best) { best = gap; d = i } })
      return { d, off: (t.at[0] - at[d].x) * -at[d].dz + (t.at[1] - at[d].z) * at[d].dx, r: t.r + 0.35, best }
    }).filter((t) => t.best < half + 5)
    const off = at.map((p, i) => {
      const free = (o: number) => near.every((t) => Math.abs(t.d - i) > t.r + 1.5 || Math.abs(o - t.off) > t.r) && [-0.45, 0.45].every((w) => !solid(p.x - p.dz * (o + w), 0, p.z + p.dx * (o + w)))
      for (let far = 0; far < half + 6; far += 0.25) for (const o of [half * k - far * k, half * k + far * k]) if (free(o)) return o
      return half * k
    })
    // Drift from one line to the next rather than stepping sideways.
    return off.map((_, i): Pt => {
      let sum = 0, many = 0
      for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) { sum += off[j]; many++ }
      return [at[i].x - at[i].dz * (sum / many), at[i].z + at[i].dx * (sum / many)]
    })
  }
  const out = side(1), back = side(-1).reverse()
  return createPath([...out, ...back, out[0]])
}

export function buildWalks(city: City): Walk[] {
  const things = thingsInTheWay(city.props), up: Pt = [-DOWN[0], -DOWN[1]], round = (line: Pt[], half: number) => loopRound(line, half, things, city.collider.solidAt)
  const mall = middleOf(city, 'mall', DOWN)
  return [
    { path: round(mall, 3.4), each: 6 }, { path: round(mall, 6), each: 5 },
    { path: round(middleOf(city, 'side', DOWN), 0.9), each: 4 }, { path: round(middleOf(city, 'side', up), 0.9), each: 3 },
  ]
}
