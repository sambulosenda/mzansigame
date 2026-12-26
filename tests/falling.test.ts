import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { POSED, REST, moved, pose, readMotion } from '../src/city/skeleton'
import { Fall } from '../src/physics/fall'
import { Ragdoll, newMoment } from '../src/physics/ragdoll'
import { advance, STEP, type Mover, type World } from '../src/physics/solver'

beforeAll(() => readMotion(JSON.parse(readFileSync('public/people/motion.json', 'utf8'))))
const standing = (phase = 0, swing = 0, speed = 1.7) => { const out = new Float32Array(POSED); pose(out, { rest: 'wait0', time: 1, walk: 0, phase, swing, speed }); return out }
/** Facing north, which is -z, with a car coming from the left along +x. */
function hit(speed: number, from = 0, stops = true) {
  const doll = new Ragdoll(standing(), { x: 0, y: 0, z: 0, facing: from }, 0, 0), car: Mover = { kind: 'car', x: -2.1 - 0.4, z: 0.2, y: 0, dx: 1, dz: 0, long: 2.1, wide: 0.85, vx: speed, vz: 0, backX: 0, backZ: 0, mass: 0, took: 0 }
  const world: World = { bodies: [...doll.bodies], joints: doll.joints, movers: [car], floor: () => 0, near: () => [], wind: () => [0, 0] }
  let high = 0, low = 9, t = 0, apart = 0
  for (; t < 6 && doll.still < 0.4; t += STEP) {
    doll.brace(STEP); advance(world)
    if (stops) car.vx = Math.max(0, car.vx - 7.5 * STEP)
    high = Math.max(high, doll.bodies[0].y); low = Math.min(low, ...doll.bodies.map((b) => b.y))
    for (const b of doll.bodies) expect(Number.isFinite(b.x + b.y + b.z + b.q[3])).toBe(true)
    apart = Math.max(apart, Math.hypot(doll.bodies[0].x - doll.bodies[2].x, doll.bodies[0].y - doll.bodies[2].y, doll.bodies[0].z - doll.bodies[2].z))
  }
  return { doll, car, high, low, t, apart }
}

describe('being hit by a car', () => {
  it('starts exactly as they stood', () => {
    const posed = standing(1, 1), at = { x: 3, y: 0.18, z: -7, facing: 0.7 }, doll = new Ragdoll(posed, at, 0, 0), limp = doll.write(newMoment(), at), out = new Float32Array(POSED)
    pose(out, { rest: 'wait0', time: 0, walk: 0, phase: 0, swing: 0, speed: 1, limp, slack: 1 })
    for (const b of [0, 2, 3, 6, 9, 11, 12, 15]) { const p = moved(posed, b, REST[b]), q = moved(out, b, REST[b]); expect(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])).toBeLessThan(0.06) }
  })
  it('throws further the faster it is, the way it was going', () => {
    const thrown = [3.5, 6, 9, 12].map((v) => hit(v).doll.x)
    for (let i = 1; i < thrown.length; i++) expect(thrown[i]).toBeGreaterThan(thrown[i - 1])
    expect(thrown[0]).toBeGreaterThan(0.2)
    expect(thrown[3]).toBeLessThan(13)
  })
  it('ends lying on the road, whole, whichever way they faced', () => {
    for (const v of [4, 7, 10]) for (const way of [0, 1.6, 3.1, 4.7]) {
      const { doll, low, t, apart } = hit(v, way)
      expect(t).toBeLessThan(5)
      expect(low).toBeGreaterThan(-0.05)
      expect(apart).toBeLessThan(0.85)
      expect(doll.bodies[0].y).toBeLessThan(0.35)
      expect(doll.bodies[2].y).toBeLessThan(0.45)
    }
  })
  it('bends no joint the wrong way', () => {
    const { doll } = hit(10, 2)
    for (const j of doll.joints) {
      const [a, b] = [j.a.q, j.b.q], w = a[3] * b[3] + a[0] * b[0] + a[1] * b[1] + a[2] * b[2], z = a[3] * b[2] - a[2] * b[3] - (a[0] * b[1] - a[1] * b[0]), turn = 2 * Math.atan2(z * Math.sign(w || 1), Math.abs(w))
      expect(turn).toBeGreaterThan(j.low[2] - 0.35)
      expect(turn).toBeLessThan(j.high[2] + 0.35)
    }
  })
})

describe('a whole fall', () => {
  it.each([[4, 0], [0, 4.5], [-5, -2], [7, 1]])('ends on both feet, thrown at %d, %d', (vx, vz) => {
    const fall = new Fall(standing(), { x: 0, y: 0, z: 0, facing: 0 }, vx, vz, false), out = new Float32Array(POSED), head = () => {
      pose(out, { rest: 'wait0', time: 1, walk: 0, phase: 0, swing: 0, speed: 1, limp: fall.limp, slack: fall.slack, act: fall.act })
      const h = moved(out, 3, [0.02, 1.64, 0]), s = Math.sin(fall.at.facing), c = Math.cos(fall.at.facing)
      return [fall.at.x + h[0] * s + h[2] * c, h[1], fall.at.z - h[0] * c + h[2] * s]
    }
    let was = head(), low = 9, jump = 0, rising = 0, t = 0
    for (; t < 12 && !fall.done; t += STEP) {
      if (fall.doll) { const { doll } = fall; doll.brace(STEP); advance({ bodies: [...doll.bodies], joints: doll.joints, movers: [], floor: () => 0, near: () => [], wind: () => [0, 0] }) }
      fall.update(STEP, (x, z) => [x, z], () => 0)
      const now = head()
      const far = Math.hypot(now[0] - was[0], now[1] - was[1], now[2] - was[2])
      if (fall.doll) jump = Math.max(jump, far); else rising = Math.max(rising, far)
      low = Math.min(low, now[1]); was = now
    }
    expect(fall.done).toBe(true)
    expect(t).toBeGreaterThan(2)
    expect(t).toBeLessThan(8)
    expect(low, 'they really went down').toBeLessThan(0.5)
    expect(was[1], 'and stand again').toBeGreaterThan(1.5)
    // Nothing snaps, not even where the recording of getting up takes over.
    expect(jump).toBeLessThan(Math.hypot(vx, vz) * STEP + 0.09)
    expect(rising).toBeLessThan(0.07)
    expect(Math.hypot(fall.x, fall.z)).toBeLessThan(9)
  })
})

it('goes down when someone runs into them, without flying off, and gets up again', () => {
  for (const way of [0, 1.6, 3.1, 4.7]) {
    // The push `Scene.tsx` gives them.
    const v = 5 * 0.62, f = new Fall(standing(), { x: 0, y: 0, z: 0, facing: way }, v, 0, false)
    for (const b of f.doll!.bodies.slice(1, 3)) b.vx += v * 0.7
    const w: World = { bodies: [...f.doll!.bodies], joints: f.doll!.joints, movers: [], floor: () => 0, near: () => [], wind: () => [0, 0] }
    let far = 0, low = 9
    for (let i = 0; i < 60 * 14 && !f.done; i++) {
      if (f.doll) { f.doll.brace(STEP); advance(w); low = Math.min(low, f.doll.bodies[2].y) }
      f.update(1 / 60, (x, z) => [x, z], () => 0)
      far = Math.max(far, Math.hypot(f.x, f.z))
    }
    expect(f.done).toBe(true)
    expect(low).toBeLessThan(0.45)
    expect(far).toBeGreaterThan(0.3); expect(far).toBeLessThan(2.6)
  }
})
