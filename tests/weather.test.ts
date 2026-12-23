import { expect, it } from 'vitest'
import { robotClock } from '../src/city/robots'
import type { Loop } from '../src/life/route'
import { moveCars, startCars } from '../src/life/taxis'
import * as r from '../src/life/rules'
import { forecast, news, powerOn, windAt } from '../src/life/weather'

const weeks = Array.from({ length: 300 }, (_, i) => i + 1), days = [1, 2, 3, 4, 5, 6, 7]

it('gives every week two or three windy days and two or three power cuts, the same for everyone', () => {
  for (const w of weeks) {
    const all = days.map((d) => forecast(w, d))
    for (const n of [all.filter((d) => d.windy).length, all.filter((d) => d.outage).length]) { expect(n).toBeGreaterThanOrEqual(2); expect(n).toBeLessThanOrEqual(3) }
    expect(all).toEqual(days.map((d) => forecast(w, d)))
  }
  expect(new Set(weeks.map((w) => JSON.stringify(days.map((d) => forecast(w, d))))).size).toBeGreaterThan(200)
})
it('cuts the power for two and a half hours, and says so before, at the start and at the end', () => {
  const { outage } = forecast(1, 1)
  let off = 0
  const said: string[] = []
  for (let t = 1; t <= 1440; t++) { if (!powerOn(1, 1, t)) off++; const n = news(1, 1, t - 1, t); if (n) said.push(n) }
  expect(off).toBe(150)
  expect(said).toEqual(['soon', 'off', 'on'])
  expect(news(1, 1, outage!.from - 100, outage!.to + 5)).toBe('on')
  expect(news(1, 2, 0, 1440)).toBeNull()
})
it('keeps the wind between calm and a gale, without jumps', () => {
  for (const w of weeks.slice(0, 20)) for (const d of days) for (let t = 0; t < 1440; t += 5) {
    const now = windAt(w, d, t)
    expect(now).toBeGreaterThan(0); expect(now).toBeLessThanOrEqual(1)
    expect(Math.abs(windAt(w, d, t + 5) - now)).toBeLessThan(0.05)
  }
})
it('always leaves something to eat in a power cut', () => {
  const dark = { ...r.newLife(1), time: 20 * 60 }
  expect(powerOn(dark.week, dark.day, dark.time)).toBe(false)
  expect(r.MENUS.cafe.filter((m) => r.canMake(dark, m)).map((m) => m.name)).toEqual(['Three samoosas'])
  expect(r.MENUS.fruit.every((m) => r.canMake(dark, m))).toBe(true)
  expect(r.MENUS.table.every((m) => r.canMake(dark, m))).toBe(true)
})
it('makes traffic give way at every dark robot, then carry on', () => {
  const length = 600, lane = { path: { length } as never, limit: new Float32Array(length).fill(20), robots: [{ d: 200, street: 'Long Street' }, { d: 400, street: 'Wale Street' }] }
  const loop = { ...lane, cars: lane } as unknown as Loop, cars = startCars(loop).slice(0, 1)
  robotClock.on = false
  try {
    const stops = new Set<number>()
    let laps = 0
    for (let t = 0; t < 240; t += 0.05) {
      const was = cars[0].d
      moveCars(loop.cars, cars, 0.05, () => false, t)
      if (cars[0].d < was) { laps++; stops.clear() }
      if (cars[0].speed < 0.05) stops.add(Math.round(cars[0].d / 200))
      if (was < 590 && was > 580 && laps) expect(stops.size).toBe(2)
    }
    expect(laps).toBeGreaterThan(1)
  } finally { robotClock.on = true }
})
