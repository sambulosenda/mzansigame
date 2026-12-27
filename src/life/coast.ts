/** A day out on Chapman's Peak Drive: hiring the car, the toll, and what the road and its sunset do for someone. */
import { SUNSET } from './peak'
import { clamp, clock, mark, pass, pay, rand } from './rules'
import type { Life } from './rules'

/** A classic for the day is about four shifts’ pay. The toll is the real one for a light vehicle, from June 2026. */
export const HIRE = 580, TOLL = 68
/** When cars go out, late enough to be at the lookout for the sunset, and when they have to be back. */
export const OUT = { from: 8 * 60, to: 18.75 * 60 }, DUE = 21.5 * 60
/** Minutes to Hout Bay with the keys in hand, and back from either end of the road. */
export const THERE = 35, HOME = { hout: 35, noordhoek: 50 }
/** Game minutes in a real second behind the wheel. Slower than on foot, or the sun would be gone before the first bend. */
export const DRIVING = 0.12
const LIFT = 16, GLOW = 10
/** Marks the toll as paid for the day. */
const PAID = 'toll'

/** Why nobody can hire the car now, or nothing when they can. */
export function cantHire(s: Pick<Life, 'time' | 'cash'>): string | null {
  if (s.time < OUT.from) return `The hire office opens at ${clock(OUT.from)}.`
  if (s.time > OUT.to) return `The last car goes out at ${clock(OUT.to)}. Come back tomorrow.`
  if (s.cash < HIRE + TOLL) return `The car is ${rand(HIRE)} and the toll ${rand(TOLL)}. You have ${rand(s.cash)}, so save up a little more.`
  return null
}
export const hired = (s: Life): Life => pass(pay(s, 'things', -HIRE), THERE)
export const tollPaid = (s: Life) => s.did.includes(PAID)
/** Nobody is turned back for want of change: whoever spent it is let through. */
export const payToll = (s: Life): Life => (tollPaid(s) ? s : mark(pay(s, 'things', -Math.min(TOLL, s.cash)), PAID))
/** The first look at the view from the top of the road, once a day. */
export const sawPeak = (s: Life): Life => (s.did.includes('see:chapmans') ? s : { ...mark(s, 'see:chapmans'), mood: clamp(s.mood + LIFT) })
/** Staying for the sunset, once a day. */
export const sawSunset = (s: Life): Life => (s.did.includes('live:chapmans') ? s : { ...mark(s, 'live:chapmans'), mood: clamp(s.mood + GLOW) })
export const isSunset = (time: number) => time > SUNSET.from + 20 && time < SUNSET.to
export const drivenHome = (s: Life, end: keyof typeof HOME): Life => pass({ ...s, did: s.did.filter((m) => m !== PAID) }, HOME[end])
