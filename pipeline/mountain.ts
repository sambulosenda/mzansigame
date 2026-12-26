/**
 * Step 2 for the top of Table Mountain: turns data/raw-mountain into the files the game loads from public/mountain when
 * someone goes there. Run with PLACE=mountain.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import Delatin from 'delatin'
import proj4 from 'proj4'
import sharp from 'sharp'
import { PLACE, RAW_DIR, toLonLat, toWorld } from './area'
import { loadBuildings } from './buildings'
import { loadRaster } from './rasters'
import type { Raster } from './rasters'
import { buildTerrain } from './terrain'
import { distance, inside, nearestOnSegment, orientedBox, signedArea, simplify } from '../src/shared/geometry'
import type { Pt, Ring } from '../src/shared/geometry'
import { packRing, unpackRing } from '../src/shared/format'
import type { CityFile, GroundFile, MountainFile } from '../src/shared/format'
import { PICTURES } from '../src/shared/mountain'
import type { PictureName, TopFile, ViewFile, WayKind } from '../src/shared/mountain'

if (PLACE !== 'mountain') throw new Error('Run this with PLACE=mountain, or it would read the wrong part of the map.')
const OUT = 'public/mountain'
mkdirSync(OUT, { recursive: true })
const only = process.argv.slice(2), wanted = (part: string) => !only.length || only.includes(part)
const read = (name: string) => JSON.parse(readFileSync(`${RAW_DIR}/${name}.json`, 'utf8')) as any[]
const write = (name: string, data: unknown) => {
  const text = JSON.stringify(data)
  writeFileSync(`${OUT}/${name}.json`, text)
  console.log(`${name}.json ${(text.length / 1024).toFixed(0)} KB`)
}
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const toLine = (p: Pt, line: Pt[]) => {
  let best = { d: Infinity, at: line[0], i: 1 }
  for (let i = 1; i < line.length; i++) { const at = nearestOnSegment(p, line[i - 1], line[i]), d = distance(p, at); if (d < best.d) best = { d, at, i } }
  return best
}
const lineOf = (g: any): Pt[] => g.coordinates.map(toWorld)
/** Every ring of a shape, holes included. */
const ringsOf = (g: any): Pt[][] => (g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : []).map((r: number[][]) => r.slice(0, -1).map(toWorld))
const chance = (a: number, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v) }

// --- The shape of the land ----------------------------------------------
const { heightAt: measured } = buildTerrain()
const land = read('land'), paths = read('paths'), infrastructure = read('infrastructure'), topbuildings = read('topbuildings')
/** The edge of the plateau, from above the Platteklip side, round the crag under the upper station, and down the side facing Camps Bay. */
const rim: Pt[] = (() => {
  const cliffs = land.filter((x) => x.class === 'cliff' && x.geometry.type === 'LineString').map((x) => lineOf(x.geometry)), from = (x: number, z: number) => cliffs.find((c) => distance(c[0], [x, z]) < 4)!
  return [...from(-1125, 3992), ...from(-1397, 3862).slice(1)]
})()
const plateau: Ring = [...rim, [-1000, 4200], [-1060, 4060]]
/** The satellite rounds off the top by forty metres and more. This is the real height of the paths. */
const TOP = 1058
const wave = (x: number, z: number) => Math.sin(x * 0.021 + 1) * Math.cos(z * 0.026) * 1.7 + Math.sin(x * 0.055 - z * 0.04) * 0.6
const flat = (p: Pt) => TOP + wave(...p) + 3.4 * smooth(3905, 3850, p[1]) * smooth(-1390, -1440, p[0]) - 46 * smooth(3822, 3784, p[1])
const heightAt = (p: Pt) => {
  const h = measured(p)
  if (p[0] < -1560 || p[0] > -1000 || p[1] < 3700 || p[1] > 4330) return h
  const e = toLine(p, rim), over = inside(p, plateau), keep = smooth(-1050, -1165, p[0]) * smooth(4260, 4140, p[1])
  // Down the face: sheer at first, then out to the measured slope, with a ledge on the way.
  const fall = over ? 1 : (1 - smooth(1, 15, e.d)) * 0.72 + (1 - smooth(14, 46, e.d)) * 0.28
  return h + (Math.max(h, flat(over ? p : e.at)) - h) * fall * keep
}

// The road is cut level into the slope.
const road = (() => {
  const parts = paths.filter((s) => s.names?.primary === 'Tafelberg Road').map((s) => lineOf(s.geometry)), a = parts.find((l) => distance(l[0], [-1666, 2590]) < 4)!, b = parts.find((l) => distance(l[0], [-1496, 2774]) < 4)!, before = parts.find((l) => distance(l[l.length - 1], a[0]) < 14)
  return [...(before ?? []), ...a, ...b].filter((p, i, all) => !i || distance(p, all[i - 1]) > 1)
})()
const bed = (() => {
  const every = 6, pts: { p: Pt; y: number }[] = []
  for (let i = 1; i < road.length; i++) for (let d = 0, len = distance(road[i - 1], road[i]); d < len; d += every) { const t = d / len, p: Pt = [road[i - 1][0] + (road[i][0] - road[i - 1][0]) * t, road[i - 1][1] + (road[i][1] - road[i - 1][1]) * t]; pts.push({ p, y: measured(p) }) }
  return pts.map(({ p }, i) => { const near = pts.slice(Math.max(0, i - 7), i + 8); return { p, y: near.reduce((s, q) => s + q.y, 0) / near.length } })
})()
const groundAt = (p: Pt) => {
  const h = heightAt(p)
  if (p[1] > 3080 || p[1] < 2450) return h
  let best = Infinity, y = h
  for (const b of bed) { const d = distance(p, b.p); if (d < best) { best = d; y = b.y } }
  // The terrace in front of the lower station is level with the road.
  const yard = p[0] > -1512 && p[0] < -1408 && p[1] > 2770 && p[1] < 2856 ? 17 : 8.5
  return y + (h - y) * smooth(yard, yard + 13, best)
}

const BOX = { x0: -1700, z0: 2540, x1: -1100, z1: 4300 }, STEP = 5
if (wanted('ground')) {
  const ground: GroundFile = { x: BOX.x0, z: BOX.z0, step: STEP, cols: (BOX.x1 - BOX.x0) / STEP + 1, rows: (BOX.z1 - BOX.z0) / STEP + 1, y: [] }
  for (let r = 0; r < ground.rows; r++) for (let c = 0; c < ground.cols; c++) ground.y.push(Math.round(groundAt([ground.x + c * STEP, ground.z + r * STEP]) * 10))
  write('ground', ground)
}

// --- Water --------------------------------------------------------------
type Box = { x0: number; z0: number; x1: number; z1: number }
const svgPath = (rings: Pt[][], box: Box, w: number, h: number) => rings.map((r) => `M${r.map(([x, z]) => `${(((x - box.x0) / (box.x1 - box.x0)) * w).toFixed(1)} ${(((z - box.z0) / (box.z1 - box.z0)) * h).toFixed(1)}`).join('L')}Z`).join('')
const touches = (r: Pt[], b: Box) => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z) } return x1 > b.x0 && x0 < b.x1 && z1 > b.z0 && z0 < b.z1 }
const water = read('water'), seas = water.filter((x) => /^(ocean|bay|lake|lagoon|reservoir|water|pond|river|canal)$/.test(x.class) && /Polygon/.test(x.geometry.type) && !(x.class === 'bay'))
const drawn = async (paths: string, w: number, h: number) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%"/>${paths}</svg>`), { limitInputPixels: false, unlimited: true }).greyscale().raw().toBuffer()
async function wet(box: Box, w: number, h: number) {
  const shapes = seas.map((x) => ringsOf(x.geometry)).filter((r) => r.length && touches(r[0], box))
  return drawn(shapes.map((r) => `<path fill="#fff" fill-rule="evenodd" d="${svgPath(r, box, w, h)}"/>`).join(''), w, h)
}
const MASK: Record<'near' | 'far', [number, number]> = { near: [1408, 1128], far: [1024, 1254] }
const wetNear = await wet(PICTURES.near, ...MASK.near), wetFar = await wet(PICTURES.far, ...MASK.far)
const sampleOf = (data: Uint8Array | Buffer, [w, h]: [number, number], b: Box) => ([x, z]: Pt) => {
  const c = Math.min(w - 1, Math.max(0, Math.floor(((x - b.x0) / (b.x1 - b.x0)) * w))), r = Math.min(h - 1, Math.max(0, Math.floor(((z - b.z0) / (b.z1 - b.z0)) * h)))
  return data[r * w + c]
}
const isSea = sampleOf(wetNear, MASK.near, PICTURES.near), isFarSea = sampleOf(wetFar, MASK.far, PICTURES.far)

// --- Hills, near and far ------------------------------------------------
function mesh(box: Box, cell: number, error: number, height: (p: Pt) => number, hole: (x: number, z: number) => boolean): MountainFile {
  const w = Math.floor((box.x1 - box.x0) / cell) + 1, h = Math.floor((box.z1 - box.z0) / cell) + 1
  const tin = new Delatin(Float32Array.from({ length: w * h }, (_, i) => height([box.x0 + (i % w) * cell, box.z0 + Math.floor(i / w) * cell])), w, h)
  tin.run(error)
  const v: number[] = [], f: number[] = []
  for (let i = 0; i < tin.coords.length; i += 2) v.push(Math.round(box.x0 + tin.coords[i] * cell), Math.round(tin.heightAt(tin.coords[i], tin.coords[i + 1])), Math.round(box.z0 + tin.coords[i + 1] * cell))
  for (let i = 0; i < tin.triangles.length; i += 3) { const tri = [...tin.triangles.slice(i, i + 3)]; if (!tri.every((t) => hole(v[t * 3], v[t * 3 + 2]))) f.push(...tri) }
  return { v, f }
}
const underGround = (x: number, z: number, by: number) => x > BOX.x0 + by && x < BOX.x1 - by && z > BOX.z0 + by && z < BOX.z1 - by
const nearHeight = (p: Pt) => (isSea(p) > 127 && measured(p) < 12 ? 0 : Math.max(0.6, heightAt(p)))
const farRasters = [0, 1].map((i) => loadRaster(`terrain-far-${i}`))
const farHeight = (p: Pt) => {
  const ll = toLonLat(p), n = PICTURES.near
  if (p[0] > n.x0 + 500 && p[0] < n.x1 - 500 && p[1] > n.z0 + 500 && p[1] < n.z1 - 500) return -80
  if (isFarSea(p) > 127) return 0
  for (const r of farRasters) { const c = Math.floor((ll[0] - r.left) / r.pixel[0]), k = Math.floor((ll[1] - r.top) / r.pixel[1]); if (c >= 0 && k >= 0 && c < r.width && k < r.height) return Math.max(1, r.data[k * r.width + c]) }
  return 0
}

// --- The city as blocks -------------------------------------------------
/** Where the player looks from. */
const EYE: Pt = [-1440, 3850]
type Home = { x: number; z: number; long: number; wide: number; turn: number; base: number; high: number; roof: number; ring: Ring; area: number; score: number }
const homes: Home[] = wanted('view') || wanted('pictures') ? (() => {
  // Long Street's own file has the tall buildings right.
  const known = JSON.parse(readFileSync('public/city/buildings.json', 'utf8')) as CityFile, cells = new Map<string, { ring: Ring; h: number }[]>()
  for (const b of [...known.near, ...known.far]) { const ring = unpackRing(b.p) as Ring, [x, z] = ring[0], key = `${Math.floor(x / 60)},${Math.floor(z / 60)}`; cells.set(key, [...(cells.get(key) ?? []), { ring, h: b.h / 10 }]) }
  return loadBuildings().flatMap((b): Home[] => {
    const area = Math.abs(signedArea(b.ring))
    if (area < 30) return []
    const { centre, axis, half, area: whole } = orientedBox(b.ring), [cx, cz] = [Math.floor(centre[0] / 60), Math.floor(centre[1] / 60)]
    // The new stadium is drawn on its own.
    if (distance(centre, [-702, -2140]) < 160 && area > 9000) return []
    let high = b.height
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (const o of cells.get(`${cx + i},${cz + k}`) ?? []) if (inside(centre, o.ring)) high = o.h
    const fill = Math.max(0.6, Math.sqrt(area / whole)), away = distance(centre, EYE), small = area < 420 && high < 9.5
    return [{ x: centre[0], z: centre[1], long: half[0] * fill, wide: half[1] * fill, turn: Math.round((Math.atan2(axis[1], axis[0]) * 180) / Math.PI), base: Math.floor(Math.min(...b.ring.map(measured))) - 1, high: Math.min(high, 140) + 1, roof: small ? 4 + Math.floor(chance(centre[0], centre[1]) * 4) : 0, ring: b.ring, area, score: (Math.sqrt(area) * (3 + high)) / away ** 1.6 }]
  }).sort((a, b) => b.score - a.score)
})() : []
/** Beyond this they are a dot or less, and the picture on the ground shows their roofs. */
const HOMES = 34000

// --- The pictures -------------------------------------------------------
const utm = proj4('WGS84', '+proj=utm +zone=34 +south +datum=WGS84 +units=m')
const PALETTE = [[196, 190, 178], [214, 210, 202], [158, 154, 148], [150, 92, 70], [168, 108, 84], [126, 118, 110], [182, 172, 154], [110, 108, 108]]
async function picture(name: PictureName, w: number, h: number) {
  const box = PICTURES[name], bands = [0, 1, 2].map((k) => loadRaster(`aerial-${name === 'far' ? 'far' : 'near'}-${k}`)), out = Buffer.alloc(w * h * 3), mask = name === 'far' ? isFarSea : isSea
  const curve = (t: number) => [((-0.5 * t + 1) * t - 0.5) * t, (1.5 * t - 2.5) * t * t + 1, ((-1.5 * t + 2) * t + 0.5) * t, (0.5 * t - 0.5) * t * t]
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const p: Pt = [box.x0 + ((c + 0.5) / w) * (box.x1 - box.x0), box.z0 + ((r + 0.5) / h) * (box.z1 - box.z0)], [e, n] = utm.forward(toLonLat(p)), b = bands[0] as Raster
    const u = (e - b.left) / b.pixel[0] - 0.5, v = (n - b.top) / b.pixel[1] - 0.5, i = Math.floor(u), j = Math.floor(v), cu = curve(u - i), cv = curve(v - j)
    for (let k = 0; k < 3; k++) {
      let sum = 0
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) sum += bands[k].data[Math.min(b.height - 1, Math.max(0, j + y - 1)) * b.width + Math.min(b.width - 1, Math.max(0, i + x - 1))] * cu[x] * cv[y]
      out[(r * w + c) * 3 + k] = Math.min(255, Math.max(0, sum))
    }
    // Ships' wakes, glare and waves are not part of the land.
    if (mask(p) > 127) { const k = (r * w + c) * 3, soft = 0.55; out[k] = out[k] * (1 - soft) + 22 * soft; out[k + 1] = out[k + 1] * (1 - soft) + 60 * soft; out[k + 2] = out[k + 2] * (1 - soft) + 84 * soft }
  }
  const base = sharp(out, { raw: { width: w, height: h, channels: 3 } })
  if (name === 'far') return base.png().toBuffer()
  const m = w / (box.x1 - box.x0), at = ([x, z]: Pt) => `${((x - box.x0) * m).toFixed(1)} ${((z - box.z0) * m).toFixed(1)}`, part: string[] = []
  const colourAt = ([x, z]: Pt) => { const c = Math.min(w - 1, Math.max(0, Math.floor((x - box.x0) * m))), r = Math.min(h - 1, Math.max(0, Math.floor((z - box.z0) * m))), k = (r * w + c) * 3; return [out[k], out[k + 1], out[k + 2]] }
  const GREEN: Record<string, string> = { pitch: '#64863c', golf: '#5d8040', fairway: '#6a8c44', green: '#7a9c4e', grass: '#6c7c45', park: '#586e3a', garden: '#4e6636', village_green: '#647c40', recreation_ground: '#6a8042' }
  for (const x of read('landuse')) if (GREEN[x.class]) for (const r of ringsOf(x.geometry).slice(0, 1)) if (touches(r, box) && Math.abs(signedArea(r)) < 160_000) part.push(`<path d="${svgPath([r], box, w, h)}" fill="${GREEN[x.class]}" fill-opacity="${x.class === 'pitch' ? 0.72 : 0.38}"/>`)
  const WIDTH: Record<string, number> = { motorway: 24, trunk: 20, primary: 16, secondary: 13, tertiary: 11, residential: 8, living_street: 7, unclassified: 8, unknown: 6, service: 4.5 }
  const rows = read('roads').filter((s) => WIDTH[s.class] && s.geometry.type === 'LineString').map((s) => ({ s, l: lineOf(s.geometry) })).filter(({ l }) => touches(l, box))
  // Verges first, then tar, so streets stay thin lines between the trees.
  for (const [extra, colour, thick] of [[4, '#a39d8c', 0.35], [0, '#75767a', 0.8]] as const) for (const { s, l } of rows) {
    if (s.class === 'service' && extra) continue
    part.push(`<path d="M${l.map(at).join('L')}" fill="none" stroke="${colour}" stroke-opacity="${thick}" stroke-linecap="round" stroke-width="${((WIDTH[s.class] + extra) * m).toFixed(2)}"/>`)
  }
  for (const b of homes) {
    if (b.x < box.x0 || b.x > box.x1 || b.z < box.z0 || b.z > box.z1) continue
    const seen = colourAt([b.x, b.z]), light = (seen[0] + seen[1] + seen[2]) / 3, pick = PALETTE[Math.floor(chance(b.z, b.x) * PALETTE.length)], k = Math.min(1.25, 0.72 + light / 330)
    const c = pick.map((v, i) => Math.min(238, Math.round((v * 0.62 + (seen[i] + 26) * 0.38) * k)))
    const d = svgPath([b.ring], box, w, h)
    part.push(`<path d="${d}" fill="#1d2118" fill-opacity="0.42" transform="translate(${(2 * m).toFixed(1)} ${(3 * m).toFixed(1)})"/><path d="${d}" fill="rgb(${c})"/>`)
  }
  for (const x of water) if (x.class === 'swimming_pool') {
    const p = x.geometry.type === 'Point' ? toWorld(x.geometry.coordinates) : ringsOf(x.geometry)[0]?.[0]
    if (p && p[0] > box.x0 && p[0] < box.x1 && p[1] > box.z0 && p[1] < box.z1) part.push(`<circle cx="${at(p).replace(' ', '" cy="')}" r="${(2.7 * m).toFixed(1)}" fill="#4fb4c4"/>`)
  }
  return sharp(await base.png().toBuffer()).composite([{ input: await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${part.join('')}</svg>`), { unlimited: true, limitInputPixels: false }).png().toBuffer() }]).png().toBuffer()
}
if (wanted('pictures')) {
  const SIZE: Record<PictureName, [number, number]> = { city: [2048, 2048], near: [2048, Math.round((2048 * (PICTURES.near.z1 - PICTURES.near.z0)) / (PICTURES.near.x1 - PICTURES.near.x0))], far: [1024, Math.round((1024 * (PICTURES.far.z1 - PICTURES.far.z0)) / (PICTURES.far.x1 - PICTURES.far.x0))] }
  mkdirSync(`${OUT}/phone`, { recursive: true })
  for (const name of ['city', 'near', 'far'] as const) {
    const whole = await picture(name, ...SIZE[name])
    const big = await sharp(whole).removeAlpha().webp({ quality: 78, effort: 6, smartSubsample: true }).toFile(`${OUT}/${name}.webp`)
    const small = await sharp(whole).removeAlpha().resize(Math.round(SIZE[name][0] / 2), Math.round(SIZE[name][1] / 2), { kernel: 'lanczos3' }).webp({ quality: 76, effort: 6, smartSubsample: true }).toFile(`${OUT}/phone/${name}.webp`)
    console.log(name, (big.size / 1024).toFixed(0), 'KB', (small.size / 1024).toFixed(0), 'KB')
  }
  // Red is water, green is how near the shore, blue is how built up it is.
  for (const name of ['near', 'far'] as const) {
    const [w, h] = MASK[name], box = PICTURES[name], sea = name === 'near' ? wetNear : wetFar, one = (d: Buffer) => sharp(d, { raw: { width: w, height: h, channels: 1 } }), built = Buffer.alloc(w * h)
    if (name === 'near') for (const b of homes) { const c = Math.floor(((b.x - box.x0) / (box.x1 - box.x0)) * w), r = Math.floor(((b.z - box.z0) / (box.z1 - box.z0)) * h); if (c >= 0 && r >= 0 && c < w && r < h) built[r * w + c] = 255 }
    const [shore, town] = await Promise.all([one(sea).blur(name === 'near' ? 9 : 2).greyscale().raw().toBuffer(), name === 'near' ? one(built).blur(5).linear(26, 0).blur(3).greyscale().raw().toBuffer() : built])
    const rgb = Buffer.alloc(w * h * 3)
    for (let i = 0; i < w * h; i++) rgb.set([sea[i], shore[i], town[i]], i * 3)
    const big = await sharp(rgb, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 90, effort: 6, smartSubsample: true }).toFile(`${OUT}/mask-${name}.webp`)
    console.log('mask', name, (big.size / 1024).toFixed(0), 'KB')
  }
}

if (wanted('view')) {
  const near = mesh(PICTURES.near, 30, 7, (p) => (underGround(p[0], p[1], 12) ? heightAt(p) - 30 : nearHeight(p)), (x, z) => underGround(x, z, 12)), far = mesh(PICTURES.far, 260, 30, farHeight, (x, z) => x > PICTURES.near.x0 + 500 && x < PICTURES.near.x1 - 500 && z > PICTURES.near.z0 + 500 && z < PICTURES.near.z1 - 500)
  console.log('near', near.f.length / 3, 'far', far.f.length / 3, 'triangles; homes', homes.length)
  const some = homes.slice(0, HOMES), half = (v: number) => Math.round(v * 2)
  // Trees where the satellite sees dark green between the houses.
  const bands = [0, 1, 2].map((k) => loadRaster(`aerial-near-${k}`)), trees: { x: number; z: number; r: number; s: number }[] = [], cells = new Map<string, Home[]>()
  for (const b of homes) { const key = `${Math.floor(b.x / 40)},${Math.floor(b.z / 40)}`; cells.set(key, [...(cells.get(key) ?? []), b]) }
  const around = (x: number, z: number) => { const out: Home[] = []; for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) out.push(...(cells.get(`${Math.floor(x / 40) + i},${Math.floor(z / 40) + k}`) ?? [])); return out }
  for (let x = -4300; x < 2700; x += 11) for (let z = -2300; z < 3300; z += 11) {
    const p: Pt = [x + chance(x, z) * 9, z + chance(z, x) * 9], [e, n] = utm.forward(toLonLat(p)), b = bands[0], i = Math.floor((n - b.top) / b.pixel[1]) * b.width + Math.floor((e - b.left) / b.pixel[0]), [r, g, bl] = bands.map((q) => q.data[i])
    if (isSea(p) > 60 || r + g + bl > 200 || g < r * 0.98 || g < bl) continue
    const by = around(...p)
    if (by.length < 3 || by.some((h) => inside(p, h.ring))) continue
    trees.push({ x: p[0], z: p[1], r: 2.6 + chance(p[0]) * 3.4, s: (1 - (r + g + bl) / 260 + chance(p[1]) * 0.5) / distance(p, EYE) })
  }
  trees.sort((a, b) => b.s - a.s)
  const grove = trees.slice(0, 11000)
  const lamps: Pt[] = []
  for (const s of read('roads')) if (/^(motorway|trunk|primary|secondary|tertiary|residential)$/.test(s.class) && s.geometry.type === 'LineString') { const l = lineOf(s.geometry), gap = s.class === 'residential' ? 85 : 50; let next = chance(l[0][0], l[0][1]) * gap; for (let i = 1; i < l.length; i++) { const len = distance(l[i - 1], l[i]); for (; next < len; next += gap) lamps.push([l[i - 1][0] + ((l[i][0] - l[i - 1][0]) * next) / len, l[i - 1][1] + ((l[i][1] - l[i - 1][1]) * next) / len]); next -= len } }
  const lit = lamps.filter((p) => measured(p) < 330 && p[0] > PICTURES.near.x0 && p[0] < PICTURES.near.x1).sort((a, b) => chance(...a) - chance(...b)).slice(0, 14000)
  console.log('trees', trees.length, 'lamps', lamps.length)
  write('view', {
    near, far,
    homes: { x: some.map((b) => half(b.x)), z: some.map((b) => half(b.z)), long: some.map((b) => Math.max(1, half(b.long))), wide: some.map((b) => Math.max(1, half(b.wide))), turn: some.map((b) => b.turn), base: some.map((b) => b.base), high: some.map((b) => half(b.high)), roof: some.map((b) => b.roof) },
    trees: { x: grove.map((t) => half(t.x)), z: grove.map((t) => half(t.z)), y: grove.map((t) => Math.round(measured([t.x, t.z]))), r: grove.map((t) => Math.round(t.r)) },
    lamps: { x: lit.map((p) => half(p[0])), z: lit.map((p) => half(p[1])), y: lit.map((p) => Math.round(measured(p) + 7)) },
  } satisfies ViewFile)
}

// --- The top itself, and the lower station ------------------------------
if (wanted('top')) {
  const summit = (p: Pt) => p[0] > -1500 && p[0] < -1165 && p[1] > 3815 && p[1] < 4085, foot = (p: Pt) => p[0] > -1690 && p[0] < -1380 && p[1] > 2570 && p[1] < 2870
  const here = (l: Pt[]) => l.some(summit) || l.some(foot)
  const lines = (kind: string) => infrastructure.filter((x) => x.class === kind && x.geometry.type === 'LineString').map((x) => lineOf(x.geometry)).filter((l) => l.some(summit)).map(packRing)
  const dots = (kind: string) => infrastructure.filter((x) => x.class === kind && x.geometry.type === 'Point').map((x) => toWorld(x.geometry.coordinates)).filter(summit).flatMap((p) => p.map((v) => Math.round(v * 10)))
  const beds = (kind: string) => land.filter((x) => x.class === kind).flatMap((x) => ringsOf(x.geometry).slice(0, 1)).filter((r) => r.some(summit)).map((r) => packRing(simplify(r, 0.2)))
  const outline = (near: Pt) => packRing(ringsOf(topbuildings.map((b) => ({ b, at: ringsOf(b.geometry)[0] })).sort((p, q) => Math.min(...p.at.map((v: Pt) => distance(v, near))) - Math.min(...q.at.map((v: Pt) => distance(v, near))))[0].b.geometry)[0])
  const WAYS: Record<string, WayKind> = { footway: 'path', steps: 'steps', path: 'wild' }
  const ways = paths.filter((s) => WAYS[s.class] && s.geometry.type === 'LineString').map((s) => ({ s, l: lineOf(s.geometry) })).filter(({ l }) => here(l)).map(({ s, l }) => ({ k: WAYS[s.class], w: s.class === 'path' ? 1.1 : s.class === 'steps' ? 1.7 : l.some(foot) ? 2.4 : 1.9, p: packRing(l) }))
  const footway = paths.filter((s) => s.geometry.type === 'LineString').map((s) => lineOf(s.geometry)).find((l) => l.some((p) => distance(p, [-1623, 2609]) < 8) && l.some((p) => distance(p, [-1470, 2790]) < 14)) ?? []
  write('top', {
    rim: packRing(rim), ways, walls: lines('wall'), fences: lines('fence'), bridges: lines('bridge'), heath: beds('heath'), rock: beds('bare_rock'),
    benches: dots('bench'), bins: dots('waste_basket'), boards: dots('information'), views: dots('viewpoint'),
    station: outline([-1463.3, 3821.3]), cafe: outline([-1404.3, 3918]), shop: outline([-1439.6, 3920.2]), toilets: outline([-1416.8, 3948.1]), lower: outline([-1413.5, 2843]), hall: outline([-1500.6, 2798.5]),
    huts: topbuildings.filter((b) => b.class === 'shelter').map((b) => ringsOf(b.geometry)[0]).filter((r) => r.some(foot)).map(packRing),
    road: packRing(road), footway: packRing(footway),
  } satisfies TopFile)
  console.log('ways', ways.length, 'rim', rim.length, 'road', road.length, 'footway', footway.length)
}
