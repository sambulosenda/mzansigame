import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { readCity } from '../src/city/data'
import { createGuide } from '../src/life/guide'
import { findPlaces } from '../src/life/places'
import { newLife } from '../src/life/rules'
import { onMap, sortOf } from '../src/map/atlas'
import { distance } from '../src/shared/geometry'
import type { Pt } from '../src/shared/geometry'

const read = (name: string) => JSON.parse(readFileSync(`public/city/${name}.json`, 'utf8'))
const city = readCity({ buildings: read('buildings'), ground: read('ground'), mountain: read('mountain'), props: read('props'), streets: read('streets') } as never)
const places = findPlaces(city), guide = createGuide(city)
const long = (line: Pt[]) => line.slice(1).reduce((sum, p, i) => sum + distance(line[i], p), 0)

it('draws a way round the buildings to every place on the map, as long as the arrow says', () => {
  const life = newLife(1), from = places.arrive.at
  for (const s of places.spots.filter((s) => onMap(s, life))) {
    const line = guide.trail(from, s.at)
    expect(line[0]).toEqual(from)
    expect(line.at(-1)).toEqual(s.at)
    expect(Math.abs(long(line) - guide(from, s.at).gap), s.id).toBeLessThan(1)
    for (let i = 1; i < line.length - 1; i++) expect(city.collider.solidAt(line[i][0], 0, line[i][1]), s.id).toBe(false)
  }
}, 60000)

it('shows only places that are of use now', () => {
  const life = newLife(1), shown = (l: typeof life | null) => places.spots.filter((s) => onMap(s, l)).map((s) => s.id)
  expect(shown(life)).toEqual(expect.arrayContaining(['home', 'food0', 'food19', 'fruit', 'stall', 'seapoint', 'stop0']))
  expect(shown(life).some((id) => /^(dorm|table|till|seat|gallery|band|braai)/.test(id))).toBe(false)
  expect(shown({ ...life, lodging: 'dorm' })).toContain('dorm')
  // With friends there is no room or shop of your own.
  expect(shown(null).sort()).toEqual(['cart', 'crew', 'eat', 'seapoint', 'stall'])
  expect(places.spots.filter((s) => sortOf(s.id) === 'work').map((s) => s.id).sort()).toEqual(['cart', 'crew', 'stall'])
})
