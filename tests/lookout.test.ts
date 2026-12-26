import { expect, it } from 'vitest'
import { inRoad, lookOut, moveCars, roomTo, start, waitFor } from '../src/life/taxis'
import type { Lane } from '../src/life/route'
import { robotClock } from '../src/city/robots'

/** A ring road, so that every lane bends. */
const R = 60, length = Math.PI * 2 * R
const lane = {
  path: { length, sample: (d: number) => { const a = d / R; return { x: Math.cos(a) * R, z: Math.sin(a) * R, dx: -Math.sin(a), dz: Math.cos(a) } } },
  limit: new Float32Array(400).fill(12), robots: [],
} as unknown as Lane
const spot = (d: number, side = 0): [number, number] => { const p = lane.path.sample(d); return [p.x - p.dz * side, p.z + p.dx * side] }

/** One car sets off at `from` metres with people and things in the road. Says how it went. */
function run(people: [number, number][], things: [number, number][], seconds: number, from = 10) {
  robotClock.on = true
  const [car] = start(lane, 1), dt = 1 / 60
  Object.assign(car, { d: from, speed: 9 })
  let hardest = 0, stopped = 0
  // Braking as a passenger feels it, over a quarter of a second.
  const speeds: number[] = []
  for (let t = 0; t < seconds; t += dt) {
    moveCars(lane, [car], dt, () => people.some(([x, z]) => inRoad(lane, car.d, 2.1, x, z)), 0, (_i, dt) => lookOut(lane, car, 2.1, people, things, dt))
    if (speeds.push(car.speed) > 15) hardest = Math.max(hardest, (speeds[speeds.length - 16] - car.speed) / (15 * dt))
    if (car.speed < 0.05) stopped += dt
  }
  return { d: car.d, speed: car.speed, hardest, stopped }
}

it('looks round the bend, but only along its own lane', () => {
  expect(roomTo(lane, 0, 2, [spot(20)], 2)).toBeCloseTo(16, 0)
  expect(roomTo(lane, 0, 2, [spot(20, 2.5), spot(-8), spot(60)], 2)).toBe(Infinity)
})

it('pulls up gently for someone it sees from far off, and waits', () => {
  const { d, speed, hardest } = run([spot(45)], [], 12)
  expect(speed).toBeLessThan(0.05)
  expect(45 - d - 2.1).toBeGreaterThan(2)
  expect(45 - d - 2.1).toBeLessThan(4)
  expect(hardest).toBeLessThan(4.5)
})

it('stands on the brakes for someone who steps out', () => {
  const { d, hardest, speed } = run([spot(18.5)], [], 4)
  expect(speed).toBeLessThan(0.05)
  expect(hardest).toBeGreaterThan(7)
  expect(18.5 - d - 2.1).toBeGreaterThan(0)
})

it('waits a moment behind a crate, then nudges it aside', () => {
  const soon = run([], [spot(45)], 7), later = run([], [spot(45)], 22)
  expect(soon.d).toBeLessThan(43)
  expect(later.stopped).toBeGreaterThan(3)
  expect(later.stopped).toBeLessThan(6)
  expect(later.d).toBeGreaterThan(50)
})

it('waits beside someone lying next to the road, and stops for them without a jerk', () => {
  const [car] = start(lane, 1), lies = spot(30, 2.5), dt = 1 / 60
  Object.assign(car, { d: 15, speed: 9 })
  let was = car.speed
  for (let t = 0; t < 6; t += dt) { moveCars(lane, [car], dt, () => false, 0, () => waitFor(lane, car, [lies])); expect(was - car.speed).toBeLessThan(7.6 * dt); was = car.speed }
  expect(car.speed).toBeLessThan(0.05)
  for (let t = 0; t < 3; t += dt) moveCars(lane, [car], dt, () => false, 0, () => waitFor(lane, car, []))
  expect(car.speed).toBeGreaterThan(3)
})
