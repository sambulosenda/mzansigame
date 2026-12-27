/** Draws moving vehicles with some weight to them: wheels that turn and steer, and a body that dips, leans and shakes on its springs. */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { RefObject } from 'react'
import { Color, DynamicDrawUsage, InstancedBufferAttribute, Matrix4, Quaternion, Vector3 } from 'three'
import type { BufferGeometry, InstancedMesh, Material } from 'three'
import { wheelGeometry } from './loft'
import type { Axles } from './loft'
import { shade, shadeGeometry } from './moving'
import { player } from '../store'
import type { Fall } from '../physics/fall'

/** One vehicle. The driver fills in where its axles are and how fast it goes; the rest is worked out here. */
export type Unit = {
  front: Vector3; back: Vector3
  /** How much higher the road is under the right wheels than the left. */
  tip: number
  speed: number
  /** Where the road leads a little ahead of the nose, for steering. */
  aim: Vector3
  braking: boolean
  blurred: boolean
  /** Too far off to draw. */
  away: boolean
  /** Its place among those drawn, or -1. */
  slot: number
  /** Metres its body has risen on its springs, for whoever works that out. */ lift?: number; /** Its tyre marks are drawn by whoever drives it. */ inked?: boolean
  was: number; spin: number; pitch: number; pitchRate: number; roll: number; rollRate: number; way: number
}
export const newUnit = (): Unit => ({ front: new Vector3(), back: new Vector3(), tip: 0, aim: new Vector3(), speed: 0, braking: false, blurred: false, away: false, slot: -1, was: 0, spin: 0, pitch: 0, pitchRate: 0, roll: 0, rollRate: 0, way: NaN })

/** Furthest a wheel is shown to turn between two pictures. Past half the gap between spokes it would seem to run backwards. */
export const MOST = 0.42
/** Metres beyond which the light shape of the body is drawn. */
const CLOSE = 45
/** How far in from its face a wheel swivels. */
const PIVOT = 0.1

type Fleet = { units: Unit[]; axles: Axles; long: number; wide: number }
const fleets = new Set<Fleet>()
/** People from the crowd who are on a road with robots now. Drivers turning in give way to them. */
export const afoot: [number, number][] = []
/** People from the crowd who have been knocked over, until they are up again. */
export const downed = new Set<Fall>()
/** Something everyone nearby turns to look at. */
export const stir = { x: 0, z: 0, left: 0 }
export const look = (x: number, z: number, seconds = 2.6) => { Object.assign(stir, { x, z, left: seconds }) }
/** Someone walking about near the player. `push` is what a shove does to them, in metres a second along x and z. */
export type Passer = { x: number; z: number; dx: number; dz: number; speed: number; push: { x: number; z: number; /** Seconds since the last shove. */ since: number }; /** Knocked off their feet, at this many metres a second along x and z. */ knock: { x: number; z: number } | null; /** Never knocked over: older people only stagger. */ steady: boolean }
export const passers = new Set<Passer>()
/** The vehicles close to a point, for people to bump into. */
export const traffic = (x: number, z: number, reach = 12) => [...fleets].flatMap(({ units, axles, long, wide }) => units.filter((u) => !u.away && Math.hypot(u.front.x - x, u.front.z - z) < reach).map((u) => {
  const { front, back, speed } = u
  const span = axles.front - axles.back, dx = (front.x - back.x) / span, dz = (front.z - back.z) / span
  return { x: back.x - dx * axles.back, z: back.z - dz * axles.back, dx, dz, long, wide, speed, of: u }
}))

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1)

/** Lets the springs catch up with what the driver did. Kept apart so it can be tested. */
export function settle(u: Unit, axles: Axles, dt: number) {
  const way = Math.atan2(-(u.front.z - u.back.z), u.front.x - u.back.x), turn = Number.isNaN(u.way) || dt === 0 ? 0 : wrap(way - u.way) / dt
  const push = dt === 0 ? 0 : Math.max(-8, Math.min(8, (u.speed - u.was) / dt))
  u.way = way
  u.was = u.speed
  const turned = (u.speed * dt) / axles.r
  u.spin = (u.spin + Math.min(MOST, turned)) % (Math.PI * 2)
  // Spokes smear once they pass too quickly to follow. The gap between the limits stops it flickering.
  if (dt > 0) u.blurred = turned / dt > (u.blurred ? 17 : 21) || turned > MOST * (u.blurred ? 0.8 : 1)
  u.braking = push < -0.6 || (u.speed < 0.3 && u.braking) || u.speed < 0.05
  // Damped springs: the nose lifts when pulling away and dips under braking, and corners tip the body outwards.
  const spring = (at: number, rate: number, aim: number) => { const r = rate + ((aim - at) * 70 - rate * 7) * dt; return [at + r * dt, r] as const }
  ;[u.pitch, u.pitchRate] = spring(u.pitch, u.pitchRate, push * 0.0085)
  ;[u.roll, u.rollRate] = spring(u.roll, u.rollRate, Math.max(-0.07, Math.min(0.07, u.speed * turn * 0.012)))
  return way
}

/** `body` holds the place of every vehicle, for doors, lamps and passengers to follow. It isn't drawn itself: the near ones are copied to a full shape, and the rest to `distant`. */
export function Vehicles({ units, geometry, axles, material, body, shadow, spring = 1, paints, liveries, distant }: {
  units: Unit[]; geometry: BufferGeometry; axles: Axles; material: Material; body: RefObject<InstancedMesh | null>; shadow: [number, number]; spring?: number; /** The shape for those far off, when there is a lighter one. */ distant?: BufferGeometry; /** A colour for each vehicle. */ paints?: string[]; /** Which plate and signs each taxi has. Taxis also get a white ring on their tyres. */ liveries?: number[]
}) {
  const wheels = useRef<InstancedMesh>(null), shades = useRef<InstancedMesh>(null), smears = useRef<InstancedMesh>(null), near = useRef<InstancedMesh>(null), far = useRef<InstancedMesh>(null)
  const [wheel, smear] = useMemo(() => [wheelGeometry(axles.r, false, !!liveries), wheelGeometry(axles.r, true, !!liveries)], [axles.r, !liveries])
  // One list of signs for the near taxis and one for the far, which are each drawn in their own order.
  const signs = useMemo(() => liveries && [0, 1].map(() => new InstancedBufferAttribute(new Float32Array(liveries), 1)), [liveries])
  const colours = useMemo(() => paints?.map((p) => new Color(p)), [paints])
  const under = useMemo(() => shadeGeometry(...shadow), [shadow[0], shadow[1]])
  const t = useMemo(() => ({ base: new Matrix4(), m: new Matrix4(), part: new Matrix4(), q: new Quaternion(), r: new Quaternion(), at: new Vector3(), one: new Vector3(1, 1, 1), tint: new Color(), /** Which vehicle has each place in `body`. */ who: [] as number[], time: 0 }), [])
  useEffect(() => { const fleet = { units, axles, long: shadow[0] / 2, wide: shadow[1] / 2 }; fleets.add(fleet); return () => { fleets.delete(fleet) } }, [units, axles, shadow[0], shadow[1]])
  useEffect(() => { if (signs) [geometry, distant].forEach((g, k) => g?.setAttribute('livery', signs[k])) }, [geometry, distant, signs])
  useEffect(() => () => { wheel.dispose(); smear.dispose(); under.dispose() }, [wheel, smear, under])
  useFrame((_, raw) => {
    if (!body.current || !wheels.current || !smears.current || !shades.current) return
    const dt = Math.min(raw, 0.05), { base, m, part, q, r, at, one } = t
    t.time += dt
    let i = -1, turning = 0, smeared = 0
    for (const [n, u] of units.entries()) {
      // Someone who comes back into sight starts with settled springs.
      if (u.away) { u.slot = -1; u.way = NaN; u.was = u.speed; continue }
      u.slot = ++i
      if (colours) body.current.setColorAt(i, colours[n])
      t.who[i] = n
      const way = settle(u, axles, dt), span = axles.front - axles.back
      // The chassis lies along the road, uphill or down, so all four wheels touch it.
      q.setFromAxisAngle(Y, way).multiply(r.setFromAxisAngle(Z, Math.asin(Math.max(-0.5, Math.min(0.5, (u.front.y - u.back.y) / span)))))
        .multiply(r.setFromAxisAngle(X, -Math.atan2(u.tip, axles.out * 2)))
      at.copy(u.back).addScaledVector(u.front, 1).multiplyScalar(0.5)
      base.compose(at, q, one)
      const mid = (axles.front + axles.back) / 2, rough = Math.min(1, u.speed / 7), k = t.time * 9 + i * 2.7
      const bump = (Math.sin(k) * 0.006 + Math.sin(k * 2.3) * 0.003) * rough + Math.sin(t.time * 75 + i) * 0.0012
      // The shade stays on the road while the body moves on its springs.
      shades.current!.setMatrixAt(i, m.copy(base).multiply(part.makeTranslation(-mid, 0, 0)))
      m.copy(base).multiply(part.makeTranslation(-mid, 0.45 + bump * spring + (u.lift ?? 0), 0))
        .multiply(part.makeRotationFromQuaternion(q.setFromAxisAngle(Z, (u.pitch + Math.sin(k * 1.4) * 0.0022 * rough) * spring).multiply(r.setFromAxisAngle(X, (u.roll + Math.sin(k * 0.9) * 0.0035 * rough) * spring))))
        .multiply(part.makeTranslation(0, -0.45, 0))
      body.current!.setMatrixAt(i, m)
      const steer = Math.max(-0.5, Math.min(0.5, wrap(Math.atan2(-(u.aim.z - u.front.z), u.aim.x - u.front.x) - way)))
      for (let w = 0; w < 4; w++) {
        const ahead = w < 2, side = w % 2 ? 1 : -1
        m.copy(base).multiply(part.makeTranslation((ahead ? axles.front : axles.back) - mid, axles.r, (axles.out - PIVOT) * side))
        if (ahead) m.multiply(part.makeRotationY(steer))
        // The same wheel, turned round for the other side.
        if (side < 0) m.multiply(part.makeRotationY(Math.PI))
        m.multiply(part.makeTranslation(0, 0, PIVOT)).multiply(part.makeRotationZ(-u.spin * side))
        if (u.blurred) smears.current.setMatrixAt(smeared++, m)
        else wheels.current.setMatrixAt(turning++, m)
      }
    }
    body.current.count = shades.current.count = i + 1
    wheels.current.count = turning
    smears.current.count = smeared
    if (colours && body.current.instanceColor) body.current.instanceColor.needsUpdate = true
    body.current.instanceMatrix.needsUpdate = true
    shades.current.instanceMatrix.needsUpdate = wheels.current.instanceMatrix.needsUpdate = smears.current.instanceMatrix.needsUpdate = true
  }, -1.5)
  // Once whoever drives them has had the last word on where they are.
  useFrame(() => {
    if (!body.current || !near.current || !far.current) return
    const { m, tint } = t, used = [0, 0], both = [near.current, far.current]
    for (let i = 0; i < body.current.count; i++) {
      body.current.getMatrixAt(i, m)
      const k = Math.hypot(m.elements[12] - player.x, m.elements[14] - player.z) < CLOSE ? 0 : 1, slot = used[k]++
      both[k].setMatrixAt(slot, m)
      if (colours) { body.current.getColorAt(i, tint); both[k].setColorAt(slot, tint) }
      const sign = liveries?.[t.who[i]]
      if (signs && sign !== undefined && signs[k].array[slot] !== sign) { signs[k].array[slot] = sign; signs[k].needsUpdate = true }
    }
    both.forEach((mesh, k) => {
      mesh.count = used[k]
      mesh.visible = used[k] > 0
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    })
  }, -1.3)
  return (
    <>
      <instancedMesh ref={body} args={[geometry, material, units.length]} visible={false} instanceMatrix-usage={DynamicDrawUsage} />
      <instancedMesh ref={near} args={[geometry, material, units.length]} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage} />
      {/* Too far off for a moving shadow, which is only drawn for shapes marked as moving. */}
      <instancedMesh ref={far} args={[distant ?? geometry, material, units.length]} frustumCulled={false} />
      <instancedMesh ref={wheels} args={[wheel, material, units.length * 4]} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage} />
      <instancedMesh ref={smears} args={[smear, material, units.length * 4]} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage} />
      <instancedMesh ref={shades} args={[under, shade, units.length]} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage} />
    </>
  )
}
