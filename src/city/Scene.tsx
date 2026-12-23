import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  BackSide, Color, CubeCamera, DirectionalLight, DynamicDrawUsage, HalfFloatType, IcosahedronGeometry, InstancedMesh, LinearMipmapLinearFilter,
  Matrix4, Mesh, MeshLambertMaterial, PMREMGenerator, Quaternion, ShaderMaterial, SphereGeometry, Vector3, WebGLCubeRenderTarget,
} from 'three'
import type { BufferGeometry, Material, Texture } from 'three'
import { player } from '../store'
import type { Pt } from '../shared/geometry'
import type { Assets } from './assets'
import { buildBuildings, seeded } from './buildings'
import type { City } from './data'
import { cityMaterial, laceMaterial } from './materials'
import { buildMountain, mountainMaterial, plateauRim } from './mountain'
import { Post } from './Post'
import { buildFixtures, carGeometry, createPath, personGeometry, taxiGeometry, walkLine } from './props'
import { PAVEMENT, ROAD, buildGround, buildStreets } from './streets'

const UP = new Vector3(0, 1, 0)
const HAZE = '#b4cbe0'

export function Scene({ city, assets }: { city: City; assets: Assets }) {
  const meshes = useMemo(() => ({
    ...buildBuildings(city), ground: buildGround(city), streets: buildStreets(city), mountain: buildMountain(city.mountain), fixtures: buildFixtures(city),
  }), [city])
  /** What windows and paintwork reflect. Shared by every material, so it can be swapped in one place. */
  const street = useMemo<{ value: Texture | null }>(() => ({ value: null }), [])
  const mats = useMemo(() => {
    const layered = (n: number) => cityMaterial(assets.surfaces, street, { polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n * 2 })
    return { city: cityMaterial(assets.surfaces, street), kerb: layered(1), road: layered(2), paint: layered(3), lace: laceMaterial(), rock: mountainMaterial(assets.aerial, assets.surfaces) }
  }, [assets, street])
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats])

  return (
    <>
      <fog attach="fog" args={[HAZE, 250, 17000]} />
      <Light assets={assets} />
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
      {meshes.fixtures.map((g) => <mesh key={g.id} geometry={g} material={mats.city} castShadow receiveShadow />)}
      <Traffic city={city} material={mats.city} />
      <Parked city={city} material={mats.city} />
      <People city={city} material={mats.city} />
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

/** Photographed sky light plus one sun. The city stands still, so shadows are redrawn only as the player moves. */
function Light({ assets }: { assets: Assets }) {
  const { gl, scene } = useThree()
  const light = useRef<DirectionalLight>(null)
  const last = useRef<Pt>([Infinity, 0])
  const reach = assets.phone ? 70 : 110
  useEffect(() => {
    const maker = new PMREMGenerator(gl)
    const soft = maker.fromEquirectangular(assets.sky.light)
    scene.environment = soft.texture
    scene.environmentIntensity = 0.95
    maker.dispose()
    gl.shadowMap.autoUpdate = false
    last.current = [Infinity, 0]
    return () => { scene.environment = null; soft.dispose() }
  }, [gl, scene, assets])
  useFrame(() => {
    const l = light.current
    if (!l || Math.hypot(player.x - last.current[0], player.z - last.current[1]) < 12) return
    last.current = [player.x, player.z]
    // Look a little ahead of the player, where most of the picture is.
    l.target.position.set(player.x + Math.sin(player.facing) * reach * 0.45, player.y, player.z - Math.cos(player.facing) * reach * 0.45)
    l.position.copy(l.target.position).addScaledVector(assets.sky.sun, 300)
    l.target.updateMatrixWorld()
    gl.shadowMap.needsUpdate = true
  })
  const map = assets.phone ? 2048 : 4096
  return (
    <directionalLight
      ref={light} color="#ffeacb" intensity={4.6} castShadow shadow-mapSize={[map, map]} shadow-bias={-0.0003} shadow-normalBias={0.05} shadow-radius={2}
      shadow-camera-left={-reach} shadow-camera-right={reach} shadow-camera-top={reach} shadow-camera-bottom={-reach}
      shadow-camera-near={20} shadow-camera-far={600}
    />
  )
}

function Dome({ assets }: { assets: Assets }) {
  const { geometry, material } = useMemo(() => ({
    geometry: new SphereGeometry(18000, 48, 24),
    material: new ShaderMaterial({
      side: BackSide, depthWrite: false, fog: false,
      uniforms: { picture: { value: assets.dome }, turn: { value: assets.sky.turn }, haze: { value: new Color(HAZE) }, sun: { value: assets.sky.sun } },
      vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D picture; uniform vec3 haze, sun; uniform float turn; varying vec3 d;
        void main() {
          vec3 n = normalize(d);
          float u = atan(n.z, n.x) / 6.2831853 + 0.5 - turn;
          vec3 c = textureGrad(picture, vec2(u, asin(clamp(n.y, 0.0, 1.0)) / 1.5707963), vec2(0.0), vec2(0.0)).rgb;
          // The picture was toned for a screen; open the bright end up again.
          c = c * 0.95 / (1.08 - 0.75 * c);
          c = mix(haze, c, smoothstep(-0.01, 0.12, n.y));
          c += vec3(1.0, 0.86, 0.62) * pow(max(dot(n, sun), 0.0), 1200.0) * 18.0;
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
  const shots = useRef(0)
  const eyes = useMemo(() => [0, 1].map(() => new CubeCamera(0.5, 20000, new WebGLCubeRenderTarget(size, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter }))), [size])
  useEffect(() => () => eyes.forEach((e) => e.renderTarget.dispose()), [eyes])
  useFrame(() => {
    // Two pictures take turns, because a surface can't reflect the picture it is being drawn into.
    if (shots.current > 1 && Math.hypot(player.x - last.current[0], player.z - last.current[1]) < 18) return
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
      mesh.setMatrixAt(i, place(m, s.x, city.ground.heightAt(s.x, s.z) + ROAD, s.z, s.dx, s.dz))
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
      mesh.setMatrixAt(i, place(m, x, city.ground.heightAt(x, z) + ROAD, z, at.dx, at.dz))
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
      mesh.setMatrixAt(i, place(m, x, city.ground.heightAt(x, z) + PAVEMENT + bob, z, at.dx * way, at.dz * way, hidden ? 0.0001 : w.size))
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
