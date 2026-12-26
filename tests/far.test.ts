import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { createCollider } from '../src/city/collider'
import { readCity } from '../src/city/data'
import { onRoad } from '../src/city/layout'
import { parkedCars } from '../src/city/parked'
import { SEA, TOWN, bayAt, past, swing, underTaxi } from '../src/life/bay'
import type { Bay } from '../src/life/bay'
import { findPlaces } from '../src/life/places'
import { newLife } from '../src/life/rules'
import { drive } from '../src/life/taxis'
import { readSeaPoint } from '../src/seapoint/load'
import { beachLanes, rank } from '../src/seapoint/rank'
import type { City } from '../src/city/data'

vi.stubGlobal('addEventListener', () => {})
vi.stubGlobal('document', { hidden: false, addEventListener: () => {} })
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
const { arrived, getOff, landed, leaveArea, leave, lost, paused, skipRide, use, useLife, world } = await import('../src/life/store')

const read = (name: string, from: string) => JSON.parse(readFileSync(`public/${from}/${name}.json`, 'utf8'))
const files = (from: string) => ({ ground: read('ground', from), mountain: read('mountain', from), buildings: read('buildings', from), streets: read('streets', from), props: read('props', from) }) as never
const town = readCity(files('city')), places = findPlaces(town), sea = readSeaPoint(files('seapoint'), read('shore', 'seapoint'))
const ends: [string, City, Bay][] = [['Long and Castle', town, bayAt(places.loop, places.spot('seapoint').at, TOWN)], ['Long and Dorp', town, bayAt(places.loop, places.spot('mountain').at, TOWN)], ['Sea Point', sea.city, bayAt(beachLanes(sea)[0], rank(sea).at, SEA)]]

/** The corners and sides of the taxi with its middle `d` along the lane. */
function outline(bay: Bay, d: number) {
  const at = (s: number) => { const p = bay.lane.path.sample(s), by = swing(bay, s); return [p.x + p.dz * by, p.z - p.dx * by] }
  const [fx, fz] = at(d + 1.6), [bx, bz] = at(d - 1.6), long = Math.hypot(fx - bx, fz - bz), dx = (fx - bx) / long, dz = (fz - bz) / long, x = (fx + bx) / 2, z = (fz + bz) / 2
  return [-2.7, -1.35, 0, 1.35, 2.7].flatMap((a) => [-0.9, 0.9].map((b): [number, number] => [x + dx * a - dz * b, z + dz * a + dx * b]))
}

describe.each(ends)('the far taxi at %s', (name, city, bay) => {
  it('pulls in and out without touching a parked car or going up the kerb', () => {
    const spot = bay.lane.path.sample(bay.d), cars = (city.away ?? parkedCars(city)).cars.filter((c) => Math.hypot(c.x - spot.x, c.z - spot.z) < 40)
    expect(cars.length).toBeGreaterThan(0)
    for (let s = -20; s < 20; s += 0.5) for (const [x, z] of outline(bay, bay.d + s)) {
      const hit = cars.some((c) => Math.abs((x - c.x) * c.dx + (z - c.z) * c.dz) < 2.05 && Math.abs((x - c.x) * c.dz - (z - c.z) * c.dx) < 0.86)
      expect(hit, `${s} m past the bay hits a car`).toBe(false)
      const on = onRoad(city, [x, z], (r) => r.kind === 'road')!
      expect(Math.hypot(on.at[0] - x, on.at[1] - z), `${s} m past the bay`).toBeLessThan(on.street.width / 2 + 0.35)
    }
  })
  it('leaves room at the sign to stand and walk past', () => {
    const { at } = city === town ? places.spot(name === 'Long and Dorp' ? 'mountain' : 'seapoint') : rank(sea), taxi = createCollider([{ ring: underTaxi(bay), top: 99 }])
    expect(taxi.clear(...at, 0.8)).toBe(true)
    expect(Math.min(...underTaxi(bay).map((p) => Math.hypot(p[0] - at[0], p[1] - at[1])))).toBeLessThan(4)
  })
  it('stops in the bay, and no robot stands in the way there', () => {
    expect(bay.lane.robots.filter((r) => past(bay, r.d) > -bay.from && past(bay, r.d) < 0)).toEqual([])
    const t = { d: bay.d - bay.from, speed: 9, halt: 0, last: -1, gave: -1, waited: 0 }
    let s = 0
    while (past(bay, t.d) < -0.3 && s < 40) { drive(bay.lane, [t], 0, -past(bay, t.d), 11, 1 / 30); s += 1 / 30 }
    expect(s).toBeLessThan(18)
    expect(t.speed).toBeLessThan(1.5)
  })
})

describe('the ride', () => {
  const start = () => { world.go = () => {}; useLife.setState({ area: 'town', journey: null, far: null, life: { ...newLife(1), time: 600 }, saved: null }); use('seapoint') }
  it('stops the clock, and charges only once you are out at the other end', () => {
    start()
    const { cash } = useLife.getState().life!
    expect(paused()).toBe(true)
    leaveArea(); leaveArea()
    arrived('seapoint'); landed()
    expect(useLife.getState()).toMatchObject({ area: 'seapoint', far: { leg: 'on' } })
    expect(useLife.getState().life!.cash).toBe(cash)
    // Closed here, the week carries on from before the ride.
    expect(useLife.getState().saved?.area).toBeUndefined()
    getOff(); getOff()
    expect(useLife.getState().far).toBeNull()
    expect(useLife.getState().life!.cash).toBeLessThan(cash)
    expect(useLife.getState().saved?.area).toBe('seapoint')
  })
  it('can be skipped at either end', () => {
    start()
    skipRide(); arrived('seapoint'); landed()
    expect(useLife.getState()).toMatchObject({ area: 'seapoint', far: null, journey: null })
    use('town'); leaveArea(); arrived('town'); landed(); skipRide()
    expect(useLife.getState()).toMatchObject({ area: 'town', far: null })
  })
  it('puts you back at the kerb when the other place can’t be loaded', () => {
    start(); leaveArea(); lost()
    expect(useLife.getState()).toMatchObject({ area: 'town', far: null, journey: null })
    expect(paused()).toBe(false)
  })
  it('leaves nobody in a taxi when the week is closed halfway', () => {
    start(); leaveArea(); leave()
    arrived('seapoint'); landed()
    expect(useLife.getState()).toMatchObject({ far: null, life: null })
  })
})
