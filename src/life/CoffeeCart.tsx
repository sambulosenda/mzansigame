/** The coffee cart in the 3D world: the people in the queue, the barista whose place you take, steam, and the camera. */
import { boundsOf } from '../player/bounds'
import { person } from '../city/footing'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { CircleGeometry, Color, DynamicDrawUsage, Matrix4, PlaneGeometry, ShaderMaterial } from 'three'
import type { Group, InstancedMesh, Material, Mesh, MeshStandardMaterial } from 'three'
import { AXIS, OUT, READY, SPOUT, TOP, cartAt, cartFloor, cartGeometry, cupGeometry } from '../city/cart'
import type { City } from '../city/data'
import { SKY } from '../city/daylight'
import { strideTurn } from '../city/gait'
import { PAVEMENT } from '../city/streets'
import { personGeometry } from '../city/loft'
import type { PersonKind } from '../city/loft'
import { Patches, place } from '../city/moving'
import { Figure, manned, waits } from '../city/poses'
import { player, useGame, view } from '../store'
import { shared, useFriends } from '../friends/shared'
import { CUSTOMERS, barOver } from './coffee'
import { useLife, world } from './store'

const KINDS: PersonKind[] = ['bob', 'man', 'skirt', 'runner', 'long', 'jacket', 'woman', 'elder'], EACH = CUSTOMERS / KINDS.length, GONE = 0.0001
const SHIRTS = ['#e07a9b', '#4a6fb5', '#f0b429', '#3b3f46', '#2f8f83', '#f3efe6', '#7a4fa3', '#d9483b']
/** The one being served stands here, and the rest wait in a line towards Long Street. */
const HEAD_S = 0.3, LINE_T = 1.15, GAP = 0.95, SEEN = 4
const LINE = cartAt(HEAD_S, LINE_T)
const placeIn = (n: number): [number, number] => (n === 0 ? [HEAD_S, LINE_T] : [HEAD_S - 0.35 - n * GAP, LINE_T + 0.25 + (n % 2) * 0.12])
/** What each finished drink looks like from above. */
const LOOKS = { coffee: { none: '#2a150a', water: '#1e0f08', milk: '#b98a5e', foam: '#e6d3b8' }, rooibos: { none: '#7a2410', water: '#7a2410', milk: '#c77b50', foam: '#ecc9ac' } }

/** The player's own shift, alone or on a street with friends. */
const myBar = () => useLife.getState().life?.bar ?? useFriends.getState().bar
/** Someone is behind the counter, whether the player or a friend. */
const staffed = () => useLife.getState().panel === 'coffee' || useFriends.getState().people.some((p) => p.working)

export function Coffee({ city, solid, crowd }: { city: City; solid: Material; crowd: Material }) {
  const cart = useMemo(() => cartGeometry(city.ground), [city])
  useEffect(() => () => cart.dispose(), [cart])
  return (
    <>
      <mesh geometry={cart} material={solid} castShadow receiveShadow />
      <Boss city={city} material={crowd} />
      <Queue city={city} material={crowd} />
      <Counter city={city} material={solid} />
      <Shot city={city} />
    </>
  )
}

/** Lindiwe, who owns the cart. She takes a break beside it while you work. */
function Boss({ city, material }: { city: City; material: Material }) {
  const mine = useLife((s) => s.panel === 'coffee'), working = useFriends((s) => s.people.some((p) => p.working)) || mine, ref = useRef<InstancedMesh>(null)
  const { geometry, gait } = useMemo(() => manned(personGeometry('woman', false), 1), []), figure = useMemo(() => new Figure(4, 'serve'), [])
  useFrame(() => { if (Math.hypot(player.x - LINE[0], player.z - LINE[1]) < 120) { figure.rest(working ? 'wait0' : 'serve'); figure.draw(gait, 0) } }, -0.5)
  useEffect(() => {
    if (!ref.current) return
    const [x, z] = working ? cartAt(1.95, -0.2) : cartAt(-0.2, -0.85), way = working ? [OUT[0] - AXIS[0], OUT[1] - AXIS[1]] : OUT
    boundsOf(city).add(`lindiwe ${working}`, [person(x, z)], () => staffed() === working)
    ref.current.setMatrixAt(0, place(new Matrix4(), x, cartFloor(city.ground), z, way[0], way[1], 0.95))
    ref.current.setColorAt(0, new Color('#c65a34'))
    ref.current.instanceMatrix.needsUpdate = true
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true
  }, [working, city])
  return <><instancedMesh ref={ref} args={[geometry, material, 1]} frustumCulled={false} /><Patches of={ref} count={1} size={[1, 0.9]} /></>
}

/** A friend's shift, as others see it: only their earnings are known, and each time those go up another customer has been served. */
function watched(seen: { people: unknown; slot: number; earned: number; served: number }) {
  const { people } = useFriends.getState()
  if (people !== seen.people) {
    const p = people.find((o) => o.working && o.slot === seen.slot) ?? people.find((o) => o.working)
    if (p?.slot !== seen.slot) Object.assign(seen, { slot: p?.slot ?? -1, served: 0 })
    else if (p && p.earned > seen.earned) seen.served = Math.min(CUSTOMERS - 1, seen.served + 1)
    Object.assign(seen, { people, earned: p?.earned ?? 0 })
  }
  return seen.slot < 0 ? null : seen
}

type Person = { figure: Figure; s: number; t: number; dx: number; dz: number; phase: number; speed: number; swing: number; gone: boolean; here: boolean }
/** Everyone who comes for coffee during a shift: they walk up, move along the line, and leave with their cup. */
function Queue({ city, material }: { city: City; material: Material }) {
  const refs = useRef<(InstancedMesh | null)[]>([])
  const kit = useMemo(() => ({
    m: new Matrix4(), seen: { people: null as unknown, slot: -1, earned: 0, served: 0 },
    shapes: KINDS.map((kind) => manned(personGeometry(kind), EACH)),
    people: Array.from({ length: CUSTOMERS }, (_, i): Person => ({ figure: new Figure(i + 3, 'wait0'), s: 0, t: 0, dx: 1, dz: 0, phase: i, speed: 0, swing: 0, gone: false, here: false })),
  }), [])
  useEffect(() => () => kit.shapes.forEach((s) => s.geometry.dispose()), [kit])
  useEffect(() => { for (let i = 0; i < CUSTOMERS; i++) refs.current[i % KINDS.length]?.setColorAt(Math.floor(i / KINDS.length), new Color(SHIRTS[i])) }, [])
  useFrame((_, raw) => {
    const bar = useLife.getState().panel === 'coffee' ? myBar() : watched(kit.seen), dt = Math.min(raw, 0.05), { people, shapes, m } = kit
    const near = !!bar || people.some((p) => p.here)
    refs.current.forEach((mesh) => { if (mesh) mesh.visible = near })
    if (!near) return
    people.forEach((p, i) => {
      const n = bar ? i - bar.served : -1
      if (n >= 0 && n < SEEN && !p.here) {
        // The first few are already in line when the shift starts. Later ones walk in from Long Street.
        const [s, t] = placeIn(n), start = n < SEEN - 1 || bar!.served === 0
        Object.assign(p, { here: true, gone: false, s: start ? s : s - 7, t, dx: 1, dz: 0, speed: 0, swing: 0 })
      }
      if (!bar && n < 0 && !p.gone) p.gone = true
      if (n < 0 && p.here) p.gone = true
      const [s, t] = p.gone ? [HEAD_S + 9, LINE_T + 0.6] : placeIn(Math.max(0, n))
      const gs = s - p.s, gt = t - p.t, gap = Math.hypot(gs, gt), go = gap > 0.06
      if (p.gone && gap < 0.5) p.here = false
      p.speed += ((go ? Math.min(1.35, 0.35 + gap) : 0) - p.speed) * Math.min(1, dt * 6)
      p.swing += ((go ? 1 : 0) - p.swing) * Math.min(1, dt * 8)
      // Along the counter is `dx`, away from it is `dz`. Whoever is being served faces the barista.
      const k = Math.min(1, dt * 6), ax = go ? gs / gap : n === 0 ? 0 : 0.8, az = go ? gt / gap : n === 0 ? -1 : -0.35
      p.dx += (ax - p.dx) * k; p.dz += (az - p.dz) * k
      if (go) { const step = Math.min(gap, p.speed * dt); p.s += (gs / gap) * step; p.t += (gt / gap) * step; p.phase = (p.phase + strideTurn(step, Math.max(0.5, p.speed))) % (Math.PI * 2) }
      const [x, z] = cartAt(p.s, p.t), mesh = refs.current[i % KINDS.length], slot = Math.floor(i / KINDS.length)
      mesh?.setMatrixAt(slot, place(m, x, city.ground.heightAt(x, z) + PAVEMENT + 0.02, z, AXIS[0] * p.dx + OUT[0] * p.dz, AXIS[1] * p.dx + OUT[1] * p.dz, p.here ? 0.93 + (i % 3) * 0.03 : GONE))
      // The one at the front orders, then pays. Everyone else waits their own way.
      p.figure.rest(n === 0 ? (i % 2 ? 'pay' : 'talk2') : waits(i))
      p.figure.stride(p.phase, p.swing, Math.max(0.8, p.speed))
      if (p.here) p.figure.draw(shapes[i % KINDS.length].gait, slot)
    })
    refs.current.forEach((mesh) => { if (mesh) mesh.instanceMatrix.needsUpdate = true })
  }, -0.5)
  return KINDS.map((kind, k) => <instancedMesh key={kind} ref={(mesh) => { refs.current[k] = mesh }} args={[kit.shapes[k].geometry, material, EACH]} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage} />)
}

/** Steam or smoke on a card that always faces the camera. `much` is how thick it is. */
export const steamMaterial = () => new ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, much: { value: 0 }, tint: SKY.tint },
  vertexShader: 'varying vec2 at; void main() { at = uv; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xy += position.xy; gl_Position = projectionMatrix * c; }',
  fragmentShader: `uniform float time, much; uniform vec3 tint; varying vec2 at;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      float n = noise(at * vec2(4.0, 3.0) - vec2(0.0, time * 1.7)) * 0.6 + noise(at * vec2(9.0, 6.0) - vec2(time * 0.3, time * 2.6)) * 0.4;
      float wide = 0.08 + at.y * 0.32, a = (1.0 - smoothstep(0.2, 1.0, abs(at.x - 0.5) / wide)) * smoothstep(0.0, 0.1, at.y) * (1.0 - smoothstep(0.5, 1.0, at.y)) * smoothstep(0.2, 0.6, n);
      gl_FragColor = vec4(vec3(0.95) * max(tint, vec3(0.25)), a * much);
    }`,
})

/** The cup being made, the one just handed over, and the steam. */
function Counter({ city, material }: { city: City; material: Material }) {
  const cup = useRef<Group>(null), drink = useRef<MeshStandardMaterial>(null), steam = useRef<Mesh>(null)
  const kit = useMemo(() => ({
    cup: cupGeometry(), top: new CircleGeometry(0.04, 18).rotateX(-Math.PI / 2), age: 9, served: 0,
    puff: new PlaneGeometry(0.6, 0.9), steam: steamMaterial(),
  }), [])
  useEffect(() => () => { kit.cup.dispose(); kit.top.dispose(); kit.puff.dispose(); kit.steam.dispose() }, [kit])
  useFrame((_, raw) => {
    const s = useLife.getState(), dt = Math.min(raw, 0.05), y = cartFloor(city.ground) + TOP, made = s.made, on = s.panel === 'coffee' && !!made
    const { much, time } = kit.steam.uniforms
    much.value += ((s.panel === 'coffee' && s.brewing ? 0.9 : 0) - much.value) * Math.min(1, dt * 5)
    time.value += dt
    if (steam.current) {
      steam.current.visible = much.value > 0.01
      const [x, z] = cartAt(SPOUT.s + 0.12, SPOUT.t + 0.1)
      steam.current.position.set(x, y + 0.72, z)
    }
    if (!cup.current) return
    cup.current.visible = on
    if (!on) return
    const [x, z] = s.brewing ? cartAt(SPOUT.s, SPOUT.t + 0.03) : cartAt(READY.s, READY.t)
    cup.current.position.set(x, y + (s.brewing ? 0.05 : 0), z)
    drink.current?.color.set(LOOKS[made!.base][made!.top])
  })
  return (
    <>
      <group ref={cup} visible={false}>
        <mesh geometry={kit.cup} material={material} />
        <mesh geometry={kit.top} position-y={0.1}><meshStandardMaterial ref={drink} roughness={0.5} /></mesh>
      </group>
      <mesh ref={steam} geometry={kit.puff} material={kit.steam} visible={false} />
    </>
  )
}

/** Where baristas stand along the counter, best first, and how far behind it. Friends may work at the same time. */
const POSTS = [0.12, 0.85, -0.65, 1.5, -1.35], BEHIND = -0.85
function freePost() {
  const { slot } = useFriends.getState(), others = shared.now?.walkers.filter((w) => w.slot !== slot && !w.area) ?? []
  return cartAt(POSTS.find((s) => { const [x, z] = cartAt(s, BEHIND); return others.every((w) => Math.hypot(w.x - x, w.z - z) > 0.55) }) ?? POSTS[0], BEHIND)
}

/** Puts the player behind the machine and the camera at the front of the cart, off to one side. */
function Shot({ city }: { city: City }) {
  const on = useLife((s) => s.panel === 'coffee'), { gl, size } = useThree(), tall = size.height > size.width
  useEffect(() => {
    if (!on) return
    const y = cartFloor(city.ground), eye = cartAt(tall ? 3 : 2.5, tall ? 3.6 : 2.9), look = cartAt(-0.15, 0.25)
    world.put(freePost(), OUT, true)
    view.shot = { eye: [eye[0], y + 1.95, eye[1]], look: [look[0], y + 1.2, look[1]] }
    gl.shadowMap.needsUpdate = true
    return () => {
      view.shot = null
      if (useLife.getState().life) world.go('cart')
      // Clear of the queue, since a friend may still be serving.
      else if (useFriends.getState().phase !== 'off') world.put(cartAt(1.8, 2.4), [-AXIS[0], -AXIS[1]])
      useGame.getState().set({ hidden: useLife.getState().riding >= 0 })
      gl.shadowMap.needsUpdate = true
    }
  }, [on, city, gl, tall])
  // Looks at whoever is next, and turns to the machine while it runs.
  useFrame((_, dt) => {
    if (!on) return
    const { brewing } = useLife.getState(), bar = myBar(), over = !bar || barOver(bar)
    const [x, z] = brewing ? cartAt(SPOUT.s - 0.1, 0) : cartAt(over ? 0.4 : HEAD_S, 1.2), aim = Math.atan2(x - player.x, -(z - player.z))
    player.facing += Math.atan2(Math.sin(aim - player.facing), Math.cos(aim - player.facing)) * Math.min(1, dt * 6)
  }, -1.6)
  return null
}
