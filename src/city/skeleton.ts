/**
 * Moves bodies the way real people were recorded moving, by `pipeline/motion.py`. Works out where every bone of one
 * person is: a blend of standing about, walking and running, with the legs bent so that feet land where they should.
 * No browser needed, so tests can read it too.
 */
import { strideLength } from './gait'

/** `motion.json`: pictures, seconds and metres of stride for each clip, and all their numbers in base 64. */
export type MotionFile = { clips: Record<string, [number, number, number]>; data: string }
type Clip = { from: number; count: number; seconds: number; stride: number }

export const BONES = 16
/** Where each bone turns, on a body standing straight with its arms hanging: x forwards, y up, z to the right. Same as in the pipeline. */
export const REST = [[0, 0.92, 0], [0, 1.02, 0], [0, 1.2, 0], [0.01, 1.53, 0], [0.015, 1.42, -0.155], [0.015, 1.11, -0.18], [0.02, 0.87, -0.195], [0.015, 1.42, 0.155], [0.015, 1.11, 0.18], [0.02, 0.87, 0.195], [0, 0.92, -0.09], [0, 0.49, -0.097], [0, 0.1, -0.095], [0, 0.92, 0.09], [0, 0.49, 0.097], [0, 0.1, 0.095]]
const PARENT = [-1, 0, 1, 2, 2, 4, 5, 2, 7, 8, 0, 10, 11, 0, 13, 14]
const [CHEST, HEAD, LEFT_ARM, RIGHT_ARM, LEFT_LEG, RIGHT_LEG] = [2, 3, 4, 7, 10, 13]
const gap = (a: number, b: number) => Math.hypot(...REST[a].map((v, i) => v - REST[b][i]))
const THIGH = gap(10, 11), SHIN = gap(11, 12), LONGEST = THIGH + SHIN - 0.003

/** Numbers kept for each picture: turns as x, y, z, then the hips and both ankles. */
const EACH = BONES * 3 + 9
let numbers: Int16Array | null = null
const clips = new Map<string, Clip>()

export function readMotion({ clips: list, data }: MotionFile) {
  numbers = new Int16Array(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer)
  clips.clear()
  let from = 0
  for (const [name, [count, seconds, stride]] of Object.entries(list)) { clips.set(name, { from, count, seconds, stride }); from += count * EACH }
}

/** One moment: 16 turns of 4 numbers, then the hips and both ankles. */
export const HIPS = BONES * 4, MOMENT = HIPS + 9
export const moment = () => new Float32Array(MOMENT)
const [now, step, dash, held] = [moment(), moment(), moment(), moment()]

/** Fills `out` with a clip at `at`, from 0 to 1 through it. One that is done `once` stops on its last picture instead of going round. */
function sample(out: Float32Array, name: string, at: number, once = false) {
  const clip = clips.get(name)
  if (!clip || !numbers) throw new Error(`No such movement: ${name}`)
  const f = once ? Math.min(clip.count - 1.001, Math.max(0, at * clip.count)) : (at - Math.floor(at)) * clip.count, i = Math.floor(f) % clip.count, k = f - Math.floor(f)
  const a = clip.from + i * EACH, b = clip.from + ((i + 1) % clip.count) * EACH
  for (let n = 0; n < BONES; n++) {
    const p = a + n * 3, q = b + n * 3, ax = numbers[p] / 32767, ay = numbers[p + 1] / 32767, az = numbers[p + 2] / 32767, bx = numbers[q] / 32767, by = numbers[q + 1] / 32767, bz = numbers[q + 2] / 32767
    const aw = Math.sqrt(Math.max(0, 1 - ax * ax - ay * ay - az * az)), bw = Math.sqrt(Math.max(0, 1 - bx * bx - by * by - bz * bz))
    mixTurn(out, n * 4, ax, ay, az, aw, bx, by, bz, bw, k)
  }
  for (let n = 0; n < 9; n++) { const p = numbers[a + BONES * 3 + n]; out[HIPS + n] = (p + (numbers[b + BONES * 3 + n] - p) * k) / 1e4 }
  return clip
}

function mixTurn(out: Float32Array, o: number, ax: number, ay: number, az: number, aw: number, bx: number, by: number, bz: number, bw: number, k: number) {
  const j = ax * bx + ay * by + az * bz + aw * bw < 0 ? -k : k, i = 1 - k
  const x = ax * i + bx * j, y = ay * i + by * j, z = az * i + bz * j, w = aw * i + bw * j, l = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1)
  out[o] = x * l; out[o + 1] = y * l; out[o + 2] = z * l; out[o + 3] = w * l
}

/** How somebody is `seconds` into something that is done once, such as getting up. */
export function momentIn(name: string, seconds: number, out = moment()) { sample(out, name, seconds / clips.get(name)!.seconds, true); return out }
export const lasts = (name: string) => clips.get(name)!.seconds

/** Moves `a` towards `b` by `k`. */
export function towards(a: Float32Array, b: Float32Array, k: number) {
  for (let o = 0; o < HIPS; o += 4) mixTurn(a, o, a[o], a[o + 1], a[o + 2], a[o + 3], b[o], b[o + 1], b[o + 2], b[o + 3], k)
  for (let o = HIPS; o < MOMENT; o++) a[o] += (b[o] - a[o]) * k
}

const Q = new Float32Array(4)
/** Q = a turned by b. */
function times(ax: number, ay: number, az: number, aw: number, bx: number, by: number, bz: number, bw: number) {
  Q[0] = aw * bx + ax * bw + ay * bz - az * by
  Q[1] = aw * by - ax * bz + ay * bw + az * bx
  Q[2] = aw * bz + ax * by - ay * bx + az * bw
  Q[3] = aw * bw - ax * bx - ay * by - az * bz
  return Q
}

/** Takes the arms of `from`, held the same way against the chest as they were in its own clip. */
function takeArms(to: Float32Array, from: Float32Array, first: number, last: number, much: number) {
  const c = CHEST * 4
  times(to[c], to[c + 1], to[c + 2], to[c + 3], -from[c], -from[c + 1], -from[c + 2], from[c + 3])
  const [x, y, z, w] = Q
  for (let b = first; b <= last; b++) {
    const o = b * 4
    times(x, y, z, w, from[o], from[o + 1], from[o + 2], from[o + 3])
    mixTurn(to, o, to[o], to[o + 1], to[o + 2], to[o + 3], Q[0], Q[1], Q[2], Q[3], much)
  }
}

/** What someone is doing right now. */
export type Doing = {
  /** What they do while they aren't walking, and how many seconds into it they are. */
  rest: string; time: number
  /** What they were doing before, while `fade` goes from 0 to 1. */
  was?: string; fade?: number
  /** Whose walk they have, from 0 to 5. */
  walk: number
  /** Through the stride in radians, how much they are walking from 0 to 1, and metres a second. */
  phase: number; swing: number; speed: number
  /** Something the arms do whatever the legs are up to, and how much. `right` moves only that arm. */
  arms?: string; much?: number; right?: boolean
  /** Crouching to break a fall, from 0 to 1. */
  sink?: number
  /** Radians the head is turned to the right. */
  look?: number
  /** Something done once from start to end, such as getting up: how many seconds in, and how much of it shows. `arms` leaves the legs to walk. */
  act?: { name: string; at: number; much: number; arms?: boolean } | null
  /** Where a fall has thrown every limb, and how much of that shows. */
  limp?: Float32Array | null; slack?: number
  /** Radians the whole body leans forwards and to the right, from the ankles. */
  lean?: number; bank?: number
  /** Metres the ground under the left and the right foot is higher than under the middle. */
  left?: number; under?: number
  /** Gets a copy of the whole moment, to show to friends. */
  keep?: Float32Array | null
}
/** Where the feet were in the last body posed, seen from its middle: forwards and to the right, left foot first. */
export const soles = [0, 0, 0, 0]
export const WALKS = 6

const at = new Float32Array(BONES * 3), R = new Float32Array(9)
/** The turn in `m` at `o`, as rows. */
function rows(m: Float32Array, o: number) {
  const x = m[o], y = m[o + 1], z = m[o + 2], w = m[o + 3]
  R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - z * w); R[2] = 2 * (x * z + y * w)
  R[3] = 2 * (x * y + z * w); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - x * w)
  R[6] = 2 * (x * z - y * w); R[7] = 2 * (y * z + x * w); R[8] = 1 - 2 * (x * x + y * y)
}
/** Puts joint `b` where its parent, whose turn is in `R`, carries it. */
function carry(b: number, p: number) {
  const x = REST[b][0] - REST[p][0], y = REST[b][1] - REST[p][1], z = REST[b][2] - REST[p][2]
  for (let i = 0; i < 3; i++) at[b * 3 + i] = at[p * 3 + i] + R[i * 3] * x + R[i * 3 + 1] * y + R[i * 3 + 2] * z
}
/** Turns bone `b` the shortest way so that it points from its joint along (x, y, z), of any length. `tip` is the joint at its other end. */
function aim(m: Float32Array, b: number, tip: number, x: number, y: number, z: number) {
  rows(m, b * 4)
  const u = REST[tip][0] - REST[b][0], v = REST[tip][1] - REST[b][1], w = REST[tip][2] - REST[b][2]
  let ax = R[0] * u + R[1] * v + R[2] * w, ay = R[3] * u + R[4] * v + R[5] * w, az = R[6] * u + R[7] * v + R[8] * w
  const la = 1 / Math.hypot(ax, ay, az), lb = 1 / (Math.hypot(x, y, z) || 1)
  ax *= la; ay *= la; az *= la; x *= lb; y *= lb; z *= lb
  const cx = ay * z - az * y, cy = az * x - ax * z, cz = ax * y - ay * x, cw = 1 + ax * x + ay * y + az * z, l = 1 / (Math.hypot(cx, cy, cz, cw) || 1), o = b * 4
  times(cx * l, cy * l, cz * l, cw * l, m[o], m[o + 1], m[o + 2], m[o + 3])
  m.set(Q, o)
}

/** How far a run has taken over from a walk at this speed. */
export const running = (speed: number) => { const k = Math.min(1, Math.max(0, (speed - 2) / 1.4)); return k * k * (3 - 2 * k) }

/** Numbers a posed body takes up: three rows of four for every bone, ready for the graphics card. */
export const POSED = BONES * 12

/** Works out where every bone is and writes it to `out`. A point p of the resting body goes to `row · (p, 1)`. */
export function pose(out: Float32Array, { rest, time, was, fade = 1, walk, phase, swing, speed, arms, much = 0, right, sink = 0, look = 0, act, limp, slack = 0, lean = 0, bank = 0, left = 0, under = 0, keep }: Doing) {
  const clip = clips.get(rest), go = Math.min(1, Math.max(0, swing))
  if (go < 0.999 || !clip) sample(now, rest, clip ? time / clip.seconds : 0)
  if (was && fade < 1 && go < 0.999) { sample(held, was, time / clips.get(was)!.seconds); towards(now, held, 1 - fade * fade * (3 - 2 * fade)) }
  if (go > 0.001) {
    const u = phase / (Math.PI * 2), run = running(speed), whole = strideLength(speed)
    // Longer or shorter steps than the recorded ones, so that a foot on the ground stays where it is.
    const stretch = (m: Float32Array, { stride }: Clip) => { m[HIPS + 3] *= whole / stride; m[HIPS + 6] *= whole / stride }
    if (run < 0.999) stretch(step, sample(step, `walk${walk % WALKS}`, u))
    if (run > 0.001) {
      stretch(dash, sample(dash, 'run', u))
      if (run < 0.999) towards(step, dash, run); else step.set(dash)
    }
    if (go < 0.999) towards(now, step, go); else now.set(step)
  }
  if (act && act.much > 0.001) {
    sample(held, act.name, act.at / clips.get(act.name)!.seconds, true)
    if (act.arms) takeArms(now, held, LEFT_ARM, RIGHT_ARM + 2, act.much); else towards(now, held, act.much)
  }
  if (arms && much > 0.001) {
    sample(held, arms, time / clips.get(arms)!.seconds)
    takeArms(now, held, right ? RIGHT_ARM : LEFT_ARM, RIGHT_ARM + 2, Math.min(1, much))
  }
  if (look) {
    const o = HEAD * 4, a = -look / 2
    times(0, Math.sin(a), 0, Math.cos(a), now[o], now[o + 1], now[o + 2], now[o + 3])
    now.set(Q, o)
  }
  if (sink > 0) {
    now[HIPS + 1] -= 0.42 * sink
    // Bent forwards, hands out in front.
    for (let b = 1; b < LEFT_LEG; b++) {
      const o = b * 4, a = (b < LEFT_ARM ? -0.75 : 0.4) * sink * 0.5
      times(0, 0, Math.sin(a), Math.cos(a), now[o], now[o + 1], now[o + 2], now[o + 3])
      now.set(Q, o)
    }
  }

  if (lean || bank) {
    // The feet stay where they are, and everything above tips over them.
    for (let b = 0; b < LEFT_LEG; b++) {
      const o = b * 4, k = b === HEAD ? 0.3 : 0.5, z = Math.sin(-lean * k), x = Math.sin(bank * k)
      times(x, 0, z, Math.sqrt(1 - x * x - z * z), now[o], now[o + 1], now[o + 2], now[o + 3])
      now.set(Q, o)
    }
    now[HIPS] += lean * 0.55; now[HIPS + 2] += bank * 0.55; now[HIPS + 1] -= (lean * lean + bank * bank) * 0.25
  }
  soles[0] = now[HIPS + 3]; soles[1] = now[HIPS + 5]; soles[2] = now[HIPS + 6]; soles[3] = now[HIPS + 8]
  if (left || under) {
    // One foot up on the kerb: the hips stay between the two, and lower to let the bottom one reach.
    now[HIPS + 1] += (left + under) * 0.5
    now[HIPS + 4] += left; now[HIPS + 7] += under
  }
  if (limp && slack > 0.001) towards(now, limp, slack)
  keep?.set(now)

  at[0] = now[HIPS]; at[1] = now[HIPS + 1]; at[2] = now[HIPS + 2]
  rows(now, 0)
  // If a foot is further than a leg can reach, the hips come down to it.
  let drop = 0
  for (let s = 0; s < 2; s++) {
    const leg = s ? RIGHT_LEG : LEFT_LEG, f = HIPS + 3 + s * 3
    carry(leg, 0)
    const dx = now[f] - at[leg * 3], dy = at[leg * 3 + 1] - now[f + 1], dz = now[f + 2] - at[leg * 3 + 2], flat = dx * dx + dz * dz, most = Math.sqrt(Math.max(0.04, LONGEST * LONGEST - flat))
    if (dy > most) drop = Math.max(drop, dy - most)
  }
  at[1] -= drop
  for (let s = 0; s < 2; s++) {
    const leg = s ? RIGHT_LEG : LEFT_LEG, f = HIPS + 3 + s * 3, h = leg * 3, k = h + 3
    rows(now, 0); carry(leg, 0)
    // The recorded knee says which way this one bends.
    rows(now, leg * 4); carry(leg + 1, leg)
    let x = now[f] - at[h], y = now[f + 1] - at[h + 1], z = now[f + 2] - at[h + 2]
    const long = Math.hypot(x, y, z), d = Math.min(LONGEST, Math.max(0.15, long))
    x /= long; y /= long; z /= long
    const along = (THIGH * THIGH + d * d - SHIN * SHIN) / (2 * d), out_ = Math.sqrt(Math.max(0, THIGH * THIGH - along * along))
    let bx = at[k] - at[h] + 0.02, by = at[k + 1] - at[h + 1], bz = at[k + 2] - at[h + 2]
    const on = bx * x + by * y + bz * z
    bx -= on * x; by -= on * y; bz -= on * z
    const l = 1 / (Math.hypot(bx, by, bz) || 1), kx = x * along + bx * l * out_, ky = y * along + by * l * out_, kz = z * along + bz * l * out_
    aim(now, leg, leg + 1, kx, ky, kz)
    aim(now, leg + 1, leg + 2, x * d - kx, y * d - ky, z * d - kz)
  }
  for (let b = 0; b < BONES; b++) {
    if (b) { rows(now, PARENT[b] * 4); carry(b, PARENT[b]) }
    rows(now, b * 4)
    const [x, y, z] = REST[b]
    for (let i = 0; i < 3; i++) {
      const o = b * 12 + i * 4, r = i * 3
      out[o] = R[r]; out[o + 1] = R[r + 1]; out[o + 2] = R[r + 2]
      out[o + 3] = at[b * 3 + i] - R[r] * x - R[r + 1] * y - R[r + 2] * z
    }
  }
}

/** Where a point of the resting body ends up when it follows one bone. */
export function moved(posed: Float32Array, bone: number, [x, y, z]: number[]): [number, number, number] {
  const o = bone * 12
  return [0, 4, 8].map((r) => posed[o + r] * x + posed[o + r + 1] * y + posed[o + r + 2] * z + posed[o + r + 3]) as [number, number, number]
}
