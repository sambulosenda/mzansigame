import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildBuildings } from '../src/city/buildings'
import { readCity } from '../src/city/data'
import type { City } from '../src/city/data'
import { createPath } from '../src/city/props'
import type { Path } from '../src/city/props'
import { buildWalks } from '../src/city/walks'
import type { Walk } from '../src/city/walks'
import { clearOf, createLane, onWay, reachable, weave } from '../src/city/weave'
import { mallAt } from '../src/life/mall'
import { boundsOf } from '../src/player/bounds'
import { buildPromenade } from '../src/seapoint/build'
import { readSeaPoint } from '../src/seapoint/load'
import { strolls } from '../src/seapoint/strolls'
import { distance } from '../src/shared/geometry'

const load = (area: string) => { const read = (name: string) => JSON.parse(readFileSync(`public/${area}/${name}.json`, 'utf8')); return { read, files: { buildings: read('buildings'), ground: read('ground'), mountain: read('mountain'), props: read('props'), streets: read('streets') } as never } }
type Way = { path: Path; middle: number; sides: number[] }
const plain = ({ path, wide = 0.5 }: Walk): Way => ({ path, middle: 0, sides: [-wide / 2, 0, wide / 2] })

/** Builds the walls, posts and railings along these ways, as the game does when someone comes near. */
function build(city: City, ways: Way[]) {
  const points = ways.flatMap(({ path }) => Array.from({ length: Math.floor(path.length / 10) }, (_, i) => path.sample(i * 10)))
  for (const t of buildBuildings(city).near) if (points.some((p) => distance([p.x, p.z], [t.x, t.z]) < t.radius + 15)) boundsOf(city).add(`tile ${t.x},${t.z}`, t.close().footings)
}
/** Walks both ways along every line. Returns how much of it would have been inside something, the places still in the way and the longest leap sideways. */
function stroll(city: City, { path, middle, sides }: Way) {
  const { fits, beside } = boundsOf(city), lane = createLane(path, middle, fits), stuck: string[] = []
  let steps = 0, before = 0, leap = 0
  for (const side of sides) for (const way of [1, -1]) {
    const start = way > 0 ? 0 : path.length - 0.05, off = lane.near(start, side), w = { off, aim: off, cell: -1 }
    let was: readonly [number, number] | null = null
    for (let gone = 0.05; gone < path.length; gone += 0.1) {
      const d = way > 0 ? gone : path.length - gone, wish = side + Math.sin(d * 0.09 + side) * 0.3, p = onWay(path, d), at = (o: number) => [p.x - p.dz * o, p.z + p.dx * o] as const
      const line = weave(w, lane, d, way, wish, 0.1)
      const spot = clearOf(...at(line), fits, beside), now: readonly [number, number] | null = spot && was ? reachable({ x: was[0], z: was[1] }, spot, 0.25) : spot
      steps++
      if (!fits(...at(wish), 0.15)) before++
      if (!now || !fits(...now, 0.12)) stuck.push(at(line).map(Math.round).join())
      else if (was) { const l = distance([...now], [...was]); leap = Math.max(leap, l) }
      was = now
    }
  }
  return { steps, before: before / steps, stuck: stuck.length / steps, places: [...new Set(stuck)], leap }
}

describe('passers-by', () => {
  it('go round everything that stands in the streets of the city', () => {
    const { files } = load('city'), city = readCity(files), long = createPath(city.route)
    const ways: Way[] = [...[-7, 7].map((middle) => ({ path: long, middle, sides: [6.6, 6.95, 7.3].map((s) => Math.sign(middle) * s) })), ...buildWalks(city).map(plain), { path: createPath([mallAt(3, 0), mallAt(67, 0)]), middle: 0, sides: [-1.15, -0.4, 0.25] }]
    build(city, ways)
    ways.forEach((way, i) => {
      const r = stroll(city, way)
      expect(r.stuck, `way ${i} at ${r.places.join(' ')}`).toBeLessThan(0.002)
      expect(r.leap, `way ${i}`).toBeLessThan(0.26)
    })
  }, 60000)
  it('go round everything on the promenade at Sea Point', () => {
    const { files, read } = load('seapoint'), place = readSeaPoint(files, read('shore'))
    boundsOf(place.city).add('promenade', buildPromenade(place).footings)
    const ways = strolls(place).map(plain)
    build(place.city, ways)
    ways.forEach((way, i) => {
      const r = stroll(place.city, way)
      expect(r.stuck, `way ${i} at ${r.places.join(' ')}`).toBeLessThan(0.002)
    })
  }, 60000)
})
