/** The line of Chapman's Peak Drive, and where everything is along it. `d` is metres from Hout Bay, and `o` metres from the middle towards the sea. */
import { EVERY } from '../shared/coast'
import type { RoadFile } from '../shared/coast'
import type { Pt } from '../shared/geometry'

export type Bed = { x: number; y: number; z: number; /** The way to Noordhoek. */ dx: number; dz: number; /** How far the tar reaches towards the cliff and towards the sea. */ l: number; r: number; /** How hard it bends, in radians a metre. Positive turns towards the sea. */ bend: number }
export type Road = ReturnType<typeof readRoad>

/** Half the width of the road where nothing widens it. */
export const HALF = 3.9
/** People here drive on the left. The middle of a lane, from the middle of the road. */
export const LANE = 1.9
/** Metres either side of the toll booths in which the road opens out. */
const PLAZA = 62
const soft = (v: number) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t) }

export function readRoad(file: RoadFile) {
  const n = file.x.length, xs = Float32Array.from(file.x, (v) => v / 10), zs = Float32Array.from(file.z, (v) => v / 10), ys = Float32Array.from(file.y, (v) => v / 100), ls = Float32Array.from(file.l, (v) => v / 10), rs = Float32Array.from(file.r, (v) => v / 10)
  const dx = new Float32Array(n), dz = new Float32Array(n), way = new Float32Array(n), bends = new Float32Array(n)
  // The file is rounded to ten centimetres, which would show as a shiver in the wheel.
  for (let k = 0; k < 3; k++) for (const v of [xs, zs]) { const was = v.slice(); for (let i = 1; i < n - 1; i++) v[i] = was[i] * 0.5 + (was[i - 1] + was[i + 1]) * 0.25 }
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), u = xs[b] - xs[a], v = zs[b] - zs[a], len = Math.hypot(u, v); dx[i] = u / len; dz[i] = v / len; way[i] = Math.atan2(v, u) }
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2), t = way[b] - way[a]; bends[i] = Math.atan2(Math.sin(t), Math.cos(t)) / ((b - a) * EVERY) }
  const length = (n - 1) * EVERY, bed: Bed = { x: 0, y: 0, z: 0, dx: 0, dz: 0, l: 0, r: 0, bend: 0 }
  /** The road at `d`. Hands back the same object each time unless it is given one. */
  const at = (d: number, to = bed): Bed => {
    const u = Math.min(n - 1.001, Math.max(0, d / EVERY)), i = Math.floor(u), f = u - i, mix = (v: Float32Array) => v[i] + (v[i + 1] - v[i]) * f
    // Curved between the points, so nothing jerks as it goes over one.
    const s = f * f, c = s * f, a = 2 * c - 3 * s + 1, b = -2 * c + 3 * s, p = (c - 2 * s + f) * EVERY, q = (c - s) * EVERY, ux = mix(dx), uz = mix(dz), len = Math.hypot(ux, uz)
    to.x = xs[i] * a + xs[i + 1] * b + dx[i] * p + dx[i + 1] * q; to.z = zs[i] * a + zs[i + 1] * b + dz[i] * p + dz[i + 1] * q
    to.y = mix(ys); to.dx = ux / len; to.dz = uz / len; to.l = mix(ls); to.r = mix(rs); to.bend = mix(bends)
    return to
  }
  /** A point beside the road. */
  const beside = (d: number, o: number): Pt => { const b = at(d); return [b.x - b.dz * o, b.z + b.dx * o] }
  /** The nearest part of the road to a point. */
  const nearest = (x: number, z: number) => {
    let i = 0, best = Infinity
    for (let k = 0; k < n; k++) { const g = (xs[k] - x) ** 2 + (zs[k] - z) ** 2; if (g < best) { best = g; i = k } }
    const u = x - xs[i], v = z - zs[i], d = Math.min(length, Math.max(0, i * EVERY + u * dx[i] + v * dz[i]))
    return { d, o: -u * dz[i] + v * dx[i], away: Math.sqrt(best), y: at(d).y }
  }
  /** The middle of a lane. Round the toll booths the two lanes move apart. */
  const lane = (d: number) => LANE + 2.35 * soft((PLAZA - Math.abs(d - file.toll)) / 30)
  /** Half the width of the island the booths stand on, or nought where there is none. */
  const island = (d: number) => 1.25 * soft((26 - Math.abs(d - file.toll)) / 8)
  const within = (d: number, [from, to]: Pt, by = 0) => d > from - by && d < to + by
  return { ...file, x: xs, y: ys, z: zs, length, n, at, beside, nearest, lane, island, inTunnel: (d: number) => within(d, file.tunnel) || within(d, file.canopy), walled: (d: number) => file.walls.some((w) => within(d, w)) }
}
