/**
 * How the car drives. The road is the ruler: `d` metres along it from Hout Bay, `o` metres towards the sea, and `a` how far the nose
 * points off the way to Noordhoek, in radians, clockwise from above. Nothing here draws, so it can be tested.
 */
import type { Road } from './road'

export type Drive = { d: number; o: number; a: number; /** Metres a second. Below nought is backwards. */ v: number; /** How fast it moves sideways, to its right. */ u: number; /** How fast it turns, in radians a second, clockwise. */ w: number; /** How far the wheel is turned, and where the front wheels really point with the driver's own corrections, in radians. */ steer: number; wheels: number; /** How much the front and back tyres slide, 0 to 1. */ front: number; back: number; /** How hard it hit something in this step, in metres a second. */ hit: number; /** Something is scraping along the side. */ scrape: boolean }
/** One of the others on the road. `way` is 1 to Noordhoek and -1 to Hout Bay. */
export type Other = { d: number; /** Knocked this far out of its lane, towards the sea, and turned this far. Both wear off. */ o: number; a: number; /** Seconds before a driver who was hit goes on. */ stun: number; way: 1 | -1; v: number; cruise: number; long: number }
export type Feet = { /** -1 to 1, right is above nought. */ x: number; /** -1 brake to 1 go. */ y: number; /** The handbrake is on. */ hand?: boolean }

/** Metres a second: 80 km/h is as fast as the road allows anyone to enjoy it. */
export const TOP = 22, BACK = 4
/** Metres between the axles, and from the middle of the car to its sides and ends. */
export const BASE = 2.5, SIDE = 0.8, END = 2
/** Where the car waits at either end of the road. */
export const FROM = 34
/** Metres before the booth where cars stop to pay. */
export const PAY = 20

/** Metres a second squared the tyres can hold, the angle at which they hold most, and how hard the weight is to turn (metres, squared). */
const GRIP = 9.4, PEAK = 0.16, HEAVY = 1.55
/** What a tyre gives at an angle to its way: more and more up to its peak, and then less as it slides. */
const tyre = (angle: number) => Math.sin(1.4 * Math.atan((angle / PEAK) * 2.08))
const sliding = (angle: number) => clamp((Math.abs(angle) / PEAK - 0.8) / 1.5, 0, 1)
/** Below the first speed the wheels simply roll where they point. Above the second only the tyres decide. */
const ROLL = 3.5, HOLD = 6.5

export const start = (road: Pick<Road, 'lane'>, d = FROM): Drive => ({ d, o: -road.lane(d), a: 0, v: 0, u: 0, w: 0, steer: 0, wheels: 0, front: 0, back: 0, hit: 0, scrape: false })
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
/** The same angle, between half a turn left and half a turn right. */
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** 1 for whoever is going to Noordhoek, -1 for whoever is going to Hout Bay. */
export const wayOf = (s: Pick<Drive, 'a'>): 1 | -1 => (Math.cos(s.a) >= 0 ? 1 : -1)

/** Moves the car on by `dt` seconds, in steps short enough for the tyres. `shut` closes the booms. Changes `s`. */
export function step(s: Drive, road: Road, feet: Feet, others: Other[], shut: boolean, dt: number) {
  const n = Math.max(1, Math.ceil(dt / 0.0101))
  let hit = 0, scrape = false
  for (let k = 0; k < n; k++) { move(s, road, feet, others, shut, dt / n); hit = Math.max(hit, s.hit); scrape ||= s.scrape }
  s.hit = hit; s.scrape = scrape
  return s
}
function move(s: Drive, road: Road, feet: Feet, others: Other[], shut: boolean, dt: number) {
  const slope = (road.at(s.d + 3).y - road.at(s.d - 3).y) / 6, bed = road.at(s.d), { bend, l, r } = bed, way = wayOf(s)
  s.hit = 0; s.scrape = false
  // The pedals. Pulling back slows the car first, and only then reverses it.
  const fast = Math.abs(s.v), forward = s.v > -0.05
  let push = 0
  if (feet.y > 0.05) push = forward ? feet.y * 4.6 * (1 - Math.min(1, s.v / TOP) ** 2) : 9
  else if (feet.y < -0.05) push = s.v > 0.15 ? feet.y * 10 : s.v > -BACK ? feet.y * 2.6 : 0
  push -= slope * Math.cos(s.a) * 9.8 * (Math.abs(feet.y) > 0.05 || fast > 0.4 ? 0.45 : 0)
  const hand = !!feet.hand && fast > 0.2, drag = (feet.y > 0.05 ? 0.1 : 0.75) + 0.0022 * s.v * s.v + (hand ? 4.6 : 0)
  if (hand && push > 0) push *= 0.3
  s.v += push * dt
  s.v -= Math.sign(s.v) * Math.min(Math.abs(s.v), drag * dt)
  if (Math.abs(feet.y) <= 0.05 && Math.abs(s.v) < 0.25) s.v = 0

  // The wheel turns less the faster the car goes, so a thumb can hold it on the road.
  const want = feet.x * (0.72 / (1 + (fast / 6.2) ** 1.45) + 0.04)
  s.steer += (want - s.steer) * Math.min(1, dt * (Math.abs(want) < Math.abs(s.steer) ? 11 : 6.5))
  const ahead = clamp(1 - bend * s.o, 0.35, 2), along = (s.v * Math.cos(s.a) - s.u * Math.sin(s.a)) / ahead
  // The driver's hands follow most of the bend by themselves, and straighten up after a turn. The rest is up to the player.
  const lined = wrap(way > 0 ? s.a : s.a - Math.PI), eager = Math.abs(lined) < 0.7 && s.v > 0.5 ? 1 - Math.min(1, Math.abs(feet.x) * 1.2) * 0.55 : 0
  const help = bend * along * (0.62 + 0.24 * eager) * (Math.abs(lined) < 1 ? 1 : 0) - clamp(lined, -0.3, 0.3) * eager * Math.min(1.5, fast * 0.16)
  // Rolling: the car goes where the wheels point.
  const rolls = (s.v / BASE) * Math.tan(s.steer) + help, aside = (rolls * BASE) / 2
  const free = clamp((Math.hypot(s.v, s.u) - ROLL) / (HOLD - ROLL), 0, 1)
  s.wheels = clamp(s.steer + Math.atan((BASE * help) / Math.max(2, s.v)), -0.62, 0.62)
  s.front = s.back = 0
  if (free > 0) {
    // Each pair of tyres pushes sideways by the angle between where it points and where it goes. In a slide the hands turn into it.
    const half = BASE / 2, on = s.v < 0 ? -1 : 1, v = Math.max(2.5, Math.abs(s.v)), points = clamp(s.wheels + (on > 0 ? clamp(Math.atan2(s.u - half * s.w, v), -0.5, 0.5) * 0.45 : 0), -0.7, 0.7)
    const front = points * on - Math.atan2(s.u + half * s.w, v), back = -Math.atan2(s.u - half * s.w, v)
    // Braking leans on the nose and leaves the back light. A locked wheel hardly steers or holds at all.
    const braking = feet.y < -0.05 ? -feet.y : 0, pulling = Math.max(0, push) / 4.6
    const f = tyre(front) * GRIP * 0.5 * (1 - 0.12 * braking), b = tyre(back) * GRIP * 0.5 * (hand ? 0.34 : 1 - 0.2 * braking - 0.2 * pulling)
    const v0 = s.v
    s.v += s.u * s.w * dt * free
    s.u += (f + b - v0 * s.w) * dt * free
    s.w += ((half * (f - b)) / HEAVY) * dt * free
    // Tyres that slide sideways take speed away.
    s.v -= Math.sign(s.v) * Math.min(Math.abs(s.v), (Math.abs(f * Math.sin(points)) + Math.abs(s.u) * 0.12) * dt)
    s.wheels = points
    s.front = Math.max(sliding(front), braking > 0.9 && fast > 11 ? 0.45 : 0) * free
    s.back = Math.max(sliding(back), hand && fast > 3 ? 0.7 : 0) * free
  }
  const settle = 1 - free
  if (settle > 0) { const k = Math.min(1, settle * dt * 30); s.w += (rolls - s.w) * k; s.u += (aside * 0.5 - s.u) * k }
  // Nobody enjoys spinning like a top.
  s.w = clamp(s.w, -2.6, 2.6)
  s.a = wrap(s.a + (s.w - bend * along) * dt)
  const was = s.d
  s.d += along * dt
  s.o += (s.v * Math.sin(s.a) + s.u * Math.cos(s.a)) * dt

  // The cliff on one side and the wall on the other.
  const half = SIDE * Math.abs(Math.cos(s.a)) + END * Math.abs(Math.sin(s.a)), lo = -l - 0.9 + half, hi = r + 0.5 - half
  const graze = (toSea: boolean) => {
    const side = toSea ? 1 : -1, sin = Math.sin(s.a), cos = Math.cos(s.a), into = (s.v * sin + s.u * cos) * side
    s.o = toSea ? hi : lo
    if (into < 0.02) return
    let on = s.v * cos - s.u * sin
    s.hit = Math.max(s.hit, into); s.scrape ||= fast > 1
    // It bounces off a little, and the stone takes speed: a brush costs hardly anything, and a hard knock most of it.
    on -= Math.sign(on) * Math.min(Math.abs(on), into * (0.35 + Math.min(0.55, into * 0.06)) + fast * 0.35 * dt)
    const off = into > 0.8 ? -side * into * 0.24 : 0
    s.v = on * cos + off * sin; s.u = off * cos - on * sin
    // The corner that touched is thrown back, so the car swings round until it lies along the wall.
    const nose = Math.sign(sin * side) * Math.sign(cos)
    if (into > 0.8) s.w -= nose * side * Math.min(1.9, into * 0.3); else { s.w *= 1 - Math.min(1, dt * 6); s.a = wrap(s.a - lined * Math.min(1, dt * 7)) }
  }
  if (hi > lo) { if (s.o > hi) graze(true); else if (s.o < lo) graze(false) }
  // The island with the booths on it.
  const isle = road.island(s.d)
  if (isle > 0.1 && Math.abs(s.o) < isle + half) {
    const side = Math.abs(was - road.toll) > 25.5 ? 0 : Math.sign(s.o) || -way
    if (side) { s.o = side * (isle + half); s.scrape = fast > 1; s.v *= Math.max(0, 1 - dt * 1.5); s.a = wrap(s.a - lined * Math.min(1, dt * 7)) } else { s.hit = fast; s.d = was; s.v = -s.v * 0.2; s.u = s.w = 0 }
  }
  // The boom, when nobody has paid.
  if (shut) { const stop = END + 1.2, gap = was - road.toll; if (Math.abs(s.d - road.toll) < stop && Math.abs(gap) >= stop - 0.01) { s.hit = Math.max(s.hit, fast > 2 ? fast : 0); s.d = road.toll + Math.sign(gap) * stop; s.v = s.u = s.w = 0 } }
  // The ends of the road.
  const end = clamp(s.d, 14, road.length - 14)
  if (end !== s.d) { s.d = end; s.v = Math.abs(s.v) > 3 ? s.v * 0.6 : 0 }
  // Other cars.
  for (const c of others) {
    const dd = c.d - s.d, co = c.o - c.way * road.lane(c.d), cos = Math.cos(s.a), sin = Math.sin(s.a), room = c.long / 2 + END * Math.abs(cos) + SIDE * Math.abs(sin)
    if (Math.abs(dd) > room || Math.abs(co - s.o) > 0.85 + half) continue
    if (Math.abs(dd) > room - 1.4) {
      const on = s.v * cos - s.u * sin, out = s.v * sin + s.u * cos, theirs = c.v * c.way, closing = (on - theirs) * Math.sign(dd)
      if (closing > 0) {
        // Two cars of much the same weight share what speed they had, and spring apart a little.
        const mid = (on + theirs) / 2, apart = Math.sign(dd) * closing * 0.09, next = mid - apart, given = (mid + apart) * c.way, aside = clamp((s.o - co) / 1.6, -1, 1)
        s.hit = Math.max(s.hit, closing)
        s.v = next * cos + out * sin; s.u = out * cos - next * sin
        c.v = Math.max(0, given)
        if (closing > 1.5) {
          // Not square on, so both are turned by it.
          s.w += clamp(aside * closing * 0.12, -1.4, 1.4) * Math.sign(dd)
          c.stun = Math.max(c.stun, 1.5 + Math.min(4, closing * 0.35)); c.o = clamp(c.o - aside * Math.min(0.9, closing * 0.08), -0.9, 0.9); c.a = clamp(c.a - aside * Math.sign(dd) * Math.min(0.3, closing * 0.025), -0.35, 0.35)
        }
      }
      s.d = c.d - Math.sign(dd) * room
    } else {
      const from = Math.sign(s.o - co) || 1, into = -(s.v * sin + s.u * cos) * from
      s.o = co + from * (0.85 + half); s.scrape ||= fast > 1; s.v *= Math.max(0, 1 - dt * 1.2)
      if (into > 0) { s.hit = Math.max(s.hit, into); s.u += into * 1.2 * from * cos; c.o = clamp(c.o - from * into * 0.12, -0.9, 0.9); if (into > 2) c.stun = Math.max(c.stun, 1.5) }
    }
  }
}

/** The others keep to their lane, slow down for bends, the booths and whoever is in front, and come round again out of sight. */
export function flow(others: Other[], s: Drive, road: Road, r: () => number, dt: number) {
  for (const c of others) {
    c.stun = Math.max(0, c.stun - dt)
    if (!c.stun) { const back = Math.min(1, dt * Math.min(1, c.v * 0.25)); c.o -= c.o * back; c.a -= c.a * back }
    const { bend } = road.at(c.d + c.way * 14), booth = (road.toll - c.d) * c.way
    let want = Math.min(c.cruise, Math.sqrt(3.4 / Math.max(0.004, Math.abs(bend))))
    if (booth > -6 && booth < 60) want = Math.min(want, booth > 4 ? 2.4 + booth * 0.17 : 3)
    if (c.stun) want = 0
    const front = (d: number, long: number, v: number) => { const gap = (d - c.d) * c.way - (long + c.long) / 2; if (gap > -1 && gap < 34) want = Math.min(want, Math.max(0, v + (gap - 5 - v * 0.6) * 0.7)) }
    for (const o of others) if (o !== c && o.way === c.way) front(o.d, o.long, o.v)
    // The player counts wherever any of their car is in this lane.
    if (Math.abs(s.o + c.way * road.lane(c.d)) < 2.1) front(s.d, END * 2, Math.max(0, s.v * Math.cos(s.a) * c.way))
    c.v += clamp(want - c.v, -7 * dt, 2.2 * dt)
    c.d += c.v * c.way * dt
    const gap = c.d - s.d
    if (Math.abs(gap) < 620 && c.d > 4 && c.d < road.length - 4) continue
    // Mostly ahead of the player, where they will be met.
    const on = wayOf(s) * (r() < 0.78 ? 1 : -1), to = s.d + on * (430 + r() * 170)
    if (to > 8 && to < road.length - 8 && others.every((o) => o === c || Math.abs(o.d - to) > 22)) { c.d = to; c.v = c.cruise * 0.8; c.o = c.a = c.stun = 0 } else c.d = clamp(c.d, 4, road.length - 4)
  }
}
export const crowd = (n: number, r: () => number, road: Road, s: Drive): Other[] => Array.from({ length: n }, (_, i) => ({ d: clamp(s.d + 90 + i * (470 / n) + r() * 20, 10, road.length - 10), o: 0, a: 0, stun: 0, way: i % 3 === 1 ? 1 : -1, v: 11, cruise: 10.5 + r() * 5, long: 4.2 }))

/** Whether the car stands where the money is handed over. */
export const atBooth = (s: Drive, road: Road) => { const gap = (road.toll - s.d) * wayOf(s); return gap > 0 && gap < PAY }
/** Whether it stands in the lay-by at the lookout, out of everyone's way. */
export const atLookout = (s: Drive, road: Road) => Math.abs(s.d - road.lookout) < 42 && s.o > 3.2
