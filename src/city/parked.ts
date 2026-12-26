/** Cars parked along the kerb: where they stand, and their shapes for the player to bump into, along with the coffee cart's and the flower sellers' buckets. */
import type { Pt } from '../shared/geometry'
import { seeded } from './buildings'
import { STOPS } from '../life/route'
import { cartRing } from './cart'
import type { Solid } from './collider'
import type { City } from './data'
import { hasParking } from './layout'
import { finish } from './finish'
import { walkLine } from './props'

export const PAINTS = ['#f2f2ef', '#c9ccd0', '#8b9096', '#2b2f36', '#9e2b2b', '#2c4f7c', '#e8e4da', '#5a6a5c']
export type ParkedCar = { x: number; z: number; dx: number; dz: number; colour: string }

/** The buckets of each flower seller, three rows deep. */
const flowerRings = (list: number[]) => Array.from({ length: list.length / 3 }, (_, i): Pt[] => {
  const x = list[i * 3] / 10, z = list[i * 3 + 1] / 10, a = (list[i * 3 + 2] * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a)
  return [[-1.65, -0.8], [1.65, -0.8], [1.65, 0.75], [-1.65, 0.75]].map(([u, v]): Pt => [x + c * u - s * v, z + s * u + c * v])
})

const known = new WeakMap<City, ReturnType<typeof find>>()
export const parkedCars = (city: City) => { const had = known.get(city) ?? find(city); known.set(city, had); return had }

function find(city: City) {
  const cars: ParkedCar[] = [...(city.away?.cars ?? [])]
  for (const s of city.streets) {
    if (!hasParking(s)) continue
    walkLine(s.line, 6.2, ([x, z], [dx, dz]) => {
      const r = seeded(x, z)
      for (const side of [-1, 1]) {
        // Computers have room for some of the bays left empty elsewhere.
        const more = r() < 0.5 ? finish.parts && seeded(z + side, x) : r
        if (!more || (more !== r && more() > 0.45)) continue
        const off = s.width / 2 - 1.05, px = x - dz * off * side, pz = z + dx * off * side
        // Keep corners clear.
        if (city.streets.some((o) => o.name !== s.name && o.kind !== 'service' && o.line.some((q) => Math.hypot(q[0] - px, q[1] - pz) < 13))) continue
        // Taxi stops too, or nobody could get to the door.
        if (STOPS.some(({ near }) => Math.hypot(near[0] - px, near[1] - pz) < 11)) continue
        cars.push({ x: px, z: pz, dx, dz, colour: PAINTS[Math.floor(more() * PAINTS.length)] })
      }
    }, 5)
  }
  const ring = ({ x, z, dx, dz }: ParkedCar) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]): Pt => [x + dx * 2.05 * a - dz * 0.88 * b, z + dz * 2.05 * a + dx * 0.88 * b])
  return { cars, solids: [...cars.map((c): Solid => ({ ring: ring(c), top: 1e4, car: true })), ...[...(city.away ? [] : [cartRing()]), ...flowerRings(city.props.flowers)].map((r): Solid => ({ ring: r, top: 1e4, lid: city.ground.heightAt(...r[0]) + 0.9 }))] }
}
