/**
 * Moves loose things and falling bodies: weight, bumps, rubbing, joints and muscles. Nothing here draws, so it can be tested.
 * Each step is cut into many small ones and every overlap is put right by position, after Müller and others, "Detailed Rigid
 * Body Simulation with Extended Position Based Dynamics" (2020). That way nothing explodes, however hard it is hit.
 */
import { nearestOnSegment, inside } from '../shared/geometry'
import type { Solid } from '../city/collider'

export type V3 = [number, number, number]
export type Quat = [number, number, number, number]
/** What other things feel when they touch it. Sizes are halves. A `round` one stands upright, `r1` wide at the top, and a `limb` reaches from `a` to `b`. */
export type Shape = { kind: 'box'; h: V3 } | { kind: 'round'; h: number; r0: number; r1: number; /** How far its middle is above where it balances. */ up?: number } | { kind: 'ball'; r: number } | { kind: 'limb'; a: V3; b: V3; r: number }

export const STEP = 1 / 60
const SUB = 8, H = STEP / SUB, G = 9.81
/** Slower than this, bumps die at once instead of buzzing. */
const CALM = 0.35
/** Speed below which something may nod off, and the steps it takes. */
const SLOW = 0.09, DOZE = 35
const LIMIT = 28

export class Body {
  x = 0; y = 0; z = 0
  q: Quat = [0, 0, 0, 1]
  vx = 0; vy = 0; vz = 0
  /** Turning, in radians a second about each axis of the world. */
  ox = 0; oy = 0; oz = 0
  /** Where it was before this small step. */
  ax = 0; ay = 0; az = 0
  p: Quat = [0, 0, 0, 1]
  readonly w: number
  readonly iw: V3
  readonly reach: number
  asleep = false
  still = 0
  /** Moved by something else, such as a hand or another player's screen. */
  held = false
  /** Hardest knock since somebody last looked, in metres a second. */
  hit = 0
  /** How much of that has rocked a parked car already. */
  rocked = 0
  /** Heights of the floor under each corner, read once a step. */
  readonly floor: Float32Array
  /** Bodies with the same tag pass through each other. */
  tag: object = this
  /** What it may touch this step. */
  /** Seconds in which it can't touch the hands and body that just threw it. */ pass = 0
  solids: Solid[] = []; others: Body[] = []; movers: Mover[] = []
  slope: V3 = [0, 1, 0]
  sea: readonly [number, number, number] | null = null
  /** The wind where it is, along x and z. */
  air: readonly [number, number] = [0, 0]
  constructor(readonly mass: number, readonly shape: Shape, /** Corners that touch things: x, y, z and a radius each. */ readonly points: readonly (readonly [number, number, number, number])[], inertia: V3, readonly grip = 0.6, readonly bounce = 0.15, /** Square metres that catch the wind. */ readonly sail = 0.05, /** Litres of water it pushes aside when it is under. */ readonly bulk = 0) {
    this.w = 1 / mass
    this.iw = [1 / inertia[0], 1 / inertia[1], 1 / inertia[2]]
    this.reach = Math.max(...points.map(([x, y, z, r]) => Math.hypot(x, y, z) + r))
    this.floor = new Float32Array(points.length)
  }
  wake() { this.asleep = false; this.still = 0 }
  put(x: number, y: number, z: number, q: Quat = [0, 0, 0, 1]) {
    this.x = this.ax = x; this.y = this.ay = y; this.z = this.az = z
    this.q = [...q]; this.p = [...q]
    this.vx = this.vy = this.vz = this.ox = this.oy = this.oz = 0
  }
  /** Pushes it at a point, in newton seconds. */
  push(ix: number, iy: number, iz: number, px = this.x, py = this.y, pz = this.z) {
    this.wake()
    this.vx += ix * this.w; this.vy += iy * this.w; this.vz += iz * this.w
    const rx = px - this.x, ry = py - this.y, rz = pz - this.z
    turnBy(this, ry * iz - rz * iy, rz * ix - rx * iz, rx * iy - ry * ix)
    this.ox += T[0]; this.oy += T[1]; this.oz += T[2]
  }
}

/** Something that moves by itself and isn't pushed back: a car, or someone walking. */
export type Mover = {
  /** The player this screen belongs to. */ own?: boolean
  kind: 'car' | 'person'; x: number; z: number; /** The road under it. */ y: number
  /** The way a car points. */ dx: number; dz: number; long: number; wide: number
  vx: number; vz: number
  /** Taller and blunter than a car. */ van?: boolean
  /** How far a person has been pushed back by what they walked into, in metres. */ backX: number; backZ: number
  /** Their own weight, for people who can be stopped by something heavy. */ mass: number
  /** Hardest knock it has taken, in newton seconds, and the fastest thing that hit it, in metres a second. */ took: number; fast?: number
  of?: object
}
export const PERSON = 0.27, TALL = 1.62

/** Holds two bodies together at a point, and keeps the bend between them possible. Bodies hang straight when their turns are the same. */
export type Joint = { a: Body; b: Body; at: V3; to: V3; /** Least and most turn about forwards, up and sideways, in radians. */ low: V3; high: V3; /** For shoulders, which turn nearly every way: the middle of where the arm can point, seen from the first body, and how far from it, in radians. */ cone?: readonly [number, number, number, number]; /** The bend the muscles want, and how strongly. 0 is limp. */ aim: Quat; muscle: number }

export type World = {
  bodies: Body[]; joints: Joint[]
  /** Height of the floor. */ floor: (x: number, z: number) => number
  /** Walls and furniture near a point. */ near: (x: number, z: number) => Solid[]
  /** Metres a second, along x and z. */ wind: (x: number, y: number, z: number) => readonly [number, number]
  /** Height of the water and how it flows, or null on dry land. */ water?: (x: number, z: number) => readonly [number, number, number] | null
  movers: Mover[]
}

/** Scratch space, so that nothing is left behind for the browser to tidy up. */
const T: V3 = [0, 0, 0], P: V3 = [0, 0, 0], N: V3 = [0, 0, 0], L: V3 = [0, 0, 0]

export function rotate(q: Quat, x: number, y: number, z: number, out: V3) {
  const [a, b, c, w] = q, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x)
  out[0] = x + w * tx + b * tz - c * ty; out[1] = y + w * ty + c * tx - a * tz; out[2] = z + w * tz + a * ty - b * tx
  return out
}
const unrotate = (q: Quat, x: number, y: number, z: number, out: V3) => { C[0] = -q[0]; C[1] = -q[1]; C[2] = -q[2]; C[3] = q[3]; return rotate(C, x, y, z, out) }
const C: Quat = [0, 0, 0, 1]
export const times = (a: Quat, b: Quat, out: Quat = [0, 0, 0, 1]) => {
  const x = a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], y = a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], z = a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], w = a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
  out[0] = x; out[1] = y; out[2] = z; out[3] = w
  return out
}
/** T = how much a twist (x, y, z) in the world turns a body. */
function turnBy(b: Body, x: number, y: number, z: number) {
  unrotate(b.q, x, y, z, T)
  rotate(b.q, T[0] * b.iw[0], T[1] * b.iw[1], T[2] * b.iw[2], T)
}
/** Turns a body by a small angle about each axis. */
function spin(q: Quat, x: number, y: number, z: number) {
  const [a, b, c, w] = q
  const nx = a + 0.5 * (x * w + y * c - z * b), ny = b + 0.5 * (y * w + z * a - x * c), nz = c + 0.5 * (z * w + x * b - y * a), nw = w - 0.5 * (x * a + y * b + z * c), l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz + nw * nw)
  q[0] = nx * l; q[1] = ny * l; q[2] = nz * l; q[3] = nw * l
}
/** How easily a push along n at r from the middle moves a body. */
function ease(b: Body, rx: number, ry: number, rz: number, nx: number, ny: number, nz: number) {
  if (b.held) return 0
  const x = ry * nz - rz * ny, y = rz * nx - rx * nz, z = rx * ny - ry * nx
  unrotate(b.q, x, y, z, L)
  return b.w + L[0] * L[0] * b.iw[0] + L[1] * L[1] * b.iw[1] + L[2] * L[2] * b.iw[2]
}
/** Moves a body by an impulse of position at r. */
function shift(b: Body, rx: number, ry: number, rz: number, px: number, py: number, pz: number) {
  if (b.held) return
  b.x += px * b.w; b.y += py * b.w; b.z += pz * b.w
  turnBy(b, ry * pz - rz * py, rz * px - rx * pz, rx * py - ry * px)
  spin(b.q, T[0], T[1], T[2])
}
function kick(b: Body, rx: number, ry: number, rz: number, px: number, py: number, pz: number) {
  if (b.held) return
  b.vx += px * b.w; b.vy += py * b.w; b.vz += pz * b.w
  turnBy(b, ry * pz - rz * py, rz * px - rx * pz, rx * py - ry * px)
  b.ox += T[0]; b.oy += T[1]; b.oz += T[2]
}

/** How deep a ball of radius r at a point is inside a shape, both in the shape's own directions. Writes the way out to N. */
export function depthIn(s: Shape, x: number, y: number, z: number, r: number) {
  if (s.kind === 'ball') { const d = Math.hypot(x, y, z) || 1e-6; N[0] = x / d; N[1] = y / d; N[2] = z / d; return s.r + r - d }
  if (s.kind === 'limb') {
    const { a, b } = s, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], t = Math.max(0, Math.min(1, ((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz)))
    const dx = x - a[0] - ux * t, dy = y - a[1] - uy * t, dz = z - a[2] - uz * t, d = Math.hypot(dx, dy, dz) || 1e-6
    N[0] = dx / d; N[1] = dy / d; N[2] = dz / d
    return s.r + r - d
  }
  if (s.kind === 'box') return inBox(s.h, x, y, z, r)
  y -= s.up ?? 0
  const k = Math.max(0, Math.min(1, (y + s.h) / (2 * s.h))), wide = s.r0 + (s.r1 - s.r0) * k, d = Math.hypot(x, z) || 1e-6, side = wide + r - d, end = s.h + r - Math.abs(y)
  if (side <= 0 || end <= 0) return 0
  if (end < side) { N[0] = 0; N[1] = Math.sign(y) || 1; N[2] = 0; return end }
  N[0] = x / d; N[1] = 0; N[2] = z / d
  return side
}
function inBox(h: V3, x: number, y: number, z: number, r: number) {
  const a = h[0] + r - Math.abs(x), b = h[1] + r - Math.abs(y), c = h[2] + r - Math.abs(z)
  if (a <= 0 || b <= 0 || c <= 0) return 0
  N[0] = N[1] = N[2] = 0
  if (a < b && a < c) { N[0] = x < 0 ? -1 : 1; return a }
  if (b < c) { N[1] = y < 0 ? -1 : 1; return b }
  N[2] = z < 0 ? -1 : 1
  return c
}

type Contact = { b: Body; o: Body | null; m: Mover | null; rx: number; ry: number; rz: number; sx: number; sy: number; sz: number; nx: number; ny: number; nz: number; was: number; grip: number; bounce: number; much: number; ux: number; uz: number }
const contacts: Contact[] = []
let used = 0

/** Speed of a point of a body along n. */
const speedAt = (b: Body, rx: number, ry: number, rz: number, nx: number, ny: number, nz: number) => (b.vx + b.oy * rz - b.oz * ry) * nx + (b.vy + b.oz * rx - b.ox * rz) * ny + (b.vz + b.ox * ry - b.oy * rx) * nz

/** Puts one overlap right, with rubbing, and remembers it for the bounce. The surface moves at ux, uz. */
function touch(b: Body, px: number, py: number, pz: number, nx: number, ny: number, nz: number, deep: number, grip: number, bounce: number, o: Body | null, m: Mover | null, ux = 0, uz = 0) {
  const rx = px - b.x, ry = py - b.y, rz = pz - b.z, sx = o ? px - o.x : 0, sy = o ? py - o.y : 0, sz = o ? pz - o.z : 0
  // Whoever walks into something heavy is held back by it.
  const lean = m?.mass ? 1 / m.mass : 0
  const w = ease(b, rx, ry, rz, nx, ny, nz) + (o ? ease(o, sx, sy, sz, nx, ny, nz) : 0) + lean
  if (w <= 0) return
  const was = speedAt(b, rx, ry, rz, nx, ny, nz) - (o ? speedAt(o, sx, sy, sz, nx, ny, nz) : ux * nx + uz * nz)
  // Something that starts out stuck in another is let out gently, not shot out.
  const much = Math.min(deep, (Math.max(0, -was) + 2.5) * H) / w
  shift(b, rx, ry, rz, nx * much, ny * much, nz * much)
  if (o) shift(o, sx, sy, sz, -nx * much, -ny * much, -nz * much)
  if (lean) { m!.backX -= nx * much * lean; m!.backZ -= nz * much * lean }
  // How far the two surfaces have slid past each other in this small step.
  unrotate(b.q, rx, ry, rz, P)
  const lx = P[0], ly = P[1], lz = P[2]
  let dx = b.x + rx, dy = b.y + ry, dz = b.z + rz
  rotate(b.p, lx, ly, lz, P)
  dx -= b.ax + P[0] + ux * H; dy -= b.ay + P[1]; dz -= b.az + P[2] + uz * H
  if (o) { dx -= (o.vx + o.oy * sz - o.oz * sy) * H; dy -= (o.vy + o.oz * sx - o.ox * sz) * H; dz -= (o.vz + o.ox * sy - o.oy * sx) * H }
  const on = dx * nx + dy * ny + dz * nz
  dx -= on * nx; dy -= on * ny; dz -= on * nz
  const slid = Math.sqrt(dx * dx + dy * dy + dz * dz)
  if (slid > 1e-7) {
    const tx = -dx / slid, ty = -dy / slid, tz = -dz / slid, wt = ease(b, rx, ry, rz, tx, ty, tz) + (o ? ease(o, sx, sy, sz, tx, ty, tz) : 0), k = wt > 0 ? Math.min(slid / wt, grip * much) : 0
    shift(b, rx, ry, rz, tx * k, ty * k, tz * k)
    if (o) shift(o, sx, sy, sz, -tx * k, -ty * k, -tz * k)
  }
  const c = (contacts[used] ??= {} as Contact)
  used++
  c.b = b; c.o = o; c.m = m; c.rx = rx; c.ry = ry; c.rz = rz; c.sx = sx; c.sy = sy; c.sz = sz; c.nx = nx; c.ny = ny; c.nz = nz; c.was = was; c.grip = grip; c.bounce = bounce; c.much = much; c.ux = ux; c.uz = uz
  if (-was > b.hit) b.hit = -was
  if (o && -was > o.hit) o.hit = -was
  if (m && -was * b.mass > m.took) m.took = -was * b.mass
  if (m && -was > (m.fast ?? 0)) m.fast = -was
}

/** A car as two boxes, one on the other: how far forward its middle is, how high it starts, and half its size. */
const parts = (m: Mover): readonly (readonly [number, number, V3])[] => (m.van
  ? [[0, 0.14, [m.long, 0.48, m.wide]], [-0.35, 1.1, [m.long - 0.4, 0.585, m.wide - 0.08]]]
  : [[0, 0.14, [m.long, 0.38, m.wide]], [-0.25, 0.9, [m.long * 0.52, 0.27, m.wide - 0.12]]])

/** Every way corner `i` of `b` can touch the world. */
function meet(b: Body, i: number) {
  const [lx, ly, lz, r] = b.points[i]
  rotate(b.q, lx, ly, lz, P)
  const x = b.x + P[0], y = b.y + P[1], z = b.z + P[2], high = b.floor[i]
  // The floor, leaning as the street does.
  const [sx, sy, sz] = b.slope, deep = (high + r - y) * sy
  if (deep > 0) touch(b, x - sx * r, y - sy * r, z - sz * r, sx, sy, sz, Math.min(deep, 0.06), b.grip, b.bounce, null, null)
  for (const s of b.solids) {
    const top = s.lid ?? s.top
    if (y - r >= top) continue
    let best = Infinity, qx = 0, qz = 0
    for (let k = 0; k < s.ring.length; k++) { const q = nearestOnSegment([x, z], s.ring[k], s.ring[(k + 1) % s.ring.length]), d = Math.hypot(x - q[0], z - q[1]); if (d < best) { best = d; qx = q[0]; qz = q[1] } }
    const within = inside([x, z], s.ring), out = within ? best + r : r - best
    if (out <= 0) continue
    // Landing on a low wall or a table, rather than being pushed off it sideways.
    if (within && top - (y - r) < Math.min(out, 0.25)) { touch(b, x, y - r, z, 0, 1, 0, Math.min(top - (y - r), 0.06), b.grip, b.bounce, null, null); continue }
    const k = (within ? -1 : 1) / (best || 1), nx = (x - qx) * k, nz = (z - qz) * k
    if (best > 1e-5) touch(b, x - nx * r, y, z - nz * r, nx, 0, nz, Math.min(out, 0.06), b.grip * 0.6, b.bounce, null, null)
  }
  for (const m of b.movers) {
    if (m.kind === 'person') {
      let dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz) || 1e-4, out = PERSON + r - d
      // Whoever ends up standing in a crate steps out of it: all of it goes one way, not each corner its own.
      const cx = b.x - m.x, cz = b.z - m.z, c = Math.hypot(cx, cz)
      if (c < PERSON * 0.8 && b.reach > 0.2) { dx = c > 0.01 ? cx : m.dx; dz = c > 0.01 ? cz : m.dz; d = Math.hypot(dx, dz); out = 0.05 }
      if (out <= 0 || y > m.y + TALL || y < m.y - 0.3) continue
      // A foot gets under small things and lifts them a little.
      // It also swings faster than its owner walks, which a ball shows best.
      const swing = b.shape.kind === 'ball' ? 1.6 : 1
      const lift = b.reach < 0.2 && y < m.y + 0.3 ? 0.35 : 0, l = 1 / Math.hypot(1, lift)
      touch(b, x - (dx / d) * r, y, z - (dz / d) * r, (dx / d) * l, lift * l, (dz / d) * l, Math.min(out, 0.05), 0.25, b.bounce, null, m, m.vx * swing, m.vz * swing)
      continue
    }
    const dx = x - m.x, dz = z - m.z, f = dx * m.dx + dz * m.dz, s = dz * m.dx - dx * m.dz
    if (Math.abs(f) > m.long + r || Math.abs(s) > m.wide + r) continue
    for (const [on, low, h] of parts(m)) {
      let out = inBox(h, f - on, y - m.y - low - h[1], s, r)
      if (out <= 0) continue
      // Nothing is pushed down through the road. Where the bonnet meets the windscreen, up is the way out.
      if (N[1] < 0) { N[1] = 0; N[0] = f - on < 0 ? -1 : 1; N[2] = 0; out = h[0] + r - Math.abs(f - on) }
      const nx = N[0] * m.dx - N[2] * m.dz, nz = N[0] * m.dz + N[2] * m.dx, ny = N[1]
      // Bonnets give.
      touch(b, x - nx * r, y - ny * r, z - nz * r, nx, ny, nz, Math.min(out, 0.05), 0.35, Math.max(0.05, b.bounce * 0.8), null, m, m.vx, m.vz)
      break
    }
  }
  for (const o of b.others) {
    const dx = x - o.x, dy = y - o.y, dz = z - o.z
    if (dx * dx + dy * dy + dz * dz > (o.reach + r) ** 2) continue
    unrotate(o.q, dx, dy, dz, L)
    const out = depthIn(o.shape, L[0], L[1], L[2], r)
    if (out <= 0) continue
    rotate(o.q, N[0], N[1], N[2], N)
    if (o.asleep && Math.abs(b.vx) + Math.abs(b.vy) + Math.abs(b.vz) > 0.4) o.wake()
    const nx = N[0], ny = N[1], nz = N[2]
    touch(b, x - nx * r, y - ny * r, z - nz * r, nx, ny, nz, Math.min(out, 0.05), Math.min(b.grip, o.grip), Math.min(b.bounce, o.bounce), o, null)
  }
}

const V: V3 = [0, 0, 0], REL: Quat = [0, 0, 0, 1], BACK: Quat = [0, 0, 0, 1], S: V3 = [0, 0, 0]
/** V = the turn in q as an angle about each axis. */
function angles(q: Quat) {
  const s = q[3] < 0 ? -1 : 1, l = Math.hypot(q[0], q[1], q[2]), a = l < 1e-7 ? 2 : (2 * Math.atan2(l, Math.abs(q[3]))) / l
  V[0] = q[0] * a * s; V[1] = q[1] * a * s; V[2] = q[2] * a * s
}
/** Turns the two bodies of a joint towards each other by V, given in the first one's directions. `soft` is how much it gives. */
function bend({ a, b }: Joint, soft: number) {
  const l = Math.hypot(V[0], V[1], V[2])
  if (l < 1e-6) return
  // Joints that are far out are brought back quickly, but never snap.
  const much = Math.min(l, 9 * H)
  rotate(a.q, V[0] / l, V[1] / l, V[2] / l, V)
  const [x, y, z] = V, one = (o: Body) => { unrotate(o.q, x, y, z, L); return L[0] * L[0] * o.iw[0] + L[1] * L[1] * o.iw[1] + L[2] * L[2] * o.iw[2] }
  const k = much / (one(a) + one(b) + soft)
  turnBy(a, x * k, y * k, z * k); spin(a.q, T[0], T[1], T[2])
  turnBy(b, -x * k, -y * k, -z * k); spin(b.q, T[0], T[1], T[2])
}
function hold(j: Joint) {
  const { a, b } = j
  if (j.muscle > 0) {
    BACK[0] = -a.q[0]; BACK[1] = -a.q[1]; BACK[2] = -a.q[2]; BACK[3] = a.q[3]
    times(BACK, b.q, REL)
    BACK[0] = -j.aim[0]; BACK[1] = -j.aim[1]; BACK[2] = -j.aim[2]; BACK[3] = j.aim[3]
    angles(times(REL, BACK, REL))
    bend(j, 1 / (j.muscle * H * H))
  }
  BACK[0] = -a.q[0]; BACK[1] = -a.q[1]; BACK[2] = -a.q[2]; BACK[3] = a.q[3]
  times(BACK, b.q, REL)
  if (j.cone) {
    const [cx, cy, cz, most] = j.cone
    rotate(REL, 0, -1, 0, S)
    const x = cy * S[2] - cz * S[1], y = cz * S[0] - cx * S[2], z = cx * S[1] - cy * S[0], l = Math.hypot(x, y, z), out = Math.atan2(l, cx * S[0] + cy * S[1] + cz * S[2]) - most
    V[0] = V[1] = V[2] = 0
    if (out > 0 && l > 1e-6) { V[0] = (x / l) * out; V[1] = (y / l) * out; V[2] = (z / l) * out }
  } else {
    angles(REL)
    for (let i = 0; i < 3; i++) V[i] -= Math.min(j.high[i], Math.max(j.low[i], V[i]))
  }
  bend(j, 0)
  rotate(a.q, ...j.at, P); rotate(b.q, ...j.to, S)
  const rx = P[0], ry = P[1], rz = P[2], sx = S[0], sy = S[1], sz = S[2]
  let dx = b.x + sx - a.x - rx, dy = b.y + sy - a.y - ry, dz = b.z + sz - a.z - rz
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz)
  if (d < 1e-7) return
  dx /= d; dy /= d; dz /= d
  const k = d / (ease(a, rx, ry, rz, dx, dy, dz) + ease(b, sx, sy, sz, dx, dy, dz))
  shift(a, rx, ry, rz, dx * k, dy * k, dz * k)
  shift(b, sx, sy, sz, -dx * k, -dy * k, -dz * k)
}

/** Finds what each body could touch in the next step. */
function look(world: World) {
  const { bodies, movers } = world
  for (const b of bodies) {
    const near = b.reach + 0.25
    b.movers = movers.filter((m) => !(m.own && b.pass > 0) && Math.hypot(m.x - b.x, m.z - b.z) < near + Math.hypot(m.long, m.wide) && (Math.abs(m.vx) + Math.abs(m.vz) > 0.02 || !b.asleep))
    // Only a touch wakes it, not somebody passing by.
    if (b.asleep && !b.held && b.movers.some((m) => (m.kind === 'person' ? Math.hypot(m.x - b.x, m.z - b.z) < b.reach + PERSON + 0.03 : Math.abs((b.x - m.x) * m.dx + (b.z - m.z) * m.dz) < m.long + b.reach && Math.abs((b.z - m.z) * m.dx - (b.x - m.x) * m.dz) < m.wide + b.reach))) b.wake()
  }
  for (const b of bodies) {
    if (b.asleep && !b.held) continue
    const near = b.reach + 0.25
    b.others = bodies.filter((o) => o !== b && o.tag !== b.tag && (o.x - b.x) ** 2 + (o.y - b.y) ** 2 + (o.z - b.z) ** 2 < (near + o.reach) ** 2)
    if (b.held) continue
    b.air = world.wind(b.x, b.y, b.z)
    b.sea = b.bulk && world.water ? world.water(b.x, b.z) : null
    b.solids = world.near(b.x, b.z).filter((s) => (!s.when || s.when()) && b.y - b.reach < (s.lid ?? s.top) && s.ring.some((p, i) => { const q = nearestOnSegment([b.x, b.z], p, s.ring[(i + 1) % s.ring.length]); return Math.hypot(q[0] - b.x, q[1] - b.z) < near }) || inside([b.x, b.z], s.ring) && b.y < (s.lid ?? s.top) + b.reach && (!s.when || s.when()))
    b.points.forEach(([x, y, z], i) => { rotate(b.q, x, y, z, P); b.floor[i] = world.floor(b.x + P[0], b.z + P[2]) })
    const e = 0.4, gx = (world.floor(b.x + e, b.z) - world.floor(b.x - e, b.z)) / (2 * e), gz = (world.floor(b.x, b.z + e) - world.floor(b.x, b.z - e)) / (2 * e)
    // A kerb is a step, not a slope.
    const steep = Math.hypot(gx, gz) > 0.13 && b.reach < 1, l = Math.hypot(gx, 1, gz)
    b.slope[0] = steep ? 0 : -gx / l; b.slope[1] = steep ? 1 : 1 / l; b.slope[2] = steep ? 0 : -gz / l
  }
}

/** Moves everything on by one step of `STEP` seconds. */
export function advance(world: World) {
  const { bodies, joints, movers } = world
  look(world)
  const awake = bodies.filter((b) => !b.asleep && !b.held)
  for (let n = 0; n < SUB; n++) {
    used = 0
    for (const b of awake) {
      b.ax = b.x; b.ay = b.y; b.az = b.z
      b.p[0] = b.q[0]; b.p[1] = b.q[1]; b.p[2] = b.q[2]; b.p[3] = b.q[3]
      b.vy -= G * H
      const [wx, wz] = b.air
      // The air pushes with the square of how fast it goes past, and can only ever bring things up to its own speed.
      const ax = wx - b.vx, az = wz - b.vz, blow = Math.min(1, 0.62 * b.sail * Math.sqrt(ax * ax + az * az + b.vy * b.vy) * b.w * H)
      b.vx += ax * blow; b.vz += az * blow; b.vy -= b.vy * blow
      const { sea } = b
      if (sea) {
        const under = Math.min(1, Math.max(0, (sea[0] - b.y + b.reach * 0.6) / (b.reach * 1.2)))
        if (under > 0) {
          b.vy += G * b.bulk * b.w * under * H
          const drag = Math.min(1, 3.2 * under * Math.max(1, b.bulk * b.w * 0.5) * H)
          b.vx += (sea[1] - b.vx) * drag; b.vz += (sea[2] - b.vz) * drag; b.vy -= b.vy * drag
          b.ox -= b.ox * drag; b.oy -= b.oy * drag; b.oz -= b.oz * drag
        }
      }
      const fast = Math.hypot(b.vx, b.vy, b.vz)
      if (fast > LIMIT) { b.vx *= LIMIT / fast; b.vy *= LIMIT / fast; b.vz *= LIMIT / fast }
      b.x += b.vx * H; b.y += b.vy * H; b.z += b.vz * H
      spin(b.q, b.ox * H, b.oy * H, b.oz * H)
    }
    for (const m of movers) { m.x += m.vx * H; m.z += m.vz * H }
    for (const j of joints) hold(j)
    for (const b of awake) for (let i = 0; i < b.points.length; i++) meet(b, i)
    // Things that lie still have corners too, for a ball to come down on.
    for (const b of awake) for (const o of b.others) if (o.asleep || o.held) for (let i = 0; i < o.points.length; i++) corner(o, b, i)
    for (const b of awake) {
      b.vx = (b.x - b.ax) / H; b.vy = (b.y - b.ay) / H; b.vz = (b.z - b.az) / H
      BACK[0] = -b.p[0]; BACK[1] = -b.p[1]; BACK[2] = -b.p[2]; BACK[3] = b.p[3]
      times(b.q, BACK, REL)
      const k = (REL[3] < 0 ? -2 : 2) / H
      b.ox = REL[0] * k; b.oy = REL[1] * k; b.oz = REL[2] * k
    }
    for (let i = 0; i < used; i++) {
      const { b, o, rx, ry, rz, sx, sy, sz, nx, ny, nz, was, bounce, ux, uz } = contacts[i]
      const now = speedAt(b, rx, ry, rz, nx, ny, nz) - (o ? speedAt(o, sx, sy, sz, nx, ny, nz) : ux * nx + uz * nz), to = was < -CALM ? -bounce * was : 0, w = ease(b, rx, ry, rz, nx, ny, nz) + (o ? ease(o, sx, sy, sz, nx, ny, nz) : 0)
      if (w <= 0) continue
      const k = (to - now) / w
      kick(b, rx, ry, rz, nx * k, ny * k, nz * k)
      if (o) kick(o, sx, sy, sz, -nx * k, -ny * k, -nz * k)
    }
    for (const j of joints) {
      // Flesh and muscle soak up swinging.
      const k = Math.min(1, (7 + j.muscle * 0.02) * H), { a, b } = j, all = a.mass + b.mass, x = (a.ox - b.ox) * k, y = (a.oy - b.oy) * k, z = (a.oz - b.oz) * k
      a.ox -= (x * b.mass) / all; a.oy -= (y * b.mass) / all; a.oz -= (z * b.mass) / all
      b.ox += (x * a.mass) / all; b.oy += (y * a.mass) / all; b.oz += (z * a.mass) / all
    }
  }
  for (const b of awake) {
    const turn = Math.hypot(b.ox, b.oy, b.oz), rolls = 1 - (b.shape.kind === 'ball' ? 0.5 : 0.25) * STEP
    b.ox *= rolls; b.oy *= rolls; b.oz *= rolls
    b.vx *= 1 - 0.06 * STEP; b.vz *= 1 - 0.06 * STEP
    b.still = Math.hypot(b.vx, b.vy, b.vz) < SLOW && turn * b.reach < SLOW * 1.6 ? b.still + 1 : 0
    if (b.still > DOZE) { b.asleep = true; b.vx = b.vy = b.vz = b.ox = b.oy = b.oz = 0 }
  }
}
/** Corner `i` of something at rest against a body that moves. */
function corner(o: Body, b: Body, i: number) {
  const [x, y, z, r] = o.points[i]
  rotate(o.q, x, y, z, P)
  const px = o.x + P[0], py = o.y + P[1], pz = o.z + P[2], dx = px - b.x, dy = py - b.y, dz = pz - b.z
  if (dx * dx + dy * dy + dz * dz > (b.reach + r) ** 2) return
  unrotate(b.q, dx, dy, dz, L)
  const lx = L[0], ly = L[1], lz = L[2], out = depthIn(b.shape, lx, ly, lz, r)
  if (out <= 0) return
  rotate(b.q, N[0], N[1], N[2], N)
  touch(b, px, py, pz, -N[0], -N[1], -N[2], Math.min(out, 0.05), Math.min(b.grip, o.grip), Math.min(b.bounce, o.bounce), o, null)
}
