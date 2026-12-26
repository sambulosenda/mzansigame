import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Pt } from '../src/shared/geometry'
import { distance, inside } from '../src/shared/geometry'
import { PAVEMENT } from '../src/city/streets'
import { FARE, newLife, rideFar, seaAir } from '../src/life/rules'
import { boundsOf } from '../src/player/bounds'
import { buildPromenade } from '../src/seapoint/build'
import { LANDING, WIDE, readSeaPoint } from '../src/seapoint/load'
import { player } from '../src/store'

// The save listens to the page, and there is none here.
vi.stubGlobal('addEventListener', () => {})
vi.stubGlobal('document', { hidden: false, addEventListener: () => {} })
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const { arrived, getOff, landed, leaveArea, lost, move, use, useLife, world } = await import('../src/life/store')

const read = (name: string) => JSON.parse(readFileSync(`public/seapoint/${name}.json`, 'utf8'))
const place = readSeaPoint({ buildings: read('buildings'), ground: read('ground'), mountain: read('mountain'), props: read('props'), streets: read('streets') } as never, read('shore'))
const { city, shore } = place, built = buildPromenade(place), bounds = boundsOf(city)
bounds.add('promenade', built.footings)
const go = (p: Pt, d: Pt, by: number): Pt => [p[0] + d[0] * by, p[1] + d[1] * by]
/** Walks towards a point for a while, as a player holding the stick would. */
const walk = (from: Pt, to: Pt, metres = distance(from, to) * 1.5) => {
  let p = from
  for (let s = 0; s < metres && distance(p, to) > 0.15; s += 0.1) { const l = distance(p, to); p = bounds.step(p[0], p[1], ((to[0] - p[0]) / l) * 0.1, ((to[1] - p[1]) / l) * 0.1) }
  return p
}

describe('Sea Point', () => {
  it('has three flights of steps that can be walked down to the sand and back up', () => {
    expect(shore.stairs).toHaveLength(3)
    for (const s of shore.stairs) {
      const top = go(go(s.at, s.to, LANDING / 2), s.out, -2.5), landing = go(go(s.at, s.to, LANDING / 2), s.out, WIDE / 2 - 0.1), foot = go(go(s.at, s.to, s.long + 1), s.out, WIDE / 2 - 0.1)
      let p = walk(top, landing)
      expect(distance(p, landing)).toBeLessThan(0.3)
      p = walk(p, foot)
      expect(distance(p, foot)).toBeLessThan(0.3)
      expect(shore.onLand(...p)).toBe(false)
      expect(city.ground.heightAt(...p)).toBeLessThan(s.top - 1)
      p = walk(walk(p, landing), top)
      expect(shore.onLand(...p)).toBe(true)
    }
  })
  it('drops no more than one tread at a time on the steps', () => {
    for (const s of shore.stairs) for (let u = 0.1; u < s.long + 1; u += 0.1) {
      const [a, b] = [u, u + 0.1].map((k) => city.ground.heightAt(...go(go(s.at, s.to, k), s.out, WIDE / 2)))
      expect(Math.abs(a - b)).toBeLessThan(0.3)
    }
  })
  it('keeps people from walking through the sea wall anywhere else', () => {
    for (const { a, b, out } of shore.pieces) for (let t = 0.05; t < 1; t += 0.1) {
      const at: Pt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
      if (!city.away!.within(...go(at, out, -2)) || shore.stairs.some((s) => distance(s.at, at) < 6)) continue
      const from = bounds.free(...go(at, out, -2))
      expect(shore.onLand(...walk(from, go(at, out, 3), 6)), `${at.map(Math.round)}`).toBe(true)
    }
  })
  it('stops people at the water', () => {
    const p = walk(bounds.free(-3035, -655), [-3300, -900], 300)
    expect(shore.bedAt(...p)).toBeGreaterThan(0)
    expect(city.ground.heightAt(...p) + PAVEMENT).toBeGreaterThan(0)
  })
  it('puts barriers where the area ends, and leaves room to walk from one end to the other', () => {
    expect(built.barriers.length).toBeGreaterThan(10)
    const line = shore.promenade.filter((p) => inside(p, shore.zone) && bounds.clear(...p))
    expect(distance(line[0], line[line.length - 1])).toBeGreaterThan(900)
    let p = line[0]
    for (const next of line) p = walk(p, next, distance(p, next) * 2 + 1)
    expect(distance(p, line[line.length - 1])).toBeLessThan(1)
  })
})

describe('Going to Sea Point', () => {
  beforeEach(() => {
    world.go = world.arrive = () => {}
    useLife.setState({ area: 'town', journey: null, far: null, life: { ...newLife(1), time: 600 }, saved: null })
  })
  it('charges one fare on arrival, and nothing when it fails to load', () => {
    const { cash } = useLife.getState().life!
    use('seapoint')
    leaveArea()
    expect(useLife.getState().journey?.to).toBe('seapoint')
    expect(useLife.getState().life!.cash).toBe(cash)
    lost()
    expect(useLife.getState()).toMatchObject({ area: 'town', journey: null })
    expect(useLife.getState().life!.cash).toBe(cash)
    use('seapoint')
    leaveArea()
    arrived('seapoint')
    arrived('seapoint')
    landed()
    getOff()
    expect(useLife.getState()).toMatchObject({ area: 'seapoint', journey: null })
    expect(useLife.getState().life!.cash).toBe(cash - FARE)
  })
  it('turns away someone who can’t pay, but always brings them home', () => {
    const broke = { ...newLife(1), time: 600, cash: 3 }
    useLife.setState({ life: broke })
    use('seapoint')
    expect(useLife.getState().far).toBeNull()
    useLife.setState({ area: 'seapoint' })
    use('town')
    leaveArea()
    arrived('town')
    landed()
    getOff()
    expect(useLife.getState().area).toBe('town')
    expect(useLife.getState().life!.cash).toBeGreaterThanOrEqual(0)
  })
  it('lifts the mood once a day', () => {
    const life = { ...newLife(1), time: 600, mood: 40 }, once = seaAir(life)
    expect(once.mood).toBeGreaterThan(life.mood)
    expect(seaAir(once).mood).toBe(once.mood)
    expect(rideFar(life).time).toBeGreaterThan(life.time)
  })
  it('runs straight on when already there', () => {
    let done = false
    move('town', '', () => { done = true })
    expect(done).toBe(true)
    expect(player).toBeDefined()
  })
})
