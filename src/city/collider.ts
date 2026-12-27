import { inside, nearestOnSegment } from '../shared/geometry'
import type { Pt, Ring } from '../shared/geometry'

export type Solid = { ring: Ring; top: number; /** How high it really reaches, for things that can land on it. Left out where people can't pass and nothing should. */ lid?: number; /** A parked car, which has a shape of its own for things to land on. */ car?: boolean; /** Only solid while this says so, such as a door that shuts. */ when?: () => boolean }
const CELL = 12
/** Metres of a step that feet find by themselves, and how far past an edge someone can still stand. */
export const LEDGE = 0.15
const FOOTHOLD = 0.26, WAIST = 1
/** Metres across, such as the rail of a bench, on which nobody can stand. */
const NARROW = 0.08

/** Keeps a round player out of building footprints. */
export function createCollider(solids: Solid[]) {
  /** With the box round each one, which rules most of them out at once. */
  type Boxed = Solid & { /** Wide enough to stand on. */ flat: boolean; x0: number; x1: number; z0: number; z1: number }
  const cells = new Map<string, Boxed[]>()
  const add = (s: Solid) => {
    const xs = s.ring.map((p) => p[0]), zs = s.ring.map((p) => p[1]), boxed: Boxed = { ...s, flat: s.ring.length < 3 || s.ring.every((a, i) => i > 1 || Math.hypot(a[0] - s.ring[i + 1][0], a[1] - s.ring[i + 1][1]) > (s.ring.length > 4 ? NARROW / 2 : NARROW)), x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }
    for (let x = Math.floor((Math.min(...xs) - 1) / CELL); x <= Math.floor((Math.max(...xs) + 1) / CELL); x++)
      for (let z = Math.floor((Math.min(...zs) - 1) / CELL); z <= Math.floor((Math.max(...zs) + 1) / CELL); z++) {
        const key = `${x},${z}`
        const list = cells.get(key)
        if (list) list.push(boxed)
        else cells.set(key, [boxed])
      }
  }
  solids.forEach(add)
  const near = (x: number, z: number) => cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []
  const apart = (s: Boxed, x: number, z: number, r: number) => x < s.x0 - r || x > s.x1 + r || z < s.z0 - r || z > s.z1 + r

  /** Low enough to be under the feet of someone whose feet are this high. Things without a real height, such as people, cars and buildings, never are. */
  const under = (s: Boxed, feet: number) => s.lid !== undefined && s.lid <= feet + LEDGE

  /** True when the point is inside a building and below its roof. */
  const solidAt = (x: number, y: number, z: number) => near(x, z).some((s) => y < s.top && !apart(s, x, z, 0) && (!s.when || s.when()) && inside([x, z], s.ring))

  /**
   * Moves a circle out of any wall it overlaps, so the player slides along walls. `feet` is how high up its own feet are, if it may be on top of something,
   * and `slim` its size beside what only comes to its waist, such as the back of the bench it stands on.
   */
  const resolve = (x: number, z: number, size: number, feet = -Infinity, slim = size): Pt => {
    let p: Pt = [x, z]
    for (let pass = 0; pass < 3; pass++) {
      let moved = false
      for (const s of near(p[0], p[1])) {
        const radius = s.lid !== undefined && s.lid < feet + WAIST ? slim : size
        if (apart(s, p[0], p[1], radius) || (s.when && !s.when()) || under(s, feet)) continue
        let best = Infinity, at: Pt = p
        for (let i = 0; i < s.ring.length; i++) {
          const q = nearestOnSegment(p, s.ring[i], s.ring[(i + 1) % s.ring.length])
          const d = Math.hypot(p[0] - q[0], p[1] - q[1])
          if (d < best) { best = d; at = q }
        }
        const within = inside(p, s.ring)
        if (!within && best >= radius) continue
        const sign = within ? -1 : 1
        const len = best || 1
        p = [at[0] + (sign * (p[0] - at[0]) * (radius + 0.001)) / len, at[1] + (sign * (p[1] - at[1]) * (radius + 0.001)) / len]
        moved = true
      }
      if (!moved) break
    }
    return p
  }
  /** True when a circle here touches nothing. */
  const clear = (x: number, z: number, size: number, feet = -Infinity, slim = size) => near(x, z).every((s) => {
    const radius = s.lid !== undefined && s.lid < feet + WAIST ? slim : size
    return apart(s, x, z, radius) || (s.when && !s.when()) || under(s, feet) || (!inside([x, z], s.ring)
    && s.ring.every((a, i) => { const q = nearestOnSegment([x, z], a, s.ring[(i + 1) % s.ring.length]); return Math.hypot(x - q[0], z - q[1]) >= radius }))
  })
  /** The top of the highest thing under someone's feet here, or minus infinity over open ground. */
  const topAt = (x: number, z: number, feet: number) => {
    let top = -Infinity
    for (const s of near(x, z)) if (s.flat && under(s, feet) && s.lid! > top && !apart(s, x, z, FOOTHOLD) && (!s.when || s.when()) && (inside([x, z], s.ring) || s.ring.some((a, i) => { const q = nearestOnSegment([x, z], a, s.ring[(i + 1) % s.ring.length]); return Math.hypot(x - q[0], z - q[1]) < FOOTHOLD }))) top = s.lid!
    return top
  }
  return { topAt, solids, solidAt, resolve, clear, add, /** Everything that may be within a metre of a point. */ near: (x: number, z: number): Solid[] => near(x, z) }
}

export type Collider = ReturnType<typeof createCollider>
