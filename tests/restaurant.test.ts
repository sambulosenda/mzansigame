import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { unpackRing } from '../src/shared/format'
import type { CityFile, GroundFile } from '../src/shared/format'
import { createGround } from '../src/city/ground'
import { createCollider } from '../src/city/collider'
import { TABLES, createVenue, isOpen } from '../src/city/venue'
import { distance } from '../src/shared/geometry'
import type { Pt } from '../src/shared/geometry'
import { daytime } from '../src/store'
import * as r from '../src/life/rules'
import { wayTo } from '../src/life/way'

const read = <T,>(name: string): T => JSON.parse(readFileSync(`public/city/${name}.json`, 'utf8'))
const near = read<CityFile>('buildings').near.map((b) => ({ ring: unpackRing(b.p), w: b.w, base: b.g / 10, height: b.h / 10 }))
const venue = createVenue(near, createGround(read<GroundFile>('ground')))!
const walls = createCollider([...near.filter((b) => b !== venue.of).map((b) => ({ ring: b.ring, top: b.base + b.height })), ...venue.solids])
const noon = 13 * 60
afterEach(() => { daytime.minutes = noon })

/** Walks in small steps like the player does, sliding along whatever is in the way. */
function walk(from: Pt, to: Pt): Pt {
  let p = from
  for (let i = 0; i < 400 && distance(p, to) > 0.1; i++) {
    const d = distance(p, to), k = Math.min(0.1, d) / d
    p = walls.resolve(p[0] + (to[0] - p[0]) * k, p[1] + (to[1] - p[1]) * k, 0.4)
  }
  return p
}

describe('Mama Africa', () => {
  it('lets you in through the open door, and nowhere else', () => {
    daytime.minutes = noon
    expect(venue.holds(...walk(venue.outside, venue.entrance))).toBe(true)
    for (const s of [1.5, 4.5, 7.5, 10.2, 16.5, 19]) expect(venue.holds(...walk(venue.flat(s, -1.1), venue.flat(s, 3.3))), `window at ${s}`).toBe(false)
  })
  it('shuts the door outside opening hours', () => {
    for (const [time, open] of [[10 * 60 + 59, false], [11 * 60, true], [21 * 60 + 59, true], [22 * 60, false]] as const) {
      daytime.minutes = time
      expect(isOpen()).toBe(open)
      expect(venue.holds(...walk(venue.outside, venue.entrance))).toBe(open)
    }
  })
  it('leaves room to walk to every table', () => {
    daytime.minutes = noon
    // Spreads out from the door over a grid of quarter metres.
    const seen = new Set<string>(), queue: Pt[] = [[13.5, 1.5]]
    const free = ([s, t]: Pt) => { const p = venue.flat(s, t); return distance(p, walls.resolve(...p, 0.4)) < 0.01 }
    while (queue.length) {
      const [s, t] = queue.pop()!
      for (const q of [[s + 0.25, t], [s - 0.25, t], [s, t + 0.25], [s, t - 0.25]] as Pt[]) {
        const key = q.join()
        if (q[1] < 0.8 || seen.has(key) || !free(q)) continue
        seen.add(key)
        queue.push(q)
      }
    }
    const spots = [...seen].map((k) => k.split(',').map(Number) as Pt)
    TABLES.forEach(({ s, t }, i) => expect(Math.min(...spots.map((p) => distance(p, [s, t + (t > 6 ? -0.95 : 0.95)]))), `table ${i}`).toBeLessThan(0.6))
  })
  it('sends the waitress round the tables, never through them', () => {
    for (const table of TABLES) {
      const way = wayTo(table)
      for (let i = 1; i < way.length; i++) for (let k = 0; k <= 1; k += 0.05) {
        const s = way[i - 1][0] + (way[i][0] - way[i - 1][0]) * k, t = way[i - 1][1] + (way[i][1] - way[i - 1][1]) * k
        for (const o of TABLES) expect(Math.abs(s - o.s) < 0.95 && Math.abs(t - o.t) < 0.5, `to ${table.s},${table.t} at ${s},${t}`).toBe(false)
      }
      expect(distance(way[way.length - 1], [table.s, table.t])).toBeLessThan(1.1)
    }
  })
  it('costs more than street food but does more for your mood', () => {
    const life = { ...r.newLife(1), cash: 500, food: 30, mood: 40, time: noon }, meal = r.MENUS.table[0], after = r.eat(life, meal)
    expect(after.cash).toBe(500 - meal.price)
    expect(after.time).toBe(noon + 45)
    expect(after.mood).toBeGreaterThan(r.eat(life, r.MENUS.cafe[0]).mood)
    expect(Math.min(...r.MENUS.table.filter((m) => m.food > 50).map((m) => m.price))).toBeGreaterThan(r.MENUS.cafe[0].price)
  })
})
