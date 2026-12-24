/** Where taxis stop at Sea Point. In a file of its own because the shared street's server needs it too. */
import { onRoad } from '../city/layout'
import type { Spot } from '../life/places'
import { layLane } from '../life/route'
import { unpackRing } from '../shared/format'
import type { Pt } from '../shared/geometry'
import type { SeaPoint } from './load'

/** Beside the car park and the start of the promenade. */
const RANK: Pt = [-3008, -588]

/** On the pavement on the sea side of Beach Road, clear of the kerb. */
export function rank({ city }: Pick<SeaPoint, 'city'>): Spot {
  const on = onRoad(city, RANK, (s) => s.name === 'Beach Road')!, face: Pt = [-on.dir[1], on.dir[0]], out = on.street.width / 2 + 1.5
  return { id: 'town', label: 'Taxi: Long Street', at: [on.at[0] - face[0] * out, on.at[1] - face[1] * out], face }
}

/** Two lanes each way along Beach Road, the one nearest the kerb first. */
export function beachLanes({ city, shore }: Pick<SeaPoint, 'city' | 'shore'>) {
  // Down one half and back up the other. The turns at the ends are out of sight.
  const line = [...unpackRing(shore.file.out), ...unpackRing(shore.file.back)] as Pt[]
  return [-1.1, 1.9].map((off) => layLane(city, [...line, line[0]], off))
}
