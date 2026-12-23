import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createCollider } from '../src/city/collider'
import { GOODS, answer, meet, middle } from '../src/life/haggle'
import type { Answer, Customer } from '../src/life/haggle'
import { findPlaces } from '../src/life/places'
import * as r from '../src/life/rules'
import type { Life } from '../src/life/rules'
import { ahead } from '../src/life/route'
import { moveCars, moveTaxis, startCars, startTaxis } from '../src/life/taxis'
import { unpackRing } from '../src/shared/format'
import type { CityFile, PropsFile, StreetsFile } from '../src/shared/format'
import { robotFor } from '../src/city/robots'
import { distance, inside } from '../src/shared/geometry'

const read = <T,>(name: string): T => JSON.parse(readFileSync(`public/city/${name}.json`, 'utf8'))
const streets = read<StreetsFile>('streets')
const near = read<CityFile>('buildings').near.map((b) => ({ ring: unpackRing(b.p), top: (b.g + b.h) / 10 }))
const places = findPlaces({
  route: unpackRing(streets.route), collider: createCollider(near), props: read<PropsFile>('props'),
  streets: streets.streets.map((s) => ({ name: s.n, kind: s.k, width: s.w / 10, oneway: !!s.oneway, line: unpackRing(s.p) })),
})

type Style = (c: Customer) => Answer
const eager: Style = () => 'take'
/** Reads what the customer says, as a person would, without seeing their limit. */
const canny: Style = (c) => (/just looking|for less|little cash/.test(c.line) ? 'take' : c.patience < 1 && c.ask < GOODS[c.good].tag ? 'take' : 'middle')

function work(s: Life, style: Style) {
  s = r.startShift(s)
  while (s.shift && !r.shiftOver(s.shift)) s = r.serve(s, style(s.shift.customer))!.life
  return r.endShift(s)
}
function eatUp(s: Life) {
  for (const meal of r.MENUS.cafe.slice(0, 3)) if (s.food < 45 && s.cash >= meal.price) s = r.eat(s, meal)
  return s
}
/** One player's day: walk, work, eat, ride home, sleep. */
function day(s: Life, style: Style, shifts: number) {
  s = eatUp(r.pass(s, 70, 4))
  for (let i = 0; i < shifts; i++) { if (!r.shiftBlock(s)) s = eatUp(work(s, style)) }
  if (s.cash >= r.FARE) s = r.boardTaxi(s)
  s = r.pass(s, Math.max(20, 18 * 60 - s.time))
  return r.sleep(eatUp(s))
}
function week(seed: number, style: Style, shifts: number) {
  let s = r.newLife(seed)
  while (!s.report) s = day(s, style, shifts)
  return s
}
const seeds = Array.from({ length: 200 }, (_, i) => i * 7919 + 1)

describe('a week on Long Street', () => {
  it('lets a player who works once a day and bargains sensibly nearly always make rent', () => {
    const kept = seeds.filter((k) => week(k, canny, 1).report!.kept).length
    expect(kept / seeds.length).toBeGreaterThan(0.85)
  })
  it('lets a player who never bargains make rent by working more', () => {
    const kept = seeds.filter((k) => week(k, eager, 2).report!.kept).length
    expect(kept / seeds.length).toBeGreaterThan(0.95)
  })
  it('takes the room from a player who doesn’t work, but never leaves them stuck', () => {
    let s = week(5, canny, 0)
    expect(s.lodging).toBe('dorm')
    s = { ...s, report: null }
    for (let i = 0; i < 14 && s.lodging === 'dorm'; i++) { s = { ...day(s, canny, 2), report: null }; if (s.cash >= r.RENT) s = r.payRent(s) }
    expect(s.lodging).toBe('room')
  })
  it('records every change to the balance and never goes below zero', () => {
    let s = r.newLife(9)
    for (let i = 0; i < 6; i++) {
      s = day(s, canny, 1)
      expect(s.cash).toBeGreaterThanOrEqual(0)
      expect(s.ledger.reduce((a, e) => a + e.amount, r.START_CASH)).toBe(s.cash)
    }
    expect(() => r.pay({ ...s, cash: 5 }, 'taxi', -r.FARE)).toThrow()
  })
  it('takes rent once a week only', () => {
    const s = r.payRent({ ...r.newLife(1), cash: 2000 })
    expect(r.payRent(s).cash).toBe(2000 - r.RENT)
    const after = r.sleep({ ...s, day: 7 })
    expect(after).toMatchObject({ week: 2, day: 1, rentPaid: false, lodging: 'room', cash: 2000 - r.RENT })
  })
  it('reads its own save, and refuses a damaged one', () => {
    const s = r.startShift({ ...r.newLife(3), time: 600 })
    expect(r.readLife(JSON.stringify(s))).toEqual(s)
    for (const bad of [null, '', '{', '{"v":1}', JSON.stringify({ ...s, cash: -4 }), JSON.stringify({ ...s, day: 9 }), JSON.stringify({ ...s, ledger: [null] }), JSON.stringify({ ...s, shift: { served: 0, customer: null, sales: [], lost: 0 } })]) expect(r.readLife(bad)).toBeNull()
  })
})

describe('bargaining', () => {
  it('never sells below cost, above the ticket, or for more than the customer has', () => {
    let k = 0
    const random = () => ((k = (k * 16807 + 11) % 2147483647) / 2147483647)
    for (let i = 0; i < 2000; i++) {
      let c = meet(random, i % 100)
      const good = GOODS[c.good], most = c.most
      for (let n = 0; ; n++) {
        expect(n).toBeLessThan(4)
        expect(middle(c)).toBeGreaterThanOrEqual(c.offer)
        const out = answer(c, (['middle', 'hold', 'take'] as const)[Math.floor(random() * 3)])
        if ('customer' in out) { expect(out.customer.offer).toBeGreaterThanOrEqual(c.offer); c = out.customer; continue }
        if ('sold' in out) { expect(out.sold).toBeGreaterThan(good.cost); expect(out.sold).toBeLessThanOrEqual(Math.min(most, good.tag)) }
        break
      }
    }
  })
})

describe('the taxi loop', () => {
  const { loop, spots } = places
  it('stays out of buildings and joins up', () => {
    for (let d = 0; d < loop.path.length; d++) {
      const a = loop.path.sample(d), b = loop.path.sample(d + 1)
      expect(near.some((n) => inside([a.x, a.z], n.ring))).toBe(false)
      expect(distance([a.x, a.z], [b.x, b.z])).toBeLessThan(1.5)
    }
  })
  it('puts every place in the open and out of each other’s reach', () => {
    for (const s of spots) {
      expect(near.some((n) => inside(s.at, n.ring))).toBe(false)
      for (const o of spots) if (o !== s) expect(distance(s.at, o.at)).toBeGreaterThan(7)
    }
  })
  it('leaves a stop once it has served it, even when it halted just short', () => {
    const taxis = startTaxis(loop).slice(0, 1)
    Object.assign(taxis[0], { d: loop.stops[1].d - 0.5, speed: 0, halt: 0.1, last: 1 })
    for (let t = 0; t < 8; t += 0.05) moveTaxis(loop, taxis, 0.05, { waiting: 1, riding: -1, off: -1, blocked: () => false }, 0)
    expect(ahead(loop, loop.stops[1].d, taxis[0].d)).toBeLessThan(80)
    expect(taxis[0].halt).toBeLessThanOrEqual(0)
  })
  it('picks the player up at any stop within a minute, and drops them at the next', () => {
    loop.stops.forEach((stop, k) => {
      const taxis = startTaxis(loop)
      let t = 0
      const run = (want: { waiting: number; riding: number; off: number }, done: () => boolean) => {
        const from = t
        while (!done() && t - from < 150) { moveTaxis(loop, taxis, 0.05, { ...want, blocked: () => false }, t); t += 0.05 }
        return t - from
      }
      expect(run({ waiting: k, riding: -1, off: -1 }, () => taxis.some((x) => x.halt > 0 && x.last === k))).toBeLessThan(60)
      const mine = taxis.findIndex((x) => x.halt > 0), off = (k + 1) % loop.stops.length
      expect(ahead(loop, taxis[mine].d, stop.d)).toBeLessThan(1)
      taxis[mine].halt = 0.6
      expect(run({ waiting: -1, riding: mine, off }, () => taxis[mine].halt > 1 && taxis[mine].last === off)).toBeLessThan(90)
    })
  })
})

it('sends taxis the legal way along every one-way street', () => {
  const { path } = places.loop
  const wrong: string[] = []
  for (let d = 0; d < path.length; d += 5) {
    const at = path.sample(d)
    for (const s of streets.streets) {
      if (!s.oneway || s.k !== 'road' || !s.n || !['Long Street', 'Loop Street', 'Riebeek Street'].includes(s.n)) continue
      const line = unpackRing(s.p)
      for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1], line[i]], len = distance(a, b), dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len
        const along = (at.x - a[0]) * dx + (at.z - a[1]) * dz, off = Math.abs((at.x - a[0]) * dz - (at.z - a[1]) * dx)
        if (along > 0 && along < len && off < 3 && at.dx * dx + at.dz * dz < -0.5) wrong.push(`${s.n} at ${Math.round(d)}`)
      }
    }
  }
  expect(wrong).toEqual([])
})

it('keeps traffic smooth, apart, and behind red robots', () => {
  const { loop } = places
  expect(loop.robots.length).toBeGreaterThan(8)
  for (const [lane, all, move] of [
    [loop, startTaxis(loop), (a: never[], t: number) => moveTaxis(loop, a, 0.05, { waiting: -1, riding: -1, off: -1, blocked: () => false }, t)],
    [loop.cars, startCars(loop), (a: never[], t: number) => moveCars(loop.cars, a, 0.05, () => false, t)],
  ] as const) {
    let waited = 0
    const lapped = all.map(() => 0)
    for (let t = 0; t < 400; t += 0.05) {
      const was = all.map((v) => ({ ...v }))
      move(all as never[], t)
      all.forEach((v, i) => {
        expect(Math.abs(v.speed - was[i].speed) / 0.05, `vehicle ${i} at ${t.toFixed(1)}`).toBeLessThan(7.6)
        lapped[i] += v.speed * 0.05
        if (v.speed < 0.2) waited++
        for (const r of lane.robots) if (robotFor(r.street, t) === 'stop' && ahead(lane, was[i].d, r.d) < 5 && ahead(lane, v.d, r.d) > 100) throw new Error(`${i} ran a red at ${t.toFixed(1)}`)
        for (const [k, o] of all.entries()) if (k !== i) expect(Math.min(ahead(lane, v.d, o.d), ahead(lane, o.d, v.d))).toBeGreaterThan(6)
      })
    }
    expect(waited).toBeGreaterThan(0)
    // Nobody gets stuck.
    for (const d of lapped) expect(d).toBeGreaterThan(900)
  }
}, 20_000)
