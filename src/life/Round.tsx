/** A round as the gaatjie in the 3D world: the people at the stops, who gets in and out, and the camera at the door. */
import { Html } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Color, DynamicDrawUsage, Matrix4 } from 'three'
import type { InstancedMesh, Material } from 'three'
import { seeded } from '../city/buildings'
import type { City } from '../city/data'
import { strideTurn } from '../city/gait'
import { DOORWAY, TAXI_FLOOR, TAXI_SEATS } from '../city/cab'
import { WALKERS, personGeometry } from '../city/loft'
import { Patches, place } from '../city/moving'
import { Figure, manned, waits } from '../city/poses'
import { DROP, seatedGeometry } from '../city/seated'
import { PAVEMENT, ROAD } from '../city/streets'
import type { Pt } from '../shared/geometry'
import { boundsOf } from '../player/bounds'
import { player, useGame, view } from '../store'
import { beside, seated as countSeated } from './gaatjie'
import { stopAt } from './places'
import type { Places } from './places'
import { useFriends } from '../friends/shared'
import { boarded, crowd, tripOf, useLife } from './store'
import { cab } from './Kombi'
import { hull } from './taxis'

const SHIRTS = ['#d9483b', '#f0b429', '#2f8f83', '#4a6fb5', '#f3efe6', '#7a4fa3', '#e07a9b', '#3b3f46']
const KINDS = WALKERS, EACH = 7, GONE = 0.0001
/** The middle of the doorway, measured along the taxi from the stop. */
const DOOR = (DOORWAY.front + DOORWAY.back) / 2

/** Distances at a stop: `along` the road from where the taxi stands, and `out` from its lane towards the wall. */
function stopFrame(city: City, places: Places, stop: number) {
  const { path, stops } = places.loop, { d } = stops[stop], a = path.sample(d)
  let wall = 2.6
  while (wall < 9 && !city.collider.solidAt(a.x + a.dz * wall, 0, a.z - a.dx * wall)) wall += 0.1
  const kerb = Math.min(wall - 0.5, Math.max(2.4, Math.hypot(stops[stop].wait[0] - a.x, stops[stop].wait[1] - a.z)))
  return {
    wall, kerb, way: [a.dx, a.dz] as Pt,
    /** Follows the street, for walking away. */
    along: (f: number, out: number): Pt => { const p = path.sample(d + f); return [p.x + p.dz * out, p.z - p.dx * out] },
    at: (f: number, out: number): Pt => [a.x + a.dx * f + a.dz * out, a.z + a.dz * f - a.dx * out],
  }
}
type StopFrame = ReturnType<typeof stopFrame>

type Rider = {
  figure: Figure
  state: 'none' | 'stand' | 'in' | 'away'
  x: number; z: number; dx: number; dz: number; up: number
  /** Where to walk, one corner at a time, after waiting `hold` seconds. */
  path: Pt[]; hold: number
  pace: number; speed: number; swing: number; phase: number; size: number
  group: number; people: number; out: (x: number, z: number) => number
}

export function Round({ city, places, crowd: people }: { city: City; places: Places; crowd: Material }) {
  return (
    <>
      <Riders city={city} places={places} material={people} />
      <Seated material={people} />
      <Shot city={city} places={places} />
      <Shout city={city} />
    </>
  )
}

function Riders({ city, places, material }: { city: City; places: Places; material: Material }) {
  const meshes = useRef<(InstancedMesh | null)[]>([])
  const kit = useMemo(() => {
    const r = seeded(41, 9)
    const shapes = KINDS.map((kind) => manned(personGeometry(kind), EACH))
    const riders = Array.from({ length: KINDS.length * EACH }, (_, i): Rider => ({
      figure: new Figure(i * 3, waits(i)), state: 'none', x: 0, z: 0, dx: 1, dz: 0, up: 0, path: [], hold: 0, pace: 1.35 + r() * 0.35, speed: 0, swing: 0, phase: r() * 6, size: (i % 2 ? 0.92 : 0.98) + r() * 0.08, group: 0, people: 0, out: () => 9,
    }))
    const frames = places.loop.stops.map((_, i) => stopFrame(city, places, i))
    return { shapes, riders, frames, m: new Matrix4(), next: 0, groups: 0, patience: 0, stop: stopAt(0) }
  }, [city, places])
  useEffect(() => () => kit.shapes.forEach((s) => s.geometry.dispose()), [kit])

  useEffect(() => {
    const { riders, frames } = kit
    /** Kinds take turns, and whoever is furthest gone is used again first. */
    const spare = () => {
      for (let n = 0; n < riders.length; n++) { const w = riders[(kit.next = (kit.next + 1) % riders.length)]; if (w.state === 'none') return w }
      return riders[(kit.next = (kit.next + 1) % riders.length)]
    }
    /** Where the last groups were put. */
    const here = () => frames[kit.stop]
    /** Metres out from the taxi's lane, so people know when they are on the road, the pavement or the step. */
    const outOf = (f: StopFrame) => { const [x0, z0] = f.at(0, 0); return (x: number, z: number) => (x - x0) * f.way[1] - (z - z0) * f.way[0] }
    const walkOff = (w: Rider, f: StopFrame, i: number) => {
      const out = f.kerb + 0.15 + (i % 2) * 0.5, back = i % 3 !== 2
      w.path = [f.at(DOOR + (back ? -1 : 1) * 1.6, Math.min(f.wall - 0.45, out)), ...[8, 18, 30, 45].map((k) => boundsOf(city).free(...f.along((back ? -1 : 1) * k, Math.min(f.wall - 0.45, out))))]
      w.state = 'away'
    }
    crowd.stand = (stop, groups) => {
      const f = frames[stop]
      // Anyone still standing at an earlier stop is long out of sight or walks on.
      riders.forEach((w, i) => { if (w.state === 'stand') { if (Math.hypot(w.x - player.x, w.z - player.z) > 60) w.state = 'none'; else walkOff(w, here(), i) } else if (w.state === 'in') w.state = 'none' })
      kit.stop = stop
      groups.forEach((people, g) => {
        const id = ++kit.groups, base = [-2.1, -3.6, 1.7, -5.1, -6.6][g] ?? -8
        for (let i = 0; i < people; i++) {
          const w = spare(), out = Math.min(f.wall - 0.45, f.kerb + (i % 2) * 0.55 + (g % 2) * 0.2)
          const [x, z] = boundsOf(city).free(...f.at(base - i * 0.5, out)), [tx, tz] = f.at(DOOR, 0.9), gap = Math.hypot(tx - x, tz - z)
          Object.assign(w, { state: 'stand', x, z, dx: (tx - x) / gap, dz: (tz - z) / gap, path: [], hold: 0, speed: 0, swing: 0, up: PAVEMENT, group: id, people, out: outOf(f) })
        }
      })
    }
    crowd.come = (groups) => {
      const f = here()
      let n = 0
      kit.patience = 9
      for (const people of groups) {
        const first = riders.find((w) => w.state === 'stand' && w.people === people)
        if (first) for (const w of riders.filter((w) => w.group === first.group && w.state === 'stand')) {
          Object.assign(w, { state: 'in', hold: 0.25 + n++ * 0.45, path: [f.at(DOOR + 0.05, 1.75), f.at(DOOR, 0.45)] })
        }
      }
    }
    crowd.out = (people) => {
      const f = here()
      for (let i = 0; i < people; i++) {
        const w = spare(), [x, z] = f.at(DOOR, 0.6)
        Object.assign(w, { x, z, dx: f.way[1], dz: -f.way[0], hold: 0.7 + i * 0.6, speed: 0, swing: 0, up: TAXI_FLOOR, group: 0, people: 0, out: outOf(f) })
        walkOff(w, f, i)
        w.path.unshift(f.at(DOOR, 1.7))
      }
    }
    crowd.leave = (people) => {
      const f = here(), first = riders.find((w) => w.state === 'stand' && w.people === people)
      if (first) riders.filter((w) => w.group === first.group && w.state === 'stand').forEach((w, i) => { w.hold = i * 0.4; walkOff(w, f, i) })
    }
    return () => { crowd.stand = crowd.come = crowd.out = crowd.leave = () => {} }
  }, [kit, city])

  useEffect(() => {
    meshes.current.forEach((mesh, k) => {
      for (let i = 0; i < EACH; i++) mesh?.setColorAt(i, new Color(SHIRTS[(i * 3 + k * 2) % SHIRTS.length]))
      if (mesh?.instanceColor) mesh.instanceColor.needsUpdate = true
    })
  }, [])

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05), { riders, shapes, m } = kit
    const { life, boarding } = useLife.getState(), playing = !!life || useFriends.getState().phase !== 'off'
    let coming = false, busy = false
    const last = KINDS.map(() => 0)
    riders.forEach((w, i) => {
      if (!playing) w.state = 'none'
      const kind = i % KINDS.length, slot = Math.floor(i / KINDS.length), mesh = meshes.current[kind]
      if (!mesh) return
      if (w.state !== 'none') busy = true
      if (w.state === 'in') coming = true
      if (w.hold > 0) w.hold -= dt
      const goal = w.hold > 0 ? undefined : w.path[0]
      let aim = 0
      if (goal) {
        const gx = goal[0] - w.x, gz = goal[1] - w.z, gap = Math.hypot(gx, gz), k = Math.min(1, dt * 9)
        aim = w.pace
        if (gap < 0.22) {
          w.path.shift()
          if (!w.path.length) w.state = 'none'
        } else {
          const tx = w.dx + (gx / gap - w.dx) * k, tz = w.dz + (gz / gap - w.dz) * k, len = Math.hypot(tx, tz) || 1
          w.dx = tx / len; w.dz = tz / len
          const step = Math.min(gap, w.speed * dt)
          const [fromX, fromZ] = [w.x, w.z]
          w.x += (gx / gap) * step; w.z += (gz / gap) * step
          // Off on their own, they go round poles and trees. Walking dead straight at one, they pick a side.
          if (w.state === 'away' && w.out(w.x, w.z) > 2.6) {
            const { fits, beside } = boundsOf(city)
            if (!fits(w.x, w.z, 0.3)) [w.x, w.z] = beside(w.x, w.z, 0.3)
            if (Math.hypot(w.x - fromX, w.z - fromZ) < step * 0.4) [w.x, w.z] = beside(fromX - (gz / gap) * step, fromZ + (gx / gap) * step, 0.3)
          }
          w.phase = (w.phase + strideTurn(step / w.size, Math.max(0.5, w.speed))) % (Math.PI * 2)
        }
      }
      w.speed += (aim - w.speed) * Math.min(1, dt * 7)
      w.swing += ((goal ? 1 : 0) - w.swing) * Math.min(1, dt * 8)
      // Up the step into the taxi, down to the road, and onto the pavement.
      const out = w.out(w.x, w.z), floor = out < 1.15 ? TAXI_FLOOR : out < 2.3 ? ROAD : PAVEMENT
      w.up += (floor - w.up) * Math.min(1, dt * 9)
      const inside = w.state === 'away' && w.hold > 0 && out < 1
      const hidden = w.state === 'none' || inside
      if (!hidden) last[kind] = slot + 1
      w.figure.stride(w.phase, w.swing, Math.max(0.8, w.speed))
      if (!hidden) w.figure.draw(shapes[kind].gait, slot, slot, Math.hypot(w.x - player.x, w.z - player.z) > 30 ? 3 : 1)
      mesh.setMatrixAt(slot, place(m, w.x, city.ground.heightAt(w.x, w.z) + w.up, w.z, w.dx, w.dz, hidden ? GONE : w.size * (out < 1.15 ? 0.94 : 1)))
    })
    meshes.current.forEach((mesh, k) => { if (mesh) { mesh.visible = busy; mesh.count = last[k]; mesh.instanceMatrix.needsUpdate = true } })
    if (boarding && (!coming || (kit.patience -= dt) < 0)) boarded()
  }, -0.5)
  return KINDS.map((kind, k) => <People key={kind} geometry={kit.shapes[k].geometry} material={material} hold={(mesh) => { meshes.current[k] = mesh }} />)
}

function People({ geometry, material, hold }: { geometry: ReturnType<typeof personGeometry>; material: Material; hold: (mesh: InstancedMesh | null) => void }) {
  const ref = useRef<InstancedMesh>(null)
  useEffect(() => { hold(ref.current); return () => hold(null) }, [hold])
  return <><instancedMesh ref={ref} args={[geometry, material, EACH]} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage} /><Patches of={ref} count={EACH} size={[1, 0.9]} /></>
}

/** Passengers you can see through the open door. */
function Seated({ material }: { material: Material }) {
  const refs = useRef<(InstancedMesh | null)[]>([])
  const kit = useMemo(() => ({ shapes: (['woman', 'man', 'jacket'] as const).map((kind, i) => ({ ...manned(seatedGeometry(kind), 1), figure: new Figure(i * 9, 'ride') })), m: new Matrix4(), part: new Matrix4() }), [])
  useEffect(() => () => kit.shapes.forEach((g) => g.geometry.dispose()), [kit])
  useEffect(() => refs.current.forEach((mesh, i) => { mesh?.setColorAt(0, new Color(SHIRTS[(i * 3 + 1) % 8])) }), [])
  useFrame(() => {
    const { riding } = useLife.getState(), trip = tripOf(), n = trip && riding >= 0 && hull.mesh && !cab.on ? countSeated(trip) : 0
    refs.current.forEach((mesh, i) => {
      if (!mesh) return
      // The first few people fill the seats nearest the door.
      mesh.visible = n > i
      if (!mesh.visible) return
      hull.mesh!.getMatrixAt(riding, kit.m)
      kit.shapes[i].figure.draw(kit.shapes[i].gait, 0)
      const [x, z] = TAXI_SEATS[i]
      mesh.setMatrixAt(0, kit.m.multiply(kit.part.makeTranslation(x, TAXI_FLOOR + 0.48 - (0.92 - DROP) + 0.08, z)))
      mesh.instanceMatrix.needsUpdate = true
    })
  }, -1.3)
  return kit.shapes.map((g, i) => <instancedMesh key={i} ref={(mesh) => { refs.current[i] = mesh }} args={[g.geometry, material, 1]} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage} />)
}

/** Stands the camera on the pavement ahead of the taxi, looking back at the door, whenever the round is at a stop. */
function Shot({ city, places }: { city: City; places: Places }) {
  const stop = useLife((s) => { const trip = s.panel === 'taxi' && tripOf(s); return trip && !trip.moving ? stopAt(trip.stop) : -1 })
  const { gl, size } = useThree(), tall = size.height > size.width
  useEffect(() => {
    if (stop < 0) return
    const f = stopFrame(city, places, stop), y = city.ground.heightAt(...f.at(0, f.kerb)), eye = f.at(tall ? 7.4 : 5.4, Math.min(f.wall - 0.45, f.kerb + 1.1)), look = f.at(-0.9, tall ? 2.6 : 1.7)
    view.shot = { eye: [eye[0], city.ground.heightAt(...eye) + 2.05, eye[1]], look: [look[0], y + (tall ? 1.6 : 1.15), look[1]] }
    view.ride = false
    useGame.getState().set({ hidden: false })
    gl.shadowMap.needsUpdate = true
    return () => { view.shot = null }
  }, [stop, city, places, gl, tall])
  useFrame(() => {
    if (stop < 0) return
    // Beside the front edge of the door, turned towards the people waiting.
    const { rounds, slot } = useFriends.getState(), mine = rounds.flatMap((r) => r.crew.map((c, n) => (c.slot === slot ? n : -1))).find((n) => n >= 0) ?? 0
    const f = stopFrame(city, places, stop), [x, z] = f.at(...beside(mine)), [tx, tz] = f.at(-2.6, f.kerb + 0.6)
    Object.assign(player, { x, z, facing: Math.atan2(tx - x, -(tz - z)) })
  }, -1.7)
  return null
}

/** What the gaatjie is shouting. */
function Shout({ city }: { city: City }) {
  const shout = useLife((s) => s.shout), here = useLife((s) => tripOf(s)?.moving === false)
  if (!shout || !here) return null
  return (
    <Html key={shout.id} position={[player.x, city.ground.heightAt(player.x, player.z) + 2.2, player.z]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
      <p className="shout rounded-2xl bg-white px-3 py-1.5 text-lg font-extrabold whitespace-nowrap shadow-lg">{shout.text}</p>
    </Html>
  )
}
