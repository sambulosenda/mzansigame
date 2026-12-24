/**
 * A person who has lost their footing: eleven limbs with real weights, joints that only bend the way people's do, and
 * muscles that try to break the fall and then give in. It starts from however they were standing or running.
 */
import { BONES, HIPS, MOMENT, REST } from '../city/skeleton'
import { Body, rotate, times } from './solver'
import type { Joint, Quat, V3 } from './solver'

/** Name, bone it moves with, weight in kilograms, middle, and its two ends with their thickness. */
type Part = { bone: number; mass: number; mid: V3; a: V3; b: V3; r: number; more?: [number, number, number, number][] }
const mid = (a: number[], b: number[]): V3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
const limb = (bone: number, tip: V3 | number[], mass: number, r: number, more?: Part['more']): Part => ({ bone, mass, mid: mid(REST[bone], tip), a: REST[bone] as V3, b: tip as V3, r, more })
const PARTS: Part[] = [
  { bone: 0, mass: 12, mid: [0, 0.96, 0], a: [0, 0.94, -0.08], b: [0, 0.94, 0.08], r: 0.115, more: [[-0.06, 0.93, 0, 0.09]] },
  { bone: 2, mass: 24, mid: [0, 1.3, 0], a: [0.01, 1.36, -0.09], b: [0.01, 1.36, 0.09], r: 0.12, more: [[0, 1.16, -0.05, 0.11], [0, 1.16, 0.05, 0.11]] },
  { bone: 3, mass: 5, mid: [0.02, 1.64, 0], a: [0.02, 1.6, 0], b: [0.02, 1.68, 0], r: 0.1 },
  limb(4, REST[5], 2, 0.048), limb(7, REST[8], 2, 0.048),
  limb(5, [0.03, 0.74, -0.2], 1.6, 0.042), limb(8, [0.03, 0.74, 0.2], 1.6, 0.042),
  limb(10, REST[11], 9, 0.075), limb(13, REST[14], 9, 0.075),
  limb(11, REST[12], 4.2, 0.055, [[0.15, 0.04, -0.105, 0.035], [-0.06, 0.04, -0.095, 0.035]]), limb(14, REST[15], 4.2, 0.055, [[0.15, 0.04, 0.105, 0.035], [-0.06, 0.04, 0.095, 0.035]]),
]
/** Which limb each bone follows. The belly lies halfway between hips and chest. */
const OF = [0, -1, 1, 2, 3, 5, 5, 4, 6, 6, 7, 9, 9, 8, 10, 10]

/** Joints: the two limbs, where they meet, and how far they turn about forwards, up and sideways. The left side mirrors the right. */
type Bend = [number, number, V3 | number[], V3, V3, /** Strength in newton metres. */ number]
const JOINTS: Bend[] = [
  [0, 1, [0, 1.1, 0], [-0.4, -0.5, -1], [0.4, 0.5, 0.35], 170],
  [1, 2, [0.01, 1.5, 0], [-0.5, -0.9, -0.7], [0.5, 0.9, 0.6], 34],
  [1, 3, REST[4], [-0.4, -1, -0.8], [2.1, 1, 2.6], 26], [1, 4, REST[7], [-2.1, -1, -0.8], [0.4, 1, 2.6], 26],
  [3, 5, REST[5], [-0.1, -0.7, 0], [0.1, 0.7, 2.4], 16], [4, 6, REST[8], [-0.1, -0.7, 0], [0.1, 0.7, 2.4], 16],
  [0, 7, REST[10], [-0.25, -0.5, -0.45], [0.75, 0.5, 1.9], 90], [0, 8, REST[13], [-0.75, -0.5, -0.45], [0.25, 0.5, 1.9], 90],
  [7, 9, REST[11], [-0.05, -0.15, -2.3], [0.05, 0.15, 0], 60], [8, 10, REST[14], [-0.05, -0.15, -2.3], [0.05, 0.15, 0], 60],
]
/** Bracing: chin in, elbows bent with the hands out in front, knees up a little. A turn about the sideways axis for each joint. */
const BRACE = [-0.35, -0.3, 1.15, 1.15, 1.0, 1.0, 0.55, 0.45, -0.75, -0.6]

const less = (a: readonly number[], b: readonly number[]): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]

function make({ mass, mid, a, b, r, more = [] }: Part, tag: object) {
  const p = less(a, mid), q = less(b, mid), long = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) + r * 2, across = Math.abs(q[2] - p[2]) > Math.abs(q[1] - p[1])
  const thick = Math.max(0.4 * mass * r * r, 0.02), end = Math.max((mass * long * long) / 12, 0.02)
  const body = new Body(mass, { kind: 'limb', a: p, b: q, r }, [[...p, r], [...q, r], ...more.map(([x, y, z, s]) => [...less([x, y, z], mid), s] as [number, number, number, number])], across ? [end, end, thick * 1.6] : [end, thick, end], 0.95, 0.02, 0.06, mass * 1.02)
  body.tag = tag
  return body
}

export type Place = { x: number; y: number; z: number; /** The way they face, like a compass. */ facing: number }
/** The turn that makes a body, which faces along x, look the way a compass says. */
export const facingTurn = (facing: number): Quat => { const a = (Math.PI / 2 - facing) / 2; return [0, Math.sin(a), 0, Math.cos(a)] }
const back = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]]

function turnOf(m: Float32Array, o: number): Quat {
  const [a, b, c, , d, e, f, , g, h, i] = m.subarray(o, o + 12), t = a + e + i
  let q: Quat
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(h - f) / s, (c - g) / s, (d - b) / s, s / 4] }
  else if (a > e && a > i) { const s = Math.sqrt(1 + a - e - i) * 2; q = [s / 4, (b + d) / s, (c + g) / s, (h - f) / s] }
  else if (e > i) { const s = Math.sqrt(1 + e - a - i) * 2; q = [(b + d) / s, s / 4, (f + h) / s, (c - g) / s] }
  else { const s = Math.sqrt(1 + i - a - e) * 2; q = [(c + g) / s, (f + h) / s, s / 4, (d - b) / s] }
  const l = Math.hypot(...q)
  return q.map((v) => v / l) as Quat
}

export class Ragdoll {
  readonly bodies: Body[]
  readonly joints: Joint[]
  /** Seconds since they lost their footing, and seconds they have been lying still. */
  t = 0
  still = 0
  private readonly from: Quat[]
  /** `posed` is what `pose` made of them a moment ago, and `vx, vz` how fast they were going. */
  constructor(posed: Float32Array, at: Place, vx: number, vz: number) {
    const turn = facingTurn(at.facing), v: V3 = [0, 0, 0], tag = {}
    this.bodies = PARTS.map((part) => {
      const body = make(part, tag), o = part.bone * 12, [x, y, z] = part.mid, own = turnOf(posed, o)
      rotate(turn, posed[o] * x + posed[o + 1] * y + posed[o + 2] * z + posed[o + 3], posed[o + 4] * x + posed[o + 5] * y + posed[o + 6] * z + posed[o + 7], posed[o + 8] * x + posed[o + 9] * y + posed[o + 10] * z + posed[o + 11], v)
      body.put(at.x + v[0], at.y + v[1], at.z + v[2], times(turn, own))
      body.vx = vx; body.vz = vz
      return body
    })
    this.joints = JOINTS.map(([a, b, p, low, high, muscle]) => ({ a: this.bodies[a], b: this.bodies[b], at: less(p, PARTS[a].mid), to: less(p, PARTS[b].mid), low, high, cone: a === 1 && b > 2 ? [0.62, -0.5, b === 3 ? -0.6 : 0.6, 1.75] : undefined, aim: [0, 0, 0, 1], muscle }))
    this.from = this.joints.map(({ a, b }) => times(back(a.q), b.q))
  }
  /** Tenses and lets go. Call before each step. */
  brace(dt: number) {
    this.t += dt
    // Cloth and flesh drag on the tar, so nobody rolls on like a log.
    for (const b of this.bodies) if (b.floor[0] + 0.32 > b.y) { const k = 1 - Math.min(1, 2.6 * dt); b.vx *= k; b.vz *= k; b.ox *= k; b.oy *= k; b.oz *= k }
    const into = Math.min(1, this.t / 0.35), limp = 1 - 0.86 * Math.min(1, Math.max(0, (this.t - 0.35) / 0.9))
    this.joints.forEach((j, i) => {
      const a = BRACE[i] / 2, s = Math.sin(a), c = Math.cos(a), f = this.from[i], sign = f[3] < 0 ? -1 : 1
      const x = f[0] * sign * (1 - into), y = f[1] * sign * (1 - into), z = f[2] * sign * (1 - into) + s * into, w = f[3] * sign * (1 - into) + c * into, l = 1 / Math.hypot(x, y, z, w)
      j.aim[0] = x * l; j.aim[1] = y * l; j.aim[2] = z * l; j.aim[3] = w * l
      j.muscle = JOINTS[i][5] * limp
    })
    const p = this.bodies[0], c = this.bodies[1]
    this.still = Math.hypot(p.vx, p.vy, p.vz) < 0.3 && Math.hypot(c.vx, c.vy, c.vz) < 0.4 ? this.still + dt : 0
    // One part of a body can't doze off alone.
    if (!this.bodies.every((b) => b.asleep)) for (const b of this.bodies) if (b.asleep) b.wake()
  }
  /** Middle of the hips. */
  get x() { return this.bodies[0].x }
  get z() { return this.bodies[0].z }
  /** Lying on their back rather than their front. */
  get up() { const v: V3 = [0, 0, 0]; rotate(this.bodies[1].q, 1, 0, 0, v); return v[1] > 0 }
  /** The way from hips to head along the ground, like a compass. */
  get lies() { const [p, , h] = this.bodies; return Math.atan2(h.x - p.x, p.z - h.z) }
  /** Writes how they lie as seen from `at`, for `pose` to draw. */
  write(out: Float32Array, at: Place) {
    const turn = back(facingTurn(at.facing)), v: V3 = [0, 0, 0], q: Quat = [0, 0, 0, 1]
    for (let b = 0; b < BONES; b++) if (OF[b] >= 0) { times(turn, this.bodies[OF[b]].q, q); out.set(q, b * 4) }
    // The belly shares the bend between hips and chest.
    let dot = 0
    for (let i = 0; i < 4; i++) dot += out[i] * out[8 + i]
    let l = 0
    for (let i = 0; i < 4; i++) { out[4 + i] = out[i] + out[8 + i] * (dot < 0 ? -1 : 1); l += out[4 + i] ** 2 }
    for (let i = 0; i < 4; i++) out[4 + i] /= Math.sqrt(l)
    ;[[0, 0], [9, 12], [10, 15]].forEach(([part, joint], i) => {
      const b = this.bodies[part], p = less(REST[joint], PARTS[part].mid)
      rotate(b.q, ...p, v)
      rotate(turn, b.x + v[0] - at.x, b.y + v[1] - at.y, b.z + v[2] - at.z, v)
      out.set(v, HIPS + i * 3)
    })
    return out
  }
}
export const newMoment = () => new Float32Array(MOMENT)
