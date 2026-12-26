/** The part of the day in the life that goes on while the player is on the mountain: its clock, the bench at sunset, the edges and the sounds. */
import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { Vector3 } from 'three'
import type { City } from '../city/data'
import { WIND } from '../city/daylight'
import { PAVEMENT } from '../city/streets'
import { farTaxi } from '../life/FarTaxi'
import { LAST_DOWN, SUNSET } from '../life/peak'
import { REACH } from '../life/places'
import { clock as told } from '../life/rules'
import { aboard, did, rideCar, save, say, stand, tick, useLife } from '../life/store'
import { RATE, usable } from '../life/World'
import { distance } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { isReady, listen, muffle, play, prepare, running } from '../sound/mixer'
import type { Voice } from '../sound/mixer'
import type { SoundName } from '../sound/synth'
import { STRIDE, daytime, input, player, useGame, view } from '../store'
import { cableway } from './Cableway'
import type { PeakSpots } from './spots'

/** How many times faster the clock runs on the bench. */
const FASTER = 12
/** The path to Maclear's Beacon, where it leaves the part people can walk. */
const ON: Pt[] = [[-1191, 3999], [-1271, 4060], [-1190, 4040]]
export const upHere = () => player.z > 3400

export function Day({ spots, goal }: { spots: PeakSpots; goal: () => string | null }) {
  const c = useRef({ wait: 0, saved: 0, edge: -99, light: false, warned: false })
  useFrame(({ clock }, raw) => {
    const now = c.current
    if ((now.wait += Math.min(raw, 0.2)) < 0.2) return
    const dt = now.wait
    now.wait = 0
    const { resting } = useLife.getState()
    tick(dt * RATE * (resting ? FASTER : 1), STRIDE.speed.value > 3)
    if ((now.saved += dt) > 5) { now.saved = 0; save() }
    const s = useLife.getState()
    if (!s.life || s.journey || s.far) return
    daytime.day = (s.life.week - 1) * 7 + s.life.day
    daytime.minutes = s.life.time
    const { time } = s.life, here: Pt = [player.x, player.z], up = upHere()
    if (s.car) return
    if (up && time > SUNSET.from + 20 && time < SUNSET.to) did('live:peak')
    // The sun is down: time for the last car.
    if (resting) { if (time < SUNSET.to) now.light = true; else if (now.light) { now.light = false; stand(); say(`The sun is down. The last car leaves at ${told(LAST_DOWN)}.`) } else if (time > LAST_DOWN - 8) stand() }
    if (up && !now.warned && time > LAST_DOWN - 15) { now.warned = true; say(`The last car down leaves at ${told(LAST_DOWN)}!`) }
    if (time < LAST_DOWN - 20) now.warned = false
    if (up && time >= LAST_DOWN) { say('The guide walks you to the last car.'); return rideCar('down') }
    let near = null as (typeof spots.spots)[number]['id'] | null, gap = REACH
    if (!resting) for (const p of spots.spots) if (usable(p)) { const d = distance(here, p.at); if (d < gap && d < (p.reach ?? REACH)) { gap = d; near = p.id } }
    const aim = goal() as typeof near
    if (near !== s.near || aim !== s.aim) useLife.setState({ near, aim })
    if (player.moved && clock.elapsedTime - now.edge > 14 && ON.some((p) => distance(p, here) < 7)) { now.edge = clock.elapsedTime; say('That way is Maclear’s Beacon, 45 minutes on foot. Another day.') }
  })
  return null
}

/** Sitting at the edge: the player's own eyes, looking wherever they turn. */
export function Rest({ city, bench }: { city: City; bench: PeakSpots['bench'] }) {
  const resting = useLife((s) => s.resting)
  useEffect(() => {
    if (!resting) return
    const { at, face } = bench, eye = new Vector3(at[0] + face[0] * 0.12, city.ground.heightAt(...at) + PAVEMENT + 1.17, at[1] + face[1] * 0.12), aim = new Vector3()
    input.yaw = Math.atan2(face[0], -face[1])
    input.pitch = 0.06
    useGame.getState().set({ hidden: true })
    view.hold = (camera) => { const k = Math.cos(input.pitch); camera.position.copy(eye); camera.lookAt(aim.set(Math.sin(input.yaw) * k, -Math.sin(input.pitch), -Math.cos(input.yaw) * k).add(eye)) }
    return () => { if (!useLife.getState().car) { view.hold = null; useGame.getState().set({ hidden: false }) } }
  }, [resting, city, bench])
  return null
}

/** Mostly wind and the player's own feet. The cable hums inside the car. */
export function PeakSound() {
  const voices = useRef(new Map<string, Voice>()), t = useRef({ next: 0, foot: 0 })
  useEffect(() => {
    const all = voices.current, making = setInterval(() => { if (!prepare()) clearInterval(making) }, 80)
    const stop = useLife.subscribe((s, was) => { if (s.life && was.life && s.life.cash < was.life.cash) play('pay', { gain: 0.5, indoors: true }); if (aboard(s) !== aboard(was)) play('slide', { gain: 0.7, indoors: true }) })
    return () => { clearInterval(making); stop(); all.forEach((v) => v.stop()); all.clear() }
  }, [])
  useFrame((_, raw) => {
    const d = running(), c = t.current, all = voices.current
    if (!d) return
    const foot = Math.floor(STRIDE.phase.value / Math.PI)
    if (foot !== c.foot) { c.foot = foot; if (STRIDE.swing.value > 0.2) play((['step0', 'step1', 'step2', 'step3'] as const)[(foot * 7 + (foot >> 2)) & 3], { gain: 0.36 + 0.2 * STRIDE.swing.value, rate: 0.84 + Math.random() * 0.12 }) }
    if ((c.next -= Math.min(raw, 0.2)) > 0) return
    c.next = 0.1
    const { started } = useGame.getState(), { far, car } = useLife.getState(), blow = WIND.strength.value
    listen(d, { x: player.x, y: player.y + 1.7, z: player.z }, input.yaw)
    muffle(d, !started ? 0 : far ? 0.6 : car ? 0.75 : 1)
    if (!started) { all.forEach((v) => v.stop()); all.clear(); return }
    const keep = (id: string, name: SoundName, gain: number, more: Parameters<typeof play>[1] = {}) => {
      let v = all.get(id)
      if (!v && gain > 0.01 && isReady(name)) { v = play(name, { ...more, loop: true, gain: 0 }) ?? undefined; if (v) all.set(id, v) }
      v?.gain(gain, 0.4)
      return v
    }
    const by = { x: farTaxi.x, y: player.y + 0.8, z: farTaxi.z }, engine = keep('far', 'engine', far ? 0.7 : 0, { at: by, near: 5, fade: 1.5, rate: 0.8 })
    engine?.rate(0.8 + farTaxi.speed * 0.085); engine?.move(by)
    keep('wind', 'wind', (upHere() || car ? 0.42 : 0.2) + 0.7 * blow * blow)?.rate(0.85 + 0.35 * blow)
    keep('cable', 'hum', car ? (cableway.moving ? 0.55 : 0.12) : 0)?.rate(1.3)
  })
  return null
}
