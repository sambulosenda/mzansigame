/** Tools for building the inside of a room: walls with daylight worked out from its windows, boxes and posts lit the same way. */
import { Mesher, shade } from '../city/mesher'
import type { Rgb, V3 } from '../city/mesher'
import type { Pt } from '../shared/geometry'
import { LAYER } from '../city/surfaces'

/** An opening in a wall: from and to along it, and up it: [from, low, to, high]. */
export type Hole = [number, number, number, number]
/** A room measured from its left front corner as you face it: `s` along the street, `y` up, `t` in from the street. */
export type Shell = { at: (s: number, y: number, t: number) => V3; along: Pt; into: Pt; /** The inner faces of the walls. */ s0: number; s1: number; t0: number; t1: number; high: number; /** The middle of each window, and which way it lets light in. */ panes: { p: V3; n: V3 }[] }

export function indoors(v: Shell) {
  const m = new Mesher(), { at, panes, s0: S0, s1: S1, t0: T0, t1: T1, high: HIGH } = v
  // Daylight from every window, worked out once and painted into the colours.
  const light = (s: number, y: number, t: number, n: V3) => {
    let sum = 0.42
    for (const w of panes) {
      const d: V3 = [w.p[0] - s, w.p[1] - y, w.p[2] - t], len = Math.hypot(...d) || 1
      const facing = (n[0] * d[0] + n[1] * d[1] + n[2] * d[2]) / len, out = -(w.n[0] * d[0] + w.n[1] * d[1] + w.n[2] * d[2]) / len
      sum += (1.6 * Math.max(0, facing * 0.8 + 0.2) * Math.max(0.05, out)) / (len * len + 2.2)
    }
    // Corners gather shade.
    const edge = (gap: number) => 0.72 + 0.28 * Math.min(1, Math.max(0, gap) / 0.7)
    const near = [n[0] ? 1 : edge(Math.min(s - S0, S1 - s)), n[1] ? 1 : edge(Math.min(y, HIGH - y)), n[2] ? 1 : edge(Math.min(t - T0, T1 - t))]
    return Math.min(0.95, sum) * near[0] * near[1] * near[2]
  }
  /** A wall, floor or ceiling cut into small squares so the light can vary across it, with openings left out. */
  const sheet = (from: V3, u: V3, w: V3, wideBy: number, highBy: number, colour: Rgb, layer: number, holes: Hole[] = []) => {
    const n: V3 = [-(u[1] * w[2] - u[2] * w[1]), -(u[2] * w[0] - u[0] * w[2]), -(u[0] * w[1] - u[1] * w[0])]
    const cuts = (len: number, edges: number[]) => {
      const all = [0, len, ...edges.filter((x) => x > 0.001 && x < len - 0.001)].sort((a, b) => a - b).filter((x, i, l) => !i || x - l[i - 1] > 0.001)
      return all.flatMap((x, i) => { if (!i) return [x]; const a = all[i - 1], k = Math.ceil((x - a) / 0.6); return Array.from({ length: k }, (_, j) => a + ((x - a) * (j + 1)) / k) })
    }
    const us = cuts(wideBy, holes.flatMap((h) => [h[0], h[2]])), vs = cuts(highBy, holes.flatMap((h) => [h[1], h[3]]))
    const turned: V3 = [v.along[0] * n[0] + v.into[0] * n[2], n[1], v.along[1] * n[0] + v.into[1] * n[2]]
    const put = (a: number, b: number) => {
      const p: V3 = [from[0] + u[0] * a + w[0] * b, from[1] + u[1] * a + w[1] * b, from[2] + u[2] * a + w[2] * b]
      return m.vertex(at(...p), turned, shade(colour, light(...p, n)), a, b, layer)
    }
    for (let i = 1; i < us.length; i++) for (let j = 1; j < vs.length; j++) {
      const a = (us[i] + us[i - 1]) / 2, b = (vs[j] + vs[j - 1]) / 2
      if (holes.some((h) => a > h[0] && a < h[2] && b > h[1] && b < h[3])) continue
      const q = [put(us[i - 1], vs[j - 1]), put(us[i], vs[j - 1]), put(us[i], vs[j]), put(us[i - 1], vs[j])]
      m.tri(q[0], q[1], q[2])
      m.tri(q[0], q[2], q[3])
    }
  }
  const box = (s: number, y: number, t: number, size: V3, colour: Rgb, layer: number = LAYER.plain) =>
    m.box(at(s, y, t), v.along, size, shade(colour, 0.12 + 0.95 * light(s, y + size[1] / 2, t, [0, 1, 0])), 'fblrtu', layer)
  const post = (s: number, y: number, t: number, low: number, top: number, high: number, colour: Rgb, layer: number = LAYER.plain, sides = 10) =>
    m.column(at(s, y, t), low, top, high, shade(colour, 0.12 + 0.95 * light(s, y + high, t, [0, 1, 0])), sides, true, layer)
  return { m, light, sheet, box, post }
}
