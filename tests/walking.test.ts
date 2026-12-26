import { expect, it } from 'vitest'
import { hill, momentum } from '../src/player/walking'
import type { Around, Walk } from '../src/player/walking'

const calm: Around = { dt: 1 / 60, aim: 0, hx: 0, hz: -1, climb: 0, facing: 0, blow: 0, way: { x: 0, z: -1 }, idle: true, sea: null, deep: 0 }
const fresh = (): Walk => ({ vx: 0, vz: 0, lean: 0, bank: 0, reel: 0 })
function go(w: Walk, more: Partial<Around>, seconds: number) {
  let x = 0, z = 0
  for (let t = 0; t < seconds; t += calm.dt) { const [dx, dz] = momentum(w, { ...calm, ...more }); x += dx; z += dz }
  return { x, z, speed: Math.hypot(w.vx, w.vz) }
}

it('gathers speed over a step or two, and takes one to stop', () => {
  const w = fresh()
  expect(go(w, { aim: 5 }, 0.1).speed).toBeLessThan(1.5)
  expect(go(w, { aim: 5 }, 1).speed).toBeCloseTo(5, 1)
  const { z, speed } = go(w, {}, 1)
  expect(speed).toBe(0)
  expect(-z).toBeGreaterThan(0.5)
  expect(-z).toBeLessThan(1.5)
})

it('slows down uphill', () => {
  expect(hill(0)).toBe(1)
  expect(hill(0.15)).toBeLessThan(0.8)
  expect(hill(1)).toBeGreaterThan(0.5)
  expect(hill(-0.5)).toBeLessThan(1.1)
})

it('is pushed about by the south-easter, but only when it really blows', () => {
  const walk = (blow: number, way: Around['way']) => go(fresh(), { aim: 1.7, blow, way }, 4)
  const still = walk(0, calm.way), against = walk(1, { x: 0, z: 1 }), along = walk(1, { x: 0, z: -1 }), across = walk(1, { x: 1, z: 0 })
  expect(against.speed).toBeLessThan(still.speed * 0.8)
  expect(along.speed).toBeGreaterThan(still.speed * 1.2)
  expect(across.x).toBeGreaterThan(0.8)
  expect(walk(0.15, { x: 1, z: 0 }).x).toBe(0)
  // Someone standing still is nudged by the worst gusts only.
  expect(go(fresh(), { blow: 0.5 }, 3).speed).toBe(0)
  expect(go(fresh(), { blow: 1 }, 3).speed).toBeGreaterThan(0.1)
})

it('leans into the wind', () => {
  const w = fresh()
  go(w, { aim: 1.7, blow: 1, way: { x: 0, z: 1 } }, 3)
  expect(w.lean).toBeGreaterThan(0.08)
})

it('wades slowly, and is tugged by the waves', () => {
  expect(go(fresh(), { aim: 4, deep: 0.6, sea: [0, 0, 0] }, 2).speed).toBeLessThan(2.6)
  expect(go(fresh(), { deep: 0.5, sea: [0, 1.5, 0] }, 2).x).toBeGreaterThan(0.5)
})

it('never goes faster than a shared street allows', () => {
  const w = fresh()
  expect(go(w, { aim: 5.2, blow: 1.2, climb: -0.2 }, 5).speed).toBeLessThanOrEqual(6.31)
})
