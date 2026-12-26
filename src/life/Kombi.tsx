/** Riding inside the taxi: the seats and dashboard round the player, the driver and passengers, and where the player's eyes are. */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Color, DynamicDrawUsage, Matrix4, Quaternion, ShaderMaterial, Vector3 } from 'three'
import type { Group, InstancedMesh, Material, Mesh, PerspectiveCamera } from 'three'
import { DOORWAY, TAXI_FLOOR } from '../city/cab'
import type { PersonKind } from '../city/loft'
import { SKY } from '../city/daylight'
import { finish } from '../city/finish'
import { DRIVER, EYES, KOMBI, LASTS, MATES, PLACES, SPARE, WHEEL, kombiDoorGeometry, kombiGeometry, wheelGeometry, wayIn, windscreen } from '../city/kombi'
import { Figure, manned } from '../city/poses'
import { DROP, seatedGeometry } from '../city/seated'
import type { Unit } from '../city/vehicles'
import { Mate } from '../friends/Mate'
import { useFriends } from '../friends/shared'
import { browsing, input, useGame, view } from '../store'
import { seated } from './gaatjie'
import { aboard, matesOf, tripOf, useLife } from './store'

/** Only the player's own view shows the inside. Pictures taken for reflections look through the outside. */
const INSIDE = 4
/** What the ride needs from the taxi that carries it, filled in by whatever moves the taxis. */
export const cab: { on: boolean; unit: Unit | null; facing: number; /** 0 shut, 1 open. */ door: number; /** Seconds since getting in. */ since: number } = { on: false, unit: null, facing: 0, door: 0, since: 0 }

const RIDERS: { kind: PersonKind; shirt: string }[] = [{ kind: 'woman', shirt: '#d9a21b' }, { kind: 'elder', shirt: '#2f7fa8' }, { kind: 'bob', shirt: '#b8447a' }, { kind: 'man', shirt: '#e9e2d2' }, { kind: 'runner', shirt: '#2f8f83' }, { kind: 'long', shirt: '#c9563c' }]

const eyes = { at: new Vector3(...EYES.seat), turn: 0, head: new Quaternion(), body: new Quaternion(), steady: false, from: new Vector3(), aim: new Vector3(), up: new Vector3(), look: new Matrix4() }
/** How much of the way to the front the player moves up when friends are in. */
const AMONG = 0.36
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Puts the camera at the player's seat. */
export function sit(camera: PerspectiveCamera, dt: number) {
  const { ride } = useGame.getState(), e = eyes, m = KOMBI.in.value
  if (ride === 'outside') return
  // With friends in, the player stays behind them, so they are in view all the way.
  const far = ride === 'seat' && matesOf()?.length ? AMONG : 1
  if (ride === 'seat' && cab.since < LASTS && !calm()) {
    const k = cab.since / LASTS, [x, y, z, turn] = wayIn(far * k * k * (3 - 2 * k))
    e.at.set(x, y, z)
    e.turn = turn
  } else {
    const [x, y, z, turn] = ride === 'seat' ? wayIn(far) : [...EYES.front, 0], k = e.steady ? 1 - Math.exp(-dt * 7) : 1
    e.at.lerp(e.aim.set(x, y, z), k)
    e.turn += (turn - e.turn) * k
  }
  // The head follows the kombi a moment late, so the kombi is seen to sway round it.
  e.body.setFromRotationMatrix(world)
  if (e.steady) e.head.slerp(e.body, 1 - Math.exp(-dt * 11))
  else e.head.copy(e.body)
  e.steady = true
  const yaw = input.yaw - cab.facing + e.turn, tilt = input.pitch
  e.aim.set(Math.cos(tilt) * Math.cos(yaw), -Math.sin(tilt), Math.cos(tilt) * Math.sin(yaw)).applyQuaternion(e.head)
  e.up.set(0, 1, 0).applyQuaternion(e.head)
  camera.position.copy(e.at).applyMatrix4(world)
  camera.quaternion.setFromRotationMatrix(e.look.lookAt(e.from.set(0, 0, 0), e.aim, e.up))
  camera.updateMatrixWorld()
  m.copy(world).invert()
}
/** Where the kombi is. */
const world = new Matrix4()

/** Works out whether the player is looking from inside number `i` of these taxis, once they are in place. `since` starts again with every ride. */
export function boardCab(taxi: InstancedMesh | null, i: number, unit: Unit | null, facing: number, door: number, dt: number) {
  const inside = !!taxi && view.ride && useGame.getState().ride !== 'outside'
  cab.since = !taxi ? 0 : browsing() ? cab.since : cab.since + dt
  if (!inside) eyes.steady = false
  Object.assign(cab, { on: inside, unit, facing, door })
  KOMBI.open.value = door
  if (inside) { taxi.getMatrixAt(i, world); KOMBI.in.value.copy(world).invert() }
}

/** Dust, the arcs the wipers leave in it, and the dark strip along the top. */
const glass = () => new ShaderMaterial({
  transparent: true, depthWrite: false, fog: false, uniforms: { haze: SKY.haze, soft: SKY.soft },
  vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform vec3 haze; uniform float soft; varying vec2 at;
    float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      vec2 p = at * vec2(1.48, 0.92);
      float a = length(p - vec2(0.84, -0.02)), b = length(p - vec2(0.22, -0.02));
      float wiped = max(1.0 - smoothstep(0.7, 0.72, a), 1.0 - smoothstep(0.7, 0.72, b));
      float dust = (0.35 + 0.65 * noise(p * 9.0)) * mix(0.16, 0.022, wiped);
      float strip = smoothstep(0.83, 0.86, at.y);
      gl_FragColor = vec4(haze * 0.7 * (1.0 - strip), mix(dust, 0.86, strip));
    }`,
})

/** How high a sitting body is put. */
const SEATED = TAXI_FLOOR + 0.48 - (0.92 - DROP) + 0.08
/** The seats of those working the taxi with the player, as numbers in `MATES`: beside the driver, then to the sides, so nobody blocks the view of the road. */
const CREWS = [0, 2, 3]
/** Passengers' places in the order they fill up, leaving out those the crew has taken. */
function placesLeft(crew: number) {
  const taken = CREWS.slice(0, crew).map((n) => MATES[n])
  return PLACES.map((_, i) => i).filter((i) => !taken.some(([x, z]) => Math.hypot(PLACES[i][0] - x, PLACES[i][1] - z) < 0.2))
}
/** While a round stands at a stop they are outside, so their names aren't in here. Friends keep the same seat for as long as they are in, whoever else comes and goes. */
function Mates({ material }: { material: Material }) {
  const mates = useLife(matesOf), working = useLife((s) => !!s.joint), out = useLife((s) => s.joint?.trip.moving === false), slot = useFriends((s) => s.slot), ride = useGame((s) => s.ride)
  if (!mates || ride === 'outside') return null
  return mates.map((p, i) => { const n = working ? CREWS[i] : p.slot < slot ? p.slot : p.slot - 1; return <Mate key={p.slot} person={p} place={!n && ride === 'front' ? SPARE : MATES[n]} high={SEATED} layer={INSIDE} material={material} named={!out} /> })
}

export function Kombi({ solid, crowd }: { solid: Material; crowd: Material }) {
  // Made while the player waits at the stop, so getting in doesn't stutter.
  const soon = useLife((s) => aboard(s) || s.waiting >= 0 || !!tripOf(s) || s.near === 'seapoint' || s.near === 'mountain' || s.near === 'town'), near = useFriends((s) => s.near)
  return (soon || near) && <Cab solid={solid} crowd={crowd} />
}

function Cab({ solid, crowd }: { solid: Material; crowd: Material }) {
  const all = useRef<Group>(null), wheel = useRef<Mesh>(null), door = useRef<Mesh>(null), people = useRef<(InstancedMesh | null)[]>([])
  const { gl, scene, camera } = useThree()
  const kit = useMemo(() => ({
    body: kombiGeometry(!finish.parts), door: kombiDoorGeometry(), wheel: wheelGeometry(), pane: windscreen(), glass: glass(), part: new Matrix4(), m: new Matrix4(), steer: 0,
    people: [{ kind: 'jacket' as PersonKind, shirt: '#5d6b4a', at: DRIVER }, ...RIDERS.map((r, i) => ({ ...r, at: PLACES[i] }))].map((p, i) => ({ ...p, ...manned(seatedGeometry(p.kind), 1), figure: new Figure(i * 9 + 4, 'ride') })),
  }), [])
  useEffect(() => () => { [kit.body, kit.door, kit.wheel, kit.pane, ...kit.people.map((p) => p.geometry)].forEach((g) => g.dispose()); kit.glass.dispose() }, [kit])
  useEffect(() => {
    camera.layers.enable(INSIDE)
    all.current!.traverse((o) => o.layers.set(INSIDE))
    kit.people.forEach((p, i) => people.current[i]?.setColorAt(0, new Color(p.shirt)))
    void gl.compileAsync(all.current!, camera, scene).catch(() => {})
    return () => { cab.on = false }
  }, [kit, gl, scene, camera])
  useFrame(({ clock }, raw) => {
    if (!all.current || !wheel.current || !door.current) return
    all.current.visible = cab.on
    if (!cab.on) return
    const { m, part } = kit, dt = Math.min(raw, 0.05), { far, joint } = useLife.getState(), trip = tripOf(), { ride } = useGame.getState(), { unit } = cab
    all.current.matrix.copy(world)
    all.current.matrixWorldNeedsUpdate = true
    if (unit) {
      // The wheel turns about five times as far as the tyres.
      const way = Math.atan2(unit.front.x - unit.back.x, -(unit.front.z - unit.back.z)), to = Math.atan2(unit.aim.x - unit.front.x, -(unit.aim.z - unit.front.z)), turn = Math.atan2(Math.sin(to - way), Math.cos(to - way))
      kit.steer += (Math.max(-2.2, Math.min(2.2, turn * 5)) - kit.steer) * Math.min(1, dt * 6)
    }
    wheel.current.matrix.makeTranslation(...WHEEL.at).multiply(part.makeRotationZ(WHEEL.tip)).multiply(part.makeRotationY(-kit.steer))
    const k = cab.door * cab.door * (3 - 2 * cab.door)
    door.current.matrix.makeTranslation(-DOORWAY.slide * k, 0, -DOORWAY.out * Math.min(1, cab.door * 5))
    const full = far?.mates ? 0 : trip ? seated(trip) : RIDERS.length, left = placesLeft(joint?.mates.length ?? 0).slice(0, full)
    kit.people.forEach((p, i) => {
      const mesh = people.current[i]
      if (!mesh) return
      // Whoever sits beside the driver gives up the seat when the player looks from there.
      mesh.visible = (!i || left.includes(i - 1)) && !(i === RIDERS.length && ride === 'front')
      if (!mesh.visible) return
      if (!i) p.figure.hands('carry')
      p.figure.doing.look = i ? 0.55 * Math.sin(clock.elapsedTime * 0.23 + i * 2.4) ** 3 : 0.16 * Math.sin(clock.elapsedTime * 0.7)
      p.figure.draw(p.gait, 0)
      mesh.setMatrixAt(0, m.makeTranslation(p.at[0], SEATED, p.at[1]))
      mesh.instanceMatrix.needsUpdate = true
    })
  }, -1.3)
  return (
    <group ref={all} matrixAutoUpdate={false} visible={false}>
      <mesh geometry={kit.body} material={solid} receiveShadow frustumCulled={false} />
      <mesh ref={door} geometry={kit.door} material={solid} receiveShadow frustumCulled={false} matrixAutoUpdate={false} />
      <mesh ref={wheel} geometry={kit.wheel} material={solid} receiveShadow frustumCulled={false} matrixAutoUpdate={false} />
      {kit.people.map((p, i) => <instancedMesh key={i} ref={(mesh) => { people.current[i] = mesh }} args={[p.geometry, crowd, 1]} receiveShadow frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage} />)}
      <Mates material={crowd} />
      <mesh geometry={kit.pane} material={kit.glass} frustumCulled={false} renderOrder={5} />
    </group>
  )
}
