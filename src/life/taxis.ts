/** Drives the taxis and cars round their loop. Kept outside React because it changes every frame. */
import type { InstancedMesh } from 'three'
import { robotClock, robotFor } from '../city/robots'
import type { Lane, Loop } from './route'
import { ahead } from './route'

export const TAXIS = 9, CARS = 8
const CRUISE = 9, HURRY = 14, GAP = 8.5
/** Metres a second gained or lost each second: pulling away, a normal stop, and a hard one. */
const PULL = 2.3, BRAKE = 3.2, STAMP = 7.5

export type Taxi = { d: number; speed: number; /** Seconds left at a stop. */ halt: number; /** Stop just served, so it isn't served twice. */ last: number; /** With the robots dark: the crossing it has just given way at, and how long it has waited there. */ gave: number; waited: number }

/** The drawn taxis, for anything that rides inside one. */
export const hull: { mesh: InstancedMesh | null } = { mesh: null }
/** Where each taxi is drawn, for anything that needs to hear or see them. */
export const fleet: { x: number; z: number; speed: number; halt: number; blocked: boolean }[] = []

export const start = (lane: Lane, count: number): Taxi[] =>
  Array.from({ length: count }, (_, i) => ({ d: (lane.path.length * (i + 0.35)) / count, speed: CRUISE, halt: 0, last: -1, gave: -1, waited: 0 }))

export const startTaxis = (loop: Loop) => start(loop, TAXIS)
export const startCars = (loop: Loop) => start(loop.cars, CARS)

export type Demand = {
  /** Stop where the player is waiting, or -1. */
  waiting: number
  /** Taxi the player is in, or -1, and the stop where they asked to get off, or -1. */
  riding: number
  off: number
  /** On a street with friends: taxis with gaatjies in them, and the stop each is heading for. */
  rounds?: ReadonlyMap<number, number>
  /** True when someone is standing in the road in front of this taxi. */
  blocked: (i: number) => boolean
  /** Metres this taxi's driver may still roll before someone, or something, further up the road. */
  room?: (i: number, dt: number) => number
}

type Spot = readonly [number, number]
/** How far drivers look ahead, how far from someone they like to stop, and how long they sit behind a crate before nudging it out of the way. */
const LOOK = 30, CLEAR = 2.6, PATIENCE = 3.5, NUDGE = 6
/** Metres from the nose of a vehicle to where it should stop for the first of these spots on its lane, or Infinity. */
export function roomTo(lane: Pick<Lane, 'path'>, d: number, nose: number, spots: Iterable<Spot>, clear = CLEAR) {
  let room = Infinity
  const at = lane.path.sample(d), here: Spot = [at.x, at.z]
  for (const [x, z] of spots) {
    if (Math.hypot(x - here[0], z - here[1]) > nose + LOOK) continue
    // Follow the lane, because the road bends.
    for (let k = 0; k < nose + LOOK; k += 2) {
      const p = lane.path.sample(d + k), f = (x - p.x) * p.dx + (z - p.z) * p.dz
      if (f < -1 || f > 1.05 || Math.abs((x - p.x) * p.dz - (z - p.z) * p.dx) > 1.5) continue
      room = Math.min(room, Math.max(0, k + f - nose - clear))
      break
    }
  }
  return room
}
const patience = new WeakMap<Taxi, { waited: number; nudging: number }>()
/** Waits for people as long as it takes. Things in the road are waited for a little, then pushed aside at a crawl. */
export function lookOut(lane: Pick<Lane, 'path'>, t: Taxi, nose: number, people: Iterable<Spot>, things: Iterable<Spot>, dt: number) {
  const first = roomTo(lane, t.d, nose, people), thing = roomTo(lane, t.d, nose, things, 1.2)
  let mood = patience.get(t)
  if (thing === Infinity && !mood) return first
  if (!mood) patience.set(t, (mood = { waited: 0, nudging: 0 }))
  if (mood.nudging > 0) { mood.nudging -= dt; return Math.min(first, Math.max(0.8, thing)) }
  if (thing > 6) mood.waited = 0
  else if (t.speed < 0.3 && (mood.waited += dt) > PATIENCE) Object.assign(mood, { waited: 0, nudging: NUDGE })
  return Math.min(first, thing)
}

/** Dark robots make every crossing a four-way stop: pull up, look, then go. */
function fourWay(lane: Lane, t: Taxi, dt: number) {
  let room = Infinity
  for (const r of lane.robots) {
    const left = ahead(lane, t.d, r.d)
    if (r.d === t.gave) { if (left > 60) t.gave = -1; else continue }
    if (left > 60) continue
    if (left < 0.6 && t.speed < 0.3 && (t.waited += dt) > 1.3) { t.gave = r.d; t.waited = 0; continue }
    room = Math.min(room, left)
  }
  return room
}

/** Room to the next robot that says stop, or orange with time to brake. */
export function robotRoom(lane: Lane, t: Taxi, seconds: number, dt: number) {
  if (!robotClock.on) return fourWay(lane, t, dt)
  let room = Infinity
  for (const r of lane.robots) {
    const left = ahead(lane, t.d, r.d), says = robotFor(r.street, seconds)
    // Go through on orange when stopping would mean braking hard.
    if (left < 60 && says !== 'go' && left > (t.speed * t.speed) / (2 * (says === 'stop' ? STAMP : 5))) room = Math.min(room, left)
  }
  return room
}

/** Stands on the brakes for someone in the road. It still takes a few metres to stop, but never runs into the car in front. */
function stamp(lane: Lane, all: Taxi[], i: number, dt: number) {
  const t = all[i], room = all.reduce((r, o, k) => (k === i ? r : Math.min(r, Math.max(0, ahead(lane, t.d, o.d) - GAP + 2))), Infinity)
  t.speed = Math.max(0, t.speed - STAMP * dt)
  t.d = (t.d + Math.min(t.speed * dt, room)) % lane.path.length
}

/** Nobody drives on while somebody lies beside their car. Leaves just enough room to stop in. */
export function waitFor(lane: Pick<Lane, 'path'>, t: Taxi, fallen: Iterable<Spot>) {
  const at = lane.path.sample(t.d)
  for (const [x, z] of fallen) if (Math.hypot(x - at.x, z - at.z) < 9) return (t.speed * t.speed) / 10
  return Infinity
}

/** Whether only standing on the brakes will do. A driver who saw it coming pulls up gently instead. */
const tooLate = (t: Taxi, room: number | undefined) => room === undefined || t.speed * t.speed > 2 * STAMP * room + 0.01

/** Eases a vehicle towards the speed that fits the room ahead of it. */
export function drive(lane: Lane, all: Taxi[], i: number, room: number, cruise: number, dt: number) {
  const t = all[i]
  all.forEach((o, k) => { if (k !== i) room = Math.min(room, Math.max(0, ahead(lane, t.d, o.d) - GAP)) })
  // Aim a hair short, so nothing creeps over a line.
  room = Math.max(0, room - 0.05)
  const top = Math.min(cruise, lane.limit[Math.floor(t.d) % lane.limit.length], Math.sqrt(2 * BRAKE * room))
  // Pull away gently at first, and never lose speed faster than tyres allow.
  t.speed = t.speed > top ? Math.max(top, t.speed - STAMP * dt) : Math.min(top, t.speed + PULL * Math.min(1, 0.35 + t.speed / 3) * dt)
  t.d = (t.d + Math.min(t.speed * dt, room)) % lane.path.length
}

export function moveTaxis(loop: Loop, taxis: Taxi[], dt: number, want: Demand, seconds = 0) {
  taxis.forEach((t, i) => {
    if (t.halt > 0) { t.halt -= dt; t.speed = 0; return }
    const due = want.rounds?.get(i), mine = i === want.riding || due !== undefined, stop = due ?? (mine ? want.off : want.riding < 0 ? want.waiting : -1)
    let room = robotRoom(loop, t, seconds, dt)
    if (stop >= 0 && stop !== t.last) {
      const left = ahead(loop, t.d, loop.stops[stop].d)
      if (left < 0.6) { t.halt = 9; t.last = stop; t.speed = 0; return }
      room = Math.min(room, left)
    }
    // Well past the stop. A taxi that halted just short of it is nearly a whole loop ahead, which doesn't count.
    const past = t.last < 0 ? 0 : ahead(loop, loop.stops[t.last].d, t.d)
    if (past > 20 && past < loop.path.length / 2) t.last = -1
    const near = want.room?.(i, dt)
    if (want.blocked(i) && tooLate(t, near)) stamp(loop, taxis, i, dt)
    else drive(loop, taxis, i, Math.min(room, near ?? Infinity), mine ? HURRY : CRUISE, dt)
  })
}

export function moveCars(lane: Lane, cars: Taxi[], dt: number, blocked: (i: number) => boolean, seconds: number, room?: (i: number, dt: number) => number) {
  // Each driver has their own idea of a sensible speed.
  cars.forEach((t, i) => {
    const near = room?.(i, dt)
    if (blocked(i) && tooLate(t, near)) stamp(lane, cars, i, dt)
    else drive(lane, cars, i, Math.min(robotRoom(lane, t, seconds, dt), near ?? Infinity), CRUISE + (i % 4) * 0.9, dt)
  })
}

/** Someone at x, z is standing in the road just ahead of a vehicle with its nose at `nose`. */
export function inRoad(lane: Pick<Lane, 'path'>, d: number, nose: number, x: number, z: number) {
  const at = lane.path.sample(d), f = (x - at.x) * at.dx + (z - at.z) * at.dz
  return f > -nose && f < nose + 7 && Math.abs((x - at.x) * at.dz - (z - at.z) * at.dx) < 1.7
}
