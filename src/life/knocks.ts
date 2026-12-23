/** What a car does to the player's day: a shout, a fright, or a trip to the clinic. */
import { SHOUTS } from '../player/road'
import type { Bump } from '../player/road'
import { clinicVisit, hurt, say, useLife } from './store'
import { powerOn } from './weather'

const pick = (from: string[]) => from[Math.floor(Math.random() * from.length)]

export function bumped(bump: Bump) {
  const { life } = useLife.getState()
  // Only looking around, or on a street with friends, where nobody has money or a day to lose.
  if (!life) return
  if (bump === 'miss') say(`“${pick(powerOn(life.week, life.day, life.time) ? SHOUTS.miss : [...SHOUTS.dark, ...SHOUTS.miss.filter((s) => !s.includes('robot'))])}”`)
  else hurt()
  if (bump === 'clip') say(`“${pick(SHOUTS.clip)}”`)
}
/** Back on their feet. After a bad knock, someone takes them to the clinic. */
export function recovered(hard: boolean) { if (hard && useLife.getState().life) clinicVisit() }
