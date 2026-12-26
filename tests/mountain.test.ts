import { readFileSync, readdirSync, statSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Pt } from '../src/shared/geometry'
import { distance } from '../src/shared/geometry'
import { newLife } from '../src/life/rules'
import { CLIMB, LAST_UP, RIDE_TIME, SUNSET, TICKET, WALK, cantClimb, cantWalk, climbed, closed, nextStop, tooWindy, walkedThere } from '../src/life/peak'
import { REACH } from '../src/life/places'
import { FOOT_STATION, HANG, RIDE, TOP_STATION, along, ropeAt, turned } from '../src/mountain/cable'
import { readMountain } from '../src/mountain/load'
import { LOCALS, PEAK_TALK, isUp, talkedTo } from '../src/mountain/people'
import { standAll } from '../src/mountain/standing'
import { buildLower } from '../src/mountain/lower'
import { peakSpots } from '../src/mountain/spots'
import { buildTop } from '../src/mountain/top'
import { route } from '../src/mountain/walks'
import { boundsOf } from '../src/player/bounds'
import { EATS } from '../src/life/eats'
import { stampOf } from '../src/life/path'
import { daytime, player } from '../src/store'

// The save listens to the page, and there is none here.
vi.stubGlobal('addEventListener', () => {})
vi.stubGlobal('document', { hidden: false, addEventListener: () => {} })
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const { arrived, climb, landed, answerStranger, leaveCar, order, finishMeal, rideCar, talker, use, useLife, world } = await import('../src/life/store')

const read = (name: string) => JSON.parse(readFileSync(`public/mountain/${name}.json`, 'utf8'))
const place = readMountain(read('ground'), read('top')), { city, top } = place, spots = peakSpots(place), built = buildTop(place, false), low = buildLower(place, spots, false), bounds = boundsOf(city)
bounds.add('top', built.footings)
bounds.add('lower', low.footings)
/** Walks towards a point for a while, as a player holding the stick would. */
const walk = (from: Pt, to: Pt) => {
  let p = from
  for (let s = 0; s < distance(from, to) * 1.5 && distance(p, to) > 0.15; s += 0.1) { const l = distance(p, to); p = bounds.step(p[0], p[1], ((to[0] - p[0]) / l) * 0.1, ((to[1] - p[1]) / l) * 0.1) }
  return p
}
const follow = (line: Pt[]) => line.slice(1).reduce((p, q) => walk(p, q), bounds.free(...line[0]))

describe('Table Mountain', () => {
  it('has a cable that stays clear of the mountain, with the car hanging under it', () => {
    const { v, f } = read('view').near as { v: number[]; f: number[] }
    const ground = (x: number, z: number) => {
      let high = -Infinity
      for (let i = 0; i < f.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => [v[f[i + k] * 3], v[f[i + k] * 3 + 1], v[f[i + k] * 3 + 2]]), d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
        const s = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, t = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d
        if (s >= 0 && t >= 0 && s + t <= 1) high = Math.max(high, s * a[1] + t * b[1] + (1 - s - t) * c[1])
      }
      return high
    }
    for (const side of [-1, 1]) for (let t = 0.06; t < 0.96; t += 0.03) { const [x, y, z] = ropeAt(t, side); expect(y - HANG - ground(x, z), `${side} ${t.toFixed(2)}`).toBeGreaterThan(3) }
  })
  it('rides from one station to the other and turns once round', () => {
    expect([along(0), along(RIDE)]).toEqual([0, 1])
    for (let s = 1; s <= RIDE; s++) expect(along(s)).toBeGreaterThan(along(s - 1))
    expect(turned(RIDE)).toBeCloseTo(Math.PI * 2)
    // The real stations stand at 363 m and 1 067 m.
    expect(TOP_STATION[1] - FOOT_STATION[1]).toBeGreaterThan(690)
    expect(TOP_STATION[1] - FOOT_STATION[1]).toBeLessThan(715)
  })
  it('lets people reach everything there is to do', () => {
    // Whoever there is to talk to comes to where the player is.
    for (const s of spots.spots) if (s.id !== 'moment' && s.reach !== 0) expect(distance(bounds.free(...s.at), s.at), s.id).toBeLessThan((s.reach ?? REACH) - 0.2)
    const off = follow([spots.spot('town').at, ...route(top.ways, spots.spot('town').at, spots.spot('up').at), spots.spot('up').at])
    expect(distance(off, spots.spot('up').at)).toBeLessThan(REACH)
    const seat = follow([[-1451.6, 3856.4], ...route(top.ways, [-1451.6, 3856.4], spots.spot('bench').at), spots.spot('bench').at])
    expect(distance(seat, spots.spot('bench').at)).toBeLessThan(1.8)
  })
  it('has a café people can walk into, sit down in and look out of', () => {
    const { cafe } = top, was = daytime.minutes, went = (minutes: number) => { daytime.minutes = minutes; return cafe.holds(...walk(cafe.outside, cafe.entrance)) }
    expect([went(8 * 60), went(12 * 60), went(21 * 60)]).toEqual([false, true, false])
    daytime.minutes = 12 * 60
    const door = follow([[-1451.6, 3856.4], ...route(top.ways, [-1451.6, 3856.4], cafe.outside), cafe.outside])
    expect(distance(door, cafe.outside)).toBeLessThan(0.5)
    expect(distance(follow([cafe.outside, cafe.entrance, cafe.till]), cafe.till)).toBeLessThan(0.5)
    expect(cafe.tables.length).toBeGreaterThan(3)
    for (const t of cafe.tables) expect(distance(follow([cafe.entrance, cafe.flat(cafe.wide / 2, 3), cafe.beside(t)]), cafe.beside(t))).toBeLessThan(0.9)
    expect(cafe.into[1], 'the windows look north').toBeGreaterThan(0.9)
    expect(city.indoors(...cafe.entrance)).toBe(cafe)
    daytime.minutes = was
  })
  it('stands people to talk to where a player can stop in front of them', () => {
    const all = standAll(city, top.ways, () => 12 * 60)
    for (const { who, at, front } of all) {
      expect(distance(at, who.at), who.id).toBeLessThan(2)
      expect(bounds.clear(...front), who.id).toBe(true)
      expect(city.indoors(...at), who.id).toBeNull()
      for (const o of all) if (o !== all.find((a) => a.who === who)) expect(distance(at, o.at), `${who.id} ${o.who.id}`).toBeGreaterThan(4)
    }
    for (let time = 9 * 60; time < 20 * 60; time += 30) expect(LOCALS.filter((l) => isUp(l, time)).length, `${time}`).toBeGreaterThan(2)
  })
  it('keeps what they say short enough for a phone, with no two the same', () => {
    expect(new Set(LOCALS.map((l) => l.id)).size).toBe(LOCALS.length)
    for (const l of LOCALS) {
      expect(l.call.length, l.id).toBeLessThan(36)
      expect(l.lines.join(' ').length, l.id).toBeLessThan(260)
      expect(l.replies.length).toBeGreaterThan(1)
      // Every answer is a fair one.
      for (const r of l.replies) { expect(r.mood, r.text).toBeGreaterThan(0); expect(r.then.join(' ').length, r.text).toBeLessThan(300) }
    }
    for (const l of PEAK_TALK) expect(l.length, l).toBeLessThan(60)
    expect(new Set(PEAK_TALK).size).toBe(PEAK_TALK.length)
  })
  it('keeps people off the edge', () => {
    for (let i = 1; i < top.rim.length; i++) { const p = top.rim[i]; expect(city.away!.within(...p), `${p}`).toBe(false) }
    // Pushing at the edge for a long time gets nobody over it.
    for (let i = 1; i < top.rim.length; i += 4) { const from = bounds.free(...top.rim[i]), out: Pt = [top.rim[i][0] * 2 - from[0], top.rim[i][1] * 2 - from[1]]; if (city.away!.within(...from)) expect(city.away!.within(...walk(from, out))).toBe(true) }
  })
  it('puts the bench where the sun goes into the sea', () => {
    const { face } = spots.bench
    // A little south of west, as it sets at the end of December.
    expect(face[0]).toBeLessThan(-0.75)
    expect(face[1]).toBeGreaterThan(0)
  })
  it('stays a small download', () => {
    const size = (dir: string) => readdirSync(dir).map((n) => `${dir}/${n}`).filter((n) => /\.\w+$/.test(n)).reduce((s, n) => s + statSync(n).size, 0)
    expect(size('public/mountain')).toBeLessThan(4e6)
    expect(size('public/mountain/phone')).toBeLessThan(size('public/mountain') / 4)
  })
})

describe('The cable car', () => {
  const calm = [1, 2, 3, 4, 5, 6, 7].find((day) => !tooWindy({ week: 1, day }))!, windy = [1, 2, 3, 4, 5, 6, 7].find((day) => tooWindy({ week: 1, day }))!
  const start = (more = {}) => useLife.setState({ life: { ...newLife(1), day: calm, time: 11 * 60, cash: 900, ...more }, area: 'mountain', car: null, far: null, journey: null, resting: false, note: null })
  const life = () => useLife.getState().life!
  let went: string[] = []
  beforeEach(() => { went = []; world.go = (id) => { went.push(id) }; world.put = () => {}; player.moved = false; start() })

  it('takes the fare at the top, and nothing for the way down', () => {
    use('up')
    expect(useLife.getState().car).toBe('up')
    expect(life().cash).toBe(900)
    leaveCar()
    expect([life().cash, life().time, went]).toEqual([900 - TICKET, 11 * 60 + RIDE_TIME, ['down']])
    use('down')
    leaveCar()
    expect([life().cash, went]).toEqual([900 - TICKET, ['down', 'up']])
  })
  it('lifts the mood once a day', () => {
    const was = life().mood
    rideCar('up'); leaveCar()
    const once = life().mood
    expect(once).toBeGreaterThan(was + 10)
    rideCar('down'); leaveCar(); rideCar('up'); leaveCar()
    expect(life().mood).toBeLessThan(once)
  })
  it('stays shut in strong wind and out of hours', () => {
    for (const more of [{ day: windy }, { time: 7 * 60 }, { time: LAST_UP }]) {
      start(more)
      use('up')
      expect(useLife.getState().car, JSON.stringify(more)).toBe(null)
      expect(useLife.getState().note?.text).toBeTruthy()
    }
    expect(closed({ week: 1, day: windy, time: 12 * 60 })).toMatch(/windy/)
  })
  it('lets anyone climb for nothing, and get down again', () => {
    start({ cash: 10 })
    const was = life()
    use('up')
    expect(useLife.getState().car).toBe(null)
    expect([life().cash, life().time, went]).toEqual([10, was.time + WALK.up.minutes, ['down']])
    expect(life().energy).toBeLessThan(was.energy - 20)
    expect(life().mood).toBeGreaterThan(was.mood)
    expect(life().path.seen).toEqual(expect.arrayContaining(['see:table', 'live:gorge']))
    use('down')
    expect([useLife.getState().car, life().cash, went]).toEqual([null, 10, ['down', 'up']])
    // With no ticket, a car down is only for dusk or tired legs.
    for (const more of [{ time: SUNSET.from }, { energy: 20 }]) { start({ cash: 10, did: ['climbed'], ...more }); use('down'); expect(useLife.getState().car).toBe('down') }
    leaveCar()
    expect(climbed(life())).toBe(false)
    // Whoever has the money rides, but may climb if they like.
    start(); climb('up')
    expect([life().cash, useLife.getState().car]).toEqual([900, null])
  })
  it('says why nobody can climb now', () => {
    for (const more of [{ day: windy }, { time: CLIMB.to + 1 }, { energy: 20 }, { food: 5 }]) {
      start({ cash: 10, ...more })
      use('up')
      expect([life().time, went], JSON.stringify(more)).toEqual([more.time ?? 11 * 60, []])
      expect(useLife.getState().note?.text).toBeTruthy()
    }
    // Whoever may leave town on foot can also climb once they are there, even at the edge of what is allowed.
    for (const time of [7 * 60, CLIMB.to - WALK.there.minutes]) for (let energy = 0; energy <= 100; energy += 2) for (let food = 0; food <= 100; food += 5) { const s = { ...newLife(1), day: calm, time, energy, food }; if (!cantWalk(s)) expect(cantClimb(walkedThere(s)), `${time} ${energy} ${food}`).toBe(null) }
  })
  it('walks there from town with less than the taxi fare', () => {
    start({ cash: 10 }); useLife.setState({ area: 'town' })
    use('mountain')
    expect(useLife.getState().journey?.to).toBe('mountain')
    arrived('mountain'); landed()
    expect([life().cash, life().time, went, useLife.getState().area]).toEqual([10, 11 * 60 + WALK.there.minutes, ['up'], 'mountain'])
    start({ cash: 10, time: 18 * 60 }); useLife.setState({ area: 'town' })
    use('mountain')
    expect(useLife.getState().journey).toBe(null)
    expect(useLife.getState().note?.text).toMatch(/Too late.*shift/)
  })
  it('always brings people down again', () => {
    start({ day: windy, time: 20.9 * 60, cash: 0 })
    use('down')
    expect(useLife.getState().car).toBe('down')
  })
  it('points at the bench before sunset and at the last car after it', () => {
    expect(nextStop(life(), true)).toBe(null)
    expect(nextStop({ ...life(), time: 19 * 60 }, true)).toBe('bench')
    expect(nextStop({ ...life(), time: 20.6 * 60 }, true)).toBe('down')
    expect(nextStop({ ...life(), cash: 20 }, false)).toBe('up')
    expect(nextStop({ ...life(), cash: 20, time: 18 * 60 }, false)).toBe('town')
  })
  it('sells a meal in the café, and stamps the city book for it', () => {
    start({ food: 20 })
    use('till20')
    expect(useLife.getState().panel).toBe('till')
    useLife.setState({ panel: null })
    use('seat20_1')
    expect(useLife.getState()).toMatchObject({ panel: 'seat', place: 20, seat: 1 })
    order(EATS.summit[0]); finishMeal()
    expect(life().cash).toBe(900 - EATS.summit[0].price)
    expect(life().food).toBeGreaterThan(60)
    expect(life().path.seen).toContain(stampOf(20))
    useLife.setState({ panel: null })
    start({ time: 21 * 60 - 5 })
    use('till20')
    expect(useLife.getState().panel).toBeNull()
  })
  it('lets you talk to each person once a day', () => {
    const who = LOCALS[1], was = life()
    useLife.setState({ met: { who, said: -1 } })
    use('moment')
    expect(useLife.getState().panel).toBe('moment')
    expect(talker()?.who).toBe(who.who)
    answerStranger(0)
    expect(life().mood).toBeGreaterThan(was.mood)
    expect(life().time).toBe(was.time + who.replies[0].minutes)
    expect(life().did).toContain(talkedTo(who.id))
    const once = life()
    answerStranger(1)
    useLife.setState({ met: { who, said: -1 } })
    answerStranger(1)
    expect(life()).toBe(once)
    useLife.setState({ panel: null, met: null })
  })
  it('has a taxi there from Long Street', () => {
    useLife.setState({ area: 'town' })
    use('mountain')
    expect(useLife.getState().far?.to).toBe('mountain')
  })
})
