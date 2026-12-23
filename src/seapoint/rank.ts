/** Where taxis stop at Sea Point. In a file of its own because the shared street's server needs it too. */
import { onRoad } from '../city/layout'
import type { Spot } from '../life/places'
import type { Pt } from '../shared/geometry'
import type { SeaPoint } from './load'

/** Beside the car park and the start of the promenade. */
const RANK: Pt = [-3008, -588]

/** On the pavement on the sea side of Beach Road, clear of the kerb. */
export function rank({ city }: Pick<SeaPoint, 'city'>): Spot {
  const on = onRoad(city, RANK, (s) => s.name === 'Beach Road')!, face: Pt = [-on.dir[1], on.dir[0]], out = on.street.width / 2 + 1.5
  return { id: 'town', label: 'Taxi: Long Street', at: [on.at[0] - face[0] * out, on.at[1] - face[1] * out], face }
}
