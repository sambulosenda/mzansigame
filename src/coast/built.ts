/** What people built along the road: the tar and its lines, the low stone wall, the canopy, the half tunnel, the catch fences and the toll booths. */
import { BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from 'three'
import { seeded } from '../city/buildings'
import { Mesher, hex, shade } from '../city/mesher'
import type { Rgb, V3 } from '../city/mesher'
import { LAYER } from '../city/surfaces'
import type { Pt } from '../shared/geometry'
import type { Ground } from './ground'
import type { Bed, Road } from './road'

/** Metres of road to one piece. */
export const STRETCH = 320
const TAR = hex(0x5d5c5b), WHITE = hex(0xe9e7df), YELLOW = hex(0xd9a92c), CONCRETE = hex(0xb7b2a6), COPING = hex(0xc9c2b2), STONE: Rgb[] = [hex(0xa89a86), hex(0x9a8c79), hex(0xb3a58f)], GRAVEL = hex(0x9b8468), STEEL = hex(0x8d9496)

const spot = (b: Bed, o: number, y: number): V3 => [b.x - b.dz * o, b.y + y, b.z + b.dx * o]
type Strip = { /** Metres towards the sea, and up from the tar. */ at: (d: number, b: Bed) => Pt[]; colour: (k: number, d: number) => Rgb; layer: number | ((k: number) => number) }
/** Draws an outline along the road. Going towards the sea along the outline, its face is up. */
export function sweep(m: Mesher, road: Road, from: number, to: number, step: number, { at, colour, layer }: Strip) {
  const n = Math.max(1, Math.round((to - from) / step)), b = {} as Bed
  let last: number[] = []
  for (let i = 0; i <= n; i++) {
    const d = from + ((to - from) * i) / n, p = at(d, road.at(d, b)), now: number[] = []
    const rise = (road.at(d + 2).y - road.at(d - 2).y) / 4
    let u = 0
    for (let k = 0; k + 1 < p.length; k++) {
      const [o0, y0] = p[k], [o1, y1] = p[k + 1], w = Math.hypot(o1 - o0, y1 - y0) || 1, side = -(y1 - y0) / w, up = (o1 - o0) / w, nor: V3 = [-b.dz * side - b.dx * rise * up, up, b.dx * side - b.dz * rise * up], c = colour(k, d), l = typeof layer === 'number' ? layer : layer(k)
      now.push(m.vertex(spot(b, o0, y0), nor, c, u, d, l), m.vertex(spot(b, o1, y1), nor, c, u + w, d, l)); u += w
      if (i) { m.tri(last[k * 2], last[k * 2 + 1], now[k * 2 + 1]); m.tri(last[k * 2], now[k * 2 + 1], now[k * 2]) }
    }
    last = now
  }
}
/** The flat ends of an outline that bulges outwards. */
function caps(m: Mesher, road: Road, d: number, p: Pt[], ahead: boolean, colour: Rgb, layer: number) {
  const b = road.at(d, {} as Bed), mid: Pt = [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length], c = spot(b, ...mid)
  p.forEach((q, i) => { const e = p[(i + 1) % p.length], u = spot(b, ...q), v = spot(b, ...e); if (ahead) m.face(c, v, u, colour, layer, [mid, e, q]); else m.face(c, u, v, colour, layer, [mid, q, e]) })
}

export const WALL = { off: 0.55, wide: 0.45, high: 0.78 }
export function buildRoad(road: Road, ground: Ground, phone: boolean) {
  const r = seeded(31, 7), tiles: { tar: BufferGeometry; paint: BufferGeometry; solid: BufferGeometry; mid: number }[] = []
  for (let from = 0; from < road.length; from += STRETCH) {
    const to = Math.min(road.length, from + STRETCH), tight = Math.max(...Array.from({ length: 81 }, (_, i) => Math.abs(road.at(from + (i / 80) * (to - from)).bend)))
    // More points round a hairpin, or its lines would show corners.
    const step = (tight > 0.03 ? 1 : tight > 0.012 ? 2 : 4) * (phone ? 2 : 1), tar = new Mesher(), paint = new Mesher(), solid = new Mesher()
    sweep(tar, road, from, to, step, { at: (_, b) => [[-b.l, 0], [0, 0.05], [b.r, 0]], colour: () => TAR, layer: LAYER.asphalt })
    // A concrete gutter below the cliff, and gravel on both sides.
    sweep(solid, road, from, to, step, { at: (_, b) => [[-b.l - 2.6, -0.42], [-b.l - 0.85, -0.04], [-b.l - 0.72, 0.02], [-b.l - 0.4, -0.1], [-b.l, 0]], colour: (k) => (k ? CONCRETE : GRAVEL), layer: (k) => (k ? LAYER.concrete : LAYER.plain) })
    sweep(solid, road, from, to, step, { at: (_, b) => [[b.r, 0], [b.r + 1.1, -0.05], [b.r + 2.4, -0.45]], colour: () => GRAVEL, layer: LAYER.plain })
    const line = (o: (d: number, b: Bed) => number, wide: number, colour: Rgb, a = from, z = to, gap = step) => sweep(paint, road, a, z, gap, { at: (d, b) => { const c = o(d, b), y = (v: number) => 0.056 - 0.05 * Math.min(1, Math.abs(v) / (v < 0 ? b.l : b.r)); return [[c - wide / 2, y(c - wide / 2)], [c + wide / 2, y(c + wide / 2)]] }, colour: () => colour, layer: LAYER.plain })
    line((_, b) => -Math.min(b.l - 0.3, 3.55), 0.12, YELLOW); line((_, b) => Math.min(b.r - 0.3, 3.55), 0.12, YELLOW)
    // No overtaking wherever it bends, which is nearly everywhere.
    for (let d = from; d < to; d += 12) {
      if (road.island(d) > 0.05 || road.island(d + 12) > 0.05) continue
      const tight = Math.max(...[-24, 0, 12, 36].map((k) => Math.abs(road.at(d + k).bend))) > 0.004, end = Math.min(to, d + 12)
      if (tight) { line(() => -0.11, 0.1, WHITE, d, end); line(() => 0.11, 0.1, WHITE, d, end) } else line(() => 0, 0.11, WHITE, d + 1, Math.min(to, d + 5))
    }
    for (const [a, z] of road.walls) {
      const w0 = Math.max(a, from), w1 = Math.min(z, to)
      if (w1 - w0 < 1) continue
      // The wall steps aside at the canopy, whose columns stand in its place.
      sweep(solid, road, w0, w1, step, { at: (_, b) => { const o = b.r + WALL.off; return [[o, -0.3], [o + 0.03, WALL.high - 0.1]] }, colour: (_, d) => STONE[Math.floor(d / 16) % 3], layer: LAYER.sandstone })
      sweep(solid, road, w0, w1, step, { at: (_, b) => { const o = b.r + WALL.off; return [[o - 0.04, WALL.high - 0.1], [o - 0.04, WALL.high], [o + WALL.wide + 0.04, WALL.high], [o + WALL.wide + 0.04, WALL.high - 0.1]] }, colour: () => COPING, layer: LAYER.concrete })
      sweep(solid, road, w0, w1, step, { at: (_, b) => { const o = b.r + WALL.off + WALL.wide; return [[o - 0.03, WALL.high - 0.1], [o + 0.1, -2]] }, colour: (_, d) => STONE[Math.floor(d / 16) % 3], layer: LAYER.sandstone })
      for (const [d, ahead] of [[a, false], [z, true]] as const) if (d >= from && d < to) { const b = road.at(d), o = b.r + WALL.off; caps(solid, road, d, [[o, -0.6], [o, WALL.high], [o + WALL.wide, WALL.high], [o + WALL.wide, -0.6]], ahead, STONE[0], LAYER.sandstone) }
    }
    // Rocks that came down and were pushed aside.
    for (let d = from + 6; d < to; d += 5 + r() * 26) {
      const b = road.at(d, {} as Bed), o = -b.l - 1.3 - r() * 1.5, s = 0.1 + r() ** 3 * 0.45, p = spot(b, o, 0), y = ground.heightAt(p[0], p[2]) ?? p[1]
      if (Math.abs(d - road.toll) < 70) continue
      solid.column([p[0], y - 0.05, p[2]], s, s * 0.55, s * 1.1, shade(hex(0x8f6d52), 0.7 + r() * 0.5), 5, true, LAYER.sandstone)
    }
    tiles.push({ tar: tar.build(), paint: paint.build(), solid: solid.build(), mid: (from + to) / 2 })
  }
  return tiles
}

/** How high the roof of the half tunnel is above the tar. */
export const HEAD = 5.4
const wave = (a: number, b: number) => Math.sin(a * 0.71 + b * 1.3) * 0.5 + Math.sin(a * 1.93 - b * 2.1 + 1) * 0.3 + Math.sin(a * 4.3 + b * 3.7 + 2) * 0.2
/** The half tunnel: a roof blasted out of the living rock, open to the sea. Worn with the same skin as the land. */
export function halfTunnel(road: Road, ground: Ground) {
  const [from, to] = road.tunnel, pos: number[] = [], over: number[] = [], idx: number[] = [], step = 2, n = Math.round((to - from) / step), b = {} as Bed
  let across = 0
  for (let i = 0; i <= n; i++) {
    const d = from + i * step, ends = Math.min(i, n - i) / 6, out = Math.min(1, 0.35 + ends * 0.65), lip = 2.6 + 1.7 * wave(d * 0.09, 3) - (1 - out) * 4
    road.at(d, b)
    const rows: Pt[] = [[-b.l - 3.4, -0.6], [-b.l - 2.6, 1.4], [-b.l - 2.3, 3], [-b.l - 1.7, 4.4], [-b.l - 0.4, HEAD + 0.3], [-1.8, HEAD + 0.9], [0.3, HEAD + 1], [lip - 0.7, HEAD + 0.8], [lip, HEAD + 1.3], [lip + 0.15, HEAD + 2.8], [lip - 0.5, HEAD + 4.6], [lip - 1.7, HEAD + 6.6], [lip - 3.4, HEAD + 9], [-4.6, HEAD + 12], [-7.5, HEAD + 15.5], [-11, HEAD + 18.5], [-15, HEAD + 21], [-19, HEAD + 23]]
    across = rows.length
    rows.forEach(([o, y], k) => {
      const rough = k < 1 ? 0 : k < 8 ? 0.32 : 0.75, p = spot(b, o + wave(d * 0.42, k * 1.7) * rough, Math.max(k < 8 ? 0.0 + (k ? HEAD * (k > 3 ? 1 : 0) : -0.6) : HEAD + 1, y + wave(d * 0.37 + 9, k * 2.3) * rough))
      // The last rows go in under the cliff behind.
      if (k > 12) { const g = ground.heightAt(p[0], p[2]); if (g !== null) p[1] = k === rows.length - 1 ? Math.min(p[1], g - 1.5) : p[1] }
      pos.push(...p); over.push(Math.max(6, y))
    })
    if (i) for (let k = 0; k + 1 < across; k++) { const a = (i - 1) * across + k, c = i * across + k; idx.push(a, c + 1, a + 1, a, c, c + 1) }
  }
  // Rock at the two ends, between the roof and the cliff.
  for (const [i, ahead] of [[0, false], [n, true]] as const) { const at = i * across, first = pos.length / 3; for (let k = 0; k < across; k++) { pos.push(...pos.slice((at + k) * 3, (at + k) * 3 + 3)); over.push(12) } for (let k = 4; k + 1 < across; k++) idx.push(first + 3, first + (ahead ? k : k + 1), first + (ahead ? k + 1 : k)) }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('over', new BufferAttribute(new Float32Array(over), 1)); g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** The concrete canopy: ribs curving out of the cliff, with a slab across them and columns on the sea side. */
function canopy(m: Mesher, road: Road) {
  const [from, to] = road.canopy, GREY = hex(0xa39d92), DARK = hex(0x86817a), under: Pt[] = [], top: Pt[] = []
  for (let i = 0; i <= 10; i++) { const t = i / 10, a = t * Math.PI * 0.5; under.push([-6.1 + Math.sin(a) * 4.2 + t * 7.2, 0.2 + 5.6 * Math.sin(a) ** 0.8]) }
  for (let i = 10; i >= 0; i--) { const [o, y] = under[i]; top.push([o - (i < 5 ? 1.2 : 0), y + 0.45 + (10 - i) * 0.12]) }
  const all = [...under, ...top]
  // Seen from below, the slab faces the road.
  sweep(m, road, from, to, 2, { at: () => [...under].reverse(), colour: () => GREY, layer: LAYER.concrete })
  sweep(m, road, from, to, 2, { at: () => [...top].reverse(), colour: () => DARK, layer: LAYER.concrete })
  sweep(m, road, from, to, 2, { at: () => [[5.38, 6.35], [5.42, 5.75]], colour: () => GREY, layer: LAYER.concrete })
  caps(m, road, from, all.map((p) => p), false, GREY, LAYER.concrete); caps(m, road, to, all, true, GREY, LAYER.concrete)
  for (let d = from + 2; d <= to - 1; d += 6) { const b = road.at(d, {} as Bed), c = spot(b, 4.95, -1); m.box(c, [b.dx, b.dz], [0.5, 6.8, 0.5], GREY, 'fblr', LAYER.concrete) }
}

/** Where the posts of the catch fences stand, on the slope above the road. */
export function buildFences(road: Road, ground: Ground) {
  const posts = new Mesher(), pos: number[] = [], uv: number[] = [], idx: number[] = [], b = {} as Bed
  for (const [from, to] of road.fences) {
    const n = Math.max(1, Math.round((to - from) / 9))
    let last: { foot: V3; head: V3 } | null = null
    for (let i = 0; i <= n; i++) {
      const d = from + ((to - from) * i) / n; road.at(d, b)
      const at = [6, 7, 8, 9, 10, 12].map((k): V3 => { const p = spot(b, -b.l - k + 2, 0); return [p[0], ground.heightAt(p[0], p[2]) ?? p[1], p[2]] }), foot = at.find((p) => p[1] > b.y + 2.5) ?? at[at.length - 1]
      foot[1] = Math.min(foot[1], b.y + 11)
      const head: V3 = [foot[0] - b.dz * 1.5, foot[1] + 4.6, foot[2] + b.dx * 1.5], side = (p: V3, u: number, w: number): V3 => [p[0] + b.dx * u - b.dz * w, p[1], p[2] + b.dz * u + b.dx * w]
      for (const [u0, w0, u1, w1] of [[-0.08, 0.08, 0.08, 0.08], [0.08, -0.08, -0.08, -0.08], [0.08, 0.08, 0.08, -0.08], [-0.08, -0.08, -0.08, 0.08]]) posts.quad(side([foot[0], foot[1] - 0.6, foot[2]], u1, w1), side([foot[0], foot[1] - 0.6, foot[2]], u0, w0), side(head, u0, w0), side(head, u1, w1), STEEL, LAYER.metal)
      if (last) {
        const k = pos.length / 3, sag = 0.25, mid = (p: V3, q: V3, dip: number): V3 => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - dip, (p[2] + q[2]) / 2], row = [last.foot, mid(last.foot, foot, 0.2), foot, last.head, mid(last.head, head, sag), head]
        row.forEach((p, j) => { pos.push(...p); uv.push(((j % 3) * 4.5 + i * 9) / 1.2, j < 3 ? 0 : 4) })
        for (const j of [0, 1]) idx.push(k + j, k + j + 1, k + j + 4, k + j, k + j + 4, k + j + 3)
      }
      last = { foot, head }
    }
  }
  const net = new BufferGeometry()
  net.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); net.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); net.setIndex(idx); net.computeVertexNormals()
  return { posts: posts.build(), net }
}
/** Rings of steel wire, thinning into a grey veil far off. */
export function netMaterial() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!
  c.width = c.height = 128; g.strokeStyle = '#fff'; g.lineWidth = 5
  for (const x of [0, 32, 64, 96, 128]) for (const y of [0, 32, 64, 96, 128]) { g.beginPath(); g.arc(x, y, 19, 0, 7); g.stroke() }
  const map = new CanvasTexture(c); map.wrapS = map.wrapT = RepeatWrapping; map.anisotropy = 8
  return new MeshStandardMaterial({ color: 0x6d716f, alphaMap: map, transparent: true, depthWrite: false, side: DoubleSide, roughness: 0.6, metalness: 0.3, opacity: 0.85 })
}

/** Booths on the island in the middle, a roof over both lanes, and an office on the side of the cliff. */
export const BOOTH = 2.1
function plaza(m: Mesher, road: Road) {
  const d = road.toll, b = road.at(d, {} as Bed), along: Pt = [b.dx, b.dz], put = (u: number, o: number, y: number): V3 => { const p = spot(b, o, y); return [p[0] + b.dx * u, p[1], p[2] + b.dz * u] }, ROOF = hex(0x3d4a44), CREAM = hex(0xd8cfba), WOOD = hex(0x6b4a30), GLASS = hex(0x1a2226)
  // The island, pointed at both ends.
  sweep(m, road, d - 26, d + 26, 2, { at: (at) => { const w = Math.max(0.02, road.island(at)); return [[-w, 0], [-w, 0.17], [w, 0.17], [w, 0]] }, colour: (k) => (k === 1 ? hex(0xa8a199) : COPING), layer: LAYER.concrete })
  for (const u of [-5.5, 5.5]) {
    m.box(put(u, 0, 0.17), along, [2.4, 1.05, BOOTH - 0.4], CREAM, 'fblr', LAYER.stucco)
    m.box(put(u, 0, 1.22), along, [2.34, 1.05, BOOTH - 0.46], GLASS, 'fblr', LAYER.gloss)
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.box(put(u + s * 1.15, t * 0.8, 1.22), along, [0.12, 1.05, 0.12], WOOD, 'fblr', LAYER.planks)
    m.box(put(u, 0, 2.27), along, [2.6, 0.2, BOOTH - 0.2], CREAM, 'fblrtu', LAYER.stucco)
    // Posts in yellow and black, for whoever cuts the corner.
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) m.column(put(u + s * 2.2, 0, 0.17 + k * 0.26), 0.11, 0.11, 0.26, k % 2 ? hex(0x1c1c1c) : YELLOW, 10, k === 3)
  }
  // A low pitched roof on timber posts and stone feet.
  const wide = 10.2, long = 8.4, eaves = 4.7, ridge = 6.5
  for (const u of [-6.6, 0, 6.6]) for (const o of [-8.6, 8.6, ...(u ? [] : [0])]) { m.box(put(u, o, -0.4), along, [0.75, 1.5, 0.75], STONE[1], 'fblrt', LAYER.sandstone); m.box(put(u, o, 1.1), along, [0.3, eaves - 1.1, 0.3], WOOD, 'fblr', LAYER.planks) }
  for (const s of [-1, 1]) {
    const q: [V3, V3, V3, V3] = [put(-long * s, wide * s, eaves), put(long * s, wide * s, eaves), put(long * s, 0, ridge), put(-long * s, 0, ridge)]
    m.quad(q[1], q[0], q[3], q[2], ROOF, LAYER.iron); m.quad(...q, shade(WOOD, 1.2), LAYER.planks)
    m.box(put(0, wide * s, eaves - 0.22), along, [long * 2, 0.26, 0.08], WOOD, 'fblrtu', LAYER.planks)
    m.face(put(long * s, -wide * s, eaves), put(long * s, 0, ridge), put(long * s, wide * s, eaves), CREAM, LAYER.stucco); m.face(put(long * s, wide * s, eaves), put(long * s, 0, ridge), put(long * s, -wide * s, eaves), CREAM, LAYER.stucco)
  }
  // The office.
  m.box(put(18, -13.2, -0.5), along, [9, 3.6, 4.2], CREAM, 'fblr', LAYER.stucco)
  m.box(put(18, -13.2, 3.1), along, [9.8, 0.22, 5], ROOF, 'fblrtu', LAYER.iron)
  for (const u of [14.8, 17.2, 20.8]) m.box(put(u, -11.09, 0.9), along, [1.4, 1.2, 0.06], GLASS, 'fbt', LAYER.gloss)
  m.box(put(19, -11.09, 0), along, [0.95, 2.1, 0.06], WOOD, 'fbt', LAYER.planks)
}
/** Canopy and toll plaza in one. */
export function buildWorks(road: Road) { const m = new Mesher(); canopy(m, road); plaza(m, road); return m.build() }

/** A boom across one lane, lying along +x from its hinge. */
export function boomGeometry() {
  const m = new Mesher()
  for (let k = 0; k < 8; k++) m.box([0.3 + k * 0.55, -0.05, 0], [1, 0], [0.55, 0.1, 0.05], k % 2 ? hex(0xe9e7df) : hex(0xb3241d), 'fbtur', LAYER.gloss)
  return m.build()
}

const BOARDS = ['CHAPMAN’S PEAK DRIVE', 'TOLL PLAZA  500 m', 'LIGHT VEHICLES  R68', 'CHAPMAN’S PEAK LOOKOUT', 'HOUT BAY', 'NOORDHOEK', 'FALLING ROCKS'] as const
type Board = (typeof BOARDS)[number]
const SHAPE = 6
export function boardMaterial() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, w = 1024, h = Math.floor(w / SHAPE)
  c.width = w; c.height = h * (BOARDS.length + 1)
  BOARDS.forEach((words, i) => {
    g.fillStyle = i === 3 || i === 0 ? '#5a3a1f' : i === 6 ? '#c98f10' : '#14603a'; g.fillRect(0, i * h, w, h)
    g.strokeStyle = g.fillStyle = i === 6 ? '#161616' : '#f6f3ea'; g.lineWidth = 6; g.strokeRect(12, i * h + 12, w - 24, h - 24)
    g.textAlign = 'center'; g.textBaseline = 'middle'
    let px = h * 0.6
    do g.font = `700 ${px--}px "Trebuchet MS", "Gill Sans", Arial, sans-serif`
    while (g.measureText(words).width > w * 0.88)
    g.fillText(words, w / 2, (i + 0.54) * h)
  })
  // Arrows for the tight bends.
  const y = BOARDS.length * h
  g.fillStyle = '#b3201b'; g.fillRect(0, y, w, h); g.fillStyle = '#f6f3ea'
  for (let k = 0; k < 5; k++) { const x = 60 + k * 200; g.beginPath(); for (const [i, [u, v]] of [[0, 0], [60, 0], [130, h / 2], [60, h], [0, h], [70, h / 2]].entries()) g[i ? 'lineTo' : 'moveTo'](x + u, y + v); g.fill() }
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.anisotropy = 8
  return new MeshStandardMaterial({ map, roughness: 0.55 })
}
/** Boards beside the road, and arrows on the outside of tight bends. */
export function buildBoards(road: Road) {
  const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [], poles = new Mesher(), b = {} as Bed, rows = BOARDS.length + 1
  /** `ahead` boards are read by whoever drives to Noordhoek. */
  const put = (row: number, d: number, o: number, low: number, wide: number, ahead: boolean, flip = false) => {
    road.at(d, b)
    const s = ahead ? 1 : -1, face: Pt = [-b.dx * s, -b.dz * s], u: Pt = [face[1], -face[0]], [x, y, z] = spot(b, o, low), high = wide / SHAPE, n = pos.length / 3
    for (const [k, t] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) { pos.push(x + u[0] * k * wide, y + t * high, z + u[1] * k * wide); uv.push(flip ? 0.5 - k : k + 0.5, 1 - (row + 1 - t) / rows); nor.push(face[0], 0, face[1]) }
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
    const back = poles, p = (k: number, t: number): V3 => [x + u[0] * k * wide - face[0] * 0.02, y + t * high, z + u[1] * k * wide - face[1] * 0.02]
    back.quad(p(0.5, 0), p(-0.5, 0), p(-0.5, 1), p(0.5, 1), STEEL, LAYER.metal)
    if (low < 4) for (const k of [-0.36, 0.36]) back.column([x + u[0] * k * wide - face[0] * 0.07, y - low - 0.5, z + u[1] * k * wide - face[1] * 0.07], 0.045, 0.045, low + 0.5 + high, STEEL, 8, true, LAYER.metal)
  }
  const board = (w: Board, d: number, ahead: boolean, wide = 3, off = 1.9) => { road.at(d, b); put(BOARDS.indexOf(w), d, ahead ? -b.l - off : b.r + off, 1.5, wide, ahead) }
  board('CHAPMAN’S PEAK DRIVE', 70, true, 3.4); board('CHAPMAN’S PEAK DRIVE', road.length - 90, false, 3.4)
  board('TOLL PLAZA  500 m', road.toll - 500, true); board('TOLL PLAZA  500 m', road.toll + 500, false)
  board('CHAPMAN’S PEAK LOOKOUT', road.lookout - 160, true, 3); board('CHAPMAN’S PEAK LOOKOUT', road.lookout + 160, false, 3)
  board('NOORDHOEK', road.length - 420, true); board('HOUT BAY', 420, false)
  for (const d of [3300, 6480, 7080]) board('FALLING ROCKS', d, true, 2.2); for (const d of [7900, 6900]) board('FALLING ROCKS', d, false, 2.2)
  for (const s of [-1, 1]) put(BOARDS.indexOf('LIGHT VEHICLES  R68'), road.toll - s * 8.5, -4.6 * s, 4.85, 3.4, s > 0)
  // Bends of less than about forty metres.
  let last = -99
  for (let d = 60; d < road.length - 60; d += 4) {
    const { bend, l, r } = road.at(d)
    if (Math.abs(bend) < 0.024 || d - last < 26 || Math.abs(d - road.toll) < 80 || road.inTunnel(d)) continue
    last = d
    // Turning towards the sea, the outside is the cliff.
    const o = bend > 0 ? -l - 1.5 : r + WALL.off + WALL.wide + 0.5
    put(rows - 1, d + 3, o, 0.95, 1.5, true, bend < 0); put(rows - 1, d - 3, o, 0.95, 1.5, false, bend > 0)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx)
  return { boards: g, poles: poles.build() }
}
