import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { readCity } from '../src/city/data'
import { EATERIES } from '../src/city/eateries'
import { SIGNS } from '../src/city/surfaces'
import { EATS } from '../src/life/eats'
import { eatingAt, findPlaces } from '../src/life/places'
import { canMake, newLife } from '../src/life/rules'
import { forecast } from '../src/life/weather'
import { boundsOf } from '../src/player/bounds'
import { distance, inside } from '../src/shared/geometry'
import type { Pt } from '../src/shared/geometry'
import { daytime } from '../src/store'

const read = (name: string, from = 'city') => JSON.parse(readFileSync(`public/${from}/${name}.json`, 'utf8'))
const files = (from: string) => ({ buildings: read('buildings', from), ground: read('ground', from), mountain: read('mountain', from), props: read('props', from), streets: read('streets', from) }) as never
const city = readCity(files('city')), places = findPlaces(city), bounds = boundsOf(city), { rooms } = city
const noon = 13 * 60
afterEach(() => { daytime.minutes = noon })

function walk(from: Pt, to: Pt): Pt {
  let p = from
  for (let i = 0; i < 300 && distance(p, to) > 0.1; i++) { const d = distance(p, to), k = Math.min(0.1, d) / d; p = bounds.step(...p, (to[0] - p[0]) * k, (to[1] - p[1]) * k) }
  return p
}

describe('places to eat on Long Street', () => {
  it('gives every one a room inside its own building, clear of the others', () => {
    expect(rooms.map((r) => r.index)).toEqual(EATERIES.map((_, i) => i))
    for (const r of rooms) {
      for (let s = 0.02; s < r.wide; s += 0.5) for (let t = 0.1; t < r.deep; t += 0.5) {
        const p = r.flat(s, t)
        expect(inside(p, r.ring), `${r.name} ${s} ${t}`).toBe(true)
        expect(rooms.filter((o) => o.holds(...p)).length).toBe(1)
      }
      expect(r.tables.length, r.name).toBeGreaterThan(1)
      expect(distance(r.outside, r.spec.door), r.name).toBeLessThan(6)
      // A step or three up from the pavement, never a drop into the floor.
      expect(r.step, r.name).toBeGreaterThan(-0.05)
      expect(r.step, r.name).toBeLessThan(0.75)
    }
  })
  it('opens and shuts the door on time, and only the door', () => {
    for (const r of rooms) for (const [minutes, open] of [[r.spec.opens - 1, false], [r.spec.opens, true], [r.spec.closes - 1, true], [r.spec.closes, false]] as const) {
      daytime.minutes = minutes
      expect(r.holds(...walk(r.outside, r.entrance)), `${r.name} at ${minutes}`).toBe(open)
    }
    daytime.minutes = noon
    for (const r of rooms) for (const o of r.openings) if (!o.door) { const s = (o.s0 + o.s1) / 2; expect(r.holds(...walk(r.flat(s, -0.8), r.flat(s, 1))), `${r.name}, a window`).toBe(false) }
  })
  it('leaves room to walk from the street to the till and every table', () => {
    for (const r of rooms) {
      const seen = new Set<string>(), queue: [number, number][] = [[0, 0]], origin = r.entrance
      const at = (i: number, k: number): Pt => [origin[0] + r.along[0] * i * 0.15 + r.into[0] * k * 0.15, origin[1] + r.along[1] * i * 0.15 + r.into[1] * k * 0.15], ends: Pt[] = []
      while (queue.length) {
        const [i, k] = queue.pop()!, key = `${i},${k}`, p = at(i, k)
        if (seen.has(key) || !r.holds(...p) || !bounds.clear(...p)) continue
        seen.add(key)
        ends.push(p)
        queue.push([i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1])
      }
      for (const [what, p, reach] of [['till', r.till, 0.5], ...r.tables.map((t, i) => [`table ${i}`, r.beside(t), 0.9] as const)] as const) expect(Math.min(...ends.map((q) => distance(p, q)), 99), `${r.name}, ${what}`).toBeLessThan(reach)
    }
  })
  it('keeps food away from the mosques', () => {
    // The Palm Tree Mosque and Noor el Hamedia.
    const mosques = city.near.filter((b) => b.hero === 1 || b.hero === 12)
    expect(mosques).toHaveLength(2)
    for (const r of rooms) for (const b of mosques) for (const p of b.ring) expect(distance(p, r.outside), r.name).toBeGreaterThan(9)
  })
  it('sells something at each, also while the power is off', () => {
    let n = 1
    while (!forecast(1, n).outage) n++
    const { outage } = forecast(1, n), dark = { ...newLife(1), day: n, time: outage!.from + 1 }
    for (const { kitchen, name } of EATERIES) {
      expect(EATS[kitchen].length, name).toBeGreaterThan(2)
      expect(EATS[kitchen].every((m) => m.dish), name).toBe(true)
      expect(EATS[kitchen].some((m) => canMake(dark, m)), name).toBe(true)
    }
  })
  it('puts each on the map once, and has none by the sea', () => {
    expect(places.spots.filter((s) => s.id.startsWith('food')).map((s) => s.label)).toEqual(EATERIES.map((e) => e.name))
    expect(eatingAt('seat12_3')).toEqual({ kind: 'seat', place: 12, table: 3 })
    expect(eatingAt('seapoint')).toBeNull()
    expect(new Set(EATERIES.map((e) => e.name)).size).toBe(EATERIES.length)
    expect(SIGNS).toHaveLength(8)
    expect(readCity(files('seapoint')).rooms).toEqual([])
  })
})
