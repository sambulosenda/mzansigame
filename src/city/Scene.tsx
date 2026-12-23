import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  BackSide, Color, CubeCamera, DynamicDrawUsage, HalfFloatType, InstancedBufferAttribute, InstancedMesh, LinearMipmapLinearFilter,
  Matrix4, Mesh, PlaneGeometry, Quaternion, ShaderMaterial, SphereGeometry, Vector3, WebGLCubeRenderTarget,
} from 'three'
import type { BufferGeometry, Material, Texture } from 'three'
import { STRIDE, daytime, player, useGame, view } from '../store'
import type { Pt } from '../shared/geometry'
import type { Assets } from './assets'
import { buildBuildings, seeded } from './buildings'
import type { City } from './data'
import { cityMaterial, laceMaterial, leafMaterial } from './materials'
import { Patches, place } from './moving'
import { buildMountain, mountainMaterial, plateauRim } from './mountain'
import { Post } from './Post'
import { Light } from './Lighting'
import { SKY, WIND } from './daylight'
import { Weather } from './Weather'
import { useDressed } from '../life/dress'
import { LifeWorld } from '../life/World'
import { strideTurn } from './gait'
import { carGeometry, personGeometry } from './loft'
import type { PersonKind } from './loft'
import { parkedCars } from './parked'
import type { ParkedCar } from './parked'
import { buildFixtures, createPath } from './props'
import { RobotLights } from './RobotLights'
import { PAVEMENT, ROAD, buildGround, buildStreets } from './streets'

const HAZE = '#b4cbe0'

export function Scene({ city, assets }: { city: City; assets: Assets }) {
  const meshes = useMemo(() => ({
    ...buildBuildings(city), ground: buildGround(city), streets: buildStreets(city), mountain: buildMountain(city.mountain), fixtures: buildFixtures(city),
  }), [city])
  /** What windows and paintwork reflect. Shared by every material, so it can be swapped in one place. */
  const street = useMemo<{ value: Texture | null }>(() => ({ value: null }), [])
  const mats = useMemo(() => {
    const layered = (n: number) => cityMaterial(assets.surfaces, street, { polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n * 2 })
    return { city: cityMaterial(assets.surfaces, street), kerb: layered(1), road: layered(2), paint: layered(3), lace: laceMaterial(), leaves: leafMaterial(), crowd: cityMaterial(assets.surfaces, street, {}, 'each'), player: cityMaterial(assets.surfaces, street, {}, STRIDE), rock: mountainMaterial(assets.aerial, assets.surfaces) }
  }, [assets, street])
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats])

  return (
    <>
      <fog attach="fog" args={[HAZE, 300, 26000]} />
      <Light city={city} assets={assets} />
      <Weather city={city} />
      <Dome assets={assets} />
      <mesh geometry={meshes.mountain} material={mats.rock} />
      <mesh rotation-x={-Math.PI / 2} position={[0, -1, -2000]}>
        <planeGeometry args={[40000, 40000]} />
        <meshStandardMaterial color="#1d4a63" roughness={0.25} />
      </mesh>
      <mesh geometry={meshes.ground} material={mats.city} receiveShadow />
      {meshes.streets.base.map((g) => <mesh key={g.id} geometry={g} material={mats.kerb} receiveShadow />)}
      {meshes.streets.top.map((g) => <mesh key={g.id} geometry={g} material={mats.road} receiveShadow />)}
      {meshes.streets.paint.map((g) => <mesh key={g.id} geometry={g} material={mats.paint} receiveShadow />)}
      {meshes.near.map((t) => <Tile key={t.away.id} tile={t} solid={mats.city} lace={mats.lace} reach={assets.phone ? 60 : 110} />)}
      {meshes.far.map((g) => <mesh key={g.id} geometry={g} material={mats.city} />)}
      {meshes.fixtures.map((g) => <mesh key={g.solid.id} geometry={g.solid} material={mats.city} castShadow receiveShadow />)}
      {meshes.fixtures.map((g) => g.leaves && <mesh key={g.leaves.id} geometry={g.leaves} material={mats.leaves} castShadow receiveShadow />)}
      <LifeWorld city={city} assets={assets} street={street} solid={mats.city} crowd={mats.crowd} />
      <Parked city={city} material={mats.city} />
      <People city={city} material={mats.crowd} />
      <Body material={mats.player} />
      <RobotLights city={city} lamps={SKY.lamps} />
      <Tablecloth city={city} />
      <Mirror street={street} size={assets.phone ? 128 : 256} />
      <Post phone={assets.phone} />
    </>
  )
}

type NearTile = ReturnType<typeof buildBuildings>['near'][number]

/** At most one tile a frame is built in full, so walking stays smooth; the first frames build all at once. */
const building = { frame: -1, warm: 0 }

/** Shows real windows, balconies and mouldings close up, and plain walls further away. */
function Tile({ tile, solid, lace, reach }: { tile: NearTile; solid: Material; lace: Material; reach: number }) {
  const ref = useRef<Mesh>(null), trim = useRef<Mesh>(null)
  const full = useRef<ReturnType<NearTile['close']> | null>(null)
  const drop = () => {
    full.current?.solid.dispose()
    full.current?.lace?.dispose()
    full.current = null
  }
  useEffect(() => drop, [])
  useFrame(({ gl }) => {
    if (!ref.current || !trim.current) return
    const gap = Math.hypot(player.x - tile.x, player.z - tile.z) - tile.radius
    if (gap < reach && !full.current) {
      const now = gl.info.render.frame
      if (building.frame === now && building.warm > 60) return
      building.frame = now
      building.warm++
      full.current = tile.close()
      gl.shadowMap.needsUpdate = true
    } else if (gap > reach * 1.4 && full.current) drop()
    const f = full.current
    ref.current.geometry = f ? f.solid : tile.away
    trim.current.visible = !!f?.lace
    if (f?.lace) trim.current.geometry = f.lace
  }, -0.5)
  return (
    <>
      <mesh ref={ref} geometry={tile.away} material={solid} castShadow receiveShadow />
      <mesh ref={trim} material={lace} castShadow receiveShadow visible={false} />
    </>
  )
}

function Dome({ assets }: { assets: Assets }) {
  const { geometry, material } = useMemo(() => ({
    geometry: new SphereGeometry(18000, 48, 24),
    material: new ShaderMaterial({
      side: BackSide, depthWrite: false, fog: false,
      uniforms: { picture: { value: assets.dome }, turn: SKY.turn, haze: SKY.haze, sun: SKY.sun, tint: SKY.tint, dusk: SKY.dusk, lamps: SKY.lamps, high: { value: assets.sky.sun.y } },
      vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D picture; uniform vec3 haze, sun, tint, dusk; uniform float turn, lamps, high; varying vec3 d;
        float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
        void main() {
          vec3 n = normalize(d);
          float u = atan(n.z, n.x) / 6.2831853 + 0.5 - turn;
          vec3 c = textureGrad(picture, vec2(u, asin(clamp(n.y, 0.0, 1.0)) / 1.5707963), vec2(0.0), vec2(0.0)).rgb;
          // The picture was toned for a screen; open the bright end up again.
          c = mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 0.82);
          c = c * 1.25 / (1.1 - 0.72 * c);
          // The sun in the picture stays high, so fade its glare as the real one sinks.
          vec2 level = normalize(sun.xz + 1e-4);
          vec3 printed = normalize(vec3(level.x * sqrt(1.0 - high * high), high, level.y * sqrt(1.0 - high * high)));
          float glare = smoothstep(0.86, 0.99, dot(n, printed)) * smoothstep(0.0, 0.25, high - sun.y);
          c = mix(c, vec3(0.32, 0.46, 0.7), glare) * tint;
          c = mix(haze, c, smoothstep(-0.01, 0.12, n.y));
          float toward = max(dot(normalize(n.xz + 1e-4), level), 0.0);
          c += dusk * (0.18 + 0.82 * pow(toward, 3.0)) * exp(-max(n.y, 0.0) * 5.0);
          c += mix(vec3(1.0, 0.86, 0.62), vec3(1.0, 0.45, 0.15), (1.0 - smoothstep(0.05, 0.35, sun.y))) * pow(max(dot(n, sun), 0.0), 1200.0) * 18.0 * smoothstep(-0.05, 0.0, sun.y);
          // Stars, thinned out near the horizon by the city's own light.
          vec3 cell = floor(n * 170.0);
          float star = step(0.9965, hash(cell)) * (1.0 - smoothstep(0.1, 0.45, length(fract(n * 170.0) - 0.5)));
          c += star * hash(cell + 7.0) * 0.5 * smoothstep(0.75, 1.0, lamps) * smoothstep(0.08, 0.5, n.y) * (1.0 - smoothstep(0.02, 0.1, tint.g));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  }), [assets])
  return <mesh geometry={geometry} material={material} renderOrder={-1} frustumCulled={false} />
}

/** Photographs the street in all directions as the player walks, for glass and paint to reflect. */
function Mirror({ street, size }: { street: { value: Texture | null }; size: number }) {
  const { gl, scene } = useThree()
  const last = useRef<Pt>([Infinity, 0])
  const shots = useRef(0), when = useRef(0), power = useRef(1)
  const eyes = useMemo(() => [0, 1].map(() => new CubeCamera(0.5, 20000, new WebGLCubeRenderTarget(size, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter }))), [size])
  useEffect(() => () => eyes.forEach((e) => e.renderTarget.dispose()), [eyes])
  useFrame(() => {
    // Two pictures take turns, because a surface can't reflect the picture it is being drawn into.
    if (shots.current > 1 && Math.hypot(player.x - last.current[0], player.z - last.current[1]) < 18 && Math.abs(daytime.minutes - when.current) < 25 && Math.abs(SKY.mains.value - power.current) < 0.8) return
    power.current = SKY.mains.value
    when.current = daytime.minutes
    last.current = [player.x, player.z]
    const eye = eyes[shots.current++ % 2]
    eye.position.set(player.x, player.y + 2.6, player.z)
    eye.update(gl, scene)
    street.value = eye.renderTarget.texture
  }, 0.5)
  return null
}

function Instances({ geometry, material, count, setup, shadow = true }: {
  geometry: BufferGeometry; material: Material; count: number; setup: (mesh: InstancedMesh) => void; shadow?: boolean
}) {
  const ref = useRef<InstancedMesh>(null)
  useEffect(() => {
    if (!ref.current) return
    setup(ref.current)
    ref.current.instanceMatrix.needsUpdate = true
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true
    ref.current.computeBoundingSphere()
  }, [setup])
  return <instancedMesh ref={ref} args={[geometry, material, count]} castShadow={shadow} />
}

const SHAPES = ['hatch', 'sedan', 'suv'] as const

function Parked({ city, material }: { city: City; material: Material }) {
  const { shapes, areas } = useMemo(() => {
    const { cars: spots } = parkedCars(city)
    const areas = new Map<string, ParkedCar[]>()
    for (const s of spots) {
      const key = `${Math.floor(s.x / 400)},${Math.floor(s.z / 400)}`
      areas.set(key, [...(areas.get(key) ?? []), s])
    }
    return { shapes: SHAPES.map((shape) => carGeometry(shape)), areas: [...areas.values()] }
  }, [city])
  return areas.flatMap((spots, i) => shapes.map((geometry, k) => {
    const some = spots.filter((_, n) => n % shapes.length === k)
    return some.length > 0 && <ParkedArea key={`${i}-${k}`} city={city} spots={some} geometry={geometry} material={material} />
  }))
}

function ParkedArea({ city, spots, geometry, material }: { city: City; spots: ParkedCar[]; geometry: BufferGeometry; material: Material }) {
  const setup = useMemo(() => (mesh: InstancedMesh) => {
    const m = new Matrix4()
    spots.forEach((s, i) => {
      mesh.setMatrixAt(i, place(m, s.x, city.ground.heightAt(s.x, s.z) + ROAD, s.z, s.dx, s.dz))
      mesh.setColorAt(i, new Color(s.colour))
    })
  }, [spots, city])
  return <Instances geometry={geometry} material={material} count={spots.length} setup={setup} />
}

const SHIRTS = ['#d9483b', '#f0b429', '#2f8f83', '#4a6fb5', '#f3efe6', '#7a4fa3', '#e07a9b', '#3b3f46']

const KINDS: PersonKind[] = ['man', 'woman', 'jacket', 'skirt']
function People({ city, material }: { city: City; material: Material }) {
  const path = useMemo(() => createPath(city.route), [city])
  return KINDS.map((kind, i) => <Crowd key={kind} city={city} material={material} path={path} kind={kind} seed={i + 3} />)
}

/** People with somewhere to be. Everyone has their own pace, line and stride, and steps aside for the player. */
function Crowd({ city, material, path, kind, seed }: { city: City; material: Material; path: ReturnType<typeof createPath>; kind: PersonKind; seed: number }) {
  const count = 14
  const ref = useRef<InstancedMesh>(null)
  const { geometry, gait, walkers } = useMemo(() => {
    const r = seeded(seed, 7), man = kind === 'man' || kind === 'jacket'
    const walkers = Array.from({ length: count }, () => ({
      d: r() * path.length, side: (r() > 0.5 ? 1 : -1) * (6.6 + r() * 0.7), way: r() > 0.5 ? 1 : -1, pace: 1.1 + r() * 0.45, speed: 1.2, size: (man ? 0.98 : 0.92) + r() * 0.08,
      phase: r() * 6, drift: r() * 9, dodge: 0, x: NaN, z: 0, dx: 1, dz: 0,
    }))
    const geometry = personGeometry(kind), gait = new InstancedBufferAttribute(new Float32Array(count * 3), 3)
    gait.setUsage(DynamicDrawUsage)
    geometry.setAttribute('gait', gait)
    return { geometry, gait, walkers }
  }, [path, kind, seed])
  const m = useMemo(() => new Matrix4(), [])
  useEffect(() => {
    walkers.forEach((_, i) => ref.current?.setColorAt(i, new Color(SHIRTS[(i * 3 + seed) % SHIRTS.length])))
    if (ref.current?.instanceColor) ref.current.instanceColor.needsUpdate = true
  }, [walkers, seed])
  useFrame((_, raw) => {
    const mesh = ref.current
    if (!mesh) return
    const dt = Math.min(raw, 0.05)
    walkers.forEach((w, i) => {
      const at = path.sample(w.d), px = player.x - w.x, pz = player.z - w.z, near = Math.hypot(px, pz), ahead = px * w.dx + pz * w.dz
      // Someone in the way: slow down and pass on the other side of them.
      const meet = near < 3 && ahead > -0.3 && !view.ride, right = px * -w.dz + pz * w.dx
      w.speed += ((meet && near < 1.3 ? w.pace * 0.5 : w.pace) - w.speed) * Math.min(1, dt * 3)
      w.dodge += ((meet ? (right > 0 ? -0.75 : 0.75) * w.way : 0) - w.dodge) * Math.min(1, dt * 2.2)
      w.d += w.speed * w.way * dt
      const line = w.side + Math.sin(w.d * 0.09 + w.drift) * 0.3 + w.dodge
      const x = at.x - at.dz * line, z = at.z + at.dx * line, step = Math.hypot(x - w.x, z - w.z)
      if (step < 1) {
        // Face the way the feet are really going, turning a little at a time.
        if (step > 1e-4) {
          const k = Math.min(1, dt * 6), tx = w.dx + ((x - w.x) / step - w.dx) * k, tz = w.dz + ((z - w.z) / step - w.dz) * k, len = Math.hypot(tx, tz) || 1
          w.dx = tx / len; w.dz = tz / len
        }
        w.phase = (w.phase + strideTurn(step / w.size, w.speed)) % (Math.PI * 2)
      } else { w.dx = at.dx * w.way; w.dz = at.dz * w.way }
      w.x = x; w.z = z
      gait.setXYZ(i, w.phase, 1, w.speed)
      const hidden = city.collider.solidAt(x, 0, z)
      mesh.setMatrixAt(i, place(m, x, city.ground.heightAt(x, z) + PAVEMENT, z, w.dx, w.dz, hidden ? 0.0001 : w.size))
    })
    gait.needsUpdate = true
    mesh.instanceMatrix.needsUpdate = true
  })
  return <><instancedMesh ref={ref} args={[geometry, material, count]} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage} /><Patches of={ref} count={count} size={[1, 0.9]} /></>
}

/** The player's own body. */
function Body({ material }: { material: Material }) {
  const ref = useRef<InstancedMesh>(null)
  const bare = useGame((s) => s.bare || s.hidden)
  const outfit = useDressed(), geometry = useMemo(() => personGeometry('player', true, outfit), [outfit])
  useEffect(() => () => geometry.dispose(), [geometry])
  const m = useMemo(() => new Matrix4(), [])
  useFrame(() => {
    if (!ref.current) return
    const s = view.stand
    ref.current.setMatrixAt(0, s ? place(m, ...s.at, ...s.face) : place(m, player.x, player.y + player.step, player.z, Math.sin(player.facing), -Math.cos(player.facing)))
    ref.current.instanceMatrix.needsUpdate = true
  })
  return <group visible={!bare}><instancedMesh ref={ref} args={[undefined, material, 1]} geometry={geometry} frustumCulled={false} /><Patches of={ref} count={1} size={[1, 0.9]} /></group>
}

/** The cloud that lies on Table Mountain when the south-easter blows, spilling over the front edge. */
function Tablecloth({ city }: { city: City }) {
  const ref = useRef<InstancedMesh>(null)
  const { geometry, material, puffs } = useMemo(() => {
    const r = seeded(11, 5)
    const puffs = plateauRim(city.mountain).flatMap((p) => Array.from({ length: 10 }, (_, i) => ({
      x: p.x + (r() - 0.5) * 150, y: p.y + (i === 4 ? -20 - r() * 35 : 12 + r() * 28), z: p.z + (i === 4 ? -30 - r() * 25 : i > 4 ? 0 : r() * 380),
      w: 190 + r() * 170, h: 45 + r() * 45, seed: r() * 50, spill: i > 4 ? 1 : 0,
    })))
    const geometry = new PlaneGeometry(1, 1)
    geometry.setAttribute('seed', new InstancedBufferAttribute(new Float32Array(puffs.map((p) => p.seed)), 1))
    geometry.setAttribute('spill', new InstancedBufferAttribute(new Float32Array(puffs.map((p) => p.spill)), 1))
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, uniforms: { time: { value: 0 }, wind: WIND.strength, amount: WIND.cloud, haze: SKY.haze, tint: SKY.tint },
      vertexShader: `attribute float seed, spill; uniform float time, amount; varying vec2 at; varying float s, part;
        void main() {
          at = uv; s = seed;
          // In a south-easter the cloth thickens, pours over the edge and melts away as it falls.
          float fall = fract(time * 0.014 + seed * 7.31), blow = smoothstep(0.95, 1.5, amount), pour = spill * blow;
          part = smoothstep(0.0, 0.7, amount * 1.2 - fract(seed * 3.17) * 0.5) * mix(1.0 - spill, smoothstep(0.0, 0.12, fall) * (1.0 - smoothstep(0.35, 1.0, fall)), pour) * (1.0 + 0.5 * blow);
          vec4 c = modelViewMatrix * (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0) + vec4(0.0, 35.0 - 260.0 * fall * fall, 40.0 - 190.0 * fall, 0.0) * pour);
          // Drawn a little nearer, so the rock it lies against doesn't slice it.
          c.xyz *= 1.0 - 220.0 * blow / max(length(c.xyz), 400.0);
          c.xy += position.xy * vec2(length(instanceMatrix[0]), length(instanceMatrix[1]) * (1.0 + 0.7 * blow));
          gl_Position = projectionMatrix * c;
        }`,
      fragmentShader: `uniform float time; uniform vec3 haze, tint; varying vec2 at; varying float s, part;
        float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          vec2 p = at - 0.5, q = at * vec2(5.0, 2.4) + s + vec2(time * 0.05, time * 0.02);
          float n = noise(q) * 0.5 + noise(q * 2.3) * 0.3 + noise(q * 5.1) * 0.2;
          float a = (1.0 - smoothstep(0.1, 0.5, length(p) + (n - 0.5) * 0.45)) * 0.75;
          vec3 c = mix(vec3(0.5, 0.57, 0.68), vec3(1.0, 0.98, 0.94), smoothstep(-0.35, 0.3, p.y + (n - 0.5) * 0.6));
          gl_FragColor = vec4(mix(c * max(tint, vec3(0.03, 0.035, 0.05)), haze, 0.22), a * min(1.0, part));
        }`,
    })
    return { geometry, material, puffs }
  }, [city])
  useEffect(() => {
    const m = new Matrix4()
    puffs.forEach((c, i) => ref.current?.setMatrixAt(i, m.compose(new Vector3(c.x, c.y, c.z), new Quaternion(), new Vector3(c.w, c.h, 1))))
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true
  }, [puffs])
  // Faster in a gale, without jumping when the wind changes.
  useFrame((_, dt) => { material.uniforms.time.value += Math.min(dt, 0.05) * (0.6 + 1.6 * WIND.strength.value); if (ref.current) ref.current.visible = WIND.cloud.value > 0.02 })
  return <instancedMesh ref={ref} args={[geometry, material, puffs.length]} frustumCulled={false} />
}
