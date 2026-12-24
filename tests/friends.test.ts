import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { createStreet, readAsk } from '../server/street'
import { readCity } from '../src/city/data'
import { boundsOf } from '../src/player/bounds'
import { readSeaPoint } from '../src/seapoint/load'
import { rank } from '../src/seapoint/rank'
import { createMotion } from '../src/friends/motion'
import { AREAS, CODE, GOES, MOST, PHRASES, WAITS, WAVE, newCode, pack, packMe, timeOn, unpack, unpackMe } from '../src/friends/protocol'
import type { Frame } from '../src/friends/protocol'
import { CUSTOMERS, DRINKS } from '../src/life/coffee'
import { ahead } from '../src/life/route'
import { findPlaces } from '../src/life/places'
import { inRoad } from '../src/life/taxis'

const read = (name: string) => JSON.parse(readFileSync(`public/city/${name}.json`, 'utf8'))
const city = readCity({ ground: read('ground'), mountain: read('mountain'), buildings: read('buildings'), streets: read('streets'), props: read('props') })
const places = findPlaces(city)
const wet = (name: string) => JSON.parse(readFileSync(`public/seapoint/${name}.json`, 'utf8'))
const sea = readSeaPoint({ ground: wet('ground'), mountain: wet('mountain'), buildings: wet('buildings'), streets: wet('streets'), props: wet('props') }, wet('shore'))
const parts = [{ ...city.ground, rank: places.spot('seapoint') }, { ...sea.city.ground, rank: rank(sea) }]
const open = () => createStreet(places, parts)
const run = (s: ReturnType<typeof open>, seconds: number) => { for (let i = 0; i < seconds * 10; i++) s.pass(100) }

it('lets eight friends in, clear of walls and each other, and turns the ninth away', () => {
  const s = open(), all = Array.from({ length: MOST }, () => s.enter({})!)
  expect(s.enter({})).toBeNull()
  for (const p of all) {
    expect(city.collider.solidAt(p.x, 0, p.z), `slot ${p.slot}`).toBe(false)
    expect(inRoad(places.loop, places.loop.stops[1].d, 2.7, p.x, p.z)).toBe(false)
    for (const o of all) if (o !== p) expect(Math.hypot(o.x - p.x, o.z - p.z)).toBeGreaterThan(0.8)
  }
  s.leave(3)
  expect(s.enter({})!.slot).toBe(3)
})

it('stops anyone moving faster than a person can run, or leaving the map', () => {
  const s = open(), p = s.enter({})!, go = (x: number, z: number) => s.move(0, { area: 0, x, z, facing: 0, speed: 5 })
  run(s, 2)
  let ok = true
  for (let i = 0; i < 100; i++) { s.pass(100); ok &&= go(p.x + 0.5, p.z) }
  expect(ok).toBe(true)
  const { x } = p
  expect(go(p.x + 300, p.z)).toBe(false)
  run(s, 600)
  // Waiting a long time doesn't save up a jump across the city.
  expect(go(p.x + 300, p.z)).toBe(false)
  expect(p.x).toBe(x)
  expect(go(1e6, 0)).toBe(false)
})

it('takes nothing from a player that is not on the lists', () => {
  const odd = readAsk({ nick: [99, 'x'], outfit: { top: '<img>', legs: 'shorts' }, self: { shape: 'dragon', skin: 77 } } as never)
  expect(odd).toEqual({ nick: [0, 0], outfit: { top: 'tee', legs: 'shorts', shoes: 'sneakers', hat: 'none' }, self: { shape: 'man', skin: 1, hair: 'locs' } })
  expect(readAsk(undefined).nick).toEqual([0, 0])
  const s = open()
  s.enter({})
  for (const what of ['hello', 1.5, PHRASES.length, -2, null, { a: 1 }]) expect(s.say(0, what)).toBe(false)
  expect(s.say(0, WAVE)).toBe(true)
  // Not twice in a breath.
  expect(s.say(0, 0)).toBe(false)
  run(s, 1)
  expect(s.say(0, 0)).toBe(true)
  for (const b of [new Uint8Array(3), 'x', null, packMe(0, NaN, 0, 0, 0)]) expect(unpackMe(b)).toBeNull()
})

it('sends the street in small packets that arrive as they left', () => {
  const s = open()
  for (let i = 0; i < MOST; i++) s.enter({})
  run(s, 5)
  const bytes = s.frame(), f = unpack(bytes, s.lengths)!
  expect(bytes.length).toBeLessThan(160)
  expect(f.ms).toBe(s.ms)
  expect(f.walkers).toHaveLength(MOST)
  const p = s.get(4)!, w = f.walkers[4]
  expect(Math.hypot(w.x - p.x, w.z - p.z)).toBeLessThan(0.001)
  expect(Math.cos(w.facing - p.facing)).toBeGreaterThan(0.999)
  expect(unpack(bytes.subarray(0, 40), s.lengths)).toBeNull()
  // A street that has been open for two months still counts upwards.
  const ms = 60 * 86_400_000
  expect(unpack(pack({ ...f, ms }, s.lengths), s.lengths)!.ms).toBe(ms)
})

it('makes taxis stop for whoever is in the road, for everyone', () => {
  const s = open(), p = s.enter({})!, f = () => unpack(s.frame(), s.lengths)!
  run(s, 20)
  const t = f().taxis[0], at = places.loop.path.sample(t.d + 30)
  Object.assign(p, { x: at.x, z: at.z })
  // Long enough for a red robot on the way, and to roll up gently after it.
  run(s, 32)
  expect(f().taxis.some((v) => v.blocked && v.speed === 0)).toBe(true)
  for (const v of f().taxis) expect(ahead(places.loop, v.d, t.d + 30)).toBeGreaterThan(1)
})

it('keeps one clock, with days that follow on and the same weather for all', () => {
  expect(timeOn(0)).toEqual({ day: 6, minutes: 600 })
  expect(timeOn(1000 * 60 * 28)).toEqual({ day: 7, minutes: 0 })
  expect(timeOn(1000 * 60 * 76).day).toBe(8)
})

it('makes links nobody could guess', () => {
  const codes = new Set(Array.from({ length: 500 }, newCode))
  expect(codes.size).toBe(500)
  for (const c of codes) expect(c).toMatch(CODE)
})

it('shows smooth movement from uneven packets, and round the end of the loop', () => {
  const lengths: [number, number] = [1000, 1000], m = createMotion(lengths)
  const frame = (ms: number): Frame => ({ ms, taxis: [{ d: (990 + ms * 0.01) % 1000, speed: 10, blocked: false }], cars: [], walkers: [{ slot: 2, area: 0, x: ms * 0.005, z: 0, facing: 0, speed: 5 }] })
  let r = 7, last: Frame | null = null
  const due: [number, number][] = Array.from({ length: 60 }, (_, i) => { r = (r * 16807) % 2147483647; return [i * 100 + 5040 + (r % 90), i * 100] })
  for (let now = 5040; now < 11000; now += 16) {
    while (due.length && due[0][0] <= now) m.add(frame(due.shift()![1]), now)
    const f = m.at(now)
    if (f && last && now > 5700) {
      const walked = f.walkers[0].x - last.walkers[0].x, drove = (f.taxis[0].d - last.taxis[0].d + 1000) % 1000
      expect(walked).toBeGreaterThan(0.04)
      expect(walked).toBeLessThan(0.13)
      expect(drove).toBeLessThan(0.3)
    }
    last = f
  }
  // Nothing more arrives: people stop rather than walk on for ever.
  const a = m.at(12000)!, b = m.at(20000)!
  expect(b.walkers[0].x).toBe(a.walkers[0].x)
})

/** Stands someone at the taxi, as if they had walked there. */
const queue = (s: ReturnType<typeof open>, slot: number) => { const p = s.get(slot)!, [x, z] = parts[p.area].rank.at; Object.assign(p, { x, z }) }

it('drives friends to Sea Point and back together, and puts them where they can stand', () => {
  const s = open()
  for (let i = 0; i < MOST; i++) s.enter({})
  s.board(0, true)
  expect(s.get(0)!.aboard, 'too far away to get in').toBe(false)
  for (let i = 0; i < MOST - 1; i++) { queue(s, i); s.board(i, true) }
  // One person is still outside, so it waits.
  expect(s.pass(GOES + 100)).toEqual([])
  queue(s, 7)
  s.board(7, true)
  let gone: number[] = []
  for (let t = 0; t < GOES + 200; t += 100) gone = [...gone, ...s.pass(100)]
  expect(gone.sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
  const f = unpack(s.frame(), s.lengths)!, at = boundsOf(sea.city)
  for (const w of f.walkers) {
    expect(AREAS[w.area]).toBe('seapoint')
    const [x, z] = at.free(w.x, w.z)
    expect(Math.hypot(x - w.x, z - w.z), `slot ${w.slot}`).toBeLessThan(2)
  }
  // Places on the other map mean nothing here, and are no reason to send anyone back.
  const p = s.get(2)!, { x } = p
  expect(s.move(2, { area: 0, x: 0, z: 0, facing: 0, speed: 0 })).toBe(true)
  expect(p.x).toBe(x)
  expect(s.move(2, { area: 1, x: x + 0.3, z: p.z, facing: 0, speed: 1 })).toBe(true)
  queue(s, 2)
  s.board(2, true)
  s.go(2)
  gone = []
  for (let t = 0; t < GOES + 200; t += 100) gone = [...gone, ...s.pass(100)]
  expect(gone).toEqual([2])
  expect(p.area).toBe(0)
  const [u, v] = boundsOf(city).free(p.x, p.z)
  expect(Math.hypot(u - p.x, v - p.z)).toBeLessThan(2)
})

it('leaves after a minute without those who stay, and lets people change their minds', () => {
  const s = open(), wait = (ms: number) => { const gone: number[] = []; for (let t = 0; t < ms; t += 100) gone.push(...s.pass(100)); return gone }
  s.enter({}); s.enter({}); s.enter({})
  queue(s, 0)
  s.board(0, true)
  expect(s.company().leaves).toEqual([s.ms + WAITS, 0])
  wait(5000)
  // Walking off is getting out.
  for (let i = 0; i < 20; i++) { const p = s.get(0)!; s.pass(100); s.move(0, { area: 0, x: p.x + 0.5, z: p.z, facing: 0, speed: 5 }) }
  expect(s.get(0)!.aboard).toBe(false)
  expect(s.company().leaves).toEqual([0, 0])
  queue(s, 1)
  s.board(1, true)
  expect(wait(WAITS - 1000)).toEqual([])
  expect(wait(2000)).toEqual([1])
  // The last ones here leave the street, one of them with a dropped connection: nothing waits for them.
  queue(s, 0)
  s.board(0, true)
  s.away(2, true)
  expect(wait(GOES + 200)).toEqual([0])
  s.leave(0); s.leave(1); s.leave(2)
  expect(s.company()).toEqual({ people: [], leaves: [0, 0], rounds: [], skipped: 0 })
})

it('doesn’t stop Long Street’s traffic for someone who is by the sea', () => {
  const s = open(), p = s.enter({})!, at = places.loop.path.sample(40)
  Object.assign(p, { area: 1, x: at.x, z: at.z })
  run(s, 30)
  expect(unpack(s.frame(), s.lengths)!.taxis.some((t) => t.blocked)).toBe(false)
})

it('runs a shift at the coffee cart, works out the pay itself and shows it to everyone', () => {
  const s = open(), p = s.enter({})!, seen = () => s.company().people[0]
  s.enter({})
  expect(s.cart(0, 'start'), 'too far from the cart').toBeNull()
  const [x, z] = places.spot('cart').at
  Object.assign(p, { x, z })
  let { bar } = s.cart(0, 'start')!, tips = 0
  expect(seen()).toMatchObject({ job: 'cart', earned: 0 })
  const right = () => { const d = DRINKS[bar!.order.drink]; return { cup: { base: d.base, top: d.top, sugar: bar!.order.sugar }, at: bar!.order.target } }
  for (const bad of [null, 'tip me', { cup: { base: 'beer', top: 'milk', sugar: 0 }, at: 50 }, { cup: { base: 'toString', top: 'milk', sugar: 0 }, at: 50 }, { ...right(), at: NaN }]) expect(s.cart(0, bad)).toBeNull()
  run(s, 2)
  // A wrong cup is made again, for half the tip.
  expect(s.cart(0, { ...right(), cup: { ...right().cup, sugar: (bar!.order.sugar + 1) % 3 } })).toMatchObject({ made: 'wrong', bar: { served: 0, order: { again: true } } })
  bar = p.bar
  expect(s.cart(0, right()), 'faster than anyone could').toBeNull()
  for (let i = 0; i < CUSTOMERS; i++) {
    run(s, 2)
    const r = s.cart(0, right())!
    expect(r.made).toBe('perfect')
    tips += r.tip!
    bar = r.bar
    if (i < CUSTOMERS - 1) expect(seen().earned).toBe(tips)
    else expect(r.pay).toBe(120 + tips)
  }
  expect(bar).toBeNull()
  expect(seen()).toMatchObject({ job: null, earned: 120 + tips })
  expect(s.cart(0, { cup: { base: 'coffee', top: 'none', sugar: 0 }, at: 60 })).toBeNull()
  // Stopping early keeps the tips but not the wage.
  bar = s.cart(0, 'start')!.bar
  run(s, 2)
  const { tip } = s.cart(0, right())!
  expect(s.cart(0, 'stop')).toEqual({ bar: null, pay: tip })
  expect(seen().earned).toBe(120 + tips + tip!)
  expect(s.company().people[1].earned).toBe(0)
  // A new day starts level.
  run(s, 60 * 29)
  expect(seen().earned).toBe(0)
})
