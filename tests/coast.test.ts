import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { seeded } from '../src/city/buildings'
import { readCoast } from '../src/coast/load'
import { HALF } from '../src/coast/road'
import { SIDE, TOP, atBooth, atLookout, crowd, flow, start, step, wayOf } from '../src/coast/steering'
import type { Drive, Feet, Other } from '../src/coast/steering'
import { DUE, HIRE, HOME, OUT, THERE, TOLL, cantHire, drivenHome, hired, isSunset, payToll, sawPeak, sawSunset, tollPaid } from '../src/life/coast'
import { START_CASH, mark, newLife, pass } from '../src/life/rules'

const file = JSON.parse(readFileSync('public/coast/road.json', 'utf8')), land = readFileSync('public/coast/land.bin'), { road, ground } = readCoast(file, land.buffer.slice(land.byteOffset, land.byteOffset + land.byteLength) as ArrayBuffer)
const DT = 1 / 60
/** Drives like someone who looks a little way ahead: stays in the lane and slows for bends. */
const steady = (s: Drive): Feet => {
  const way = wayOf(s), off = way > 0 ? s.a : Math.atan2(Math.sin(s.a - Math.PI), Math.cos(s.a - Math.PI)), out = (s.o + way * road.lane(s.d)) * way
  const bend = Math.max(...[0, 10, 20, 30].map((k) => Math.abs(road.at(s.d + way * k).bend))), want = Math.min(16, Math.sqrt(4 / Math.max(0.004, bend)))
  return { x: Math.max(-1, Math.min(1, -out * 0.35 - off * 2.2)), y: s.v < want ? 1 : s.v > want + 2 ? -0.6 : 0 }
}
const drive = (s: Drive, seconds: number, feet: (s: Drive) => Feet, { others = [] as Other[], shut = false, each = (_: Drive) => {} } = {}) => { for (let t = 0; t < seconds; t += DT) { step(s, road, feet(s), others, shut, DT); each(s) } return s }

describe('Chapman’s Peak Drive', () => {
  it('is the real road: nine kilometres of it, with a bend about every eighty metres', () => {
    expect(road.length).toBeGreaterThan(9000); expect(road.length).toBeLessThan(10500)
    let bends = 0, side = 0
    for (let d = 0; d < road.length; d += 4) { const { bend } = road.at(d), now = Math.abs(bend) < 0.004 ? 0 : Math.sign(bend); if (now && now !== side) { bends++; side = now } }
    expect(bends).toBeGreaterThan(70)
    expect(Math.max(...road.y)).toBeGreaterThan(150)
  })
  it('has flat ground under the tar, a cliff on one side and a drop to the sea on the other', () => {
    for (let d = 20; d < road.length - 20; d += 40) for (const o of [-HALF + 0.4, 0, HALF - 0.4]) {
      const [x, z] = road.beside(d, o), y = ground.heightAt(x, z)
      expect(y, `${d} m, ${o} m out`).not.toBeNull()
      expect(y!, `${d} m, ${o} m out`).toBeLessThan(road.at(d).y + 0.02)
    }
    const { y } = road.at(6700)
    expect(ground.heightAt(...road.beside(6700, -14))!).toBeGreaterThan(y + 20)
    expect(ground.heightAt(...road.beside(6700, 14))!).toBeLessThan(y - 6)
  })
  it('keeps every piece small enough to draw with short numbers', () => { for (const p of ground.pieces) expect(p.v.length / 3).toBeLessThan(65536) })
})

describe('the car', () => {
  it('can be driven from Hout Bay to Noordhoek without touching anything', () => {
    let knocks = 0, scraped = 0
    const s = drive(start(road), 1100, steady, { each: (c) => { if (c.hit > 1) knocks++; if (c.scrape) scraped += DT } })
    expect(s.d).toBeGreaterThan(road.length - 60)
    expect(knocks).toBe(0); expect(scraped).toBeLessThan(0.5)
  })
  it('comes back too, on the other side of the road', () => {
    const s = start(road, road.length - 60)
    s.a = Math.PI; s.o = road.lane(s.d)
    let knocks = 0
    drive(s, 1100, steady, { each: (c) => { if (c.hit > 1) knocks++ } })
    expect(s.d).toBeLessThan(80); expect(knocks).toBe(0)
  })
  it('never leaves the road, whatever anyone does with it', () => {
    const r = seeded(5, 1), s = start(road)
    let feet = { x: 0, y: 1 }, t = 0
    drive(s, 900, () => { if ((t -= DT) < 0) { t = 0.3 + r() * 2; feet = { x: r() * 2 - 1, y: r() < 0.8 ? 1 : -1 } } return feet }, { others: crowd(9, r, road, s), each: (c) => {
      const b = road.at(c.d)
      expect(Number.isFinite(c.d + c.o + c.a + c.v)).toBe(true)
      expect(c.o).toBeGreaterThan(-b.l - 1.2 + SIDE); expect(c.o).toBeLessThan(b.r + 0.6 - SIDE)
      expect(Math.abs(c.v)).toBeLessThan(TOP + 3)
    } })
  })
  it('turns right when steered right, and round in the width of the road', () => {
    const right = drive(start(road, 400), 0.8, () => ({ x: 1, y: 1 }))
    expect(right.a).toBeGreaterThan(0.02)
    const s = start(road, 5300)
    s.o = 6
    let least = 1
    drive(s, 14, (c) => ({ x: c.v >= -0.1 ? -1 : 1, y: Math.abs(c.v) < 3 ? 1 : 0 }), { each: (c) => { least = Math.min(least, Math.cos(c.a)) } })
    expect(least).toBeLessThan(-0.8)
  })
  it('stands still on a hill until someone touches a pedal', () => {
    let steep = 100
    for (let d = 100; d < 9000; d += 20) if (Math.abs(road.at(d + 5).y - road.at(d - 5).y) > Math.abs(road.at(steep + 5).y - road.at(steep - 5).y)) steep = d
    const s = drive(start(road, steep), 20, () => ({ x: 0, y: 0 }))
    expect(Math.abs(s.d - steep)).toBeLessThan(0.5)
    expect(drive(s, 6, () => ({ x: 0, y: 1 })).v).toBeGreaterThan(5)
    expect(drive(s, 4, () => ({ x: 0, y: -1 })).v).toBeLessThan(0)
  })
  it('waits at the boom until the toll is paid', () => {
    const s = drive(start(road, road.toll - 80), 30, (c) => ({ ...steady(c), y: c.v < 7 ? 1 : 0 }), { shut: true })
    expect(s.d).toBeLessThan(road.toll); expect(atBooth(s, road)).toBe(true)
    expect(drive(s, 12, steady).d).toBeGreaterThan(road.toll + 20)
  })
  it('parks at the lookout only when it is off the road', () => {
    expect(atLookout({ ...start(road, road.lookout), o: 6 }, road)).toBe(true)
    expect(atLookout(start(road, road.lookout), road)).toBe(false)
  })
})

describe('other traffic', () => {
  it('keeps going, keeps its distance and stops for a car in its lane', () => {
    const r = seeded(9, 2), s = start(road, 4000), others = crowd(10, r, road, s)
    // The closest any two came, counted at every step.
    let apart = Infinity, behind = Infinity
    for (let t = 0; t < 240; t += DT) {
      flow(others, s, road, r, DT)
      for (const a of others) for (const b of others) if (a !== b && a.way === b.way) apart = Math.min(apart, Math.abs(a.d - b.d))
      for (const c of others) if (c.way === 1) behind = Math.min(behind, Math.abs(c.d - s.d))
    }
    expect(apart).toBeGreaterThan(4); expect(behind).toBeGreaterThan(4.1)
    expect(others.some((c) => c.way === 1 && c.v < 0.5 && c.d < s.d)).toBe(true)
  })
})

describe('hiring the car', () => {
  const rich = { ...newLife(1), cash: 1000, time: 10 * 60 }
  it('takes saving up for', () => {
    expect(HIRE + TOLL).toBeGreaterThan(START_CASH * 3)
    expect(cantHire({ ...rich, cash: HIRE + TOLL - 1 })).toMatch(/save up/)
    expect(cantHire({ ...rich, time: OUT.from - 1 })).toMatch(/opens/); expect(cantHire({ ...rich, time: OUT.to + 1 })).toMatch(/tomorrow/)
    expect(cantHire(rich)).toBeNull()
  })
  it('costs the hire and the toll once, and the time to get there and back', () => {
    const out = hired(rich), paid = payToll(out)
    expect(out.cash).toBe(1000 - HIRE); expect(out.time).toBe(rich.time + THERE)
    expect(paid.cash).toBe(1000 - HIRE - TOLL); expect(tollPaid(paid)).toBe(true); expect(payToll(paid)).toBe(paid)
    const home = drivenHome(paid, 'noordhoek')
    expect(home.time).toBe(paid.time + HOME.noordhoek); expect(tollPaid(home)).toBe(false)
  })
  it('lets someone through the toll who has spent the money', () => { expect(payToll({ ...rich, cash: 20 }).cash).toBe(0) })
  it('cheers them up once for the view and once for the sunset', () => {
    const low = { ...rich, mood: 30 }, seen = sawPeak(low), glow = sawSunset(seen)
    expect(seen.mood).toBeGreaterThan(low.mood); expect(sawPeak(seen)).toBe(seen)
    expect(glow.mood).toBeGreaterThan(seen.mood); expect(sawSunset(glow)).toBe(glow)
  })
  it('leaves time to see the sunset and get home, even in the last car out', () => {
    expect(isSunset(20 * 60)).toBe(true); expect(isSunset(15 * 60)).toBe(false)
    expect(OUT.to + THERE + 45).toBeLessThan(20.2 * 60)
    expect(pass(mark(rich), DUE - rich.time + HOME.noordhoek).time).toBeLessThan(24 * 60)
  })
})
