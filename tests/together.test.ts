import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createStreet } from '../server/street'
import { EATERIES } from '../src/city/listing'
import { readCity } from '../src/city/data'
import { timeOn } from '../src/friends/protocol'
import { findPlaces } from '../src/life/places'
import type { SpotId } from '../src/life/places'
import { DORM, RENT, newLife } from '../src/life/rules'
import type { Life } from '../src/life/rules'
import { feeds, live, workBlock } from '../src/life/together'

const read = (n: string) => JSON.parse(readFileSync(`public/city/${n}.json`, 'utf8'))
const places = findPlaces(readCity({ ground: read('ground'), mountain: read('mountain'), buildings: read('buildings'), streets: read('streets'), props: read('props') }))
const { at, face } = places.spot('seapoint'), part = { x0: -1e4, x1: 1e4, z0: -1e4, z1: 1e4, rank: { at, face } }
type Street = ReturnType<typeof createStreet>
const stand = (s: Street, slot: number, spot: SpotId) => { const [x, z] = places.spot(spot).at; Object.assign(s.get(slot)!, { x, z }) }
const open = (...lives: Partial<Life>[]) => {
  const s = createStreet(places, [part, part])
  lives.forEach((l, i) => { s.enter({}, { ...newLife(0), ...l }); stand(s, i, 'home') })
  return s
}
const wait = (s: Street, seconds: number) => { for (let i = 0; i < seconds * 10; i++) s.pass(100) }
const clock = (s: Street) => timeOn(s.ms + s.company().skipped)

describe('eating', () => {
  const buffet = EATERIES.findIndex((e) => e.kitchen === 'buffet'), coffee = EATERIES.findIndex((e) => e.kitchen === 'coffee')
  it('sells food to whoever is there and can pay', () => {
    const s = open({ cash: 70, food: 10 })
    s.live(0, { eat: buffet, meal: 1 })
    expect(s.mine(0).cash, 'too far away').toBe(70)
    stand(s, 0, `till${buffet}`)
    for (const bad of [null, 'eat', {}, { eat: buffet }, { eat: buffet, meal: 9 }, { eat: buffet, meal: -1 }, { eat: 'table', meal: 0 }, { eat: 'toString', meal: 0 }, { eat: 99, meal: 0 }, { eat: -1, meal: 0 }, { eat: 0.5, meal: 0 }, { eat: coffee, meal: 0 }, { eat: 'fruit', meal: 0 }]) s.live(0, bad)
    expect(s.mine(0).cash).toBe(70)
    for (let i = 0; i < 3; i++) s.live(0, { eat: buffet, meal: 1 })
    expect(s.mine(0)).toMatchObject({ cash: 6, food: 78 })
    expect(s.changes().map((c) => [c.kind, c.amount, c.life.cash])).toEqual([['food', -32, 38], ['food', -32, 6]])
    stand(s, 0, 'fruit')
    s.get(0)!.life = { ...s.get(0)!.life, cash: 15 }
    s.live(0, { eat: 'fruit', meal: 0 })
    expect(s.mine(0).cash).toBe(0)
  })
  it('knows where a meal can be had for the money', () => {
    expect(feeds(buffet, 40, 6, 720)).toBe(true)
    expect(feeds(buffet, 20, 6, 720)).toBe(false)
    expect(feeds(buffet, 400, 6, 23 * 60)).toBe(false)
  })
})

describe('work', () => {
  it('needs strength, food and daylight, and three shifts are enough', () => {
    const l = newLife(0), noon = 720
    expect(workBlock(l, 'stall', noon)).toBeNull()
    expect(workBlock(l, 'stall', 18 * 60)).toMatch(/over/)
    expect(workBlock(l, 'stall', 7 * 60)).toMatch(/early/)
    expect(workBlock({ ...l, energy: 20 }, 'cart', noon)).toMatch(/tired/)
    expect(workBlock({ ...l, food: 5 }, 'cart', noon)).toMatch(/hungry/)
    expect(workBlock({ ...l, food: 5, cash: 3 }, 'cart', noon), 'given lunch').toBeNull()
    expect(workBlock({ ...l, shiftsToday: 3 }, 'taxi', noon)).toMatch(/enough/)
  })
  it('is refused by the street too, and tires people', () => {
    const s = open({ energy: 20 }, {})
    stand(s, 0, 'stall'); stand(s, 1, 'stall')
    expect(s.stall(0, 'start')).toBeNull()
    s.stall(1, 'start')
    while (s.get(1)!.shift) { wait(s, 1); s.stall(1, { say: 'take' }) }
    expect(s.mine(1).energy).toBeGreaterThan(48)
    expect(s.mine(1).energy).toBeLessThan(56)
    expect(s.mine(1).shiftsToday).toBe(1)
  })
  it('counts a shift that was given up, so nobody can pick their customers', () => {
    const s = open({})
    stand(s, 0, 'stall')
    for (let i = 0; i < 3; i++) { expect(s.stall(0, 'start')).not.toBeNull(); s.stall(0, 'stop') }
    expect(s.stall(0, 'start')).toBeNull()
  })
})

describe('the night', () => {
  it('waits for evening, unless someone is worn out', () => {
    const s = open({})
    s.live(0, 'sleep')
    expect(s.mine(0).bed).toBeNull()
    s.live(0, 'rest')
    expect(s.mine(0).bed).toBe('rest')
    expect(s.move(0, { area: 0, x: 0, z: 0, facing: 0, speed: 5 })).toBe(true)
    expect(s.get(0)!.x).not.toBe(0)
    s.live(0, 'up')
    expect(s.mine(0).bed).toBeNull()
  })
  it('is skipped once everyone is in bed, and the street’s own time never jumps', () => {
    const s = open({ energy: 30 }, { energy: 30 }, { energy: 90 })
    s.live(0, 'sleep'); s.live(1, 'sleep')
    wait(s, 10)
    expect(s.woken()).toEqual([])
    // Someone whose connection dropped holds nobody up.
    s.away(2, true)
    const ms = s.ms, { day } = clock(s)
    wait(s, 5)
    expect(s.ms - ms).toBeCloseTo(5000, -1)
    expect(clock(s).day).toBe(day + 1)
    expect(clock(s).minutes).toBeGreaterThanOrEqual(420)
    expect(clock(s).minutes).toBeLessThan(425)
    expect(s.woken()).toEqual([{ slot: 0, rough: false, morning: true }, { slot: 1, rough: false, morning: true }])
    expect(s.mine(0)).toMatchObject({ day: 2, energy: 100, bed: null, slept: false })
    expect(s.mine(2).day, 'the one who stayed up has not had a night').toBe(1)
  })
  it('rests people even if somebody stays up, once a night', () => {
    const s = open({ energy: 30 }, {})
    s.live(0, 'sleep')
    wait(s, 58)
    expect(s.woken()).toEqual([])
    wait(s, 4)
    expect(s.woken()).toEqual([{ slot: 0, rough: false, morning: false }])
    expect(s.mine(0)).toMatchObject({ day: 2, slept: true })
    s.live(0, 'sleep')
    expect(s.mine(0).bed).toBeNull()
    expect(clock(s).minutes).toBeLessThan(640)
  })
  it('comes anyway to those who are worn out', () => {
    const s = open({ energy: 0.01, cash: 50 })
    wait(s, 3)
    expect(s.woken()).toMatchObject([{ rough: true }])
    expect(s.mine(0)).toMatchObject({ energy: 65, day: 2 })
  })
})

describe('rent', () => {
  const week = (l: Partial<Life>) => { const s = open({ day: 7, energy: 30, ...l }); if (l.lodging === 'dorm') stand(s, 0, 'dorm'); s.live(0, 'sleep'); wait(s, 5); return s }
  it('is taken after the seventh night', () => {
    const s = week({ cash: 1300 })
    expect(s.mine(0)).toMatchObject({ cash: 200, week: 2, day: 1, lodging: 'room', report: { kept: true, rent: RENT } })
    expect(s.changes()).toMatchObject([{ kind: 'rent', amount: -RENT }])
    s.live(0, 'read')
    expect(s.mine(0).report).toBeNull()
  })
  it('costs the room when there isn’t enough, and money gets it back', () => {
    const s = week({ cash: 500 })
    expect(s.mine(0)).toMatchObject({ cash: 500, lodging: 'dorm', report: { kept: false } })
    s.live(0, 'rent')
    expect(s.mine(0).lodging).toBe('dorm')
    const rich = open({ lodging: 'dorm', cash: RENT })
    rich.live(0, 'rent')
    expect(rich.mine(0)).toMatchObject({ lodging: 'room', cash: 0, rentPaid: true })
    rich.live(0, 'rent')
    expect(rich.mine(0).cash).toBe(0)
  })
  it('charges for the dorm bed', () => {
    const s = week({ day: 3, lodging: 'dorm', cash: 100 })
    expect(s.mine(0).cash).toBe(100 - DORM)
    expect(s.changes()).toMatchObject([{ kind: 'bed', amount: -DORM }])
  })
})

it('gives back about as much energy lying down as a rest does alone', () => {
  const l = { ...newLife(0), energy: 20 }
  expect(live(l, 120, true).energy).toBeCloseTo(45)
  expect(live(l, 120, false).energy).toBeCloseTo(15)
})
