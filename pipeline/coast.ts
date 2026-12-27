/**
 * Step 2 for Chapman's Peak Drive: turns data/raw-coast into the files the game loads from public/coast when someone goes
 * there. Run with PLACE=coast.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import Delatin from 'delatin'
import proj4 from 'proj4'
import sharp from 'sharp'
import { PLACE, RAW_DIR, toLonLat, toWorld } from './area'
import { loadRaster } from './rasters'
import type { Raster } from './rasters'
import { distance, orientedBox, signedArea } from '../src/shared/geometry'
import type { Pt, Ring } from '../src/shared/geometry'
import { COAST, COAST_HORIZON, COAST_PICTURE, EVERY, PIECE, STRIP, packLand, toCoast } from '../src/shared/coast'
import type { Box, CoastView, RoadFile } from '../src/shared/coast'
import type { MountainFile } from '../src/shared/format'

if (PLACE !== 'coast') throw new Error('Run this with PLACE=coast, or it would read the wrong part of the map.')
const OUT = 'public/coast'
mkdirSync(`${OUT}/phone`, { recursive: true })
const only = process.argv.slice(2), wanted = (part: string) => !only.length || only.includes(part)
const read = (name: string) => JSON.parse(readFileSync(`${RAW_DIR}/${name}.json`, 'utf8')) as any[]
const write = (name: string, data: unknown) => {
  const text = JSON.stringify(data)
  writeFileSync(`${OUT}/${name}.json`, text)
  console.log(`${name}.json ${(text.length / 1024).toFixed(0)} KB`)
}
const soft = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const back = ([x, z]: Pt) => toLonLat([x + COAST[0], z + COAST[1]])
const lineOf = (g: any): Pt[] => g.coordinates.map(toCoast)
const ringsOf = (g: any): Pt[][] => (g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : []).map((r: number[][]) => r.slice(0, -1).map(toCoast))
const chance = (a: number, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v) }
const noise = (x: number, z: number) => { const i = Math.floor(x), k = Math.floor(z), u = soft(0, 1, x - i), v = soft(0, 1, z - k), a = chance(i, k), b = chance(i + 1, k), c = chance(i, k + 1), d = chance(i + 1, k + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v }

// --- The sea ------------------------------------------------------------
const water = read('water'), seas = water.filter((x) => /^(ocean|lake|lagoon|reservoir|water|pond|river)$/.test(x.class) && /Polygon/.test(x.geometry.type)).map((x) => ringsOf(x.geometry)).filter((r) => r.length)
async function wetIn(box: Box, cell: number) {
  const w = Math.round((box.x1 - box.x0) / cell), h = Math.round((box.z1 - box.z0) / cell)
  const d = seas.map((rings) => `<path fill="#fff" fill-rule="evenodd" d="${rings.map((r) => `M${r.map(([x, z]) => `${((x - box.x0) / cell).toFixed(1)} ${((z - box.z0) / cell).toFixed(1)}`).join('L')}Z`).join('')}"/>`).join('')
  const data = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%"/>${d}</svg>`), { limitInputPixels: false, unlimited: true }).greyscale().raw().toBuffer()
  return { data, w, h }
}
/** Metres to the nearest cell where `is` holds, near enough. */
function reach(is: (i: number) => boolean, w: number, h: number, cell: number) {
  const d = new Float32Array(w * h).fill(1e6), D = Math.SQRT2
  for (let i = 0; i < d.length; i++) if (is(i)) d[i] = 0
  const pull = (i: number, x: number, y: number, dx: number, dy: number, by: number) => { if (x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h) d[i] = Math.min(d[i], d[i + dy * w + dx] + by) }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; pull(i, x, y, -1, 0, 1); pull(i, x, y, 0, -1, 1); pull(i, x, y, -1, -1, D); pull(i, x, y, 1, -1, D) }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; pull(i, x, y, 1, 0, 1); pull(i, x, y, 0, 1, 1); pull(i, x, y, 1, 1, D); pull(i, x, y, -1, 1, D) }
  return d.map((v) => v * cell)
}

// --- The shape of the land ----------------------------------------------
const CELL = 2, W = (STRIP.x1 - STRIP.x0) / CELL + 1, H = (STRIP.z1 - STRIP.z0) / CELL + 1
const wetStrip = await wetIn({ ...STRIP, x1: STRIP.x1 + CELL, z1: STRIP.z1 + CELL }, CELL)
const offshore = reach((i) => wetStrip.data[i] < 128, W, H, CELL)
/** Heights every two metres, filled in between the surveyed lines the way a sheet of rubber would lie. */
const measured = (() => {
  type Level = { w: number; h: number; sum: Float32Array; n: Float32Array; pin: Uint8Array; y: Float32Array }
  const make = (w: number, h: number): Level => ({ w, h, sum: new Float32Array(w * h), n: new Float32Array(w * h), pin: new Uint8Array(w * h), y: new Float32Array(w * h) })
  const top = make(W, H)
  for (const { y, lines } of read('contours') as { y: number; lines: number[][][] }[]) for (const line of lines) {
    let was: Pt | null = null
    for (const p of line) {
      const at = toCoast(p)
      if (was) for (let n = Math.ceil(distance(was, at) / CELL), i = 0; i < n; i++) {
        const c = Math.round((was[0] + ((at[0] - was[0]) * i) / n - STRIP.x0) / CELL), r = Math.round((was[1] + ((at[1] - was[1]) * i) / n - STRIP.z0) / CELL)
        if (c >= 0 && r >= 0 && c < W && r < H) { top.sum[r * W + c] += y; top.n[r * W + c]++ }
      }
      was = at
    }
  }
  // The sea bed falls away from the shore.
  for (let i = 0; i < top.n.length; i++) if (offshore[i] > 3) { top.sum[i] = -Math.min(14, 0.4 + offshore[i] * 0.16); top.n[i] = 1 }
  const levels = [top]
  while (levels[levels.length - 1].w > 12) {
    const a = levels[levels.length - 1], b = make(Math.ceil(a.w / 2), Math.ceil(a.h / 2))
    for (let r = 0; r < a.h; r++) for (let c = 0; c < a.w; c++) { const i = r * a.w + c, k = (r >> 1) * b.w + (c >> 1); if (a.n[i]) { b.sum[k] += a.sum[i] / a.n[i]; b.n[k]++ } }
    levels.push(b)
  }
  for (let l = levels.length - 1; l >= 0; l--) {
    const a = levels[l], up = levels[l + 1], { w, h, y } = a
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
      const i = r * w + c
      a.pin[i] = a.n[i] ? 1 : 0
      if (a.n[i]) y[i] = a.sum[i] / a.n[i]
      else if (up) { const u = clamp((c - 0.5) / 2, 0, up.w - 1.001), v = clamp((r - 0.5) / 2, 0, up.h - 1.001), x = Math.floor(u), z = Math.floor(v), k = z * up.w + x; y[i] = (up.y[k] * (1 - u + x) + up.y[k + 1] * (u - x)) * (1 - v + z) + (up.y[k + up.w] * (1 - u + x) + up.y[k + up.w + 1] * (u - x)) * (v - z) }
    }
    for (let n = 0; n < 60; n++) for (let odd = 0; odd < 2; odd++) for (let r = 0; r < h; r++) for (let c = (r + odd) % 2; c < w; c += 2) {
      const i = r * w + c
      if (a.pin[i]) continue
      const want = (y[c ? i - 1 : i + 1] + y[c < w - 1 ? i + 1 : i - 1] + y[r ? i - w : i + w] + y[r < h - 1 ? i + w : i - w]) / 4
      y[i] += (want - y[i]) * 1.5
    }
  }
  return top.y
})()
const on = (grid: Float32Array) => ([x, z]: Pt) => {
  const u = clamp((x - STRIP.x0) / CELL, 0, W - 1.001), v = clamp((z - STRIP.z0) / CELL, 0, H - 1.001), c = Math.floor(u), r = Math.floor(v), i = r * W + c, a = u - c, b = v - r
  return (grid[i] * (1 - a) + grid[i + 1] * a) * (1 - b) + (grid[i + W] * (1 - a) + grid[i + W + 1] * a) * b
}
const naturalAt = on(measured)
console.log('surveyed', measured.reduce((a, b) => Math.max(a, b), 0).toFixed(0), 'metres at the highest')

// --- The road -----------------------------------------------------------
const centre: Pt[] = (() => {
  const parts = read('roads').filter((s) => s.names?.primary === 'Chapman\'s Peak Drive' && s.geometry.type === 'LineString').map((s) => lineOf(s.geometry)), long = (l: Pt[]) => l.reduce((n, p, i) => n + (i ? distance(p, l[i - 1]) : 0), 0)
  const [south, middle, north] = [...parts].sort((a, b) => long(b) - long(a))
  // Through the toll plaza the two directions part. One line runs down the middle of both.
  const raw = [...north, ...middle.slice(1), ...south], even: Pt[] = []
  let left = 0
  for (let i = 1; i < raw.length; i++) { const a = raw[i - 1], b = raw[i], len = distance(a, b); for (; left < len; left += EVERY / 2) even.push([a[0] + ((b[0] - a[0]) * left) / len, a[1] + ((b[1] - a[1]) * left) / len]); left -= len }
  // Corners of the map's line are rounded off.
  let line = even
  for (let n = 0; n < 14; n++) line = line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)]; return i && i < line.length - 1 ? [p[0] * 0.5 + (a[0] + b[0]) * 0.25, p[1] * 0.5 + (a[1] + b[1]) * 0.25] : p })
  return line
})()
type Bed = { p: Pt; d: Pt; y: number; l: number; r: number }
const spaced = (line: Pt[]) => { const out: Pt[] = []; let left = 0; for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], len = distance(a, b); for (; left < len; left += EVERY) out.push([a[0] + ((b[0] - a[0]) * left) / len, a[1] + ((b[1] - a[1]) * left) / len]); left -= len } return out }
const ways = (line: Pt[]) => line.map((_, i): Pt => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], len = distance(a, b); return [(b[0] - a[0]) / len, (b[1] - a[1]) / len] })
/** The right-hand side, looking towards Noordhoek. */
const side = (d: Pt): Pt => [-d[1], d[0]]
/** The map is a metre or two out in places. The road is where the survey found its level shelf. */
const settled = (() => {
  const line = spaced(centre), dirs = ways(line)
  const off = line.map((p, i) => {
    const s = side(dirs[i]); let best = 0, least = Infinity
    for (let o = -5; o <= 5; o += 0.5) {
      const ys = [-3, -1.5, 0, 1.5, 3].map((k) => naturalAt([p[0] + s[0] * (o + k), p[1] + s[1] * (o + k)])), rough = Math.max(...ys) - Math.min(...ys) + Math.abs(o) * 0.12
      if (rough < least) { least = rough; best = o }
    }
    return best
  })
  const mean = off.map((_, i) => { const near = off.slice(Math.max(0, i - 9), i + 10).sort((a, b) => a - b), mid = near.slice(Math.floor(near.length * 0.25), Math.ceil(near.length * 0.75)); return mid.reduce((a, b) => a + b, 0) / mid.length })
  const even = mean.map((_, i) => { const near = mean.slice(Math.max(0, i - 6), i + 7); return near.reduce((a, b) => a + b, 0) / near.length })
  console.log('road moved by', Math.min(...even).toFixed(1), 'to', Math.max(...even).toFixed(1), 'metres')
  return spaced(line.map((p, i): Pt => { const s = side(dirs[i]); return [p[0] + s[0] * even[i], p[1] + s[1] * even[i]] }))
})()
const toRoad = (p: Pt, line = settled) => { let best = { d: Infinity, i: 0 }; line.forEach((q, i) => { const d = distance(p, q); if (d < best.d) best = { d, i } }); return best }
const HALF = 3.9
const infrastructure = read('infrastructure')
const beds: Bed[] = (() => {
  const dirs = ways(settled), ys = settled.map(naturalAt)
  const level = ys.map((_, i) => { const near = ys.slice(Math.max(0, i - 6), i + 7).sort((a, b) => a - b); return near[near.length >> 1] })
  let y = level
  for (let n = 0; n < 60; n++) y = y.map((v, i) => (i && i < y.length - 1 ? v * 0.5 + (y[i - 1] + y[i + 1]) * 0.25 : v))
  const l = settled.map(() => HALF), r = settled.map(() => HALF)
  // Lay-bys and viewpoints widen the road on their own side.
  for (const x of infrastructure) {
    if (x.class !== 'parking' || !/Polygon/.test(x.geometry.type)) continue
    const ring = ringsOf(x.geometry)[0], hits = ring.map((p) => ({ p, ...toRoad(p) }))
    if (Math.min(...hits.map((h) => h.d)) > 9 || Math.max(...hits.map((h) => h.d)) > 32) continue
    const outs = hits.map((h) => { const s = side(dirs[h.i]), q = settled[h.i]; return { i: h.i, o: (h.p[0] - q[0]) * s[0] + (h.p[1] - q[1]) * s[1] } }), mid = outs.reduce((a, o) => a + o.o, 0) / outs.length
    const from = Math.min(...outs.map((o) => o.i)), to = Math.max(...outs.map((o) => o.i)), wide = clamp(Math.max(...outs.map((o) => Math.abs(o.o))), 7, 17), at = mid > 0 ? r : l
    for (let i = Math.max(0, from - 5); i <= Math.min(at.length - 1, to + 5); i++) at[i] = Math.max(at[i], HALF + (wide - HALF) * soft(from - 5, from, i) * soft(to + 5, to, i))
    console.log('lay-by', mid > 0 ? 'right' : 'left', from * EVERY, 'to', to * EVERY, 'm,', wide.toFixed(0), 'wide')
  }
  return settled.map((p, i) => ({ p, d: dirs[i], y: y[i], l: l[i], r: r[i] }))
})()
const along = (lonLat: Pt) => { const near = toRoad([lonLat[0] - COAST[0], lonLat[1] - COAST[1]]); return { d: near.i * EVERY, away: near.d } }
const lookout = along([-5756, 17168]), toll = along([-4351, 15563])
for (const i of [Math.round(lookout.d / EVERY)]) for (let k = -9; k <= 9; k++) if (beds[i + k]) beds[i + k].r = Math.max(beds[i + k].r, HALF + 7.5 * soft(-9, -5, k) * soft(9, 5, k))
for (let i = Math.round(toll.d / EVERY), k = -16; k <= 16; k++) { const w = HALF + 5.4 * soft(-16, -7, k) * soft(16, 7, k); beds[i + k].l = Math.max(beds[i + k].l, w); beds[i + k].r = Math.max(beds[i + k].r, w) }
console.log('road', beds.length * EVERY, 'm; heights', Math.min(...beds.map((b) => b.y)).toFixed(0), 'to', Math.max(...beds.map((b) => b.y)).toFixed(0), '; steepest', Math.max(...beds.map((b, i) => (i ? Math.abs(b.y - beds[i - 1].y) / EVERY : 0))).toFixed(2), '; lookout', lookout, 'toll', toll)

/** Metres from the road's middle, for every cell, and which point of the road is nearest. */
const nearRoad = new Float32Array(W * H).fill(1e6), whichBed = new Int32Array(W * H).fill(-1)
{
  const R = 45
  beds.forEach((b, n) => {
    for (let r = Math.max(0, Math.floor((b.p[1] - R - STRIP.z0) / CELL)); r <= Math.min(H - 1, (b.p[1] + R - STRIP.z0) / CELL); r++) for (let c = Math.max(0, Math.floor((b.p[0] - R - STRIP.x0) / CELL)); c <= Math.min(W - 1, (b.p[0] + R - STRIP.x0) / CELL); c++) {
      const i = r * W + c, d = Math.hypot(STRIP.x0 + c * CELL - b.p[0], STRIP.z0 + r * CELL - b.p[1])
      if (d < nearRoad[i]) { nearRoad[i] = d; whichBed[i] = n }
    }
  })
}
const farRoad = reach((i) => nearRoad[i] < 6, W, H, CELL)
/** How steep the cliff over the road is, and how high it stands five metres in. */
const cliffAt = (i: number) => { const b = beds[i], s = side(b.d); return naturalAt([b.p[0] - s[0] * 12, b.p[1] - s[1] * 12]) - b.y }

// --- What stands on it --------------------------------------------------
/** The half tunnel is cut into the foot of the peak, where the cliff stands steepest over the road for its whole 155 metres. The canopy is on the tightest bend nearby. */
const TUNNEL = 156, CANOPY = 40
const steepest = (long: number, from: number, to: number) => { const n = long / EVERY; let best = -Infinity, at = 0; for (let i = Math.round(from / EVERY); i < Math.round(to / EVERY) - n; i++) { let s = 0; for (let k = 0; k <= n; k++) s += Math.min(28, cliffAt(i + k)); if (s > best) { best = s; at = i } } return { d: at * EVERY, mean: best / n } }
const half = steepest(TUNNEL, lookout.d + 150, lookout.d + 1500)
const canopy = (() => { let best = 0, at = 0; for (let i = Math.round((lookout.d - 900) / EVERY); i < Math.round((half.d + 1300) / EVERY); i++) { if (i * EVERY > half.d - 120 && i * EVERY < half.d + TUNNEL + 80) continue; const a = beds[i].d, b = beds[i + 10].d, turn = a[0] * b[1] - a[1] * b[0], high = cliffAt(i + 5); if (high > 7 && Math.abs(turn) * Math.min(1, high / 14) > best) { best = Math.abs(turn) * Math.min(1, high / 14); at = i } } return at * EVERY })()
console.log('half tunnel at', half, 'canopy at', canopy)
/** Nets stand above the road where the cliff is high, 1.6 kilometres of them. */
const fences: Pt[] = (() => {
  const high = beds.map((_, i) => (i * EVERY > half.d - 30 && i * EVERY < half.d + TUNNEL + 30) || Math.abs(i * EVERY - canopy - 20) < 50 ? 0 : cliffAt(i) > 9 ? 1 : 0), out: Pt[] = []
  for (let i = Math.round((lookout.d - 1500) / EVERY), from = -1; i < beds.length; i++) { if (high[i] && from < 0) from = i; if ((!high[i] || (i - from) * EVERY > 180) && from >= 0) { if ((i - from) * EVERY > 50) { out.push([from * EVERY, i * EVERY]); i += 14 } from = -1 } }
  const keep: Pt[] = []; let sum = 0
  for (const f of out) if (sum < 1600) { keep.push(f); sum += f[1] - f[0] }
  console.log('nets', keep.length, 'in', sum, 'm')
  return keep
})()

/** The low stone wall stands wherever the ground drops away on the sea side. */
const walls: Pt[] = (() => {
  const drops = beds.map((b) => { const s = side(b.d); return Math.min(...[6, 9, 13].map((k) => naturalAt([b.p[0] + s[0] * (b.r + k), b.p[1] + s[1] * (b.r + k)]))) < b.y - 2.2 }), out: Pt[] = []
  drops.forEach((yes, i) => { const last = out[out.length - 1]; if (!yes) return; if (last && (i - last[1]) * EVERY < 50) last[1] = i; else out.push([i, i]) })
  const keep = out.filter(([a, b]) => (b - a) * EVERY > 24).map(([a, b]): Pt => [a * EVERY, b * EVERY])
  console.log('wall in', keep.length, 'stretches,', keep.reduce((n, [a, b]) => n + b - a, 0), 'm')
  return keep
})()

if (wanted('road')) write('road', {
  x: beds.map((b) => Math.round(b.p[0] * 10)), z: beds.map((b) => Math.round(b.p[1] * 10)), y: beds.map((b) => Math.round(b.y * 100)), l: beds.map((b) => Math.round(b.l * 10)), r: beds.map((b) => Math.round(b.r * 10)),
  tunnel: [half.d, half.d + TUNNEL], canopy: [canopy, canopy + CANOPY], toll: toll.d, lookout: lookout.d, fences, walls,
  views: infrastructure.filter((x) => x.class === 'viewpoint' && x.geometry.type === 'Point').map((x) => ({ name: x.names?.primary ?? '', ...along(toWorld(x.geometry.coordinates)) })).filter((v) => v.away < 40).map(({ name, d }) => ({ name, d })).sort((a, b) => a.d - b.d),
} satisfies RoadFile)

// --- The ground as drawn ------------------------------------------------
const shaped = new Float32Array(measured)
for (let r = 1; r < H - 1; r++) for (let c = 1; c < W - 1; c++) {
  const i = r * W + c, x = STRIP.x0 + c * CELL, z = STRIP.z0 + r * CELL, steep = Math.hypot(measured[i + 1] - measured[i - 1], measured[i + W] - measured[i - W]) / (2 * CELL)
  let y = measured[i]
  // The sandstone lies in level beds, so steep faces break into ledges. Below the road it is granite, which doesn't.
  const beds_ = soft(0.75, 1.5, steep) * soft(1.5, 6, y)
  if (beds_ > 0) {
    const step = 5.5 + 3 * noise(x * 0.004 + 9, z * 0.004), lift = y + 3 * noise(x * 0.012, z * 0.012 + 4), k = lift / step, f = k - Math.floor(k)
    y += ((Math.floor(k) + soft(0.25, 0.75, f)) * step - lift) * 0.75 * beds_ + (noise(x * 0.09, z * 0.09) - 0.5) * 3.4 * beds_ + (noise(x * 0.31, z * 0.31) - 0.5) * 1.6 * beds_
  }
  const n = whichBed[i]
  if (n >= 0) {
    const b = beds[n], s = side(b.d), o = (x - b.p[0]) * s[0] + (z - b.p[1]) * s[1], edge = o > 0 ? b.r : b.l, out = Math.abs(o) - edge
    if (n > 0 && n < beds.length - 1 && out < 26) {
      // Level under the tar and a step beyond it. The cliff side is cut steeply, the sea side falls away as it did.
      const cut = o < 0 ? soft(1.6, y > b.y ? 3.8 : 9, out) : soft(1.8, y < b.y ? 7 : 12, out)
      y = (b.y - 0.35) * (1 - cut) + y * cut
      if (o > 0 && out > 1.8) y = Math.min(y, b.y - 0.35 + Math.max(0, out - 6) * 0.35)
    }
  }
  shaped[i] = y
}
const groundAt = on(shaped)
if (wanted('land')) {
  /** Settles for less detail the further from the road it is, and on faces so steep that height hardly shows. */
  class Uneven extends Delatin {
    allowed: Float32Array
    constructor(data: Float32Array, w: number, h: number, allowed: Float32Array) { super(new Float32Array(4), 2, 2); this.allowed = allowed; Object.assign(this, { data, width: w, height: h, coords: [], triangles: [], _halfedges: [], _candidates: [], _queueIndices: [], _queue: [], _errors: [], _pending: [], _pendingLen: 0, _rmsdSum: 0 }); (this as any)._init() }
    _findCandidate(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, t: number) {
      const me = this as any, area = (cx - ax) * (by - ay) - (cy - ay) * (bx - ax), z = [me.heightAt(ax, ay), me.heightAt(bx, by), me.heightAt(cx, cy)]
      let worst = 0, mx = 0, my = 0
      const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), y0 = Math.min(ay, by, cy), y1 = Math.max(ay, by, cy)
      // Big triangles are tried here and there. They are cut up again in any case.
      const hop = Math.max(1, Math.floor(Math.sqrt(((x1 - x0) * (y1 - y0)) / 40000)))
      for (let y = y0; y <= y1; y += hop) {
        let from = x1, to = x0
        for (const [px, py, qx, qy] of [[ax, ay, bx, by], [bx, by, cx, cy], [cx, cy, ax, ay]]) { if (py === qy) { if (py === y) { from = Math.min(from, px, qx); to = Math.max(to, px, qx) } continue } if (y < Math.min(py, qy) || y > Math.max(py, qy)) continue; const x = px + ((qx - px) * (y - py)) / (qy - py); from = Math.min(from, x); to = Math.max(to, x) }
        for (let x = Math.ceil(from - 1e-9); x <= to + 1e-9; x += hop) {
          const u = ((cx - x) * (by - y) - (cy - y) * (bx - x)) / area, v = ((ax - x) * (cy - y) - (ay - y) * (cx - x)) / area, i = y * me.width + x
          const off = Math.abs(z[0] * u + z[1] * v + z[2] * (1 - u - v) - me.data[i]) / (this.allowed?.[i] ?? 1)
          if (off > worst) { worst = off; mx = x; my = y }
        }
      }
      if ((mx === ax && my === ay) || (mx === bx && my === by) || (mx === cx && my === cy)) worst = 0
      me._candidates[2 * t] = mx; me._candidates[2 * t + 1] = my
      me._queuePush(t, worst)
    }
  }
  const allowed = new Float32Array(W * H)
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const i = r * W + c, a = Math.max(1, Math.min(W - 2, c)) + Math.max(1, Math.min(H - 2, r)) * W, steep = Math.hypot(shaped[a + 1] - shaped[a - 1], shaped[a + W] - shaped[a - W]) / (2 * CELL), far = farRoad[i]
    allowed[i] = Math.min(9, 0.3 + Math.max(0, far - 14) * 0.016) * Math.sqrt(1 + Math.min(9, steep * steep)) * (offshore[i] > 25 ? 6 : 1)
  }
  console.time('mesh')
  const tin = new Uneven(shaped, W, H, allowed) as any
  while (tin._errors[0] > 1 && tin.triangles.length < 3 * 330_000) tin.refine()
  console.timeEnd('mesh')
  type Tile = { v: [number, number, number][]; f: number[]; seen: Map<number, number> }
  const tiles = new Map<string, Tile>(), put = (key: string) => { const had: Tile = tiles.get(key) ?? { v: [], f: [], seen: new Map() }; tiles.set(key, had); return had }
  let drowned = 0
  for (let i = 0; i < tin.triangles.length; i += 3) {
    const t: number[] = [tin.triangles[i], tin.triangles[i + 1], tin.triangles[i + 2]], at = t.map((k): [number, number, number] => { const c = tin.coords[k * 2], r = tin.coords[k * 2 + 1]; return [STRIP.x0 + c * CELL, shaped[r * W + c], STRIP.z0 + r * CELL] })
    if (at.every((p) => p[1] < -5)) { drowned++; continue }
    const mid = [0, 2].map((k) => (at[0][k] + at[1][k] + at[2][k]) / 3), tile = put(`${Math.floor(mid[0] / PIECE)},${Math.floor(mid[1] / PIECE)}`)
    const ids = t.map((k, n) => { let id = tile.seen.get(k); if (id === undefined) { id = tile.v.length; tile.v.push(at[n]); tile.seen.set(k, id) } return id })
    const up = (at[1][2] - at[0][2]) * (at[2][0] - at[0][0]) - (at[1][0] - at[0][0]) * (at[2][2] - at[0][2])
    tile.f.push(ids[0], up > 0 ? ids[1] : ids[2], up > 0 ? ids[2] : ids[1])
  }
  const all = [...tiles.values()]
  console.log('land', tin.triangles.length / 3 - drowned, 'triangles in', all.length, 'pieces; most points in one', Math.max(...all.map((t) => t.v.length)), '; worst', tin._errors[0].toFixed(2))
  const bytes = packLand(all)
  writeFileSync(`${OUT}/land.bin`, bytes)
  console.log(`land.bin ${(bytes.length / 1024).toFixed(0)} KB`)
}

// --- The picture, and where the water is --------------------------------
const utm = proj4('WGS84', '+proj=utm +zone=34 +south +datum=WGS84 +units=m')
const PIXEL = 8, wetWide = await wetIn(COAST_PICTURE, PIXEL)
const isSea = ([x, z]: Pt) => { const c = Math.floor((x - COAST_PICTURE.x0) / PIXEL), r = Math.floor((z - COAST_PICTURE.z0) / PIXEL); return c >= 0 && r >= 0 && c < wetWide.w && r < wetWide.h && wetWide.data[r * wetWide.w + c] > 127 }
if (wanted('pictures')) {
  const { w, h } = wetWide, box = COAST_PICTURE, bands = [0, 1, 2].map((k) => loadRaster(`aerial-near-${k}`)), out = Buffer.alloc(w * h * 3), b = bands[0] as Raster
  const curve = (t: number) => [((-0.5 * t + 1) * t - 0.5) * t, (1.5 * t - 2.5) * t * t + 1, ((-1.5 * t + 2) * t + 0.5) * t, (0.5 * t - 0.5) * t * t]
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const [e, n] = utm.forward(back([box.x0 + (c + 0.5) * PIXEL, box.z0 + (r + 0.5) * PIXEL])), u = (e - b.left) / b.pixel[0] - 0.5, v = (n - b.top) / b.pixel[1] - 0.5, i = Math.floor(u), j = Math.floor(v), cu = curve(u - i), cv = curve(v - j)
    for (let k = 0; k < 3; k++) { let sum = 0; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) sum += bands[k].data[clamp(j + y - 1, 0, b.height - 1) * b.width + clamp(i + x - 1, 0, b.width - 1)] * cu[x] * cv[y]; out[(r * w + c) * 3 + k] = clamp(sum, 0, 255) }
  }
  const whole = sharp(out, { raw: { width: w, height: h, channels: 3 } })
  for (const [name, k] of [['near', 1], ['phone/near', 0.5]] as const) { const f = await whole.clone().resize(Math.round(w * k), Math.round(h * k)).webp({ quality: 78, effort: 6, smartSubsample: true }).toFile(`${OUT}/${name}.webp`); console.log(name, w * k, h * k, (f.size / 1024).toFixed(0), 'KB') }
  // Red says how far out to sea a place is and green how far inland, sixteen metres to a step near the shore and more beyond.
  const sea = reach((i) => wetWide.data[i] < 128, w, h, PIXEL), land = reach((i) => wetWide.data[i] >= 128, w, h, PIXEL), rgb = Buffer.alloc(w * h * 3)
  for (let i = 0; i < w * h; i++) rgb.set([Math.round(255 * Math.sqrt(Math.min(1, sea[i] / 1600))), Math.round(255 * Math.sqrt(Math.min(1, land[i] / 1600))), 0], i * 3)
  const f = await sharp(rgb, { raw: { width: w, height: h, channels: 3 } }).webp({ lossless: true, effort: 6 }).toFile(`${OUT}/shore.webp`)
  console.log('shore', (f.size / 1024).toFixed(0), 'KB')
}

// --- Hills all round, and the houses at both ends -----------------------
if (wanted('view')) {
  const sample = (r: Raster, ll: number[]) => { const c = (ll[0] - r.left) / r.pixel[0] - 0.5, k = (ll[1] - r.top) / r.pixel[1] - 0.5; if (c < 0 || k < 0 || c >= r.width - 1 || k >= r.height - 1) return NaN; const i = Math.floor(k) * r.width + Math.floor(c), u = c - Math.floor(c), v = k - Math.floor(k); return (r.data[i] * (1 - u) + r.data[i + 1] * u) * (1 - v) + (r.data[i + r.width] * (1 - u) + r.data[i + r.width + 1] * u) * v }
  const close = loadRaster('terrain'), far = [0, 1].map((i) => loadRaster(`terrain-far-${i}`)), P = COAST_PICTURE
  const inStrip = (x: number, z: number, by: number) => x > STRIP.x0 + by && x < STRIP.x1 - by && z > STRIP.z0 + by && z < STRIP.z1 - by
  const nearHeight = (p: Pt) => { if (isSea(p)) return -8; if (inStrip(...p, 60)) return naturalAt(p) - 40; const y = sample(close, back(p)); return Number.isNaN(y) ? 0 : Math.max(1, inStrip(...p, -1) ? naturalAt(p) : y) }
  const farHeight = (p: Pt) => { if (p[0] > P.x0 + 600 && p[0] < P.x1 - 600 && p[1] > P.z0 + 600 && p[1] < P.z1 - 600) return -60; for (const r of far) { const y = sample(r, back(p)); if (!Number.isNaN(y)) return y < 1.5 ? -12 : y } return -12 }
  const mesh = (box: Box, cell: number, error: number, height: (p: Pt) => number, hole: (x: number, z: number) => boolean): MountainFile => {
    const w = Math.floor((box.x1 - box.x0) / cell) + 1, h = Math.floor((box.z1 - box.z0) / cell) + 1, tin = new Delatin(Float32Array.from({ length: w * h }, (_, i) => height([box.x0 + (i % w) * cell, box.z0 + Math.floor(i / w) * cell])), w, h), v: number[] = [], f: number[] = []
    tin.run(error)
    for (let i = 0; i < tin.coords.length; i += 2) v.push(Math.round(box.x0 + tin.coords[i] * cell), Math.round(tin.heightAt(tin.coords[i], tin.coords[i + 1])), Math.round(box.z0 + tin.coords[i + 1] * cell))
    for (let i = 0; i < tin.triangles.length; i += 3) { const tri = [...tin.triangles.slice(i, i + 3)]; if (!tri.every((t) => hole(v[t * 3], v[t * 3 + 2])) && !tri.every((t) => v[t * 3 + 1] < -5)) f.push(...tri) }
    return { v, f }
  }
  const near = mesh(P, 24, 5, nearHeight, (x, z) => inStrip(x, z, 60)), wide = mesh(COAST_HORIZON, 260, 26, farHeight, (x, z) => x > P.x0 + 600 && x < P.x1 - 600 && z > P.z0 + 600 && z < P.z1 - 600)
  const homes = read('buildings').flatMap((b) => {
    const ring = ringsOf(b.geometry)[0] as Ring | undefined, area = ring ? Math.abs(signedArea(ring)) : 0
    if (!ring || area < 35) return []
    const { centre, axis, half: size, area: whole } = orientedBox(ring), fill = Math.max(0.6, Math.sqrt(area / whole)), high = b.height ?? (b.num_floors ? b.num_floors * 3 + 1 : area > 90 ? 5.6 : 3.4), away = toRoad(centre)
    if (centre[0] < P.x0 || centre[0] > P.x1 || centre[1] < P.z0 || centre[1] > P.z1 || away.d < beds[away.i].r + Math.max(...size) + 1) return []
    const base = inStrip(...centre, 20) ? groundAt(centre) : nearHeight(centre)
    return base < 0.5 ? [] : [{ x: centre[0], z: centre[1], long: size[0] * fill, wide: size[1] * fill, turn: Math.round((Math.atan2(axis[1], axis[0]) * 180) / Math.PI), base: Math.floor(base) - 1, high: Math.min(high, 40) + 1, roof: area < 500 && high < 10 ? 3 + Math.floor(chance(...centre) * 4) : 0, score: Math.sqrt(area) / (60 + away.d) ** 1.2 }]
  }).sort((a, b) => b.score - a.score).slice(0, 9000), two = (v: number) => Math.round(v * 2)
  console.log('near', near.f.length / 3, 'far', wide.f.length / 3, 'triangles; homes', homes.length)
  write('view', { near, far: wide, homes: { x: homes.map((b) => two(b.x)), z: homes.map((b) => two(b.z)), long: homes.map((b) => Math.max(1, two(b.long))), wide: homes.map((b) => Math.max(1, two(b.wide))), turn: homes.map((b) => b.turn), base: homes.map((b) => b.base), high: homes.map((b) => two(b.high)), roof: homes.map((b) => b.roof) } } satisfies CoastView)
}
