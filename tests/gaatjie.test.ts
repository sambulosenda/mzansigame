import { describe, expect, it } from 'vitest'
import * as g from '../src/life/gaatjie'
import type { Trip } from '../src/life/gaatjie'
import * as r from '../src/life/rules'
import type { Life } from '../src/life/rules'

/** How someone works: calls per stop, and how often the change is wrong. */
type Style = { calls: number; short: number; over: number }
const good: Style = { calls: 2, short: 0, over: 0 }, sloppy: Style = { calls: 1, short: 0.2, over: 0.15 }

function round(s: Life, style: Style, check: (t: Trip) => void = () => {}) {
  s = r.startTrip(s)
  let n = 0
  while (s.trip && !g.tripOver(s.trip)) {
    for (let i = 0; i < style.calls; i++) { s = r.callOut(s)?.life ?? s; check(s.trip!) }
    s = r.pullOff(s)
    while (s.trip!.hands.length) {
      const owed = g.changeFor(s.trip!.hands[0]), luck = ((n++ * 7919) % 100) / 100
      if (luck < style.short && !s.trip!.hands[0].short && owed) s = r.handBack(s, owed - 1)!.life
      else s = r.handBack(s, luck > 1 - style.over ? owed + 5 : owed)!.life
      check(s.trip!)
    }
    s = r.reachStop(s)!.life
    check(s.trip!)
  }
  return r.endTrip(s)
}
const morning = (seed: number): Life => ({ ...r.newLife(seed), time: 540 })
const seeds = Array.from({ length: 200 }, (_, i) => i * 7919 + 1)
const mean = (all: number[]) => all.reduce((a, b) => a + b, 0) / all.length
const wage = (style: Style) => mean(seeds.map((k) => round(morning(k), style).cash - r.START_CASH))

function week(seed: number, style: Style, shifts: number) {
  let s = r.newLife(seed)
  const eat = () => { for (const meal of r.MENUS.cafe.slice(0, 3)) if (s.food < 45 && s.cash >= meal.price) s = r.eat(s, meal) }
  while (!s.report) {
    s = r.pass(s, 70, 4); eat()
    for (let i = 0; i < shifts; i++) if (!r.shiftBlock(s, 'taxi')) { s = round(s, style); eat() }
    s = r.pass(s, Math.max(20, 18 * 60 - s.time)); eat()
    s = r.sleep(s)
  }
  return s
}

describe('a round as the gaatjie', () => {
  it('pays about as much as a shift at the stall', () => {
    const pay = wage(good)
    expect(pay).toBeGreaterThan(200)
    expect(pay).toBeLessThan(290)
  })
  it('covers the week for someone who works once a day, or twice when they make mistakes', () => {
    expect(seeds.filter((k) => week(k, good, 1).report!.kept).length / seeds.length).toBeGreaterThan(0.85)
    expect(seeds.filter((k) => week(k, sloppy, 2).report!.kept).length / seeds.length).toBeGreaterThan(0.95)
  })
  it('never overfills the taxi, and everyone is off by the end', () => {
    for (const k of seeds) {
      let last: Trip | null = null
      const s = round(morning(k), { calls: 5, short: 0.2, over: 0.2 }, (t) => { last = t; expect(g.seated(t)).toBeLessThanOrEqual(g.SEATS); expect(g.goodTrip(t)).toBe(true) })
      expect(g.seated(last!)).toBe(0)
      expect(s).toMatchObject({ trip: null, shiftsToday: 1 })
      expect(s.ledger.reduce((a, e) => a + e.amount, r.START_CASH)).toBe(s.cash)
    }
  })
  it('takes the fare for everyone it carried', () => {
    for (const k of seeds.slice(0, 40)) { let t: Trip; round(morning(k), good, (x) => { t = x }); expect(t!.takings).toBe(t!.carried * g.FARE) }
  })
  it('asks again when the change is short, and takes extra change out of your share', () => {
    const t: Trip = { ...g.openTrip(() => 0.5), moving: true, hands: [{ people: 2, given: 50, short: false }], takings: 100 }
    const short = g.giveChange(t, 25)!
    expect(short).toMatchObject({ result: 'short', trip: { takings: 100, lost: 0, hands: [{ people: 2, given: 50, short: true }] } })
    expect(g.giveChange(short.trip, 26)).toMatchObject({ result: 'right', trip: { takings: 124, lost: 0, hands: [] } })
    expect(g.giveChange(t, 30)).toMatchObject({ result: 'over', trip: { takings: 124, lost: 4 } })
    expect(g.giveChange(t, -1)).toBeNull()
  })
  it('makes someone at the stop give up when the fares are late, and no one get in until they are settled', () => {
    const t: Trip = { ...g.openTrip(() => 0.5), moving: true, hands: [{ people: 1, given: 20, short: false }], kerb: [2, 1, 1] }
    const { trip, gone } = g.arrive(t)
    expect(gone).toBe(2)
    expect(g.canCall(trip)).toBe(false)
    expect(g.canCall(g.giveChange(trip, 8)!.trip)).toBe(true)
  })
  it('hands over enough money every time, and change the bag can make', () => {
    let k = 1
    const random = () => ((k = (k * 16807 + 11) % 2147483647) / 2147483647)
    for (let i = 0; i < 500; i++) for (const h of g.depart({ ...g.openTrip(random), aboard: [1, 2, 3].map((people) => ({ people, off: 3, paid: false })) }, random).hands) expect(g.changeFor(h)).toBeGreaterThan(0)
  })
  it('is saved half way, and a damaged round is refused', () => {
    const s = r.pullOff(r.callOut(r.startTrip(morning(3)))!.life)
    expect(r.readLife(JSON.stringify(s))).toEqual(s)
    expect(r.readLife(JSON.stringify({ ...s, trip: { ...s.trip, takings: -5 } }))).toBeNull()
    expect(r.readLife(JSON.stringify({ ...s, trip: { ...s.trip, hands: [{ people: 9, given: 20, short: false }] } }))).toBeNull()
    const { trip: _, ...old } = r.newLife(3)
    expect(r.readLife(JSON.stringify(old))!.trip).toBeNull()
  })
})

it('gives the seats of people who climb out to those still waiting', () => {
  const full: g.Trip = { ...g.openTrip(() => 0.5), calls: g.PATIENCE, kerb: [2], aboard: [{ people: 3, off: 5, paid: false }, { people: 11, off: 6, paid: true }] }
  expect(g.call(full, () => 0.1, 60)).toMatchObject({ left: 3, came: [2] })
})
