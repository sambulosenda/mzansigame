import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { readCity } from '../src/city/data'
import { KINDS, NAMES, byMosque, scatter } from '../src/physics/things'
import { boundsOf } from '../src/player/bounds'
import { readSeaPoint } from '../src/seapoint/load'
import { waterAt } from '../src/seapoint/waves'

const read = (from: string) => (name: string) => JSON.parse(readFileSync(`public/${from}/${name}.json`, 'utf8'))
const load = (from: string) => { const get = read(from); return { buildings: get('buildings'), ground: get('ground'), mountain: get('mountain'), props: get('props'), streets: get('streets') } as never }
const town = readCity(load('city')), sea = readSeaPoint(load('seapoint'), read('seapoint')('shore'))

it.each([['town', town], ['Sea Point', sea.city]])('leaves the same things in the same places in %s for everyone', (_, city) => {
  const all = scatter(city), { fits } = boundsOf(city)
  expect(scatter(city)).toEqual(all)
  // Friends' screens call each by a number that has to fit in one byte.
  expect(all.length).toBeGreaterThan(50)
  expect(all.length).toBeLessThan(255)
  for (const { kind, x, z, up } of all) if (!up) expect(fits(x, z, 0.03), `${kind} at ${x}, ${z}`).toBe(true)
  for (const kind of NAMES) expect(KINDS[kind].mass).toBeGreaterThan(0)
})

it('keeps rubbish and crates away from the mosques', () => {
  const known = town.near.filter((b) => b.hero !== undefined && byMosque(town, b.ring[0]))
  expect(known.length).toBeGreaterThan(2)
  for (const { x, z } of scatter(town)) expect(byMosque(town, [x, z])).toBe(false)
})

it('has water where the sea is, a dry beach, and waves that come and go', () => {
  const { shore } = sea, [x, z] = [-3028, -865], seen = Array.from({ length: 200 }, (_, i) => waterAt(shore, x, z, i * 0.2)!)
  expect(waterAt(shore, -3000, -865, 0)).toBeNull()
  const high = seen.map((s) => s[0]), pull = seen.map((s) => Math.hypot(s[1], s[2]))
  expect(Math.max(...high) - Math.min(...high)).toBeGreaterThan(0.1)
  expect(Math.max(...high)).toBeLessThan(1.5)
  expect(Math.max(...pull)).toBeLessThan(2.5)
  for (let i = 1; i < seen.length; i++) expect(Math.abs(high[i] - high[i - 1])).toBeLessThan(0.25)
})
