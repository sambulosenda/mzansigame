/** Where things are done on the mountain. */
import { onRoad } from '../city/layout'
import type { City } from '../city/data'
import { eatSpots } from '../life/places'
import type { Spot } from '../life/places'
import { layLane } from '../life/route'
import type { Pt } from '../shared/geometry'
import type { Mountain } from './load'
import { sunsetBench } from './top'

/** Taxis stop short of the station, on the side of the road above the city. */
const RANK: Pt = [-1512, 2756]
export function peakSpots({ city, top }: Pick<Mountain, 'city' | 'top'>) {
  const on = onRoad(city, RANK)!, out: Pt = on.dir[0] > 0 ? [on.dir[1], -on.dir[0]] : [-on.dir[1], on.dir[0]], off = on.street.width / 2 + 1.5, bench = sunsetBench(top)
  const spots: Spot[] = [
    { id: 'town', label: 'Taxi: Long Street', at: [on.at[0] + out[0] * off, on.at[1] + out[1] * off], face: [-out[0], -out[1]] },
    { id: 'up', label: 'Cable car', at: [-1453.6, 2805.2], face: [0.35, -0.94] },
    { id: 'down', label: 'Cable car down', at: [-1450.8, 3851.2], face: [0, -1] },
    { id: 'bench', label: 'Bench', at: [bench.at[0] + bench.face[0] * 0.9, bench.at[1] + bench.face[1] * 0.9], face: [-bench.face[0], -bench.face[1]], reach: 1.8 },
    // Whoever is close enough to talk to.
    { id: 'moment', label: '', at: [0, 0], face: [0, -1] },
    ...eatSpots(top.cafe),
  ]
  return { spots, spot: (id: Spot['id']) => spots.find((s) => s.id === id)!, bench }
}
export type PeakSpots = ReturnType<typeof peakSpots>

/** Along Tafelberg Road and back again. The turns at the ends are out of sight. */
export const tafelbergLane = (city: City) => { const line = city.streets[0].line, there = line[0][0] < line[line.length - 1][0] ? line : [...line].reverse(); return layLane(city, [...there, ...[...there].reverse(), there[0]], -1.8) }
