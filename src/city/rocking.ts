/** Parked cars that have been bumped: they rock on their springs, and a hard knock sets off the alarm. Nothing here draws. */
import { seeded } from './buildings'
import type { City } from './data'
import { parkedCars } from './parked'
import type { ParkedCar } from './parked'

export type Rock = { car: ParkedCar; pitch: number; roll: number; pitchRate: number; rollRate: number; /** Seconds of alarm left. */ alarm: number; /** Seconds since it began. */ t: number }
/** Metres a second at which an alarm goes off, how long it lasts, and the share of cars that have one that works. */
const LOUD = 2.6, LASTS = 9, FITTED = 0.7
export const rocking = new Map<ParkedCar, Rock>()

/** The parked car within reach of a point, the nearest if there are two, or undefined. */
export function carAt(city: City, x: number, z: number, reach = 0.6) {
  let best: ParkedCar | undefined, least = reach
  for (const c of parkedCars(city).cars) {
    const px = x - c.x, pz = z - c.z
    if (Math.abs(px) > 3.5 || Math.abs(pz) > 3.5) continue
    const off = Math.max(Math.abs(px * c.dx + pz * c.dz) - 2.05, Math.abs(pz * c.dx - px * c.dz) - 0.88)
    if (off < least) { least = off; best = c }
  }
  return best
}

/** Something hits the car nearest to x, z at `hard` metres a second, weighing `mass` kilograms. True if that sets the alarm off. */
export function bump(city: City, x: number, z: number, hard: number, mass: number) {
  const car = carAt(city, x, z)
  if (!car) return false
  const r = rocking.get(car) ?? { car, pitch: 0, roll: 0, pitchRate: 0, rollRate: 0, alarm: 0, t: 0 }
  rocking.set(car, r)
  // Away from where it was hit: over to the other side, or nose down.
  const f = ((x - car.x) * car.dx + (z - car.z) * car.dz) / 2.05, s = ((z - car.z) * car.dx - (x - car.x) * car.dz) / 0.88, much = Math.min(0.5, hard * Math.min(mass, 40) * 0.0035), side = Math.abs(s) >= Math.abs(f)
  // Leaning on it for a few pictures in a row is still one bump.
  if (side) r.rollRate = Math.sign(s) * Math.max(much, Math.abs(r.rollRate)); else r.pitchRate = Math.sign(f) * Math.max(much * 0.6, Math.abs(r.pitchRate))
  const rings = hard > LOUD && mass > 0.3 && r.alarm <= 0 && seeded(car.x, car.z)() < FITTED
  if (rings) { r.alarm = LASTS; r.t = 0 }
  return rings
}

/** Lets the springs settle. Cars that are still and silent again are forgotten. */
export function settleParked(dt: number) {
  for (const r of rocking.values()) {
    r.pitchRate += (-r.pitch * 90 - r.pitchRate * 5) * dt; r.pitch += r.pitchRate * dt
    r.rollRate += (-r.roll * 90 - r.rollRate * 5) * dt; r.roll += r.rollRate * dt
    r.alarm = Math.max(0, r.alarm - dt); r.t += dt
    if (!r.alarm && Math.abs(r.pitch) + Math.abs(r.roll) < 4e-4 && Math.abs(r.pitchRate) + Math.abs(r.rollRate) < 4e-3) { r.pitch = r.roll = 0; r.pitchRate = r.rollRate = 0; r.t = -1 }
  }
}
/** The indicators flash about three times in two seconds. */
export const flashing = (r: Rock) => r.alarm > 0 && r.t % 0.7 < 0.38
