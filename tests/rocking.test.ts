import { readFileSync } from 'node:fs'
import { beforeEach, expect, it } from 'vitest'
import { readCity } from '../src/city/data'
import { bump, carAt, flashing, rocking, settleParked } from '../src/city/rocking'
import { parkedCars } from '../src/city/parked'

const read = (name: string) => JSON.parse(readFileSync(`public/city/${name}.json`, 'utf8'))
const city = readCity({ buildings: read('buildings'), ground: read('ground'), mountain: read('mountain'), props: read('props'), streets: read('streets') } as never)

beforeEach(() => rocking.clear())
const beside = (i: number, off = 1) => { const c = parkedCars(city).cars[i]; return [c.x - c.dz * off, c.z + c.dx * off] as const }

it('knows which parked car was bumped', () => {
  const { cars } = parkedCars(city), hits = cars.filter((c, i) => carAt(city, ...beside(i)) === c).length
  // A few stand so close together that either answer is right.
  expect(hits / cars.length).toBeGreaterThan(0.99)
  expect(carAt(city, 1e5, 1e5)).toBeUndefined()
})
it('rocks a little, then stands still again', () => {
  const [x, z] = beside(3)
  bump(city, x, z, 2, 72)
  const [r] = rocking.values()
  let most = 0
  for (let t = 0; t < 6; t += 1 / 60) { settleParked(1 / 60); most = Math.max(most, Math.abs(r.roll)) }
  expect(most).toBeGreaterThan(0.005); expect(most).toBeLessThan(0.06)
  expect(r.t).toBe(-1); expect(r.roll).toBe(0)
})
it('sets off the alarm of most cars when hit hard, and it stops', () => {
  const n = Math.min(60, parkedCars(city).cars.length)
  let rang = 0
  for (let i = 0; i < n; i++) if (bump(city, ...beside(i), 4, 5)) rang++
  expect(rang / n).toBeGreaterThan(0.4); expect(rang / n).toBeLessThan(0.95)
  settleParked(1 / 60)
  expect([...rocking.values()].some(flashing)).toBe(true)
  for (let t = 0; t < 10; t += 1 / 60) settleParked(1 / 60)
  expect([...rocking.values()].some((r) => r.alarm > 0)).toBe(false)
})
it('takes no notice of a can', () => {
  expect(bump(city, ...beside(3), 5, 0.09)).toBe(false)
})
