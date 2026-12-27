/** Everything loose in one part of the city, and what moves it: feet, cars, wind, the sea and each other. Nothing here draws. */
import type { City } from '../city/data'
import { WIND } from '../city/daylight'
import { bump } from '../city/rocking'
import { standersIn } from '../city/standers'
import { downed, look, passers, traffic } from '../city/vehicles'
import type { Passer } from '../city/vehicles'
import { boundsOf } from '../player/bounds'
import { jump } from '../player/jump'
import { player } from '../store'
import type { Fall } from './fall'
import { floorOf } from './floor'
import { STEP, advance, rotate } from './solver'
import type { Body, Mover, Quat, V3, World } from './solver'
import { KINDS, SIZE, makeBody, scatter, standing } from './things'
import type { Home, KindName } from './things'

export type Thing = {
  id: number; kind: KindName; home: Home; body: Body
  /** No longer where it stood in the morning. */ moved: boolean
  /** Seconds this player still looks after it, having touched it last. */ mine: number
  /** Friends still have to hear that it has come to rest. */ telling: boolean
  /** Where a friend's screen says it is and how fast it goes, how long ago that was, and whether it is in that friend's hands. */
  told: { x: number; y: number; z: number; q: Quat; age: number; last: boolean; by: number; held: boolean; vx: number; vy: number; vz: number } | null
}
/** Metres round the player where things move at all, and where things that were moved go home again. */
const NEAR = 48, HOME = 75
/** A south-easter at its worst, in metres a second near the ground. */
export const GALE = 17
/** Kilograms of a person who walks into something. */
const HEFT = 72
/** Metres a second and newton seconds at which something thrown takes a passer-by off their feet. */
const FELLS = 3.6, WEIGHTY = 6

export type Me = { vx: number; vz: number; /** Can be bumped into, and bump things. */ solid: boolean }

/** How much of the wind reaches a spot: walls upwind keep it off. */
export function shelter(city: City, x: number, y: number, z: number) {
  const { way } = WIND
  for (let d = 1; d < 16; d += 1.5) if (city.walls.solidAt(x - way.x * d, y + 1, z - way.z * d)) return Math.min(1, 0.22 + 0.045 * d)
  return 1
}

/** The nearest place within two metres where something of this size fits, the same on every screen. */
export function roomNear(fits: (x: number, z: number, r: number) => boolean, x: number, z: number, size: number): [number, number] | null {
  for (let r = 0.1; r < 2; r += 0.1) for (let i = 0, n = Math.ceil(r * 16); i < n; i++) {
    const a = (i / n) * Math.PI * 2, p: [number, number] = [x + Math.cos(a) * r, z + Math.sin(a) * r]
    if (fits(...p, size)) return p
  }
  return null
}

export function createLoose(city: City) {
  const bounds = boundsOf(city), stood = standersIn(city), { floor } = floorOf(city)
  const place = ({ body, home }: Thing) => { const y = floor(home.x, home.z) + standing(KINDS[home.kind]) + home.up; body.put(home.x, y, home.z, [0, Math.sin(home.turn / 2), 0, Math.cos(home.turn / 2)]); body.asleep = true; body.held = false }
  const things = scatter(city).map((home, id): Thing => { const t = { id, kind: home.kind, home, body: makeBody(home.kind), moved: false, mine: 0, telling: false, told: null }; place(t); return t })
  const doll = { fall: null as Fall | null, calm: 1 }, air: [number, number] = [0, 0]
  const world: World = {
    bodies: [], joints: [], movers: [], floor, near: bounds.near,
    wind: (_x, y, _z) => { const low = Math.min(1, 0.55 + 0.3 * Math.max(0, y - player.y)); air[0] = WIND.way.x * gust * low; air[1] = WIND.way.z * gust * low; return [air[0], air[1]] },
    water: city.away ? (x, z) => city.away!.sea(x, z, WIND.time.value) : undefined,
  }
  let owed = 0, gust = 0, built = -1
  // Fronts with pillars and planters go up as the player comes near, some of them where things already lie. Those move just clear of them.
  const makeRoom = () => {
    built = bounds.version()
    for (const t of things) {
      const { home, kind } = t
      if (home.up || t.moved || t.told || bounds.fits(home.x, home.z, SIZE[kind] * 0.95)) continue
      const above = things.filter((o) => o.home.up && !o.moved && Math.hypot(o.home.x - home.x, o.home.z - home.z) < 0.12), to = roomNear(bounds.fits, home.x, home.z, SIZE[kind])
      if (!to) continue
      const dx = to[0] - home.x, dz = to[1] - home.z
      for (const o of [t, ...above]) { o.home = { ...o.home, x: o.home.x + dx, z: o.home.z + dz }; place(o) }
    }
  }
  const from = { x: player.x, z: player.z }
  const holding: { thing: Thing | null } = { thing: null }

  const people = (me: Me, dt: number): [Mover, Passer | null][] => {
    const person = (x: number, z: number, vx: number, vz: number, dx: number, dz: number): Mover => ({ kind: 'person', x, z, y: floor(x, z), dx, dz, long: 0.3, wide: 0.3, vx, vz, backX: 0, backZ: 0, mass: HEFT, took: 0 })
    const out: [Mover, Passer | null][] = []
    // From where they were to where they are now, so nothing is skipped over.
    if (me.solid) out.push([{ ...person(from.x, from.z, (player.x - from.x) / dt, (player.z - from.z) / dt, Math.sin(player.facing), -Math.cos(player.facing)), own: true, y: player.y + player.step + jump.up }, null])
    for (const p of passers) if (Math.hypot(p.x - player.x, p.z - player.z) < 26) out.push([person(p.x, p.z, p.dx * p.speed, p.dz * p.speed, p.dx, p.dz), p])
    return out
  }

  return {
    things, world, holding, doll,
    /** Where a driver was hit by something and has a word to say about it, for whoever makes the noise. */
    cross: null as { x: number; z: number } | null,
    /** How hard it blows on the player just now, in metres a second. */
    get gust() { return gust },
    /** Puts something back where it stood in the morning. */
    home(t: Thing) { place(t); t.moved = false; t.told = null },
    /** Moves everything on. Says how far the player was pushed back by what they walked into. */
    step(dt: number, me: Me, blow: number): [number, number] {
      if (built !== bounds.version()) makeRoom()
      gust = blow
      owed = Math.min(owed + dt, STEP * 3)
      const steps = Math.floor(owed / STEP)
      if (!steps) return [0, 0]
      owed -= steps * STEP
      const active = things.filter((t) => { const { body: b } = t, d = Math.hypot(b.x - player.x, b.z - player.z); return d < NEAR && t !== holding.thing })
      const cars = traffic(player.x, player.z, 40).map((c): [Mover, typeof c] => [{ kind: 'car', x: c.x, z: c.z, y: floor(c.x, c.z), dx: c.dx, dz: c.dz, long: c.long, wide: c.wide, vx: c.dx * c.speed, vz: c.dz * c.speed, van: c.long > 2.4, backX: 0, backZ: 0, mass: 0, took: 0 }, c])
      const walking = people(me, steps * STEP), { fall } = doll
      from.x = player.x; from.z = player.z
      world.movers = [...cars.map((c) => c[0]), ...walking.map((p) => p[0])]
      const dolls = [fall, ...downed].flatMap((f) => (f?.doll ? [f.doll] : []))
      world.bodies = [...active.map((t) => t.body), ...dolls.flatMap((d) => d.bodies)]
      world.joints = dolls.flatMap((d) => d.joints)
      // A gust gets under light things that lie still.
      if (gust > 6) for (const t of active) if (t.body.asleep && !t.body.held && gust * gust * 0.62 * t.body.sail > t.body.mass * 9.8 * t.body.grip * 0.55) t.body.wake()
      for (const t of active) if (t.body.asleep && world.water && t.moved) { const sea = world.water(t.body.x, t.body.z); if (sea && sea[0] > t.body.y - 0.08) t.body.wake() }
      for (const t of active) {
        // Walking into something a friend set going makes it this player's to look after.
        if (t.told && !t.told.held && me.solid) {
          const dx = t.body.x - player.x, dz = t.body.z - player.z, d = Math.hypot(dx, dz)
          if (d < t.body.reach + 0.4 && Math.abs(t.body.y - player.y) < 1.7 && me.vx * dx + me.vz * dz > 0.3 * d) { t.told = null; t.body.held = false; t.body.wake(); t.mine = 2 }
        }
        if (t.told) follow(t, steps * STEP)
      }
      for (let i = 0; i < steps; i++) { for (const d of dolls) d.brace(STEP); advance(world) }
      // Bodies jolt the car, and people are stopped by what is too heavy to kick.
      for (const [m, { of }] of cars) if (m.took > 4) { of.pitchRate -= Math.min(0.55, m.took * 0.0035); of.rollRate += Math.min(0.3, m.took * 0.0016) }
      for (const [m] of cars) if (m.took > 5 && (m.fast ?? 0) > 3 && !dolls.length) this.cross = { x: m.x, z: m.z }
      // Parked cars rock too, and people who stand somewhere feel what hits them.
      for (const b of world.bodies) {
        if (b.hit < b.rocked) b.rocked = 0
        if (b.hit > 1.4 && b.hit > b.rocked && !b.asleep && !b.held && b.solids.some((s) => s.car)) { b.rocked = b.hit; if (bump(city, b.x, b.z, b.hit, b.mass)) look(b.x, b.z) }
        const who = b.hit > 1.4 && b.hit * b.mass > 0.4 && b.hit > b.rocked && !b.asleep && !b.held && b.y < player.y + 2 ? stood.near(b.x, b.z, b.reach + 0.36) : null
        if (who && b.solids.length) {
          b.rocked = b.hit
          const { now } = who, dx = now.x - b.x, dz = now.z - b.z, l = Math.hypot(dx, dz) || 1, v = Math.min(3.4, 0.7 + b.hit * Math.min(b.mass, 12) * 0.07)
          stood.push(who, (dx / l) * v, (dz / l) * v, [b.x - (dx / l) * 2, b.z - (dz / l) * 2], b.hit > FELLS && b.hit * b.mass > WEIGHTY)
        }
      }
      for (const d of dolls) for (const b of d.bodies) b.hit = 0
      let back: [number, number] = [0, 0]
      for (const [m, p] of walking) {
        if (!p) { back = [m.backX, m.backZ]; continue }
        if ((m.fast ?? 0) > FELLS && m.took > WEIGHTY && !p.knock) { const l = Math.hypot(m.backX, m.backZ) || 1, v = Math.min(3.4, 1.3 + m.took * 0.07); p.knock = { x: (m.backX / l) * v, z: (m.backZ / l) * v } }
        if (m.took > 1.6 && p.push.since > 0.6) { const l = Math.hypot(m.backX, m.backZ) || 1, k = Math.min(1.8, m.took * 0.35); p.push.x = (m.backX / l) * k; p.push.z = (m.backZ / l) * k; p.push.since = 0 }
      }
      for (const t of active) {
        const { body: b, home } = t
        if (!b.asleep && !b.held) { t.moved ||= Math.hypot(b.x - home.x, b.z - home.z) > 0.05; if (me.solid && Math.hypot(b.x - player.x, b.z - player.z) < b.reach + 0.45) t.mine = 2 }
        t.mine = Math.max(0, t.mine - steps * STEP)
        b.pass = Math.max(0, b.pass - steps * STEP)
      }
      return back
    },
    /** The nearest thing in front of the player that can be picked up. */
    reach(): Thing | null {
      const fx = Math.sin(player.facing), fz = -Math.cos(player.facing)
      let best: Thing | null = null, least = 1.15
      for (const t of things) {
        const { body: b } = t, dx = b.x - player.x, dz = b.z - player.z, d = Math.hypot(dx, dz)
        if (!KINDS[t.kind].name || t.told || d > 1.5 || Math.abs(b.y - player.y - player.step) > 1.1 || Math.hypot(b.vx, b.vz) > 2.5) continue
        // What is in front counts as nearer, and the top one of a stack comes off first.
        const cost = d - 0.45 * ((dx * fx + dz * fz) / (d || 1)) - (b.y - player.y) * 0.4
        if (cost < least) { least = cost; best = t }
      }
      return best
    },
    /** Sends home whatever was carried or blown far from everyone. `far` says how far the nearest player is. */
    tidy(far: (x: number, z: number) => number): Thing[] {
      const gone = things.filter((t) => t.moved && t !== holding.thing && (far(t.body.x, t.body.z) > HOME || t.body.y < -6) && far(t.home.x, t.home.z) > HOME * 0.6)
      for (const t of gone) this.home(t)
      return gone
    },
  }
}
export type Loose = ReturnType<typeof createLoose>

/** Moves something the way another player's screen last said it went. */
function follow(t: Thing, dt: number) {
  const { told, body: b } = t
  if (!told) return
  told.age += dt
  // Between two messages it carries on the way it was going.
  const on = Math.min(told.age, 0.35), k = Math.min(1, dt * 14), x = b.x + (told.x + told.vx * on - b.x) * k, y = b.y + (told.y + told.vy * on - b.y) * k, z = b.z + (told.z + told.vz * on - b.z) * k
  b.held = true
  b.vx = (x - b.x) / dt; b.vy = (y - b.y) / dt; b.vz = (z - b.z) / dt
  b.x = x; b.y = y; b.z = z
  let dot = 0
  for (let i = 0; i < 4; i++) dot += b.q[i] * told.q[i]
  let l = 0
  for (let i = 0; i < 4; i++) { b.q[i] += (told.q[i] * (dot < 0 ? -1 : 1) - b.q[i]) * k; l += b.q[i] ** 2 }
  for (let i = 0; i < 4; i++) b.q[i] /= Math.sqrt(l)
  t.moved = true
  // It has come to rest there, or nothing has been heard for a while. From here on it is this screen's to move.
  if (told.last ? told.age > 0.4 : told.age > 1.2) { if (told.last) { b.x = told.x; b.y = told.y; b.z = told.z } b.held = false; b.vx = b.vy = b.vz = b.ox = b.oy = b.oz = 0; b.asleep = told.last; t.told = null }
}

const known = new WeakMap<City, Loose>()
export const looseIn = (city: City) => { const had = known.get(city) ?? createLoose(city); known.set(city, had); if (import.meta.env.DEV) Object.assign(globalThis, { __loose: had, __free: boundsOf(city).free, __city: city }); return had }

const F: V3 = [0, 0, 0]
/** Where something in the player's hands is, in front of a body that stands at x, y, z. */
export function inHands(kind: KindName, x: number, y: number, z: number, facing: number): V3 {
  const [out, up] = KINDS[kind].hold, a = (Math.PI / 2 - facing) / 2
  rotate([0, Math.sin(a), 0, Math.cos(a)], out, up, 0, F)
  return [x + F[0], y + F[1], z + F[2]]
}
