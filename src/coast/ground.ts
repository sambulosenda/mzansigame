/** The land beside the road: smooth over the joins between its pieces, and with a height to look up at any point. */
import { unpackLand } from '../shared/coast'
import type { Road } from './road'

/** Metres to a side of the squares triangles are sorted into. */
const CELL = 24
export type Piece = { v: Float32Array; f: Uint16Array; n: Float32Array; /** Metres above the road where it passes closest. Granite below it, sandstone above. */ over: Float32Array }

/** How far `y` is above the road nearest to each point. Counted from every tenth point of the road, which is near enough for the colour of a cliff. */
export function overRoad(v: ArrayLike<number>, road: Pick<Road, 'x' | 'y' | 'z' | 'n'>) {
  const out = new Float32Array(v.length / 3)
  for (let i = 0; i < out.length; i++) {
    let best = Infinity, y = 0
    for (let k = 0; k < road.n; k += 10) { const g = (road.x[k] - v[i * 3]) ** 2 + (road.z[k] - v[i * 3 + 2]) ** 2; if (g < best) { best = g; y = road.y[k] } }
    // Far from the road the contact between the two rocks lies about a hundred metres up.
    const far = Math.min(1, Math.max(0, (Math.sqrt(best) - 500) / 1500))
    out[i] = v[i * 3 + 1] - (y + (100 - y) * far)
  }
  return out
}

export function readGround(bytes: ArrayBuffer, road: Road) {
  const raw = unpackLand(bytes)
  // Points on a join belong to both pieces, so they lean the same way in both.
  const sum = new Map<number, number>(), lean: number[] = [], ids = raw.map(({ v }) => { const id = new Uint32Array(v.length / 3); for (let i = 0; i < id.length; i++) { const key = Math.round(v[i * 3] * 4 + 32768) * 65536 + Math.round(v[i * 3 + 2] * 4 + 32768); let at = sum.get(key); if (at === undefined) { at = lean.length; sum.set(key, at); lean.push(0, 0, 0) } id[i] = at } return id })
  raw.forEach(({ v, f }, p) => {
    for (let i = 0; i < f.length; i += 3) {
      const a = f[i] * 3, b = f[i + 1] * 3, c = f[i + 2] * 3, ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2], nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx
      for (const k of [f[i], f[i + 1], f[i + 2]]) { const at = ids[p][k]; lean[at] += nx; lean[at + 1] += ny; lean[at + 2] += nz }
    }
  })
  const pieces = raw.map(({ v, f }, p): Piece => {
    const n = new Float32Array(v.length)
    for (let i = 0; i < v.length; i += 3) { const at = ids[p][i / 3], l = Math.hypot(lean[at], lean[at + 1], lean[at + 2]) || 1; n[i] = lean[at] / l; n[i + 1] = lean[at + 1] / l; n[i + 2] = lean[at + 2] / l }
    return { v, f, n, over: overRoad(v, road) }
  })

  const cells = new Map<number, number[]>(), key = (c: number, r: number) => (c + 2048) * 4096 + r + 2048
  pieces.forEach(({ v, f }, p) => {
    for (let i = 0; i < f.length; i += 3) {
      const a = f[i] * 3, b = f[i + 1] * 3, c = f[i + 2] * 3
      for (let x = Math.floor(Math.min(v[a], v[b], v[c]) / CELL); x <= Math.max(v[a], v[b], v[c]) / CELL; x++) for (let z = Math.floor(Math.min(v[a + 2], v[b + 2], v[c + 2]) / CELL); z <= Math.max(v[a + 2], v[b + 2], v[c + 2]) / CELL; z++) { const k = key(x, z), had = cells.get(k); if (had) had.push(p, i); else cells.set(k, [p, i]) }
    }
  })
  /** Height of the ground as drawn, or nothing where there is only sea. */
  const heightAt = (x: number, z: number): number | null => {
    const list = cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)))
    if (list) for (let k = 0; k < list.length; k += 2) {
      const { v, f } = pieces[list[k]], i = list[k + 1], a = f[i] * 3, b = f[i + 1] * 3, c = f[i + 2] * 3
      const d = (v[b + 2] - v[c + 2]) * (v[a] - v[c]) + (v[c] - v[b]) * (v[a + 2] - v[c + 2]), s = ((v[b + 2] - v[c + 2]) * (x - v[c]) + (v[c] - v[b]) * (z - v[c + 2])) / d, t = ((v[c + 2] - v[a + 2]) * (x - v[c]) + (v[a] - v[c]) * (z - v[c + 2])) / d
      if (s >= -1e-6 && t >= -1e-6 && s + t <= 1 + 1e-6) return s * v[a + 1] + t * v[b + 1] + (1 - s - t) * v[c + 1]
    }
    return null
  }
  return { pieces, heightAt }
}
export type Ground = ReturnType<typeof readGround>
