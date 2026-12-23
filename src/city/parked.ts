/** Cars parked along the kerb: where they stand, and their shapes for the player to bump into, along with the coffee cart's. */
import type { Pt } from '../shared/geometry'
import { seeded } from './buildings'
import { STOPS } from '../life/route'
import { cartRing } from './cart'
import { createCollider } from './collider'
import type { City } from './data'
import { walkLine } from './props'

const PAINTS = ['#f2f2ef', '#c9ccd0', '#8b9096', '#2b2f36', '#9e2b2b', '#2c4f7c', '#e8e4da', '#5a6a5c']
export type ParkedCar = { x: number; z: number; dx: number; dz: number; colour: string }

const known = new WeakMap<City, ReturnType<typeof find>>()
export const parkedCars = (city: City) => { const had = known.get(city) ?? find(city); known.set(city, had); return had }

function find(city: City) {
  const cars: ParkedCar[] = []
  const lined = ['Long Street', 'Loop Street', 'Bree Street', 'Church Street', 'Wale Street', 'Chiappini Street', 'Rose Street', 'Burg Street']
  for (const s of city.streets) {
    if (!s.name || !lined.includes(s.name) || s.width < 7) continue
    walkLine(s.line, 6.2, ([x, z], [dx, dz]) => {
      const r = seeded(x, z)
      for (const side of [-1, 1]) {
        if (r() < 0.5) continue
        const off = s.width / 2 - 1.05, px = x - dz * off * side, pz = z + dx * off * side
        // Keep corners clear.
        if (city.streets.some((o) => o.name !== s.name && o.kind !== 'service' && o.line.some((q) => Math.hypot(q[0] - px, q[1] - pz) < 13))) continue
        // Taxi stops too, or nobody could get to the door.
        if (STOPS.some(({ near }) => Math.hypot(near[0] - px, near[1] - pz) < 11)) continue
        cars.push({ x: px, z: pz, dx, dz, colour: PAINTS[Math.floor(r() * PAINTS.length)] })
      }
    }, 5)
  }
  const ring = ({ x, z, dx, dz }: ParkedCar) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]): Pt => [x + dx * 2.05 * a - dz * 0.88 * b, z + dz * 2.05 * a + dx * 0.88 * b])
  return { cars, solid: createCollider(cars.map((c) => ({ ring: ring(c), top: 1e4 })).concat({ ring: cartRing(), top: 1e4 })) }
}
