/** Friends in the same part of the city, for the maps. */
import { AREAS, nameOf } from '../friends/protocol'
import { shared, useFriends } from '../friends/shared'
import { useLife } from '../life/store'

export const MATE = '#8c1f5c'
export function matesNow() {
  if (!shared.now) return []
  const { slot, people } = useFriends.getState(), area = AREAS.indexOf(useLife.getState().area)
  return shared.now.walkers.filter((w) => w.slot !== slot && w.area === area).map((w) => { const p = people.find((o) => o.slot === w.slot); return { x: w.x, z: w.z, name: p ? nameOf(p.nick) : '' } })
}
