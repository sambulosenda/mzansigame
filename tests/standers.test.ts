import { readFileSync } from 'node:fs'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createCollider } from '../src/city/collider'
import { readCity } from '../src/city/data'
import { footings } from '../src/city/footing'
import { Figure, manned, openPoses } from '../src/city/poses'
import { readMotion } from '../src/city/skeleton'
import { standersIn } from '../src/city/standers'
import { downed } from '../src/city/vehicles'
import { BufferGeometry } from 'three'
import { boundsOf } from '../src/player/bounds'
import { looseIn } from '../src/physics/street'
import { fallOff, leap, newJump } from '../src/player/jump'
import { player } from '../src/store'

beforeAll(() => readMotion(JSON.parse(readFileSync('public/people/motion.json', 'utf8'))))
const read = (name: string) => JSON.parse(readFileSync(`public/city/${name}.json`, 'utf8'))
const city = readCity({ buildings: read('buildings'), ground: read('ground'), mountain: read('mountain'), props: read('props'), streets: read('streets') } as never)
const stood = standersIn(city), bounds = boundsOf(city)
/** Somewhere open, well away from everything. */
const open = (() => { for (let x = -100; x < 300; x += 7) for (let z = -300; z < 100; z += 7) { let ok = true; for (let a = -4; a <= 4 && ok; a++) for (let b = -4; b <= 4 && ok; b++) ok = bounds.clear(x + a, z + b); if (ok) return [x, z] as const } throw new Error('nowhere') })()
const y = city.ground.heightAt(...open)
let n = 0
const someone = (steady = false) => {
  const figure = new Figure(3, 'wait0'), { gait } = manned(new BufferGeometry(), 1)
  openPoses(1 / 60)
  figure.draw(gait, 0)
  return stood.stand(`test ${n++}`, { x: open[0], z: open[1], dx: 1, dz: 0, y }, { figure, steady })
}
const run = (s: number, each?: () => void) => { for (let i = 0; i < s * 60; i++) { looseIn(city).step(1 / 60, { vx: 0, vz: 0, solid: false }, 0); stood.update(1 / 60); each?.() } }

describe('people who stand somewhere', () => {
  beforeEach(() => { player.x = open[0] + 9; player.z = open[1]; downed.clear(); for (const s of stood.all.values()) s.there = () => false })
  it('are the same people each time, and nobody walks through them', () => {
    const s = someone(), again = stood.stand(`test ${n - 1}`, s.home, { figure: s.figure! })
    expect(again).toBe(s)
    expect(bounds.clear(open[0] + 0.3, open[1])).toBe(false)
    s.there = () => false
    expect(bounds.clear(open[0] + 0.3, open[1])).toBe(true)
  })
  it('stagger, look at who it was, and stand as they did', () => {
    const s = someone()
    player.x = open[0] - 0.7
    expect(stood.push(s, 1.2, 0, null, false)).toBe('stagger')
    let far = 0, back = 1
    run(8, () => { far = Math.max(far, Math.hypot(s.now.x - s.home.x, s.now.z - s.home.z)); back = Math.min(back, s.now.dx) })
    expect(far).toBeGreaterThan(0.05)
    expect(far).toBeLessThan(0.4)
    // They faced the other way, so they turned round.
    expect(back).toBeLessThan(0.6)
    expect(s.stirred).toBe(false)
    expect(s.now).toEqual(s.home)
  })
  it('go down when run into, get up and walk back to their place', () => {
    const s = someone()
    expect(stood.push(s, 3, 0, null, true)).toBe('fall')
    expect(bounds.clear(open[0], open[1])).toBe(true)
    run(40)
    expect(s.fell).toBe(null)
    expect(downed.size).toBe(0)
    expect(s.now).toEqual(s.home)
    expect(bounds.clear(open[0], open[1])).toBe(false)
  })
  it('never go down at work, however hard they are hit', () => {
    const s = someone(true)
    expect(stood.push(s, 6, 0, [0, 0], true)).toBe('stagger')
    expect(s.fell).toBe(null)
  })
  it('wait for whoever stands in their place', () => {
    const s = someone()
    stood.push(s, 3, 0, null, true)
    player.x = open[0]; player.z = open[1]
    run(40)
    expect(s.back || !!s.fell || Math.hypot(s.now.x - s.home.x, s.now.z - s.home.z) < 0.05).toBe(true)
    player.x = open[0] + 9
    run(20)
    expect(s.now).toEqual(s.home)
  })
})

describe('low things', () => {
  const ring = [[0, 0], [2, 0], [2, 0.5], [0, 0.5]] as [number, number][], bench = createCollider([{ ring, top: 1e4, lid: 0.45 }, { ring: ring.map(([x, z]): [number, number] => [x + 10, z]), top: 1e4 }])
  it('stop feet on the ground and not feet above them', () => {
    expect(bench.clear(1, 0.2, 0.4)).toBe(false)
    expect(bench.clear(1, 0.2, 0.4, 0.1)).toBe(false)
    expect(bench.clear(1, 0.2, 0.4, 0.35)).toBe(true)
    // People, cars and walls have no top to stand on.
    expect(bench.clear(11, 0.2, 0.4, 9)).toBe(false)
  })
  it('hold up whoever is on them, and nobody beside them', () => {
    expect(bench.topAt(1, 0.2, 0.45)).toBe(0.45)
    expect(bench.topAt(1, 0.2, 0.1)).toBe(-Infinity)
    expect(bench.topAt(1, 1.2, 0.45)).toBe(-Infinity)
  })
  it('keep what stands up out of them, such as a tree in its box', () => {
    const box = (r: number, y1: number) => ({ ring: [[-r, -r], [r, -r], [r, r], [-r, r]] as [number, number][], y0: 0, y1 })
    expect(footings([box(1, 0.5), box(0.1, 3)], () => 0)).toHaveLength(2)
    expect(footings([box(1, 0.5), box(0.1, 0.6)], () => 0)).toHaveLength(1)
    expect(footings([box(1, 0.9), box(0.1, 3)], () => 0)).toHaveLength(1)
  })
  it('are left with a drop', () => {
    const j = newJump()
    fallOff(j, 0.45, 1)
    let t = 0, hard = 0
    while (j.stage === 'air' && t < 2) { hard = leap(j, 1 / 60, { able: false, speed: 1, deep: 0, rise: 0 }); t += 1 / 60 }
    expect(t).toBeGreaterThan(0.25)
    expect(t).toBeLessThan(0.36)
    expect(hard).toBeGreaterThan(2.5)
  })
})
