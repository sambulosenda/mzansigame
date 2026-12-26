/** The cable car's rules: when it runs, what it costs, and what a day on Table Mountain does for someone. */
import type { SpotId } from './places'
import { clamp, clock, mark, pass, pay, rand } from './rules'
import type { Life } from './rules'
import { forecast } from './weather'

/** A return ticket at the price for South Africans. Coming down is always paid for. */
export const TICKET = 265
/** Minutes of the day a ride takes, with the wait for a car. */
export const RIDE_TIME = 12
/** Summer hours: the first car up, the last one up and the last one down. */
export const FIRST = 7.5 * 60, LAST_UP = 20 * 60, LAST_DOWN = 21 * 60
/** When the sun touches the sea, and how long people stay to watch. */
export const SUNSET = { from: 19.5 * 60, to: 20.4 * 60 }
const LIFT = 14

/** The south-easter closes the cableway for the whole day. */
export const tooWindy = (s: Pick<Life, 'week' | 'day'>) => forecast(s.week, s.day).windy
/** Why nobody can go up now, or nothing when they can. */
export function closed(s: Pick<Life, 'week' | 'day' | 'time'>): string | null {
  if (tooWindy(s)) return 'Too windy today. The cable car is closed.'
  if (s.time < FIRST) return `The first car goes up at ${clock(FIRST)}.`
  if (s.time >= LAST_UP) return `The last car up left at ${clock(LAST_UP)}.`
  return null
}
export const block = (s: Life) => closed(s) ?? (s.cash < TICKET ? `A return ticket is ${rand(TICKET)}, and you have ${rand(s.cash)}.` : null)

/** Up top. The view lifts everyone's mood, once a day. */
export function wentUp(s: Life): Life {
  const first = !s.did.includes('see:table'), t = pass(mark(pay(s, 'things', -TICKET), 'see:table'), RIDE_TIME)
  return first ? { ...t, mood: clamp(t.mood + LIFT) } : t
}
export const wentDown = (s: Life): Life => pass(s, RIDE_TIME)

/** What the arrow suggests on the mountain. */
export const nextStop = (s: Life, up: boolean): SpotId | null => (up ? (s.time > SUNSET.to ? 'down' : s.time > SUNSET.from - 60 && !s.did.includes('live:peak') ? 'bench' : null) : !closed(s) && s.cash >= TICKET && !s.did.includes('see:table') ? 'up' : 'town')
