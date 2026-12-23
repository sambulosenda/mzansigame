/** Paving, roads and lane markings, draped over the ground. */
import earcut from 'earcut'
import { unpackRing } from '../shared/format'
import type { Paving } from '../shared/format'
import { distance, inside, nearestOnSegment } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import type { City, Street } from './data'
import { BAY, BAY_LENGTH, approaches, hasParking, lanesOf, leftOf, onRoad, parkingBays } from './layout'
import { walkLine } from './props'
import { LAYER } from './surfaces'
import { Mesher, hex } from './mesher'
import type { Rgb, V3 } from './mesher'

const WHITE: Rgb = [1, 1, 1], LINE = hex(0xd9d6cc), KERB = hex(0xb9b6ae), TAR = hex(0x6b6a69), BRICK = hex(0xa5705c), SLAB = hex(0xa8a199), STONES: Rgb = [0.7, 0.66, 0.6]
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

const PAVED: Record<Paving, [lift: number, colour: Rgb, layer: number]> = {
  mall: [0.2, BRICK, LAYER.brickPaving], side: [0.19, BRICK, LAYER.brickPaving], median: [ROAD + 0.03, BRICK, LAYER.brickPaving], garden: [0.2, [0.55, 1, 0.42], LAYER.grass],
}

/** Paving between two uneven edges, given as matching points down the left and the right. */
function band(m: Mesher, city: City, left: Pt[], right: Pt[], k: Paving) {
  const [lift, colour, layer] = PAVED[k], ACROSS = k === 'median' ? 1 : 4
  const at = (l: Pt, r: Pt, t: number, up: number): V3 => { const x = l[0] + (r[0] - l[0]) * t, z = l[1] + (r[1] - l[1]) * t; return [x, city.ground.heightAt(x, z) + up, z] }
  let before: number[] = []
  left.forEach((l, i) => {
    const row = Array.from({ length: ACROSS + 1 }, (_, c) => { const p = at(l, right[i], c / ACROSS, lift); return m.vertex(p, [0, 1, 0], colour, p[0], p[2], layer) })
    if (i) for (let c = 0; c < ACROSS; c++) { m.tri(before[c], before[c + 1], row[c]); m.tri(row[c], before[c + 1], row[c + 1]) }
    before = row
    // Granite edging down both sides of the strips in the road.
    if (!i || k === 'mall' || k === 'side') return
    for (const [a, b] of [[left[i - 1], l], [right[i - 1], right[i]]]) {
      const len = distance(a, b), c: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      m.box([c[0], city.ground.heightAt(...c), c[1]], [(b[0] - a[0]) / len, (b[1] - a[1]) / len], [len, lift + 0.015, 0.2], KERB, 'fbt', LAYER.granite)
    }
  })
}

/** St George's Mall's pattern: grey bands across the brick, with a diamond between each pair. */
function mallPattern(m: Mesher, city: City, left: Pt[], right: Pt[]) {
  const middle = left.map((l, i): Pt => [(l[0] + right[i][0]) / 2, (l[1] + right[i][1]) / 2]), lift = PAVED.mall[0] + 0.012, GREY = hex(0x7d7872)
  walkLine(middle, 4.25, (p, d, i) => {
    const n = leftOf(d)
    if (i % 2) return ribbon(m, city, [go(p, n, -6.5), go(p, n, 6.5)], 0.22, lift, GREY, LAYER.brickPaving)
    for (const [r, colour] of [[1.5, GREY], [1.05, BRICK]] as [number, Rgb][]) {
      const v = [go(p, d, r), go(p, n, -r), go(p, d, -r), go(p, n, r)].map((q) => m.vertex([q[0], city.ground.heightAt(...q) + lift + (r < 1.2 ? 0.006 : 0), q[1]], [0, 1, 0], colour, q[0], q[1], LAYER.brickPaving))
      m.tri(v[0], v[2], v[1])
      m.tri(v[0], v[3], v[2])
    }
  }, 3)
}

/** Round end caps hide the notches where road pieces meet. */
function cap(m: Mesher, city: City, p: Pt, radius: number, lift: number, colour: Rgb, layer: number) {
  const at = (x: number, z: number) => m.vertex([x, city.ground.heightAt(x, z) + lift, z], [0, 1, 0], colour, x, z, layer)
  const c = at(...p), n = 28
  const rim = Array.from({ length: n }, (_, i) => at(p[0] + Math.cos((i / n) * Math.PI * 2) * radius, p[1] + Math.sin((i / n) * Math.PI * 2) * radius))
  rim.forEach((v, i) => m.tri(c, rim[(i + 1) % n], v))
}

/** Cuts a flat polygon along the ground triangles, so squares and lawns lie flush on the slope. */
export function drape(m: Mesher, city: Pick<City, 'ground'>, ring: Pt[], lift: number, colour: Rgb, layer: number) {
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

/** Short lane dashes, left out where another street crosses. */
function markings(m: Mesher, city: City, s: Street) {
  const lanes = lanesOf(s), room = s.width - (hasParking(s) ? BAY * 2 : 0)
  // Two-way streets are split down the middle, one-way streets between their lanes.
  const lines = s.oneway ? Array.from({ length: lanes - 1 }, (_, i) => ((i + 1) / lanes - 0.5) * room) : room > 5.5 ? [0] : []
  if (!lines.length) return
  const pts = resample(s.line, 2.4)
  const others = city.streets.filter((o) => o.kind === 'road' && o.name !== s.name)
  const crossing = (p: Pt) => others.some((o) => o.line.some((q, i) => i > 0 && distance(p, nearestOnSegment(p, o.line[i - 1], q)) < o.width / 2 + 5))
  for (let i = 0; i + 1 < pts.length; i += 3) {
    if (crossing(pts[i]) || crossing(pts[i + 1])) continue
    for (const at of lines) ribbon(m, city, [pts[i], pts[i + 1]], 0.06, PAINTED, LINE, LAYER.stucco, at)
  }
}
const PAINTED = ROAD + 0.012

/** Straight painted bar from `a` to `b`. */
const bar = (m: Mesher, city: City, a: Pt, b: Pt, wide: number) => ribbon(m, city, [a, b], wide / 2, PAINTED, LINE, LAYER.stucco)
const go = (p: Pt, d: Pt, by: number, side: Pt = d, off = 0): Pt => [p[0] + d[0] * by + side[0] * off, p[1] + d[1] * by + side[1] * off]

/** Stop lines, crossings, lane arrows and the T marks between parking bays. */
function junctionPaint(city: City, paintAt: (p: Pt) => Mesher) {
  for (const { x, z, dx, dz, side } of parkingBays(city)) {
    const along: Pt = [dx, dz], kerb: Pt = [-dz * side, dx * side], end = go([x, z], along, BAY_LENGTH / 2)
    bar(paintAt(end), city, go(end, kerb, -BAY / 2), go(end, kerb, -BAY / 2 + 0.75), 0.1)
    bar(paintAt(end), city, go(end, kerb, -BAY / 2, along, -0.45), go(end, kerb, -BAY / 2, along, 0.45), 0.1)
  }
  const stops = approaches(city), { crossings } = city.props, done: Pt[] = []
  for (let i = 0; i < crossings.length; i += 2) {
    const on = onRoad(city, [crossings[i] / 10, crossings[i + 1] / 10])
    // Only crossings at lights are sure to be painted; the map doesn't say for the rest.
    if (!on || on.d > 3 || !stops.some((s) => distance(s.at, on.at) < 14) || done.some((p) => distance(p, on.at) < 6)) continue
    done.push(on.at)
    const across = leftOf(on.dir), half = on.street.width / 2 - 0.25, m = paintAt(on.at)
    for (const k of [-1.4, 1.4]) bar(m, city, go(on.at, on.dir, k, across, -half), go(on.at, on.dir, k, across, half), 0.12)
  }
  for (const { at, to, street } of stops) {
    // Waiting cars stand short of the crossing, if there is one.
    const walk = done.find((p) => distance(p, at) < 9), line = walk ? go(walk, to, -2.6) : at, left = leftOf(to), m = paintAt(line), half = street.width / 2
    bar(m, city, go(line, left, half - 0.3), go(line, left, street.oneway ? 0.3 - half : 0.15), 0.3)
    if (!street.oneway || street.width < 6) continue
    const lanes = lanesOf(street), room = street.width - (hasParking(street) ? BAY * 2 : 0)
    for (let k = 0; k < lanes; k++) {
      const tail = go(line, to, -11, left, ((k + 0.5) / lanes - 0.5) * room), neck = go(tail, to, 2.6)
      bar(m, city, tail, neck, 0.15)
      const v = [go(neck, left, 0.42), go(neck, to, 1.3), go(neck, left, -0.42)].map((p) => m.vertex([p[0], city.ground.heightAt(...p) + PAINTED, p[1]], [0, 1, 0], LINE, p[0], p[1], LAYER.stucco))
      m.tri(v[0], v[2], v[1])
    }
  }
}

/** How far round a corner the kerb starts to bend, and the grid used to cut corner paving. */
const BEND = 5, CELL = 1.2, REACH = WALKWAY + BEND
const isBrick = (name?: string) => name === 'Long Street' || name === 'Church Street' || name === 'Bree Street' || name === 'Adderley Street' || name === 'Chiappini Street'
/** Bo-Kaap's old lanes are still stone: Helliger Lane, and the tops of Church and Dorp Streets. */
const isCobbled = (s: Street) => s.name === 'Helliger Lane' || (s.name === 'Church Street' && middleOf(s)[0] < -230) || (s.name === 'Dorp Street' && middleOf(s)[0] < -435)
const middleOf = (s: Street): Pt => s.line.reduce((a, p) => [a[0] + p[0] / s.line.length, a[1] + p[1] / s.line.length], [0, 0])

type Gap = { road: number; brick: number; sharp: number; second: number }

/** Answers how far any point is from the nearest kerb, with corners rounded where two roads meet. */
function kerbField(roads: Street[]) {
  const size = 20, buckets = new Map<string, { a: Pt; b: Pt; half: number; key: string; brick: boolean }[]>()
  roads.forEach((s, n) => s.line.slice(1).forEach((b, i) => {
    const a = s.line[i], pad = s.width / 2 + REACH + 1, part = { a, b, half: s.width / 2, key: s.name ?? `#${n}`, brick: isBrick(s.name) }
    for (let x = Math.floor((Math.min(a[0], b[0]) - pad) / size); x <= (Math.max(a[0], b[0]) + pad) / size; x++)
      for (let z = Math.floor((Math.min(a[1], b[1]) - pad) / size); z <= (Math.max(a[1], b[1]) + pad) / size; z++)
        buckets.set(`${x},${z}`, [...(buckets.get(`${x},${z}`) ?? []), part])
  }))
  return ([x, z]: Pt): Gap => {
    const best = new Map<string, number>()
    let brick = 99
    for (const s of buckets.get(`${Math.floor(x / size)},${Math.floor(z / size)}`) ?? []) {
      const d = distance([x, z], nearestOnSegment([x, z], s.a, s.b)) - s.half
      if (d < (best.get(s.key) ?? 99)) best.set(s.key, d)
      if (s.brick && d < brick) brick = d
    }
    const [sharp = 99, second = 99] = [...best.values()].sort((a, b) => a - b)
    const h = Math.max(BEND - (second - sharp), 0) / BEND
    return { sharp, second, brick, road: sharp - (h * h * BEND) / 4 }
  }
}

/** The stretches of a footway between the roads it meets, so its paving stops at the kerb. */
function offRoad(line: Pt[], field: (p: Pt) => Gap): Pt[][] {
  const parts: Pt[][] = []
  let open = false
  for (const p of resample(line, 0.5)) {
    const clear = field(p).sharp > 0.1
    if (clear && !open) parts.push([])
    if (clear) parts[parts.length - 1].push(p)
    open = clear
  }
  // Every few metres is enough to follow the slope.
  return parts.filter((r) => r.length > 1).map((r) => r.filter((_, i) => i % 8 === 0 || i === r.length - 1))
}

/** Paves the corners: the same kerb and paving as beside the road, following the rounded kerb line. */
function corner(base: Mesher, top: Mesher, city: City, [x, z]: Pt, field: (p: Pt) => Gap) {
  type P = Gap & { p: Pt }
  const at = (dx: number, dz: number): P => { const p: Pt = [x + dx * CELL, z + dz * CELL]; return { p, ...field(p) } }
  const square = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)]
  const most = square.reduce((a, b) => (b.sharp > a.sharp ? b : a))
  const across = ([dx, dz]: Pt) => [-1, 1].every((k) => field([most.p[0] + dx * k, most.p[1] + dz * k]).sharp < 0)
  // Slivers with road on both sides are road too.
  if (most.sharp > 0 && most.sharp < 1.2 && most.second > REACH && ([[1.5, 0], [0, 1.5], [1.1, 1.1], [1.1, -1.1]] as Pt[]).some(across)) {
    const v = square.map(({ p }) => top.vertex([p[0], city.ground.heightAt(...p) + ROAD - 0.002, p[1]], [0, 1, 0], TAR, p[0], p[1], LAYER.asphalt))
    top.tri(v[0], v[2], v[1])
    top.tri(v[0], v[3], v[2])
    return
  }
  if (square.every((c) => c.second > REACH) || square.every((c) => c.sharp > WALKWAY + 1)) return
  if (square.every(({ p }) => city.collider.solidAt(p[0], city.ground.heightAt(...p) + 1, p[1]))) return
  /** Keeps the part of the shape where `level` is positive. */
  const keep = (shape: P[], level: (c: P) => number) => shape.flatMap((a, i) => {
    const b = shape[(i + 1) % shape.length], u = level(a), v = level(b), t = u / (u - v || 1), mix = (k: keyof Gap) => a[k] + (b[k] - a[k]) * t
    const cut: P = { p: [a.p[0] + (b.p[0] - a.p[0]) * t, a.p[1] + (b.p[1] - a.p[1]) * t], road: mix('road'), brick: mix('brick'), sharp: mix('sharp'), second: mix('second') }
    return u >= 0 ? (v >= 0 ? [a] : [a, cut]) : v >= 0 ? [cut] : []
  })
  const lay = (m: Mesher, shape: P[], lift: number, colour: Rgb, layer: number) => {
    if (shape.length < 3) return
    const v = shape.map(({ p }) => m.vertex([p[0], city.ground.heightAt(...p) + lift, p[1]], [0, 1, 0], colour, p[0], p[1], layer))
    for (let i = 1; i + 1 < v.length; i++) m.tri(v[0], v[i + 1], v[i])
  }
  /** Upright face along the line where `level` crosses zero, facing the negative side. */
  const wall = (level: (c: P) => number, y0: number, y1: number) => {
    const ends = square.flatMap((a, i) => {
      const b = square[(i + 1) % 4], u = level(a), v = level(b), t = u / (u - v || 1)
      return u >= 0 === v >= 0 ? [] : [{ p: [a.p[0] + (b.p[0] - a.p[0]) * t, a.p[1] + (b.p[1] - a.p[1]) * t] as Pt, down: u >= 0 }]
    })
    if (ends.length !== 2) return
    const [l, r] = ends[0].down ? [ends[0].p, ends[1].p] : [ends[1].p, ends[0].p], y = (p: Pt, lift: number): V3 => [p[0], city.ground.heightAt(...p) + lift, p[1]]
    base.quad(y(l, y0), y(r, y0), y(r, y1), y(l, y1), KERB, LAYER.granite)
  }
  lay(base, keep(keep(square, (c) => c.road), (c) => 0.16 - c.road), PAVEMENT + 0.004, KERB, LAYER.granite)
  const paved = keep(keep(square, (c) => c.road - 0.16), (c) => WALKWAY - c.road)
  lay(base, keep(paved, (c) => WALKWAY + 0.3 - c.brick), PAVEMENT, BRICK, LAYER.brickPaving)
  lay(base, keep(paved, (c) => c.brick - WALKWAY - 0.3), PAVEMENT, SLAB, LAYER.slabs)
  // The bend takes a bite out of the paving, which becomes road.
  lay(top, keep(keep(square, (c) => -c.road), (c) => c.sharp + 0.4), ROAD - 0.002, TAR, LAYER.asphalt)
  wall((c) => c.road, ROAD - 0.05, PAVEMENT)
  wall((c) => WALKWAY - c.road, -0.05, PAVEMENT)
}

/** Raised pavements with a granite kerb on both sides. Stretches near another road are left to `corner`. */
function pavements(m: Mesher, city: City, s: Street, field: (p: Pt) => Gap, corners: Set<string>) {
  const pts = resample(s.line, 2.5), half = s.width / 2, kerb = 0.16
  const brick = isBrick(s.name)
  for (const side of [-1, 1]) {
    const at = (i: number, out: number, lift: number): V3 => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], len = distance(a, b) || 1
      const x = pts[i][0] - ((b[1] - a[1]) / len) * out * side, z = pts[i][1] + ((b[0] - a[0]) / len) * out * side
      return [x, city.ground.heightAt(x, z) + lift, z]
    }
    for (let i = 0; i + 1 < pts.length; i++) {
      const beside = [at(i, half + 0.3, 0), at(i + 1, half + 0.3, 0)].map((p) => field([p[0], p[2]]))
      const near = beside.map((g) => g.second < REACH)
      // The same street is sometimes mapped as two lanes side by side: no kerb between those.
      const lanes = beside.some((g) => g.sharp < 0.2)
      // The narrow strip between two halves of one road has paving of its own.
      const [across, there] = [at(i, half + 3, 0), at(i + 1, half + 3, 0)].map((p) => field([p[0], p[2]]).sharp)
      if (s.oneway && (s.name === 'Adderley Street' || s.name === 'Beach Road') && across < 2 && there < 2) continue
      if (near[0] || near[1] || lanes) {
        const around = [at(i, half - 1, 0), at(i, half + WALKWAY + 1, 0), at(i + 1, half - 1, 0), at(i + 1, half + WALKWAY + 1, 0)]
        for (let x = Math.floor(Math.min(...around.map((p) => p[0])) / CELL); x <= Math.max(...around.map((p) => p[0])) / CELL; x++)
          for (let z = Math.floor(Math.min(...around.map((p) => p[2])) / CELL); z <= Math.max(...around.map((p) => p[2])) / CELL; z++) corners.add(`${x},${z}`)
      }
      if (lanes || (near[0] && near[1])) continue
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

const AREA = 250, MALL = 'Saint George\'s Mall'

export function buildStreets(city: City, lawn: Rgb = WHITE) {
  const areas = new Map<string, { base: Mesher; top: Mesher; paint: Mesher }>()
  const areaAt = ([x, z]: Pt) => {
    const key = `${Math.floor(x / AREA)},${Math.floor(z / AREA)}`
    const area = areas.get(key) ?? { base: new Mesher(), top: new Mesher(), paint: new Mesher() }
    areas.set(key, area)
    return area
  }
  for (const s of city.props.greens.map(unpackRing)) drape(areaAt(s[0]).base, city, s, 0.2, lawn, LAYER.grass)
  const squares = city.props.squares.map(unpackRing), middle = (r: Pt[]): Pt => [r.reduce((a, p) => a + p[0], 0) / r.length, r.reduce((a, p) => a + p[1], 0) / r.length]
  const malls = city.streets.filter((s) => s.name === MALL && s.kind === 'foot')
  // The lower half of St George's Mall is mapped as squares, but it is brick like the rest.
  for (const s of squares) {
    const brick = malls.some((w) => resample(w.line, 4).some((p) => inside(p, s)))
    drape(areaAt(s[0]).base, city, s, 0.2, brick ? BRICK : WHITE, brick ? LAYER.brickPaving : LAYER.cobble)
  }
  for (const { k, l, r } of city.props.paved) {
    const left = unpackRing(l), right = unpackRing(r), { base, top } = areaAt(left[left.length >> 1])
    band(k === 'median' ? top : base, city, left, right, k)
    if (k === 'mall') mallPattern(top, city, left, right)
  }
  const capped = new Set<string>()
  const wheeled = city.streets.filter((s) => s.kind !== 'foot')
  const field = kerbField(wheeled), drivenOn = kerbField(city.streets.filter((s) => s.kind === 'road')), corners = new Set<string>()
  for (const s of city.streets) {
    const { base, top, paint } = areaAt(s.line[Math.floor(s.line.length / 2)])
    const half = s.width / 2
    // A footway through a cobbled square is cobbled too.
    const centre = s.line.reduce((a, p) => [a[0] + p[0] / s.line.length, a[1] + p[1] / s.line.length], [0, 0])
    const deep = (r: Pt[]) => inside([centre[0] * 1.2 - middle(r)[0] * 0.2, centre[1] * 1.2 - middle(r)[1] * 0.2], r)
    if (s.kind === 'foot' && (s.name === MALL || squares.some(deep))) continue
    if (s.kind === 'foot') {
      for (const part of offRoad(s.line, drivenOn)) ribbon(base, city, part, half, PAVEMENT + 0.02, BRICK, LAYER.brickPaving)
      continue
    }
    if (s.kind === 'road') pavements(base, city, s, field, corners)
    // Laid a hair lower, so tar wins where the two meet.
    const stones = isCobbled(s), lift = stones ? ROAD - 0.006 : ROAD, colour = stones ? STONES : TAR, layer = stones ? LAYER.cobble : LAYER.asphalt
    ribbon(top, city, s.line, half, lift, colour, layer)
    for (const e of [s.line[0], s.line[s.line.length - 1]]) {
      const key = `${e.map(Math.round)},${s.width}`
      if (!capped.has(key)) cap(top, city, e, half, lift, colour, layer)
      capped.add(key)
    }
    if (s.kind === 'road' && !stones && s.name !== 'Chiappini Street') markings(paint, city, s)
  }
  junctionPaint(city, (p) => areaAt(p).paint)
  for (const key of corners) {
    const [x, z] = key.split(',').map((v) => Number(v) * CELL), { base, top } = areaAt([x, z])
    corner(base, top, city, [x, z], field)
  }
  const built = (part: 'base' | 'top' | 'paint') => [...areas.values()].map((a) => a[part]).filter((m) => !m.empty).map((m) => m.build())
  return { base: built('base'), top: built('top'), paint: built('paint') }
}
