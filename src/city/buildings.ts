/** Raises each footprint to its height and dresses the walls by the rules for its street. */
import earcut from 'earcut'
import type { BufferGeometry } from 'three'
import { KINDS, WALL } from '../shared/format'
import type { Kind } from '../shared/format'
import { distance, nearestOnSegment, orientedBox, signedArea } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import type { Building, City } from './data'
import { LAYER } from './facades'
import { addHero } from './heroes'
import { Mesher, hex, shade } from './mesher'
import type { Rgb, V3 } from './mesher'

const PALETTE: Record<Kind, number[]> = {
  shop: [0xe9dfc8, 0xd9c7a2, 0xc9d3cf, 0xe3cdb8, 0xb9c4b0, 0xd8b48c],
  victorian: [0xe9dcb6, 0xd29a78, 0xa3bdaf, 0xb5624f, 0xf1eadb, 0x8aa8b8, 0xdcb464, 0xefe6d2, 0xd9c7a9, 0x9aac86, 0xe6d3c3, 0xcfd6d2],
  deco: [0xe6dcc6, 0xd5c4a4, 0xcfd0c6, 0xe0c9ab, 0xc7b8a0, 0xdadfd9],
  office: [0xcfc8b8, 0xb9b4a8, 0xd8d2c2, 0xa9a69d, 0xc4b59b, 0xbfc5c6],
  tower: [0xc6cdd0, 0xb4a896, 0xd7d3c8, 0x9aa7ae, 0xc9bda6],
  bokaap: [0xf26a8d, 0x35b6b4, 0xf7c531, 0x7ac74f, 0xf58a3c, 0x4d8fd6, 0xb565c9, 0xe8453c, 0xa7e0c8, 0xf9e27d, 0xff9eb5, 0x2f9e78],
  house: [0xf0ebdf, 0xe5dcc8, 0xdcd6c8, 0xefe2c4, 0xd6cbb5],
  civic: [0xf1ead9, 0xe3d8bf, 0xd9cdb4],
  plain: [0xd8d0be, 0xc8c0ae, 0xbdb7a9],
}
const ROOFS = [0x9c5a44, 0xa8674d, 0x7d8286, 0x8f9498, 0x8a4f3f, 0x6e7a74]
const FLAT = [0xa9a49a, 0x9a958c, 0xb7b1a5, 0x8d8a84]
const CANOPY = [0x2f5d4a, 0x7c2f2b, 0x6b7378, 0x39536b, 0x8a8f91]
const TRIM = hex(0xf4efe3)

/** [upper wall, street-level wall, storey height, street storey height, bay width] */
const DRESS: Record<Kind, [number, number, number, number, number]> = {
  shop: [LAYER.sash, LAYER.decoShop, 3.4, 4, 3.6],
  victorian: [LAYER.sash, LAYER.victorianShop, 3.6, 4.1, 2.9],
  deco: [LAYER.decoWindow, LAYER.decoShop, 3.4, 4.2, 3.6],
  office: [LAYER.officeWindow, LAYER.lobby, 3.4, 4.4, 3.8],
  tower: [LAYER.curtain, LAYER.lobby, 3.5, 5, 3.2],
  bokaap: [LAYER.cottageWindow, LAYER.cottageDoor, 3.2, 3.4, 3.6],
  house: [LAYER.houseWindow, LAYER.houseWindow, 3.2, 3.2, 4.2],
  civic: [LAYER.houseWindow, LAYER.houseWindow, 3.8, 3.8, 4.4],
  plain: [LAYER.houseWindow, LAYER.sideWall, 3.3, 3.6, 4.4],
}

/** Repeatable random numbers, so the street looks the same for everyone. */
export function seeded(a: number, b: number) {
  let s = (Math.imul(Math.round(a * 10), 73856093) ^ Math.imul(Math.round(b * 10), 19349663)) >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const pick = <T,>(list: T[], r: number) => list[Math.floor(r * list.length) % list.length]

export type Edge = { a: Pt; b: Pt; len: number; dir: Pt; out: Pt }
export function edgeOf(ring: Pt[], i: number): Edge {
  const a = ring[i], b = ring[(i + 1) % ring.length]
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6
  const dir: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
  return { a, b, len, dir, out: [dir[1], -dir[0]] }
}

/** A wall seen from outside, between two heights. */
export function wall(m: Mesher, e: Edge, y0: number, y1: number, colour: Rgb, layer = 0, uv: [number, number, number, number] = [0, 0, 1, 1], low = 1) {
  m.quad([e.b[0], y0, e.b[1]], [e.a[0], y0, e.a[1]], [e.a[0], y1, e.a[1]], [e.b[0], y1, e.b[1]], colour, layer, uv, low)
}

export function roof(m: Mesher, ring: Pt[], y: number, colour: Rgb, layer: number = LAYER.flatRoof) {
  const first = ring.map(([x, z]) => m.vertex([x, y, z], [0, 1, 0], colour, x / 8, z / 8, layer))
  const tris = earcut(ring.flat())
  for (let i = 0; i < tris.length; i += 3) {
    const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]]
    const up = signedArea([ring[a], ring[b], ring[c]]) < 0
    m.tri(first[a], first[up ? b : c], first[up ? c : b])
  }
}

/** Pitched roof over a roughly rectangular footprint. */
export function hipRoof(m: Mesher, ring: Pt[], y: number, colour: Rgb, rise?: number) {
  const { centre: [cx, cz], axis: [ux, uz], half: [l, w] } = orientedBox(ring)
  const high = y + (rise ?? Math.min(3.2, w * 0.55)), over = 0.35
  const at = (s: number, t: number, h: number): V3 => [cx + ux * s - uz * t, h, cz + uz * s + ux * t]
  const L = l + over, W = w + over, ridge = Math.max(0.01, l - w)
  const A = at(-L, W, y), B = at(L, W, y), C = at(L, -W, y), D = at(-L, -W, y), R = at(ridge, 0, high), S = at(-ridge, 0, high)
  const n = L / 1.6
  m.quad(A, B, R, S, colour, LAYER.iron, [0, 0, n, 1])
  m.quad(C, D, S, R, colour, LAYER.iron, [0, 0, n, 1])
  m.face(B, C, R, colour, LAYER.iron)
  m.face(D, A, S, colour, LAYER.iron)
}

type Lace = Mesher
type Ctx = {
  m: Mesher; lace: Lace
  /** Balconies, mouldings and awnings: left off tiles too far away to see them. */
  detail: boolean
  heightAt: (x: number, z: number) => number
  /** Metres of pavement between a point and the kerb of Long Street. */
  pavement: (p: Pt) => number
}

/** Two-storey iron veranda over the pavement: the thing people remember about Long Street. */
function veranda(ctx: Ctx, e: Edge, street: number, storey: number, tiers: number, r: () => number) {
  const { m, lace, heightAt } = ctx
  const deep = Math.min(2.4, Math.max(1.1, ctx.pavement([(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]) - 0.25))
  const bays = Math.max(1, Math.round(e.len / 3.1))
  const canopy = hex(pick(CANOPY, r()))
  const p = (along: number, out: number, y: number): V3 =>
    [e.a[0] + e.dir[0] * along + e.out[0] * out, y, e.a[1] + e.dir[1] * along + e.out[1] * out]
  const top = street + storey * tiers
  // Seen from the road, `b` is on the left and `a` on the right.
  for (let i = 0; i <= bays; i++) {
    const along = Math.min(e.len - 0.1, Math.max(0.1, (i * e.len) / bays))
    const [x, , z] = p(along, deep - 0.1, 0)
    const y = heightAt(x, z)
    m.box([x, y - 0.1, z], e.dir, [0.13, top - y, 0.13], TRIM, 'fblr')
  }
  for (let t = 0; t < tiers; t++) {
    const y = street + storey * t
    m.quad(p(e.len, deep, y - 0.18), p(0, deep, y - 0.18), p(0, deep, y + 0.05), p(e.len, deep, y + 0.05), TRIM)
    m.quad(p(e.len, deep, y + 0.05), p(0, deep, y + 0.05), p(0, 0, y + 0.05), p(e.len, 0, y + 0.05), hex(0x8b7a66))
    m.quad(p(0, deep, y - 0.18), p(e.len, deep, y - 0.18), p(e.len, 0, y - 0.18), p(0, 0, y - 0.18), hex(0xcfc6b4))
    lace.quad(p(e.len, deep, y + 0.05), p(0, deep, y + 0.05), p(0, deep, y + 1.05), p(e.len, deep, y + 1.05), TRIM, 0, [0, 0, bays * 2, 1])
    lace.quad(p(e.len, deep, y - 0.6), p(0, deep, y - 0.6), p(0, deep, y - 0.16), p(e.len, deep, y - 0.16), TRIM, 0, [0, 0, bays * 4, 1])
    for (const s of [0, e.len]) lace.quad(p(s, deep, y + 0.05), p(s, 0, y + 0.05), p(s, 0, y + 1.05), p(s, deep, y + 1.05), TRIM, 0, [0, 0, 1.6, 1])
  }
  const low = top - 0.55, high = top + 0.25
  m.quad(p(e.len, deep + 0.25, low), p(0, deep + 0.25, low), p(0, 0, high), p(e.len, 0, high), canopy, LAYER.iron, [0, 0, e.len / 1.6, 1])
  m.quad(p(0, deep + 0.25, low - 0.02), p(e.len, deep + 0.25, low - 0.02), p(e.len, 0, high - 0.02), p(0, 0, high - 0.02), hex(0xd9d2c2))
  lace.quad(p(e.len, deep, low - 0.42), p(0, deep, low - 0.42), p(0, deep, low + 0.05), p(e.len, deep, low + 0.05), TRIM, 0, [0, 0, bays * 4, 1])
}

function awning(m: Mesher, e: Edge, y: number, colour: Rgb, striped: boolean) {
  const inset = 0.3, deep = 1.5
  const p = (along: number, out: number, h: number): V3 =>
    [e.a[0] + e.dir[0] * along + e.out[0] * out, h, e.a[1] + e.dir[1] * along + e.out[1] * out]
  const l = inset, h = e.len - inset, uv: [number, number, number, number] = [0, 0, (h - l) / 2.4, 1]
  const layer = striped ? LAYER.stripes : LAYER.blank
  m.quad(p(h, deep, y - 0.7), p(l, deep, y - 0.7), p(l, 0, y), p(h, 0, y), colour, layer, uv)
  m.quad(p(h, deep, y - 0.95), p(l, deep, y - 0.95), p(l, deep, y - 0.7), p(h, deep, y - 0.7), colour, layer, uv)
  m.quad(p(l, deep, y - 0.72), p(h, deep, y - 0.72), p(h, 0, y - 0.02), p(l, 0, y - 0.02), shade(colour, 0.6))
}

function sign(m: Mesher, e: Edge, y: number, r: () => number) {
  const wide = Math.min(4.2, e.len * 0.7), high = wide / 4
  const c = e.len / 2, i = Math.floor(r() * 4)
  const p = (along: number, h: number): V3 => [e.a[0] + e.dir[0] * along + e.out[0] * 0.12, h, e.a[1] + e.dir[1] * along + e.out[1] * 0.12]
  m.quad(p(c + wide / 2, y), p(c - wide / 2, y), p(c - wide / 2, y + high), p(c + wide / 2, y + high),
    TRIM, r() > 0.5 ? LAYER.signsA : LAYER.signsB, [0.01, (3 - i) / 4 + 0.01, 0.99, (4 - i) / 4 - 0.01])
}

function parapet(m: Mesher, e: Edge, y: number, colour: Rgb, gable: boolean) {
  const mid: V3 = [(e.a[0] + e.b[0]) / 2 + e.out[0] * 0.1, y - 0.35, (e.a[1] + e.b[1]) / 2 + e.out[1] * 0.1]
  // The box's front has to face the road, so its length runs against the wall direction.
  const axis: Pt = [-e.dir[0], -e.dir[1]]
  m.box(mid, axis, [e.len + 0.1, 0.25, 0.42], TRIM, 'fblrt')
  m.box([mid[0] - e.out[0] * 0.1, y - 0.1, mid[2] - e.out[1] * 0.1], axis, [e.len, 0.8, 0.22], colour, 'fblrt')
  if (!gable) return
  const w = Math.min(4.5, e.len * 0.45), base = y + 0.7
  const at = (s: number, h: number, out: number): V3 =>
    [(e.a[0] + e.b[0]) / 2 - e.dir[0] * s + e.out[0] * out, base + h, (e.a[1] + e.b[1]) / 2 - e.dir[1] * s + e.out[1] * out]
  const outline: [number, number][] = [[-w / 2, 0], [w / 2, 0], [w / 2, 0.5], [w * 0.22, 1.1], [0, 1.7], [-w * 0.22, 1.1], [-w / 2, 0.5]]
  for (let i = 1; i + 1 < outline.length; i++) {
    m.face(at(...outline[0], 0.12), at(...outline[i], 0.12), at(...outline[i + 1], 0.12), colour)
    m.face(at(...outline[0], -0.1), at(...outline[i + 1], -0.1), at(...outline[i], -0.1), colour)
  }
  for (let i = 2; i < outline.length; i++) {
    const p = outline[i - 1], q = outline[i]
    m.quad(at(...p, 0.18), at(...p, -0.14), at(...q, -0.14), at(...q, 0.18), TRIM)
  }
}

/** Corner piers and a string course, which give flat fronts some relief in raking light. */
function mouldings(m: Mesher, e: Edge, level: number, first: number, top: number) {
  const axis: Pt = [-e.dir[0], -e.dir[1]]
  for (const along of [0.22, e.len - 0.22])
    m.box([e.a[0] + e.dir[0] * along + e.out[0] * 0.07, level, e.a[1] + e.dir[1] * along + e.out[1] * 0.07], axis, [0.44, top - level - 0.3, 0.16], TRIM, 'flr')
  m.box([(e.a[0] + e.b[0]) / 2 + e.out[0] * 0.08, first - 0.14, (e.a[1] + e.b[1]) / 2 + e.out[1] * 0.08], axis, [e.len, 0.24, 0.2], TRIM, 'ftu')
}

function addBuilding(ctx: Ctx, b: Building) {
  const { m, heightAt, detail } = ctx
  const kind = KINDS[b.k]
  const r = seeded(b.ring[0][0], b.ring[0][1])
  if (b.hero !== undefined && addHero(m, b, heightAt)) return
  const colour = shade(hex(pick(PALETTE[kind], r())), 0.92 + r() * 0.12)
  const [upper, ground, storey, streetStorey, bay] = DRESS[kind]
  const top = b.base + b.height
  const allGlass = kind === 'tower' || kind === 'office'
  const shopfront = kind === 'victorian' ? pick([LAYER.victorianShop, LAYER.paleShop, LAYER.cafeShop], r()) : ground
  const arched = r() > 0.6
  const style = r(), tall = kind === 'shop' && r() > 0.5 ? LAYER.houseWindow : upper
  const longest = Math.max(...b.ring.map((_, i) => (Number(b.w[i]) >= WALL.street ? edgeOf(b.ring, i).len : 0)))

  b.ring.forEach((_, i) => {
    const e = edgeOf(b.ring, i)
    if (e.len < 0.05) return
    const faces = Number(b.w[i])
    const level = Math.min(heightAt(...e.a), heightAt(...e.b))
    const bottom = level - 0.4
    if (faces === WALL.party || (e.len < 1.6 && !allGlass)) return wall(m, e, bottom, top, colour, LAYER.stucco, [0, 0, e.len / 8, b.height / 8], 0.8)
    const bays = Math.max(1, Math.round(e.len / bay))
    const front = faces >= WALL.street
    const first = Math.min(level + streetStorey, top - 0.3)
    const storeys = Math.max(1, Math.round((top - first) / storey))
    if (!front && !allGlass) {
      return wall(m, e, bottom, top, shade(colour, 0.95), b.height > 3.5 ? LAYER.sideWall : LAYER.stucco, [0, 0, Math.max(1, Math.round(e.len / 5)), Math.max(1, Math.round(b.height / 3.4))], 0.8)
    }
    if (detail) wall(m, e, bottom, level, shade(colour, 0.6))
    wall(m, e, detail ? level : bottom, first, colour, shopfront, [0, 0, bays, 1], 0.86)
    if (kind === 'victorian' && front) {
      const high = (top - first) / storeys
      for (let s = 0; s < storeys; s++) {
        const layer = s === 0 && faces === WALL.longStreet && style > 0.22 ? LAYER.balconyDoors : arched ? LAYER.archedSash : LAYER.sash
        wall(m, e, first + s * high, first + (s + 1) * high, colour, layer, [0, 0, bays, 1])
      }
    } else if (top - first > 1.2) wall(m, e, first, top, colour, tall, [0, 0, bays, storeys])
    else wall(m, e, first, top, colour)
    if (!front || !detail) return
    if ((kind === 'victorian' || kind === 'deco') && e.len > 4) mouldings(m, e, level, first, top)

    if (kind === 'victorian' && faces === WALL.longStreet && e.len > 4.5) {
      const tiers = b.height > 10.5 && style > 0.45 ? 2 : 1
      if (style > 0.22) veranda(ctx, e, first, (top - first) / storeys, Math.min(tiers, storeys), r)
      else awning(m, e, first - 0.1, hex(pick(CANOPY, r())), r() > 0.5)
      parapet(m, e, top, colour, e.len > 6 && style > 0.5)
      if (e.len === longest && style <= 0.22) sign(m, e, first - 0.05, r)
      else if (e.len === longest) sign(m, e, first - 1.35, r)
    } else if (kind === 'bokaap' && e.len > 3) {
      parapet(m, e, top, colour, false)
      if (e.len === longest) m.box([(e.a[0] + e.b[0]) / 2 + e.out[0] * 0.6, bottom, (e.a[1] + e.b[1]) / 2 + e.out[1] * 0.6], [-e.dir[0], -e.dir[1]], [e.len * 0.9, 0.75, 1.2], hex(0xc9bfae), 'flrt')
    } else if ((kind === 'shop' || kind === 'deco') && e.len > 3.5) {
      parapet(m, e, top, colour, false)
      if (style > 0.45) awning(m, e, first - 0.1, hex(pick([0x2f5d4a, 0x9b2f35, 0xe0a93b, 0x2d5a86, 0x3a3f44], r())), r() > 0.4)
      if (e.len === longest && e.len > 5 && r() > 0.45) sign(m, e, first + 0.02, r)
    }
  })

  if (kind === 'house' && b.ring.length <= 6) hipRoof(m, b.ring, top, hex(pick(ROOFS, r())))
  else {
    roof(m, b.ring, top, hex(pick(FLAT, r())))
    if (b.height > 18 && detail) {
      // Lift and plant rooms break up the flat tops of the taller blocks.
      const { centre, axis, half } = orientedBox(b.ring)
      if (half[1] > 5) m.box([centre[0], top, centre[1]], axis, [half[0] * 0.6, 3.2, half[1] * 0.7], shade(colour, 0.9))
    }
  }
}

function addFar(m: Mesher, b: City['far'][number], pitched: boolean) {
  const kind = KINDS[b.k]
  const r = seeded(b.ring[0][0], b.ring[0][1])
  const colour = shade(hex(pick(PALETTE[kind], r())), 0.9 + r() * 0.12)
  const top = b.base + b.height, layer = kind === 'house' ? LAYER.houseWindow : kind === 'office' ? LAYER.officeWindow : LAYER.curtain
  b.ring.forEach((_, i) => {
    const e = edgeOf(b.ring, i)
    // These are only ever seen from inside the area, so walls facing away are left out.
    if (e.out[0] * -e.a[0] + e.out[1] * (100 - e.a[1]) < -250 * Math.hypot(...e.out)) return
    wall(m, e, b.base - 3, top, colour, layer, [0, 0, Math.max(1, Math.round(e.len / 4.5)), Math.max(1, Math.round((b.height + 3) / 3.4))])
  })
  const tiles = hex(pick(ROOFS, r()))
  if (kind === 'house' && b.ring.length === 4 && pitched) hipRoof(m, b.ring, top, tiles)
  else roof(m, b.ring, top, kind === 'house' ? tiles : hex(pick(FLAT, r())))
}

/** Groups buildings into square tiles so the camera can skip the ones behind it. */
function tiles<T extends { ring: Pt[] }>(list: T[], size: number) {
  const out = new Map<string, T[]>()
  for (const b of list) {
    const key = `${Math.floor(b.ring[0][0] / size)},${Math.floor(b.ring[0][1] / size)}`
    out.set(key, [...(out.get(key) ?? []), b])
  }
  return [...out.values()]
}

const NEAR_TILE = 180

export function buildBuildings(city: City, light: boolean) {
  const long = city.streets.filter((s) => s.name === 'Long Street')
  const pavement = (p: Pt) => Math.min(...long.flatMap((s) => s.line.slice(1).map((b, i) => distance(p, nearestOnSegment(p, s.line[i], b)) - s.width / 2)))
  const tile = (list: Building[], detail: boolean) => {
    const m = new Mesher(), lace = new Mesher()
    for (const b of list) addBuilding({ m, lace, detail, pavement, heightAt: city.ground.heightAt }, b)
    return { solid: m.build(), lace: lace.empty ? null : lace.build() }
  }
  const near = tiles(city.near, NEAR_TILE).map((list) => {
    const close = tile(list, true), away = tile(list, false).solid
    const { center, radius } = close.solid.boundingSphere!
    return { close: close.solid, lace: close.lace, away, x: center.x, z: center.z, radius }
  })
  const far: BufferGeometry[] = tiles(city.far, 700).map((list) => {
    const m = new Mesher()
    for (const b of list) addFar(m, b, !light)
    return m.build()
  })
  return { near, far }
}
