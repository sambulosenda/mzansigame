/**
 * What is different about each day: load-shedding and the south-easter.
 * It depends only on the week and the day, so everyone in the city gets the same weather at the same time.
 */
import { THURSDAY, isFirstThursday } from './nights'

export type Outage = { from: number; to: number }
export type Forecast = { windy: boolean; outage: Outage | null }

/** Two and a half hours each, in minutes past midnight: over lunch, at sunset, and after dark. */
const SLOTS: Outage[] = [{ from: 12 * 60, to: 14.5 * 60 }, { from: 18 * 60, to: 20.5 * 60 }, { from: 19.5 * 60, to: 22 * 60 }]
const LUNCH = 0, SUNSET = 1, EVENING = 2

function dice(seed: number) {
  let s = Math.imul(seed, 0x9e3779b1) >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const known = new Map<number, Forecast[]>()
/** Seven days, Monday first. The first week is set by hand, so a new player meets both early and never at once. */
function plan(week: number): Forecast[] {
  const had = known.get(week)
  if (had) return had
  const days: Forecast[] = Array.from({ length: 7 }, () => ({ windy: false, outage: null }))
  if (week === 1) {
    days[0].outage = SLOTS[EVENING]; days[1].windy = true; days[3].outage = SLOTS[LUNCH]; days[4].windy = true; days[5].outage = SLOTS[SUNSET]
  } else {
    const r = dice(week), pick = (count: number) => {
      const left = [0, 1, 2, 3, 4, 5, 6]
      return Array.from({ length: count }, () => left.splice(Math.floor(r() * left.length), 1)[0])
    }
    for (const d of pick(2 + Math.floor(r() * 2))) days[d].windy = true
    for (const d of pick(2 + Math.floor(r() * 2))) days[d].outage = SLOTS[Math.floor(r() * SLOTS.length)]
  }
  // On a First Thursday the power stays on for the evening: any cut comes over lunch instead.
  if (isFirstThursday(week, THURSDAY) && days[THURSDAY - 1].outage) days[THURSDAY - 1].outage = SLOTS[LUNCH]
  known.set(week, days)
  return days
}

export const forecast = (week: number, day: number): Forecast => plan(week)[day - 1]

export function powerOn(week: number, day: number, time: number) {
  const { outage } = forecast(week, day)
  return !outage || time < outage.from || time >= outage.to
}

/** Strength of the wind from 0 to 1. The south-easter builds through the morning and eases late at night. */
export function windAt(week: number, day: number, time: number) {
  const h = time / 60
  if (!forecast(week, day).windy) return 0.12
  return 0.12 + 0.88 * Math.max(0.35, Math.min(1, (h - 5) / 7, (27 - h) / 6))
}

/** News worth telling the player when the clock moves from `was` to `now` on one day. Skipping ahead only tells the latest. */
export function news(week: number, day: number, was: number, now: number): 'soon' | 'off' | 'on' | null {
  const { outage } = forecast(week, day), passed = (at: number) => was < at && now >= at
  if (!outage) return null
  return passed(outage.to) ? 'on' : passed(outage.from) ? 'off' : passed(outage.from - 45) ? 'soon' : null
}
