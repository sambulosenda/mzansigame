/** The lower cable station: a tall stone building against the slope, the old cable cars that sell tickets, and pine trees along Tafelberg Road. */
import { roof, seeded } from '../city/buildings'
import { footings, trunk } from '../city/footing'
import { tube } from '../city/loft'
import { Mesher, hex, shade } from '../city/mesher'
import type { V3 } from '../city/mesher'
import { TRUNK, card, walkLine } from '../city/props'
import { PAVEMENT, ROAD } from '../city/streets'
import { LAYER } from '../city/surfaces'
import { distance, inside, simplify } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { FOOT_STATION, HANG } from './cable'
import type { Mountain } from './load'
import type { PeakSpots } from './spots'
import { area, dirOf, gapTo, go, left, middle, shell, wider } from './top'

const STONE = hex(0x9a9286), PALE = hex(0xb3ab9d), STEEL = hex(0x2a2d30), LEAD = hex(0x6f7476), WHITE = hex(0xefece4), RED = hex(0xb1261f), WOOD = hex(0x7d5f43), BLUE = hex(0x1d9a9c), PLATE = hex(0x1f4f8f), LANDING = hex(0x8b867c)

export function buildLower({ city, top }: Pick<Mountain, 'city' | 'top'>, spots: PeakSpots, phone: boolean) {
  const m = new Mesher(true), paint = new Mesher(), leaves = new Mesher(), { heightAt } = city.ground, y = (p: Pt) => heightAt(...p) + PAVEMENT, r = seeded(31, 7), { road, footway } = top
  // --- The station: three floors of windows, and the hall the cars leave from on top.
  const lower = simplify(top.rings.lower, 1), floor = FOOT_STATION[1] - HANG - 0.05, base = Math.min(...lower.map(y)) - 2, lid = floor + 10.4, back = (a: Pt, b: Pt) => a[1] > 2847 && b[1] > 2847
  let from = base
  const front = y([-1435, 2825])
  for (const [i, to] of [front + 5.4, front + 10.2, floor].entries()) {
    shell(m, lower, from, to, i ? STONE : shade(STONE, 0.86), LAYER.sandstone, { low: to - 3.1, high: to - 0.9, every: i ? 3.4 : 4.4, wide: i ? 2.2 : 2.9 })
    from = to
    for (let k = 0; k < lower.length; k++) { const a = lower[k], b = lower[(k + 1) % lower.length]; if (!back(a, b)) m.box([(a[0] + b[0]) / 2, to - 0.12, (a[1] + b[1]) / 2], dirOf(a, b), [distance(a, b) + 0.3, 0.24, 0.42], PALE, 'fblrtu', LAYER.concrete) }
  }
  shell(m, lower, floor, lid, STONE, LAYER.sandstone, { low: floor + 5, high: floor + 8, every: 3.6, wide: 2.8 }, back)
  const x0 = Math.min(...lower.map((p) => p[0])), x1 = Math.max(...lower.filter((p) => p[1] > 2844).map((p) => p[0])), z = Math.max(...lower.map((p) => p[1])), night = hex(0x37322c)
  for (const [a, b, lo, hi] of [[x0, FOOT_STATION[0] - 7.7, floor - 9, lid], [FOOT_STATION[0] + 7.7, x1, floor - 9, lid], [x0, x1, floor + 8.2, lid], [x0, x1, floor - 9, floor]]) if (b > a) m.box([(a + b) / 2, lo, z - 0.3], [1, 0], [b - a, hi - lo, 0.7], STONE, 'fblrtu', LAYER.sandstone)
  // Inside the hall, seen as the car comes and goes.
  m.box([FOOT_STATION[0], floor, z - 9], [1, 0], [15.4, 8.2, 0.2], night, 'fb', LAYER.concrete)
  for (const s of [-7.7, 7.7]) m.box([FOOT_STATION[0] + s, floor, z - 4.6], [0, 1], [9, 8.2, 0.2], night, 'fb', LAYER.concrete)
  m.box([FOOT_STATION[0], floor + 8.1, z - 4.6], [1, 0], [15.4, 0.1, 9], night, 'u', LAYER.concrete)
  m.box([FOOT_STATION[0], floor - 0.2, z - 4.6], [1, 0], [15.4, 0.2, 9], LANDING, 't', LAYER.concrete)
  for (const s of [-5, 0, 5]) m.box([FOOT_STATION[0] + s, floor + 7.8, z - 3], [1, 0], [2.4, 0.1, 0.2], hex(0xfff0d0), 'fblru', LAYER.glow)
  for (const [s, w] of [[0, 3.6], [-7.7, 0.9], [7.7, 0.9]]) m.box([FOOT_STATION[0] + s, floor - 0.4, z + 2.6], [1, 0], [w, 0.4, 5.6], LANDING, 'fblrtu', LAYER.concrete)
  roof(m, lower, lid - 0.2, hex(0x5a5751), LAYER.bitumen)
  for (let k = 0; k < lower.length; k++) { const a = lower[k], b = lower[(k + 1) % lower.length]; m.box([(a[0] + b[0]) / 2, lid - 0.3, (a[1] + b[1]) / 2], dirOf(a, b), [distance(a, b) + 0.5, 0.8, 0.5], PALE, 'fblrtu', LAYER.concrete) }
  m.box([-1428, lid - 0.2, 2838], [1, 0], [10, 2.8, 7], shade(STONE, 0.9), 'fblrt', LAYER.sandstone)
  // Balconies on the city side.
  for (const up of [front + 5.4, front + 10.2]) { m.box([-1435.6, up - 0.1, 2825.4], [1, 0], [20, 0.22, 2.4], PALE, 'fblrtu', LAYER.concrete); m.box([-1435.6, up + 1.06, 2824.3], [1, 0], [20, 0.06, 0.06], STEEL, 'fblrtu', LAYER.metal); for (let k = 0; k <= 40; k++) m.box([-1445.6 + k * 0.5, up + 0.12, 2824.3], [1, 0], [0.025, 0.95, 0.025], STEEL, 'fblr', LAYER.metal) }

  // --- The long waiting hall beside the road, with a timber pergola in front.
  const hall = simplify(top.rings.hall, 1.6), eave = Math.max(...hall.map((p) => Math.min(y(p), 349))) + 4.2
  shell(m, hall, Math.min(...hall.map(y)) - 1, eave, STONE, LAYER.sandstone, { low: eave - 3, high: eave - 0.8, every: 3.2, wide: 2.3 })
  const wide = wider(hall, 0.6 * (area(wider(hall, 1)) > area(hall) ? 1 : -1))
  roof(m, wide, eave + 0.28, hex(0x64605a), LAYER.bitumen)
  for (let k = 0; k < wide.length; k++) { const a = wide[k], b = wide[(k + 1) % wide.length]; m.box([(a[0] + b[0]) / 2, eave, (a[1] + b[1]) / 2], dirOf(a, b), [distance(a, b) + 0.2, 0.34, 0.3], WOOD, 'fblrtu', LAYER.planks) }
  const pa: Pt = [-1478.4, 2803], pb: Pt = [-1448.4, 2823.8], d = dirOf(pa, pb), n = left(d), long = distance(pa, pb)
  for (let s = 0; s <= long; s += 3) for (const t of [2.7]) { const p = go(go(pa, d, s), n, t); if (gapTo(p, road) > 4.1) m.box([p[0], y(p) - 0.2, p[1]], d, [0.2, 3.1, 0.2], WOOD, 'fblr', LAYER.planks) }
  for (let s = 0; s <= long; s += 0.75) { const p = go(go(pa, d, s), n, 1.4); if (gapTo(p, road) > 3.4) m.box([p[0], 349.2, p[1]], n, [3.2, 0.2, 0.09], WOOD, 'fblrtu', LAYER.planks) }

  // --- Old cable cars, white with red trim, where tickets are sold.
  for (const ring of top.rings.huts) {
    const c = middle(ring), p = ring.reduce((a, b) => (distance(b, [-1452, 2806]) < distance(a, [-1452, 2806]) ? b : a)), q = ring.filter((o) => o !== p).sort((a, b) => Math.abs(distance(a, p) - 4.8) - Math.abs(distance(b, p) - 4.8))[0], u = dirOf(p, q), h = Math.max(...ring.map(y)) - 0.05, sizes: [number, number] = [4.2, 2.3]
    m.box([c[0], h - 1.2, c[1]], u, [sizes[0] + 0.3, 1.35, sizes[1] + 0.3], PALE, 'fblrt', LAYER.sandstone)
    m.box([c[0], h + 0.15, c[1]], u, [sizes[0], 0.95, sizes[1]], WHITE, 'fblr', LAYER.gloss)
    m.box([c[0], h + 0.72, c[1]], u, [sizes[0] + 0.03, 0.16, sizes[1] + 0.03], RED, 'fblrtu', LAYER.gloss)
    m.box([c[0], h + 1.1, c[1]], u, [sizes[0] - 0.06, 1.05, sizes[1] - 0.06], hex(0x20282c), 'fblr', LAYER.shopGlass)
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1]]) { const o = go(go(c, u, (s * sizes[0]) / 2 - s * 0.05), left(u), (t * sizes[1]) / 2 - t * 0.05); m.box([o[0], h + 1.1, o[1]], u, [0.13, 1.05, 0.13], WHITE, 'fblr', LAYER.gloss) }
    m.box([c[0], h + 2.15, c[1]], u, [sizes[0], 0.3, sizes[1]], WHITE, 'fblr', LAYER.gloss)
    m.box([c[0], h + 2.45, c[1]], u, [sizes[0] + 0.24, 0.12, sizes[1] + 0.24], RED, 'fblrtu', LAYER.gloss)
    m.box([c[0], h + 2.57, c[1]], u, [sizes[0] - 0.6, 0.12, sizes[1] - 0.6], LEAD, 'fblrt', LAYER.metal)
  }

  // --- Along the road ---------------------------------------------------------
  // A zebra crossing to the station.
  for (let k = -3; k <= 3; k++) { const a: Pt = [-1467.6, 2797.6], b: Pt = [-1470.7, 2800.6], along = dirOf([-1476.4, 2790.6], [-1469, 2798.1]), c = go([(a[0] + b[0]) / 2 + 0.4, (a[1] + b[1]) / 2 - 0.4], left(along), k * 0.95), v = ([[-1.6, -0.25], [1.6, -0.25], [1.6, 0.25], [-1.6, 0.25]] as const).map(([s, t]): V3 => { const p = go(go(c, along, s), left(along), t); return [p[0], heightAt(...p) + ROAD + 0.012, p[1]] }); paint.quad(v[0], v[1], v[2], v[3], WHITE); paint.quad(v[3], v[2], v[1], v[0], WHITE) }
  // Bollards with blue rope between road and footway.
  const posts: Pt[] = []
  walkLine(footway, 2.4, (p) => { const q = go(p, dirOf(p, nearestTo(p, road)), 1.35); if (q[0] > -1530 && q[0] < -1436 && gapTo(q, road) > 3.8 && distance(q, spots.spot('town').at) > 6 && distance(q, spots.spot('up').at) > 1.6 && distance(q, [-1467, 2796]) > 3) posts.push(q) })
  posts.forEach((p, i) => {
    m.column([p[0], y(p) - 0.05, p[1]], 0.075, 0.065, 0.95, STEEL, 8, true, LAYER.metal)
    const q = posts[i - 1]
    if (!q || distance(p, q) > 3.2) return
    for (let k = 0; k < 6; k++) { const at = (t: number): V3 => [q[0] + (p[0] - q[0]) * t, y(q) + (y(p) - y(q)) * t + 0.8 - 0.22 * 4 * t * (1 - t), q[1] + (p[1] - q[1]) * t], a = at(k / 6), b = at((k + 1) / 6); m.quad(a, b, [b[0], b[1] + 0.045, b[2]], [a[0], a[1] + 0.045, a[2]], BLUE); m.quad(b, a, [a[0], a[1] + 0.045, a[2]], [b[0], b[1] + 0.045, b[2]], BLUE) }
  })
  // A low stone wall where the ground falls away to the city.
  for (let i = 1; i < footway.length; i++) {
    const a = footway[i - 1], b = footway[i], e = dirOf(a, b), away = go(a, dirOf(a, nearestTo(a, road)), -1.9), far = go(b, dirOf(b, nearestTo(b, road)), -1.9), c: Pt = [(away[0] + far[0]) / 2, (away[1] + far[1]) / 2]
    if (top.rings.huts.some((h) => inside(c, wider(h, 1)) || gapTo(c, h) < 1.2) || c[0] < -1600) continue
    m.box([c[0], Math.min(y(away), y(far)) - 0.6, c[1]], e, [distance(away, far) + 0.1, 1.25, 0.42], STONE, 'fblrt', LAYER.sandstone)
    m.box([c[0], Math.min(y(away), y(far)) + 0.65, c[1]], e, [distance(away, far) + 0.2, 0.09, 0.52], PALE, 'fblrtu', LAYER.concrete)
  }
  // The taxi sign, the same blue plate as in town.
  { const { at, face } = spots.spot('town'), s: Pt = [-face[1], face[0]], p = go(go(at, s, 1.4), face, 0.5), h = y(p); m.column([p[0], h, p[1]], 0.04, 0.035, 2.6, LEAD, 8, true, LAYER.metal); m.box([p[0], h + 1.95, p[1]], face, [0.05, 0.62, 0.5], PLATE, 'fblrtu', LAYER.gloss); m.box([p[0], h + 2.2, p[1]], face, [0.07, 0.16, 0.34], WHITE); m.box([p[0] + s[0] * 0.02, h + 2.27, p[1] + s[1] * 0.02], face, [0.078, 0.06, 0.26], PLATE) }
  // Street lamps.
  walkLine(road, 34, (p, e) => { if (p[0] > -1640 && p[0] < -1380) { const q = go(p, left(e), e[0] > 0 ? 4.3 : -4.3), h = y(q); if (gapTo(q, footway) > 0.8) { m.column([q[0], h, q[1]], 0.08, 0.05, 6.4, LEAD, 8, false, LAYER.metal); const w = dirOf(q, p); m.box([q[0] + w[0] * 0.7, h + 6.35, q[1] + w[1] * 0.7], w, [1.5, 0.08, 0.08], LEAD, 'fblrtu', LAYER.metal); m.box([q[0] + w[0] * 1.5, h + 6.28, q[1] + w[1] * 1.5], w, [0.6, 0.1, 0.24], hex(0xffe2b0), 'fblrtu', LAYER.glow) } } })

  // --- Umbrella pines: bare trunks and flat dark crowns.
  const pines: Pt[] = [[-1540, 2768], [-1528, 2775], [-1518, 2787], [-1509, 2797], [-1500, 2811], [-1489, 2823], [-1476, 2835], [-1466, 2846], [-1398, 2843], [-1391, 2858], [-1404, 2857], [-1380, 2864], [-1556, 2748], [-1496, 2751], [-1482, 2762], [-1524, 2732], [-1549, 2703], [-1420, 2801], [-1404, 2810], [-1571, 2720], [-1583, 2701], [-1440, 2795]]
  for (const [i, p] of pines.entries()) {
    if (gapTo(p, road) < 5 || gapTo(p, footway) < 1 || inside(p, hall) || inside(p, lower)) continue
    const h = heightAt(...p), high = 6.5 + r() * 4.5, lean: Pt = [(r() - 0.5) * 1.8, (r() - 0.5) * 1.8], crown: V3 = [p[0] + lean[0], h + high, p[1] + lean[1]], w = 2.7 + r() * 1.6, c = shade(hex(0x5f7a45), 0.78 + r() * 0.3)
    m.blocks.push(trunk([p[0], h, p[1]], 0.24))
    tube(m, [[p[0], h - 0.3, p[1], 0.3, 0.3], [p[0] + lean[0] * 0.3, h + high * 0.4, p[1] + lean[1] * 0.3, 0.2, 0.2], [crown[0], h + high * 0.86, crown[2], 0.13, 0.13]], shade(TRUNK, 0.62), LAYER.planks)
    for (let k = 0; k < 5; k++) { const a = k * 1.26 + i, e: V3 = [crown[0] + Math.cos(a) * w * 0.6, crown[1] - 0.1, crown[2] + Math.sin(a) * w * 0.6]; tube(m, [[crown[0], h + high * 0.78, crown[2], 0.08, 0.08], [e[0], e[1], e[2], 0.03, 0.03]], shade(TRUNK, 0.55), LAYER.planks, 5) }
    for (let k = 0; k < (phone ? 46 : 110); k++) { const a = r() * 6.28, d = Math.sqrt(r()) * w, up = 0.75 * (1 - (d / w) ** 2) * (0.3 + r() * 0.9); card(leaves, [crown[0] + Math.cos(a) * d, crown[1] + up, crown[2] + Math.sin(a) * d], [crown[0], crown[1] - 1.2, crown[2]], (phone ? 0.85 : 0.6) + r() * 0.3, r, c) }
  }
  return { solid: m.build(), paint: paint.build(), leaves: leaves.build(), footings: footings(m.blocks, heightAt, city.walls) }
}
function nearestTo(p: Pt, line: Pt[]): Pt { let best: Pt = line[0], d = Infinity; for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l)), q: Pt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], g = distance(p, q); if (g < d) { d = g; best = q } } return best }
export type Lower = ReturnType<typeof buildLower>
