/**
 * Three small things to do each day: one for work, one to eat and one around town.
 * They depend only on the week and the day, so everyone in the city has the same three.
 * What the player has done is a list of marks, added by the rules when it happens.
 */
import { EATERIES, RESTAURANT } from '../city/listing'
import type { Kitchen } from '../city/listing'
import type { SpotId } from './places'
import { isFirstThursday } from './nights'

export type Task = { text: string; /** Where or when, in a few words. */ hint: string; /** Any of these marks count. */ marks: string[]; /** How many different ones it takes. */ need: number; /** Where the arrow can lead, if it is a place on the map. */ spot?: SpotId }
/** Mood for each one, and what the street gives you for all three. */
export const LIFT = 5, BONUS = 40
/** The mark that says all three were rewarded today. */
export const ALL = 'all'

const task = (text: string, hint: string, marks: string | string[], spot?: SpotId, need = 1): Task => ({ text, hint, marks: [marks].flat(), need, spot })
export const ate = (name: string) => `eat:${name}`

const SUNDAY = 7
type Choice = Task & { /** Not on these days. */ not?: (day: number) => boolean }
const WORK: Choice[] = [
  task('Work a shift for Auntie Joy', 'Greenmarket Square, 08:00 to 14:00', 'stall', 'stall'),
  task('Do a round as the gaatjie', 'Long and Longmarket, 06:00 to 14:00', 'taxi', 'crew'),
  task('Make coffee for Lindiwe', 'Church Street, 06:30 to 14:00', 'cart', 'cart'),
  task('Sell to at least four people at the stall', 'Greenmarket Square, 08:00 to 14:00', 'stall:good', 'stall'),
  task('Finish a coffee shift without losing a customer', 'Church Street, 06:30 to 14:00', 'cart:good', 'cart'),
]
const sells = (kitchen: Kitchen) => EATERIES.find((e) => e.kitchen === kitchen)!.name, door = (kitchen: Kitchen): SpotId => `food${EATERIES.findIndex((e) => e.kitchen === kitchen)}`
const EAT: Choice[] = [
  task('Eat half a steak gatsby', `${sells('fish')}, from 09:00`, ate('Half a steak gatsby'), door('fish')),
  task('Have vetkoek and mince', `${sells('buffet')}, by Longmarket Street`, ate('Vetkoek and mince'), door('buffet')),
  task('Eat a roast mealie', 'Fruit stall on the square', ate('Roast mealie'), 'fruit'),
  task('Drink a cold ginger beer', 'Fruit stall on the square', ate('Cold ginger beer'), 'fruit'),
  task('Share a pot of rooibos', `${RESTAURANT}, from 11:00`, ate('Pot of rooibos'), 'eat'),
  task('Try the malva pudding', `${RESTAURANT}, from 11:00`, ate('Malva pudding and custard'), 'eat'),
  task('Get three samoosas', `${sells('curry')}, from 10:00`, ate('Three samoosas'), door('curry')),
]
const TOWN: Choice[] = [
  task('Phone home', 'From your room', 'phone', 'home'),
  { ...task('Be out in the street for the noon gun', 'Anywhere, at 12:00', 'gun'), not: (day) => day === SUNDAY },
  task('Ride a taxi', 'Wait at any taxi sign', 'ride'),
  task('Walk to Greenmarket Square', 'Down Shortmarket or Longmarket Street', 'see:square', 'stall'),
  task('Walk to the top of Long Street', 'Up towards the mountain', 'see:top', 'stop3'),
  task('Stroll down the Church Street mall', 'From Long Street to Burg Street', 'see:mall'),
  task('Go and see the flower sellers', 'Trafalgar Place, off Adderley Street', 'see:flowers'),
]
/** On a First Thursday there is only one place to be. */
const NIGHT_OUT = task('Visit two galleries tonight', 'Church Street, 17:00 to 21:00', ['gallery0', 'gallery1', 'gallery2', 'gallery3'], 'gallery0', 2)

/** Steps through a list so nothing comes back until the rest have had a turn. The step has no factor in common with the length. A stand-in comes from further along, so it isn’t yesterday’s or tomorrow’s. */
const turn = (list: Choice[], n: number, step: number, day: number) => {
  const pick = list[(n * step) % list.length]
  return pick.not?.(day) ? list[(n * step + 3) % list.length] : pick
}
export function tasksFor(week: number, day: number): Task[] {
  const n = (week - 1) * 7 + day - 1
  return [turn(WORK, n, 2, day), turn(EAT, n, 3, day), isFirstThursday(week, day) ? NIGHT_OUT : turn(TOWN, n, 5, day)]
}

export const progress = (t: Task, did: string[]) => Math.min(t.need, t.marks.filter((m) => did.includes(m)).length)
export const isDone = (t: Task, did: string[]) => progress(t, did) >= t.need
