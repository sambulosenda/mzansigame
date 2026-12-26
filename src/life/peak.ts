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

/** On foot it costs nothing: from Long Street to the lower station, up the steps of Platteklip Gorge, and down them again. `effort` is the energy it takes. */
export const WALK = { there: { minutes: 80, effort: 8 }, up: { minutes: 150, effort: 22 }, down: { minutes: 90, effort: 8 } }
/** Nobody starts up the gorge outside these hours, so all are at the top before the sun goes. */
export const CLIMB = { from: 6 * 60, to: 17 * 60 }
/** What climbing takes out of someone, so nobody drops halfway. */
const FIT = { energy: 40, food: 15 }
/** Marks someone who came up on foot and holds no ticket for the way down. */
const ON_FOOT = 'climbed'

/** Why nobody can climb now, or nothing when they can. */
export function cantClimb(s: Life): string | null {
  if (tooWindy(s)) return 'Too windy to climb today, and the cable car is closed.'
  if (s.time < CLIMB.from) return `Too dark to climb. Start from ${clock(CLIMB.from)}.`
  if (s.time > CLIMB.to) return `Too late to climb today. Start by ${clock(CLIMB.to)}.`
  if (s.food < FIT.food) return 'You’re too hungry to climb. Eat something first.'
  if (s.energy < FIT.energy) return 'You’re too tired to climb. Get some rest first.'
  return null
}
/** Why it makes no sense to set off from Long Street on foot, or nothing when it does. */
export function cantWalk(s: Life): string | null {
  if (tooWindy(s)) return 'Too windy on the mountain today. Try another day.'
  if (s.time + WALK.there.minutes > CLIMB.to) return `Too late to walk to the mountain today. Set off by ${clock(CLIMB.to - WALK.there.minutes)}.`
  return cantClimb({ ...s, time: Math.max(s.time, CLIMB.from), energy: s.energy - WALK.there.effort - 4, food: s.food - 7 })
}
/** The cable car runs, but this player hasn't the money for it. */
export const byFoot = (s: Life) => !closed(s) && s.cash < TICKET
/** Someone who climbed has no ticket down. At dusk, or worn out, they ride for nothing: nobody is left on the mountain. */
export const ridesDown = (s: Life) => !s.did.includes(ON_FOOT) || s.time >= SUNSET.from - 30 || s.energy < 25
export const climbed = (s: Life) => s.did.includes(ON_FOOT)

const walk = (s: Life, { minutes, effort }: { minutes: number; effort: number }) => pass(s, minutes, effort)
/** Up top. The view lifts everyone's mood, once a day. */
function seen(s: Life, then: (s: Life) => Life): Life {
  const first = !s.did.includes('see:table'), t = then(mark(s, 'see:table'))
  return first ? { ...t, mood: clamp(t.mood + LIFT) } : t
}
const down = (s: Life): Life => ({ ...s, did: s.did.filter((m) => m !== ON_FOOT) })
export const wentUp = (s: Life): Life => seen(pay(s, 'things', -TICKET), (t) => pass(t, RIDE_TIME))
export const wentDown = (s: Life): Life => pass(down(s), RIDE_TIME)
export const walkedThere = (s: Life): Life => walk(s, WALK.there)
export const climbedUp = (s: Life): Life => seen(s, (t) => walk(mark(t, ON_FOOT, 'live:gorge'), WALK.up))
export const climbedDown = (s: Life): Life => walk(down(s), WALK.down)

/** What the arrow suggests on the mountain. */
export const nextStop = (s: Life, up: boolean): SpotId | null => (up ? (s.time > SUNSET.to ? 'down' : s.time > SUNSET.from - 60 && !s.did.includes('live:peak') ? 'bench' : null) : !closed(s) && (s.cash >= TICKET || !cantClimb(s)) && !s.did.includes('see:table') ? 'up' : 'town')
