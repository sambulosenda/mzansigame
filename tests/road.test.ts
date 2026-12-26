import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { readCity } from '../src/city/data'
import { crossingAt, crossingsOn, kerbAhead, strollTo } from '../src/city/kerbs'
import { CYCLE, manFor, robotFor, untilWalk } from '../src/city/robots'
import { createPath } from '../src/city/props'
import { clinic, clipped, newLife, sleep, CLINIC } from '../src/life/rules'
import { look, newWatch } from '../src/player/road'

const read = (name: string) => JSON.parse(readFileSync(`public/city/${name}.json`, 'utf8'))
const city = readCity({ buildings: read('buildings'), ground: read('ground'), mountain: read('mountain'), props: read('props'), streets: read('streets') } as never)

const STREETS = ['Long Street', 'Wale Street']

it('shows the green man only while the cars are stopped, with time to finish crossing', () => {
  for (const street of STREETS) {
    const seen = new Set<string>()
    for (let t = 0; t < CYCLE; t += 0.1) {
      const man = manFor(street, t)
      seen.add(man)
      if (man !== 'wait') expect(robotFor(street, t), `${street} at ${t}`).toBe('stop')
      // A slow walker who steps off at the last green moment is over ten metres of road before the cars go.
      if (man === 'walk') for (let k = 0; k < 9; k += 0.5) expect(robotFor(street, t + k)).toBe('stop')
      if (man !== 'walk') expect(manFor(street, t + untilWalk(street, t) + 0.01)).toBe('walk')
      if (street === 'Wale Street') expect(untilWalk(street, t, 17)).toBeLessThan(CYCLE)
    }
    expect(seen).toEqual(new Set(['walk', 'flash', 'wait']))
  }
})

it('finds the roads with robots that people on Long Street cross', () => {
  const path = createPath(city.route)
  for (const side of [-7, 7]) {
    const names = crossingsOn(city, path, side)
    expect(names.map((c) => c.street)).toEqual(expect.arrayContaining(['Strand Street', 'Wale Street']))
    for (const c of names) { expect(c.street).not.toBe('Long Street'); expect(c.to - c.from).toBeLessThan(30) }
  }
})

it('keeps people on a shared street off the road unless the green man showed', () => {
  const path = createPath(city.route), roads = crossingsOn(city, path, 7)
  for (const way of [1, -1]) {
    const s = { t: 0, d: 300, walking: true }
    let stood = 0, was = s.d
    for (let t = 0; t < 1800; t += 0.1) {
      const before = crossingAt(roads, s.d, path.length)
      strollTo(s, t, roads, path.length, way, 1.3, 0.6)
      const on = crossingAt(roads, s.d, path.length)
      if (on && !before && t > 1) expect([0.35, 0.65].map((k) => manFor(on.street, t - k)), `${on.street} at ${t}`).toContain('walk')
      if (on) expect(robotFor(on.street, t), `${on.street} at ${t}`).toBe('stop')
      if (!s.walking) { stood++; expect(on).toBeUndefined() }
      const moved = Math.abs(s.d - was)
      expect(Math.min(moved, path.length - moved)).toBeLessThan(0.16)
      was = s.d
    }
    expect(stood).toBeGreaterThan(100)
    // Someone who has only just joined works out the same place.
    const late = strollTo({ t: 0, d: 300, walking: true }, s.t, roads, path.length, way, 1.3, 0.6)
    expect(late.d).toBeCloseTo(s.d, 3)
  }
  expect(kerbAhead(roads, path.length, roads[0].from - 5, 1, 0.5)!.room).toBeCloseTo(4.5)
})

/** Drives a car at someone standing at the origin who appears when it is `gap` metres off, braking hard from `speed`. */
function drive(speed: number, gap: number, side = 0) {
  const w = newWatch(), of = {}, car = { x: -gap - 2, z: side, dx: 1, dz: 0, long: 2, wide: 0.9, speed, of }, out: string[] = []
  for (let t = 0; t < 3; t += 1 / 60) {
    const hit = look(w, 0, 0, [car], 1 / 60)
    if (hit) out.push(hit.bump)
    car.speed = Math.max(0, car.speed - 7.5 / 60)
    car.x += car.speed / 60
  }
  return out
}
it('tells a near miss, a stumble and a knock apart', () => {
  expect(drive(9, 7)).toEqual([])
  expect(drive(9, 5.8)).toEqual(['miss'])
  expect(drive(9, 4.6)).toEqual(['clip'])
  expect(drive(9, 2)).toEqual(['knock'])
  // Passing on the other side of the road is nothing at all, and neither is a car that creeps up in a queue.
  expect(drive(9, 2, 2)).toEqual([])
  expect(drive(1.2, 0.5)).toEqual([])
})
it('charges for the clinic, but never more than you have, and never keeps you past midnight', () => {
  const s = { ...newLife(1), cash: 600, time: 10 * 60 }, out = clinic(s)
  expect(out.cash).toBe(600 - CLINIC); expect(out.time).toBe(13 * 60); expect(out.mood).toBeLessThan(s.mood)
  expect(out.ledger.at(-1)).toEqual({ day: 1, kind: 'clinic', amount: -CLINIC })
  expect(clinic({ ...s, cash: 40 }).cash).toBe(0)
  const broke = clinic({ ...s, cash: 0, energy: 3, food: 0, time: 23.8 * 60 })
  expect(broke.cash).toBe(0); expect(broke.time).toBe(23.8 * 60); expect(broke.energy).toBeGreaterThan(0)
  expect(clipped({ ...s, energy: 6 }).energy).toBe(5)
  expect(sleep({ ...out, day: 7, rentPaid: true }).report?.clinic).toBe(CLINIC)
})
it('still knocks someone down who steps out again after a near miss, or stands in the road again after a fall', () => {
  const w = newWatch(), drive = (from: number, speed: number, seconds: number) => {
    const car = { x: from, z: 0, dx: 1, dz: 0, long: 2, wide: 0.9, speed, of: {} }, out: string[] = []
    for (let t = 0; t < seconds; t += 1 / 60) { const hit = look(w, 0, 0, [car], 1 / 60); if (hit) out.push(hit.bump); car.x += car.speed / 60; car.speed = Math.max(0, car.speed - 7.5 / 60) }
    return out
  }
  expect(drive(-7.8, 9, 2)).toEqual(['miss'])
  // Only a moment later. No second fright, but a car is still a car.
  expect(drive(-4, 9, 2)).toEqual(['knock'])
  expect(drive(-4, 9, 1)).toEqual(['knock'])
  // A slow one doesn't nag.
  expect(drive(-2.6, 2.4, 1)).toEqual([])
})
