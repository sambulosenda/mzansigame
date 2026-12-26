import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { readCity } from '../src/city/data'
import { createGuide } from '../src/life/guide'
import { findPlaces } from '../src/life/places'
import { goal, hiring, newLife } from '../src/life/rules'
import { boundsOf } from '../src/player/bounds'
import { distance } from '../src/shared/geometry'
import type { Pt } from '../src/shared/geometry'

const read = (name: string) => JSON.parse(readFileSync(`public/city/${name}.json`, 'utf8'))
const city = readCity({ buildings: read('buildings'), ground: read('ground'), mountain: read('mountain'), props: read('props'), streets: read('streets') } as never)
const places = findPlaces(city), guide = createGuide(city), bounds = boundsOf(city)

/** Someone who only ever walks the way the arrow points. Returns where they gave up, or null when they got there. */
function follow(from: Pt, to: Pt) {
  let p = bounds.free(...from)
  const { gap } = guide(p, to)
  for (let walked = 0; walked < gap * 1.3 + 25; walked += 0.8) {
    if (distance(p, to) < 3) return null
    const { at } = guide(p, to), far = distance(p, at) || 1
    for (let i = 0; i < 8; i++) p = bounds.step(...p, ((at[0] - p[0]) / far) * 0.1, ((at[1] - p[1]) / far) * 0.1)
  }
  return `${from.map(Math.round)} to ${to.map(Math.round)} stuck at ${p.map(Math.round)}`
}

it('leads people who only follow the arrow to every place, from every place and from Bo-Kaap', () => {
  const ends = places.spots.filter((s) => /^(home|dorm|food\d+|clothes|furniture|stall|crew|cart|fruit|gallery\d)$/.test(s.id))
  const starts: Pt[] = [places.arrive.at, ...ends.map((s) => s.at), ...places.spots.filter((s) => s.id.startsWith('stop')).map((s) => s.at), [-392, -226], [-350, -176], [300, 30]]
  // Not from between the flower stalls: the gaps there are too tight for the arrow to pick a way, though people can.
  // From each, three of the places in turn.
  expect(starts.flatMap((a, i) => [0, 4, 8].map((k) => follow(a, ends[(i + k) % ends.length].at)).filter(Boolean))).toEqual([])
}, 120000)

it('starts a new player a short walk from a job that is open', () => {
  const life = newLife(1)
  expect(goal(life).spot).toBe('work')
  expect(hiring(life.time)).toEqual(['crew', 'cart'])
  expect(hiring(9 * 60)).toEqual(['stall', 'crew', 'cart'])
  expect(guide(places.arrive.at, places.spot('cart').at).gap).toBeLessThan(170)
})
