import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { readCity } from '../src/city/data'
import { WALKERS } from '../src/city/loft'
import { ALL_LINES, inTaxi, overheard } from '../src/life/chatter'
import { meet } from '../src/life/grow'
import { CORNERS, MOMENTS, PARTS_OF_DAY, inFront, momentAt, onCobbles, stopMark } from '../src/life/moments'
import type { Corner, Part } from '../src/life/moments'
import { isFirstThursday } from '../src/life/nights'
import { findPlaces } from '../src/life/places'
import * as r from '../src/life/rules'
import type { Life } from '../src/life/rules'
import { forecast } from '../src/life/weather'
import { byMosque } from '../src/physics/things'
import { boundsOf } from '../src/player/bounds'
import { distance } from '../src/shared/geometry'

const one = (id: string) => MOMENTS.find((m) => m.id === id)!
/** Everyone met in this many days by someone who stops for them all, always giving the same answer when there is one. */
function wander(days: number, answer: (id: string) => number = () => 0) {
  let s: Life = { ...r.newLife(5), cash: 5000 }
  const met: { id: string; n: number; part: Part }[] = []
  for (let n = 1; n <= days; n++) {
    for (const [part, { from }] of PARTS_OF_DAY.entries()) {
      s = { ...s, time: from + 100 }
      const now = momentAt(s)
      if (!now) continue
      met.push({ id: now.moment.id, n, part: now.part })
      s = meet(s, now.moment.id, Math.min(answer(now.moment.id), now.moment.replies.length - 1), now.part)
      expect(momentAt({ ...s, time: from + 150 })).toBeNull()
      expect(s.did).toContain(stopMark(part as Part))
    }
    s = r.sleep({ ...s, time: 22 * 60, cash: 5000 })
  }
  return { met, s }
}

describe('people who stop you', () => {
  it('starts with a greeting, and has somebody on most of the first ten days', () => {
    const { met } = wander(10)
    expect(met[0]).toMatchObject({ id: 'greet', n: 1, part: 0 })
    expect(new Set(met.map((m) => m.n)).size).toBeGreaterThanOrEqual(9)
    expect(new Set(met.map((m) => m.id)).size).toBe(met.length)
  })
  it('waits four weeks before anyone comes round again, and everyone turns up in the end', () => {
    const seen = new Set<string>()
    for (const answer of [0, 1]) {
      const { met } = wander(140, () => answer), last = new Map<string, number>()
      for (const { id, n } of met) { seen.add(id); if (last.has(id)) expect(n - last.get(id)!).toBeGreaterThanOrEqual(28); last.set(id, n) }
    }
    expect(MOMENTS.map((m) => m.id).filter((id) => !seen.has(id))).toEqual([])
  })
  it('remembers what you said: the lost visitor comes back happy or not', () => {
    const back = (answer: number) => { const { met } = wander(40, (id) => (id === 'lost' ? answer : 0)); return met.map((m) => m.id) }
    expect(back(0)).toContain('lost2'); expect(back(0)).not.toContain('lost3')
    expect(back(1)).toContain('lost3'); expect(back(1)).not.toContain('lost2')
  })
  it('keeps to the day: no koesisters but on Sunday, papers only fly in the wind, and nobody in the way of a night out', () => {
    for (let week = 1; week <= 12; week++) for (let day = 1; day <= 7; day++) for (const [part, { from, to }] of PARTS_OF_DAY.entries()) for (let time = from; time < to; time += 30) {
      const m = momentAt({ ...r.newLife(1), week, day, time })?.moment, { windy, outage } = forecast(week, day)
      if (part === 2 && isFirstThursday(week, day)) expect(m).toBeUndefined()
      if (m?.id === 'koesisters') expect(day).toBe(7)
      if (m?.id === 'papers') expect(windy).toBe(true)
      if (m?.id === 'robots' || m?.id === 'melting') expect(outage && time >= outage.from && time < outage.to).toBe(true)
    }
  })
  it('never takes money you don’t have, answers once, and never leaves you without a free answer', () => {
    const s = { ...r.newLife(1), cash: 10, time: 13 * 60 }, at = one('gatsby').replies.findIndex((x) => x.cost)
    expect(meet(s, 'gatsby', at, 1)).toBe(s)
    const fed = meet({ ...s, cash: 100 }, 'gatsby', at, 1)
    expect(fed.cash).toBe(75)
    expect(fed.food).toBeGreaterThan(s.food)
    expect(meet(fed, 'gatsby', at, 1)).toBe(fed)
    for (const m of MOMENTS) { expect(m.replies.some((x) => !x.cost), m.id).toBe(true); expect(WALKERS).toContain(m.kind); m.company?.forEach((k) => expect(WALKERS).toContain(k)) }
  })
  it('keeps who you met in a save, and drops what makes no sense', () => {
    const s = meet(r.newLife(1), 'greet', 1, 0)
    expect(r.readLife(JSON.stringify(s))!.path.met).toEqual({ greet: [1, 1] })
    const odd = { ...s, path: { ...s.path, met: { greet: [1, 9], nobody: [1, 0], water: 'x', lost: [2, 0] } } }
    expect(r.readLife(JSON.stringify(odd))!.path.met).toEqual({ lost: [2, 0] })
    const { met: _, ...old } = s.path
    expect(r.readLife(JSON.stringify({ ...s, path: old }))!.path.met).toEqual({})
  })
  it('gives free afternoons somewhere to go', () => {
    const s = { ...r.newLife(1), time: 15 * 60, food: 80, energy: 80, shiftsToday: 1 }
    expect(r.goal(s)).toMatchObject({ id: 'moment' })
    expect(r.goal({ ...s, did: [stopMark(1)] })).toMatchObject({ free: true })
  })
})

it('stands everyone on open ground, clear of doors, stops and mosques', () => {
  const read = (n: string) => JSON.parse(readFileSync(`public/city/${n}.json`, 'utf8'))
  const city = readCity({ buildings: read('buildings'), ground: read('ground'), mountain: read('mountain'), props: read('props'), streets: read('streets') } as never), places = findPlaces(city), bounds = boundsOf(city)
  for (const at of Object.keys(CORNERS) as Corner[]) {
    const p = inFront(places.corners, { ...one('greet'), at })
    expect(bounds.clear(...p), at).toBe(true)
    expect(bounds.clear(...places.corners[at].at), at).toBe(true)
    expect(byMosque(city, p), at).toBe(false)
    const near = places.spots.filter((s) => s.id !== 'moment' && distance(s.at, p) < 3.4).map((s) => `${at} ${s.id}`)
    expect(near).toEqual([])
    // A wall behind them on the street, so nobody waits in the mouth of a side road.
    const { at: [x, z], face } = places.corners[at]
    if (!onCobbles(at) && at !== 'mall') expect([1, 2, 3].some((m) => city.collider.solidAt(x + face[0] * m, 0, z + face[1] * m)), `wall behind ${at}`).toBe(true)
  }
})

it('talks about the day it is', () => {
  const all = (week: number, day: number, time: number, from = overheard) => { const heard: string[] = []; for (;;) { const t = from(week, day, time, heard, Math.random); if (!t) return heard; heard.push(t) } }
  expect(all(1, 2, 13 * 60).join()).toContain('This wind!')
  expect(all(1, 3, 13 * 60).join()).not.toContain('This wind!')
  expect(all(1, 1, 20 * 60).join()).toContain('Robots are out')
  expect(all(1, 5, 9 * 60, inTaxi).join()).toContain('Happy Friday')
  expect(new Set(ALL_LINES).size).toBe(ALL_LINES.length)
})
