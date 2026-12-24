import { createPath } from '../city/props'
import type { Walk } from '../city/walks'
import { boundsOf } from '../player/bounds'
import { unpackRing } from '../shared/format'
import { distance } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import type { SeaPoint } from './load'

/** People walk and run both ways along the promenade, and stroll along Beach Road in front of the flats. */
export function strolls({ shore, city }: SeaPoint): Walk[] {
  const { promenade, zone } = shore, inZone = (p: Pt) => boundsOf(city).clear(...p)
  const from = promenade.findIndex((p, i) => i > 6 && inZone(p)), line = promenade.slice(from).filter(inZone)
  const beside = (l: Pt[], by: number) => l.map((p, i): Pt => { const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], len = distance(a, b) || 1; return [p[0] - ((b[1] - a[1]) / len) * by, p[1] + ((b[0] - a[0]) / len) * by] })
  const loop = (l: Pt[], half: number) => { const there = beside(l, half), back = beside(l, -half).reverse(); return createPath([...there, ...back, there[0]]) }
  const back = (unpackRing(shore.file.back) as Pt[]).filter((p) => { const a = p[0] * 0.63 - p[1] * 0.777; return a > zone[1][0] * 0.63 - zone[1][1] * 0.777 + 30 && a < zone[zone.length - 2][0] * 0.63 - zone[zone.length - 2][1] * 0.777 - 20 })
  return [
    { path: loop(line, 1.7), each: 16, wide: 1.6, run: 2.1 },
    { path: loop(line.slice(0, Math.round(line.length * 0.45)), 0.5), each: 8, wide: 1.4, run: 1.9 },
    { path: createPath((() => { const l = beside(back, -6.1); return [...l, ...l.slice(0, -1).reverse()] })()), each: 4, wide: 1 },
  ]
}
