import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { houseAt, isHouse, paintHouses } from '../src/city/bokaap'
import { readCity } from '../src/city/data'
import { parkedCars } from '../src/city/parked'
import { poles } from '../src/city/wires'
import { boundsOf } from '../src/player/bounds'
import { HEROES, KINDS } from '../src/shared/format'
import { distance, inside, nearestOnSegment } from '../src/shared/geometry'
import type { Pt } from '../src/shared/geometry'

const read = (name: string) => JSON.parse(readFileSync(`public/city/${name}.json`, 'utf8'))
const city = readCity({ buildings: read('buildings'), ground: read('ground'), mountain: read('mountain'), props: read('props'), streets: read('streets') } as never)
const hero = (name: (typeof HEROES)[number]) => city.near.find((b) => b.hero === HEROES.indexOf(name))!
const reach = (p: Pt, ring: Pt[]) => Math.min(...ring.map((a, i) => distance(p, nearestOnSegment(p, a, ring[(i + 1) % ring.length]))))

describe('the edge of Bo-Kaap', () => {
  it('has the Auwal Mosque on Dorp Street and Mosque Shafee on Chiappini Street', () => {
    expect(inside([-346, -54], hero('auwal').ring)).toBe(true)
    expect(inside([-362, -278], hero('shafee').ring)).toBe(true)
    expect(inside([-119, 115], hero('noor').ring)).toBe(true)
  })

  it('lets nobody into a mosque, and keeps stalls and kiosks away from them', () => {
    const { stalls, kiosks, flowers } = read('props'), selling = [stalls, kiosks, flowers].flatMap((list: number[]) => Array.from({ length: list.length / 3 }, (_, i): Pt => [list[i * 3] / 10, list[i * 3 + 1] / 10]))
    for (const { ring } of [hero('auwal'), hero('shafee'), hero('noor')]) {
      const middle: Pt = [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length]
      expect(boundsOf(city).clear(...middle)).toBe(false)
      expect(selling.filter((p) => reach(p, ring) < 30)).toEqual([])
    }
  })

  it('never paints an invented house like the house beside it', () => {
    const houses = city.near.filter((b) => isHouse(b, KINDS[b.k])), paint = paintHouses(houses, (b) => Math.abs(Math.sin(b.ring[0][0])))
    const colour = (b: (typeof houses)[number]) => houseAt(b)?.wall ?? paint.get(b)
    const middle = (b: (typeof houses)[number]): Pt => [b.ring.reduce((s, p) => s + p[0], 0) / b.ring.length, b.ring.reduce((s, p) => s + p[1], 0) / b.ring.length]
    expect(houses.length).toBeGreaterThan(100)
    expect(houses.filter((a) => !houseAt(a) && houses.some((b) => b !== a && distance(middle(a), middle(b)) < 9 && colour(a) === colour(b)))).toEqual([])
  })

  it('stands its poles clear of buildings and parked cars', () => {
    const cars = parkedCars(city).solids
    expect(poles(city).length).toBeGreaterThan(20)
    expect(poles(city).filter(({ at: [x, , z] }) => city.collider.solidAt(x, 0, z) || cars.some((c) => inside([x, z], c.ring)))).toEqual([])
  })
})
