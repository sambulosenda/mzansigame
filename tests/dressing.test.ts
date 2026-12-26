import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { readCity } from '../src/city/data'
import { THINGS, findClutter, placeClutter } from '../src/fine/dressing'
import { byMosque } from '../src/physics/things'
import { boundsOf } from '../src/player/bounds'
import { inside } from '../src/shared/geometry'

const read = (name: string) => JSON.parse(readFileSync(`public/city/${name}.json`, 'utf8'))
const city = readCity({ buildings: read('buildings'), ground: read('ground'), mountain: read('mountain'), props: read('props'), streets: read('streets') } as never)
const { spots, solids } = findClutter(city), standing = spots.filter((s) => THINGS[s.name])

test('plenty stands about, each thing with a shape to bump into', () => {
  expect(standing.length).toBeGreaterThan(300)
  expect(solids.length).toBe(standing.length)
})

test('nothing stands in a wall, in another thing or by a mosque', () => {
  const { fits } = boundsOf(city)
  for (const s of standing) {
    expect(fits(s.x, s.z, 0.2), `${s.name} ${s.x},${s.z}`).toBe(true)
    expect(byMosque(city, [s.x, s.z])).toBe(false)
  }
  solids.forEach((a, i) => solids.forEach((b, j) => { if (j > i && Math.hypot(a.ring[0][0] - b.ring[0][0], a.ring[0][1] - b.ring[0][1]) < 4 && a.ring.some((p) => inside(p, b.ring))) throw new Error(`${standing[i].name} in ${standing[j].name}`) }))
})
test('the way into every place to eat is clear', () => {
  for (const room of city.rooms) for (const s of standing) {
    expect(room.holds(s.x, s.z), `${s.name} in ${room.name}`).toBe(false)
    expect(Math.hypot(s.x - room.outside[0], s.z - room.outside[1])).toBeGreaterThan(3)
  }
})
test('it is worked out in pieces too short to feel', () => {
  const work = placeClutter(city)
  // The first two find what is there already, once, while the street is still being put up.
  for (let i = 0; i < 3; i++) work.next()
  let longest = 0
  for (;;) { const began = performance.now(), { done } = work.next(); longest = Math.max(longest, performance.now() - began); if (done) break }
  expect(longest).toBeLessThan(60)
})
test('every model is in the file', () => {
  const file = JSON.parse(readFileSync('public/fine/clutter.json', 'utf8'))
  for (const name of Object.keys(THINGS)) expect(file.items[name], name).toBeTruthy()
})
