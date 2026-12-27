/** Walking with weight: building up speed, leaning into turns, hills, wind and waves. Nothing here draws, so it can be tested. */

/** Metres a second gained each second: setting off, stopping, and while finding your feet after a shove. */
const PULL = 9.5, STOP = 13, REEL = 3.4
/** In the air there is nothing to push against, so a jump goes on the way it began. */
const AIR = 1.8
/** Someone who jumps up from standing right in front of a bench still gets onto it: up to a slow walk they can swing themselves forward. */
const SWING = 7, SLOW = 1.5
/** Never faster than this, or friends' streets would think you cheat. */
const TOP = 6.3
const ease = (a: number, b: number, v: number) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k) }

export type Walk = { vx: number; vz: number; lean: number; bank: number; reel: number }
export type Around = {
  dt: number; /** Speed asked for, in metres a second, and the way. */ aim: number; hx: number; hz: number
  /** Metres up for every metre that way. */ climb: number
  /** The way the body faces, like a compass. */ facing: number
  /** How hard it blows here, from 0 to 1, and where to. */ blow: number; way: { x: number; z: number }
  /** Someone standing still may still be nudged along. */ idle: boolean
  /** The water here: its height and its pull along x and z, and how deep they stand in it. */ sea: readonly [number, number, number] | null; deep: number
  /** Both feet are off the ground. */ air?: boolean
}

/** How much slower a hill makes you, or a little faster on the way down. */
export const hill = (climb: number) => (climb > 0 ? Math.max(0.55, 1 - climb * 1.9) : Math.min(1.08, 1 - climb * 0.6))

/** Moves someone on and says how far, along x and z. */
export function momentum(w: Walk, { dt, aim, hx, hz, climb, facing, blow, way, idle, sea, deep, air }: Around): [number, number] {
  if (dt <= 0) return [0, 0]
  const along = hx * way.x + hz * way.z, gale = Math.max(0, blow - 0.2), wade = 1 - 0.62 * ease(0.05, 0.75, deep)
  // The south-easter slows you down when you walk into it, helps you along the other way, and pushes you off your line.
  let tx = hx * aim * hill(climb) * wade * (1 + 0.24 * along * gale), tz = hz * aim * hill(climb) * wade * (1 + 0.24 * along * gale)
  const drift = aim > 0.05 ? gale * 0.42 : idle ? Math.max(0, blow - 0.62) * 1.5 : 0
  tx += way.x * drift; tz += way.z * drift
  if (sea && deep > 0.08) { const k = 0.62 * ease(0.08, 0.6, deep); tx += sea[1] * k; tz += sea[2] * k }
  const fast = Math.hypot(tx, tz)
  if (fast > TOP) { tx *= TOP / fast; tz *= TOP / fast }
  w.reel = Math.max(0, w.reel - dt)
  let dx = tx - w.vx, dz = tz - w.vz
  const gap = Math.hypot(dx, dz), most = (air ? (aim > 0.05 && Math.hypot(w.vx, w.vz) < SLOW ? SWING : AIR) : w.reel > 0 ? REEL : aim < 0.05 ? STOP : PULL) * dt
  if (gap > most) { dx *= most / gap; dz *= most / gap }
  w.vx += dx; w.vz += dz
  if (aim < 0.05 && !drift && deep < 0.08 && Math.hypot(w.vx, w.vz) < 0.12) w.vx = w.vz = 0
  // The body tips the way it is being hurried, and into the wind.
  const fx = Math.sin(facing), fz = -Math.cos(facing), ax = dx / dt, az = dz / dt, lean = 0.021 * (ax * fx + az * fz) - 0.2 * gale * (way.x * fx + way.z * fz) + Math.max(0, climb) * 0.35, bank = 0.026 * (ax * -fz + az * fx) - 0.16 * gale * (way.x * -fz + way.z * fx)
  const off = w.reel > 0 ? 2 : 1, k = Math.min(1, dt * 7)
  w.lean += (Math.max(-0.3, Math.min(0.3, lean * off)) - w.lean) * k
  w.bank += (Math.max(-0.24, Math.min(0.24, bank * off)) - w.bank) * k
  return [w.vx * dt, w.vz * dt]
}
