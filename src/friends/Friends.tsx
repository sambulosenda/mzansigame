/** The other players on a shared street, and its clock. */
import { boundsOf } from '../player/bounds'
import { jump } from '../player/jump'
import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DynamicDrawUsage, Matrix4 } from 'three'
import type { Group, InstancedMesh, Material } from 'three'
import type { City } from '../city/data'
import { moved } from '../city/skeleton'
import { facingTurn } from '../physics/ragdoll'
import { rotate } from '../physics/solver'
import type { V3 } from '../physics/solver'
import { inHands, looseIn } from '../physics/street'
import { KINDS } from '../physics/things'
import { HAND, PALM, me } from '../player/me'
import { play } from '../sound/mixer'
import { strideTurn } from '../city/gait'
import { personGeometry } from '../city/loft'
import { Patches, place } from '../city/moving'
import { Figure, manned } from '../city/poses'
import { PAVEMENT, ROAD } from '../city/streets'
import type { Spot } from '../life/places'
import { aboard, useLife } from '../life/store'
import { dressed } from '../life/things'
import { distance, nearestOnSegment } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { STRIDE, daytime, player } from '../store'
import { AREAS, PHRASES, REACH, WAVE, nameOf, timeOn } from './protocol'
import type { Person } from './protocol'
import { shared, taxiWay, useFriends, workWay } from './shared'
import type { Work } from './shared'

type Props = { city: City; /** What people are drawn with. */ material: Material; /** Where the taxi to the other part of the city stands. */ rank: Spot; /** Where to stand to start work, in the part that has any. */ work?: Record<Work, Spot> }
/** This part of the city, as the server numbers it. */
const here = () => AREAS.indexOf(useLife.getState().area)

export function Friends(props: Props) {
  const people = useFriends((s) => s.people), slot = useFriends((s) => s.slot), on = useFriends((s) => s.phase === 'on' || s.phase === 'lost')
  const area = useLife((s) => AREAS.indexOf(s.area))
  if (!on) return null
  return <><Clock {...props} /><Sign {...props} spot={props.rank} seen={(s) => !s.near} />{props.work && WORK.map((w) => <Sign key={w} {...props} spot={props.work![w]} seen={(s) => s.by !== w} />)}{people.filter((p) => p.area === area || p.slot === slot).map((p) => (p.slot === slot ? <Me key="me" person={p} /> : <Friend key={p.slot} person={p} {...props} />))}</>
}

const WORK: Work[] = ['cart', 'stall', 'crew']
/** Metres kept between two people, and how fast they shuffle apart. */
const APART = 0.62, SHUFFLE = 1.4
/** Keeps an arrow and its metres up to date. */
function point(way: typeof taxiWay, { at }: Spot) {
  way.bearing = Math.atan2(at[0] - player.x, player.z - at[1])
  return (way.gap = distance(at, [player.x, player.z]))
}
/** Works out the moment being shown, before anything moves. */
function Clock({ city, rank, work }: Props) {
  useFrame((_, raw) => {
    const { motion } = shared
    shared.now = motion?.at(performance.now()) ?? null
    if (!shared.now) return
    shared.seconds = shared.now.ms / 1000
    Object.assign(daytime, timeOn(shared.now.ms))
    // Friends don't stand inside each other: everyone moves themselves out of the way.
    const { slot, near, by } = useFriends.getState(), area = here(), gap = point(taxiWay, rank), at = (work && WORK.filter((w) => point(workWay[w], work[w]) < REACH)[0]) ?? null
    if (gap < REACH !== near || at !== by) useFriends.setState({ near: gap < REACH, by: at })
    if (!aboard()) for (const w of shared.now.walkers) {
      const dx = player.x - w.x, dz = player.z - w.z, gap = Math.hypot(dx, dz)
      if (w.slot === slot || w.area !== area || gap >= APART) continue
      const by = Math.min(APART - gap, SHUFFLE * Math.min(raw, 0.05)), [ux, uz] = gap > 0.01 ? [dx / gap, dz / gap] : [Math.cos(slot), Math.sin(slot)]
      ;[player.x, player.z] = boundsOf(city).step(player.x, player.z, ux * by, uz * by, player.y + player.step + jump.up, me.on || jump.stage === 'air')
    }
  }, -3)
  return null
}

/** The name over the taxi's sign or a place to work, until the player is there. Hidden from inside a taxi. */
function Sign({ city, spot: { at, label }, seen }: Props & { spot: Spot; seen: (s: ReturnType<typeof useFriends.getState>) => boolean }) {
  const busy = useLife((s) => !!s.panel || aboard(s))
  return !useFriends(seen) || busy ? null : <Html position={[at[0], city.ground.heightAt(...at) + 2.9, at[1]]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}><p className="rounded bg-ink/80 px-2 py-0.5 text-sm font-semibold whitespace-nowrap text-white">{label}</p></Html>
}

const WAVING = 2.4
/** Says whether to be waving. Starts when the last thing they said was a wave. */
export function useWave(slot: number) {
  const said = useFriends((s) => s.said[slot]), left = useRef(0)
  useEffect(() => { if (said?.what === WAVE) left.current = left.current > 0.4 ? WAVING - 0.3 : WAVING }, [said])
  // By the clock rather than the frame, so a slow phone doesn't wave in slow motion.
  return (raw: number) => (left.current = Math.max(0, left.current - raw)) > 0.3
}

/** The player's own wave and words. Their body is drawn with the one-player game's. */
function Me({ person }: { person: Person }) {
  const ref = useRef<Group>(null), wave = useWave(person.slot)
  useEffect(() => () => { STRIDE.wave.value = false }, [])
  useFrame((_, raw) => { STRIDE.wave.value = wave(raw); ref.current?.position.set(player.x, player.y + player.step + 2.4, player.z) }, -0.7)
  return <group ref={ref}><Words slot={person.slot} /></group>
}

const AT_WORK = { cart: 'serve', stall: 'talk2', taxi: 'talk1' } as const
/** Between stops, whoever works in a taxi is in it. */
const inTaxi = (slot: number) => !!useFriends.getState().rounds.find((r) => r.crew.some((c) => c.slot === slot))?.trip?.moving

function Friend({ city, material, person }: Props & { person: Person }) {
  const ref = useRef<InstancedMesh>(null), tag = useRef<Group>(null)
  const { figure, m, at } = useMemo(() => ({ figure: new Figure(person.slot * 5 + 1, 'wait0'), m: new Matrix4(), at: { x: NaN, z: 0, up: PAVEMENT, wait: 0, aim: PAVEMENT, down: false } }), [person.slot])
  const { outfit, self } = person, look = JSON.stringify([outfit, self])
  const { geometry, gait } = useMemo(() => manned(personGeometry('player', true, dressed(outfit, self)), 1), [look])
  useEffect(() => () => geometry.dispose(), [geometry])
  const wave = useWave(person.slot)
  useFrame((_, raw) => {
    // Whoever is in the taxi isn't on the pavement. Those who rode along with the player get out when the player does.
    const inside = person.aboard || (person.job === 'taxi' && inTaxi(person.slot)) || useLife.getState().far?.mates?.some((p) => p.slot === person.slot)
    const w = inside ? undefined : shared.now?.walkers.find((o) => o.slot === person.slot && o.area === here()), mesh = ref.current, dt = Math.min(raw, 0.05)
    if (!mesh || !tag.current) return
    mesh.visible = tag.current.visible = !!w
    if (!w) return
    // Feet turn over by the ground really covered, so they never skate.
    const step = Math.hypot(w.x - at.x, w.z - at.z), moving = step < 3 ? step : 0
    const { doing } = figure, speed = doing.speed + (w.speed - doing.speed) * Math.min(1, dt * 10)
    figure.stride((doing.phase + strideTurn(moving, speed)) % (Math.PI * 2), doing.swing + (Math.min(1, w.speed) - doing.swing) * Math.min(1, dt * 8), speed)
    figure.rest(person.job ? AT_WORK[person.job] : 'wait0')
    // Falls and busy hands come as they were on their own screen, and are laid over the walking.
    const shown = shared.bodies.at(person.slot, performance.now()), slack = shown?.slack ?? 0, thing = looseIn(city).things.find((t) => t.told?.held && t.told.by === person.slot)
    doing.limp = shown?.moment; doing.slack = slack
    if (thing && !shown) figure.hands('carry')
    else figure.hands(wave(raw) ? 'wave' : undefined, true)
    figure.draw(gait, 0)
    if (shown?.falling && !at.down) play('thud', { at: { x: shown.x, y: shown.y + 0.8, z: shown.z }, near: 6, gain: 0.5 })
    at.down = !!shown?.falling
    at.x = w.x
    at.z = w.z
    const indoors = city.indoors(w.x, w.z), ground = city.ground.heightAt(w.x, w.z)
    if ((at.wait -= dt) < 0) { at.wait = 0.15; at.aim = onRoad(city, [w.x, w.z]) ? ROAD : PAVEMENT }
    at.up += ((indoors ? indoors.floor - ground : at.aim) - at.up) * Math.min(1, dt * 14)
    const y = ground + at.up, facing = slack > 0.5 ? shown!.facing : w.facing, sx = w.x + ((shown?.x ?? w.x) - w.x) * slack, sy = y + ((shown?.y ?? y) - y) * slack, sz = w.z + ((shown?.z ?? w.z) - w.z) * slack
    mesh.setMatrixAt(0, place(m, sx, sy, sz, Math.sin(facing), -Math.cos(facing)))
    if (thing && !shown) {
      // What they carry goes with their hands, not with what was last heard of it.
      const { body, kind } = thing, turn = facingTurn(w.facing)
      let [hx, hy, hz] = inHands(kind, w.x, y, w.z, w.facing)
      if (KINDS[kind].palm) { rotate(turn, ...moved(figure.posed, HAND, PALM), G); hx = w.x + G[0]; hy = y + G[1]; hz = w.z + G[2] }
      body.x = hx; body.y = hy; body.z = hz
      body.q.splice(0, 4, ...turn)
    }
    mesh.instanceMatrix.needsUpdate = true
    tag.current.position.set(sx, sy + 2.32 - (shown?.falling ? 0.9 * slack : 0), sz)
  }, -0.5)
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

const G: V3 = [0, 0, 0]
const onRoad = (city: City, p: Pt) => city.streets.some((s) => s.kind !== 'foot' && s.line.some((q, i) => i > 0 && distance(p, nearestOnSegment(p, s.line[i - 1], q)) < s.width / 2))

export function Words({ slot }: { slot: number }) {
  const said = useFriends((s) => s.said[slot])
  const text = said?.text ?? PHRASES[said?.what]
  if (!said || !text) return null
  return <Html key={said.id} center zIndexRange={[1900, 1000]} style={{ pointerEvents: 'none' }}><p className="words rounded-2xl bg-white px-3.5 py-1.5 font-semibold whitespace-nowrap text-ink shadow-md">{text}</p></Html>
}
