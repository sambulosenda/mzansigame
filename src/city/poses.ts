/** Hands everyone's bones to the graphics card, one row of a small picture for each person drawn. */
import { DataTexture, FloatType, InstancedBufferAttribute, DynamicDrawUsage, NearestFilter, RGBAFormat } from 'three'
import type { BufferGeometry } from 'three'
import { BONES, POSED, WALKS, pose } from './skeleton'
import type { Doing } from './skeleton'

/** Most people drawn at once. Anyone past that copies the last one. */
const ROWS = 384
const rows = new Float32Array(ROWS * POSED)
export const poses = new DataTexture(rows, BONES * 3, ROWS, RGBAFormat, FloatType)
poses.minFilter = poses.magFilter = NearestFilter
let used = 0, clock = 0

/** Starts a new picture. Has to run before anyone is posed. */
export function openPoses(dt: number) { used = 0; clock += dt }

/** Room in a body's shape for which row each copy uses, and the number that picks its skin and clothes. */
export function manned<G extends BufferGeometry>(geometry: G, count: number) {
  const gait = new InstancedBufferAttribute(new Float32Array(count * 2), 2)
  gait.setUsage(DynamicDrawUsage)
  geometry.setAttribute('gait', gait)
  return { geometry, gait }
}

/** The full body and the light copy for further off, each with a `lean` shape to draw its shadow from: the light one, posed the same. */
export function bodies(make: (far: boolean) => BufferGeometry, count: number) {
  const [whole, plain] = [make(false), make(true)], lean = plain.clone(), near = manned(whole, count), far = manned(plain, count)
  lean.setAttribute('gait', near.gait)
  return [{ ...near, lean }, { ...far, lean: far.geometry }]
}

/** Seconds it takes to go from one thing to another. */
const FADE = 0.45

/** One person's body: what it is doing, kept between pictures. */
export class Figure {
  readonly doing: Doing
  /** Where every bone was when last drawn. */
  readonly posed = new Float32Array(POSED)
  private readonly from: number
  private seen = clock
  private turn = 0
  /** `seed` picks a walk of their own and where in each movement they start. */
  constructor(private readonly seed: number, rest: string) {
    this.from = (seed * 7.31) % 60
    this.doing = { rest, time: 0, walk: seed % WALKS, phase: 0, swing: 0, speed: 1.4, was: rest, fade: 1 }
  }
  /** Changes what they do when they aren't walking. */
  rest(name: string) {
    const { doing } = this
    if (doing.rest === name) return
    doing.was = doing.rest; doing.rest = name; doing.fade = 0
  }
  stride(phase: number, swing: number, speed: number) { this.doing.phase = phase; this.doing.swing = swing; this.doing.speed = speed }
  /** Moves the arms their own way, easing in and out. Without a name they go back to what the rest of the body does. */
  hands(name?: string, right = false) {
    const { doing } = this
    if (name) { doing.arms = name; doing.right = right }
    this.busy = name ? 1 : 0
  }
  private busy = 0
  /** Poses them for this picture as copy `slot` of `gait`. People far away need a new pose only every few pictures. */
  draw(gait: InstancedBufferAttribute, slot: number, who = slot, every = 1) {
    const { doing, posed } = this, dt = clock - this.seen
    if (this.turn-- <= 0 || dt > 0.25) {
      this.seen = clock
      this.turn = every - 1 + (every > 1 && dt > 0.25 ? this.seed % every : 0)
      doing.time = clock + this.from
      doing.fade = Math.min(1, doing.fade! + dt / FADE)
      const to = this.busy - (doing.much ?? 0)
      doing.much = (doing.much ?? 0) + Math.sign(to) * Math.min(Math.abs(to), dt / 0.3)
      pose(posed, doing)
    }
    const row = Math.min(used++, ROWS - 1)
    rows.set(posed, row * POSED)
    gait.setXY(slot, row, who)
    gait.needsUpdate = poses.needsUpdate = true
  }
}

/** Ways of standing about, and of talking. */
export const WAITS = ['wait0', 'wait3', 'wait1', 'wait4', 'wait2'], TALKS = ['talk0', 'wait4', 'talk2', 'talk1']
export const waits = (seed: number) => WAITS[seed % WAITS.length]
export const talks = (seed: number) => TALKS[seed % TALKS.length]

/** `follow(p, n, limb)` moves a corner of a resting body and its direction with the bones. The limb holds the part, and how firmly the corner belongs to it. */
export const FOLLOW = `
  attribute vec2 limb, gait;
  uniform highp sampler2D poses;
  mat3x4 bone(int b) {
    ivec2 at = ivec2(b * 3, int(gait.x + 0.5));
    return mat3x4(texelFetch(poses, at, 0), texelFetch(poses, at + ivec2(1, 0), 0), texelFetch(poses, at + ivec2(2, 0), 0));
  }
  mat3x4 between(int a, int b, float k) {
    if (k <= 0.0) return bone(a);
    if (k >= 1.0) return bone(b);
    return bone(a) * (1.0 - k) + bone(b) * k;
  }
  /** Hips, belly, chest and head, one on top of the other. */
  mat3x4 trunk(float y) {
    if (y > 1.46) return between(2, 3, smoothstep(1.47, 1.58, y));
    if (y > 1.09) return between(1, 2, smoothstep(1.1, 1.3, y));
    return between(0, 1, smoothstep(0.95, 1.08, y));
  }
  void follow(inout vec3 p, inout vec3 n, vec2 limb) {
    float kind = abs(limb.x), y = p.y;
    mat3x4 m;
    if (kind < 0.5) m = trunk(y);
    else if (kind < 1.5) {
      int hip = limb.x < 0.0 ? 10 : 13;
      m = y < 0.2 ? between(hip + 1, hip + 2, 1.0 - smoothstep(0.08, 0.14, y)) : between(hip, hip + 1, 1.0 - smoothstep(0.42, 0.56, y));
    } else if (kind < 2.5) {
      int arm = limb.x < 0.0 ? 4 : 7;
      m = y < 0.95 ? between(arm + 1, arm + 2, 1.0 - smoothstep(0.84, 0.9, y)) : between(arm, arm + 1, 1.0 - smoothstep(1.04, 1.18, y));
    } else {
      // A skirt hangs from the hips and is pushed about by the thighs inside it.
      float low = 1.0 - smoothstep(0.76, 0.95, y), right = smoothstep(-0.09, 0.09, p.z);
      m = low <= 0.0 ? trunk(y) : bone(0) * (1.0 - low) + (bone(10) * (1.0 - right) + bone(13) * right) * low;
    }
    // Skin and cloth near a joint follow the body and the limb together.
    if (kind > 0.5 && kind < 2.5 && limb.y < 0.99) m = trunk(y) * (1.0 - limb.y) + m * limb.y;
    p = vec4(p, 1.0) * m;
    n = normalize(vec4(n, 0.0) * m);
  }
`
