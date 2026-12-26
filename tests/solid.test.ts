import { readFileSync } from 'node:fs'
import type { BufferGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { buildBuildings } from '../src/city/buildings'
import { readCity } from '../src/city/data'
import { parkedCars } from '../src/city/parked'
import { buildFixtures } from '../src/city/props'
import { findPlaces } from '../src/life/places'
import { boundsOf } from '../src/player/bounds'
import { distance } from '../src/shared/geometry'
import type { Pt } from '../src/shared/geometry'

const read = (name: string) => JSON.parse(readFileSync(`public/city/${name}.json`, 'utf8'))
const city = readCity({ buildings: read('buildings'), ground: read('ground'), mountain: read('mountain'), props: read('props'), streets: read('streets') } as never)
/** The step up into a place to eat, where the street falls away in front of its door. */
const step = (x: number, y: number, z: number) => city.rooms.some((r) => y < r.floor + 0.05 && Math.min(distance([x, z], r.entrance), distance([x, z], r.outside)) < 2)
const { ground } = city, bounds = boundsOf(city), places = findPlaces(city)
const walkable = ([x, z]: Pt) => x > ground.x0 + 45 && x < ground.x1 - 45 && z > ground.z0 + 45 && z < ground.z1 - 45

/** Places on a drawn shape between knee and head height where someone could stand, and so walk right through it. */
function gaps(g: BufferGeometry) {
  const p = g.getAttribute('position'), ix = g.index!, out = new Set<string>()
  for (let i = 0; i < ix.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => { const n = ix.getX(i + k); return [p.getX(n), p.getY(n), p.getZ(n)] }), h = ground.heightAt(a[0], a[2])
    const low = Math.min(a[1], b[1], c[1]), high = Math.max(a[1], b[1], c[1])
    if (high < h + 0.4 || low > h + 2 || !walkable([a[0], a[2]])) continue
    const n = Math.min(40, Math.ceil(Math.max(...[[a, b], [b, c], [c, a]].map(([u, v]) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]))) / 0.5))
    for (let r = 0; r <= n; r++) for (let s = 0; s <= n - r; s++) {
      const [x, y, z] = [0, 1, 2].map((k) => a[k] + ((b[k] - a[k]) * r + (c[k] - a[k]) * s) / n), up = y - ground.heightAt(x, z)
      if (up > 0.45 && up < 1.6 && bounds.clear(x, z) && !step(x, y, z)) out.add(`${Math.round(x)},${Math.round(z)}`)
    }
  }
  return [...out]
}

describe('nothing in the city can be walked through', () => {
  it('stops people at everything that stands in the street', () => {
    expect(buildFixtures(city).flatMap((f) => gaps(f.solid))).toEqual([])
  }, 30000)

  it('stops people at the walls, posts and railings of the buildings along the way', () => {
    const near = [...city.route, ...city.streets.filter((s) => /Adderley|George|Chiappini|Wale|Dorp|Rose|Church/.test(s.name ?? '')).flatMap((s) => s.line)]
    const found: string[] = []
    for (const t of buildBuildings(city).near.filter((t) => near.some((p) => distance(p, [t.x, t.z]) < t.radius + 30))) {
      const full = t.close()
      bounds.add(`tile ${t.x},${t.z}`, full.footings)
      found.push(...gaps(full.solid))
    }
    expect(found).toEqual([])
  }, 60000)

  it('holds against someone running at every building from three sides', () => {
    const through: string[] = []
    for (const { ring } of [...city.near, ...city.far]) ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length], len = distance(a, b), out: Pt = [(b[1] - a[1]) / (len || 1), -(b[0] - a[0]) / (len || 1)], turn = ((i % 3) - 1) * 0.9
      let [x, z] = [(a[0] + b[0]) / 2 + out[0], (a[1] + b[1]) / 2 + out[1]]
      if (len < 0.5 || !walkable([x, z]) || !bounds.clear(x, z)) return
      const dx = (-out[0] * Math.cos(turn) + out[1] * Math.sin(turn)) * 0.12, dz = (-out[1] * Math.cos(turn) - out[0] * Math.sin(turn)) * 0.12
      for (let k = 0; k < 30; k++) [x, z] = bounds.step(x, z, dx, dz)
      if (city.walls.solidAt(x, 0, z)) through.push(`${Math.round(x)},${Math.round(z)}`)
    })
    expect(through).toEqual([])
  }, 60000)

  it('lets nobody get stuck: a wanderer can always walk back the way they came', () => {
    let seed = 7
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (const s of places.spots) {
      let [x, z] = bounds.free(...s.at), way = 0
      for (let k = 0; k < 1500; k++) {
        if (k % 40 === 0) way = r() * 6.283
        const [px, pz] = [x, z]
        ;[x, z] = bounds.step(x, z, Math.cos(way) * 0.12, Math.sin(way) * 0.12)
        expect(bounds.clear(x, z)).toBe(true)
        expect(Math.hypot(x - px, z - pz)).toBeLessThan(0.2)
      }
    }
  })

  it('leaves room to reach every place, stop and door on foot', () => {
    const N = 0.25, key = (i: number, j: number) => i * 100000 + j, at = (p: Pt) => [Math.round(p[0] / N), Math.round(p[1] / N)]
    const seen = new Set<number>(), todo = [at(places.spot('stop1').at)]
    while (todo.length) {
      const [i, j] = todo.pop()!
      for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const [a, b] = [i + u, j + v], k = key(a, b), p: Pt = [a * N, b * N]
        if (seen.has(k) || !city.route.some((q, n) => n % 2 === 0 && distance(p, q) < 130) || !bounds.clear(...p)) continue
        seen.add(k)
        todo.push([a, b])
      }
    }
    const cut = places.spots.filter((s) => { const [i, j] = at(s.at); return ![-2, -1, 0, 1, 2].some((u) => [-2, -1, 0, 1, 2].some((v) => seen.has(key(i + u, j + v)))) }).map((s) => s.id)
    expect(cut).toEqual([])
  }, 60000)

  it('pushes people out of the way of a taxi, but never into a wall', () => {
    const [x, z] = places.spot('stop1').at
    for (const [u, v] of [[0, 0], [0.5, 0.5], [2, -0.6], [-2.6, 0.2]]) {
      const p = bounds.dodge(x, z, [{ x: x + u, z: z + v, dx: 1, dz: 0, long: 2.7, wide: 0.92 }])
      expect(bounds.clear(...p)).toBe(true)
    }
  })

  it('makes every parked car solid', () => {
    for (const c of parkedCars(city).cars) expect(bounds.clear(c.x, c.z)).toBe(false)
  })
})
