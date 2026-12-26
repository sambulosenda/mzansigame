/** The rules of a week lived on a shared street, where the clock is the same for everyone. What rules.ts says about money, food and beds holds here too. */
import { isServing } from '../city/eateries'
import { EATERIES } from '../city/listing'
import { EATS } from './eats'
import * as rules from './rules'
import type { Life, Meal } from './rules'
import { powerOn } from './weather'

export type Post = 'stall' | 'cart' | 'taxi'
/** Work stops when people start going to bed. With only so many shifts to a day, each week holds about as much money as one played alone. */
export const WORK_ENDS = rules.BEDTIME, SHIFTS = 3
const OPENS: Record<Post, number> = { stall: rules.STALL.opens, cart: rules.CART.opens, taxi: rules.ROUND.opens }
/** What serving one customer, or one stop in the taxi, takes out of you: the effort, and the time it would take alone, since the clock doesn't jump here. */
const TOLL: Record<Post, number> = { stall: 4.5 + (2.5 * rules.STALL.minutesEach) / 60, cart: 3.4 + (2.5 * rules.CART.minutesEach) / 60, taxi: 4 + (2.5 * rules.ROUND.minutesEach) / 60 }
/** Milliseconds in bed until morning: when everyone here has turned in, and when somebody is still up. */
export const NIGHT = { all: 3000, alone: 60_000 }

const clamp = (v: number) => Math.min(100, Math.max(0, v))
export const isNight = (minutes: number) => minutes >= rules.BEDTIME || minutes < rules.WAKE
/** After a night's sleep, only someone worn out can sleep again before morning. */
export const canTurnIn = (energy: number, slept: boolean, minutes: number) => energy < 35 || (isNight(minutes) && !slept)

/** Why someone can't start work now, or null. */
export function workBlock(l: Pick<Life, 'food' | 'energy' | 'cash' | 'shiftsToday'>, post: Post, minutes: number): string | null {
  if (minutes >= WORK_ENDS) return 'Work is over for today.'
  if (minutes < OPENS[post]) return `Too early. Work starts at ${rules.clock(OPENS[post])}.`
  if (l.shiftsToday >= SHIFTS) return 'That’s enough work for one day. Sleep first.'
  if (l.food < rules.FIT.food && !rules.broke(l as Life)) return 'You’re too hungry to work. Eat something first.'
  if (l.energy < rules.FIT.energy) return 'You’re too tired to work. Get some rest first.'
  return null
}
/** Starts a shift. Someone with neither food nor money gets lunch from whoever they work for. */
export const clockOn = (l: Life): Life => ({ ...l, food: rules.broke(l) ? 35 : l.food, shiftsToday: l.shiftsToday + 1 })
export const toll = (l: Life, post: Post, mood = 0): Life => ({ ...l, energy: clamp(l.energy - TOLL[post]), mood: clamp(l.mood + mood) })

/** Lets time go by. Lying down gives back what a rest does alone. */
export function live(l: Life, minutes: number, resting: boolean): Life {
  const t = rules.pass({ ...l, time: 0 }, minutes)
  return { ...t, time: l.time, energy: resting ? clamp(l.energy + (rules.napGain(l) / 120) * minutes) : t.energy }
}
export function eat(l: Life, meal: Meal): Life {
  if (l.cash < meal.price) return l
  const t = rules.pay(l, 'food', -meal.price)
  return { ...t, food: clamp(t.food + meal.food), energy: clamp(t.energy + meal.energy), mood: clamp(t.mood + meal.mood) }
}
export const phone = (l: Life): Life => (l.phoned ? l : { ...l, phoned: true, mood: clamp(l.mood + 14) })
/** The fruit stall, or one of the places in `EATERIES`, where people order at the till. */
export type EatAt = 'fruit' | number
/** What is sold there, or nothing if there is no such place. */
export const menuOf = (at: unknown): Meal[] => (at === 'fruit' ? rules.MENUS.fruit : Number.isInteger(at) ? EATS[EATERIES[at as number]?.kitchen] ?? [] : [])
export const openToEat = (at: EatAt, minutes: number) => (at === 'fruit' ? rules.shopOpen(minutes) : isServing(EATERIES[at], minutes))
/** Whether something can be made at this hour on the shared street's day. */
export const canCook = (meal: Meal, day: number, minutes: number) => !meal.hot || powerOn(Math.ceil(day / 7), ((day - 1) % 7) + 1, minutes)
/** Somewhere with a proper bite for this much money, now. */
export const feeds = (at: EatAt, cash: number, day: number, minutes: number) => openToEat(at, minutes) && menuOf(at).some((m) => m.food >= 20 && m.price <= cash && canCook(m, day, minutes))

/** The nights left until rent is due, the next one included. */
export const nightsLeft = (day: number) => 8 - day
