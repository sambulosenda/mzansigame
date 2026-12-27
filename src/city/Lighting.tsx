/** Turns the time of day into light: sun or moon, lamps, headlights. */
import { extra } from './finish'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { RefObject } from 'react'
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Color, DirectionalLight, Fog, InstancedMesh, MeshBasicMaterial, PMREMGenerator, Points, ShaderMaterial, Vector3,
} from 'three'
import type { Pt } from '../shared/geometry'
import { daytime, player, view } from '../store'
import type { Assets } from './assets'
import type { City } from './data'
import { LIT, LIT_ROOMS, SKY, lightAt } from './daylight'
import { corner } from './panels'
import { festive, lampPosts, mallLamps } from './lamps'
import type { Unit } from './vehicles'

/** The compass bearing the photographed sky was turned to. */
const PHOTO = 318

/** Photographed soft light plus one sun. Shadows are redrawn only when the player or the sun has moved enough to notice. */
export function Light({ city, assets }: { city: City; assets: Assets }) {
  const { gl, scene } = useThree()
  const light = useRef<DirectionalLight>(null)
  const last = useRef({ at: [Infinity, 0] as Pt, sun: new Vector3(), shot: false, open: '', mains: 1, festive: 0 })
  const reach = assets.phone ? 70 : 110
  const posts = useMemo(() => lampPosts(city), [city])
  const [masts, lanterns] = useMemo(() => mallLamps(city), [city])
  const noon = Math.asin(assets.sky.sun.y), way = useMemo(() => new Vector3(), [])
  useEffect(() => {
    const maker = new PMREMGenerator(gl)
    const soft = maker.fromEquirectangular(assets.sky.light)
    scene.environment = soft.texture
    maker.dispose()
    gl.shadowMap.autoUpdate = false
    last.current.at = [Infinity, 0]
    return () => { scene.environment = null; soft.dispose() }
  }, [gl, scene, assets])
  useFrame(() => {
    const l = light.current, was = last.current
    if (!l) return
    const now = lightAt(daytime.minutes, noon), a = (now.bearing * Math.PI) / 180
    const aim = (bearing: number, height: number, to: Vector3) => to.set(Math.sin(bearing) * Math.cos(height), Math.sin(height), -Math.cos(bearing) * Math.cos(height))
    // The moon stands over the city from the north-east.
    aim(now.moon ? 0.7 : a, now.height, way)
    aim(a, now.moon ? -0.2 : now.height, SKY.sun.value)
    SKY.turn.value = assets.sky.turn + (now.bearing + 360 - PHOTO) / 360
    SKY.tint.value.setRGB(...now.sky)
    SKY.haze.value.setRGB(...now.haze)
    SKY.dusk.value.setRGB(...now.dusk)
    SKY.soft.value = now.soft / 0.95
    // Without street lamps, eyes get used to the dark and the moon shows the way.
    SKY.exposure.value = now.exposure * (1 + 0.75 * now.lamps * (1 - SKY.mains.value))
    SKY.lamps.value = now.lamps
    // The nearest rooms people can walk into are lit from inside while they are open.
    const rooms = [city.venue, ...city.rooms].flatMap((r) => (r?.serving() ? [{ r, far: Math.hypot(r.entrance[0] - player.x, r.entrance[1] - player.z) }] : [])).filter((r) => r.far < 75).sort((p, q) => p.far - q.far).slice(0, LIT_ROOMS).map(({ r }) => r)
    for (let i = 0; i < LIT_ROOMS; i++) {
      const r = rooms[i]
      if (r) SKY.roomAt.value[i].set(...r.flat(0, 0), ...r.along)
      SKY.roomSize.value[i].set(r?.wide ?? 0, r?.deep ?? 0, r?.floor ?? 0, r ? (1.5 - 0.8 * now.lamps) * (0.72 + 0.28 * SKY.mains.value) : 0)
    }
    const open = rooms.map((r) => r.name).sort().join()
    ;(scene.fog as Fog | null)?.color.copy(SKY.haze.value)
    scene.environmentIntensity = now.soft
    l.color.setRGB(...now.sun)
    l.intensity = now.power
    const walked = Math.hypot(player.x - was.at[0], player.z - was.at[1]) > 12
    if (!walked && was.sun.distanceTo(way) < 0.03 && was.shot === !!view.shot && was.open === open && was.mains === SKY.mains.value && was.festive === festive.length) return
    was.at = [player.x, player.z]
    was.sun.copy(way)
    was.shot = !!view.shot
    was.open = open
    was.mains = SKY.mains.value
    was.festive = festive.length
    // Look a little ahead of the player, where most of the picture is.
    l.target.position.set(player.x + Math.sin(player.facing) * reach * 0.45, player.y, player.z - Math.cos(player.facing) * reach * 0.45)
    l.position.copy(l.target.position).addScaledVector(way, 300)
    l.target.updateMatrixWorld()
    gl.shadowMap.needsUpdate = true
    const bulbs = [...posts.map((p) => ({ at: p.head, power: SKY.mains.value })), ...masts.map((at) => ({ at, power: 1.25 * SKY.mains.value })), ...lanterns.map((at) => ({ at, power: 0.3 * SKY.mains.value })), ...rooms.flatMap((r) => r.lamps.map((at) => ({ at, power: 0.04 }))), ...festive.map((f) => ({ at: f.at, power: f.power * SKY.mains.value }))]
    const near = bulbs.sort((p, q) => Math.hypot(p.at[0] - player.x, p.at[2] - player.z) - Math.hypot(q.at[0] - player.x, q.at[2] - player.z))
    SKY.lit.value.forEach((v, i) => near[i] ? v.set(near[i].at[0], near[i].at[1] - 0.15, near[i].at[2], near[i].power) : v.set(0, -999, 0, 0))
    // Indoors, the bulb on the ceiling takes the place of the furthest lamp.
    if (view.lamp) SKY.lit.value[LIT - 1].set(...view.lamp, SKY.mains.value > 0.5 ? 0.16 : 0.045)
  }, -0.8)
  const map = assets.phone ? 2048 : 4096
  return (
    <>
      <directionalLight
        ref={light} name="sun" castShadow shadow-mapSize={[map, map]} shadow-bias={-0.0003} shadow-normalBias={0.05} shadow-radius={2}
        shadow-camera-left={-reach} shadow-camera-right={reach} shadow-camera-top={reach} shadow-camera-bottom={-reach}
        shadow-camera-near={20} shadow-camera-far={600}
      />
      <Glow at={useMemo(() => [...posts.map((p) => p.head), ...masts], [posts, masts])} />
      <Glow at={lanterns} size={420} />
    </>
  )
}

export const WARM = [1, 0.62, 0.28] as const

export const halo = (colour: readonly number[], size: number) => new ShaderMaterial({
  transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false, uniforms: { lamps: SKY.lamps, mains: SKY.mains, tone: { value: new Color(...(colour as [number, number, number])) }, size: { value: size } },
  vertexShader: `uniform float size; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = min(size * projectionMatrix[1][1] / -p.z, 220.0); }`,
  fragmentShader: `uniform vec3 tone; uniform float lamps, mains; void main() { float d = length(gl_PointCoord - 0.5) * 2.0, k = max(0.0, 1.0 - d); gl_FragColor = vec4(tone * (k * k * k * 0.55 + (1.0 - smoothstep(0.06, 0.16, d)) * 5.0) * lamps * mains, 1.0); }`,
})

/** The bright lamp heads themselves. */
function Glow({ at, size = 900 }: { at: [number, number, number][]; size?: number }) {
  const ref = useRef<Points>(null)
  const { geometry, material } = useMemo(() => {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(at.flatMap(([x, y, z]) => [x, y - 0.1, z])), 3))
    return { geometry, material: halo(WARM, size) }
  }, [at, size])
  useFrame(() => { if (ref.current) ref.current.visible = SKY.lamps.value * SKY.mains.value > 0.02 })
  return <points ref={ref} geometry={geometry} material={material} frustumCulled={false} />
}

/** Headlamps, tail lamps and the light they throw on the road. Follows the vehicles' own positions. */
const BRAKING = new Color(3.4, 0.12, 0.06), RUNNING = new Color(1.1, 0.04, 0.02), OFF = new Color(0.2, 0.012, 0.012)
/** Lamps on moving vehicles. The back ones also light up under braking, day or night. */
export function Headlights({ of, units, nose, tail, high = 0.83, back: low = 1.1, out = 0.62, apart = 0.01, tall, round }: { of: RefObject<InstancedMesh | null>; units: Unit[]; nose: number; tail: number; high?: number; back?: number; out?: number; /** How much further out the back lamps sit. */ apart?: number; /** Height of a taxi's back lamps, which stand in its corners. */ tall?: number; /** Round lamps, as on older cars: the size of the front and the back ones. */ round?: [number, number] }) {
  const count = units.length
  const front = useRef<InstancedMesh>(null), back = useRef<InstancedMesh>(null), beam = useRef<InstancedMesh>(null)
  const kit = useMemo(() => {
    const pair = (x: number, y: number, z: number) => {
      // Two boxes in one shape, so each vehicle stays one instance.
      const boxes = [-z, z].map((k) => round ? new CircleGeometry(round[x > 0 ? 0 : 1], 18).rotateY(x > 0 ? Math.PI / 2 : -Math.PI / 2).translate(x, y, k).toNonIndexed() : new BoxGeometry(0.02, x < 0 && tall ? tall : 0.12, tall ? 0.1 : 0.2).translate(x, y, k).toNonIndexed()), g = new BufferGeometry()
      g.setAttribute('position', new BufferAttribute(new Float32Array(boxes.flatMap((b) => [...b.attributes.position.array])), 3))
      const at = g.attributes.position
      // Lamps sit on corners that curve away. Rounder cars also have wider back ones.
      if (round) return g
      if (tall) for (let i = 0; i < at.count; i++) at.setX(i, at.getX(i) - Math.sign(x) * corner(at.getZ(i), 0.94, x > 0 ? 0.36 : 0.17))
      else if (extra()) for (let i = 0; i < at.count; i++) {
        if (x < 0) at.setZ(i, at.getZ(i) + Math.sign(at.getZ(i)) * 0.11)
        at.setX(i, at.getX(i) - Math.sign(x) * corner(at.getZ(i), 0.86))
      }
      return g
    }
    const pool = new BufferGeometry(), s = nose + 0.3, far = 13
    pool.setAttribute('position', new BufferAttribute(new Float32Array([s, 0.2, 0.9, s + far, 0.2, 3.4, s + far, 0.2, -3.4, s, 0.2, 0.9, s + far, 0.2, -3.4, s, 0.2, -0.9]), 3))
    pool.setAttribute('uv', new BufferAttribute(new Float32Array([0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0]), 2))
    const throwOn = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -16, uniforms: { lamps: SKY.lamps },
      vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float lamps; varying vec2 at; void main() { float side = 1.0 - abs(at.y * 2.0 - 1.0); gl_FragColor = vec4(vec3(1.0, 0.86, 0.62) * smoothstep(0.0, 0.6, side) * pow(max(0.0, 1.0 - at.x), 1.6) * smoothstep(0.0, 0.12, at.x) * 0.16 * lamps, 1.0); }',
    })
    return { front: pair(nose, high, out), back: pair(tail, low, out + apart), pool, throwOn, white: new MeshBasicMaterial({ color: new Color(6, 5, 3.6) }), red: new MeshBasicMaterial() }
  }, [nose, tail, high, low, out, apart, tall, round])
  useEffect(() => { for (const r of [front, back, beam]) if (r.current && of.current) r.current.instanceMatrix = of.current.instanceMatrix }, [of])
  useFrame(() => {
    const dark = SKY.lamps.value > 0.2
    for (const r of [front, beam]) if (r.current) r.current.visible = dark
    for (const r of [front, back, beam]) if (r.current && of.current) r.current.count = of.current.count
    for (const u of units) if (u.slot >= 0) back.current?.setColorAt(u.slot, u.braking ? BRAKING : dark ? RUNNING : OFF)
    if (back.current?.instanceColor) back.current.instanceColor.needsUpdate = true
  })
  return (
    <>
      <instancedMesh ref={front} args={[kit.front, kit.white, count]} frustumCulled={false} />
      <instancedMesh ref={back} args={[kit.back, kit.red, count]} frustumCulled={false} />
      <instancedMesh ref={beam} args={[kit.pool, kit.throwOn, count]} frustumCulled={false} />
    </>
  )
}
