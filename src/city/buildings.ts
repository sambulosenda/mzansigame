/** Raises each footprint to its height and dresses the walls by the rules for its street. */
import earcut from 'earcut'
import type { BufferGeometry } from 'three'
import { KINDS, WALL } from '../shared/format'
import type { Kind } from '../shared/format'
import { distance, nearestOnSegment, orientedBox, signedArea } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { DRESS, bayCount, longestFront } from './bays'
import type { Building, City } from './data'
import { BOARDS, behind, plansOf } from './eateries'
import { RESTAURANT } from './listing'
import { addFlats } from './flats'
import { finish } from './finish'
import { addHero } from './heroes'
import { Face, awning, board, canopy, cornice, edgeOf, fascia, oriel, giantArch, parapet, quoins, shopBay, shutters, sign, veranda, windowBay } from './kit'
import type { GableStyle, Iron, ShopStyle, Skin, WindowStyle } from './kit'
import { addHouse, isHouse, paintHouses } from './bokaap'
import { footings } from './footing'
import { Mesher, hex, shade } from './mesher'
import type { Rgb, V3 } from './mesher'
import { arcade, boxedBay, eggCrate, lattice, louvres, parkingBlock, ribbedBay, slantBay, turning, wavyCanopy } from './blocks'
import { bankFloor, fanlight, graniteBlock, juliet } from './midlong'
import { cornerTower, crownOn, dormerRoof, portraitOf } from './portraits'
import { LAYER } from './surfaces'
import { DOOR_BAY, isVenue, sideBays } from './venue'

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
  flats: [0xf1ede3, 0xe9e2d2, 0xf4f2ec, 0xe3dccb, 0xdfd8cf, 0xece6da],
}
const ROOFS = [0x8c5040, 0x9a6048, 0x6f7478, 0x7d8286, 0x7a4638, 0x5e6a64]
const FLAT = [0xa9a49a, 0x8a857c, 0xb7b1a5, 0x77746e]
const CANOPY = [0x2f5d4a, 0x7c2f2b, 0x6b7378, 0x39536b, 0x8a8f91]
const TRIM = hex(0xf1ebdd)
const FRAMES = [0xf3efe6, 0xf3efe6, 0x24443a, 0x3a2a20, 0x23303c, 0x6d2a26]

/** What the walls are made of, by how common it is. */
const WALLS: Record<Kind, number[]> = {
  shop: [LAYER.plaster, LAYER.stucco, LAYER.plaster], victorian: [LAYER.plaster, LAYER.stucco, LAYER.plaster],
  deco: [LAYER.stucco, LAYER.plaster, LAYER.stucco, LAYER.brick], office: [LAYER.concrete, LAYER.stucco, LAYER.brick, LAYER.concrete],
  tower: [LAYER.concrete, LAYER.stucco], bokaap: [LAYER.stucco, LAYER.plaster], house: [LAYER.stucco], civic: [LAYER.stucco], plain: [LAYER.plaster], flats: [LAYER.stucco],
}
const ROW: Record<Kind, number> = {
  shop: LAYER.sashRow, victorian: LAYER.sashRow, deco: LAYER.sashRow, office: LAYER.officeRow, tower: LAYER.curtainRow,
  bokaap: LAYER.sashRow, house: LAYER.sashRow, civic: LAYER.sashRow, plain: LAYER.sashRow, flats: LAYER.officeRow,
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

export function roof(m: Mesher, ring: Pt[], y: number, colour: Rgb, layer: number = LAYER.bitumen) {
  const first = ring.map(([x, z]) => m.vertex([x, y, z], [0, 1, 0], colour, x, z, layer))
  const tris = earcut(ring.flat())
  for (let i = 0; i < tris.length; i += 3) {
    const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]]
    const up = signedArea([ring[a], ring[b], ring[c]]) < 0
    m.tri(first[a], first[up ? b : c], first[up ? c : b])
  }
}

/** Pitched roof over a roughly rectangular footprint. */
export function hipRoof(m: Mesher, ring: Pt[], y: number, colour: Rgb, rise?: number, layer: number = LAYER.iron) {
  const { centre: [cx, cz], axis: [ux, uz], half: [l, w] } = orientedBox(ring)
  const high = y + (rise ?? Math.min(3.2, w * 0.55)), over = 0.35
  const at = (s: number, t: number, h: number): V3 => [cx + ux * s - uz * t, h, cz + uz * s + ux * t]
  const L = l + over, W = w + over, ridge = Math.max(0.01, l - w)
  const A = at(-L, W, y), B = at(L, W, y), C = at(L, -W, y), D = at(-L, -W, y), R = at(ridge, 0, high), S = at(-ridge, 0, high)
  m.quad(A, B, R, S, colour, layer, [0, 0, L * 2, W * 1.2])
  m.quad(C, D, S, R, colour, layer, [0, 0, L * 2, W * 1.2])
  m.face(B, C, R, colour, layer, [[0, 0], [W * 2, 0], [W, W * 1.2]])
  m.face(D, A, S, colour, layer, [[0, 0], [W * 2, 0], [W, W * 1.2]])
}

/** Paint left out in the sun: a little greyer than it was in the tin. */
const faded = (c: Rgb, by: number): Rgb => {
  const grey = c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1
  return c.map((v) => (v * 0.84 + grey * 0.16) * by) as Rgb
}

/** Metres from a road beyond which nobody sees what is screwed to a side wall. */
const SEEN = 24

type Ctx = {
  m: Mesher; lace: Mesher
  /** Real windows, balconies and mouldings: left off tiles too far away to see them. */
  detail: boolean
  heightAt: (x: number, z: number) => number
  /** Metres of pavement between a point and the kerb of Long Street. */
  pavement: (p: Pt) => number
  /** The same for the nearest road of any name, and the paint picked for each Bo-Kaap house. */
  kerb: (p: Pt) => number
  taken: (x: number, z: number) => boolean
  paint: Map<Building, number>
}

export type Look = {
  /** Shopfront paint, where it differs from the window frames. */
  shopFrame?: Rgb
  /** Street-level walls, where they differ from the floors above. */
  street?: Partial<Skin>
  /** Board over the shopfronts, where it differs from their paint. */
  fascia?: Rgb
  /** Street-level bays have plain windows in the wall instead of shopfronts, unless there is a place to eat behind them. */
  closed?: boolean
  /** Street-level walls covered in small tiles. */
  tiled?: boolean
  skin: Skin; upper: WindowStyle; shop: ShopStyle; gable: GableStyle
  balconies: number; grand: boolean; canopy: boolean; awning: number; iron: Rgb; ironRoof: Rgb; sign: number
  /** How the balcony differs from the usual iron-lace veranda. */
  porch?: Pick<Iron, 'rail' | 'open' | 'columns' | 'pillars' | 'board' | 'hung' | 'glazed' | 'brackets'>
}

/** Decides once per building how it is dressed, so all its fronts match. */
function lookOf(kind: Kind, b: Building, r: () => number): Look {
  const layer = pick(WALLS[kind], r())
  const colour = layer === LAYER.brick ? ([1, 1, 1] as Rgb) : faded(hex(pick(PALETTE[kind], r())), 0.86 + r() * 0.12)
  const dark = r() > 0.55
  const uppers: Record<Kind, WindowStyle[]> = {
    shop: ['sash', 'casement'], victorian: ['sash', 'sash', 'arched'], deco: ['steel', 'casement', 'steel'], office: ['strip', 'strip', 'steel'],
    tower: ['strip'], bokaap: ['cottage'], house: ['casement'], civic: ['sash'], plain: ['casement'], flats: ['strip'],
  }
  return {
    skin: { colour, layer, trim: kind === 'bokaap' ? hex(0xf7f5ef) : dark ? shade(colour, 1.25) : TRIM, frame: hex(kind === 'bokaap' ? pick([0xf3efe6, 0x2b4a3c, 0x4a2f1f], r()) : pick(FRAMES, r())) },
    upper: pick(uppers[kind], r()), shop: kind === 'victorian' || kind === 'shop' ? 'victorian' : kind === 'deco' ? 'modern' : 'lobby',
    gable: kind === 'victorian' ? pick<GableStyle>(['none', 'curved', 'pediment', 'stepped', 'curved'], r()) : 'none',
    balconies: r() > 0.2 ? (b.height > 11 && r() > 0.4 ? 2 : 1) : 0, grand: r() > 0.4, canopy: r() > 0.35, awning: r(),
    iron: hex(pick([0xf1eee4, 0xf1eee4, 0x1f3d33, 0x20262c, 0xd8e0dc], r())), ironRoof: hex(pick(CANOPY, r())), sign: Math.floor(r() * 8),
  }
}

const offset = (p: Pt, e: { a: Pt; b: Pt }) => distance(p, nearestOnSegment(p, e.a, e.b))

function addBuilding(ctx: Ctx, b: Building) {
  const { m, lace, heightAt, detail } = ctx
  const portrait = portraitOf(b)
  // Bo-Kaap's schools and blocks of flats are plainer and paler than its houses.
  const dressed = isHouse(b, KINDS[b.k]), kind = portrait?.kind ?? (KINDS[b.k] === 'bokaap' && !dressed ? 'plain' : KINDS[b.k])
  const r = seeded(b.ring[0][0], b.ring[0][1])
  if (kind === 'flats') return addFlats(m, b, { heightAt, detail, r, roof })
  if (b.hero !== undefined && addHero(m, b, heightAt, detail)) return
  if (dressed) return addHouse(m, b, { heightAt, detail, r, roof, room: ctx.kerb, taken: ctx.taken, colour: (h) => ctx.paint.get(h)! })
  if (portrait?.own === 'granite') return graniteBlock(m, b, heightAt, roof, detail)
  if (portrait?.own === 'parking') return parkingBlock(m, b, heightAt, roof, detail)
  const look = { ...lookOf(kind, b, r), ...portrait?.look }, { skin } = look, { colour } = skin
  const [storey, streetStorey] = DRESS[kind]
  const top = b.base + (portrait?.height ?? b.height)
  const offices = kind === 'tower' || kind === 'office'
  const venue = detail && isVenue(b), longest = longestFront(b), eateries = detail ? plansOf(b) : []

  const corners = b.ring.length
  /** What a wall looks out on. A cut-off corner counts as part of the Long Street front it joins. */
  const facing = (i: number) => {
    const at = (i + corners) % corners, own = Number(b.w[at])
    if (!portrait?.wraps || own === WALL.party || edgeOf(b.ring, at).len > 6) return own
    return [at + 1, at + corners - 1].some((k) => Number(b.w[k % corners]) === WALL.longStreet) ? WALL.longStreet : own
  }
  const hasVeranda = (i: number) => {
    const faces = facing(i), { len } = edgeOf(b.ring, (i + corners) % corners)
    return kind === 'victorian' && (faces === WALL.longStreet || ((!!portrait?.wraps || !!portrait?.kind) && faces === WALL.street)) && len > (portrait?.wraps ? 1.6 : 4.5)
  }
  /** How far a veranda must spread at a corner to meet the one round the bend. */
  const meets = (i: number, next: number, deep: number) => {
    if (!portrait?.wraps || !hasVeranda(next)) return 0
    const p = edgeOf(b.ring, i).out, q = edgeOf(b.ring, (next + corners) % corners).out
    return deep * Math.tan(Math.acos(Math.min(1, p[0] * q[0] + p[1] * q[1])) / 2)
  }

  b.ring.forEach((_, i) => {
    const e = edgeOf(b.ring, i)
    if (e.len < 0.05) return
    const f = new Face(m, e), faces = facing(i), L = e.len
    const level = Math.max(heightAt(...e.a), heightAt(...e.b)) + 0.16
    const bottom = Math.min(heightAt(...e.a), heightAt(...e.b)) - 0.4
    if (faces === WALL.party || L < 1.6) {
      f.panel(0, L, bottom, top, 0, colour, skin.layer, undefined, 0.7)
      const from = level + streetStorey
      if (portrait?.turning && detail && faces >= WALL.street) { const n = portrait.storeys ?? Math.round((top - from) / storey); turning(f, from, (top - from) / n, n, ...portrait.turning) }
      return
    }
    const front = faces >= WALL.street
    const first = Math.min(level + streetStorey, top - 0.3)
    const storeys = portrait?.storeys ?? Math.max(1, Math.round((top - first) / storey)), high = (top - first) / storeys
    const bays = bayCount(L, longest, kind, portrait?.bays), wide = L / bays
    if (!front || !detail) {
      const rows = Math.max(1, Math.round((top - level) / storey))
      f.panel(0, L, bottom, level, 0, colour, skin.layer, undefined, 0.75)
      if (b.height < 3.5) return f.panel(0, L, level, top, 0, colour, skin.layer)
      if (!front) {
        // Side walls: mostly blank, with a window here and there.
        const every = offices ? 1 : 2.2, seen = !!finish.parts && detail && ctx.kerb([(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]) < SEEN
        for (let k = 0; k < bays; k++) {
          const window = offices || (k * 7 + i) % Math.round(every) === 0
          if (window && detail && b.height > 4) {
            const high = (top - level) / rows
            for (let s = 0; s < rows; s++) windowBay(f, k * wide, (k + 1) * wide, level + s * high, level + (s + 1) * high, offices ? 'strip' : 'casement', skin, k * 13 + s * 29 + i, !offices)
            continue
          }
          f.panel(k * wide, (k + 1) * wide, level, top, 0, window ? shade(colour, 0.95) : colour, window ? ROW[kind] : skin.layer, window ? [k, 0, k + 1, rows] : undefined)
          if (!window && seen) finish.parts!.blankWall(f, k * wide, (k + 1) * wide, level, top, rows)
        }
        return
      }
      f.panel(0, L, level, first, 0, shade(colour, 0.8), LAYER.shopRow, [0, 0, bays, 1])
      f.panel(0, L, first, top, 0, colour, ROW[kind], [0, 0, bays, storeys])
      if (kind === 'victorian' || kind === 'deco' || kind === 'shop') f.block(0, L, top, top + 0.8, -0.24, 0, colour, 'fblrt', skin.layer)
      return
    }

    f.panel(0, L, bottom, level, 0, colour, offices ? LAYER.granite : skin.layer, undefined, 0.6)
    const balconied = hasVeranda(i) ? Math.min(look.balconies, storeys) : 0
    const seed = Math.floor(r() * 1000)
    /** Bays with a real room behind them have no glass of their own. */
    const aside = venue && faces !== WALL.longStreet ? sideBays(b).length : 0
    const homes = kind === 'bokaap' || kind === 'house' || kind === 'plain' || kind === 'civic'
    for (let k = 0; k < bays; k++) {
      const s0 = k * wide, s1 = s0 + wide
      const eatery = behind(b, i, (s0 + s1) / 2), open = venue && (faces === WALL.longStreet || k < aside)
      const shopSkin = { ...skin, ...look.street, frame: look.shopFrame ?? skin.frame }
      if (look.closed && !eatery) windowBay(f, s0, s1, level, first, 'casement', { ...skin, ...look.street }, seed + k * 13)
      else if (homes && !eatery) {
        const door = kind === 'bokaap' && k === Math.floor(bays / 2)
        windowBay(f, s0, s1, level, first, door ? 'doors' : look.upper, skin, seed + k * 13)
      } else if (eatery) shopBay(f, s0, s1, level, first, look.shop, shopSkin, eatery.door ? 1 : 0, 0, false, true)
      else if (open) shopBay(f, s0, s1, level, first, look.shop, shopSkin, faces === WALL.longStreet && k === DOOR_BAY ? 1 : 0, 0, false, true)
      else shopBay(f, s0, s1, level, first, look.shop, { ...shopSkin, ...(look.tiled && { colour: [1, 1, 1] as Rgb, layer: LAYER.mosaic }) }, k + (seed % 3), seed + k * 13, look.shop !== 'lobby' && (seed + k * 5) % 9 === 0)
      if (portrait?.arches && L === longest) { giantArch(f, s0, s1, first, top, skin, seed + k * 17); continue }
      if (portrait?.own === 'bank' && L === longest) { if (!k) bankFloor(f, first, top, skin, look.iron, seed); continue }
      for (let s = 0; s < storeys; s++) {
        if (top - first < 1.6) { f.panel(s0, s1, first, top, 0, colour, skin.layer); break }
        const style = kind === 'victorian' && s < balconied ? portrait?.onto ?? 'doors' : look.upper, y = first + s * high, paint = portrait?.mezzanine && !s ? { ...skin, colour: portrait.mezzanine } : skin
        if (portrait?.ribbed) { ribbedBay(f, s0, s1, y, y + high, skin, portrait.ribbed, seed + k * 17 + s * 31, s === storeys - 1); continue }
        if (portrait?.hoods) { slantBay(f, s0, s1, y, y + high, skin, portrait.hoods, seed + k * 17 + s * 31, ((s * 3 + k) % 3 - 1) * 0.32); continue }
        if (portrait?.boxes) { boxedBay(f, s0, s1, y, y + high, skin, portrait.boxes, seed + k * 17 + s * 31); continue }
        if (portrait?.fanlights && !s && L === longest) { fanlight(f, s0, s1, y, y + high, skin, seed + k * 17); continue }
        if (portrait?.paired) for (const [a, c] of [[s0, s0 + wide / 2], [s0 + wide / 2, s1]]) windowBay(f, a, c, y, y + high, style, paint, seed + k * 17 + s * 31, false)
        else windowBay(f, s0, s1, y, y + high, style, paint, seed + k * 17 + s * 31)
        if (L === longest && portrait?.juliets?.some((j) => j.storey === s && j.at.includes(k))) juliet(f, (s0 + s1) / 2, Math.min(1.9, wide * 0.8), y + high * 0.22, 0.42, skin.trim, look.iron)
        if (portrait?.shutters && style === 'sash') shutters(f, s0, s1, first + s * high, first + (s + 1) * high, portrait.shutters)
        if (portrait?.stripes && s === storeys - 1) {
          const c = (s0 + s1) / 2, half = Math.min(1.15, wide * 0.46) * 1.05, y = first + s * high
          for (let t = 0.12; t < 0.95; t += 0.2) for (const [a, b] of [[s0, c - half], [c + half, s1]]) f.block(a, b, y + t * high, y + (t + 0.1) * high, 0, 0.03, portrait.stripes, 'ftu', LAYER.stucco)
        }
      }
    }
    if (portrait?.oriels && L === longest) for (const at of portrait.oriels.at) oriel(f, at * L, portrait.oriels.wide, first + portrait.oriels.from * high, high, portrait.oriels.storeys, skin, seed + Math.round(at * 100))
    if (!offices && L > 4) finish.parts?.drainpipe(f, 0.16, level, top - 0.45, skin.trim)
    if (homes) {
      if (kind === 'bokaap') {
        parapet(f, top, 0.5, skin, look.grand && L > 5 ? 'curved' : 'none')
        cornice(f, top - 0.45, skin.trim, 0.8, false)
        // The raised stoep in front of the door.
        if (L === longest) f.block(L * 0.08, L * 0.92, bottom, level + 0.02, 0, 1.15, hex(0xb9a48f), 'flrt', LAYER.concrete)
      } else if (kind === 'civic') cornice(f, top - 0.4, skin.trim, 1, true)
      return
    }
    /** The names of the places to eat along this front. False where one of them takes the spot of the building's own sign. */
    const named = (y: number, o: number, most: number) => {
      const boards = eateries.filter((p) => p.edge === i).map((p) => ({ which: p.index, from: p.row[p.from].s0, to: p.row[p.to].s1 }))
      if (venue && (L === longest || (faces === WALL.longStreet && L > 6))) boards.push({ which: BOARDS.indexOf(RESTAURANT), from: 0, to: L })
      for (const { which, from, to } of boards) board(f, (from + to) / 2, y, Math.min(most, (to - from) * 0.8), which, o)
      // Under a balcony the big board can't be read from the pavement, so there is a small one over the door too.
      if (balconied) for (const { which, from, to } of boards) board(f, (from + to) / 2, first - 0.61, 2.9, which, 0.12)
      return !boards.some(({ from, to }) => to > L / 2 - 2 && from < L / 2 + 2)
    }
    if (look.shop !== 'lobby') fascia(f, first, Math.min(0.62, streetStorey * 0.17), look.fascia ?? shade(look.shopFrame ?? skin.frame, 0.9), skin.trim)

    if (portrait?.band) for (let s = 1; s < storeys; s++) f.block(0, L, first + s * high - 0.16, first + s * high + 0.16, 0, 0.06, portrait.band, 'flrtu', LAYER.stucco)
    if (portrait?.eaves) f.block(-0.8, L + 0.8, top + 0.2, top + 0.5, -1, 1, portrait.eaves, 'fblrtu', LAYER.clayTiles)
    if (offices) {
      // Upright fins and floor bands catch the sun on otherwise flat blocks.
      if (portrait?.fins && L === longest) {
        const { colours, after, panels } = portrait.fins, from = first + high
        for (let k = after; k <= bays; k++) { const s = Math.min(L - 0.3, k * wide); f.block(s, s + 0.3, from, top + 0.4, 0, 1, colours[(k - after) % colours.length], 'flru', LAYER.stucco) }
        f.block(0, L, from - 0.2, from, 0, 1.1, shade(colour, 0.7), 'flrtu', LAYER.concrete)
        for (let s = 1; s < storeys; s++) {
          const y = first + s * high
          f.block(0, after * wide, y, y + 0.16, 0, 1, shade(colour, 0.6), 'flrtu', LAYER.concrete)
          for (let k = 0; k < after * 3; k++) f.block((k * wide) / 3 + 0.03, ((k + 1) * wide) / 3 - 0.03, y + 0.16, y + 1.05, 0.9, 0.96, (k + s) % 4 === 1 ? panels : hex(0xb9bdbc), 'fblrt', LAYER.stucco)
          for (let k = after; k < bays; k++) f.block(k * wide + 0.3, Math.min(L, (k + 1) * wide), y + high - 0.5, y + high - 0.4, 0.1, 0.8, hex(0x3a3d3f), 'ftu', LAYER.metal)
        }
      } else if (portrait?.crate) eggCrate(f, first, high, storeys, bays, portrait.crate.colour, portrait.crate.blinds)
      else if (portrait?.lattice && L === longest) lattice(f, first + 1.2, top, bays, colour, portrait.lattice)
      else if (portrait?.ribbed || portrait?.hoods || portrait?.boxes) { /* These bays draw their own depth. */ }
      else if (portrait?.louvres) louvres(f, first, high, storeys, bays, portrait.louvres)
      else if (look.grand) for (let k = 0; k <= bays; k++) f.block(Math.max(0, k * wide - 0.14), Math.min(L, k * wide + 0.14), first, top, 0, 0.32, colour, 'flr', skin.layer)
      else for (let s = 0; s <= storeys; s++) f.block(0, L, first + s * high - 0.12, first + s * high + 0.12, 0, 0.16, shade(colour, 1.1), 'flrtu', LAYER.concrete)
      f.block(0, L, top, top + 1, -0.25, 0.1, colour, 'fblrtu', skin.layer)
      const out = look.canopy && L > 6 ? Math.min(2.6, Math.max(1.2, ctx.pavement([(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]) - 0.5)) : 0
      const kerbside = Math.min(3, ctx.pavement([(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]) - 0.35)
      if (portrait?.arcade && faces === WALL.longStreet && L > 10 && kerbside > 1.4) arcade(f, first, kerbside, portrait.arcade, heightAt)
      else if (portrait?.ribbed && L > 6) wavyCanopy(f, first - 0.45, Math.min(2.6, Math.max(1.2, kerbside)), bays, shade(colour, 0.95))
      else if (out) canopy(f, first - 0.5, out, portrait?.boxes ?? shade(colour, 0.95))
      named(first - 0.62, out ? out + 0.09 : look.grand ? 0.36 : 0.2, 4.2)
      return
    }
    cornice(f, top - 0.36, portrait?.cornice ?? skin.trim, kind === 'victorian' ? 1.1 : 0.8, kind === 'victorian' && look.grand)
    // Raised strips between the windows.
    const half = portrait?.broad ?? 0.16
    if (portrait?.pilasters) for (let k = 0; k <= bays; k++) f.block(Math.max(0, k * wide - half), Math.min(L, k * wide + half), first, top - 0.36, 0, half > 0.16 ? 0.24 : 0.09, skin.trim, 'flr', LAYER.stucco)
    if (!portrait?.dormers || portrait.gables || portrait.balustrade) {
      const crest = portrait?.crest ? { ...skin, colour: portrait.crest } : skin
      parapet(f, top, kind === 'victorian' ? 0.75 : 0.6, crest, kind === 'victorian' && (!portrait?.gables || faces === WALL.longStreet || !!portrait.kind) ? look.gable : 'none', portrait?.gables, portrait?.balustrade, portrait?.gableAt)
    }
    if (kind === 'victorian' && look.grand && L > 5) quoins(f, first + 0.05, top - 0.5, skin.trim)
    if (balconied) {
      const room = ctx.pavement([(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2])
      const deep = portrait?.wraps ? 1.9 : Math.min(2.5, Math.max(1.1, room - 0.3))
      veranda(f, lace, first, high, { posts: look.iron, roof: look.ironRoof, tiers: balconied, deep, ...look.porch }, (p) => heightAt(p[0], p[2]), [meets(i, i + 1, deep), meets(i, i - 1, deep)])
      if (named(first + 0.14, deep + 0.03, 4.8) && L === longest) sign(f, first + 0.12, Math.min(4, L * 0.6), look.sign, deep + 0.03)
      return
    }
    const covered = (kind === 'deco' || portrait) && look.canopy && L > 5
    if (covered) canopy(f, first - 0.4, 1.9, colour)
    else if (look.awning > 0.4 && L > 3.5 && [0, L].every((s) => { const [x, , z] = f.at(s, 0, 1); return first - 1.5 > heightAt(x, z) + 1.75 })) awning(f, first - 0.75, hex(pick([0x2f5d4a, 0x8b2f33, 0xd09a3b, 0x2d5a86, 0x3a3f44], look.awning * 7 % 1)), look.awning > 0.7)
    if (named(covered ? first - 0.5 : first - 0.66, covered ? 1.99 : 0.13, 3.9) && L === longest && L > 4) sign(f, first - 0.68, Math.min(2.4, L * 0.5), look.sign)
  })

  if (portrait) b.ring.forEach((_, i) => {
    const e = edgeOf(b.ring, i)
    if (!hasVeranda(i)) return
    if (portrait.corner && e.len < 6 && facing(i) === WALL.longStreet) cornerTower(m, e, b.base + streetStorey, top, portrait, skin, detail)
    else if (portrait.dormers) dormerRoof(m, e, top, skin, portrait.dormers, detail, portrait.balustrade ? portrait.bays : undefined)
  })

  if (portrait?.turret) {
    const at = b.ring.findIndex((_, i) => Number(b.w[i]) >= WALL.street && Number(b.w[(i + b.ring.length - 1) % b.ring.length]) >= WALL.street)
    if (at >= 0) {
      const [p, q] = [edgeOf(b.ring, (at + b.ring.length - 1) % b.ring.length), edgeOf(b.ring, at)], len = Math.hypot(p.out[0] + q.out[0], p.out[1] + q.out[1])
      const out: Pt = [(p.out[0] + q.out[0]) / len, (p.out[1] + q.out[1]) / len], half = 1.9, c: Pt = [q.a[0] + out[0] * 0.4, q.a[1] + out[1] * 0.4]
      const dir: Pt = [-out[1], out[0]]
      cornerTower(m, { a: [c[0] - dir[0] * half, c[1] - dir[1] * half], b: [c[0] + dir[0] * half, c[1] + dir[1] * half], len: half * 2, dir, out }, b.base + streetStorey, top, { ...portrait, corner: 'dome', dormers: portrait.turret }, skin, detail)
    }
  }
  if (portrait?.pyramid) {
    const front = b.ring.map((_, i) => i).filter((i) => Number(b.w[i]) >= WALL.street).sort((i, j) => edgeOf(b.ring, j).len - edgeOf(b.ring, i).len)[0], f = new Face(m, edgeOf(b.ring, front)), L = f.len, y = top + 1
    const tip = f.at(L / 2, y + 4.6, -L / 2), ring = [f.at(0, y, 0), f.at(L, y, 0), f.at(L, y, -L), f.at(0, y, -L)]
    ring.forEach((p, i) => m.face(p, ring[(i + 1) % 4], tip, portrait.pyramid!, LAYER.gloss))
  }
  if (portrait?.crown) {
    const front = b.ring.map((_, i) => i).filter((i) => Number(b.w[i]) >= WALL.street)
      .sort((i, j) => offset(portrait.at, edgeOf(b.ring, i)) - offset(portrait.at, edgeOf(b.ring, j)))[0]
    if (front !== undefined) crownOn(m, edgeOf(b.ring, front), top, portrait.crown, skin)
  }
  const crown = heightOfRoof(kind, top)
  if (kind === 'house' && b.ring.length <= 6) hipRoof(m, b.ring, top, hex(pick(ROOFS, r())))
  else {
    roof(m, b.ring, crown, hex(pick(FLAT, r())), LAYER.bitumen)
    if (b.height > 9 && detail && !portrait?.dormers) clutter(m, b, crown, r)
  }
}
const heightOfRoof = (kind: Kind, top: number) => (kind === 'victorian' || kind === 'bokaap' ? top + 0.1 : top + 0.02)

/** Lift rooms, water tanks and air-conditioning units break up flat roofs. */
function clutter(m: Mesher, b: Building, y: number, r: () => number) {
  const { centre, axis, half } = orientedBox(b.ring)
  if (half[1] < 4) return
  const put = (s: number, t: number, size: V3, colour: Rgb, layer: number) => {
    const p: V3 = [centre[0] + axis[0] * s - axis[1] * t, y, centre[1] + axis[1] * s + axis[0] * t]
    m.box(p, axis, size, colour, 'fblrt', layer)
  }
  if (b.height > 16) put((r() - 0.5) * half[0] * 0.6, 0, [Math.min(9, half[0] * 0.7), 3, Math.min(6, half[1] * 0.8)], hex(0xb9b3a6), LAYER.concrete)
  for (let i = 0; i < 4; i++) put((r() - 0.5) * half[0] * 1.3, (r() - 0.5) * half[1] * 1.3, [1.1, 0.9, 0.9], hex(0xc9ccca), LAYER.metal)
}

function addFar(m: Mesher, b: City['far'][number], heart: Pt) {
  const kind = KINDS[b.k]
  const r = seeded(b.ring[0][0], b.ring[0][1])
  const colour = shade(hex(pick(PALETTE[kind], r())), 0.85 + r() * 0.12)
  const top = b.base + b.height
  b.ring.forEach((_, i) => {
    const e = edgeOf(b.ring, i)
    // These are only ever seen from inside the area, so walls facing away are left out.
    if (e.out[0] * (heart[0] - e.a[0]) + e.out[1] * (heart[1] - e.a[1]) < -250 * Math.hypot(...e.out)) return
    new Face(m, e).panel(0, e.len, b.base - 3, top, 0, colour, ROW[kind], [0, 0, Math.max(1, Math.round(e.len / 4.5)), Math.max(1, Math.round((b.height + 3) / 3.4))])
  })
  const tiles = hex(pick(ROOFS, r()))
  if (kind === 'house' && b.ring.length === 4) hipRoof(m, b.ring, top, tiles)
  else roof(m, b.ring, top, kind === 'house' ? tiles : hex(pick(FLAT, r())), LAYER.bitumen)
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

const NEAR_TILE = 90

export function buildBuildings(city: City) {
  const long = city.streets.filter((s) => s.name === 'Long Street')
  const pavement = (p: Pt) => Math.min(...long.flatMap((s) => s.line.slice(1).map((b, i) => distance(p, nearestOnSegment(p, s.line[i], b)) - s.width / 2)))
  const roads = city.streets.filter((s) => s.kind !== 'foot')
  const kerb = (p: Pt) => Math.min(...roads.flatMap((s) => (Math.abs(s.line[0][0] - p[0]) + Math.abs(s.line[0][1] - p[1]) > 600 ? [] : s.line.slice(1).map((b, i) => distance(p, nearestOnSegment(p, s.line[i], b)) - s.width / 2))))
  const paint = paintHouses(city.near.filter((b) => isHouse(b, KINDS[b.k])), (b) => seeded(b.ring[0][0], b.ring[0][1])())
  /** Builds a tile a few buildings at a time, until the clock passes `until`. Gives it back once it is whole. */
  const start = (list: Building[], detail: boolean) => {
    const m = new Mesher(detail), lace = new Mesher()
    let next = 0
    return (until = Infinity) => {
      do {
        if (next === list.length) return { solid: m.build(), lace: lace.empty ? null : lace.build(), footings: footings(m.blocks, city.ground.heightAt, city.collider) }
        addBuilding({ m, lace, detail, pavement, kerb, taken: (x, z) => city.collider.solidAt(x, 0, z), paint, heightAt: city.ground.heightAt }, list[next++])
      } while (performance.now() < until)
      return null
    }
  }
  const tile = (list: Building[], detail: boolean) => start(list, detail)()!
  // Full detail is heavy, so it is only built for a tile once the player gets close to it.
  const near = tiles(city.near, NEAR_TILE).map((list) => {
    const away = tile(list, false).solid
    const { center, radius } = away.boundingSphere!
    /** `shown` and `lace` are what is drawn now: plain walls, or the full shapes once the player is near. */
    const now: { shown: BufferGeometry; lace: BufferGeometry | null } = { shown: away, lace: null }
    return { away, now, close: () => tile(list, true), /** The same, spread over several pictures. */ closing: () => start(list, true), x: center.x, z: center.z, radius }
  })
  const far: BufferGeometry[] = tiles(city.far, 700).map((list) => {
    const m = new Mesher()
    for (const b of list) addFar(m, b, city.away?.heart ?? [0, 100])
    return m.build()
  })
  return { near, far }
}

export type NearTile = ReturnType<typeof buildBuildings>['near'][number]
