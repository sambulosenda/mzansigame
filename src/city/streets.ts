/** Paving, roads and lane markings, draped over the ground. */
import earcut from 'earcut'
import { unpackRing } from '../shared/format'
import { distance, nearestOnSegment } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import type { City, Street } from './data'
import { LAYER } from './surfaces'
import { Mesher, hex } from './mesher'
import type { Rgb, V3 } from './mesher'

const WHITE: Rgb = [1, 1, 1], LINE = hex(0xd9d6cc), KERB = hex(0xb9b6ae), TAR = hex(0x6b6a69), BRICK = hex(0xa5705c), SLAB = hex(0xa8a199)
/** Height of the road surface and of the pavement beside it, above the bare ground. */
export const ROAD = 0.05, PAVEMENT = 0.18
/** Paved width beside the kerb that is raised to pavement height. */
const WALKWAY = 3.2

export function buildGround(city: City) {
  const { ground } = city
  const m = new Mesher()
  for (let r = 0; r < ground.rows; r++)
    for (let c = 0; c < ground.cols; c++) {
      const x = ground.x0 + c * ground.step, z = ground.z0 + r * ground.step
      const h = (dx: number, dz: number) => ground.heightAt(x + dx, z + dz)
      const nx = (h(-10, 0) - h(10, 0)) / 20, nz = (h(0, -10) - h(0, 10)) / 20, len = Math.hypot(nx, 1, nz)
      m.vertex([x, ground.y[r * ground.cols + c], z], [nx / len, 1 / len, nz / len], SLAB, x, z, LAYER.slabs)
    }
  for (let r = 0; r + 1 < ground.rows; r++)
    for (let c = 0; c + 1 < ground.cols; c++) {
      const a = r * ground.cols + c, b = a + 1, d = a + ground.cols, e = d + 1
      m.tri(a, d, b)
      m.tri(b, d, e)
    }
  return m.build()
}

/** Splits long stretches so the ribbon follows the slope. */
function resample(line: Pt[], every: number): Pt[] {
  const out: Pt[] = [line[0]]
  for (let i = 1; i < line.length; i++) {
    const n = Math.max(1, Math.ceil(distance(line[i - 1], line[i]) / every))
    for (let k = 1; k <= n; k++) out.push([line[i - 1][0] + ((line[i][0] - line[i - 1][0]) * k) / n, line[i - 1][1] + ((line[i][1] - line[i - 1][1]) * k) / n])
  }
  return out
}

function ribbon(m: Mesher, city: City, line: Pt[], half: number, lift: number, colour: Rgb, layer: number, offset = 0) {
  const pts = resample(line, 10)
  let left = -1, right = -1
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]
    const len = distance(a, b) || 1
    const nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len
    const put = (side: number) => {
      const x = p[0] + nx * (offset + side * half), z = p[1] + nz * (offset + side * half)
      return m.vertex([x, city.ground.heightAt(x, z) + lift, z], [0, 1, 0], colour, x, z, layer)
    }
    const l = put(-1), r = put(1)
    if (i) { m.tri(left, right, l); m.tri(l, right, r) }
    left = l; right = r
  })
}

/** Round end caps hide the notches where road pieces meet. */
function cap(m: Mesher, city: City, p: Pt, radius: number, lift: number, colour: Rgb, layer: number) {
  const at = (x: number, z: number) => m.vertex([x, city.ground.heightAt(x, z) + lift, z], [0, 1, 0], colour, x, z, layer)
  const c = at(...p), n = 8
  const rim = Array.from({ length: n }, (_, i) => at(p[0] + Math.cos((i / n) * Math.PI * 2) * radius, p[1] + Math.sin((i / n) * Math.PI * 2) * radius))
  rim.forEach((v, i) => m.tri(c, rim[(i + 1) % n], v))
}

/** Cuts a flat polygon along the ground triangles, so squares and lawns lie flush on the slope. */
function drape(m: Mesher, city: City, ring: Pt[], lift: number, colour: Rgb, layer: number) {
  const { x0, z0, step, heightAt } = city.ground
  const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1])
  const clip = (poly: Pt[], a: Pt, b: Pt): Pt[] => {
    const side = (p: Pt) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
    return poly.flatMap((p, i) => {
      const q = poly[(i + 1) % poly.length], sp = side(p), sq = side(q)
      const cut: Pt = [p[0] + ((q[0] - p[0]) * sp) / (sp - sq || 1), p[1] + ((q[1] - p[1]) * sp) / (sp - sq || 1)]
      return sp >= 0 ? (sq >= 0 ? [p] : [p, cut]) : sq >= 0 ? [cut] : []
    })
  }
  for (let c = Math.floor((Math.min(...xs) - x0) / step); c <= (Math.max(...xs) - x0) / step; c++)
    for (let r = Math.floor((Math.min(...zs) - z0) / step); r <= (Math.max(...zs) - z0) / step; r++) {
      const x = x0 + c * step, z = z0 + r * step
      const [a, b, d, e]: Pt[] = [[x, z], [x + step, z], [x, z + step], [x + step, z + step]]
      for (const tri of [[a, b, d], [b, e, d]]) {
        let poly = ring
        for (let i = 0; i < 3 && poly.length; i++) poly = clip(poly, tri[i], tri[(i + 1) % 3])
        if (poly.length < 3) continue
        const v = poly.map(([px, pz]) => m.vertex([px, heightAt(px, pz) + lift, pz], [0, 1, 0], colour, px, pz, layer))
        const f = earcut(poly.flat())
        for (let i = 0; i < f.length; i += 3) {
          const [p, q, s] = [poly[f[i]], poly[f[i + 1]], poly[f[i + 2]]]
          const down = (q[0] - p[0]) * (s[1] - p[1]) - (q[1] - p[1]) * (s[0] - p[0]) > 0
          m.tri(v[f[i]], v[f[i + (down ? 2 : 1)]], v[f[i + (down ? 1 : 2)]])
        }
      }
    }
}

/** Lane dashes and edge lines, left out where another street crosses. */
function markings(m: Mesher, city: City, s: Street) {
  const pts = resample(s.line, 3.5)
  const others = city.streets.filter((o) => o.kind === 'road' && o.name !== s.name)
  const crossing = (p: Pt) => others.some((o) => o.line.some((q, i) => i > 0 && distance(p, nearestOnSegment(p, o.line[i - 1], q)) < o.width / 2 + 2.5))
  for (let i = 0; i + 1 < pts.length; i += 2) {
    if (crossing(pts[i]) || crossing(pts[i + 1])) continue
    ribbon(m, city, [pts[i], pts[i + 1]], 0.06, ROAD + 0.012, LINE, LAYER.stucco)
  }
}

/** Raised pavements with a granite kerb on both sides, open where another road joins. */
function pavements(m: Mesher, city: City, s: Street, roads: Street[]) {
  const pts = resample(s.line, 2.5), half = s.width / 2, kerb = 0.16
  const [x0, x1] = [Math.min(...pts.map((p) => p[0])) - 25, Math.max(...pts.map((p) => p[0])) + 25]
  const [z0, z1] = [Math.min(...pts.map((p) => p[1])) - 25, Math.max(...pts.map((p) => p[1])) + 25]
  const others = roads.filter((o) => o !== s && o.line.some((p, i) => i > 0
    && Math.max(p[0], o.line[i - 1][0]) > x0 && Math.min(p[0], o.line[i - 1][0]) < x1 && Math.max(p[1], o.line[i - 1][1]) > z0 && Math.min(p[1], o.line[i - 1][1]) < z1))
  const onRoad = (p: Pt) => others.some((o) => o.line.some((q, i) => i > 0 && distance(p, nearestOnSegment(p, o.line[i - 1], q)) < o.width / 2 + 0.05))
  const brick = s.name === 'Long Street' || s.name === 'Church Street' || s.name === 'Bree Street'
  for (const side of [-1, 1]) {
    const at = (i: number, out: number, lift: number): V3 => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], len = distance(a, b) || 1
      const x = pts[i][0] - ((b[1] - a[1]) / len) * out * side, z = pts[i][1] + ((b[0] - a[0]) / len) * out * side
      return [x, city.ground.heightAt(x, z) + lift, z]
    }
    for (let i = 0; i + 1 < pts.length; i++) {
      const test = at(i, half + 0.3, 0), next = at(i + 1, half + 0.3, 0)
      if (onRoad([test[0], test[2]]) || onRoad([next[0], next[2]])) continue
      const strip = (o0: number, y0: number, o1: number, y1: number, colour: Rgb, layer: number, flat: boolean) => {
        const q: [V3, V3, V3, V3] = side > 0 ? [at(i + 1, o0, y0), at(i, o0, y0), at(i, o1, y1), at(i + 1, o1, y1)] : [at(i, o0, y0), at(i + 1, o0, y0), at(i + 1, o1, y1), at(i, o1, y1)]
        if (!flat) return m.quad(...q, colour, layer, [i * 2.5, 0, (i + 1) * 2.5, 0.2])
        const v = q.map((p) => m.vertex(p, [0, 1, 0], colour, p[0], p[2], layer))
        m.tri(v[0], v[1], v[2])
        m.tri(v[0], v[2], v[3])
      }
      strip(half, ROAD - 0.05, half, PAVEMENT, KERB, LAYER.granite, false)
      strip(half, PAVEMENT, half + kerb, PAVEMENT + 0.005, KERB, LAYER.granite, true)
      const far = at(i, half + 1.6, 1)
      const out = half + (city.collider.solidAt(far[0], far[1], far[2]) ? 1.8 : WALKWAY)
      strip(half + kerb, PAVEMENT, out, PAVEMENT, brick ? BRICK : SLAB, brick ? LAYER.brickPaving : LAYER.slabs, true)
      strip(out, PAVEMENT, out + 0.05, -0.05, KERB, LAYER.granite, false)
    }
  }
}

const AREA = 600

export function buildStreets(city: City) {
  const areas = new Map<string, { base: Mesher; top: Mesher; paint: Mesher }>()
  const areaAt = ([x, z]: Pt) => {
    const key = `${Math.floor(x / AREA)},${Math.floor(z / AREA)}`
    const area = areas.get(key) ?? { base: new Mesher(), top: new Mesher(), paint: new Mesher() }
    areas.set(key, area)
    return area
  }
  for (const s of city.props.greens.map(unpackRing)) drape(areaAt(s[0]).base, city, s, 0.2, WHITE, LAYER.grass)
  for (const s of city.props.squares.map(unpackRing)) drape(areaAt(s[0]).base, city, s, 0.2, WHITE, LAYER.cobble)
  const capped = new Set<string>()
  const wheeled = city.streets.filter((s) => s.kind !== 'foot')
  for (const s of city.streets) {
    const { base, top, paint } = areaAt(s.line[Math.floor(s.line.length / 2)])
    const half = s.width / 2
    if (s.kind === 'foot') { ribbon(base, city, s.line, half, PAVEMENT + 0.02, BRICK, LAYER.brickPaving); continue }
    if (s.kind === 'road') pavements(base, city, s, wheeled)
    ribbon(top, city, s.line, half, ROAD, TAR, LAYER.asphalt)
    for (const e of [s.line[0], s.line[s.line.length - 1]]) {
      const key = `${e.map(Math.round)},${s.width}`
      if (!capped.has(key)) cap(top, city, e, half, ROAD, TAR, LAYER.asphalt)
      capped.add(key)
    }
    if (s.kind === 'road' && s.width > 7) markings(paint, city, s)
  }
  const built = (part: 'base' | 'top' | 'paint') => [...areas.values()].map((a) => a[part]).filter((m) => !m.empty).map((m) => m.build())
  return { base: built('base'), top: built('top'), paint: built('paint') }
}
