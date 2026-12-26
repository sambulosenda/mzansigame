/** Somebody's whole fall: thrown by the car, lying still for a moment, and getting up again the way people really do. */
import { HIPS, lasts, momentIn } from '../city/skeleton'
import type { Doing } from '../city/skeleton'
import type { Pt } from '../shared/geometry'
import { Ragdoll, newMoment } from './ragdoll'
import type { Place } from './ragdoll'

/** Seconds spent lying still, the longest anyone tumbles, and how long a body takes to gather itself. */
const LIES = 0.45, LONGEST = 4.2, GATHER = 0.6, STAND = 0.45
const smooth = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k) }

export class Fall {
  doll: Ragdoll | null
  /** Where their body is drawn from, and what `pose` needs to draw it. */
  readonly at: Place
  readonly limp = newMoment()
  slack = 1
  act: NonNullable<Doing['act']> | null = null
  done = false
  /** Seconds since it began. */
  t = 0
  /** Where they count as being, which eases from where they lie to where they will stand. */
  x: number
  z: number
  private up = 0
  private from: Pt = [0, 0]
  constructor(posed: Float32Array, at: Place, vx: number, vz: number, readonly hard: boolean) {
    this.at = { ...at }
    this.x = at.x; this.z = at.z
    this.doll = new Ragdoll(posed, at, vx, vz)
    this.doll.write(this.limp, this.at)
  }
  /** Call once a picture, after the limbs have moved. `free` finds the nearest place to stand, and `floor` how high it is. */
  update(dt: number, free: (x: number, z: number) => Pt, floor: (x: number, z: number) => number) {
    this.t += dt
    const { doll, at } = this
    if (doll) {
      this.x = at.x = doll.x; this.z = at.z = doll.z; at.y = floor(at.x, at.z)
      if (doll.still > LIES || doll.t > LONGEST) this.rise(doll, free, floor)
      doll.write(this.limp, at)
      return
    }
    this.up += dt
    const name = this.act!.name, k = smooth(this.up / GATHER), long = lasts(name) + GATHER * 0.6
    this.slack = 1 - k
    this.x = this.from[0] + (at.x - this.from[0]) * k; this.z = this.from[1] + (at.z - this.from[1]) * k
    this.act!.at = Math.max(0, this.up - GATHER * 0.6)
    this.act!.much = 1 - smooth((this.up - long + STAND) / STAND)
    if (this.up >= long) this.done = true
  }
  /** Stands them where their body really lies, turned so that the recording begins the way they fell. */
  private rise(doll: Ragdoll, free: (x: number, z: number) => Pt, floor: (x: number, z: number) => number) {
    const { at } = this, name = doll.up ? 'upback' : 'upfront', first = momentIn(name, 0), o = 8, [x, y, z, w] = first.subarray(o, o + 4)
    // The way from hips to head in the first picture, seen from above.
    const lies = Math.atan2(2 * (y * z + x * w), 2 * (x * y - z * w))
    at.facing = doll.lies - lies
    const s = Math.sin(at.facing), c = Math.cos(at.facing), hx = first[HIPS], hz = first[HIPS + 2]
    this.from = [at.x, at.z]
    ;[at.x, at.z] = free(doll.x - (hx * s + hz * c), doll.z - (-hx * c + hz * s))
    at.y = floor(at.x, at.z)
    this.act = { name, at: 0, much: 1 }
    this.doll = null
  }
}
