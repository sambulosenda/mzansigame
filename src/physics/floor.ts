/** How high the ground is under anything, kerbs included. Asked thousands of times a second, so the roads are sorted into squares first. */
import type { City } from '../city/data'
import { PAVEMENT, ROAD } from '../city/streets'
import { nearestOnSegment } from '../shared/geometry'
import type { Pt } from '../shared/geometry'

const CELL = 10
function create(city: City) {
  const cells = new Map<string, [Pt, Pt, number][]>()
  for (const s of city.streets) if (s.kind !== 'foot') for (let i = 1; i < s.line.length; i++) {
    const [a, b] = [s.line[i - 1], s.line[i]], w = s.width / 2
    for (let c = Math.floor((Math.min(a[0], b[0]) - w) / CELL); c <= Math.floor((Math.max(a[0], b[0]) + w) / CELL); c++) for (let r = Math.floor((Math.min(a[1], b[1]) - w) / CELL); r <= Math.floor((Math.max(a[1], b[1]) + w) / CELL); r++) {
      const key = `${c},${r}`, had = cells.get(key)
      if (had) had.push([a, b, w]); else cells.set(key, [[a, b, w]])
    }
  }
  const onRoad = (x: number, z: number) => !!cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`)?.some(([a, b, w]) => { const q = nearestOnSegment([x, z], a, b); return (q[0] - x) ** 2 + (q[1] - z) ** 2 < w * w })
  const floor = (x: number, z: number) => (city.venue?.holds(x, z) ? city.venue.floor : city.ground.heightAt(x, z) + (onRoad(x, z) ? ROAD : PAVEMENT))
  return { onRoad, floor }
}
const known = new WeakMap<City, ReturnType<typeof create>>()
export const floorOf = (city: City) => { const had = known.get(city) ?? create(city); known.set(city, had); return had }
