/** People who stay where they are, and what happens when someone runs into them: they stagger and look round, or go down and walk back. Nothing here draws. */
import { Fall } from '../physics/fall'
import { floorOf } from '../physics/floor'
import { byMosque } from '../physics/things'
import { boundsOf } from '../player/bounds'
import { player } from '../store'
import type { City } from './data'
import { person } from './footing'
import { strideTurn } from './gait'
import type { Figure } from './poses'
import { downed, look } from './vehicles'

export type Spot = { x: number; z: number; /** The way they face. */ dx: number; dz: number; /** Height of what they stand on. */ y: number }
export type Stander = {
  home: Spot
  /** Where they are drawn just now. */ now: Spot
  figure: Figure | null
  /** Never goes down: they are at work, old, or near an edge. */ steady: boolean
  there: () => boolean
  /** How fast they were pushed, and how far that has moved them. */ vx: number; vz: number; offX: number; offZ: number
  /** Seconds they still look at who or what it was, and since the last push. */ glance: number; since: number; at: [number, number]; /** It was the player, whom they keep looking at. */ eyes: boolean
  fell: Fall | null
  /** On the way back to their place. */ back: boolean
  phase: number; speed: number
  /** Something is happening to them, so where they are drawn changes from one picture to the next. */ stirred: boolean
}
/** Metres a second at which someone notices being bumped, and at which it takes them off their feet. */
export const FEELS = 1.4, TOPPLES = 3.7
/** Most people on the ground at once, metres from someone's middle that count as touching them, and seconds they look round. */
const MOST = 3, TOUCHES = 0.74, GLANCE = 2.6
/** Metres a second they walk back at. */
const RETURNS = 1.15
/** Metres they leave free round the player on the way. */
const ROOM = 0.75

const known = new WeakMap<City, ReturnType<typeof create>>()
export const standersIn = (city: City) => { const had = known.get(city) ?? create(city); known.set(city, had); return had }

/** Turns a direction towards another, by at most `most` radians. */
function turn(s: Spot, tx: number, tz: number, most: number) {
  const a = Math.atan2(s.dx * tz - s.dz * tx, s.dx * tx + s.dz * tz), by = Math.sign(a) * Math.min(Math.abs(a), most), c = Math.cos(by), n = Math.sin(by), { dx, dz } = s
  s.dx = dx * c - dz * n; s.dz = dx * n + dz * c
}

function create(city: City) {
  const all = new Map<string, Stander>(), bounds = boundsOf(city), { floor } = floorOf(city), stirred = new Set<Stander>()

  /** Someone who stands here, the same one each time for the same name and place. Nobody walks through them. */
  const stand = (id: string, home: Spot, { figure, steady = false, there = () => true }: { figure: Figure; steady?: boolean; there?: () => boolean }): Stander => {
    const key = `${id} ${home.x.toFixed(2)} ${home.z.toFixed(2)}`, had = all.get(key)
    if (had) { Object.assign(had, { home, figure, steady, there }); if (!had.stirred) had.now = { ...home }; return had }
    const s: Stander = { home, now: { ...home }, figure, steady, there, vx: 0, vz: 0, offX: 0, offZ: 0, glance: 0, since: 9, at: [0, 0], eyes: false, fell: null, back: false, phase: 0, speed: 0, stirred: false }
    all.set(key, s)
    bounds.add(`stands ${key}`, [person(home.x, home.z)], () => s.there() && !s.fell && !s.back)
    return s
  }

  /** The nearest person standing within reach of a point. */
  const near = (x: number, z: number, reach = TOUCHES) => {
    let best: Stander | null = null, least = reach
    for (const s of all.values()) {
      const dx = s.home.x - x, dz = s.home.z - z
      if (Math.abs(dx) > least || Math.abs(dz) > least || s.fell || s.back) continue
      const d = Math.hypot(dx, dz)
      if (d < least && s.there()) { least = d; best = s }
    }
    return best
  }

  /** Pushes someone, in metres a second along x and z. `from` is where it came from, or nothing for the player. Says what it did. */
  const push = (s: Stander, vx: number, vz: number, from: [number, number] | null, topple: boolean): '' | 'stagger' | 'fall' => {
    if (s.since < 0.8) return ''
    s.since = 0; s.glance = GLANCE; s.at = from ?? [player.x, player.z]; s.eyes = !from; s.stirred = true
    stirred.add(s)
    // Nobody goes down by a mosque, and never everyone at once.
    if (topple && !s.steady && s.figure?.posed.some((v) => v !== 0) && downed.size < MOST && !byMosque(city, [s.home.x, s.home.z])) {
      const { now } = s
      s.fell = new Fall(s.figure.posed, { x: now.x, y: now.y, z: now.z, facing: Math.atan2(now.dx, -now.dz) }, vx, vz, false)
      downed.add(s.fell)
      for (const b of s.fell.doll!.bodies) b.pass = 0.4
      // The push comes in at the shoulders, so they go over rather than slide off.
      for (const b of s.fell.doll!.bodies.slice(1, 3)) { b.vx += vx * 0.7; b.vz += vz * 0.7 }
      s.vx = s.vz = s.offX = s.offZ = 0
      look(now.x, now.z)
      return 'fall'
    }
    // Whoever works in a small space has less room to stagger in.
    const k = s.steady ? 0.6 : 1, l = Math.hypot(vx, vz) || 1, v = Math.min(2.4, Math.max(0.7, l)) * k
    s.vx = (vx / l) * v; s.vz = (vz / l) * v
    return 'stagger'
  }

  /** Moves on everyone who isn't simply standing there. */
  const update = (dt: number) => {
    for (const s of stirred) {
      const { home, now, figure } = s, doing = figure?.doing
      s.since += dt
      if (s.eyes) s.at = [player.x, player.z]
      s.glance = Math.max(0, s.glance - dt)
      if (s.fell) {
        const { fell } = s
        fell.update(dt, bounds.free, floor)
        for (const b of fell.doll?.bodies ?? []) b.pass = Math.max(0, b.pass - dt)
        Object.assign(now, { x: fell.at.x, y: fell.at.y, z: fell.at.z, dx: Math.sin(fell.at.facing), dz: -Math.cos(fell.at.facing) })
        if (!fell.done && s.there()) { if (doing) Object.assign(doing, { limp: fell.limp, slack: fell.slack, act: fell.act, lean: 0, bank: 0, sink: 0, look: 0 }); figure?.stride(s.phase, 0, 0.6); continue }
        downed.delete(fell)
        s.fell = null; s.back = true; s.speed = 0; s.glance = GLANCE * 0.6
        if (doing) Object.assign(doing, { limp: null, slack: 0, act: null })
      }
      const px = player.x - now.x, pz = player.z - now.z
      if (s.back) {
        const gx = home.x - now.x, gz = home.z - now.z, gap = Math.hypot(gx, gz), away = Math.hypot(px, pz)
        // They wait while someone stands in their place or in their way.
        const taken = Math.hypot(player.x - home.x, player.z - home.z) < ROOM && gap < ROOM * 2, blocked = away < ROOM && px * gx + pz * gz > 0, goes = s.glance <= 0 && !taken && !blocked && gap > 0.01
        s.speed += ((goes ? Math.min(RETURNS, 0.25 + gap * 1.6) : 0) - s.speed) * Math.min(1, dt * 6)
        if (goes) turn(now, gx / gap, gz / gap, dt * 5)
        // Feet go where they face, so they don't set off before they have turned.
        const facing = gap > 0.01 ? Math.max(0, (now.dx * gx + now.dz * gz) / gap) : 0, far = Math.min(gap, s.speed * facing * dt)
        if (gap > 0.01) { now.x += (gx / gap) * far; now.z += (gz / gap) * far }
        s.phase = (s.phase + strideTurn(far, Math.max(0.6, s.speed))) % (Math.PI * 2)
        now.y += (floor(now.x, now.z) - now.y) * Math.min(1, dt * 10)
        figure?.stride(s.phase, Math.min(1, s.speed * facing * 1.4), Math.max(0.6, s.speed))
        if (gap < 0.03) { s.back = false; s.speed = 0 }
      } else {
        // A stagger, and back on their own feet a moment later.
        s.vx += (-26 * s.offX - 7 * s.vx) * dt; s.vz += (-26 * s.offZ - 7 * s.vz) * dt
        s.offX += s.vx * dt; s.offZ += s.vz * dt
        const fast = Math.hypot(s.vx, s.vz)
        now.x += (home.x + s.offX - now.x) * Math.min(1, dt * 30); now.z += (home.z + s.offZ - now.z) * Math.min(1, dt * 30)
        now.y += (home.y - now.y) * Math.min(1, dt * 10)
        s.phase = (s.phase + strideTurn(fast * dt, 0.8)) % (Math.PI * 2)
        figure?.stride(s.phase, Math.min(1, fast * 1.2), 0.8)
        // Whoever was hit from behind turns round to see who that was, and then back to what they were doing.
        const lx = s.at[0] - now.x, lz = s.at[1] - now.z, l = Math.hypot(lx, lz) || 1
        if (s.glance > 0 && (now.dx * lx + now.dz * lz) / l < 0.5) turn(now, lx / l, lz / l, dt * 3.2)
        else if (s.glance <= 0) turn(now, home.dx, home.dz, dt * 2.6)
      }
      const lx = s.at[0] - now.x, lz = s.at[1] - now.z, sees = s.glance > 0 ? Math.max(-1.1, Math.min(1.1, Math.atan2(lx * -now.dz + lz * now.dx, lx * now.dx + lz * now.dz))) : 0
      if (doing) {
        doing.look = (doing.look ?? 0) + (sees - (doing.look ?? 0)) * Math.min(1, dt * 6)
        doing.lean = (s.vx * now.dx + s.vz * now.dz) * 0.17; doing.bank = (s.vx * -now.dz + s.vz * now.dx) * 0.17
        doing.sink = Math.min(0.4, Math.hypot(s.vx, s.vz) * 0.22)
      }
      if (!s.back && s.glance <= 0 && s.since > 1.5 && Math.hypot(s.offX, s.offZ) < 0.004 && now.dx * home.dx + now.dz * home.dz > 0.9999 && Math.abs(doing?.look ?? 0) < 0.01) {
        Object.assign(now, home)
        Object.assign(s, { vx: 0, vz: 0, offX: 0, offZ: 0, stirred: false })
        figure?.stride(0, 0, 1)
        if (doing) Object.assign(doing, { lean: 0, bank: 0, sink: 0, look: 0 })
        stirred.delete(s)
      }
    }
  }
  return { all, stand, near, push, update, stirred }
}
