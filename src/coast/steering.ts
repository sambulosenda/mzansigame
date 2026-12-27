/**
 * How the car drives. The road is the ruler: `d` metres along it from Hout Bay, `o` metres towards the sea, and `a` how far the nose
 * points off the way to Noordhoek, in radians, clockwise from above. Nothing here draws, so it can be tested.
 */
import type { Road } from './road'

export type Drive = { d: number; o: number; a: number; /** Metres a second. Below nought is backwards. */ v: number; /** Where the front wheels point, in radians. */ steer: number; /** How hard it hit something in this step, in metres a second. */ hit: number; /** Something is scraping along the side. */ scrape: boolean }
/** One of the others on the road. `way` is 1 to Noordhoek and -1 to Hout Bay. */
export type Other = { d: number; way: 1 | -1; v: number; cruise: number; long: number }
export type Feet = { /** -1 to 1, right is above nought. */ x: number; /** -1 brake to 1 go. */ y: number }

/** Metres a second: 80 km/h is as fast as the road allows anyone to enjoy it. */
export const TOP = 22, BACK = 4
/** Metres between the axles, and from the middle of the car to its sides and ends. */
export const BASE = 2.5, SIDE = 0.8, END = 2
/** Where the car waits at either end of the road. */
export const FROM = 34
/** Metres before the booth where cars stop to pay. */
export const PAY = 20

export const start = (road: Pick<Road, 'lane'>, d = FROM): Drive => ({ d, o: -road.lane(d), a: 0, v: 0, steer: 0, hit: 0, scrape: false })
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
/** The same angle, between half a turn left and half a turn right. */
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** 1 for whoever is going to Noordhoek, -1 for whoever is going to Hout Bay. */
export const wayOf = (s: Pick<Drive, 'a'>): 1 | -1 => (Math.cos(s.a) >= 0 ? 1 : -1)

/** Moves the car on by `dt` seconds. `shut` closes the booms. Changes `s`. */
export function step(s: Drive, road: Road, feet: Feet, others: Other[], shut: boolean, dt: number) {
  const slope = (road.at(s.d + 3).y - road.at(s.d - 3).y) / 6, bed = road.at(s.d), { bend, l, r } = bed, way = wayOf(s)
  s.hit = 0; s.scrape = false
  // The pedals. Pulling back slows the car first, and only then reverses it.
  const fast = Math.abs(s.v), forward = s.v > -0.05
  let push = 0
  if (feet.y > 0.05) push = forward ? feet.y * 4.6 * (1 - Math.min(1, s.v / TOP) ** 2) : 9
  else if (feet.y < -0.05) push = s.v > 0.15 ? feet.y * 10 : s.v > -BACK ? feet.y * 2.6 : 0
  push -= slope * Math.cos(s.a) * 9.8 * (Math.abs(feet.y) > 0.05 || fast > 0.4 ? 0.45 : 0)
  const drag = (feet.y > 0.05 ? 0.1 : 0.75) + 0.0022 * s.v * s.v
  s.v += push * dt
  s.v -= Math.sign(s.v) * Math.min(Math.abs(s.v), drag * dt)
  if (Math.abs(feet.y) <= 0.05 && Math.abs(s.v) < 0.25) s.v = 0

  // The wheel turns less the faster the car goes, so a thumb can hold it on the road.
  const want = feet.x * (0.72 / (1 + (fast / 5.2) ** 1.55) + 0.012)
  s.steer += (want - s.steer) * Math.min(1, dt * (Math.abs(want) < Math.abs(s.steer) ? 11 : 6.5))
  const ahead = clamp(1 - bend * s.o, 0.35, 2), along = s.v * Math.cos(s.a) / ahead
  let turn = (s.v / BASE) * Math.tan(s.steer)
  // Tyres let go beyond this, and the car runs wide.
  const grip = 9.2 / Math.max(3, fast)
  turn = clamp(turn, -grip, grip)
  // The driver's hands follow most of the bend by themselves, and straighten up after a turn. The rest is up to the player.
  const lined = wrap(way > 0 ? s.a : s.a - Math.PI), eager = Math.abs(lined) < 0.7 && s.v > 0.5 ? 1 - Math.min(1, Math.abs(feet.x) * 1.2) * 0.55 : 0
  turn += bend * along * (0.62 + 0.24 * eager) * (Math.abs(lined) < 1 ? 1 : 0)
  turn -= clamp(lined, -0.3, 0.3) * eager * Math.min(1.5, fast * 0.16)
  s.a = wrap(s.a + (turn - bend * along) * dt)
  const was = s.d
  s.d += along * dt
  s.o += s.v * Math.sin(s.a) * dt

  // The cliff on one side and the wall on the other.
  const half = SIDE * Math.abs(Math.cos(s.a)) + END * Math.abs(Math.sin(s.a)), lo = -l - 0.9 + half, hi = r + 0.5 - half
  const graze = (toSea: boolean) => {
    const into = Math.abs(s.v * Math.sin(s.a)), away = toSea ? -1 : 1, out = Math.sin(s.a) * Math.sign(s.v || 1) * away
    s.o = toSea ? hi : lo
    if (out > 0.02) return
    s.hit = Math.max(s.hit, into); s.scrape = fast > 1
    s.v -= Math.sign(s.v) * Math.min(Math.abs(s.v), into * 0.8 + fast * 0.5 * dt)
    // The side of the car slides along until it lies straight.
    s.a = wrap(s.a - lined * Math.min(1, dt * 7))
  }
  if (hi > lo) { if (s.o > hi) graze(true); else if (s.o < lo) graze(false) }
  // The island with the booths on it.
  const isle = road.island(s.d)
  if (isle > 0.1 && Math.abs(s.o) < isle + half) {
    const side = Math.abs(was - road.toll) > 25.5 ? 0 : Math.sign(s.o) || -way
    if (side) { s.o = side * (isle + half); s.scrape = fast > 1; s.v *= Math.max(0, 1 - dt * 1.5); s.a = wrap(s.a - lined * Math.min(1, dt * 7)) } else { s.hit = fast; s.d = was; s.v = -s.v * 0.2 }
  }
  // The boom, when nobody has paid.
  if (shut) { const stop = END + 1.2, gap = was - road.toll; if (Math.abs(s.d - road.toll) < stop && Math.abs(gap) >= stop - 0.01) { s.hit = Math.max(s.hit, fast > 2 ? fast : 0); s.d = road.toll + Math.sign(gap) * stop; s.v = 0 } }
  // The ends of the road.
  const end = clamp(s.d, 14, road.length - 14)
  if (end !== s.d) { s.d = end; s.v = Math.abs(s.v) > 3 ? s.v * 0.6 : 0 }
  // Other cars.
  for (const c of others) {
    const dd = c.d - s.d, co = -c.way * road.lane(c.d), room = c.long / 2 + END * Math.abs(Math.cos(s.a)) + SIDE * Math.abs(Math.sin(s.a))
    if (Math.abs(dd) > room || Math.abs(co - s.o) > 0.85 + half) continue
    const closing = (s.v * Math.cos(s.a) - c.v * c.way) * Math.sign(dd)
    if (Math.abs(dd) > room - 1.4) {
      if (closing > 0) { s.hit = Math.max(s.hit, closing); s.v *= closing > 4 ? 0.1 : 0.5; if (Math.sign(dd) === c.way) c.v += closing * 0.2; else c.v = 0 }
      s.d = c.d - Math.sign(dd) * room
    } else { s.o = co + (Math.sign(s.o - co) || 1) * (0.85 + half); s.scrape = fast > 1; s.v *= Math.max(0, 1 - dt * 2) }
  }
  return s
}

/** The others keep to their lane, slow down for bends, the booths and whoever is in front, and come round again out of sight. */
export function flow(others: Other[], s: Drive, road: Road, r: () => number, dt: number) {
  for (const c of others) {
    const { bend } = road.at(c.d + c.way * 14), booth = (road.toll - c.d) * c.way
    let want = Math.min(c.cruise, Math.sqrt(3.4 / Math.max(0.004, Math.abs(bend))))
    if (booth > -6 && booth < 60) want = Math.min(want, booth > 4 ? 2.4 + booth * 0.17 : 3)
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
    if (to > 8 && to < road.length - 8 && others.every((o) => o === c || Math.abs(o.d - to) > 22)) { c.d = to; c.v = c.cruise * 0.8 } else c.d = clamp(c.d, 4, road.length - 4)
  }
}
export const crowd = (n: number, r: () => number, road: Road, s: Drive): Other[] => Array.from({ length: n }, (_, i) => ({ d: clamp(s.d + 90 + i * (470 / n) + r() * 20, 10, road.length - 10), way: i % 3 === 1 ? 1 : -1, v: 11, cruise: 10.5 + r() * 5, long: 4.2 }))

/** Whether the car stands where the money is handed over. */
export const atBooth = (s: Drive, road: Road) => { const gap = (road.toll - s.d) * wayOf(s); return gap > 0 && gap < PAY }
/** Whether it stands in the lay-by at the lookout, out of everyone's way. */
export const atLookout = (s: Drive, road: Road) => Math.abs(s.d - road.lookout) < 42 && s.o > 3.2
