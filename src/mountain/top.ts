/** Everything built at the top: paths edged with stones, dry-stone walls, rails, benches, telescopes, the cable station, the café and the shop. */
import { footings, trunk } from '../city/footing'
import type { Solid } from '../city/collider'
import { roof, seeded } from '../city/buildings'
import { tube } from '../city/loft'
import { Mesher, hex, shade } from '../city/mesher'
import type { Rgb, V3 } from '../city/mesher'
import { walkLine } from '../city/props'
import { PAVEMENT } from '../city/streets'
import { LAYER } from '../city/surfaces'
import { distance, inside, nearestOnSegment, signedArea, simplify } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import type { Mountain, Top } from './load'
import { TOP_STATION } from './cable'
import { cafeFront } from './cafe'
import { boulder, rubble } from './stone'

const DARK = hex(0x8f887c), PALE = hex(0xa79f92), STEEL = hex(0x24272a), RED = hex(0x6d2a22), LEAD = hex(0x6b7074), PATH = hex(0x9a8c78), PLATE = hex(0xd8d6cf), TIN = hex(0x5f6a60)
const WHITE: Rgb = [0.5, 0.5, 0.5]
const TILE = 64
type Tile = { road: Mesher; city: Mesher; stone: Mesher }
export const go = (p: Pt, d: Pt, by: number): Pt => [p[0] + d[0] * by, p[1] + d[1] * by]
export const left = ([x, z]: Pt): Pt => [z, -x]
export const dirOf = (a: Pt, b: Pt): Pt => { const l = distance(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }
/** Points no more than `gap` apart. */
export function finely(line: Pt[], gap: number): Pt[] {
  const out: Pt[] = [line[0]]
  for (let i = 1; i < line.length; i++) { const l = distance(line[i - 1], line[i]), n = Math.max(1, Math.ceil(l / gap)); for (let k = 1; k <= n; k++) out.push([line[i - 1][0] + ((line[i][0] - line[i - 1][0]) * k) / n, line[i - 1][1] + ((line[i][1] - line[i - 1][1]) * k) / n]) }
  return out
}
export const gapTo = (p: Pt, line: Pt[]) => { let d = Infinity; for (let i = 1; i < line.length; i++) d = Math.min(d, distance(p, nearestOnSegment(p, line[i - 1], line[i]))); return line.length === 1 ? distance(p, line[0]) : d }
const pairs = (list: number[]) => Array.from({ length: list.length / 2 }, (_, i): Pt => [list[i * 2] / 10, list[i * 2 + 1] / 10])
export const middle = (r: Pt[]): Pt => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length]

/** The bench people sit on to watch the sun go down: at the edge, facing the sea. */
export function sunsetBench(top: Top): { at: Pt; face: Pt } {
  const at = pairs(top.file.benches).reduce((a, b) => (distance(a, [-1462, 3896]) < distance(b, [-1462, 3896]) ? a : b))
  return { at, face: [-0.93, 0.37] }
}

export function buildTop({ city, top }: Pick<Mountain, 'city' | 'top'>, phone: boolean) {
  const { heightAt } = city.ground, y = (p: Pt) => heightAt(...p) + PAVEMENT, r = seeded(19, 67), extra: Solid[] = []
  const tiles = new Map<string, Tile>(), at = (p: Pt) => { const key = `${Math.floor(p[0] / TILE)},${Math.floor(p[1] / TILE)}`, had = tiles.get(key) ?? { road: new Mesher(), city: new Mesher(true), stone: new Mesher(true) }; tiles.set(key, had); return had }
  const ways = top.ways.filter((w) => w.up), onWay = (p: Pt, spare: number) => ways.some((w) => gapTo(p, w.line) < w.wide / 2 + spare), rings = [top.rings.station, top.rings.cafe, top.rings.shop, top.rings.toilets], indoors = (p: Pt) => rings.some((q) => inside(p, q))
  const near = (p: Pt, far: number) => ways.some((w) => gapTo(p, w.line) < far)

  // --- Paths --------------------------------------------------------------
  for (const w of ways) {
    if (w.kind === 'wild') continue
    const line = finely(w.line, w.kind === 'steps' ? 0.42 : 1.1), side = line.map((_, i) => left(dirOf(line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)])))
    const edge = (i: number, by: number, up = 0.012): V3 => { const p = go(line[i], side[i], by); return [p[0], y(p) + up, p[1]] }
    for (let i = 1; i < line.length; i++) {
      const { road: m, stone } = at(line[i]), h = w.wide / 2
      if (w.kind === 'steps') {
        // Each tread is one long stone.
        const c = go(line[i - 1], dirOf(line[i - 1], line[i]), 0.21)
        boulder(stone, [c[0], y(c) - 0.09, c[1]], [h * 1.02, 0.13, 0.24], Math.atan2(side[i][1], side[i][0]), r, shade(WHITE, 0.95))
        continue
      }
      const v = ([[i - 1, -h], [i, -h], [i, h], [i - 1, h]] as const).map(([k, by]) => { const q = edge(k, by); return m.vertex(q, [0, 1, 0], shade(PATH, 0.92 + 0.12 * Math.sin(k * 0.7)), q[0] * 1.4, q[2] * 1.4, LAYER.asphalt) })
      const a = [line[i - 1], line[i]].map((p) => p), turned = signedArea([go(a[0], side[i - 1], -h), go(a[1], side[i], -h), go(a[1], side[i], h)]) < 0
      if (turned) { m.tri(v[0], v[1], v[2]); m.tri(v[0], v[2], v[3]) } else { m.tri(v[0], v[2], v[1]); m.tri(v[0], v[3], v[2]) }
    }
    if (w.kind === 'path') for (const s of [-1, 1]) walkLine(w.line, phone ? 0.95 : 0.55, (p, d) => {
      const q = go(p, left(d), s * (w.wide / 2 + 0.06))
      if (ways.some((o) => o !== w && gapTo(q, o.line) < o.wide / 2) || indoors(q)) return
      stoneAt(at(q).stone, q, d, [(phone ? 0.86 : 0.48) + r() * 0.1, 0.1 + r() * 0.07, 0.2 + r() * 0.08])
    })
  }
  /** One stone, a little crooked. */
  function stoneAt(m: Mesher, p: Pt, d: Pt, size: V3, up = 0) {
    rubble(m, [p[0], y(p) - (up ? 0 : 0.05) + up, p[1]], Math.atan2(d[1], d[0]) + (r() - 0.5) * 0.16, size, r, shade(WHITE, 0.66 + r() * 0.5), phone)
  }

  // --- Walls and rails ----------------------------------------------------
  // Dry stone: flat ones and fat ones as they came to hand, long ones on top, and dark between them.
  for (const wall of top.walls) for (let i = 1; i < wall.length; i++) {
    const a = wall[i - 1], b = wall[i], d = dirOf(a, b), n = left(d), l = distance(a, b), mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], m = at(mid).stone
    m.box([mid[0], y(mid) - 0.1, mid[1]], d, [l, 0.56, 0.24], shade(WHITE, 0.22), 'fb')
    for (let s = 0; s < l;) {
      // A stretch of wall is one tall stone, or two or three on top of each other.
      const wide = 0.34 + r() * 0.4, c = go(a, d, Math.min(l - 0.1, s + wide / 2)), beds = r() < 0.18 ? [1] : r() < 0.5 ? [0.4 + r() * 0.2] : [0.3 + r() * 0.08, 0.64 + r() * 0.08]
      const steps = [0, ...beds.filter((k) => k < 1), 1], tall = 0.44 + r() * 0.05
      for (let k = 1; k < steps.length; k++) {
        const low = steps[k - 1] * tall, high = (steps[k] - steps[k - 1]) * tall, split = wide > 0.5 && high < 0.2 && r() < 0.6
        for (const o of split ? [-0.25, 0.25] : [0]) stoneAt(m, go(go(c, d, o * wide), n, (r() - 0.5) * 0.07), d, [(split ? wide / 2 : wide) * 1.02, high * 1.03, 0.36 + r() * 0.12], low - (k > 1 ? 0 : 0.06) + 0.001)
      }
      s += wide
    }
    for (let s = -0.1; s < l;) { const long = 0.38 + r() * 0.42, p = go(go(a, d, Math.min(l, s + long / 2)), n, (r() - 0.5) * 0.06); stoneAt(m, p, d, [long, 0.12 + r() * 0.1, 0.42 + r() * 0.14], 0.46); s += long }
    at(mid).city.block([mid[0], y(mid), mid[1]], d, l, 0.4, 0.62)
  }
  const rail = (line: Pt[]) => {
    const pts = finely(line, 1.6)
    pts.forEach((p, i) => {
      const { city: m } = at(p), h = y(p)
      m.box([p[0], h - 0.1, p[1]], [1, 0], [0.05, 1.18, 0.05], STEEL, 'fblrt', LAYER.metal)
      if (!i) return
      const q = pts[i - 1], g = y(q)
      for (const [up, w] of [[1.06, 0.03], [0.74, 0.016], [0.46, 0.016], [0.2, 0.016]]) tube(m, [[q[0], g + up, q[1], w, w], [p[0], h + up, p[1], w, w]], STEEL, LAYER.metal, 5)
      m.block([(p[0] + q[0]) / 2, Math.min(h, g), (p[1] + q[1]) / 2], dirOf(q, p), distance(p, q), 0.08, 1.1)
    })
  }
  top.fences.forEach(rail)

  // --- Benches, telescopes, boards, bins ------------------------------------
  const facing = (p: Pt): Pt => { let best: Pt = [0, -1], d = Infinity; for (let i = 1; i < top.rim.length; i++) { const q = nearestOnSegment(p, top.rim[i - 1], top.rim[i]), g = distance(p, q); if (g < d) { d = g; best = dirOf(p, q) } } return best }
  const sun = sunsetBench(top)
  const benches = pairs(top.file.benches).map((p) => ({ at: p, face: distance(p, sun.at) < 0.1 ? sun.face : facing(p) }))
  for (const { at: p, face } of benches) {
    const { city: m } = at(p), h = y(p), u = left(face)
    for (const s of [-0.72, 0.72]) { const c = go(p, u, s); m.box([c[0], h, c[1]], u, [0.06, 0.43, 0.42], STEEL, 'fblrt', LAYER.metal); const b = go(c, face, -0.24); m.box([b[0], h, b[1]], u, [0.06, 0.86, 0.05], STEEL, 'fblrt', LAYER.metal) }
    for (let k = 0; k < 4; k++) { const c = go(p, face, 0.18 - k * 0.12); m.box([c[0], h + 0.43, c[1]], u, [1.8, 0.035, 0.1], shade(RED, 0.9 + 0.2 * r()), 'fblrtu', LAYER.planks) }
    for (let k = 0; k < 3; k++) { const c = go(p, face, -0.215 - k * 0.012); m.box([c[0], h + 0.54 + k * 0.12, c[1]], u, [1.8, 0.09, 0.03], shade(RED, 0.9 + 0.2 * r()), 'fblrtu', LAYER.planks) }
  }
  const scopes: { at: Pt; face: Pt }[] = []
  for (const p of pairs(top.file.views)) {
    const face = facing(p), spot = go(p, face, 0.6)
    if (gapTo(spot, top.rim) < 0.9 || !near(spot, 8) || indoors(spot)) continue
    scopes.push({ at: p, face })
    const { city: m } = at(spot), h = y(spot)
    m.column([spot[0], h, spot[1]], 0.16, 0.09, 0.1, STEEL, 10, true, LAYER.metal)
    m.column([spot[0], h, spot[1]], 0.055, 0.05, 1.28, STEEL, 10, false, LAYER.metal)
    const a = go(spot, face, -0.24), b = go(spot, face, 0.34)
    for (const s of [-0.075, 0.075]) { const p1 = go(a, left(face), s), p2 = go(b, left(face), s); tube(m, [[p1[0], h + 1.42, p1[1], 0.05, 0.05], [p2[0], h + 1.4, p2[1], 0.085, 0.085], [p2[0] + face[0] * 0.01, h + 1.4, p2[1] + face[1] * 0.01, 0.001, 0.001]], TIN, LAYER.metal, 10) }
    m.box([spot[0], h + 1.24, spot[1]], face, [0.2, 0.12, 0.2], TIN, 'fblrtu', LAYER.metal)
  }
  for (const p of pairs(top.file.boards)) {
    if (!near(p, 5) || indoors(p) || onWay(p, 0)) continue
    const { city: m } = at(p), h = y(p), face = facing(p), u = left(face)
    for (const s of [-0.42, 0.42]) { const c = go(p, u, s); m.box([c[0], h, c[1]], u, [0.07, 0.86, 0.07], STEEL, 'fblrt', LAYER.metal) }
    // A slanted plate to read while looking out.
    const e = (s: number, t: number, up: number): V3 => { const c = go(go(p, u, s), face, t); return [c[0], h + up, c[1]] }
    m.quad(e(-0.55, -0.26, 0.82), e(0.55, -0.26, 0.82), e(0.55, 0.26, 1.06), e(-0.55, 0.26, 1.06), PLATE, LAYER.gloss)
    m.quad(e(0.55, -0.26, 0.8), e(-0.55, -0.26, 0.8), e(-0.55, 0.26, 1.04), e(0.55, 0.26, 1.04), STEEL)
    for (let k = 0; k < 3; k++) m.quad(e(-0.48 + k * 0.33, -0.2, 0.853), e(-0.22 + k * 0.33, -0.2, 0.853), e(-0.22 + k * 0.33, 0.2, 1.037), e(-0.48 + k * 0.33, 0.2, 1.037), [hex(0x6f8fa0), hex(0x7d8a5a), hex(0xa9805c)][k])
  }
  for (const p of pairs(top.file.bins)) if (!onWay(p, 0) && !indoors(p)) at(p).stone.box([p[0], y(p) - 0.05, p[1]], [1, 0], [0.55, 1, 0.55], shade(WHITE, 0.8))

  // --- Boulders -------------------------------------------------------------
  const rocks: { at: Pt; size: number; high: number }[] = [], lie = (p: Pt, size: number, high: number) => {
    if (onWay(p, size * 0.92 + 0.25) || indoors(p) || benches.some((b) => distance(b.at, p) < size + 1.5) || scopes.some((b) => distance(b.at, p) < size + 1.6) || rocks.some((o) => distance(o.at, p) < (o.size + size) * 0.62) || rings.some((q) => gapTo(p, q) < size + 0.8)) return
    rocks.push({ at: p, size, high })
    boulder(at(p).stone, [p[0], heightAt(...p) + PAVEMENT - high * 0.15, p[1]], [size, high, size * (0.62 + r() * 0.3)], r() * 3.1, r, shade(WHITE, 0.85 + r() * 0.35), size > 0.8 && !phone)
    if (high > 0.42) extra.push({ ring: trunk([p[0], 0, p[1]], size * 0.78).ring, top: 1e4, lid: heightAt(...p) + PAVEMENT + high * 0.8 })
  }
  for (const ring of top.rock) {
    const area = Math.abs(signedArea(ring)), c = middle(ring), xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1])
    if (!near(c, 55)) continue
    for (let k = Math.min(26, 2 + area / 9); k > 0; k--) { const p: Pt = [Math.min(...xs) + r() * (Math.max(...xs) - Math.min(...xs)), Math.min(...zs) + r() * (Math.max(...zs) - Math.min(...zs))]; if (inside(p, ring)) { const s = 0.35 + r() ** 2 * 1.5; lie(p, s, s * (0.35 + r() * 0.35)) } }
  }
  // The rim is broken into blocks, with the odd one that stands up above the rest.
  walkLine(top.rim, 1.7, (p, d) => { if (near(p, 45)) { const s = 0.6 + r() * 1.2, q = go(p, left(d), -(0.6 + r() * 1.6)), high = s * (0.3 + r() * 0.4), sunk = go(p, left(d), s * 0.5); lie(q, s, high); if (r() > 0.4) boulder(at(p).stone, [sunk[0], heightAt(...sunk) - 0.35, sunk[1]], [s * 1.3, s * 0.8, s], r() * 3, r, shade(WHITE, 0.9 + r() * 0.2), !phone) } })

  buildings(top, at, y)
  const all = [...tiles.values()]
  return {
    benches, scopes, rocks,
    tiles: all.map((t) => ({ road: t.road.empty ? null : t.road.build(), city: t.city.empty ? null : t.city.build(), stone: t.stone.empty ? null : t.stone.build() })),
    footings: [...footings(all.flatMap((t) => [...t.city.blocks, ...t.stone.blocks]), heightAt, city.walls), ...extra],
  }
}

/** Walls round an outline with a row of windows in the longer ones. */
export function shell(m: Mesher, ring: Pt[], from: number, to: number, colour: Rgb, layer: number, glass: { low: number; high: number; every: number; wide: number } | null, skip: (a: Pt, b: Pt) => boolean = () => false) {
  const loop = signedArea(ring) < 0 ? ring : [...ring].reverse()
  loop.forEach((b, i) => {
    const a = loop[(i + 1) % loop.length], l = distance(a, b), d = dirOf(a, b), n = left(d)
    if (skip(a, b) || l < 0.05) return
    const wall = (s0: number, s1: number, y0: number, y1: number, c = colour, k = layer, off = 0) => { const p = go(go(a, d, s0), n, off), q = go(go(a, d, s1), n, off); m.quad([q[0], y0, q[1]], [p[0], y0, p[1]], [p[0], y1, p[1]], [q[0], y1, q[1]], c, k, [s0, y0, s1, y1]) }
    if (!glass || l < glass.wide + 1) return wall(0, l, from, to)
    const count = Math.floor((l - 0.6) / glass.every), room = l / count
    wall(0, l, from, glass.low); wall(0, l, glass.high, to)
    for (let k = 0; k < count; k++) {
      const s0 = k * room, w0 = s0 + (room - glass.wide) / 2, w1 = w0 + glass.wide
      wall(s0, w0, glass.low, glass.high); wall(w1, s0 + room, glass.low, glass.high)
      wall(w0, w1, glass.low, glass.high, hex(0x20282c), LAYER.shopGlass, -0.14)
      for (const s of [w0, w1 - 0.06, (w0 + w1) / 2 - 0.03]) wall(s, s + 0.06, glass.low, glass.high, STEEL, LAYER.metal, -0.1)
      // The sill and the sides of the hole.
      const c = go(go(a, d, (w0 + w1) / 2), n, 0.02); m.box([c[0], glass.low - 0.09, c[1]], d, [glass.wide + 0.16, 0.1, 0.32], PALE, 'fblrt', LAYER.concrete)
    }
  })
}
/** The outline moved outwards. */
export function wider(ring: Pt[], by: number): Pt[] {
  const s = signedArea(ring) > 0 ? 1 : -1, n = ring.length
  return ring.map((p, i) => { const a = left(dirOf(ring[(i + n - 1) % n], p)), b = left(dirOf(p, ring[(i + 1) % n])), k = 1 + a[0] * b[0] + a[1] * b[1], m = Math.min(1.6, 2 / Math.max(0.5, k)); return go(p, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], -s * by * m * -1) })
}
/** A low roof: it climbs a little from wide eaves and is flat in the middle. */
export function lowRoof(m: Mesher, ring: Pt[], eave: number, over: number, inset: number, rise: number, colour: Rgb) {
  const sign = area(wider(ring, 1)) > area(ring) ? 1 : -1, out = wider(ring, over * sign), up = wider(ring, -inset * sign), n = ring.length, turn = signedArea(ring) < 0
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, [a, b] = turn ? [j, i] : [i, j]
    m.quad([out[b][0], eave, out[b][1]], [out[a][0], eave, out[a][1]], [up[a][0], eave + rise, up[a][1]], [up[b][0], eave + rise, up[b][1]], colour, LAYER.slates)
    m.quad([out[b][0], eave - 0.2, out[b][1]], [out[a][0], eave - 0.2, out[a][1]], [out[a][0], eave, out[a][1]], [out[b][0], eave, out[b][1]], STEEL)
    m.quad([out[a][0], eave - 0.2, out[a][1]], [out[b][0], eave - 0.2, out[b][1]], [ring[b][0], eave - 0.2, ring[b][1]], [ring[a][0], eave - 0.2, ring[a][1]], hex(0x4c4238), LAYER.planks)
  }
  roof(m, up, eave + rise, colour, LAYER.slates)
}
export const area = (r: Pt[]) => Math.abs(signedArea(r))

function buildings(top: Top, at: (p: Pt) => Tile, y: (p: Pt) => number) {
  const [station, cafe, shop, toilets] = [top.rings.station, top.rings.cafe, top.rings.shop, top.rings.toilets].map((r) => simplify(r, 0.7)), low = (ring: Pt[]) => Math.min(...ring.map(y))
  // --- The upper station: dark stone, hard corners, open to the north where the cars come in.
  {
    const m = at(middle(station)).city, floor = TOP_STATION[1] - 7.9, lid = floor + 10.6, foot = low(station) - 6
    const north = (a: Pt, b: Pt) => a[1] < 3822.5 && b[1] < 3822.5
    shell(m, station, foot, lid, DARK, LAYER.sandstone, { low: floor + 5.4, high: floor + 7.7, every: 3.3, wide: 2.3 }, north)
    // North side: a stone frame round the dark landing.
    for (const [x0, x1, y0, y1] of [[-1463.3, -1462.2, foot, lid], [-1448.3, -1447.2, foot, lid], [-1463.3, -1447.2, floor + 8.1, lid], [-1463.3, -1447.2, foot, floor]]) m.box([(x0 + x1) / 2, y0, 3821.7], [1, 0], [x1 - x0, y1 - y0, 0.7], DARK, 'fblrtu', LAYER.sandstone)
    const inner = wider(station, -0.5 * (area(wider(station, 1)) > area(station) ? 1 : -1)), night = hex(0x34302b)
    const turn = signedArea(inner) < 0 ? inner : [...inner].reverse()
    turn.forEach((a, i) => { const b = turn[(i + 1) % turn.length]; if (!north(a, b)) m.quad([b[0], floor, b[1]], [a[0], floor, a[1]], [a[0], floor + 8.1, a[1]], [b[0], floor + 8.1, b[1]], night, LAYER.concrete) })
    roof(m, inner, floor + 0.02, hex(0x7d776c), LAYER.concrete)
    m.quad([-1463, floor + 8.1, 3843], [-1463, floor + 8.1, 3822], [-1447.5, floor + 8.1, 3822], [-1447.5, floor + 8.1, 3843], night, LAYER.concrete)
    for (const x of [-1461, -1455.2, -1449.4]) m.box([x, floor + 7.7, 3826], [1, 0], [2.4, 0.12, 0.2], hex(0xfff0d0), 'fblru', LAYER.glow)
    // The landing sticks out over the drop, with a gap for each car.
    m.box([-1455.25, floor - 0.35, 3818.4], [1, 0], [2.5, 0.37, 6], hex(0x77726a), 'fblrtu', LAYER.concrete)
    for (const x of [-1463, -1447.5]) m.box([x, floor - 0.35, 3818.4], [1, 0], [1.2, 0.37, 6], hex(0x77726a), 'fblrtu', LAYER.concrete)
    // Flat roof with a parapet, plant room, dishes and masts.
    roof(m, station, lid - 0.3, hex(0x55524c), LAYER.bitumen)
    station.forEach((a, i) => { const b = station[(i + 1) % station.length], d = dirOf(a, b); m.box([(a[0] + b[0]) / 2, lid - 0.3, (a[1] + b[1]) / 2], d, [distance(a, b) + 0.5, 0.75, 0.5], PALE, 'fblrtu', LAYER.concrete) })
    m.box([-1455.4, lid - 0.3, 3833], [0, 1], [9, 3.1, 8.5], shade(DARK, 0.92), 'fblrt', LAYER.sandstone)
    m.box([-1455.4, lid + 2.8, 3833], [0, 1], [9.6, 0.25, 9.1], LEAD, 'fblrtu', LAYER.concrete)
    for (const [x, z, h] of [[-1451.6, 3842, 6.5], [-1458.6, 3840.5, 9], [-1461, 3826, 5]]) { m.column([x, lid - 0.3, z], 0.05, 0.03, h, LEAD, 6, false, LAYER.metal); for (let k = 1; k < 4; k++) m.box([x, lid + h - 0.8 * k, z], [k % 2, 1 - (k % 2)], [1.1 - k * 0.2, 0.03, 0.03], LEAD, 'fblrtu', LAYER.metal) }
    // The way out, on the south side: a glazed door under a canopy.
    const door: Pt = [-1450.8, 3847.15], g = y([-1450.8, 3849])
    m.box([door[0], g, door[1] + 0.05], [1, 0], [2.5, 2.6, 0.16], hex(0x232a2d), 'fblrt', LAYER.glass)
    for (const s of [-1.25, 0, 1.25]) m.box([door[0] + s, g, door[1] + 0.12], [1, 0], [0.09, 2.6, 0.14], STEEL, 'fblrt', LAYER.metal)
    m.box([door[0], g + 2.65, door[1] + 0.9], [1, 0], [3.8, 0.22, 2.4], hex(0x4c4a45), 'fblrtu', LAYER.concrete)
    m.box([door[0], g + 2.52, door[1] + 0.7], [1, 0], [1.6, 0.1, 0.3], hex(0xfff0d0), 'fblru', LAYER.glow)
  }
  // --- The café: rough stone under a low slate roof, with glass towards the view.
  {
    const m = at(middle(cafe)).city, base = low(cafe) - 0.6, eave = Math.max(...cafe.map(y)) + 3.1, ends = [top.cafe.edge.a, top.cafe.edge.b]
    shell(m, cafe, base, eave, PALE, LAYER.sandstone, { low: eave - 2.35, high: eave - 0.55, every: 2.6, wide: 1.9 }, (a, b) => ends.every((e) => Math.min(distance(a, e), distance(b, e)) < 0.01))
    cafeFront(m, top.cafe, base, eave, PALE)
    lowRoof(m, cafe, eave, 0.7, 2.1, 1.35, hex(0x6a665f))
    for (const [x, z] of [[-1423, 3908.5], [-1411.5, 3932]]) { m.box([x, eave, z], [1, 0], [1.5, 3.4, 1.1], DARK, 'fblrt', LAYER.sandstone); m.box([x, eave + 3.4, z], [1, 0], [1.75, 0.18, 1.35], PALE, 'fblrtu', LAYER.concrete) }
    // Tables outside on the terrace.
    for (const [x, z] of [[-1436.4, 3926.8], [-1433.6, 3929], [-1431.8, 3932.4], [-1429.8, 3936.2], [-1437.4, 3930.8], [-1428.6, 3896.6], [-1417.4, 3898.6]] as Pt[]) {
      const p: Pt = [x, z], c = at(p).city, h = y(p)
      c.column([x, h, z], 0.05, 0.05, 0.72, STEEL, 6, false, LAYER.metal); c.box([x, h + 0.72, z], [0.8, 0.6], [1.5, 0.05, 0.75], hex(0x8a6a4b), 'fblrtu', LAYER.planks)
      for (const s of [-1, 1]) { const b: Pt = [x - 0.6 * s * 0.68, z + 0.8 * s * 0.68]; c.box([b[0], y(b) + 0.4, b[1]], [0.8, 0.6], [1.5, 0.05, 0.28], hex(0x7c5d42), 'fblrtu', LAYER.planks); c.box([b[0], y(b), b[1]], [0.8, 0.6], [1.1, 0.4, 0.06], STEEL, 'fblr', LAYER.metal) }
    }
  }
  for (const [ring, high, roofed] of [[shop, 3.3, hex(0x6a665f)], [toilets, 2.7, hex(0x625e58)]] as [Pt[], number, Rgb][]) {
    const m = at(middle(ring)).city, eave = Math.max(...ring.map(y)) + high
    shell(m, ring, low(ring) - 0.6, eave, PALE, LAYER.sandstone, high > 3 ? { low: eave - 2.3, high: eave - 0.7, every: 3, wide: 1.9 } : { low: eave - 0.95, high: eave - 0.4, every: 1.9, wide: 0.9 })
    lowRoof(m, ring, eave, 0.6, 1.9, 1.2, roofed)
  }
}
