/**
 * Step 2 for the Sea Point Promenade: turns data/raw-seapoint into the files the game loads from public/seapoint when
 * someone goes there. Run with PLACE=seapoint.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import Delatin from 'delatin'
import { AREA, PLACE, RAW_DIR, toWorld } from './area'
import { SOURCE, loadBuildings } from './buildings'
import { buildTerrain } from './terrain'
import { distance, inside, nearestOnSegment, orientedBox, signedArea, simplify } from '../src/shared/geometry'
import type { Pt, Ring } from '../src/shared/geometry'
import { KINDS, WALL, packRing } from '../src/shared/format'
import type { BuildingRow, CityFile, GroundFile, Kind, MountainFile, PropsFile, ShoreFile, StreetRow, StreetsFile } from '../src/shared/format'

if (PLACE !== 'seapoint') throw new Error('Run this with PLACE=seapoint, or it would read the wrong part of the map.')
const OUT = 'public/seapoint'
mkdirSync(OUT, { recursive: true })
const read = (name: string) => JSON.parse(readFileSync(`${RAW_DIR}/${name}.json`, 'utf8')) as any[]
const write = (name: string, data: unknown) => {
  const text = JSON.stringify(data)
  writeFileSync(`${OUT}/${name}.json`, text)
  console.log(`${name}.json ${(text.length / 1024).toFixed(0)} KB`)
}
const dm = (v: number) => Math.round(v * 10)
const go = (p: Pt, d: Pt, by: number): Pt => [p[0] + d[0] * by, p[1] + d[1] * by]
const unit = (a: Pt, b: Pt): Pt => { const l = distance(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }
/** Towards the left, for someone facing `d`. With the sea wall drawn from the Pavilion to Rocklands, that is out to sea. */
const left = ([x, z]: Pt): Pt => [z, -x]
const clockwise = (ring: Ring) => (signedArea(ring) > 0 ? ring : [...ring].reverse())
const mid = (r: Ring): Pt => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length]
const toLine = (p: Pt, line: Pt[]) => {
  let best = { d: Infinity, at: line[0], i: 0 }
  for (let i = 1; i < line.length; i++) { const at = nearestOnSegment(p, line[i - 1], line[i]), d = distance(p, at); if (d < best.d) best = { d, at, i } }
  return best
}
const ringsOf = (g: any): Pt[][] => (g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map((c: any) => c[0]) : []).map((r: number[][]) => r.slice(0, -1).map(toWorld))

// --- Where things are ---------------------------------------------------
/** The ground people walk on, drawn in detail. */
const BOX = { x0: -3480, z0: -1780, x1: -2160, z1: -240 }
const inBox = ([x, z]: Pt, by = 0) => x > BOX.x0 - by && x < BOX.x1 + by && z > BOX.z0 - by && z < BOX.z1 + by
/** Along the coast from the Pavilion towards Rocklands. */
const COAST: Pt = [0.63, -0.777], along = (p: Pt) => p[0] * COAST[0] + p[1] * COAST[1]

const land = read('land'), infrastructure = read('infrastructure'), roads = read('streets')
const promenade = (roads.find((s) => s.names?.primary === 'Sea Point Promenade').geometry.coordinates as number[][]).map(toWorld)
const beaches = land.filter((x) => x.class === 'beach').map((x) => ({ name: x.names?.primary as string, ring: ringsOf(x.geometry)[0] })).filter((b) => b.ring.some((p) => inBox(p)))

/** Metres from the middle of the promenade to the face of the sea wall, the same all along the mapped shoreline. */
const TO_WALL = 4.3
/** The sea wall, with the sea on the left: Sunset Beach, round the Pavilion, then beside the promenade to beyond Rocklands. */
const wall: Pt[] = (() => {
  const shore = read('water').find((x) => x.class === 'ocean').geometry.coordinates[0].map(toWorld) as Pt[]
  const from = shore.findIndex((p) => distance(p, [-3431.6, -352.4]) < 1), to = shore.findIndex((p) => distance(p, [-3103, -542]) < 1)
  const sunset: Pt[] = [[-3594.3, -223.5], [-3587.4, -220.8], [-3553, -240.5], [-3485.1, -284.3], [-3462.7, -299], [-3453.7, -309.4], [-3440.2, -333]]
  // Behind Broken Baths Beach the wall runs under the square beside the Pavilion.
  const square: Pt[] = [[-3095, -531.5], [-3086, -537.3], [-3078.8, -534.6], [-3067.4, -548.4]]
  const beside = promenade.slice(6).flatMap((p, i, line): Pt[] => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)]
    return p[0] < -2030 ? [go(p, left(unit(a, b)), TO_WALL)] : []
  })
  return [...sunset, ...shore.slice(from, to + 1), ...square, ...beside]
})()
/** Everything on the land side of the wall, a little beyond the detailed ground. */
const landRing: Ring = [...wall, [-2000, -1850], [-2000, -100], [-3620, -100]]
const onLand = (p: Pt) => inside(p, landRing)

// --- Ground -------------------------------------------------------------
const { heightAt: measured } = buildTerrain()
/** The satellite blurs land and sea together along the shore. Nothing behind the wall lies lower than the promenade. */
const PROMENADE = 5
const heightAt = (p: Pt) => PROMENADE + 1.2 * Math.log1p(Math.exp((measured(p) - PROMENADE) / 1.2)) - 0.1
const STEP = 20
const ground: GroundFile = { x: BOX.x0, z: BOX.z0, step: STEP, cols: (BOX.x1 - BOX.x0) / STEP + 1, rows: (BOX.z1 - BOX.z0) / STEP + 1, y: [] }
for (let r = 0; r < ground.rows; r++) for (let c = 0; c < ground.cols; c++) {
  const p: Pt = [ground.x + c * STEP, ground.z + r * STEP], near = toLine(p, wall).d
  // Level near the water, then up with the measured slope.
  const t = Math.min(1, Math.max(0, (near - 25) / 60))
  ground.y.push(dm(onLand(p) ? PROMENADE + (heightAt(p) - PROMENADE) * t : PROMENADE))
}
write('ground', ground)

// --- Mountain -----------------------------------------------------------
{
  const [x0, z0] = toWorld([AREA.terrain.west, AREA.terrain.north]), [x1, z1] = toWorld([AREA.terrain.east, AREA.terrain.south])
  const cell = 30, w = Math.floor((x1 - x0) / cell), h = Math.floor((z1 - z0) / cell)
  const under = (x: number, z: number) => x > BOX.x0 + 15 && x < BOX.x1 - 15 && z > BOX.z0 + 15 && z < BOX.z1 - 15
  const heights = Float32Array.from({ length: w * h }, (_, i) => {
    const x = x0 + (i % w) * cell, z = z0 + Math.floor(i / w) * cell, y = measured([x, z]), rim = Math.hypot(Math.max(BOX.x0 - x, 0, x - BOX.x1), Math.max(BOX.z0 - z, 0, z - BOX.z1))
    if (under(x, z)) return y - 14
    if (y < 1.5) return -4
    return rim < 400 ? Math.max(y, heightAt([x, z])) : y
  })
  const tin = new Delatin(heights, w, h)
  // Rougher than in town: from here only the side facing the sea is close.
  tin.run(9)
  const v: number[] = [], f: number[] = []
  for (let i = 0; i < tin.coords.length; i += 2) { const c = tin.coords[i], r = tin.coords[i + 1]; v.push(Math.round(x0 + c * cell), Math.round(tin.heightAt(c, r)), Math.round(z0 + r * cell)) }
  for (let i = 0; i < tin.triangles.length; i += 3) {
    const tri = [...tin.triangles.slice(i, i + 3)]
    if (!tri.every((t) => under(v[t * 3], v[t * 3 + 2]))) f.push(...tri)
  }
  console.log('mountain triangles', f.length / 3)
  write('mountain', { v, f } satisfies MountainFile)
}

// --- Streets ------------------------------------------------------------
const WIDTH: Record<string, number> = { primary: 8.8, secondary: 10, tertiary: 10, residential: 7.5, living_street: 6, service: 4.5 }
/** Beach Road is mapped as two one-way halves. Each has two lanes and a row of parked cars on its outer side, so its middle lies further out. */
const PARKED = 1
type Road = StreetRow & { line: Pt[] }
const streets: Road[] = roads.flatMap((s): Road[] => {
  const width = WIDTH[s.class]
  if (!width || s.subtype !== 'road' || s.geometry.type !== 'LineString' || s.subclass === 'driveway' || s.subclass === 'parking_aisle') return []
  let line = (s.geometry.coordinates as number[][]).map(toWorld)
  if (!line.some((p) => inBox(p, -5) && onLand(p))) return []
  const shut = (way: string) => (s.access_restrictions ?? []).some((a: any) => a.access_type === 'denied' && a.when?.heading === way && !a.when.mode && !a.when.using)
  if (shut('forward') && !shut('backward')) line.reverse()
  const name = s.names?.primary as string | undefined, beach = name === 'Beach Road'
  // Traffic keeps left, so outwards is left.
  if (beach) line = line.map((p, i): Pt => go(p, left(unit(line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)])), PARKED))
  return [{ n: name, line, p: packRing(line), w: dm(beach ? width : Math.min(14, s.width_rules?.[0]?.value ?? width)), k: s.class === 'service' ? 'service' : 'road', ...(shut('forward') !== shut('backward') ? { oneway: 1 as const } : {}) }]
})
const beachRoad = streets.filter((s) => s.n === 'Beach Road'), toBeachRoad = (p: Pt) => Math.min(...beachRoad.map((s) => toLine(p, s.line).d))
const heading = (s: Road) => Math.sign(along(s.line[s.line.length - 1]) - along(s.line[0]))
/** Joins the pieces that flow one way into a line. */
const half = (way: number) => beachRoad.filter((s) => heading(s) === way && s.line.some((p) => inBox(p))).sort((a, b) => way * (along(a.line[0]) - along(b.line[0]))).flatMap((s) => s.line)
  .filter((p, i, all) => !i || distance(p, all[i - 1]) > 0.5)
/** With the sea on the left, and back again. */
const out = half(1), back = half(-1)
write('streets', { streets: streets.map(({ line, ...row }) => row), route: packRing(promenade) } satisfies StreetsFile)
console.log('Beach Road', out.length, back.length, 'streets', streets.length)

// --- How far people can go ----------------------------------------------
const START = along([-3258, -425]), END = along([-2288, -1660])
/** Just behind the first row of buildings on Beach Road. Side streets are closed off there until more of Sea Point is built. */
const BEHIND = 58
const limit = back.map((p, i): Pt => go(p, left(unit(back[Math.max(0, i - 2)], back[Math.min(back.length - 1, i + 2)])), BEHIND)).reverse()
  .filter((p) => along(p) > START + 5 && along(p) < END - 5).filter((p, i, all) => !i || (along(p) - along(all[i - 1]) > 6 && distance(p, all[i - 1]) > 6))
const across = (t: number, p: Pt, by: number): Pt => { const at = go(p, COAST, t - along(p)); return go(at, left(COAST), by) }
const zone: Ring = [across(START, [-3258, -425], 260), across(START, [-3258, -425], 0), across(START, limit[0], 0), ...limit, across(END, limit[limit.length - 1], 0), across(END, [-2288, -1660], 260)]

// --- Buildings ----------------------------------------------------------
/** The Pavilion's changing rooms lie below the street, and their roof is the patterned promenade in front of the pools. */
const PAVILION: Pt = [-3216, -420]
/** Small brick and wood shelters beside the promenade, drawn by hand instead. */
const all = loadBuildings().map((b) => ({ ...b, ring: clockwise(simplify(b.ring, 0.25)), at: mid(b.ring) }))
const terrace = all.find((b) => inside(PAVILION, b.ring))!.ring
const seaward = (p: Pt) => { const o = toLine(p, out); return onLand(p) && ((p[0] - o.at[0]) * left(COAST)[0] + (p[1] - o.at[1]) * left(COAST)[1]) > 0 }
const huts = all.filter((b) => b.ring !== terrace && seaward(b.at) && inside(b.at, zone) && Math.abs(signedArea(b.ring)) > 20)
const standing = all.filter((b) => !seaward(b.at) && onLand(b.at) && Math.abs(signedArea(b.ring)) > 8)
/** Drawn with windows and balconies: what can be seen up close from Beach Road and the first stretch of the side streets. */
const close = (b: { ring: Ring }) => b.ring.some((p) => inBox(p, -25)) && Math.min(...b.ring.map(toBeachRoad)) < 95 && b.ring.some((p) => along(p) > START - 160 && along(p) < END + 110)
const swallowed = (b: (typeof all)[number]) => standing.some((o) => o !== b && Math.abs(signedArea(o.ring)) > Math.abs(signedArea(b.ring)) && inside(b.at, o.ring) && b.height < o.height + 1.5)
const near = standing.filter((b) => close(b) && !swallowed(b)), far = standing.filter((b) => !close(b))
const buildingAt = (p: Pt, except?: object) => near.find((b) => b !== except && Math.abs(b.at[0] - p[0]) < 90 && Math.abs(b.at[1] - p[1]) < 90 && inside(p, b.ring))
const nearestStreet = (p: Pt) => streets.reduce((best, s) => { const { d, at } = toLine(p, s.line); return s.k === 'road' && d < best.d ? { d, at } : best }, { d: Infinity, at: p })
const wallsOf = (b: (typeof near)[number]) => b.ring.map((a, i) => {
  const c = b.ring[(i + 1) % b.ring.length], len = distance(a, c), m = go(a, unit(a, c), len / 2), o = left(unit(a, c)), outwards: Pt = inside(go(m, o, 0.3), b.ring) ? [-o[0], -o[1]] : o
  if (len < 0.5 || buildingAt(go(m, outwards, 0.6), b)) return WALL.party
  const s = nearestStreet(m), sea = toLine(m, wall)
  const looks = (at: Pt, d: number) => ((at[0] - m[0]) * outwards[0] + (at[1] - m[1]) * outwards[1]) / (d || 1) > 0.6
  // Everyone wants a balcony with a view of the sea.
  return (s.d < 24 && looks(s.at, s.d)) || (sea.d < 170 && looks(sea.at, sea.d)) ? WALL.street : WALL.side
}).join('')
const row = (b: { height: number }, ring: Ring, kind: Kind, w: string): BuildingRow => {
  const levels = ring.map((p) => (inBox(p) ? groundAt(p) : heightAt(p))), low = Math.min(...levels), high = Math.max(...levels)
  return { p: packRing(ring), g: dm(low), h: dm(b.height + (high - low) / 2), k: KINDS.indexOf(kind), w }
}
function groundAt([x, z]: Pt) {
  const u = Math.min(ground.cols - 1.001, Math.max(0, (x - ground.x) / STEP)), v = Math.min(ground.rows - 1.001, Math.max(0, (z - ground.z) / STEP)), c = Math.floor(u), r = Math.floor(v), at = (i: number, k: number) => ground.y[(r + k) * ground.cols + c + i] / 10
  return (at(0, 0) * (1 - u + c) + at(1, 0) * (u - c)) * (1 - v + r) + (at(0, 1) * (1 - u + c) + at(1, 1) * (u - c)) * (v - r)
}
const nearRows = near.map((b) => row(b, b.ring, b.height > 10.5 ? 'flats' : b.height > 7 ? 'deco' : 'house', wallsOf(b)))
const farRows = far.flatMap((b) => {
  const box = orientedBox(b.ring), area = Math.abs(signedArea(b.ring))
  if (area < 70 || (b.height < 6 && area < 110)) return []
  const { centre: [cx, cz], axis: [ux, uz], half: [hl, hw] } = box
  const rect: Ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [cx + ux * hl * s - uz * hw * t, cz + uz * hl * s + ux * hw * t])
  const ring = clockwise(area / box.area > 0.65 ? rect : simplify(b.ring, 3))
  return [row(b, ring, b.height > 10.5 ? 'flats' : 'house', '1'.repeat(ring.length))]
})
write('buildings', { source: SOURCE, near: nearRows, far: farRows } satisfies CityFile)
console.log('near', near.length, 'far', farRows.length, 'huts', huts.length, 'tallest', Math.max(...near.map((b) => b.height)).toFixed(0))

// --- What stands about --------------------------------------------------
const points = (list: any[], kind: string) => list.filter((t) => t.class === kind && t.geometry.type === 'Point').map((t) => ({ p: toWorld(t.geometry.coordinates), name: t.names?.primary as string | undefined })).filter(({ p }) => inBox(p, -5) && onLand(p))
const props: PropsFile = { trees: [], palms: [], lamps: [], signals: [], stalls: [], minarets: [], crossings: [], benches: [], bins: [], bollards: [], stops: [], squares: [], greens: [], paved: [], kiosks: [], flowers: [], lanterns: [], masts: [], flowerMarket: [] }
const put = (list: number[], p: Pt) => { list.push(dm(p[0]), dm(p[1])) }
const taken: Pt[] = [], free = (p: Pt, room: number) => taken.every((t) => distance(t, p) > room) && !!taken.push(p)
const roadGap = (p: Pt) => Math.min(...streets.map((s) => toLine(p, s.line).d - s.w / 20))
/** Steps a point back from the kerb it was mapped on. */
const offRoad = (p: Pt, by: number): Pt => { const s = streets.map((s) => ({ ...toLine(p, s.line), half: s.w / 20 })).sort((a, b) => a.d - a.half - b.d + b.half)[0]; return s.d - s.half > by ? p : go(s.at, unit(s.at, p), s.half + by) }

const pines: number[] = [], bushes: number[] = []
points(land, 'tree').forEach(({ p }, i) => {
  if (buildingAt(p)) return
  const at = offRoad(p, 1), byRoad = toBeachRoad(at) < 14
  if (!free(at, 2.5) || roadGap(at) < 0.8) return
  if (toLine(at, wall).d < 11 && along(at) > along(promenade[0]) + 30) return
  // Photographs show date palms on the lawn side, Norfolk pines among palms on the side of the flats, and low trees bent by the wind on the grass.
  if (inside(at, terrace)) return
  if (byRoad) return put(!seaward(at) && i % 3 === 0 ? pines : props.palms, at)
  if (seaward(at)) return put(along(at) < along(promenade[0]) && i % 3 ? props.palms : bushes, at)
  put(props.trees, at)
})
points(infrastructure, 'waste_basket').forEach(({ p }) => put(props.bins, p))
points(infrastructure, 'traffic_signals').forEach(({ p }) => put(props.signals, p))
points(infrastructure, 'crossing').forEach(({ p }) => put(props.crossings, p))
for (const { p, name } of points(infrastructure, 'bus_stop')) if (!/sightseeing/i.test(name ?? '')) props.stops.push({ n: name, x: dm(p[0]), z: dm(p[1]) })
/** Benches near the promenade look out to sea. The rest go in as usual. */
const seats: number[] = []
for (const { p } of points(infrastructure, 'bench')) {
  const w = toLine(p, wall), d = unit(wall[w.i - 1], wall[w.i])
  if (w.d > 16) { put(props.benches, p); continue }
  const at = go(w.at, left(d), -Math.max(w.d, 6.6))
  if (free(at, 2.4)) seats.push(dm(at[0]), dm(at[1]), Math.round((Math.atan2(d[1], d[0]) * 180) / Math.PI))
}
for (const t of read('land_use')) for (const ring of ringsOf(t.geometry)) {
  if (!ring.some((p) => inBox(p, -5)) || Math.abs(signedArea(ring)) > 60_000 || !/^(park|grass|garden|pitch)$/.test(t.class)) continue
  if (ring.some((p) => inside(p, landRing)) && !props.greens.some((g) => g.length === packRing(clockwise(ring)).length)) props.greens.push(packRing(clockwise(ring)))
}

// Between the car park and the kiosks the map says nothing. Palms stand there in rows, so it is taken for lawn like the rest.
{
  const span = (p: Pt) => p[1] < -738 && p[1] > -868, edge = (line: Pt[], by: number) => line.flatMap((b, i) => { if (!i) return []; const a = line[i - 1], n = Math.ceil(distance(a, b) / 5), u = unit(a, b); return Array.from({ length: n }, (_, k) => go(go(a, u, (k / n) * distance(a, b)), left(u), by)) }).filter(span)
  props.greens.push(packRing(clockwise([...edge(wall, -9.2), ...edge(out, 7.6).reverse()])))
}

// The strip down the middle of Beach Road.
{
  const l: Pt[] = [], r: Pt[] = [], flush = () => { if (l.length > 3) props.paved.push({ k: 'median', l: packRing(l), r: packRing(r) }); l.length = r.length = 0 }
  for (let i = 1; i < out.length; i++) for (let d = 0, len = distance(out[i - 1], out[i]), u = unit(out[i - 1], out[i]); d < len; d += 4) {
    const p = go(out[i - 1], u, d), q = toLine(p, back), wide = q.d - 8.8, n = unit(p, q.at)
    const crossing = streets.some((s) => s.n !== 'Beach Road' && s.line.some((e, k) => k > 0 && distance(go(p, n, q.d / 2), nearestOnSegment(go(p, n, q.d / 2), s.line[k - 1], e)) < s.w / 20 + 3))
    if (wide < 0.5 || wide > 9 || crossing) { flush(); continue }
    l.push(go(p, n, 4.4)); r.push(go(p, n, 4.4 + wide))
  }
  flush()
}

/** Parked cars: along the outer kerbs of Beach Road, and in the bays mapped in the car park by the Pavilion. */
const cars: number[] = []
const car = (p: Pt, u: Pt) => cars.push(dm(p[0]), dm(p[1]), Math.round((Math.atan2(u[1], u[0]) * 180) / Math.PI))
const chance = (p: Pt) => { const v = Math.sin(p[0] * 12.9898 + p[1] * 78.233) * 43758.5453; return v - Math.floor(v) }
for (const line of [out, back]) for (let i = 1, next = 4; i < line.length; i++) {
  const len = distance(line[i - 1], line[i]), u = unit(line[i - 1], line[i])
  for (; next < len; next += 6.3) {
    const p = go(go(line[i - 1], u, next), left(u), 3.35)
    if (!inBox(p, -20) || chance(p) < 0.38) continue
    const corner = streets.some((s) => s.n !== 'Beach Road' && s.line.some((q) => distance(p, q) < 14)) || props.stops.some((s) => distance(p, [s.x / 10, s.z / 10]) < 15)
    const walk = roads.some((s) => s.subclass === 'crosswalk' && s.geometry.coordinates.some((c: number[]) => distance(p, toWorld(c)) < 7))
    if (!corner && !walk) car(p, u)
  }
  next -= len
}
const lots: number[][] = []
for (const t of infrastructure) if (t.class === 'parking' && t.geometry.type !== 'Point') for (const ring of ringsOf(t.geometry)) if (seaward(mid(ring))) lots.push(packRing(clockwise(ring)))
for (const t of infrastructure) if (t.class === 'parking_space' && t.geometry.type !== 'Point') for (const ring of ringsOf(t.geometry)) {
  const at = mid(ring)
  if (seaward(at) && inside(at, zone) && chance(at) > 0.3) car(at, orientedBox(ring).axis)
}

// --- The shore ----------------------------------------------------------
/** Lamps: mapped ones on the edge of the lawn, and the same spacing where the map has none. */
const lamps: number[] = []
{
  const known = points(infrastructure, 'street_lamp').map(({ p }) => p).filter((p) => toLine(p, promenade).d < 15), spots: Pt[] = [...known]
  for (let i = 1, next = 12; i < promenade.length; i++) {
    const len = distance(promenade[i - 1], promenade[i]), u = unit(promenade[i - 1], promenade[i])
    for (; next < len; next += 8) { const p = go(go(promenade[i - 1], u, next), left(u), -4.9); if (inBox(p) && spots.every((q) => distance(p, q) > 38)) spots.push(p) }
    next -= len
  }
  for (const p of spots) { const w = toLine(p, wall), n = unit(p, w.at), at = go(w.at, n, -9.4); lamps.push(dm(at[0]), dm(at[1]), Math.round(n[0] * 100), Math.round(n[1] * 100)) }
  // Tall lamps on the far pavement of Beach Road.
  for (let i = 1, next = 15; i < back.length; i++) {
    const len = distance(back[i - 1], back[i]), u = unit(back[i - 1], back[i])
    for (; next < len; next += 36) { const p = go(go(back[i - 1], u, next), left(u), 5.3); if (inBox(p) && roadGap(p) > 0.4) lamps.push(dm(p[0]), dm(p[1]), Math.round(-left(u)[0] * 100), Math.round(-left(u)[1] * 100)) }
    next -= len
  }
}
/** Mapped flights of steps from the promenade down to the sand, each hugging the wall. */
const steps = ([[[-3059, -561], 1], [[-2990.6, -798], -1], [[-2843.4, -1119], 1]] as [Pt, 1 | -1][]).map(([p, way]) => {
  const { at, i } = toLine(p, wall), u = unit(wall[i - 1], wall[i])
  return { x: dm(at[0]), z: dm(at[1]), dx: u[0], dz: u[1], way }
})

/** Repeatable lumps and ridges, from 0 to 1. */
const hash = (x: number, z: number) => { let h = Math.imul(x, 374761393) + Math.imul(z, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
const noise = (x: number, z: number) => {
  const i = Math.floor(x), k = Math.floor(z), s = (t: number) => t * t * (3 - 2 * t), u = s(x - i), v = s(z - k)
  return (hash(i, k) * (1 - u) + hash(i + 1, k) * u) * (1 - v) + (hash(i, k + 1) * (1 - u) + hash(i + 1, k + 1) * u) * v
}
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
/** Dark ledges tilted along the coast, sinking under the waves. Photographs at low tide show them all along this shore. */
const rockAt = (p: Pt, d: number) => {
  const a = p[0] * 0.86 - p[1] * 0.51, b = p[0] * 0.51 + p[1] * 0.86, ridge = 1 - Math.abs(noise(a * 0.05, b * 0.2) * 2 - 1), crag = 1 - Math.abs(noise(a * 0.17 + 40, b * 0.46) * 2 - 1)
  const reach = 26 + 34 * noise(p[0] * 0.012 + 3, p[1] * 0.012)
  return 0.75 - 1.5 * smooth(0, 1, d / reach) + (ridge * ridge * 1.5 + crag * crag * 0.8 - 0.55) * (1 - 0.75 * smooth(0.7, 1.4, d / reach)) - Math.max(0, d - reach) * 0.05
}
const SAND = 2.3
/** The part of each beach's outline that meets the water rather than the wall. */
const waterline = beaches.map(({ ring }) => ring.flatMap((a, i): [Pt, Pt][] => { const b = ring[(i + 1) % ring.length]; return toLine(a, wall).d > 2.6 || toLine(b, wall).d > 2.6 ? [[a, b]] : [] }))
function shoreAt(p: Pt) {
  const d = toLine(p, wall).d
  let best = { out: Infinity, to: 0 }
  beaches.forEach(({ ring }, i) => {
    const edge = Math.min(...waterline[i].map(([a, b]) => distance(p, nearestOnSegment(p, a, b)))), within = inside(p, ring) || d < 1.5 && distance(p, toLine(p, [...ring, ring[0]]).at) < 3.5
    const away = within ? -edge : edge
    if (away < best.out) best = { out: away, to: edge }
  })
  const rock = rockAt(p, d)
  if (best.out > 9) return { y: rock, sand: 0 }
  const beach = best.out < 0 ? (SAND * best.to) / (best.to + d * 0.9 + 0.01) : -0.06 * best.out
  const wet = smooth(-3, 7, best.out + (noise(p[0] * 0.12, p[1] * 0.12) - 0.5) * 7)
  const y = beach + (rock - beach) * wet, poking = best.out < 0 ? rock - 1.35 - best.to * 0.05 : -9
  return { y: Math.max(y, poking), sand: poking > y ? 0 : 1 - wet }
}
const CELL = 2, FAR = 72
const shore: ShoreFile = {
  wall: packRing(wall), promenade: packRing(promenade.slice(0, promenade.findIndex((p) => p[0] > -2160))), beaches: beaches.map((b) => packRing(b.ring)), zone: packRing(zone), terrace: packRing(terrace), limit: packRing(limit),
  pools: read('water').filter((x) => x.class === 'swimming_pool').flatMap((x) => ringsOf(x.geometry)).filter((r) => r.length < 10 && r.every((p) => p[0] < -3100 && p[0] > -3200 && p[1] < -460 && p[1] > -560)).map((r) => packRing(clockwise(r))),
  huts: huts.map((b) => packRing(b.ring)), lots, cars, pines, bushes, seats, lamps, steps, out: packRing(out), back: packRing(back),
  grid: { x: BOX.x0, z: BOX.z0, step: CELL, cols: (BOX.x1 - BOX.x0) / CELL + 1, rows: [] },
}
let cells = 0
for (let r = 0; r <= (BOX.z1 - BOX.z0) / CELL; r++) {
  const runs: ShoreFile['grid']['rows'][number] = []
  let run: (typeof runs)[number] | null = null
  for (let c = 0; c < shore.grid.cols; c++) {
    const p: Pt = [BOX.x0 + c * CELL, BOX.z0 + r * CELL], d = toLine(p, wall).d
    if (d > (onLand(p) ? 3.2 : FAR)) { run = null; continue }
    if (!run) runs.push((run = { c, y: [], sand: '' }))
    const at = shoreAt(p)
    run.y.push(Math.round(at.y * 100))
    run.sand += Math.round(at.sand * 9)
    cells++
  }
  shore.grid.rows.push(runs)
}
console.log('shore cells', cells, 'cars', cars.length / 3, 'palms', props.palms.length / 2, 'pines', pines.length / 2, 'bushes', bushes.length / 2, 'trees', props.trees.length / 2, 'seats', seats.length / 3, 'lamps', lamps.length / 4, 'pools', shore.pools.length)
write('shore', shore)
write('props', props)
