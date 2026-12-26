/** What a place is called now. The player's own places change their name once they are theirs. */
import { HOMES, NAMES } from './path'
import type { Path } from './path'
import { CORNERS, momentAt } from './moments'
import type { Life } from './rules'
import type { Spot } from './places'

export function labelOf({ id, label }: Pick<Spot, 'id' | 'label'>, life: { path?: Path } | null): string {
  const path = life?.path
  if (!path) return label
  if (id === 'moment') { const about = life && momentAt(life as Life); return about ? CORNERS[about.moment.at] : 'Someone in the street' }
  if (id === 'home') return `Your ${HOMES[path.home].short}`
  if (id === 'mine' && path.shop) return `${NAMES[path.shop.name]}, your stall`
  if (id === 'shop' && path.shop?.shop) return `${NAMES[path.shop.name]}, your shop`
  return label
}
