/** Sea Point's own map files, read only when someone goes there. */
import { get, readCity } from '../city/data'
import type { Away, City, Files } from '../city/data'
import type { LampPost } from '../city/lamps'
import { PAINTS } from '../city/parked'
import type { Solid } from '../city/collider'
import { createCollider } from '../city/collider'
import { PAVEMENT } from '../city/streets'
import { unpackRing } from '../shared/format'
import type { ShoreFile } from '../shared/format'
import { distance, inside, nearestOnSegment } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { waterAt } from './waves'

export async function loadSeaPoint() {
  const from = 'seapoint'
  const [ground, mountain, buildings, streets, props, shore] = await Promise.all([
    get<Files['ground']>('ground', from), get<Files['mountain']>('mountain', from), get<Files['buildings']>('buildings', from), get<Files['streets']>('streets', from), get<Files['props']>('props', from), get<ShoreFile>('shore', from),
  ])
  return readSeaPoint({ ground, mountain, buildings, streets, props }, shore)
}

/** The top of the sea wall, and how wide it is. */
export const WALL_TOP = 1.02, WALL_WIDE = 0.42
/** A flight of steps: the landing at the top, each tread, and how far out from the wall it reaches. */
export const LANDING = 1.5, TREAD = 0.3, WIDE = 1.7

export type Stairs = { at: Pt; /** The way down, along the wall. */ to: Pt; /** Away from the wall. */ out: Pt; top: number; foot: number; long: number }

export function readSeaPoint(files: Files, file: ShoreFile) {
  const land: City = readCity(files), { grid } = file
  const wall = unpackRing(file.wall) as Pt[], promenade = unpackRing(file.promenade) as Pt[], zone = unpackRing(file.zone)
  const landRing: Pt[] = [...wall, [-2000, -1850], [-2000, -100], [-3620, -100]]
  const beaches = file.beaches.map(unpackRing)

  // Beach, rocks and sea bed: a height and how sandy it is every two metres, with nothing stored far from the wall.
  const size = grid.cols * grid.rows.length, bed = new Float32Array(size).fill(NaN), sand = new Float32Array(size)
  grid.rows.forEach((runs, r) => runs.forEach((run) => run.y.forEach((y, i) => { bed[r * grid.cols + run.c + i] = y / 100; sand[r * grid.cols + run.c + i] = Number(run.sand[i]) / 9 })))
  const read = (from: Float32Array, x: number, z: number, none: number) => {
    const u = (x - grid.x) / grid.step, v = (z - grid.z) / grid.step, c = Math.floor(u), r = Math.floor(v), fu = u - c, fv = v - r
    if (c < 0 || r < 0 || c + 1 >= grid.cols || r + 1 >= grid.rows.length) return none
    const i = r * grid.cols + c, known = (k: number) => (Number.isNaN(from[k]) ? none : from[k])
    const [a, b, d, e] = [known(i), known(i + 1), known(i + grid.cols), known(i + grid.cols + 1)]
    return fu + fv <= 1 ? a + (b - a) * fu + (d - a) * fv : e + (d - e) * (1 - fu) + (b - e) * (1 - fv)
  }
  /** Height of the sand, rock or sea bed as drawn, and how sandy it is there. */
  const bedAt = (x: number, z: number) => read(bed, x, z, DEEP), sandAt = (x: number, z: number) => read(sand, x, z, 0)
  const onLand = (x: number, z: number) => inside([x, z], landRing)

  const stairs = file.steps.map(({ x, z, dx, dz, way }): Stairs => {
    const at: Pt = [x / 10, z / 10], to: Pt = [dx * way, dz * way], out: Pt = [dz, -dx], top = land.ground.heightAt(...at) + PAVEMENT
    let long = LANDING, foot = top
    // Down until the treads meet the sand.
    while (long < 14) { foot = bedAt(at[0] + to[0] * long + out[0] * WIDE * 0.5, at[1] + to[1] * long + out[1] * WIDE * 0.5); if (top - ((long - LANDING) / TREAD) * RISE <= foot) break; long += TREAD }
    return { at, to, out, top, foot, long }
  })
  const RIM = 0.12
  /** Height on a flight of steps, or null when not on one. */
  const stairAt = (x: number, z: number) => {
    for (const s of stairs) {
      const u = (x - s.at[0]) * s.to[0] + (z - s.at[1]) * s.to[1], v = (x - s.at[0]) * s.out[0] + (z - s.at[1]) * s.out[1]
      if (u > -0.05 && u < s.long + 0.3 && v > -WALL_WIDE - 0.2 && v < WIDE) return s.top - Math.max(0, ((Math.min(u, s.long) - LANDING) / TREAD) * RISE)
    }
    return null
  }

  const solids: Solid[] = []
  const block = (a: Pt, u: Pt, n: Pt, long: number, from: number, to: number, top: number) => solids.push({ top, ring: [[0, from], [long, from], [long, to], [0, to]].map(([s, t]): Pt => [a[0] + u[0] * s + n[0] * t, a[1] + u[1] * s + n[1] * t]) })
  /** The wall in short pieces, with gaps where steps go down. */
  const pieces: { a: Pt; b: Pt; u: Pt; out: Pt }[] = []
  for (let i = 1; i < wall.length; i++) {
    const a = wall[i - 1], b = wall[i], len = distance(a, b), u: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], out: Pt = [u[1], -u[0]]
    // Where along this stretch each opening begins and ends.
    const holes = stairs.map((s) => { const k = (p: Pt) => (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1], p = k(s.at), q = k([s.at[0] + s.to[0] * LANDING, s.at[1] + s.to[1] * LANDING]); return { near: distance(s.at, nearestOnSegment(s.at, a, b)) < 0.6, lo: Math.min(p, q), hi: Math.max(p, q) } }).filter((h) => h.near && h.hi > 0 && h.lo < len).sort((p, q) => p.lo - q.lo)
    let from = 0
    for (const h of [...holes, { lo: len, hi: len }]) {
      const to = Math.max(from, Math.min(len, h.lo))
      if (to - from > 0.05) {
        const at = (s: number): Pt => [a[0] + u[0] * s, a[1] + u[1] * s]
        pieces.push({ a: at(from), b: at(to), u, out })
        block(at(from), u, out, to - from, -WALL_WIDE, 0, land.ground.heightAt(...at(from)) + PAVEMENT + 0.3)
      }
      from = Math.max(from, h.hi)
    }
  }
  for (const s of stairs) {
    // The outer wall of the steps, and the end behind the landing.
    block(s.at, s.to, s.out, s.long, WIDE - RIM, WIDE + 0.1, s.top + 0.9)
    block([s.at[0] - s.to[0] * 0.2, s.at[1] - s.to[1] * 0.2], s.to, s.out, 0.2, -0.05, WIDE + 0.1, s.top + 0.9)
  }

  // Far out the wall is only drawn, not walked beside.
  const seaward = (x: number, z: number) => sandAt(x, z) > 0.55 && bedAt(x, z) > WADE
  const heightAt = (x: number, z: number) => {
    const step = stairAt(x, z)
    if (step !== null) return step - PAVEMENT
    return onLand(x, z) ? land.ground.heightAt(x, z) : bedAt(x, z) - PAVEMENT
  }
  const alongside = (x: number, z: number) => { let d = Infinity; for (let i = 1; i < promenade.length; i++) d = Math.min(d, distance([x, z], nearestOnSegment([x, z], promenade[i - 1], promenade[i]))); return d }
  const posts = Array.from({ length: file.lamps.length / 4 }, (_, i): LampPost => {
    const x = file.lamps[i * 4] / 10, z = file.lamps[i * 4 + 1] / 10, over: Pt = [file.lamps[i * 4 + 2] / 100, file.lamps[i * 4 + 3] / 100], y = land.ground.heightAt(x, z)
    return { foot: [x, y, z], over, head: [x + over[0] * 1.55, y + 7.05, z + over[1] * 1.55] }
  })
  const cars = Array.from({ length: file.cars.length / 3 }, (_, i) => { const a = (file.cars[i * 3 + 2] * Math.PI) / 180; return { x: file.cars[i * 3] / 10, z: file.cars[i * 3 + 1] / 10, dx: Math.cos(a), dz: Math.sin(a), colour: PAINTS[(i * 5 + (i >> 2)) % PAINTS.length] } })
  const away: Away = {
    land, posts, cars, coast: landRing, heart: [-2800, -1000], sands: { walk: promenade, beaches }, sea: (x, z, time) => (onLand(x, z) ? null : waterAt({ wall, bedAt }, x, z, time)),
    within: (x, z) => inside([x, z], zone) && (stairAt(x, z) !== null || onLand(x, z) || seaward(x, z)),
    label: (x, z) => (!onLand(x, z) && seaward(x, z) ? 'The beach' : alongside(x, z) < 90 ? 'Sea Point Promenade' : 'Sea Point'),
  }
  const city: City = { ...land, ground: { ...land.ground, heightAt }, walls: createCollider([...land.collider.solids, ...solids]), away }
  return { city, land, shore: { file, wall, promenade, zone, landRing, beaches, stairs, pieces, bed, sand, bedAt, sandAt, onLand } }
}
/** How far people wade in: the sea bed is this high there, with the water at nought. */
export const WADE = -0.8
/** Height of each step, and of the sea bed where none is stored. */
export const RISE = 0.172
export const DEEP = -3.4

export type SeaPoint = Awaited<ReturnType<typeof loadSeaPoint>>
export type Shore = SeaPoint['shore']
