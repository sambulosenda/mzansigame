import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { createStreet, readAsk } from '../server/street'
import { readCity } from '../src/city/data'
import { createMotion } from '../src/friends/motion'
import { CODE, MOST, PHRASES, WAVE, newCode, pack, packMe, timeOn, unpack, unpackMe } from '../src/friends/protocol'
import type { Frame } from '../src/friends/protocol'
import { ahead } from '../src/life/route'
import { findPlaces } from '../src/life/places'
import { inRoad } from '../src/life/taxis'

const read = (name: string) => JSON.parse(readFileSync(`public/city/${name}.json`, 'utf8'))
const city = readCity({ ground: read('ground'), mountain: read('mountain'), buildings: read('buildings'), streets: read('streets'), props: read('props') })
const places = findPlaces(city), { ground: g } = city
const open = () => createStreet(places, { x0: g.x0, x1: g.x1, z0: g.z0, z1: g.z1 })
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
  const s = open(), p = s.enter({})!, go = (x: number, z: number) => s.move(0, { x, z, facing: 0, speed: 5 })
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
  expect(odd).toEqual({ nick: [0, 0], outfit: { top: 'tee', legs: 'shorts', shoes: 'sneakers', hat: 'none' }, self: { shape: 'man', skin: 1 } })
  expect(readAsk(undefined).nick).toEqual([0, 0])
  const s = open()
  s.enter({})
  for (const what of ['hello', 1.5, PHRASES.length, -2, null, { a: 1 }]) expect(s.say(0, what)).toBe(false)
  expect(s.say(0, WAVE)).toBe(true)
  // Not twice in a breath.
  expect(s.say(0, 0)).toBe(false)
  run(s, 1)
  expect(s.say(0, 0)).toBe(true)
  for (const b of [new Uint8Array(3), 'x', null, packMe(NaN, 0, 0, 0)]) expect(unpackMe(b)).toBeNull()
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
  run(s, 25)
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
  const frame = (ms: number): Frame => ({ ms, taxis: [{ d: (990 + ms * 0.01) % 1000, speed: 10, blocked: false }], cars: [], walkers: [{ slot: 2, x: ms * 0.005, z: 0, facing: 0, speed: 5 }] })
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
