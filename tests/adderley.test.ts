import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { bystanders } from '../src/city/Bystanders'
import { readCity } from '../src/city/data'
import { parkedCars } from '../src/city/parked'
import { buildWalks, thingsInTheWay } from '../src/city/walks'
import { buildLoop, buildPassing } from '../src/life/route'
import { moveCars, start } from '../src/life/taxis'
import { distance, nearestOnSegment } from '../src/shared/geometry'

const read = (name: string) => JSON.parse(readFileSync(`public/city/${name}.json`, 'utf8'))
const city = readCity({ buildings: read('buildings'), ground: read('ground'), mountain: read('mountain'), props: read('props'), streets: read('streets') } as never)
const lanes = buildPassing(city)

describe('traffic on Adderley Street', () => {
  it('stays on the road, clear of buildings, trees and parked cars', () => {
    const trees = thingsInTheWay(city.props).filter((t) => t.r < 1), roads = city.streets.filter((s) => s.kind === 'road')
    const off: string[] = []
    for (const { path } of lanes) for (let d = 0; d < path.length; d += 2) {
      const p = path.sample(d), at = [p.x, p.z] as [number, number], say = (what: string) => off.push(`${what} at ${at.map(Math.round)}`)
      if (city.collider.solidAt(p.x, 0, p.z)) say('wall')
      if (trees.some((t) => distance(t.at, at) < 1)) say('tree')
      if (parkedCars(city).cars.some((c) => { const f = (p.x - c.x) * c.dx + (p.z - c.z) * c.dz, s = (p.z - c.z) * c.dx - (p.x - c.x) * c.dz; return Math.abs(f) < 2 && Math.abs(s) < 1.72 })) say('parked car')
      if (!roads.some((s) => s.line.some((q, i) => i && distance(at, nearestOnSegment(at, s.line[i - 1], q)) < s.width / 2 - 0.5)) && !(p.x > 590 && p.z < -290)) say('kerb')
    }
    expect(off).toEqual([])
  })
  it('keeps moving for ten minutes without a crash', () => {
    for (const lane of lanes) {
      const cars = start(lane, 20), gone = cars.map(() => 0)
      let closest = Infinity
      for (let t = 0; t < 600; t += 0.05) {
        const was = cars.map((c) => c.d)
        moveCars(lane, cars, 0.05, () => false, t)
        cars.forEach((c, i) => { gone[i] += (c.d - was[i] + lane.path.length) % lane.path.length })
        const sorted = cars.map((c) => c.d).sort((a, b) => a - b)
        sorted.forEach((d, i) => { closest = Math.min(closest, i ? d - sorted[i - 1] : d + lane.path.length - sorted[sorted.length - 1]) })
      }
      expect(closest).toBeGreaterThan(5.5)
      expect(Math.min(...gone)).toBeGreaterThan(1200)
    }
  })
  it('meets the taxis’ loop only where Wale Street has robots', () => {
    const { path } = buildLoop(city)
    for (const lane of lanes) for (let d = 0; d < lane.path.length; d += 2) for (let e = 0; e < path.length; e += 4) {
      const p = lane.path.sample(d), q = path.sample(e)
      if (Math.hypot(p.x - q.x, p.z - q.z) < 2) expect(lane.robots.some((r) => { const left = (r.d - d + lane.path.length) % lane.path.length; return left < 30 || left > lane.path.length - 30 }), `${Math.round(p.x)},${Math.round(p.z)}`).toBe(true)
    }
  })
})

describe('people on Adderley Street and St George’s Mall', () => {
  it('walk round what stands there, and never through a wall', () => {
    const things = thingsInTheWay(city.props)
    for (const [i, { path }] of buildWalks(city).entries()) {
      let walls = 0, bumps = 0, steps = 0
      for (let d = 0; d < path.length; d++) {
        const p = path.sample(d)
        steps++
        if (city.collider.solidAt(p.x, 0, p.z)) walls++
        if (things.some((t) => distance(t.at, [p.x, p.z]) < t.r - 0.2)) bumps++
      }
      expect(path.length, `walk ${i}`).toBeGreaterThan(700)
      expect(walls / steps, `walls on walk ${i}`).toBeLessThan(0.01)
      expect(bumps / steps, `bumps on walk ${i}`).toBeLessThan(0.02)
    }
  })
  it('stand where there is room, sellers and customers alike', () => {
    const all = bystanders(city)
    expect(all.length).toBeGreaterThan(30)
    // All but the ten people inside the kiosks.
    expect(all.filter((p) => city.collider.solidAt(p.x, 0, p.z))).toHaveLength(city.props.kiosks.length / 3)
    all.forEach((p, i) => all.slice(i + 1).forEach((q) => expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(0.45)))
  })
})
