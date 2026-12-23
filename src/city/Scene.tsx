import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  BackSide, Color, DirectionalLight, DynamicDrawUsage, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, 
  MeshLambertMaterial, Quaternion, ShaderMaterial, SphereGeometry, Vector3,
} from 'three'
import type { BufferGeometry, Material } from 'three'
import { player, useGame } from '../store'
import type { Quality } from '../store'
import type { Pt } from '../shared/geometry'
import { buildBuildings, seeded } from './buildings'
import type { City } from './data'
import { createFacades } from './facades'
import { cityMaterial, laceMaterial } from './materials'
import { buildMountain, plateauRim } from './mountain'
import { buildFixtures, carGeometry, createPath, personGeometry, taxiGeometry, walkLine } from './props'
import { buildGround, buildStreets } from './streets'

const UP = new Vector3(0, 1, 0)
/** Summer mid-afternoon: high in the north-west, so the mountain's city face is lit. */
const SUN = new Vector3(-0.42, 0.78, -0.5).normalize()
const HAZE = '#b9d3e6'

export function Scene({ city }: { city: City }) {
  const quality = useGame((s) => s.quality)
  const meshes = useMemo(() => {
    const buildings = buildBuildings(city, quality === 'low'), streets = buildStreets(city)
    return { ...buildings, ground: buildGround(city), streets, mountain: buildMountain(city.mountain), fixtures: buildFixtures(city) }
  }, [city, quality])
  const mats = useMemo(() => {
    const facades = createFacades(quality === 'high' ? 256 : 128)
    const layered = (n: number) => cityMaterial(facades, { polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n * 2 })
    return { facades, city: cityMaterial(facades), kerb: layered(1), road: layered(2), paint: layered(3), lace: laceMaterial(), rock: new MeshLambertMaterial({ vertexColors: true, flatShading: true }) }
  }, [quality])
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats])

  return (
    <>
      <fog attach="fog" args={[HAZE, 350, 15000]} />
      <hemisphereLight args={['#cfe6ff', '#b09c82', 2.1]} />
      <Sun quality={quality} />
      <Sky />
      <mesh geometry={meshes.mountain} material={mats.rock} />
      <mesh rotation-x={-Math.PI / 2} position={[0, -1, -2000]}>
        <planeGeometry args={[40000, 40000]} />
        <meshLambertMaterial color="#2f7fa6" />
      </mesh>
      <mesh geometry={meshes.ground} material={mats.city} receiveShadow />
      {meshes.streets.base.map((g) => <mesh key={g.id} geometry={g} material={mats.kerb} receiveShadow />)}
      {meshes.streets.top.map((g) => <mesh key={g.id} geometry={g} material={mats.road} receiveShadow />)}
      {meshes.streets.paint.map((g) => <mesh key={g.id} geometry={g} material={mats.paint} receiveShadow />)}
      {meshes.near.map((t) => <Tile key={t.close.id} tile={t} solid={mats.city} lace={mats.lace} reach={quality === 'high' ? 260 : 130} />)}
      {meshes.far.map((g) => <mesh key={g.id} geometry={g} material={mats.city} />)}
      {meshes.fixtures.map((g) => <mesh key={g.id} geometry={g} material={mats.city} castShadow receiveShadow />)}
      <Traffic city={city} material={mats.city} />
      <Parked city={city} material={mats.city} />
      <People city={city} material={mats.city} />
      <Tablecloth city={city} />
    </>
  )
}

type NearTile = ReturnType<typeof buildBuildings>['near'][number]

/** Shows balconies and mouldings close up, and plain walls further away. */
function Tile({ tile, solid, lace, reach }: { tile: NearTile; solid: Material; lace: Material; reach: number }) {
  const ref = useRef<Mesh>(null), trim = useRef<Mesh>(null)
  useFrame(() => {
    if (!ref.current) return
    const close = Math.hypot(player.x - tile.x, player.z - tile.z) - tile.radius < reach
    ref.current.geometry = close ? tile.close : tile.away
    if (trim.current) trim.current.visible = close
  })
  return (
    <>
      <mesh ref={ref} geometry={tile.close} material={solid} castShadow receiveShadow />
      {tile.lace && <mesh ref={trim} geometry={tile.lace} material={lace} castShadow />}
    </>
  )
}

/** The city stands still, so shadows are redrawn only when the player has moved on a little. */
function Sun({ quality }: { quality: Quality }) {
  const { gl } = useThree()
  const light = useRef<DirectionalLight>(null)
  const last = useRef<Pt>([Infinity, 0])
  useEffect(() => {
    gl.shadowMap.autoUpdate = false
    last.current = [Infinity, 0]
  }, [gl, quality])
  useFrame(() => {
    const l = light.current
    if (!l || quality !== 'high' || Math.hypot(player.x - last.current[0], player.z - last.current[1]) < 25) return
    last.current = [player.x, player.z]
    l.target.position.set(player.x, player.y, player.z)
    l.position.copy(l.target.position).addScaledVector(SUN, 400)
    l.target.updateMatrixWorld()
    gl.shadowMap.needsUpdate = true
  })
  return (
    <directionalLight
      key={quality} ref={light} color="#fff1d6" intensity={2.5} position={SUN.clone().multiplyScalar(400).toArray()}
      castShadow={quality === 'high'} shadow-mapSize={[2048, 2048]} shadow-bias={-0.0006} shadow-normalBias={0.25}
      shadow-camera-left={-150} shadow-camera-right={150} shadow-camera-top={150} shadow-camera-bottom={-150}
      shadow-camera-near={50} shadow-camera-far={800}
    />
  )
}

function Sky() {
  const { geometry, material } = useMemo(() => ({
    geometry: new SphereGeometry(18000, 24, 12),
    material: new ShaderMaterial({
      side: BackSide, depthWrite: false, fog: false,
      uniforms: { sun: { value: SUN }, high: { value: new Color('#2f77c4') }, low: { value: new Color(HAZE) } },
      vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 sun, high, low; varying vec3 d;
        void main() {
          vec3 n = normalize(d);
          vec3 c = mix(low, high, pow(clamp(n.y * 1.5, 0.0, 1.0), 0.6));
          float s = max(dot(n, sun), 0.0);
          c += vec3(1.0, 0.9, 0.7) * (pow(s, 900.0) * 3.0 + pow(s, 12.0) * 0.12);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  }), [])
  return <mesh geometry={geometry} material={material} renderOrder={-1} frustumCulled={false} />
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

const place = (m: Matrix4, x: number, y: number, z: number, dx: number, dz: number, scale = 1) =>
  m.compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(UP, Math.atan2(-dz, dx)), new Vector3(scale, scale, scale))

const PAINTS = ['#f2f2ef', '#c9ccd0', '#8b9096', '#2b2f36', '#9e2b2b', '#2c4f7c', '#e8e4da', '#5a6a5c']

type Spot = { x: number; z: number; dx: number; dz: number; colour: string }

function Parked({ city, material }: { city: City; material: Material }) {
  const { geometry, areas } = useMemo(() => {
    const spots: Spot[] = []
    const lined = ['Long Street', 'Loop Street', 'Bree Street', 'Church Street', 'Wale Street', 'Chiappini Street', 'Rose Street', 'Burg Street']
    for (const s of city.streets) {
      if (!s.name || !lined.includes(s.name) || s.width < 7) continue
      walkLine(s.line, 6.2, ([x, z], [dx, dz]) => {
        const r = seeded(x, z)
        for (const side of [-1, 1]) {
          if (r() < 0.5) continue
          const off = s.width / 2 - 1.05, px = x - dz * off * side, pz = z + dx * off * side
          // Keep corners clear.
          if (city.streets.some((o) => o.name !== s.name && o.kind !== 'service' && o.line.some((q) => Math.hypot(q[0] - px, q[1] - pz) < 13))) continue
          spots.push({ x: px, z: pz, dx, dz, colour: PAINTS[Math.floor(r() * PAINTS.length)] })
        }
      }, 5)
    }
    const areas = new Map<string, Spot[]>()
    for (const s of spots) {
      const key = `${Math.floor(s.x / 400)},${Math.floor(s.z / 400)}`
      areas.set(key, [...(areas.get(key) ?? []), s])
    }
    return { geometry: carGeometry(), areas: [...areas.values()] }
  }, [city])
  return areas.map((spots, i) => <ParkedArea key={i} city={city} spots={spots} geometry={geometry} material={material} />)
}

function ParkedArea({ city, spots, geometry, material }: { city: City; spots: Spot[]; geometry: BufferGeometry; material: Material }) {
  const setup = useMemo(() => (mesh: InstancedMesh) => {
    const m = new Matrix4()
    spots.forEach((s, i) => {
      mesh.setMatrixAt(i, place(m, s.x, city.ground.heightAt(s.x, s.z) + 0.08, s.z, s.dx, s.dz))
      mesh.setColorAt(i, new Color(s.colour))
    })
  }, [spots, city])
  return <Instances geometry={geometry} material={material} count={spots.length} setup={setup} />
}

/** Minibus taxis run up Long Street with the one-way traffic, and brake for the player. */
function Traffic({ city, material }: { city: City; material: Material }) {
  const count = 6
  const ref = useRef<InstancedMesh>(null)
  const { geometry, path, cars } = useMemo(() => {
    const path = createPath(city.route)
    return { geometry: taxiGeometry(), path, cars: Array.from({ length: count }, (_, i) => ({ d: (path.length * (i + 0.35)) / count, speed: 7, lane: i % 2 ? 1.6 : -1.6 })) }
  }, [city])
  const m = useMemo(() => new Matrix4(), [])
  useFrame((_, raw) => {
    const mesh = ref.current
    if (!mesh) return
    const dt = Math.min(raw, 0.05)
    cars.forEach((car, i) => {
      const at = path.sample(car.d)
      const x = at.x - at.dz * car.lane, z = at.z + at.dx * car.lane
      const ahead = (player.x - x) * at.dx + (player.z - z) * at.dz, beside = Math.abs((player.x - x) * at.dz - (player.z - z) * at.dx)
      const wait = ahead > -3 && ahead < 9 && beside < 1.8
      car.speed += ((wait ? 0 : 7 + (i % 3)) - car.speed) * Math.min(1, dt * (wait ? 6 : 1.2))
      car.d = (car.d + car.speed * dt) % path.length
      mesh.setMatrixAt(i, place(m, x, city.ground.heightAt(x, z) + 0.08, z, at.dx, at.dz))
    })
    mesh.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[geometry, material, count]} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage} />
}

const SHIRTS = ['#d9483b', '#f0b429', '#2f8f83', '#4a6fb5', '#f3efe6', '#7a4fa3', '#e07a9b', '#3b3f46']

function People({ city, material }: { city: City; material: Material }) {
  const count = 44
  const ref = useRef<InstancedMesh>(null)
  const { geometry, path, walkers } = useMemo(() => {
    const path = createPath(city.route), r = seeded(3, 7)
    const walkers = Array.from({ length: count }, () => ({
      d: r() * path.length, side: (r() > 0.5 ? 1 : -1) * (6.6 + r() * 1), speed: (r() > 0.5 ? 1 : -1) * (1.1 + r() * 0.6), size: 0.92 + r() * 0.14, step: r() * 6,
    }))
    return { geometry: personGeometry(), path, walkers }
  }, [city])
  const m = useMemo(() => new Matrix4(), [])
  useEffect(() => {
    walkers.forEach((_, i) => ref.current?.setColorAt(i, new Color(SHIRTS[i % SHIRTS.length])))
    if (ref.current?.instanceColor) ref.current.instanceColor.needsUpdate = true
  }, [walkers])
  useFrame(({ clock }, raw) => {
    const mesh = ref.current
    if (!mesh) return
    walkers.forEach((w, i) => {
      w.d += w.speed * Math.min(raw, 0.05)
      const at = path.sample(w.d), way = Math.sign(w.speed)
      const x = at.x - at.dz * w.side, z = at.z + at.dx * w.side
      const hidden = city.collider.solidAt(x, 0, z)
      const bob = Math.abs(Math.sin(clock.elapsedTime * 5 + w.step)) * 0.05
      mesh.setMatrixAt(i, place(m, x, city.ground.heightAt(x, z) + bob, z, at.dx * way, at.dz * way, hidden ? 0.0001 : w.size))
    })
    mesh.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[geometry, material, count]} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage} />
}

/** The cloud that lies on Table Mountain when the south-easter blows, spilling over the front edge. */
function Tablecloth({ city }: { city: City }) {
  const ref = useRef<InstancedMesh>(null)
  const { geometry, material, puffs } = useMemo(() => {
    const r = seeded(11, 5)
    const puffs = plateauRim(city.mountain).flatMap((p) => Array.from({ length: 5 }, (_, i) => ({
      x: p.x + (r() - 0.5) * 120, y: p.y + 15 + r() * 22 - (i > 3 ? 45 + r() * 45 : 0), z: p.z + (i > 3 ? -25 - r() * 30 : r() * 420),
      w: 60 + r() * 70, h: 26 + r() * 34, phase: r() * 6.3,
    })))
    return { geometry: new IcosahedronGeometry(1, 1), material: new MeshLambertMaterial({ color: '#ffffff', emissive: '#8fa3b5', emissiveIntensity: 0.55 }), puffs }
  }, [city])
  const tools = useMemo(() => ({ m: new Matrix4(), p: new Vector3(), q: new Quaternion(), s: new Vector3() }), [])
  useFrame(({ clock }) => {
    const mesh = ref.current
    if (!mesh) return
    const { m, p, q, s } = tools, t = clock.elapsedTime * 0.12
    puffs.forEach((c, i) => {
      const k = Math.sin(t + c.phase)
      mesh.setMatrixAt(i, m.compose(p.set(c.x + k * 18, c.y + k * 4, c.z), q, s.set(c.w * (1 + k * 0.12), c.h * (1 + k * 0.18), c.w * 0.8)))
    })
    mesh.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[geometry, material, puffs.length]} frustumCulled={false} />
}
