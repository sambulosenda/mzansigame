/** What the player's body is up to between pictures: how fast it really goes, how it leans, and what it holds. Changes every frame, so it lives outside React. */
import type { Doing } from '../city/skeleton'
import { lasts, moment, moved } from '../city/skeleton'
import { inHands } from '../physics/street'
import type { Loose, Thing } from '../physics/street'
import { rotate } from '../physics/solver'
import type { Quat, V3 } from '../physics/solver'
import { KINDS } from '../physics/things'
import { input, player } from '../store'

export const me = {
  /** Metres a second along x and z. */ vx: 0, vz: 0,
  /** Radians leaning forwards and to the right, against the wind or into a turn. */ lean: 0, bank: 0,
  /** Seconds left of finding their feet after a shove. */ reel: 0,
  /** Metres of water they stand in, and how hard it blows on them, from 0 to 1. */ deep: 0, blow: 0,
  /** Standing on top of something rather than on the ground. */ on: false,
  /** How every bone was turned when last drawn, for a fall to begin from. */ posed: null as Float32Array | null,
  /** The same, the way friends are told about it. */ moment: moment(),
}
/** How much the camera shakes, from 0 to 1. It dies down by itself. */
export const shake = { much: 0 }
export const jolt = (much: number) => { shake.much = Math.min(1, Math.max(shake.much, much)) }
/** Throws them off balance, in metres a second. */
export function shove(vx: number, vz: number, reel = 0.8) { me.vx += vx; me.vz += vz; me.reel = Math.max(me.reel, reel) }

type Stage = 'lift' | 'hold' | 'throw' | 'lower'
/** What is in the player's hands. */
export const hands: { thing: Thing | null; stage: Stage; t: number; act: NonNullable<Doing['act']> | null; /** What could be picked up now, for the button. */ near: Thing | null } = { thing: null, stage: 'hold', t: 0, act: null, near: null }
/** Seconds into each recording when the hand closes, and when it lets go. */
const CLOSES = 0.65, OPENS = 0.78, WINDUP = 0.4
const QUICK = 1.35

export const busy = () => !!hands.thing && (hands.stage === 'lift' || hands.stage === 'lower')
export function pickUp() {
  if (hands.thing || !hands.near) return
  Object.assign(hands, { thing: hands.near, near: null, stage: 'lift', t: 0 })
  hands.thing!.body.wake()
}
export function throwIt() { if (hands.thing && hands.stage === 'hold') Object.assign(hands, { stage: 'throw', t: WINDUP }) }
export function putDown() { if (hands.thing && hands.stage === 'hold') Object.assign(hands, { stage: 'lower', t: lasts('pickup') }) }
/** Lets go at once, when something else needs both hands. */
export function letGo() {
  const { thing } = hands
  if (thing) { const { body: b } = thing; b.held = false; b.wake(); b.vx = me.vx; b.vz = me.vz; b.vy = 0; thing.mine = 2 }
  Object.assign(hands, { thing: null, act: null })
}
/** How fast something leaves the hand: heavy things don't go far. */
export const throwSpeed = (mass: number) => Math.min(11.5, 13.5 / Math.sqrt(mass + 0.75))

/** The right hand, and the middle of what it holds, on a body that stands at rest. */
export const HAND = 9, PALM = [0.05, 0.79, 0.19]
const G: V3 = [0, 0, 0]

export function useHands(loose: Loose, dt: number, y: number) {
  const { thing } = hands
  loose.holding.thing = thing
  if (!thing) {
    // The arm finishes its swing after letting go.
    if (hands.act) { hands.act.at += dt * 1.1; hands.act.much = Math.min(hands.act.much, (lasts('throw') - hands.act.at) / 0.25); if (hands.act.much <= 0) hands.act = null }
    return
  }
  const { body: b, kind } = thing, turn = (Math.PI / 2 - player.facing) / 2, upright: Quat = [0, Math.sin(turn), 0, Math.cos(turn)], { palm } = KINDS[kind]
  let [hx, hy, hz] = inHands(kind, player.x, y, player.z, player.facing)
  if (palm && me.posed) { const [px, py, pz] = moved(me.posed, HAND, PALM); rotate(upright, px, py, pz, G); hx = player.x + G[0]; hy = y + G[1]; hz = player.z + G[2] }
  const carry = (k: number) => {
    b.held = true; b.asleep = false
    b.x += (hx - b.x) * k; b.y += (hy - b.y) * k; b.z += (hz - b.z) * k
    let dot = 0, l = 0
    for (let i = 0; i < 4; i++) dot += b.q[i] * upright[i]
    for (let i = 0; i < 4; i++) { b.q[i] += (upright[i] * (dot < 0 ? -1 : 1) - b.q[i]) * k; l += b.q[i] ** 2 }
    for (let i = 0; i < 4; i++) b.q[i] /= Math.sqrt(l)
    b.vx = me.vx; b.vz = me.vz; b.vy = b.ox = b.oy = b.oz = 0
  }
  thing.moved = true
  thing.mine = 2
  if (hands.stage === 'lift') {
    hands.t += dt * QUICK
    hands.act = { name: 'pickup', at: hands.t, much: Math.min(1, hands.t / 0.2, (lasts('pickup') - hands.t) / 0.25) }
    if (hands.t > CLOSES) carry(Math.min(1, dt * (4 + (hands.t - CLOSES) * 30)))
    if (hands.t > lasts('pickup') - 0.05) { hands.stage = 'hold'; hands.act = null }
  } else if (hands.stage === 'hold') carry(1)
  else if (hands.stage === 'lower') {
    hands.t -= dt * QUICK
    hands.act = { name: 'pickup', at: hands.t, much: Math.min(1, (lasts('pickup') - hands.t) / 0.25) }
    // Down to the ground as the back bends.
    const k = Math.min(1, Math.max(0, (hands.t - CLOSES) / (lasts('pickup') - CLOSES)))
    carry(1)
    if (!palm) b.y = y + 0.2 + (hy - y - 0.2) * k * k * (3 - 2 * k)
    if (hands.t <= CLOSES) { letGo(); b.vx = b.vz = 0 }
  } else {
    hands.t += dt * 1.1
    if (palm) hands.act = { name: 'throw', at: hands.t, much: Math.min(1, (hands.t - WINDUP) / 0.08), arms: true }
    carry(1)
    // Bigger things are heaved from the chest with both hands: down and back a little, then out.
    if (!palm) { const k = Math.min(1, (hands.t - WINDUP) / (OPENS - WINDUP)), out = 0.3 * k * k - 0.1 * Math.sin(k * Math.PI); b.x += Math.sin(player.facing) * out; b.z -= Math.cos(player.facing) * out; b.y += 0.3 * k * k - 0.12 * Math.sin(k * Math.PI) }
    if (hands.t >= OPENS) {
      const v = throwSpeed(b.mass), up = Math.min(1.1, Math.max(-0.2, 0.42 - input.pitch * 0.75)), flat = v * Math.cos(up)
      letGo()
      b.vx = me.vx * 0.8 + Math.sin(input.yaw) * flat; b.vz = me.vz * 0.8 - Math.cos(input.yaw) * flat; b.vy = v * Math.sin(up)
      // It leaves the hand turning over.
      b.ox = -Math.cos(input.yaw) * 4; b.oz = -Math.sin(input.yaw) * 4; b.oy = 0.8
      b.pass = 0.6
      thing.mine = 6
      if (palm) hands.act = { name: 'throw', at: OPENS, much: 1, arms: true }
    }
  }
}
