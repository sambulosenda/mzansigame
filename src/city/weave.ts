/** How people find their way past poles, trees, stalls and posts without leaving the line they walk along. */
import type { Path } from './props'

/** Metres between the places looked at along the way, and across it. */
const ALONG = 0.5, ACROSS = 0.15
/** How far to either side of the middle of a lane someone may stray, and how many steps ahead they look. */
const REACH = 3.6, AHEAD = 8
/** Metres they step sideways for every step along. */
const SLANT = 0.38
const BINS = Math.round((REACH * 2) / ACROSS) + 1
/** Half the width of a passer-by, a little less than the player so they can squeeze past. */
export const SLIM = 0.3

/** Metres either way that a bend is spread over, so nobody at the side of the way is swung round it in one step. */
const BEND = 1.6
/** A place on the way, and which way it leads there, taken over a few steps rather than from one kink to the next. */
export function onWay(path: Path, d: number) {
  const p = path.sample(d), a = path.sample(d - BEND), b = path.sample(d + BEND), len = Math.hypot(b.x - a.x, b.z - a.z)
  // At the ends, and where a way doubles back, there is no bend to speak of.
  return len < 0.1 || len > BEND * 2.1 ? p : { x: p.x, z: p.z, dx: (b.x - a.x) / len, dz: (b.z - a.z) / len }
}

type Clear = (x: number, z: number, radius: number) => boolean

/** What stands along one side of a way. Looked up when someone first walks there, then remembered for everyone. */
export function createLane(path: Path, middle: number, clear: Clear, /** Changes when more of the street has been built. */ version: () => number = () => 0) {
  const cells = Math.max(1, Math.floor(path.length / ALONG)), known = new Uint8Array(cells * BINS)
  let seen = version()
  const binOf = (off: number) => Math.min(BINS - 1, Math.max(0, Math.round((off - middle + REACH) / ACROSS)))
  const offOf = (bin: number) => middle - REACH + bin * ACROSS
  const free = (cell: number, bin: number) => {
    const c = ((cell % cells) + cells) % cells, k = c * BINS + bin
    if (!known[k]) {
      const p = onWay(path, c * ALONG), off = offOf(bin)
      known[k] = clear(p.x - p.dz * off, p.z + p.dx * off, SLIM) ? 1 : 2
    }
    return known[k] === 1
  }
  /** Steps before someone who drifts from one line to another meets something. */
  const run = (cell: number, way: number, from: number, to: number) => {
    for (let k = 1; k <= AHEAD; k++) {
      const gone = Math.min(Math.abs(to - from), SLANT * k)
      if (!free(cell + k * way, binOf(from + Math.sign(to - from) * gone))) return k - 1
    }
    return AHEAD
  }
  const fresh = () => { if (seen !== version()) { seen = version(); known.fill(0) } }
  return {
    /** The clear line nearest to one they would like, for someone who has only just come into sight. */
    near(d: number, wish: number) {
      fresh()
      const cell = Math.round(d / ALONG)
      for (let by = 0; by <= REACH * 2; by += ACROSS) for (const off of [wish + by, wish - by]) if (Math.abs(off - middle) <= REACH && free(cell, binOf(off))) return off
      return wish
    },
    /** The line to make for: as near as can be to the one they would like, by a way that is clear. */
    aim(d: number, way: number, from: number, wish: number) {
      fresh()
      const cell = Math.round(d / ALONG)
      if (run(cell, way, from, wish) === AHEAD) return wish
      let best = from, least = Infinity
      for (let b = 0; b < BINS; b++) {
        const to = offOf(b), cost = Math.abs(to - wish) + Math.abs(to - from) * 0.3
        // Nothing shorter than a clear way beats one, but if there is none, the longest will do.
        if (cost >= least) continue
        const total = cost + (AHEAD - run(cell, way, from, to)) * 10
        if (total < least) { least = total; best = to }
      }
      return best
    },
  }
}
export type Lane = ReturnType<typeof createLane>

/** Which line someone is on, and the one they are making for. */
export type Weaver = { off: number; aim: number; cell: number }
/** Moves someone on by `far` metres to `d`, and returns how far to the side of the way they are now. */
export function weave(w: Weaver, lane: Lane, d: number, way: number, wish: number, far: number) {
  const cell = Math.round(d / ALONG)
  // Looking ahead once every step is enough.
  if (cell !== w.cell) { w.cell = cell; w.aim = lane.aim(d, way, w.off, wish) }
  const room = (far / ALONG) * SLANT
  return (w.off += Math.max(-room, Math.min(room, w.aim - w.off)))
}
/** The last few brushes against tight corners: a small push clear. Someone deep inside something stays, and isn't drawn. */
export function clearOf(x: number, z: number, fits: Clear, beside: (x: number, z: number, radius: number) => readonly [number, number]): readonly [number, number] | null {
  if (fits(x, z, 0.2)) return [x, z]
  const p = beside(x, z, 0.2)
  return Math.hypot(p[0] - x, p[1] - z) < 0.4 && fits(p[0], p[1], 0.15) ? p : null
}
/** Where someone gets to when they are off to `to` but can only have gone `most` metres. Anyone much further off has only just been placed. */
export function reachable(from: { x: number; z: number }, to: readonly [number, number], most: number): readonly [number, number] {
  const far = Math.hypot(to[0] - from.x, to[1] - from.z)
  return far > most && far < 5 ? [from.x + ((to[0] - from.x) * most) / far, from.z + ((to[1] - from.z) * most) / far] : to
}
