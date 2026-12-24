/** The other players on a shared street, and its clock. */
import { boundsOf } from '../player/bounds'
import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DynamicDrawUsage, Matrix4, Vector2 } from 'three'
import type { Group, InstancedMesh, Texture } from 'three'
import type { Assets } from '../city/assets'
import type { City } from '../city/data'
import { strideTurn } from '../city/gait'
import { personGeometry } from '../city/loft'
import { cityMaterial } from '../city/materials'
import { Patches, place } from '../city/moving'
import { PAVEMENT, ROAD } from '../city/streets'
import type { Spot } from '../life/places'
import { useLife } from '../life/store'
import { dressed } from '../life/things'
import { distance, nearestOnSegment } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { STRIDE, daytime, player } from '../store'
import { AREAS, PHRASES, REACH, WAVE, nameOf, timeOn } from './protocol'
import type { Person } from './protocol'
import { cartWay, shared, taxiWay, useFriends } from './shared'

type Props = { city: City; assets: Assets; street: { value: Texture | null }; /** Where the taxi to the other part of the city stands. */ rank: Spot; /** Where to stand to work at the coffee cart, in the part that has one. */ cart?: Spot }
/** This part of the city, as the server numbers it. */
const here = () => AREAS.indexOf(useLife.getState().area)

export function Friends(props: Props) {
  const people = useFriends((s) => s.people), slot = useFriends((s) => s.slot), on = useFriends((s) => s.phase === 'on' || s.phase === 'lost')
  const area = useLife((s) => AREAS.indexOf(s.area))
  if (!on) return null
  return <><Clock {...props} /><Sign {...props} spot={props.rank} seen={(s) => !s.near} />{props.cart && <Sign {...props} spot={props.cart} seen={(s) => !s.byCart} />}{people.filter((p) => p.area === area || p.slot === slot).map((p) => (p.slot === slot ? <Me key="me" person={p} /> : <Friend key={p.slot} person={p} {...props} />))}</>
}

/** Metres kept between two people, and how fast they shuffle apart. */
const APART = 0.62, SHUFFLE = 1.4
/** Keeps an arrow and its metres up to date. */
function point(way: typeof taxiWay, { at }: Spot) {
  way.bearing = Math.atan2(at[0] - player.x, player.z - at[1])
  return (way.gap = distance(at, [player.x, player.z]))
}
/** Works out the moment being shown, before anything moves. */
function Clock({ city, rank, cart }: Props) {
  useFrame((_, raw) => {
    const { motion } = shared
    shared.now = motion?.at(performance.now()) ?? null
    if (!shared.now) return
    shared.seconds = shared.now.ms / 1000
    Object.assign(daytime, timeOn(shared.now.ms))
    // Friends don't stand inside each other: everyone moves themselves out of the way.
    const { slot, near, byCart } = useFriends.getState(), area = here(), gap = point(taxiWay, rank), far = cart ? point(cartWay, cart) : Infinity
    if (gap < REACH !== near || far < REACH !== byCart) useFriends.setState({ near: gap < REACH, byCart: far < REACH })
    for (const w of shared.now.walkers) {
      const dx = player.x - w.x, dz = player.z - w.z, gap = Math.hypot(dx, dz)
      if (w.slot === slot || w.area !== area || gap >= APART) continue
      const by = Math.min(APART - gap, SHUFFLE * Math.min(raw, 0.05)), [ux, uz] = gap > 0.01 ? [dx / gap, dz / gap] : [Math.cos(slot), Math.sin(slot)]
      ;[player.x, player.z] = boundsOf(city).step(player.x, player.z, ux * by, uz * by)
    }
  }, -3)
  return null
}

/** The name over the taxi's sign or the coffee cart, until the player is there. */
function Sign({ city, spot: { at, label }, seen }: Props & { spot: Spot; seen: (s: ReturnType<typeof useFriends.getState>) => boolean }) {
  const working = useLife((s) => s.panel === 'coffee')
  return !useFriends(seen) || working ? null : <Html position={[at[0], city.ground.heightAt(...at) + 2.9, at[1]]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}><p className="rounded bg-ink/80 px-2 py-0.5 text-sm font-semibold whitespace-nowrap text-white">{label}</p></Html>
}

const WAVING = 2.4
/** Raises the arm, moves the hand, and lowers it again. Starts when the last thing they said was a wave. */
function useWave(slot: number, arm: Vector2) {
  const said = useFriends((s) => s.said[slot]), left = useRef(0)
  useEffect(() => { if (said?.what === WAVE) left.current = left.current > 0.4 ? WAVING - 0.3 : WAVING }, [said])
  useEffect(() => () => { arm.set(0, 0) }, [arm])
  // By the clock rather than the frame, so a slow phone doesn't wave in slow motion.
  return (raw: number) => {
    left.current = Math.max(0, left.current - raw)
    const t = WAVING - left.current
    arm.set(left.current ? Math.min(1, t / 0.3, left.current / 0.35) : 0, Math.sin(t * 11))
  }
}

/** The player's own wave and words. Their body is drawn with the one-player game's. */
function Me({ person }: { person: Person }) {
  const ref = useRef<Group>(null), wave = useWave(person.slot, STRIDE.wave.value)
  useFrame((_, raw) => { wave(raw); ref.current?.position.set(player.x, player.y + player.step + 2.4, player.z) })
  return <group ref={ref}><Words slot={person.slot} /></group>
}

function Friend({ city, assets, street, person }: Props & { person: Person }) {
  const ref = useRef<InstancedMesh>(null), tag = useRef<Group>(null)
  const { stride, material, m, at } = useMemo(() => {
    const stride = { phase: { value: 0 }, swing: { value: 0 }, speed: { value: 0 }, wave: { value: new Vector2() } }
    return { stride, material: cityMaterial(assets.surfaces, street, {}, stride), m: new Matrix4(), at: { x: NaN, z: 0, up: PAVEMENT, wait: 0, aim: PAVEMENT } }
  }, [assets, street])
  const { outfit, self } = person, look = JSON.stringify([outfit, self])
  const geometry = useMemo(() => personGeometry('player', true, dressed(outfit, self)), [look])
  useEffect(() => () => material.dispose(), [material])
  useEffect(() => () => geometry.dispose(), [geometry])
  const wave = useWave(person.slot, stride.wave.value)
  useFrame((_, raw) => {
    const w = shared.now?.walkers.find((o) => o.slot === person.slot && o.area === here()), mesh = ref.current, dt = Math.min(raw, 0.05)
    if (!mesh || !tag.current) return
    mesh.visible = tag.current.visible = !!w
    if (!w) return
    // Feet turn over by the ground really covered, so they never skate.
    const step = Math.hypot(w.x - at.x, w.z - at.z), moving = step < 3 ? step : 0
    stride.speed.value += (w.speed - stride.speed.value) * Math.min(1, dt * 10)
    stride.phase.value = (stride.phase.value + strideTurn(moving, stride.speed.value)) % (Math.PI * 2)
    stride.swing.value += (Math.min(1, w.speed) - stride.swing.value) * Math.min(1, dt * 12)
    wave(raw)
    at.x = w.x
    at.z = w.z
    const indoors = !!city.venue?.holds(w.x, w.z), ground = city.ground.heightAt(w.x, w.z)
    if ((at.wait -= dt) < 0) { at.wait = 0.15; at.aim = onRoad(city, [w.x, w.z]) ? ROAD : PAVEMENT }
    at.up += ((indoors ? city.venue!.floor - ground : at.aim) - at.up) * Math.min(1, dt * 14)
    mesh.setMatrixAt(0, place(m, w.x, ground + at.up, w.z, Math.sin(w.facing), -Math.cos(w.facing)))
    mesh.instanceMatrix.needsUpdate = true
    tag.current.position.set(w.x, ground + at.up + 2.32, w.z)
  })
  return (
    <>
      <instancedMesh ref={ref} args={[undefined, material, 1]} geometry={geometry} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage} />
      <Patches of={ref} count={1} size={[1, 0.9]} />
      <group ref={tag}>
        <Html center zIndexRange={[900, 0]} style={{ pointerEvents: 'none' }}>
          <p className={`rounded px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap text-white ${person.away ? 'bg-ink/50' : 'bg-ink/80'}`}>{nameOf(person.nick)}{person.away && ' (reconnecting)'}</p>
        </Html>
        <group position-y={0.34}><Words slot={person.slot} /></group>
      </group>
    </>
  )
}

const onRoad = (city: City, p: Pt) => city.streets.some((s) => s.kind !== 'foot' && s.line.some((q, i) => i > 0 && distance(p, nearestOnSegment(p, s.line[i - 1], q)) < s.width / 2))

function Words({ slot }: { slot: number }) {
  const said = useFriends((s) => s.said[slot])
  if (!said || said.what === WAVE || !PHRASES[said.what]) return null
  return <Html key={said.id} center zIndexRange={[1900, 1000]} style={{ pointerEvents: 'none' }}><p className="words rounded-2xl bg-white px-3.5 py-1.5 font-semibold whitespace-nowrap text-ink shadow-md">{PHRASES[said.what]}</p></Html>
}
