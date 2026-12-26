import { describe, expect, it } from 'vitest'
import { roomNear } from '../src/physics/street'
import { advance, Body, type Mover, type World } from '../src/physics/solver'

const box = (m: number, x: number, y: number, z: number) => {
  const p: [number, number, number, number][] = []
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) p.push([a * (x - 0.02), b * (y - 0.02), c * (z - 0.02), 0.02])
  return new Body(m, { kind: 'box', h: [x, y, z] }, p, [(m / 3) * (y * y + z * z), (m / 3) * (x * x + z * z), (m / 3) * (x * x + y * y)])
}
const ball = (m = 0.43, r = 0.11) => new Body(m, { kind: 'ball', r }, [[0, 0, 0, r]], [0.6 * m * r * r, 0.6 * m * r * r, 0.6 * m * r * r], 0.6, 0.6)
const world = (bodies: Body[], more: Partial<World> = {}): World => ({ bodies, joints: [], movers: [], floor: () => 0, near: () => [], wind: () => [0, 0], ...more })
const run = (w: World, s: number) => { for (let i = 0; i < s * 60; i++) advance(w) }
const car = (more: Partial<Mover> = {}): Mover => ({ kind: 'car', x: -6, z: 0, y: 0, dx: 1, dz: 0, long: 2.1, wide: 0.85, vx: 9, vz: 0, backX: 0, backZ: 0, mass: 0, took: 0, ...more })

describe('loose things', () => {
  it('fall, land and go to sleep', () => {
    const b = box(4, 0.2, 0.15, 0.2)
    b.put(0, 1, 0, [0.2, 0.1, 0, 0.97])
    run(world([b]), 4)
    expect(b.asleep).toBe(true)
    expect(b.y).toBeGreaterThan(0.14)
    expect(b.y).toBeLessThan(0.21)
  })
  it('stay in a stack', () => {
    const all = [0, 1, 2].map((i) => { const b = box(4, 0.2, 0.15, 0.2); b.put(0, 0.15 + i * 0.3, 0); return b })
    run(world(all), 4)
    all.forEach((b, i) => { expect(Math.hypot(b.x, b.z)).toBeLessThan(0.03); expect(b.y).toBeCloseTo(0.15 + i * 0.3, 1) })
    expect(all.every((b) => b.asleep)).toBe(true)
  })
  it('bounce and roll like a ball', () => {
    const b = ball()
    b.put(0, 1, 0)
    let top = 0
    const w = world([b])
    for (let i = 0; i < 70; i++) { advance(w); if (i > 32) top = Math.max(top, b.y) }
    expect(top).toBeGreaterThan(0.35)
    expect(top).toBeLessThan(0.6)
    b.put(0, 0.11, 0); b.wake(); b.push(0.43 * 4, 0, 0)
    run(w, 1)
    expect(b.x).toBeGreaterThan(1.8)
    // It rolls rather than slides.
    expect(-b.oz * 0.11).toBeCloseTo(b.vx, 0)
  })
  it('roll down a hill, and boxes don\'t slide', () => {
    const b = ball(), c = box(4, 0.2, 0.15, 0.2), floor = (x: number) => -x * 0.08
    b.put(0, 0.11, 0); c.put(0, 0.17, 2)
    run(world([b, c], { floor }), 2)
    expect(b.x).toBeGreaterThan(0.6)
    expect(Math.abs(c.x)).toBeLessThan(0.05)
  })
  it('stop at walls and land on tables', () => {
    const ring = [[2, -1], [3, -1], [3, 1], [2, 1]] as [number, number][], b = ball(), c = box(1, 0.1, 0.1, 0.1)
    b.put(0, 0.11, 0); b.push(0.43 * 8, 0, 0)
    c.put(2.5, 1.2, 0)
    run(world([b, c], { near: () => [{ ring, top: 1e4, lid: 0.8 }] }), 2)
    expect(b.x).toBeLessThan(1.9)
    expect(c.y).toBeCloseTo(0.9, 1)
  })
  it('fly when a car hits them, and never through it', () => {
    const b = box(4, 0.2, 0.15, 0.2), m = car()
    b.put(0, 0.15, 0.2)
    const w = world([b], { movers: [m] })
    let fast = 0
    for (let i = 0; i < 120; i++) { advance(w); fast = Math.max(fast, b.vx); expect(Number.isFinite(b.x)).toBe(true); expect(b.y).toBeGreaterThan(0) }
    expect(fast).toBeGreaterThan(7)
    expect(fast).toBeLessThan(16)
    expect(m.took).toBeGreaterThan(20)
  })
  it('are pushed by people, and heavy ones push back', () => {
    const light = box(1, 0.2, 0.2, 0.2), heavy = box(60, 0.3, 0.5, 0.3), me = (z: number): Mover => ({ kind: 'person', x: -1, z, y: 0, dx: 1, dz: 0, long: 0.3, wide: 0.3, vx: 1.7, vz: 0, backX: 0, backZ: 0, mass: 75, took: 0 })
    light.put(0, 0.2, 0); heavy.put(0, 0.5, 5)
    const a = me(0), b = me(5), w = world([light, heavy], { movers: [a, b] })
    run(w, 1)
    expect(light.x).toBeGreaterThan(0.3)
    expect(-b.backX).toBeGreaterThan(-a.backX)
  })
  it('float', () => {
    const b = new Body(0.43, { kind: 'ball', r: 0.11 }, [[0, 0, 0, 0.11]], [0.003, 0.003, 0.003], 0.6, 0.6, 0.04, 5.5)
    b.put(0, 1, 0)
    run(world([b], { floor: () => -3, water: () => [0, 0.5, 0] }), 5)
    expect(b.y).toBeGreaterThan(-0.12)
    expect(b.y).toBeLessThan(0.2)
    expect(b.x).toBeGreaterThan(1)
  })
  it('blow away in the wind when they are light', () => {
    const can = new Body(0.3, { kind: 'ball', r: 0.1 }, [[0, 0, 0, 0.1]], [0.001, 0.001, 0.001], 0.5, 0.3, 0.05), crate = box(6, 0.2, 0.15, 0.2)
    can.put(0, 0.1, 0); crate.put(0, 0.15, 3)
    run(world([can, crate], { wind: () => [12, 0] }), 2)
    expect(can.x).toBeGreaterThan(2)
    expect(Math.abs(crate.x)).toBeLessThan(0.05)
  })
})

describe('a taxi', () => {
  it('has its roof where the drawn one is', () => {
    const b = box(4, 0.2, 0.15, 0.2), m = car({ van: true, x: 0, vx: 0, long: 2.7, wide: 0.92 })
    b.put(0, 2.6, 0)
    run(world([b], { movers: [m] }), 2)
    expect(b.y - 0.15).toBeGreaterThan(2.2)
    expect(b.y - 0.15).toBeLessThan(2.35)
  })
})

it('moves something that a new wall was built through just clear of it, or leaves it', () => {
  const wall = (x: number, _z: number, r: number) => Math.abs(x) > 0.3 + r
  expect(roomNear(wall, 0.1, 5, 0.2)![0]).toBeGreaterThan(0.5)
  expect(Math.hypot(roomNear(wall, 0.1, 5, 0.2)![0] - 0.1)).toBeLessThan(0.6)
  expect(roomNear(() => false, 0, 0, 0.2)).toBeNull()
})
