/** Which way to walk to get somewhere, round the buildings and along the streets. */
import type { City } from '../city/data'
import { boundsOf } from '../player/bounds'
import { distance } from '../shared/geometry'
import type { Pt } from '../shared/geometry'

/** Metres between points along a street, how far ahead to look for one, and how far round a place its ground is covered. */
const STEP = 8, AHEAD = 60, NEAR = 16
/** Where the streets don't show a way through, such as between market stalls, the ground is covered in points this far apart. */
const GRID = 2
/** The same between the tables of a small room, and how far round the player. */
const FINE = 0.6, ROOM = 5
/** Metres longer than the nearest way, seen past what is in between, before that is worth looking into. */
const DETOUR = 4

export function createGuide(city: City) {
  const { clear, roomy, step } = boundsOf(city), wall = (x: number, z: number) => !city.walls.solidAt(x, 0, z)
  /** A person fits all the way between two points. */
  const open = (a: Pt, b: Pt, fits = roomy, every = 0.35) => {
    const n = Math.ceil(distance(a, b) / every)
    for (let i = 1; i < n; i++) if (!fits(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)) return false
    return true
  }

  const nodes: { at: Pt; next: [number, number][] }[] = [], known = new Map<string, number>()
  /** The same points by the square of ground they are on, so looking round a place doesn't take longer as more get known. */
  const squares = new Map<string, number[]>(), square = (v: number) => Math.floor(v / NEAR)
  const node = (at: Pt) => {
    const key = `${Math.round(at[0] * 2)},${Math.round(at[1] * 2)}`, had = known.get(key)
    if (had !== undefined) return had
    known.set(key, nodes.length)
    const on = `${square(at[0])},${square(at[1])}`, there = squares.get(on)
    if (there) there.push(nodes.length)
    else squares.set(on, [nodes.length])
    return nodes.push({ at, next: [] }) - 1
  }
  const join = (i: number, j: number) => {
    const a = nodes[i], b = nodes[j], far = distance(a.at, b.at)
    if (i === j || a.next.some(([k]) => k === j)) return true
    if (!open(a.at, b.at)) return false
    a.next.push([j, far])
    b.next.push([i, far])
    return true
  }
  const around = (p: Pt, reach = AHEAD) => {
    const found: { i: number; d: number }[] = []
    for (let u = square(p[0] - reach); u <= square(p[0] + reach); u++) for (let v = square(p[1] - reach); v <= square(p[1] + reach); v++) for (const i of squares.get(`${u},${v}`) ?? []) {
      const d = distance(nodes[i].at, p)
      if (d < reach) found.push({ i, d })
    }
    return found
  }

  /** Metres from every point to a place, worked out once for each place. */
  const fields = new Map<string, Float64Array>(), done = new Set<string>()
  /** Covers the ground round a point, and joins that to the streets. */
  const cover = (p: Pt, reach: number, grid = GRID) => {
    const c: Pt = [Math.round(p[0] / grid) * grid, Math.round(p[1] / grid) * grid], key = `${c},${reach}`
    if (done.has(key)) return false
    done.add(key)
    fields.clear()
    const streets = around(p, reach), made = new Map<string, number>(), n = Math.floor(reach / grid)
    for (let u = -n; u <= n; u++) for (let v = -n; v <= n; v++) {
      const at: Pt = [c[0] + u * grid, c[1] + v * grid]
      if (distance(at, p) > reach || !roomy(...at)) continue
      const i = node(at)
      made.set(`${u},${v}`, i)
      for (const [du, dv] of [[-1, 0], [0, -1], [-1, -1], [-1, 1]]) { const j = made.get(`${u + du},${v + dv}`); if (j !== undefined) join(i, j) }
      for (const s of streets) if (distance(nodes[s.i].at, at) < grid * 1.5) join(i, s.i)
    }
    return true
  }

  // Every street and path as points joined up, near enough together that one is always in sight.
  const blocked: Pt[] = []
  for (const { line } of city.streets) for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], n = Math.max(1, Math.ceil(distance(a, b) / STEP))
    let was = node(a)
    for (let k = 1; k <= n; k++) {
      const now = node([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
      if (!join(was, now)) blocked.push([(nodes[was].at[0] + nodes[now].at[0]) / 2, (nodes[was].at[1] + nodes[now].at[1]) / 2])
      was = now
    }
  }
  // Something stands in the middle of the road here, such as an island, so find the way round it.
  for (const p of blocked) cover(p, STEP)

  const field = (to: Pt, wide = NEAR): Float64Array => {
    cover(to, wide)
    const key = to.join(), had = fields.get(key)
    if (had) return had
    const left = new Float64Array(nodes.length).fill(Infinity)
    // Points in the order they are reached, in lanes a metre wide.
    const lanes: number[][] = [], reach = (i: number, d: number) => { if (d < left[i]) { left[i] = d; (lanes[Math.floor(d)] ??= []).push(i) } }
    for (const { i, d } of around(to, 12)) if (open(nodes[i].at, to)) reach(i, d)
    for (let d = 0; d < lanes.length; d++) for (let k = 0; k < (lanes[d]?.length ?? 0); k++) {
      const i = lanes[d][k]
      if (Math.floor(left[i]) === d) for (const [j, far] of nodes[i].next) reach(j, left[i] + far)
    }
    // Cut off from the rest of the city? Look further round it for the way out.
    if (wide < 40 && left.filter((d) => d < Infinity).length < nodes.length / 3) return field(to, wide + 12)
    fields.set(key, left)
    return left
  }

  /** From where the player stands, who may be right up against something. Every corner counts, or the arrow would flick to and fro. */
  const ahead = (a: Pt, b: Pt) => {
    const k = 0.1 / (distance(a, b) || 1)
    return distance(a, step(...a, (b[0] - a[0]) * k, (b[1] - a[1]) * k)) > 0.05 && open(a, b, (x, z) => (Math.hypot(x - a[0], z - a[1]) < 0.7 ? clear : roomy)(x, z), 0.15)
  }

  /** The middle of a square of ground, so that walking on doesn't mean covering much the same ground again every step. */
  const block = (p: Pt): Pt => [Math.round(p[0] / STEP) * STEP, Math.round(p[1] / STEP) * STEP]

  /** The next point to walk towards, and how far it is all the way. */
  function guide(from: Pt, to: Pt): { at: Pt; gap: number } {
    const straight = distance(from, to)
    if (straight < 3 || (straight < AHEAD && ahead(from, to))) return { at: to, gap: straight }
    const left = field(to), near = around(from).filter(({ i, d }) => d > 0.5 && left[i] < Infinity).sort((a, b) => a.d + left[a.i] - b.d - left[b.i])
    const best = near.find(({ i }) => ahead(from, nodes[i].at))
    // Beside a parked car the only points in sight can be behind the player. Rather than send them back, look for the way round it.
    if (best && best.d + left[best.i] > straight + DETOUR && best.d + left[best.i] > near[0].d + left[near[0].i] + DETOUR && (cover(block(from), NEAR) || (straight < NEAR && cover(from, ROOM, FINE)))) return guide(from, to)
    if (best) return { at: nodes[best.i].at, gap: best.d + left[best.i] }
    for (const wide of [16, 28, 40]) if (cover(from, wide)) return guide(from, to)
    // Hemmed in by posts and cars, the way past the walls will do.
    const past = near.find(({ i }) => open(from, nodes[i].at, wall))
    return past ? { at: nodes[past.i].at, gap: past.d + left[past.i] } : { at: to, gap: straight }
  }

  /** The whole way, beginning where the player stands. */
  guide.trail = (from: Pt, to: Pt): Pt[] => {
    const { at } = guide(from, to), line = [from, at]
    if (at === to) return line
    const left = field(to)
    // From each point to the neighbour with the least still to go, which is always less than before.
    for (let i = nodes.findIndex((n) => n.at === at); ; ) {
      let best = -1, least = Infinity
      for (const [j, far] of nodes[i].next) if (left[j] < left[i] && left[j] + far < least) { least = left[j] + far; best = j }
      // From here the place itself is nearer than any neighbour.
      if (best < 0 || least > left[i] + 1e-6) break
      line.push(nodes[(i = best)].at)
    }
    line.push(to)
    return line
  }
  return guide
}
export type Guide = ReturnType<typeof createGuide>
