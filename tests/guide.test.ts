import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { readCity } from '../src/city/data'
import { createGuide } from '../src/life/guide'
import { findPlaces } from '../src/life/places'
import { goal, hiring, newLife } from '../src/life/rules'
import { GLIDE } from '../src/player/glide'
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

it('never sends someone back the way they came because a parked car is in the way', () => {
  // By a car near where new players start, and between the cars beside the square.
  for (const [at, to] of [[[-89.1, 113.2], 'cart'], [[93, -18], 'cart'], [[96, -22], 'cart']] as [Pt, 'cart'][]) {
    const { gap } = guide(at, places.spot(to).at), beside = [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].map(([x, z]): Pt => [at[0] + x, at[1] + z]).filter((p) => bounds.clear(...p))
    expect(gap - Math.min(...beside.map((p) => guide(p, places.spot(to).at).gap))).toBeLessThan(8)
  }
})

it('has nothing between the opening and the top of Table Mountain', () => {
  // A new building can hide it, as one did on 26 December.
  for (const { at: [x, z], up } of [...GLIDE.wide, ...GLIDE.tall]) for (let a = 166; a <= 206; a += 4) for (let d = 1; d < 600; d += 1.5) {
    const r = (a * Math.PI) / 180
    expect(city.collider.solidAt(x + Math.sin(r) * d, up + d * 0.18, z - Math.cos(r) * d), `${x}, ${z} towards ${a}`).toBe(false)
  }
})

it('leads from a door to the till, not back out into the street', () => {
  const lost = places.rooms.flatMap((r) => {
    const till = places.spot(`till${r.index}`).at, ways = [0.4, 0.8, 1.2, 1.6].flatMap((into) => [-0.4, 0, 0.4].map((side): Pt => [r.outside[0] + r.into[0] * into - r.into[1] * side, r.outside[1] + r.into[1] * into + r.into[0] * side])).filter((p) => bounds.clear(...p))
    return ways.filter((p) => guide(p, till).gap > distance(p, till) + 6).map((p) => `${r.name} ${p.map((v) => v.toFixed(1))}`)
  })
  expect(lost).toEqual([])
})

it('starts a new player a short walk from a job that is open', () => {
  const life = newLife(1)
  expect(goal(life).spot).toBe('work')
  expect(hiring(life.time)).toEqual(['crew', 'cart'])
  expect(hiring(9 * 60)).toEqual(['stall', 'crew', 'cart'])
  // The arrow points to the nearest, which is the taxi round the corner. The coffee cart isn't much further.
  expect(guide(places.arrive.at, places.spot('crew').at).gap).toBeLessThan(125)
  expect(guide(places.arrive.at, places.spot('cart').at).gap).toBeLessThan(190)
})

it('starts a new player where they can tell it is Cape Town', () => {
  const { at: [x, z], way } = places.arrive, up = city.ground.heightAt(x, z) + 2.4, ahead = ([a, b]: Pt) => ((a - x) * way[0] + (b - z) * way[1]) / distance([a, b], [x, z])
  expect(bounds.clear(x, z)).toBe(true)
  // Nothing stands in front of most of the top of Table Mountain, which is about 11.5 degrees up and lies between these bearings.
  const seen = Array.from({ length: 15 }, (_, i) => ((165 + i * 3) * Math.PI) / 180).filter((a) => !Array.from({ length: 300 }, (_, i) => 2 + i * 1.5).some((d) => city.collider.solidAt(x + Math.sin(a) * d, up + d * 0.2035, z - Math.cos(a) * d)))
  expect(seen.length).toBeGreaterThan(10)
  // Someone who greets them, a seller, and a taxi with its gaatjie, all in front of them.
  for (const [who, near] of [[places.corners.market.at, 8], [places.seller, 20], [places.filling.caller, 20], [places.filling.at, 20]] as [Pt, number][]) {
    expect(distance(who, [x, z])).toBeLessThan(near)
    expect(ahead(who)).toBeGreaterThan(0.93)
  }
  // Room to walk past the taxi on both sides, and up to the fruit stall.
  for (const side of [-1.7, 1.7]) expect(bounds.clear(...places.filling.by(0, side))).toBe(true)
  expect(guide([x, z], places.spot('fruit').at).gap).toBeLessThan(20)
})
