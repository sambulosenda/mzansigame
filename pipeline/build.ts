/** Step 2: turn data/raw into the compact files the game loads from public/city. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import Delatin from 'delatin'
import { AREA, RAW_DIR, toWorld } from './area'
import { SOURCE, loadBuildings } from './buildings'
import type { SourceBuilding } from './buildings'
import { buildTerrain } from './terrain'
import { distance, inside, nearestOnSegment, orientedBox, signedArea, simplify } from '../src/shared/geometry'
import type { Pt, Ring } from '../src/shared/geometry'
import { HEROES, KINDS, WALL, packRing, unpackRing } from '../src/shared/format'
import type { BuildingRow, CityFile, GroundFile, Hero, Kind, MountainFile, Paving, PropsFile, StreetRow, StreetsFile } from '../src/shared/format'

const OUT = 'public/city'
mkdirSync(OUT, { recursive: true })
const read = (name: string) => JSON.parse(readFileSync(`${RAW_DIR}/${name}.json`, 'utf8')) as any[]
const write = (name: string, data: unknown) => {
  const text = JSON.stringify(data)
  writeFileSync(`${OUT}/${name}.json`, text)
  console.log(`${name}.json ${(text.length / 1024).toFixed(0)} KB`)
}

const { heightAt } = buildTerrain()
const [west, north] = toWorld([AREA.playable.west, AREA.playable.north])
const [east, south] = toWorld([AREA.playable.east, AREA.playable.south])
const inPlay = ([x, z]: Pt, margin = 0) => x > west - margin && x < east + margin && z > north - margin && z < south + margin

// --- Ground -------------------------------------------------------------
const STEP = 20
const ground: GroundFile = {
  x: Math.floor(west / STEP) * STEP - STEP, z: Math.floor(north / STEP) * STEP - STEP, step: STEP,
  cols: Math.ceil((east - west) / STEP) + 4, rows: Math.ceil((south - north) / STEP) + 4, y: [],
}
for (let r = 0; r < ground.rows; r++)
  for (let c = 0; c < ground.cols; c++) ground.y.push(Math.round(heightAt([ground.x + c * STEP, ground.z + r * STEP]) * 10))
write('ground', ground)

// --- Mountain -----------------------------------------------------------
{
  const [x0, z0] = toWorld([AREA.terrain.west, AREA.terrain.north]), [x1, z1] = toWorld([AREA.terrain.east, AREA.terrain.south])
  const cell = 30, w = Math.floor((x1 - x0) / cell), h = Math.floor((z1 - z0) / cell)
  const gx1 = ground.x + (ground.cols - 1) * STEP, gz1 = ground.z + (ground.rows - 1) * STEP
  // Sink the coarse mesh under the detailed ground so it never pokes through.
  const under = (x: number, z: number) => x > ground.x + 15 && x < gx1 - 15 && z > ground.z + 15 && z < gz1 - 15
  const heights = Float32Array.from({ length: w * h }, (_, i) => {
    const c = i % w, r = Math.floor(i / w)
    const x = x0 + c * cell, z = z0 + r * cell
    const y = heightAt([x, z])
    return under(x, z) ? y - 14 : y < 1.5 ? -4 : y
  })
  const tin = new Delatin(heights, w, h)
  tin.run(7)
  const v: number[] = []
  for (let i = 0; i < tin.coords.length; i += 2) {
    const c = tin.coords[i], r = tin.coords[i + 1]
    v.push(Math.round(x0 + c * cell), Math.round(tin.heightAt(c, r)), Math.round(z0 + r * cell))
  }
  const f: number[] = []
  for (let i = 0; i < tin.triangles.length; i += 3) {
    const tri = [...tin.triangles.slice(i, i + 3)]
    if (!tri.every((t) => under(v[t * 3], v[t * 3 + 2]))) f.push(...tri)
  }
  console.log('mountain triangles', f.length / 3)
  write('mountain', { v, f } satisfies MountainFile)
}

// --- Streets ------------------------------------------------------------
const DEFAULT_WIDTH: Record<string, number> = {
  primary: 10, secondary: 10, tertiary: 10.5, residential: 7.5, living_street: 6, service: 4.5, pedestrian: 6,
}
/** Kerb-to-kerb widths where the map has none or only counts one lane. */
const KNOWN_WIDTH: Record<string, number> = { 'Long Street': 11, 'Lower Long Street': 11 }

const segments = read('streets').filter((s) => s.subtype === 'road' && s.geometry.type === 'LineString')
const streets: (StreetRow & { line: Pt[]; cls: string })[] = segments.flatMap((s) => {
  const width = DEFAULT_WIDTH[s.class]
  if (!width || s.subclass === 'driveway' || s.subclass === 'parking_aisle') return []
  const line = (s.geometry.coordinates as number[][]).map(toWorld)
  if (!line.some((p) => inPlay(p))) return []
  const shut = (way: string) => (s.access_restrictions ?? []).some((a: any) => a.access_type === 'denied' && a.when?.heading === way && !a.when.mode && !a.when.using)
  if (shut('forward') && !shut('backward')) line.reverse()
  const name = s.names?.primary as string | undefined
  return [{
    n: name, line, cls: s.class, p: packRing(line),
    w: Math.round((KNOWN_WIDTH[name ?? ''] ?? Math.min(14, s.width_rules?.[0]?.value ?? width)) * 10),
    k: s.class === 'pedestrian' ? 'foot' as const : s.class === 'service' ? 'service' as const : 'road' as const,
    ...(shut('forward') !== shut('backward') ? { oneway: 1 as const } : {}),
  }]
})

/** Joins one-way pieces end to start into a single line. */
function stitch(name: string) {
  const pieces = streets.filter((s) => s.n === name).map((s) => s.line)
  const startsAtAnEnd = (p: Pt[]) => pieces.some((q) => q !== p && distance(q[q.length - 1], p[0]) < 1)
  const line = [...(pieces.find((p) => !startsAtAnEnd(p)) ?? pieces[0])]
  for (let next; (next = pieces.find((p) => distance(p[0], line[line.length - 1]) < 1)); ) {
    pieces.splice(pieces.indexOf(next), 1)
    line.push(...next.slice(1))
  }
  return line
}


/** Distance and direction to the nearest street, with roads preferred over lanes. */
function nearestStreet(p: Pt, only?: string) {
  let best = { d: Infinity, to: p, name: '' }
  for (const s of streets) {
    if (only && s.n !== only) continue
    for (let i = 0; i + 1 < s.line.length; i++) {
      const q = nearestOnSegment(p, s.line[i], s.line[i + 1])
      const d = distance(p, q)
      if (d < best.d) best = { d, to: q, name: s.n ?? '' }
    }
  }
  return best
}

// --- Buildings ----------------------------------------------------------
const HERO_NAMES: Record<string, Hero> = {
  'Long Street Baths': 'baths', 'Palm Tree Mosque': 'palmMosque', 'Old Town House Museum': 'townHouse',
  'Central Methodist Church': 'methodist', 'South African Sendinggestig Museum': 'sendinggestig',
  'Evangelical Lutheran Church Strand Street': 'lutheran', "St. George's Cathedral": 'stGeorges',
  'Mutual Heights': 'mutual', 'Auwal Masjid': 'auwal',
  'Standard Bank': 'standardBank', 'Groote Kerk': 'grooteKerk', 'Mosque Shafie': 'shafee',
}
/** The Noor el Hamedia Mosque, Long and Dorp Street. The map marks its minaret but doesn't name the building. */
const NOOR: Pt = [-119, 115]
/** The old Imperial Hotel, Long and Shortmarket Street: unnamed on the map. */
const IMPERIAL: Pt = [108, -88]
/** The colourful streets west of Buitengracht: Rose, Chiappini, Pentz and upper Wale. */
const BO_KAAP: Ring = ([
  [18.4167, -33.9243], [18.4189, -33.9181], [18.4148, -33.9166], [18.4118, -33.9205], [18.4130, -33.9248],
]).map(toWorld)

const clockwise = (ring: Ring) => (signedArea(ring) > 0 ? ring : [...ring].reverse())
const mid = (r: Ring): Pt => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length]
/** Drawn as one block on the map, but two different fronts in photographs: cut across the middle of their long sides. */
const PAIRS: Pt[] = [[169, 28]] // Market House and the white block beside it, on Greenmarket Square.
const halve = (b: SourceBuilding): SourceBuilding[] => {
  if (b.ring.length !== 4 || !PAIRS.some((p) => inside(p, b.ring))) return [b]
  const [p, q, r, s] = distance(b.ring[0], b.ring[1]) > distance(b.ring[1], b.ring[2]) ? b.ring : [...b.ring.slice(1), b.ring[0]]
  const half = (a: Pt, c: Pt): Pt => [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], m = half(p, q), n = half(r, s)
  return [{ ...b, ring: [p, m, n, s] }, { ...b, id: `${b.id}/b`, ring: [m, q, r, n] }]
}
/** The part of a shape on the left of the line through `p` heading `d`, as seen on a map with z pointing down. */
const cutBy = (ring: Ring, p: Pt, d: Pt): Ring => ring.flatMap((a, i) => {
  const b = ring[(i + 1) % ring.length], side = (q: Pt) => (q[0] - p[0]) * d[1] - (q[1] - p[1]) * d[0], u = side(a), v = side(b), t = u / (u - v || 1)
  const cross: Pt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  return u >= 0 ? (v >= 0 ? [a] : [a, cross]) : v >= 0 ? [cross] : []
})
/**
 * The hotel block on Adderley Street is one shape on the map, but photographs show seven narrow old fronts with
 * the tower standing behind them. Widths and heights are read off the photographs, from the sea end up the hill.
 */
const ROW = { at: [260, 180] as Pt, from: [240.4, 138.7] as Pt, to: [197, 187.1] as Pt, deep: 14, fronts: [[14, 24], [6.5, 19], [8.5, 15.5], [7, 18], [8.5, 15.5], [13.5, 27], [7.1, 23]] }
const BEHIND = '/behind'
const splitRow = (b: SourceBuilding): SourceBuilding[] => {
  if (!inside(ROW.at, b.ring)) return [b]
  const len = distance(ROW.from, ROW.to), u: Pt = [(ROW.to[0] - ROW.from[0]) / len, (ROW.to[1] - ROW.from[1]) / len], into: Pt = [-u[1], u[0]]
  const sign = (ROW.at[0] - ROW.from[0]) * into[0] + (ROW.at[1] - ROW.from[1]) * into[1] > 0 ? 1 : -1, n: Pt = [into[0] * sign, into[1] * sign]
  const at = (s: number, t: number): Pt => [ROW.from[0] + u[0] * s + n[0] * t, ROW.from[1] + u[1] * s + n[1] * t]
  /** Keeps what lies further than `t` from the street, or further than `s` along it. */
  const beyond = (ring: Ring, p: Pt, way: Pt) => cutBy(ring, p, [-way[1], way[0]])
  const back: Pt = [-n[0], -n[1]], down: Pt = [-u[0], -u[1]], strip = beyond(b.ring, at(0, ROW.deep), back)
  let s = -20
  const fronts = ROW.fronts.map(([wide, height], i) => {
    const from = s, to = (s = i === ROW.fronts.length - 1 ? 999 : (i ? s : 0) + wide)
    return { ...b, name: undefined, id: `${b.id}/${i}`, height, ring: beyond(beyond(strip, at(from, 0), u), at(to, 0), down) }
  })
  return [...fronts, { ...b, id: b.id + BEHIND, ring: beyond(b.ring, at(0, ROW.deep), n) }]
}
/** Mapped as a building, but it is a passage with a roof on posts: the flower sellers stand under it. */
const FLOWER_MARKET = 'Trafalgar Place Flower Market'
const mapped = loadBuildings(), flowerMarket = mapped.find((b) => b.name === FLOWER_MARKET)!.ring
const all = mapped.filter((b) => b.name !== FLOWER_MARKET).flatMap(halve).flatMap(splitRow).map((b) => ({ ...b, ring: clockwise(b.ring), at: mid(b.ring) }))
const near = untangle(all.filter((b) => b.ring.some((p) => inPlay(p)) && Math.abs(signedArea(b.ring)) > 8))
const far = all.filter((b) => !b.ring.some((p) => inPlay(p)))

/**
 * The map sometimes draws a tower inside its own podium. Drop inner shapes that would be
 * swallowed, and pull taller ones in slightly so their walls don't flicker against the podium's.
 */
function untangle<T extends { ring: Ring; height: number; at: Pt }>(list: T[]): T[] {
  return list.flatMap((b) => {
    const area = Math.abs(signedArea(b.ring))
    const around = list.find((o) => o !== b && Math.abs(signedArea(o.ring)) > area && inside(b.at, o.ring)
      && b.ring.filter((p) => inside([p[0] + (b.at[0] - p[0]) * 0.05, p[1] + (b.at[1] - p[1]) * 0.05], o.ring)).length >= b.ring.length * 0.7)
    if (!around) return [b]
    if (b.height < around.height + 1.5) return []
    const pull = 0.2 / Math.sqrt(area)
    return [{ ...b, ring: b.ring.map(([x, z]): Pt => [x + (b.at[0] - x) * pull * 2, z + (b.at[1] - z) * pull * 2]) }]
  })
}

const CELL = 25
const index = new Map<string, typeof near>()
for (const b of near) {
  const xs = b.ring.map((p) => p[0]), zs = b.ring.map((p) => p[1])
  for (let x = Math.floor(Math.min(...xs) / CELL); x <= Math.floor(Math.max(...xs) / CELL); x++)
    for (let z = Math.floor(Math.min(...zs) / CELL); z <= Math.floor(Math.max(...zs) / CELL); z++) {
      const key = `${x},${z}`
      index.set(key, [...(index.get(key) ?? []), b])
    }
}
const buildingAt = (p: Pt, except?: SourceBuilding) =>
  index.get(`${Math.floor(p[0] / CELL)},${Math.floor(p[1] / CELL)}`)?.find((b) => b !== except && inside(p, b.ring))

/** Metres from a street's middle to the closest building on either side, ignoring stray corners. */
function roomBeside(line: Pt[]) {
  const reach: number[] = []
  for (let i = 1; i < line.length; i++) {
    const len = distance(line[i - 1], line[i]), dx = (line[i][0] - line[i - 1][0]) / len, dz = (line[i][1] - line[i - 1][1]) / len
    for (let d = 2; d < len; d += 4)
      for (const side of [-1, 1]) {
        let out = 1
        const at = (o: number): Pt => [line[i - 1][0] + dx * d - dz * o * side, line[i - 1][1] + dz * d + dx * o * side]
        while (out < 12 && !buildingAt(at(out))) out += 0.25
        reach.push(out)
      }
  }
  reach.sort((a, b) => a - b)
  return reach[Math.floor(reach.length * 0.15)] ?? 12
}
// Leave at least two metres of pavement in front of the shops.
for (const s of streets) if (s.k === 'road') s.w = Math.round(Math.min(s.w, Math.max(36, (roomBeside(s.line) - 2.1) * 20)))
// Adderley Street is mapped as two one-way halves. Each has two lanes, with a paved strip between the halves; below Strand Street they part and widen.
const adderley = streets.filter((s) => s.n === 'Adderley Street' && s.oneway)
const heading = (line: Pt[]) => Math.sign(line[line.length - 1][0] - line[0][0])
const gapTo = (p: Pt, others: typeof adderley) => others.flatMap((s) => s.line.slice(1).map((b, i) => nearestOnSegment(p, s.line[i], b))).reduce((best, q) => (distance(p, q) < distance(p, best) ? q : best), [1e6, 0] as Pt)
for (const s of adderley) {
  const m = s.line[s.line.length >> 1], apart = distance(m, gapTo(m, adderley.filter((o) => heading(o.line) !== heading(s.line))))
  s.w = apart < 14 ? 70 : 100
}
write('streets', {
  streets: streets.map(({ line, cls, ...row }) => row), route: packRing(stitch('Long Street')),
} satisfies StreetsFile)

function wallDigits(b: (typeof near)[number]) {
  return b.ring.map((a, i) => {
    const c = b.ring[(i + 1) % b.ring.length]
    const len = distance(a, c)
    if (len < 0.5) return WALL.party
    const m: Pt = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]
    const out: Pt = [(c[1] - a[1]) / len, -(c[0] - a[0]) / len]
    const probe = (d: number): Pt => [m[0] + out[0] * d, m[1] + out[1] * d]
    if (distance(m, nearestOnSegment(m, ROW.from, ROW.to)) < 0.5) return WALL.street
    // The hotel tower's windows look out over the low fronts it stands behind.
    if (buildingAt(probe(0.6), b)) return b.id.endsWith(BEHIND) && len > 40 ? WALL.side : WALL.party
    const faces = (only?: string) => {
      const s = nearestStreet(m, only)
      if (s.d > (only ? 15 : 20)) return false
      const dot = ((s.to[0] - m[0]) * out[0] + (s.to[1] - m[1]) * out[1]) / (s.d || 1)
      return dot > 0.7 && !buildingAt(probe(s.d / 2), b)
    }
    if (faces('Long Street')) return WALL.longStreet
    return faces() ? WALL.street : WALL.side
  }).join('')
}

const CIVIC = /museum|library|court|assembly|hall|cathedral|church|kerk|mosque|mas?jie?d|gallery|school|parliament/i
function kindOf(b: (typeof near)[number], walls: string): Kind {
  if (HERO_NAMES[b.name ?? ''] || CIVIC.test(b.name ?? '')) return 'civic'
  if (b.height > 42) return 'tower'
  if (inside(b.at, BO_KAAP) && b.height < 11) return 'bokaap'
  // Rows of balconied Victorians survive above Strand Street; below it the street is offices.
  if (walls.includes(String(WALL.longStreet)) && b.at[1] > -330 && b.height < 18.5) return 'victorian'
  if (b.height > 20) return 'office'
  const undercbd = b.at[0] - b.at[1] * -0.2 > -300 && b.at[1] < 420
  if (b.height < 8 && !undercbd) return 'house'
  return walls.includes(String(WALL.street)) ? (b.height < 9 ? 'shop' : 'deco') : 'plain'
}

/** Buildings start at their lowest corner so nothing floats on a slope. */
function row(b: SourceBuilding, ring: Ring, kind: Kind, w: string): BuildingRow {
  const levels = ring.map(heightAt)
  const low = Math.min(...levels), high = Math.max(...levels)
  const hero = HEROES.indexOf(inside(NOOR, ring) ? 'noor' : inside(IMPERIAL, ring) ? 'imperial' : HERO_NAMES[b.name ?? ''])
  return {
    p: packRing(ring), g: Math.round(low * 10), h: Math.round((b.height + (high - low) / 2) * 10),
    k: KINDS.indexOf(kind), w, ...(hero >= 0 ? { hero } : {}),
  }
}

const nearRows = near.map((b) => {
  const w = wallDigits(b)
  const kind = kindOf(b, w)
  // Long Street's balconied rows are at least two storeys; the satellite flattens the narrow ones.
  if (kind === 'victorian' && b.heightFrom !== 'laser' && b.heightFrom !== 'surveyed' && b.heightFrom !== 'floors') b.height = Math.max(b.height, 7.8)
  return row(b, b.ring, kind, w)
})
const farRows = far.flatMap((b) => {
  const box = orientedBox(b.ring)
  const area = Math.abs(signedArea(b.ring))
  if (area < 60 || (b.height < 6 && area < 90)) return []
  const { centre: [cx, cz], axis: [ux, uz], half: [hl, hw] } = box
  const rect: Ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [cx + ux * hl * s - uz * hw * t, cz + uz * hl * s + ux * hw * t])
  const ring = area / box.area > 0.65 ? rect : clockwise(simplify(b.ring, 3))
  return [row(b, clockwise(ring), b.height > 42 ? 'tower' : b.height > 14 ? 'office' : 'house', '1'.repeat(ring.length))]
})
write('buildings', { source: SOURCE, near: nearRows, far: farRows } satisfies CityFile)

const count = (list: string[]) => JSON.stringify(Object.fromEntries([...new Set(list)].map((k) => [k, list.filter((x) => x === k).length])))
console.log('near', nearRows.length, 'of', all.filter((b) => b.ring.some((p) => inPlay(p))).length, count(nearRows.map((r) => KINDS[r.k])), 'heights', count(near.map((b) => b.heightFrom)))
console.log('far', farRows.length, 'heroes', nearRows.filter((r) => r.hero !== undefined).map((r) => HEROES[r.hero!]).join(' '))
console.log('Long Street frontage', near.filter((_, i) => nearRows[i].w.includes('3')).map((b) => `${b.height.toFixed(0)}${b.heightFrom[1]}`).join(' '))

// --- Adderley Street and St George's Mall -------------------------------
/** Brick paving from wall to wall, and what stands on it in photographs (docs/reference-photos.md). */
function adderleyAndTheMall(props: PropsFile, put: (list: number[], p: Pt) => void, blocked: (p: Pt) => boolean) {
  type Row = { p: Pt; u: Pt; l: number; r: number }
  const go = (p: Pt, d: Pt, by: number): Pt => [p[0] + d[0] * by, p[1] + d[1] * by], right = ([x, z]: Pt): Pt => [-z, x]
  const wheeled = streets.filter((s) => s.k !== 'foot'), gap = (p: Pt, s: (typeof streets)[number]) => Math.min(...s.line.slice(1).map((b, i) => distance(p, nearestOnSegment(p, s.line[i], b)))) - s.w / 20
  /** Clear of every road but the named one by `room` metres. */
  const clear = (p: Pt, room: number, but = '') => wheeled.every((s) => s.n === but || gap(p, s) > room)
  /** Steps along a line, measuring each spot, and splits it where the measure says no. */
  const walk = (line: Pt[], measure: (p: Pt, u: Pt) => { l: number; r: number } | null): Row[][] => {
    const parts: Row[][] = []
    let open = false
    for (let i = 1; i < line.length; i++) {
      const len = distance(line[i - 1], line[i]), u: Pt = [(line[i][0] - line[i - 1][0]) / len, (line[i][1] - line[i - 1][1]) / len]
      for (let d = 0; d < len; d += 0.5) {
        const p = go(line[i - 1], u, d), m = measure(p, u)
        if (m && !open) parts.push([])
        if (m) parts[parts.length - 1].push({ p, u, ...m })
        open = !!m
      }
    }
    return parts.filter((part) => part.length > 5)
  }
  /** Metres to the first wall on one side; where a side street opens there is none. */
  const toWall = (p: Pt, d: Pt, from: number, most: number) => { for (let o = from; o < most; o += 0.25) if (blocked(go(p, d, o))) return o + 0.2; return null }
  const pave = (k: Paving, rows: Row[]) => {
    const keep = rows.filter((row, i) => {
      const near = [rows[i - 1], rows[i + 1]]
      return i % 10 === 0 || near.some((n) => !n || Math.abs(n.l - row.l) > 0.4 || Math.abs(n.r - row.r) > 0.4)
    })
    props.paved.push({ k, l: packRing(keep.map(({ p, u, l }) => go(p, right(u), l))), r: packRing(keep.map(({ p, u, r }) => go(p, right(u), r))) })
  }
  const put3 = (list: number[], p: Pt, u: Pt) => list.push(Math.round(p[0] * 10), Math.round(p[1] * 10), Math.round((Math.atan2(u[1], u[0]) * 180) / Math.PI))
  const squares = props.squares.map((r) => unpackRing(r))
  const taken: Pt[] = []
  /** Room to stand something here, away from walls, roads and everything already placed. */
  const free = (p: Pt, room: number, kerb = room + 0.8) => [[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]].every(([x, z]) => !blocked([p[0] + x, p[1] + z])) && clear(p, kerb) && taken.every((t) => distance(t, p) > room + 1) && !!taken.push(p)

  // St George's Mall: wall to wall, with a break wherever a road crosses.
  let count = 0
  for (const s of streets.filter((s) => s.k === 'foot' && s.n === "Saint George's Mall")) {
    let l = -8, r = 8
    for (const rows of walk(s.line, (p, u) => {
      if (!clear(p, 0.15) || squares.some((q) => inside(p, q))) return null
      const n = right(u)
      l = -(toWall(p, [-n[0], -n[1]], 1, 13) ?? -l)
      r = toWall(p, n, 1, 13) ?? r
      return { l, r }
    })) {
      pave('mall', rows)
      // Kiosks first, then lanterns, trees in two rows, traders between the trees, and benches facing in.
      const spot = (d: number, off: number) => { const row = rows[Math.round(d * 2)]; return row && Math.abs(off) < Math.min(-row.l, row.r) - 1.6 ? { at: go(row.p, right(row.u), off), u: row.u } : null }
      const long = rows.length / 2
      for (let d = 7; d < long - 4; d += 46) { const k = spot(d, count++ % 2 ? 1.2 : -1.2); if (k && free(k.at, 2)) put3(props.kiosks, k.at, k.u) }
      for (let d = 4; d < long; d += 17) { const k = spot(d, Math.round(d / 17) % 2 ? 4.7 : -4.7); if (k && free(k.at, 0.6)) put3(props.lanterns, k.at, k.u) }
      for (let d = 3; d < long - 2; d += 8.5) for (const side of [-3.6, 3.6]) { const k = spot(d, side); if (k && free(k.at, 1.1)) put(props.trees, k.at) }
      for (let d = 7.2; d < long - 3; d += 8.5) for (const side of [-4, 4]) {
        const k = spot(d, side), n = Math.round(d + (side > 0 ? 3 : 0))
        if (k && n % 3 === 1 && free(k.at, 1.9)) put3(props.stalls, k.at, side > 0 ? [-k.u[0], -k.u[1]] : k.u)
        else if (k && n % 3 === 2 && free(k.at, 0.9)) put(props.benches, k.at)
      }
      for (let d = 14; d < long; d += 34) { const k = spot(d, d % 4 ? 5.6 : -5.6); if (k && free(k.at, 0.5)) put(props.bins, k.at) }
      // Bollards keep cars out at both ends.
      for (const end of [rows[1], rows[rows.length - 2]]) for (let o = end.l + 1.5; o < end.r - 1; o += 2.2) { const p = go(end.p, right(end.u), o); if (!blocked(p)) put(props.bollards, p) }
    }
  }

  /** Pieces that run into each other, as one line, so the paving has no seams. */
  const chain = (pieces: Pt[][]) => {
    const left = [...pieces], out: Pt[][] = []
    while (left.length) {
      let line = left.shift()!
      for (let k; (k = left.findIndex((q) => distance(q[0], line[line.length - 1]) < 0.3 || distance(q[q.length - 1], line[0]) < 0.3)) >= 0; ) {
        const [q] = left.splice(k, 1)
        line = distance(q[0], line[line.length - 1]) < 0.3 ? [...line, ...q.slice(1)] : [...q, ...line.slice(1)]
      }
      out.push(line)
    }
    return out
  }
  const middleOf = (p: Pt, s: (typeof streets)[number]) => gap(p, s) + s.w / 20
  /** Half the width of the piece of road this point is on. */
  const halfAt = (p: Pt, among: typeof streets) => among.reduce((a, b) => (middleOf(p, b) < middleOf(p, a) ? b : a)).w / 20
  const [up, down] = [-1, 1].map((way) => adderley.filter((s) => heading(s.line) === way)), name = 'Adderley Street'
  // Adderley Street's pavements, from the kerb to the shops.
  for (const half of [up, down]) for (const line of chain(half.map((s) => s.line))) {
    let r = 0
    // Traffic keeps left, so the shops are on the left of each half.
    for (const rows of walk(line, (p, u) => {
      const n = right(u), kerb = halfAt(p, half) + 0.17, wall = toWall(p, [-n[0], -n[1]], kerb, kerb + 16)
      if (!clear(go(p, n, -kerb - 2), 3.4, name)) return null
      r = wall ?? r
      return r > kerb + 1 ? { l: -r, r: -kerb } : null
    })) {
      pave('side', rows)
      const edge = (row: Row, out: number) => go(row.p, right(row.u), row.r - out)
      for (let i = 14; i < rows.length - 8; i += 24) if (rows[i].r - rows[i].l > 4.5 && free(edge(rows[i], 1.2), 0.9, 1)) put(props.trees, edge(rows[i], 1.2))
      for (let i = 30; i < rows.length - 8; i += 96) if (free(edge(rows[i], 0.7), 0.4, 0.6)) put(props.bins, edge(rows[i], 0.7))
    }
  }
  // The strip between the two halves: flush brick with lamps, trees below Darling Street, and planting where it widens towards the sea.
  for (const line of chain(down.map((s) => s.line))) for (const rows of walk(line, (p, u) => {
    const q = gapTo(p, up), wide = distance(p, q), n = right(u), here = halfAt(p, down), there = halfAt(q, up)
    if ((q[0] - p[0]) * n[0] + (q[1] - p[1]) * n[1] < 0 || !clear(go(p, n, wide / 2), 4, name)) return null
    return wide - here - there > 1.2 && wide < 34 ? { l: here, r: wide - there } : null
  })) {
    const mean = rows.reduce((t, x) => t + x.r - x.l, 0) / rows.length
    pave(mean > 6 ? 'garden' : 'median', rows)
    for (let i = 10; i < rows.length - 6; i += 22) {
      const { p, u, l, r } = rows[i], at = go(p, right(u), (l + r) / 2)
      if (i % 44 === 10) { if (free(at, 0.3, 0.4)) put3(props.masts, at, u) } else if (at[1] < 100 && free(at, 0.4, 0.5)) put(props.trees, at)
      if (mean > 6 && i % 44 === 10) for (const k of [0.25, 0.75]) { const q = go(p, right(u), l + (r - l) * k); if (r - l > 9 && free(q, 1)) put(props.palms, q) }
    }
  }

  // Flower sellers down both sides of the passage, and out on the pavement in front of it.
  const box = orientedBox(flowerMarket), u: Pt = box.axis, street: Pt = [327.5, 42]
  const out = Math.sign((street[0] - box.centre[0]) * u[0] + (street[1] - box.centre[1]) * u[1]) || 1, n = right(u)
  const ends = [-box.half[0], box.half[0]].map((d) => go(box.centre, u, d)), edge = (by: number) => packRing(ends.map((p) => go(p, n, by * box.half[1])))
  props.paved.push({ k: 'side', l: edge(-1), r: edge(1) })
  for (let d = -box.half[0] + 2; d < box.half[0] + 5; d += 4) for (const side of d < box.half[0] - 1 ? [-2.7, 2.7] : [-4.4, 0, 4.4]) {
    const p = go(go(box.centre, u, d * out), n, side)
    if (!blocked(p) && clear(p, 1.2)) {
      // Each stall's front is on the right of the way it is laid out.
      const under = d < box.half[0] - 1, front: Pt = under ? [-n[0] * Math.sign(side), -n[1] * Math.sign(side)] : [u[0] * out, u[1] * out]
      put3(props.flowers, p, [front[1], -front[0]])
    }
  }
  console.log('paved', props.paved.map((p) => `${p.k}${p.l.length / 2}`).join(' '), 'kiosks', props.kiosks.length / 3, 'flowers', props.flowers.length / 3, 'lanterns', props.lanterns.length / 3, 'masts', props.masts.length / 3)
}

// --- Street furniture ---------------------------------------------------
{
  const props: PropsFile = { trees: [], palms: [], lamps: [], signals: [], stalls: [], minarets: [], crossings: [], benches: [], bins: [], bollards: [], stops: [], squares: [], greens: [], paved: [], kiosks: [], flowers: [], lanterns: [], masts: [], flowerMarket: packRing(clockwise(flowerMarket)) }
  const put = (list: number[], p: Pt) => { if (inPlay(p)) list.push(Math.round(p[0] * 10), Math.round(p[1] * 10)) }
  const blocked = (p: Pt) => near.some((b) => inside(p, b.ring))
  for (const t of read('land')) {
    if (t.class === 'tree') put(props.trees, toWorld(t.geometry.coordinates))
    if (t.class === 'tree_row' && t.geometry.type === 'LineString') {
      const line = t.geometry.coordinates.map(toWorld) as Pt[]
      for (let i = 0; i + 1 < line.length; i++) {
        const n = Math.max(1, Math.round(distance(line[i], line[i + 1]) / 9))
        for (let k = 0; k < n; k++) put(props.trees, [line[i][0] + ((line[i + 1][0] - line[i][0]) * k) / n, line[i][1] + ((line[i + 1][1] - line[i][1]) * k) / n])
      }
    }
  }
  // Kerbside trees above Orphan Lane, missing from the map but plain in photographs (docs/reference-photos.md).
  for (const p of [[-386, 414], [-392, 420], [-399, 426]] as Pt[]) put(props.trees, p)
  // The row of palms on the pavement in front of the Auwal Mosque, as in photographs.
  for (const p of [[-350.3, -67.9], [-346.7, -64.5], [-343, -61.1], [-338.6, -57.1], [-334.6, -53.3]] as Pt[]) put(props.palms, p)
  for (const t of read('infrastructure')) {
    if (t.geometry.type !== 'Point') continue
    const p = toWorld(t.geometry.coordinates)
    if (t.class === 'street_lamp') put(props.lamps, p)
    if (t.class === 'traffic_signals') put(props.signals, p)
    if (t.class === 'minaret') put(props.minarets, p)
    if (t.class === 'crossing') put(props.crossings, p)
    if (t.class === 'bench') put(props.benches, p)
    if (t.class === 'waste_basket') put(props.bins, p)
    if (t.class === 'bus_stop' && inPlay(p) && !/hop/i.test(t.names?.primary ?? '')) props.stops.push({ n: t.names?.primary, x: Math.round(p[0] * 10), z: Math.round(p[1] * 10) })
  }
  for (const t of read('land_use')) {
    const rings = t.geometry.type === 'Polygon' ? [t.geometry.coordinates[0]] : t.geometry.type === 'MultiPolygon' ? t.geometry.coordinates.map((g: any) => g[0]) : []
    for (const r of rings as number[][][]) {
      const ring = r.slice(0, -1).map(toWorld)
      if (Math.abs(signedArea(ring)) > 60_000) continue
      if (/park|garden|grass|village_green|pitch/.test(t.class)) props.greens.push(packRing(clockwise(ring)))
      if (/pedestrian|plaza/.test(t.class)) props.squares.push(packRing(clockwise(ring)))
    }
  }
  // Greenmarket Square: the cobbled block between Shortmarket and Longmarket Streets, with Burg Street's footway through the middle.
  // The map has the lanes around it but not the square, so its corners are where they cross.
  const [w, n, e, south]: Pt[] = [[82.3, -15], [120.3, -57.6], [174.9, -9], [137.2, 33]]
  const along = distance(w, n), wide = distance(n, e), [ux, uz] = [(n[0] - w[0]) / along, (n[1] - w[1]) / along]
  /** `s` metres from the Longmarket side, `t` from the hotel side. */
  const on = (s: number, t: number): Pt => [w[0] + ux * s + ((e[0] - n[0]) * t) / wide, w[1] + uz * s + ((e[1] - n[1]) * t) / wide]
  props.squares.push(packRing(clockwise([w, n, e, south])))
  // Trees as they stand in photographs from the roof on the Shortmarket side (docs/reference-photos.md).
  const shade: Pt[] = [[7, 9], [8, 20], [16, 12], [7, 30], [20, 39], [31, 39], [43, 39], [8, 67], [18, 67], [28, 67], [38, 67], [48, 67], [51, 9], [52, 22], [51, 52]]
  for (const [s, t] of shade) if (!blocked(on(s, t))) put(props.trees, on(s, t))
  for (let s = 6; s < along - 5; s += 4.4)
    for (const t of [12, 19.5, 27, 47, 54.5, 61.5]) {
      const p = on(s, t)
      const clear = [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].every(([dx, dz]) => !blocked([p[0] + dx, p[1] + dz])) && !shade.some(([a, b]) => distance([a, b], [s, t]) < 2.4)
      const road = streets.some((r) => r.k !== 'foot' && r.line.some((q, i) => i && distance(p, nearestOnSegment(p, r.line[i - 1], q)) < r.w / 20 + 2.5))
      if (clear && !road) props.stalls.push(Math.round(p[0] * 10), Math.round(p[1] * 10), Math.round((Math.atan2(uz, ux) * 180) / Math.PI))
    }
  // Stubby bollards keep cars off the cobbles.
  for (let t = 3; t < wide - 2; t += 2.6) for (const s of [3.4, along - 3.4]) if (!blocked(on(s, t))) put(props.bollards, on(s, t))
  for (let s = 6; s < along - 5; s += 2.6) for (const t of [3.6, wide - 3.6]) if (!blocked(on(s, t))) put(props.bollards, on(s, t))
  adderleyAndTheMall(props, put, blocked)
  console.log('trees', props.trees.length / 2, 'signals', props.signals.length / 2, 'lamps', props.lamps.length / 2, 'stalls', props.stalls.length / 3, 'square', along.toFixed(0), wide.toFixed(0))
  write('props', props)
}

{
  const known = near.filter((b) => b.heightFrom === 'laser' && b.floors)
  const per = known.map((b) => b.height / b.floors!).sort((a, b) => a - b)
  console.log('metres a floor where both are known', per.length, [0.1, 0.5, 0.9].map((q) => per[Math.floor(per.length * q)]?.toFixed(1)).join(' '))
}
