import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { FIRST_STAND, STANDS } from '../server/rounds'
import { createStreet } from '../server/street'
import { seeded } from '../src/city/buildings'
import { readCity } from '../src/city/data'
import { DOORWAY } from '../src/city/loft'
import { boundsOf } from '../src/player/bounds'
import { unpack } from '../src/friends/protocol'
import type { RoundNews } from '../src/friends/protocol'
import { CREW, ROUND, beside, changeFor, shareOf } from '../src/life/gaatjie'
import { findPlaces, stopAt } from '../src/life/places'
import { STALL } from '../src/life/rules'

const read = (name: string) => JSON.parse(readFileSync(`public/city/${name}.json`, 'utf8'))
const city = readCity({ ground: read('ground'), mountain: read('mountain'), buildings: read('buildings'), streets: read('streets'), props: read('props') })
const places = findPlaces(city), part = { ...city.ground, rank: places.spot('seapoint') }

type Street = ReturnType<typeof createStreet>
/** A street with this many friends, standing where the work is. */
function open(friends: number, at: 'stall' | 'crew', seed = 1) {
  const s = createStreet(places, [part, part], seeded(seed, 3)), [x, z] = places.spot(at).at
  for (let i = 0; i < friends; i++) Object.assign(s.enter({})!, { x, z })
  return s
}
/** Lets time pass until something happens, and gives back all that did. */
function until(s: Street, did: RoundNews['did'], seconds = 300) {
  const all: RoundNews[] = []
  for (let i = 0; i < seconds * 10; i++) { s.pass(100); all.push(...s.heard()); if (all.some((n) => n.did === did)) return all }
  throw new Error(`No ${did} in ${seconds} seconds`)
}
const pause = (s: Street, seconds: number) => { for (let i = 0; i < seconds * 10; i++) s.pass(100) }
const earned = (s: Street) => s.company().people.map((p) => p.earned)
/** Everyone gives the right change. */
const settle = (s: Street) => { for (const h of s.company().rounds.flatMap((r) => r.trip?.hands ?? [])) s.crew(h.by!, { change: changeFor(h) }) }

it('runs a shift at the stall for each friend, and keeps how far a customer would go to itself', () => {
  const s = open(2, 'stall'), first = s.stall(0, 'start')!
  expect(JSON.stringify(first)).not.toMatch(/most|patience/)
  expect(s.stall(1, 'start')!.shift!.customer).not.toEqual(first.shift!.customer)
  expect(s.cart(0, 'start'), 'one job at a time').toBeNull()
  for (const bad of [null, 'sell', { say: 'everything' }, { say: 7 }]) expect(s.stall(0, bad)).toBeNull()
  let sales = 0, pay: number | undefined
  for (let i = 0; i < STALL.customers; i++) {
    pause(s, 1)
    const r = s.stall(0, { say: 'take' })!
    expect(s.stall(0, { say: 'take' }), 'twice in a blink').toBeNull()
    expect(JSON.stringify(r)).not.toMatch(/most|patience/)
    if (r.shift) sales = r.shift.sales.reduce((a, b) => a + b, 0)
    expect(earned(s)[0]).toBe(r.shift ? sales : r.pay)
    pay = r.pay
  }
  expect(pay).toBeGreaterThan(STALL.basePay)
  expect(s.company().people.map((p) => p.job)).toEqual([null, 'stall'])
  // Stopping early keeps the cut but not the wage.
  pause(s, 1)
  const cut = s.stall(1, { say: 'take' })!.shift!.sales[0]
  expect(s.stall(1, 'stop')).toEqual({ shift: null, pay: cut })
  expect(earned(s)).toEqual([pay, cut])
})

it('needs a player to be at the stall or the taxi', () => {
  const s = createStreet(places, [part, part])
  Object.assign(s.enter({})!, { x: 0, z: 200 })
  expect(s.stall(0, 'start')).toBeNull()
  s.crew(0, 'join')
  s.crew(0, 'call')
  s.crew(0, 'go')
  s.crew(0, { change: 5 })
  expect(s.company().rounds).toEqual([])
})

it('takes three friends round in one taxi, sharing the fares out and paying each the same', () => {
  const s = open(3, 'crew')
  for (let i = 0; i < 3; i++) s.crew(i, 'join')
  expect(s.company().rounds).toHaveLength(1)
  until(s, 'open')
  expect(s.company().people.every((p) => p.job === 'taxi')).toBe(true)
  const busy = new Set<number>()
  let over: RoundNews | undefined
  for (let stop = 0; stop < ROUND; stop++) {
    for (let k = 0; k < 2; k++) { s.crew(k, 'call'); pause(s, 2) }
    s.crew(stop % 3, 'go')
    const [r] = s.company().rounds
    expect(r.trip!.moving).toBe(true)
    for (const h of r.trip!.hands) busy.add(h.by!)
    settle(s)
    expect(s.company().rounds[0].trip!.hands).toEqual([])
    pause(s, 3)
    // They go where the taxi goes, whatever their own browsers say.
    const f = unpack(s.frame(), s.lengths)!, at = places.loop.path.sample(f.taxis[r.taxi].d)
    for (const w of f.walkers) expect(Math.hypot(w.x - at.x, w.z - at.z)).toBeLessThan(2)
    over = until(s, stop < ROUND - 1 ? 'stop' : 'over').find((n) => n.did === 'over')
  }
  expect([...busy].sort()).toEqual([0, 1, 2])
  const { paid } = over!
  expect(paid).toHaveLength(3)
  expect(paid![0].pay).toBeGreaterThan(80)
  expect(new Set(paid!.map((p) => p.pay)).size).toBe(1)
  expect(earned(s)).toEqual(paid!.map((p) => p.pay))
  expect(s.company()).toMatchObject({ rounds: [], people: [{ job: null }, { job: null }, { job: null }] })
  // Back on the pavement, able to stand and walk.
  for (const { at: [x, z] } of paid!) { const [u, v] = boundsOf(city).free(x, z); expect(Math.hypot(u - x, v - z)).toBeLessThan(1.5) }
  expect(s.move(0, { area: 0, x: s.get(0)!.x + 0.4, z: s.get(0)!.z, facing: 0, speed: 1.7 })).toBe(true)
})

it('takes extra change out of the pocket of whoever gave it', () => {
  const s = open(2, 'crew', 5)
  s.crew(0, 'join'); s.crew(1, 'join')
  until(s, 'open')
  let hands = s.company().rounds[0].trip!.hands
  for (let i = 0; hands.length < 2 && i < 12; i++) {
    settle(s)
    const { trip } = s.company().rounds[0]
    if (trip!.moving) until(s, 'stop')
    s.crew(0, 'call'); pause(s, 2); s.crew(0, 'go')
    hands = s.company().rounds[0].trip!.hands
  }
  const mine = hands.find((h) => h.by === 0)!, theirs = hands.find((h) => h.by === 1)!
  s.heard()
  // Nobody can give change for a row that isn't theirs, or too little.
  if (changeFor(mine)) { s.crew(0, { change: changeFor(mine) - 1 }); expect(s.heard()[0]).toMatchObject({ change: 'short', by: 0 }) }
  s.crew(0, { change: changeFor(mine) + 7 })
  s.crew(1, { change: changeFor(theirs) })
  const [r] = s.company().rounds
  expect(r.trip!.hands).toEqual([])
  expect(earned(s)).toEqual([Math.max(0, shareOf(r.trip!) - 7), shareOf(r.trip!)])
})

it('fills one taxi, sends the next, and lets the traffic behind keep moving when nobody does anything', () => {
  const s = open(CREW + 2, 'crew')
  for (let i = 0; i < CREW + 2; i++) s.crew(i, 'join')
  expect(s.company().rounds.map((r) => r.crew.length)).toEqual([CREW, 2])
  let news = until(s, 'over', 900)
  while (s.company().rounds.length) news = [...news, ...until(s, 'over', 900)]
  expect(news.filter((n) => n.did === 'open')).toHaveLength(2)
  expect(news.some((n) => n.did === 'go' && n.by === -1)).toBe(true)
  expect(s.ms).toBeLessThan(2 * (FIRST_STAND + STANDS) + 240_000)
  const was = unpack(s.frame(), s.lengths)!.taxis
  pause(s, 60)
  for (const [i, t] of unpack(s.frame(), s.lengths)!.taxis.entries()) expect(Math.abs(t.d - was[i].d), `taxi ${i}`).toBeGreaterThan(5)
})

it('carries on when someone gets off, leaves the street or walks away', () => {
  const s = open(4, 'crew')
  for (let i = 0; i < 4; i++) s.crew(i, 'join')
  Object.assign(s.get(3)!, { x: 0, z: 200 })
  until(s, 'leave')
  expect(s.company().rounds[0].crew.map((c) => c.slot)).toEqual([0, 1, 2])
  until(s, 'open')
  s.crew(0, 'call'); pause(s, 2); s.crew(0, 'call'); pause(s, 2); s.crew(0, 'go')
  const { hands } = s.company().rounds[0].trip!
  expect(hands.length).toBeGreaterThan(0)
  s.crew(1, 'leave')
  expect(s.company().rounds[0].crew, 'not while it is moving').toHaveLength(3)
  // Money in the hands of someone who is gone goes to those who are left.
  s.leave(hands[0].by!)
  const [r] = s.company().rounds
  expect(r.trip!.hands.every((h) => r.crew.some((c) => c.slot === h.by))).toBe(true)
  settle(s)
  until(s, 'stop')
  const made = earned(s)[0], [first, second] = r.crew.map((c) => c.slot)
  s.heard()
  s.crew(first, 'leave')
  expect(s.heard()[0].paid).toMatchObject([{ slot: first, pay: made }])
  expect(s.company().rounds[0].crew.map((c) => c.slot)).toEqual([second])
  s.leave(second)
  expect(s.company().rounds).toEqual([])
})

it('stands the crew by the door, clear of whoever gets in', () => {
  for (let n = 0; n < CREW; n++) { const [along, out] = beside(n); expect(along).toBeGreaterThan(DOORWAY.front + 0.4); expect(out).toBeGreaterThan(1.2); if (n) expect(along - beside(n - 1)[0]).toBeGreaterThan(0.62) }
  expect(stopAt(ROUND)).toBe(stopAt(0))
})

it('pays each job once, and pays people who leave halfway what they have made', () => {
  const s = open(2, 'stall')
  s.stall(0, 'start'); s.stall(1, 'start')
  let pay = 0
  while (s.get(0)!.shift) { pause(s, 1); pay = s.stall(0, { say: 'take' })!.pay ?? 0 }
  expect(s.changes()).toMatchObject([{ slot: 0, kind: 'wage', amount: pay, life: { cash: 150 + pay } }])
  expect(s.changes()).toEqual([])
  const cut = s.stall(1, { say: 'take' })!.shift!.sales[0]
  s.leave(1)
  s.leave(1)
  expect(s.changes()).toMatchObject([{ slot: 1, kind: 'wage', amount: cut, life: { cash: 150 + cut } }])
  // Nothing made, nothing paid.
  s.leave(0)
  expect(s.changes()).toEqual([])
})
