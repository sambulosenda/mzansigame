/** The promenade itself: paving, sea wall, steps, pools, kiosks, trees and the barriers at its ends. */
import { unpackRing } from '../shared/format'
import { distance, inside, nearestOnSegment, signedArea } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { hipRoof, seeded } from '../city/buildings'
import type { Solid } from '../city/collider'
import { footings, trunk } from '../city/footing'
import { Face, edgeOf } from '../city/kit'
import { tube } from '../city/loft'
import { Mesher, hex, shade } from '../city/mesher'
import type { Rgb, V3 } from '../city/mesher'
import { TRUNK, card, walkLine } from '../city/props'
import { PAVEMENT, drape } from '../city/streets'
import { LAYER } from '../city/surfaces'
import { LANDING, RISE, TREAD, WALL_WIDE, WIDE } from './load'
import type { SeaPoint } from './load'

const STONE = hex(0xc3b7a3), COPING = hex(0xd9d3c6), POST = hex(0xb9b2a5), STEEL = hex(0x9aa1a3), PAVER = hex(0x8f908f), SLAB = hex(0xa8a199), WHITE = hex(0xf6f4ee), TAR = hex(0x6b6a69), RED = hex(0x7a5a4e)
const go = (p: Pt, d: Pt, by: number): Pt => [p[0] + d[0] * by, p[1] + d[1] * by]
const mid = (r: Pt[]): Pt => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length]
const left = ([x, z]: Pt): Pt => [z, -x]
const TILE = 200

export function buildPromenade({ city, land, shore }: SeaPoint) {
  const { file, wall, promenade, zone, landRing, stairs, pieces } = shore, { ground } = land
  const tiles = new Map<string, { flat: Mesher; top: Mesher; solid: Mesher; leaves: Mesher }>()
  const at = ([x, z]: Pt) => {
    const key = `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`, had = tiles.get(key) ?? { flat: new Mesher(), top: new Mesher(), solid: new Mesher(true), leaves: new Mesher() }
    tiles.set(key, had)
    return had
  }
  const water = new Mesher(), extra: Solid[] = [], y = (p: Pt) => ground.heightAt(...p) + PAVEMENT
  const base = new Mesher()
  drape(base, land, landRing, 0, SLAB, LAYER.slabs)

  // --- Paving -----------------------------------------------------------
  const out = unpackRing(file.out) as Pt[], greens = city.props.greens.map(unpackRing), lots = file.lots.map(unpackRing), huts = file.huts.map(unpackRing), terrace = unpackRing(file.terrace), pools = file.pools.map(unpackRing)
  const beside = out.map((p, i): Pt => { const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)], l = distance(a, b) || 1; return go(p, left([(b[0] - a[0]) / l, (b[1] - a[1]) / l]), 7.5) })
  // Between the wall and Beach Road everything stands at pavement height.
  const near = (p: Pt) => p[0] > -3478 && p[0] < -2150
  drape(base, land, [...wall.filter(near), ...beside.filter(near).reverse()], PAVEMENT - 0.02, SLAB, LAYER.slabs)
  for (const lot of lots) drape(at(mid(lot)).top, land, lot, PAVEMENT + 0.015, TAR, LAYER.asphalt)
  /** The promenade: a wide band of grey pavers behind the wall. */
  const strip = (line: Pt[], from: number, to: number, lift: number, colour: Rgb, layer: number, fine = 1) => {
    const row = line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = distance(a, b) || 1, n = left([(b[0] - a[0]) / l, (b[1] - a[1]) / l]); return [go(p, n, from), go(p, n, to)] as const })
    for (let i = 1; i < row.length; i++) {
      const { top: m } = at(line[i]), v = [row[i - 1][0], row[i][0], row[i][1], row[i - 1][1]].map((p) => m.vertex([p[0], ground.heightAt(...p) + lift, p[1]], [0, 1, 0], colour, p[0] * fine, p[1] * fine, layer))
      m.tri(v[0], v[1], v[2])
      m.tri(v[0], v[2], v[3])
    }
  }
  const walk = resample(wall.filter(near), 8), beach = promenade[6]
  strip(walk, -8.4, -WALL_WIDE + 0.05, PAVEMENT + 0.03, PAVER, LAYER.slabs, 2.4)
  strip(walk, -8.6, -8.35, PAVEMENT + 0.035, COPING, LAYER.concrete)

  // The Pavilion's roof terrace is patterned in black and white, as seen from the air.
  drape(at(mid(terrace)).top, land, terrace, PAVEMENT + 0.02, hex(0xd8d4ca), LAYER.slabs)
  const xs = terrace.map((p) => p[0]), zs = terrace.map((p) => p[1]), AXIS: Pt = [0.77, -0.638], SIDE: Pt = [0.638, 0.77]
  for (let i = -60; i < 60; i++) for (let k = -60; k < 60; k++) {
    const c = go(go([(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2], AXIS, i * 2.2 + (k % 2 ? 1.1 : 0)), SIDE, k * 1.1), v = [go(c, AXIS, 1.08), go(c, SIDE, 1.08), go(c, AXIS, -1.08), go(c, SIDE, -1.08)]
    if ((i + (k >> 1)) % 3 === 0 || !v.every((p) => inside(p, terrace))) continue
    const { top: m } = at(c), q = v.map((p) => m.vertex([p[0], ground.heightAt(...p) + PAVEMENT + 0.035, p[1]], [0, 1, 0], hex(0x3d3c3c), p[0], p[1], LAYER.slabs))
    m.tri(q[0], q[2], q[1])
    m.tri(q[0], q[3], q[2])
  }
  // Round vents down the middle of it.
  for (let i = -5; i < 6; i++) {
    const c = go(mid(terrace), AXIS, i * 11)
    for (const t of [-3, 0, 3]) { const p = go(c, SIDE, t); if (inside(p, terrace) && Math.abs(i) % 2 === 0) { at(p).solid.column([p[0], y(p), p[1]], 0.75, 0.75, 0.55, WHITE, 14, true, LAYER.stucco); break } }
  }

  // --- Pools ------------------------------------------------------------
  {
    const all = pools.flat(), along = all.map((p) => p[0] * AXIS[0] + p[1] * AXIS[1]), over = all.map((p) => p[0] * SIDE[0] + p[1] * SIDE[1]), put = (a: number, s: number): Pt => [AXIS[0] * a + SIDE[0] * s, AXIS[1] * a + SIDE[1] * s]
    const [a0, a1, s0, s1] = [Math.min(...along) - 5, Math.max(...along) + 4, Math.min(...over) - 1.8, Math.max(...over) + 5], deck = [put(a0, s0), put(a1, s0), put(a1, s1), put(a0, s1)]
    const clip = deck, { solid } = at(mid(deck))
    drape(at(mid(deck)).top, land, clip, PAVEMENT + 0.04, RED, LAYER.brickPaving)
    for (const pool of pools) {
      drape(water, land, pool, PAVEMENT + 0.1, WHITE, LAYER.gloss)
      pool.forEach((a, i) => { const b = pool[(i + 1) % pool.length], l = distance(a, b), u: Pt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; if (l > 0.2) solid.box([(a[0] + b[0]) / 2, y(a), (a[1] + b[1]) / 2], u, [l + 0.5, 0.16, 0.5], WHITE, 'fblrt', LAYER.concrete) })
      // Dark lines on the floor of the big one.
      if (Math.abs(signedArea(pool)) > 900) for (let k = 1; k < 8; k++) { const mixed = (p: Pt, q: Pt, t: number): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], long = distance(pool[0], pool[1]) > distance(pool[1], pool[2]), [p, q] = long ? [mixed(pool[1], pool[2], k / 8), mixed(pool[0], pool[3], k / 8)] : [mixed(pool[0], pool[1], k / 8), mixed(pool[3], pool[2], k / 8)], l = distance(p, q); solid.box([(p[0] + q[0]) / 2, y(p) - 0.03, (p[1] + q[1]) / 2], [(q[0] - p[0]) / l, (q[1] - p[1]) / l], [l - 4, 0.1, 0.25], hex(0x1c5f86), 't', LAYER.gloss) }
    }
    // The pools are paid for at the gate, so there is a fence round them.
    extra.push({ ring: deck, top: 1e4 })
    deck.forEach((a, i) => fence(at(mid(deck)).solid, a, deck[(i + 1) % 4]))
  }
  function fence(m: Mesher, a: Pt, b: Pt) {
    const len = distance(a, b), u: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
    for (let s = 0; s <= len; s += 2.5) { const p = go(a, u, s); m.column([p[0], y(p), p[1]], 0.035, 0.035, 1.75, WHITE, 5, true, LAYER.metal) }
    for (let s = 0.25; s < len; s += 0.25) { const p = go(a, u, s); m.box([p[0], y(p) + 0.15, p[1]], u, [0.025, 1.5, 0.025], WHITE, 'fblr', LAYER.metal) }
    for (const h of [0.2, 1.55]) m.box([(a[0] + b[0]) / 2, y(a) + h, (a[1] + b[1]) / 2], u, [len, 0.05, 0.04], WHITE, 'fbtu', LAYER.metal)
  }

  // --- The sea wall -----------------------------------------------------
  let gone = 0
  for (const { a, b, u, out: n } of pieces) {
    if (!near(a) && !near(b)) continue
    const parts = Math.max(1, Math.round(distance(a, b) / 6)), long = distance(a, b) / parts
    for (let k = 0; k < parts; k++) {
      const p = go(a, u, k * long), q = go(p, u, long), { solid: m } = at(p), top = y(p), s0 = gone + k * long
      // The face to the sea, in courses of stone, darker where it stays wet.
      const face = (y0: number, y1: number, c: Rgb) => m.quad([q[0], y0, q[1]], [p[0], y0, p[1]], [p[0], y1, p[1]], [q[0], y1, q[1]], c, LAYER.sandstone, [-s0 - long, y0, -s0, y1])
      face(-1.2, 1.1, shade(STONE, 0.45))
      face(1.1, 2, shade(STONE, 0.75))
      face(2, top - 0.12, STONE)
      const c = go(go(p, u, long / 2), n, 0.08 - (WALL_WIDE + 0.16) / 2)
      m.box([c[0], top - 0.12, c[1]], u, [long + 0.04, 0.26, WALL_WIDE + 0.16], COPING, 'fbt', LAYER.concrete)
    }
    gone += distance(a, b)
  }
  // Beside the Pavilion a low white-topped wall, then posts with two rails all the way to Rocklands.
  const early = beach[0] * 0.63 - beach[1] * 0.777, isPost = (p: Pt) => p[0] * 0.63 - p[1] * 0.777 > early - 20
  for (const { a, b, u, out: n } of pieces) {
    const len = distance(a, b), inner = -WALL_WIDE / 2, p0 = go(a, n, inner)
    if (!near(a)) continue
    if (!isPost(a)) {
      const c = go(p0, u, len / 2), { solid: m } = at(c)
      m.box([c[0], y(c) + 0.1, c[1]], u, [len + 0.1, 0.72, 0.34], STONE, 'fblr', LAYER.sandstone)
      m.box([c[0], y(c) + 0.82, c[1]], u, [len + 0.14, 0.12, 0.46], WHITE, 'fblrtu', LAYER.concrete)
      continue
    }
    for (const h of [0.5, 0.86]) { const c = go(p0, u, len / 2); at(c).solid.box([c[0], y(c) + h, c[1]], u, [len, 0.055, 0.055], STEEL, 'fbtu', LAYER.metal) }
  }
  walkLine(wall, 2.4, (p, d) => {
    const c = go(p, left(d), -WALL_WIDE / 2)
    if (!near(p) || !isPost(p) || stairs.some((s) => { const k = (p[0] - s.at[0]) * s.to[0] + (p[1] - s.at[1]) * s.to[1]; return distance(p, s.at) < 4 && k > -0.1 && k < LANDING + 0.1 })) return
    const { solid: m } = at(p), h = y(p) + 0.13
    m.column([c[0], h, c[1]], 0.15, 0.13, 0.86, POST, 9, false, LAYER.concrete)
    m.column([c[0], h + 0.86, c[1]], 0.165, 0.165, 0.05, POST, 9, false, LAYER.concrete)
    m.column([c[0], h + 0.91, c[1]], 0.165, 0, 0.13, POST, 9, false, LAYER.concrete)
  })

  // --- Steps to the sand ------------------------------------------------
  for (const s of stairs) {
    const { solid: m } = at(s.at), put = (u: number, v: number): Pt => go(go(s.at, s.to, u), s.out, v), n = Math.round((s.long - LANDING) / TREAD)
    const block = (u0: number, u1: number, v0: number, v1: number, y0: number, y1: number, c: Rgb, layer: number) => { const p = put((u0 + u1) / 2, (v0 + v1) / 2); m.box([p[0], y0, p[1]], s.to, [u1 - u0, y1 - y0, v1 - v0], c, 'fblrt', layer) }
    block(-0.2, LANDING, -WALL_WIDE, WIDE, s.foot - 1, s.top, SLAB, LAYER.concrete)
    for (let i = 0; i < n; i++) block(LANDING + i * TREAD, LANDING + (i + 1) * TREAD, 0, WIDE, s.foot - 1, s.top - (i + 1) * RISE, i % 2 ? SLAB : shade(SLAB, 0.93), LAYER.concrete)
    // The outer wall steps down with them, a metre high.
    block(-0.2, 0, 0, WIDE + 0.1, s.top, s.top + 0.95, STONE, LAYER.sandstone)
    for (let i = -1; i < n; i += 3) { const from = Math.max(0, LANDING + i * TREAD), to = Math.min(s.long, LANDING + (i + 3) * TREAD); block(i < 0 ? 0 : from, to, WIDE - 0.12, WIDE + 0.1, s.foot - 1, s.top - Math.max(0, i) * RISE + 0.9, STONE, LAYER.sandstone) }
  }

  // --- Walls to sit on, benches ----------------------------------------
  walkLine(walk, 3, (p, d, i) => {
    const c = go(p, left(d), -8.9), lawn = go(p, left(d), -10.5)
    if (!isPost(p) || i % 11 > 8 || !greens.some((g) => inside(lawn, g)) || huts.some((h) => distance(mid(h), c) < 9)) return
    const { solid: m } = at(p)
    m.box([c[0], y(c), c[1]], d, [3.02, 0.42, 0.34], STONE, 'fblr', LAYER.sandstone)
    m.box([c[0], y(c) + 0.42, c[1]], d, [3.02, 0.08, 0.44], COPING, 'fblrt', LAYER.concrete)
  }, 1.5)
  for (let i = 0; i < file.seats.length; i += 3) {
    const p: Pt = [file.seats[i] / 10, file.seats[i + 1] / 10], a = (file.seats[i + 2] * Math.PI) / 180, u: Pt = [Math.cos(a), Math.sin(a)], n = left(u), { solid: m } = at(p), wood = hex(0x7d5f42)
    const box = (s: number, o: number, up: number, size: V3, c: Rgb, layer: number) => { const q = go(go(p, u, s), n, o); m.box([q[0], y(p) + up, q[1]], u, size, c, 'fblrtu', layer) }
    for (const o of [-0.2, -0.02, 0.16]) box(0, o, 0.42, [1.8, 0.05, 0.15], wood, LAYER.planks)
    for (const h of [0.6, 0.78]) box(0, -0.3, h, [1.8, 0.13, 0.05], wood, LAYER.planks)
    for (const s of [-0.75, 0.75]) { box(s, -0.02, 0, [0.12, 0.42, 0.44], POST, LAYER.concrete); box(s, -0.32, 0, [0.12, 0.9, 0.08], POST, LAYER.concrete) }
  }

  // --- Kiosks and toilets -----------------------------------------------
  huts.forEach((ring, k) => {
    const { solid: m } = at(mid(ring)), low = y(mid(ring)) - 0.2, top = low + 3.1
    ring.forEach((_, i) => {
      const e = edgeOf(ring, i), f = new Face(m, e), L = e.len
      f.panel(0, L, low, low + 0.5, 0, hex(0x8f8a80), LAYER.stucco)
      f.panel(0, L, low + 0.5, top, 0, WHITE, LAYER.stucco)
      if (L < 3) return
      // A hatch on one side and doors on the others.
      if ((i + k) % 2) { f.block(L / 2 - 1.1, L / 2 + 1.1, low + 1.2, low + 2.4, 0, 0.05, hex(0x2f5d73), 'flrtu', LAYER.iron); f.block(L / 2 - 1.3, L / 2 + 1.3, low + 1.08, low + 1.2, 0, 0.35, hex(0xd9d3c6), 'flrtu', LAYER.concrete) }
      else f.block(L / 2 - 0.5, L / 2 + 0.5, low + 0.2, low + 2.35, 0, 0.05, hex(0x2f5d73), 'flrt', LAYER.gloss)
    })
    hipRoof(m, ring, top, hex(0xdedbd2), 1.7, LAYER.slates)
    extra.push({ ring, top: 1e4 })
  })

  // --- Trees ------------------------------------------------------------
  const spots = (list: number[]) => Array.from({ length: list.length / 2 }, (_, i): Pt => [list[i * 2] / 10, list[i * 2 + 1] / 10])
  for (const p of spots(file.pines)) { const t = at(p); pine(t.solid, t.leaves, [p[0], y(p) - 0.15, p[1]], seeded(...p)) }
  for (const p of spots(file.bushes)) { const t = at(p); bush(t.solid, t.leaves, [p[0], y(p) - 0.05, p[1]], seeded(...p)) }

  // --- As far as it goes ------------------------------------------------
  // Barriers across the pavements and side streets. Beach Road's traffic drives on, so its lanes stay open.
  const barriers: Pt[] = [], roads = city.streets.filter((s) => s.kind === 'road'), toRoad = (p: Pt, beachRoad: boolean) => Math.min(...roads.filter((s) => (s.name === 'Beach Road') === beachRoad).map((s) => { let d = Infinity; for (let i = 1; i < s.line.length; i++) d = Math.min(d, distance(p, nearestOnSegment(p, s.line[i - 1], s.line[i]))); return d - s.width / 2 }))
  const heart = mid(zone)
  zone.forEach((a, i) => {
    const b = zone[(i + 1) % zone.length], len = distance(a, b), u: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], end = len > 200 || i < 2 || i > zone.length - 3
    for (let s = 1.2; s < len; s += 2.3) {
      const p = go(a, u, s), q = go(p, [heart[0] - p[0], heart[1] - p[1]], -0.6 / distance(heart, p))
      if (!shore.onLand(...q) || !near(q) || toRoad(q, true) < 0.6 || land.collider.solidAt(q[0], y(q) + 1, q[1]) || (!end && toRoad(q, false) > 2.6)) continue
      barriers.push(q)
      barrier(at(q).solid, [q[0], y(q), q[1]], u)
    }
  })

  const built = [...tiles.values()].map((t) => ({ ...t, x: 0 })), make = (m: Mesher) => (m.empty ? null : m.build())
  const solids = built.flatMap((t) => footings(t.solid.blocks.filter((b) => shore.onLand(...mid(b.ring))), ground.heightAt))
  return { base: base.build(), water: water.build(), tiles: built.map((t) => ({ top: make(t.top), solid: make(t.solid), leaves: make(t.leaves) })), footings: [...solids, ...extra], barriers }
}

/** Splits long stretches so what follows the line can bend with the ground. */
function resample(line: Pt[], every: number): Pt[] {
  return line.flatMap((p, i) => { if (!i) return [p]; const a = line[i - 1], n = Math.max(1, Math.ceil(distance(a, p) / every)); return Array.from({ length: n }, (_, k): Pt => [a[0] + ((p[0] - a[0]) * (k + 1)) / n, a[1] + ((p[1] - a[1]) * (k + 1)) / n]) })
}

/** A steel crowd barrier. */
function barrier(m: Mesher, [x, y, z]: V3, u: Pt) {
  const put = (s: number, up: number, size: V3, sides = 'fblr') => m.box([x + u[0] * s, y + up, z + u[1] * s], u, size, STEEL, sides, LAYER.metal)
  for (const h of [0.2, 1.05]) put(0, h, [2.1, 0.045, 0.045], 'fbtu')
  for (const s of [-1.05, 1.05]) { put(s, 0, [0.045, 1.09, 0.045]); put(s, 0, [0.06, 0.04, 0.6], 'fblrt') }
  for (let s = -0.9; s < 1; s += 0.15) put(s, 0.22, [0.018, 0.84, 0.018], 'fb')
}

/** A Norfolk pine: a mast of a trunk with flat tiers of branches, wider apart and longer towards the ground. */
function pine(m: Mesher, leaves: Mesher, at: V3, r: () => number) {
  const high = 13 + r() * 9, wide = high * 0.2, colour = hex(0x3f5c3a)
  m.blocks.push(trunk(at, 0.3))
  tube(m, Array.from({ length: 6 }, (_, i): [number, number, number, number, number] => { const t = i / 5, w = 0.32 * (1 - t) + 0.04; return [at[0] + t * t * 0.7, at[1] + t * high, at[2] - t * t * 0.6, w, w] }), TRUNK, LAYER.planks, 7)
  const tiers = Math.round(high / 0.95)
  for (let i = 2; i < tiers; i++) {
    const t = i / tiers, y = at[1] + t * high, reach = wide * (1 - t) ** 0.75 * (0.85 + r() * 0.25) + 0.35, x = at[0] + t * t * 0.7, z = at[2] - t * t * 0.6, turn = r() * 6.3, arms = t > 0.8 ? 5 : 8
    for (let k = 0; k < arms; k++) {
      const a = turn + (k / arms) * 6.283, dx = Math.cos(a), dz = Math.sin(a), half = reach * 0.3 + 0.1, tone = shade(colour, 0.65 + r() * 0.5)
      // Branches dip a little, then lift at the tips.
      let last: [number, number] | null = null
      for (const [s, up] of [[0.02, 0], [0.55, -0.1 * reach], [1, 0.02 * reach]]) {
        const row = [-half, half].map((w, j) => leaves.vertex([x + dx * reach * s - dz * w, y + up - Math.abs(w) * 0.1, z + dz * reach * s + dx * w], [dx * 0.4, 0.85, dz * 0.4], tone, 0.5 + s * 0.5, j, 0)) as [number, number]
        if (last) { leaves.tri(last[0], last[1], row[1]); leaves.tri(last[0], row[1], row[0]) }
        last = row
      }
    }
  }
}

/** Low dark bushes on the lawns, swept inland by the wind off the sea. */
function bush(m: Mesher, leaves: Mesher, at: V3, r: () => number) {
  const high = 1.9 + r() * 1.1, long = high * 1.25, colour = hex(0x4a5f38)
  m.blocks.push(trunk(at, 0.3))
  tube(m, [[at[0], at[1] - 0.1, at[2], 0.2, 0.2], [at[0] + 0.4, at[1] + high * 0.4, at[2] + 0.35, 0.13, 0.13], [at[0] + 1, at[1] + high * 0.6, at[2] + 0.8, 0.06, 0.06]], TRUNK, LAYER.planks, 6)
  const heart: V3 = [at[0] + 0.7, at[1] + high * 0.55, at[2] + 0.55]
  for (let i = 0; i < 90; i++) {
    const a = r() * 6.283, u = r() * 1.6 - 0.6, k = Math.cbrt(0.3 + r() * 0.7), flat = Math.sqrt(Math.max(0, 1 - u * u)), s = Math.cos(a) * flat * k * long, t = Math.sin(a) * flat * k * long * 0.8
    // Longer and higher on the side away from the sea.
    const lee = (s + long) / (long * 2)
    card(leaves, [heart[0] + s * 0.78 - t * 0.62, heart[1] + u * high * 0.36 * k * (0.7 + lee * 0.5) + lee * 0.4, heart[2] + s * 0.62 + t * 0.78], heart, 0.4 + r() * 0.22, r, shade(colour, 0.6 + (u + 0.6) * 0.3 + r() * 0.15))
  }
}
