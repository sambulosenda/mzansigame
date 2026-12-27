import { useFrame, useThree } from '@react-three/fiber'
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type { ReactNode } from 'react'
import {
  BackSide, BoxGeometry, Color, CubeCamera, DynamicDrawUsage, HalfFloatType, InstancedBufferAttribute, InstancedMesh, LinearMipmapLinearFilter,
  Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Quaternion, ShaderMaterial, SphereGeometry, Vector3, WebGLCubeRenderTarget,
} from 'three'
import type { BufferGeometry, Group, Material, Texture } from 'three'
import { STRIDE, daytime, player, useGame, view } from '../store'
import type { Pt } from '../shared/geometry'
import type { Assets } from './assets'
import { buildBuildings, seeded } from './buildings'
import type { NearTile } from './buildings'
import { extra, finish as extras } from './finish'
import type { City } from './data'
import { coarse } from './coarse'
import { cityMaterial, laceMaterial, leafMaterial } from './materials'
import { Patches, place, shade, shadeGeometry, stand } from './moving'
import { buildMountain, mountainMaterial, plateauRim } from './mountain'
import { Post } from './Post'
import { Light } from './Lighting'
import { SKY, WIND } from './daylight'
import { Weather } from './Weather'
import { useDressed } from '../life/dress'
import { LifeWorld } from '../life/World'
import { shared } from '../friends/shared'
import { boundsOf } from '../player/bounds'
import { strideTurn } from './gait'
import { tripOf, useLife } from '../life/store'
import { Figure, bodies, manned, openPoses, waits } from './poses'
import { axlesOf, carGeometry, farCar, isElder, isMan, WALKERS, personGeometry } from './loft'
import type { PersonKind } from './loft'
import { parkedCars } from './parked'
import { Bystanders } from './Bystanders'
import { buildWalks } from './walks'
import type { Walk } from './walks'
import type { Path } from './props'
import type { Stance } from './moving'
import type { ParkedCar } from './parked'
import { buildFixtures, createPath } from './props'
import { SHADED, shading, sight } from './sight'
import { RobotLights } from './RobotLights'
import { MOST, OFF, crossingAt, crossingsOn, kerbAhead, strollTo } from './kerbs'
import type { Crossing, Stroll } from './kerbs'
import { manFor, robotClock, untilWalk } from './robots'
import { afoot, downed, look, passers, stir, traffic } from './vehicles'
import type { Passer } from './vehicles'
import { clearOf, createLane, onWay, reachable, weave } from './weave'
import type { Lane, Weaver } from './weave'
import { fall } from '../player/road'
import { KINDS, byMosque } from '../physics/things'
import { Fall } from '../physics/fall'
import { flashing, rocking, settleParked } from './rocking'
import { jump, shown as leaping } from '../player/jump'
import { play } from '../sound/mixer'
import { hands, me } from '../player/me'
import { floorOf } from '../physics/floor'
import { Loose } from '../physics/Loose'
import { soles } from './skeleton'
import { PAVEMENT, ROAD, buildGround, buildStreets } from './streets'

const HAZE = '#b4cbe0'

/** Ground and solid things a place draws itself. */
export type Own = { ground: BufferGeometry[]; fixtures: { solid: BufferGeometry; leaves: BufferGeometry | null }[] }
const NONE: Own = { ground: [], fixtures: [] }

/** A part of the city: its ground, buildings, light, weather and people. What is particular to one place goes in `children`. */
export function Stage({ city, assets, walks, own = NONE, children }: { city: City; assets: Assets; /** Where people walk, other than along Long Street. */ walks: Walk[]; /** What only this place has, for light to bounce off. */ own?: Own; children: (mats: Mats) => ReactNode }) {
  const meshes = useMemo(() => ({ ...buildBuildings(city), streets: city.away ? buildStreets(city.away.land, LAWN) : buildStreets(city), mountain: buildMountain(city.mountain), fixtures: buildFixtures(city) }), [city])
  /** What windows and paintwork reflect. Shared by every material, so it can be swapped in one place. */
  const street = useMemo<{ value: Texture | null }>(() => ({ value: null }), [])
  const mats = useMemo(() => materials(assets, street, !!city.away), [assets, street, city])
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats])
  useFrame((_, dt) => openPoses(Math.min(dt, 0.05)), -10)
  const all = useRef<Group>(null)
  // Computers can have more light and finer shadows.
  const fine = useGame((s) => s.fine) && extras.parts
  const lit = useMemo(() => ({ ground: [...meshes.streets.base, ...meshes.streets.top, ...own.ground], fixtures: [...meshes.fixtures, ...meshes.fixtures.flatMap((f) => f.plain ?? []), ...own.fixtures] }), [meshes, own])
  // Hands the graphics memory back when the player leaves for another part of the city.
  useLayoutEffect(() => { const g = all.current; return () => g?.traverse((o) => { if ('geometry' in o) (o as Mesh).geometry.dispose() }) }, [])

  return (
    <group ref={all}>
      <fog attach="fog" args={[HAZE, 300, 26000]} />
      <Light city={city} assets={assets} />
      <Weather city={city} />
      <Dome assets={assets} size={city.away?.wide ? 8 : 1} />
      {!city.away?.wide && <mesh geometry={meshes.mountain} material={mats.rock} />}
      {meshes.streets.base.map((g) => <mesh key={g.id} geometry={g} material={mats.kerb} receiveShadow />)}
      {meshes.streets.top.map((g) => <mesh key={g.id} geometry={g} material={mats.road} receiveShadow />)}
      {meshes.streets.paint.map((g) => <mesh key={g.id} geometry={g} material={mats.paint} receiveShadow />)}
      {meshes.near.map((t) => <Tile key={t.away.id} tile={t} city={city} solid={mats.city} lace={mats.lace} reach={assets.phone ? 60 : 110} />)}
      {meshes.far.map((g) => <mesh key={g.id} geometry={g} material={mats.city} />)}
      {meshes.fixtures.map((g) => <Fixtures key={g.solid.id} of={g} solid={mats.city} leaves={mats.leaves} />)}
      {children(mats)}
      <Parked city={city} material={mats.city} />
      <People city={city} walks={walks} material={mats.crowd} plain={assets.phone ? 16 : 28} />
      <Loose city={city} material={mats.city} />
      <Body city={city} material={mats.player} />
      <RobotLights city={city} lamps={SKY.lamps} />
      <Mirror street={street} size={assets.phone ? 128 : fine ? 512 : 256} far={city.away?.wide ? 200000 : 20000} />
      {fine ? <fine.Look city={city} assets={assets} near={meshes.near} ground={lit.ground} fixtures={lit.fixtures} street={street} /> : <Post phone={assets.phone} />}
    </group>
  )
}

/** The lawns by the sea are watered and stay green all summer. */
const LAWN: [number, number, number] = [0.62, 1.3, 0.7]

export type Mats = ReturnType<typeof materials>
function materials(assets: Assets, street: { value: Texture | null }, seaSide: boolean) {
  const layered = (n: number) => cityMaterial(assets.surfaces, street, { polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n * 2 })
  return { kombi: cityMaterial(assets.surfaces, street, {}, undefined, true), riders: cityMaterial(assets.surfaces, street, {}, {}, true), city: cityMaterial(assets.surfaces, street), kerb: layered(1), road: layered(2), paint: layered(3), lace: laceMaterial(), leaves: leafMaterial(), crowd: cityMaterial(assets.surfaces, street, {}, {}), player: cityMaterial(assets.surfaces, street, {}, { fill: STRIDE.fill }), rock: mountainMaterial(assets.aerial, assets.surfaces, seaSide) }
}

/** Long Street and the streets around it. */
export function Scene({ city, assets }: { city: City; assets: Assets }) {
  const ground = useMemo(() => buildGround(city), [city]), walks = useMemo(() => buildWalks(city), [city])
  return (
    <Stage city={city} assets={assets} walks={walks}>
      {(mats) => (
        <>
          <mesh rotation-x={-Math.PI / 2} position={[0, -1, -2000]}>
            <planeGeometry args={[40000, 40000]} />
            <meshStandardMaterial color="#1d4a63" roughness={0.25} />
          </mesh>
          <mesh geometry={ground} material={mats.city} receiveShadow />
          <LifeWorld city={city} assets={assets} solid={mats.city} crowd={mats.crowd} kombi={mats.kombi} riders={mats.riders} />
          <Bystanders city={city} material={mats.crowd} />
          <Tablecloth city={city} />
        </>
      )}
    </Stage>
  )
}

/** After the first sixty, tiles are built in full one at a time and a little each frame, so walking stays smooth. */
const building = { warm: 0, now: null as object | null }
/** Milliseconds of each picture spent on that. */
const SPEND = 3

/** Shows real windows, balconies and mouldings close up, and plain walls further away. */
function Tile({ tile, city, solid, lace, reach }: { tile: NearTile; city: City; solid: Material; lace: Material; reach: number }) {
  const ref = useRef<Mesh>(null), trim = useRef<Mesh>(null)
  const full = useRef<ReturnType<NearTile['close']> | null>(null), work = useRef<ReturnType<NearTile['closing']> | null>(null)
  const drop = () => {
    full.current?.solid.dispose()
    full.current?.lace?.dispose()
    full.current = work.current = null
    if (building.now === tile) building.now = null
  }
  useEffect(() => drop, [])
  useFrame(({ gl }) => {
    if (!ref.current || !trim.current) return
    const gap = Math.hypot(player.x - tile.x, player.z - tile.z) - tile.radius
    if (gap < reach && !full.current) {
      const warm = building.warm < 60
      if (!warm && building.now && building.now !== tile) return
      building.now = tile
      full.current = (work.current ??= tile.closing())(warm ? Infinity : performance.now() + SPEND)
      if (!full.current) return
      building.now = work.current = null
      building.warm++
      boundsOf(city).add(`tile ${tile.x},${tile.z}`, full.current.footings)
      gl.shadowMap.needsUpdate = true
    } else if (gap > reach * 1.4 && (full.current || work.current)) drop()
    const f = full.current
    ref.current.geometry = f ? f.solid : tile.away
    trim.current.visible = !!f?.lace
    if (f?.lace) trim.current.geometry = f.lace
    tile.now.shown = f?.solid ?? tile.away
    tile.now.lace = f?.lace ?? null
  }, -0.5)
  return (
    <>
      <mesh ref={ref} geometry={tile.away} material={solid} castShadow receiveShadow />
      <mesh ref={trim} material={lace} castShadow receiveShadow visible={false} />
    </>
  )
}

/** Metres beyond which benches, stalls and trees are too small to miss. */
const SMALL = 330
/** One area's street furniture, left out while the player is far from all of it. */
function Fixtures({ of, solid, leaves }: { of: ReturnType<typeof buildFixtures>[number]; solid: Material; leaves: Material }) {
  const ref = useRef<Group>(null), plain = useRef<Group>(null), box = useMemo(() => { of.solid.computeBoundingBox(); return of.solid.boundingBox! }, [of])
  useFrame(() => {
    const dx = Math.max(box.min.x - player.x, 0, player.x - box.max.x), dz = Math.max(box.min.z - player.z, 0, player.z - box.max.z)
    if (ref.current) ref.current.visible = Math.hypot(dx, dz) < SMALL
    if (plain.current) plain.current.visible = !extras.parts?.trees.here
  }, -0.5)
  return (
    <group ref={ref}>
      <mesh geometry={of.solid} material={solid} castShadow receiveShadow />
      {of.leaves && <mesh geometry={of.leaves} material={leaves} castShadow receiveShadow />}
      {of.plain && (
        <group ref={plain}>
          <mesh geometry={of.plain.solid} material={solid} castShadow receiveShadow />
          <mesh geometry={of.plain.leaves} material={leaves} castShadow receiveShadow />
        </group>
      )}
    </group>
  )
}

function Dome({ assets, size }: { assets: Assets; size: number }) {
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
  return <mesh geometry={geometry} material={material} scale={size} renderOrder={-1} frustumCulled={false} />
}

/**
 * Photographs the street in all directions as the player walks, for glass and paint to reflect. The first picture is taken
 * at once; later ones take a side a frame, so walking never stalls while six views are drawn.
 */
function Mirror({ street, size, far }: { street: { value: Texture | null }; size: number; /** Metres it can see. */ far: number }) {
  const { gl, scene } = useThree()
  const last = useRef<Pt>([Infinity, 0])
  const shots = useRef(0), when = useRef(0), power = useRef(1), side = useRef(6)
  const eyes = useMemo(() => [0, 1].map(() => new CubeCamera(0.5, far, new WebGLCubeRenderTarget(size, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter }))), [size, far])
  useEffect(() => () => eyes.forEach((e) => e.renderTarget.dispose()), [eyes])
  useFrame(() => {
    // Two pictures take turns, because a surface can't reflect the picture it is being drawn into.
    const eye = eyes[shots.current % 2]
    if (side.current > 5) {
      if (shots.current > 1 && Math.hypot(player.x - last.current[0], player.z - last.current[1]) < 18 && Math.abs(daytime.minutes - when.current) < 25 && Math.abs(SKY.mains.value - power.current) < 0.8) return
      power.current = SKY.mains.value
      when.current = daytime.minutes
      const jumped = Math.hypot(player.x - last.current[0], player.z - last.current[1]) > 40
      last.current = [player.x, player.z]
      eye.position.set(player.x, player.y + 2.6, player.z)
      if (shots.current < 2 || jumped) {
        eye.update(gl, scene)
        eye.renderTarget.texture.userData.from = eye.position
        street.value = eye.renderTarget.texture
        shots.current++
        return
      }
      eye.updateMatrixWorld()
      side.current = 0
    }
    // Smaller copies of the picture, for rough surfaces, are made once the last side is in.
    const { texture } = eye.renderTarget, k = side.current++, before = gl.getRenderTarget()
    texture.generateMipmaps = k === 5
    gl.setRenderTarget(eye.renderTarget as WebGLCubeRenderTarget, k)
    gl.render(scene, eye.children[k] as PerspectiveCamera)
    gl.setRenderTarget(before)
    texture.generateMipmaps = true
    if (k < 5) return
    texture.userData.from = eye.position
    street.value = texture
    shots.current++
  }, 0.5)
  return null
}

const SHAPES = ['hatch', 'sedan', 'suv'] as const
/** Metres within which a parked car is drawn in full. */
const CLOSE = 45, CLOSE_ON_PHONES = 14
/** Metres beyond which it is only a few dots high, and the size of the details phones leave out there. Computers start from the far shape, which is already simple. */
const DISTANT = 130, BLOCKY = 0.45

/** Cars along the kerb: a light copy of each in blocks the camera can skip, and the full shape for the few beside the player. */
function Parked({ city, material }: { city: City; material: Material }) {
  const kinds = useMemo(() => {
    const areas = new Map<string, ParkedCar[]>(), { cars } = parkedCars(city)
    for (const c of cars) {
      const key = `${Math.floor(c.x / 200)},${Math.floor(c.z / 200)}`
      areas.set(key, [...(areas.get(key) ?? []), c])
    }
    return SHAPES.map((shape, k) => {
      const geometry = carGeometry(shape)
      const light = farCar(shape)
      return { geometry, light, blocky: extra() ? coarse(light, 0.2) : coarse(geometry, BLOCKY), stance: axlesOf(shape), blocks: [...areas.values()].map((spots) => spots.filter((_, n) => n % SHAPES.length === k)).filter((b) => b.length) }
    })
  }, [city])
  const close = extras.phone ? CLOSE_ON_PHONES : CLOSE
  useEffect(() => () => kinds.forEach((k) => { k.geometry.dispose(); k.light.dispose(); k.blocky.dispose() }), [kinds])
  const full = useRef<(InstancedMesh | null)[]>([]), blocks = useRef<(InstancedMesh | null)[][]>(SHAPES.map(() => [])), distant = useRef<(InstancedMesh | null)[][]>(SHAPES.map(() => [])), last = useRef<Pt>([Infinity, 0])
  const rock = useMemo(() => ({ slots: new Map<ParkedCar, [number, number]>(), m: new Matrix4(), turn: new Matrix4(), rang: new Map<ParkedCar, number>() }), []), lamps = useRef<InstancedMesh>(null)
  const lamp = useMemo(() => ({ geometry: new BoxGeometry(0.2, 0.1, 0.16), material: new MeshBasicMaterial({ color: new Color(3.2, 1.25, 0.1) }) }), [])
  useEffect(() => () => { lamp.geometry.dispose(); lamp.material.dispose(); rocking.clear() }, [lamp])
  useFrame(() => {
    if (Math.hypot(player.x - last.current[0], player.z - last.current[1]) < 6) return
    last.current = [player.x, player.z]
    const m = new Matrix4(), paint = new Color()
    rock.slots.clear()
    kinds.forEach(({ blocks: all, stance }, k) => {
      const near = full.current[k]
      let n = 0
      all.forEach((spots, b) => {
        const mesh = blocks.current[k][b], blocky = distant.current[k][b]
        let far = 0, further = 0
        for (const s of spots) {
          const gap = Math.hypot(s.x - player.x, s.z - player.z), to = near && gap < close && n < NEAREST ? near : gap > DISTANT ? blocky : mesh, slot = to === near ? n++ : to === mesh ? far++ : further++
          if (to === near) rock.slots.set(s, [k, slot])
          to?.setMatrixAt(slot, stand(m, city.ground, s.x, s.z, s.dx, s.dz, stance, ROAD))
          to?.setColorAt(slot, paint.set(s.colour))
        }
        if (mesh) finish(mesh, far)
        if (blocky) finish(blocky, further)
      })
      if (near) finish(near, n)
    })
  }, -0.6)
  // Those that were bumped rock on their springs, and flash and hoot if that set off the alarm.
  useFrame((_, raw) => {
    if (!lamps.current) return
    let lit = 0
    if (rocking.size) settleParked(Math.min(raw, 0.05))
    for (const r of rocking.values()) {
      const { car } = r, [k, slot] = rock.slots.get(car) ?? [-1, 0], mesh = full.current[k]
      if (mesh) {
        stand(rock.m, city.ground, car.x, car.z, car.dx, car.dz, kinds[k].stance, ROAD)
        mesh.setMatrixAt(slot, rock.m.multiply(rock.turn.makeRotationX(r.roll)).multiply(rock.turn.makeRotationZ(-r.pitch)))
        mesh.instanceMatrix.needsUpdate = true
        if (flashing(r)) for (const f of [1.85, SHAPES[k] === 'sedan' ? -2.08 : -1.77]) for (const s of [-1, 1]) if (lit < LAMPS) lamps.current.setMatrixAt(lit++, rock.turn.makeTranslation(f, (f > 0 ? 0.55 : 0.72) + (SHAPES[k] === 'suv' ? 0.2 : 0), s * 0.64).premultiply(rock.m))
      }
      const beat = Math.floor(r.t / 1.4)
      if (r.alarm > 0.4 && rock.rang.get(car) !== beat) { rock.rang.set(car, beat); play('alarm', { at: { x: car.x, y: player.y + 0.8, z: car.z }, near: 7, gain: 0.42, rate: 0.92 + (Math.abs(car.x) % 1) * 0.2 }) }
      if (r.t < 0) { rocking.delete(car); rock.rang.delete(car) }
    }
    lamps.current.count = lit
    lamps.current.visible = lit > 0
    if (lit) lamps.current.instanceMatrix.needsUpdate = true
  }, -0.55)
  return <><Shades city={city} kinds={kinds} /><instancedMesh ref={lamps} args={[lamp.geometry, lamp.material, LAMPS]} frustumCulled={false} visible={false} />{kinds.map(({ geometry, light, blocky, blocks: all }, k) => (
    <Fragment key={SHAPES[k]}>
      <instancedMesh ref={(r) => { full.current[k] = r }} args={[geometry, material, NEAREST]} castShadow />
      {all.map((spots, b) => <instancedMesh key={b} ref={(r) => { blocks.current[k][b] = r }} args={[light, material, spots.length]} castShadow />)}
      {all.map((spots, b) => <instancedMesh key={`far${b}`} ref={(r) => { distant.current[k][b] = r }} args={[blocky, material, spots.length]} castShadow />)}
    </Fragment>
  ))}</>
}
/** The dark patch under every parked car. They never move, so it is laid once. */
function Shades({ city, kinds }: { city: City; kinds: { stance: Stance; blocks: ParkedCar[][] }[] }) {
  const mesh = useMemo(() => {
    const all = kinds.flatMap(({ stance, blocks }) => blocks.flat().map((s) => ({ s, stance }))), m = new Matrix4()
    const made = new InstancedMesh(shadeGeometry(4.1, 1.72), shade, all.length)
    all.forEach(({ s, stance }, i) => made.setMatrixAt(i, stand(m, city.ground, s.x, s.z, s.dx, s.dz, stance, ROAD)))
    made.frustumCulled = false
    return made
  }, [city, kinds])
  useEffect(() => () => { mesh.geometry.dispose(); mesh.dispose() }, [mesh])
  return <primitive object={mesh} />
}
const NEAREST = 40
/** Most indicators that flash at once. */
const LAMPS = 16
function finish(mesh: InstancedMesh, count: number) {
  mesh.count = count
  mesh.visible = count > 0
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  if (count) mesh.computeBoundingSphere()
}

const SHIRTS = ['#d9483b', '#f0b429', '#2f8f83', '#4a6fb5', '#f3efe6', '#7a4fa3', '#e07a9b', '#3b3f46']

function People({ city, walks, material, plain }: { city: City; walks: Walk[]; material: Material; plain: number }) {
  const path = useMemo(() => createPath(city.route), [city]), more = useMemo(() => { const all = extras.parts?.walks(city) ?? []; return [0, 1].map((n) => all.filter((_, i) => i % 2 === n)) }, [city]), camera = useThree((s) => s.camera)
  // Only the player's own view sees walkers. In a reflection they would stand frozen until the next picture.
  useEffect(() => { camera.layers.enable(WALKING) }, [camera])
  return [...WALKERS, ...(extras.parts && !city.away ? extras.parts.kinds : [])].map((kind, i) => <Crowd key={kind} beyond={plain} city={city} material={material} path={path} walks={i < WALKERS.length ? walks : NOWHERE} more={more[i % 2]} kind={kind} seed={i + 3} extra={i >= WALKERS.length} />)
}

const NOWHERE: Walk[] = []
/** The layer walkers are drawn on. */
const WALKING = 1
/** Whatever stays out of the pictures taken for reflections goes in the same layer. */
export const FAR_LAYER = WALKING
/** Metres within which walkers mind what stands in their way. Further off nobody can tell. */
const MINDS = 75
/** Metres beyond which walkers are not drawn at all. */
const GONE = 190
/** What stands along each side of each way, shared by everyone on it. */
const lanes = new WeakMap<Path, Map<number, Lane>>()
function laneOf(city: City, path: Path, middle: number) {
  const sides = lanes.get(path) ?? new Map<number, Lane>(), { fits, version } = boundsOf(city), had = sides.get(middle) ?? createLane(path, middle, fits, version)
  lanes.set(path, sides.set(middle, had))
  return had
}
/** Worked out once for each side of each way, and shared by everyone on it. */
const roads = new WeakMap<Path, Map<number, Crossing[]>>()
function roadsOn(city: City, path: Path, side: number) {
  const sides = roads.get(path) ?? new Map<number, Crossing[]>(), had = sides.get(side) ?? crossingsOn(city, path, side)
  roads.set(path, sides.set(side, had))
  return had
}
/** Stops someone at the kerb until the green man shows. With the robots dark they look, wait for a gap and go. */
function mayGo(w: { d: number; way: number; back: number; waited: number; pace: number; roads: Crossing[]; path: Path; x: number; z: number }, dt: number) {
  const kerb = w.roads.length ? kerbAhead(w.roads, w.path.length, w.d, w.way, w.back) : null
  if (!kerb || kerb.room > 0.12) { w.waited = 0; return true }
  w.waited += dt
  const go = robotClock.on ? !untilWalk(kerb.street, robotClock.seconds, Math.min(MOST, kerb.long / Math.max(1.5, w.pace))) : w.waited > 1 + w.back && (w.waited > 12 || !traffic(w.x, w.z).some((c) => c.speed > 1.5))
  // Past the edge, so they aren't stopped at it again.
  if (go) { w.d += (kerb.room + OFF) * w.way; w.waited = 0 }
  return go
}

/** Most passers-by off their feet at once, and how close something has to be for people to turn their heads. */
const TUMBLES = 3, NOTICES = 15
type Shown = { i: number; x: number; z: number; /** Metres from the camera. */ away: number }
/** People with somewhere to be. Everyone has their own pace, line and stride, and steps aside for the player. */
function Crowd({ city, material, path: long, walks, more, kind, seed, beyond, extra }: { /** Someone only computers show, who isn't among those friends on phones see too. */ extra: boolean; /** Metres beyond which walkers are drawn simply. */ beyond: number; city: City; material: Material; path: Path; walks: Walk[]; /** Only on computers. */ more: Walk[]; kind: PersonKind; seed: number }) {
  const street = city.away || extra ? 0 : 7, along = city.away ? 0 : extras.parts?.along ?? 0, count = street + along + [...walks, ...more].reduce((n, w) => n + w.each, 0)
  const whole = useRef<InstancedMesh>(null), plain = useRef<InstancedMesh>(null)
  const { levels, walkers, shown } = useMemo(() => {
    const r = seeded(seed, 7), man = isMan(kind)
    // Long Street's pavements are measured from the middle of the road. The other walks are lines to follow as they are.
    const up = (many: number) => Array.from({ length: many }, () => ({ path: long, wide: 0.5, pace: 1 })), on = (all: Walk[]) => all.flatMap((w) => Array.from({ length: w.each }, () => ({ path: w.path, wide: w.wide ?? 0.5, pace: kind === 'runner' ? w.run ?? 1 : 1 })))
    // The extra ones come last, so everyone else is where friends on phones see them.
    const lines = [...up(street), ...on(walks), ...up(along), ...on(more)]
    const walkers = lines.map(({ path, wide, pace }) => {
      const from = r() * path.length, side = path === long ? (r() > 0.5 ? 1 : -1) * (6.6 + r() * 0.7) : (r() - 0.5) * wide
      return { path, rest: 0, from, d: from, side, way: r() > 0.5 ? 1 : -1, pace: (1.1 + r() * 0.45) * pace, speed: 1.2, size: (man ? 0.98 : 0.92) + r() * 0.08,
      figure: new Figure(seed * 11 + Math.floor(r() * 97), ''), phase: r() * 6, drift: r() * 9, dodge: 0, x: NaN, z: 0, dx: 1, dz: 0,
      /** The roads with robots on their way, how far from the kerb they wait, how long they have, and how much their legs are swinging. */
      roads: roadsOn(city, path, path === long ? Math.sign(side) * 7 : 0), back: 0.4 + r() * 1.5, waited: 0, swing: 1, lane: laneOf(city, path, path === long ? Math.sign(side) * 7 : 0), weaver: null as Weaver | null, stroll: { t: 0, d: from, walking: true } as Stroll,
      /** What bumping into them does, and how far it has moved them off their line. */
      met: { x: NaN, z: 0, dx: 1, dz: 0, speed: 0, push: { x: 0, z: 0, since: 9 }, knock: null, steady: isElder(kind) } as Passer, offX: 0, offZ: 0,
      /** Knocked over, until they are up again. With friends the clock walks on without them, and `late` is how far they still have to make up. */
      fell: null as Fall | null, late: 0, clock: { d: from } }
    })
    walkers.forEach((w, i) => w.figure.rest(waits(seed + i)))
    const levels = bodies((far) => personGeometry(kind, true, undefined, far), count)
    return { levels, walkers, shown: [] as Shown[] }
  }, [city, long, walks, more, along, street, count, kind, seed])
  const bounds = useMemo(() => boundsOf(city), [city]), { floor } = useMemo(() => floorOf(city), [city])
  const m = useMemo(() => new Matrix4(), []), shirts = useMemo(() => walkers.map((_, i) => new Color(SHIRTS[(i * 3 + seed) % SHIRTS.length])), [walkers, seed])
  useEffect(() => () => levels.forEach((l) => { l.geometry.dispose(); l.lean.dispose() }), [levels])
  useEffect(() => () => walkers.forEach((w) => { passers.delete(w.met); if (w.fell) downed.delete(w.fell) }), [walkers])
  useFrame(({ camera }, raw) => {
    const meshes = [whole.current, plain.current], used = [0, 0], shaded = [0, 0]
    if (!meshes[0] || !meshes[1]) return
    const dt = Math.min(raw, 0.05), seen = sight(camera)
    shown.length = 0
    if (kind === WALKERS[0]) { afoot.length = 0; stir.left -= dt }
    walkers.forEach((w, i) => {
      const { path } = w
      let going = true
      // On a shared street everyone passes the same people, so where they are depends only on its clock.
      if (shared.now) {
        if (shared.seconds < w.stroll.t) w.stroll = { t: 0, d: w.from, walking: true }
        const was = w.clock, { d, walking } = strollTo(w.stroll, shared.seconds, w.roads, path.length, w.way, w.pace, w.back)
        const on = (d - was.d) * w.way
        if (w.fell && Math.abs(on) < 3) w.late += on
        // They hurry a little until they are back where they would have been.
        else w.late = Math.max(0, w.late - 0.6 * dt)
        was.d = d
        w.d = d - w.late * w.way
        going = walking
      } else if (!w.fell) going = mayGo(w, dt)
      const { met } = w, { doing } = w.figure
      if (met.knock) {
        const { x: vx, z: vz } = met.knock
        met.knock = null
        // Nobody goes down by a mosque, and never a whole pavement at once.
        if (!w.fell && downed.size < TUMBLES && !byMosque(city, [met.x, met.z])) {
          downed.add(w.fell = new Fall(w.figure.posed, { x: met.x, y: floor(met.x, met.z), z: met.z, facing: Math.atan2(w.dx, -w.dz) }, met.dx * met.speed * 0.4 + vx, met.dz * met.speed * 0.4 + vz, false))
          for (const b of w.fell.doll!.bodies) b.pass = 0.4
          // The push comes in at the shoulders, so they go over rather than slide off.
          for (const b of w.fell.doll!.bodies.slice(1, 3)) { b.vx += vx * 0.7; b.vz += vz * 0.7 }
          passers.delete(met)
          look(met.x, met.z)
          play('thud', { at: { x: met.x, y: floor(met.x, met.z) + 0.6, z: met.z }, near: 4, gain: 0.35 })
        } else if (!w.fell) Object.assign(met.push, { x: vx * 0.7, z: vz * 0.7, since: 0 })
      }
      if (w.fell) {
        const { fell } = w
        fell.update(dt, bounds.free, floor)
        for (const b of fell.doll?.bodies ?? []) b.pass = Math.max(0, b.pass - dt)
        const away = Math.hypot(fell.x - camera.position.x, fell.z - camera.position.z)
        if (floorOf(city).onRoad(fell.x, fell.z)) afoot.push([fell.x, fell.z])
        if (!fell.done && away < GONE) {
          Object.assign(doing, { limp: fell.limp, slack: fell.slack, act: fell.act, lean: 0, bank: 0, sink: 0, look: 0 })
          w.figure.stride(w.phase, 0, 0.6)
          if (seen(fell.x, fell.z)) shown.push({ i, x: fell.x, z: fell.z, away })
          return
        }
        downed.delete(fell)
        w.fell = null
        Object.assign(doing, { limp: null, slack: 0, act: null })
        // From where they got up, back to their line over the next few steps.
        const at = onWay(path, w.d), [lx, lz] = [at.x - at.dz * w.side, at.z + at.dx * w.side]
        w.x = lx; w.z = lz; w.offX = fell.x - lx; w.offZ = fell.z - lz
        w.dx = Math.sin(fell.at.facing); w.dz = -Math.cos(fell.at.facing); w.speed = w.swing = 0
        met.push.x = met.push.z = 0; met.push.since = 0
        w.weaver = null
      }
      // Nobody can see them, so don't work out every step.
      if (w.rest-- > 0) { if (!shared.now && going) w.d += w.speed * w.way * dt; return }
      const at = onWay(path, w.d), px = player.x - w.x, pz = player.z - w.z, near = Math.hypot(px, pz), ahead = px * w.dx + pz * w.dz
      // Someone in the way: slow down and pass on the other side of them.
      const meet = near < 3 && ahead > -0.3 && !view.ride, right = px * -w.dz + pz * w.dx
      const over = w.roads.length > 0 && robotClock.on ? crossingAt(w.roads, w.d, path.length) : undefined
      // Caught halfway by the flashing man, they get a move on.
      const pace = !going ? 0 : over && manFor(over.street, robotClock.seconds) !== 'walk' ? Math.max(1.6, w.pace) : w.pace
      w.speed += ((meet && near < 1.3 ? pace * 0.5 : pace) - w.speed) * Math.min(1, dt * (going ? 3 : 9))
      w.swing += ((going ? 1 : 0) - w.swing) * Math.min(1, dt * 7)
      w.dodge += ((meet ? (right > 0 ? -0.75 : 0.75) * w.way : 0) - w.dodge) * Math.min(1, dt * 2.2)
      if (!shared.now && going) w.d += w.speed * w.way * dt
      const wish = w.side + Math.sin(w.d * 0.09 + w.drift) * 0.3 + w.dodge, minds = Math.hypot(w.x - camera.position.x, w.z - camera.position.z) < MINDS
      if (!minds) w.weaver = null
      else if (!w.weaver) { const off = w.lane.near(w.d, wish); w.weaver = { off, aim: off, cell: -1 } }
      // Making room for the player can't wait for the next step.
      if (w.weaver && meet) w.weaver.cell = -1
      const line = w.weaver ? weave(w.weaver, w.lane, w.d, w.way, wish, (going ? Math.max(w.speed, 0.8) : 0) * dt * (meet ? 1.6 : 1)) : wish
      const [ax, az] = [at.x - at.dz * line, at.z + at.dx * line], spot = minds ? clearOf(ax, az, bounds.fits, bounds.beside) : null
      const [x, z] = minds ? reachable(w, spot ?? [ax, az], Math.max(w.speed, 1) * dt * 2.5 * (meet ? 1.5 : 1)) : [ax, az], step = Math.hypot(x - w.x, z - w.z)
      if (step < 1) {
        // Face the way the feet are really going, turning a little at a time.
        if (step > 1e-4) {
          const k = Math.min(1, dt * 6), tx = w.dx + ((x - w.x) / step - w.dx) * k, tz = w.dz + ((z - w.z) / step - w.dz) * k, len = Math.hypot(tx, tz) || 1
          w.dx = tx / len; w.dz = tz / len
        }
        w.phase = (w.phase + strideTurn(step / w.size, w.speed)) % (Math.PI * 2)
      } else { w.dx = at.dx * w.way; w.dz = at.dz * w.way }
      w.x = x; w.z = z
      if (w.roads.length && crossingAt(w.roads, w.d, path.length)) afoot.push([x, z])
      // Only people who can be seen are drawn: not those far away, behind the camera or passing through a wall.
      const { push } = met
      let [ox, oz] = [x, z]
      push.since += dt
      if (push.since < 8) {
        // Shoved: they stagger off, and come back to their line over the next few steps.
        const slow = Math.exp(-3.5 * dt), back = Math.exp(-0.7 * dt)
        const nx = (w.offX + push.x * dt) * back, nz = (w.offZ + push.z * dt) * back
        if (bounds.fits(x + nx, z + nz, 0.3)) { w.offX = nx; w.offZ = nz } else { w.offX *= 0.9; w.offZ *= 0.9; push.x = push.z = 0 }
        push.x *= slow; push.z *= slow
        ox += w.offX; oz += w.offZ
      }
      // Whatever happens close by turns heads.
      const tx = stir.x - x, tz = stir.z - z, sees = stir.left > 0 && Math.hypot(tx, tz) < NOTICES && Math.hypot(tx, tz) > 0.8 ? Math.atan2(tx * -w.dz + tz * w.dx, tx * w.dx + tz * w.dz) : 0
      doing.look = (doing.look ?? 0) + (Math.max(-1.1, Math.min(1.1, sees)) - (doing.look ?? 0)) * Math.min(1, dt * 5)
      doing.lean = (push.x * w.dx + push.z * w.dz) * 0.2; doing.bank = (push.x * -w.dz + push.z * w.dx) * 0.2
      doing.sink = Math.min(0.4, Math.hypot(push.x, push.z) * 0.25)
      const cx = x - camera.position.x, cz = z - camera.position.z, away = Math.hypot(cx, cz)
      if (away < 40 && (!minds || spot)) { Object.assign(met, { x: ox, z: oz, dx: w.dx, dz: w.dz, speed: going ? w.speed : 0 }); passers.add(met) } else passers.delete(met)
      if (away > GONE * 1.4) w.rest = 30
      if (away > GONE || !seen(x, z) || (minds ? !spot : city.collider.solidAt(x, 0, z))) return
      w.figure.stride(w.phase, w.swing, Math.max(0.6, w.speed))
      shown.push({ i, x: ox, z: oz, away })
    })
    // Nearest first, so that shadows can stop at those too far off to have one.
    shown.sort((a, b) => a.away - b.away)
    for (const { i, x, z, away } of shown) {
      const w = walkers[i], { fell } = w, k = away > beyond ? 1 : 0, slot = used[k]++
      w.figure.draw(levels[k].gait, slot, i, away > 60 ? 4 : k ? 2 : 1)
      meshes[k]!.setMatrixAt(slot, fell ? place(m, fell.at.x, fell.at.y, fell.at.z, Math.sin(fell.at.facing), -Math.cos(fell.at.facing), w.size) : place(m, x, city.ground.heightAt(x, z) + PAVEMENT, z, w.dx, w.dz, w.size))
      meshes[k]!.setColorAt(slot, shirts[i])
      if (away < SHADED) shaded[k] = used[k]
    }
    meshes.forEach((mesh, k) => {
      mesh!.count = used[k]
      // Nobody can tell a shadow of the light copy from one of the full body.
      shading.set(mesh!, { shape: levels[k].lean, most: shaded[k] })
      mesh!.instanceMatrix.needsUpdate = true
      if (mesh!.instanceColor) mesh!.instanceColor.needsUpdate = true
    })
  }, -0.5)
  return [whole, plain].map((ref, k) => <Fragment key={k}><instancedMesh ref={ref} layers={WALKING} args={[levels[k].geometry, material, count]} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage} /><Patches of={ref} count={count} size={[1, 0.9]} /></Fragment>)
}

/** What the player's hands and weight are doing while they stand. */
function doing() {
  const { panel } = useLife.getState()
  return panel === 'coffee' ? 'serve' : panel === 'stall' ? 'talk2' : panel === 'taxi' && tripOf()?.moving === false ? 'talk1' : 'wait0'
}

/** The player's own body. */
function Body({ city, material }: { city: City; material: Material }) {
  const ref = useRef<InstancedMesh>(null)
  // Before the start they are only seen while being made.
  const making = useLife((s) => !!s.making), bare = useGame((s) => s.bare || s.hidden || (!s.started && !making))
  const outfit = useDressed(), { geometry, gait } = useMemo(() => manned(personGeometry('player', true, outfit), 1), [outfit]), figure = useMemo(() => new Figure(2, 'wait0'), [])
  useEffect(() => () => geometry.dispose(), [geometry])
  const m = useMemo(() => new Matrix4(), [])
  const feet = useMemo(() => [0, 0], []), { floor } = useMemo(() => floorOf(city), [city])
  useFrame((_, raw) => {
    if (!ref.current) return
    figure.rest(doing())
    const s = view.stand, now = s ? null : fall.now, y = player.y + player.step, pose = figure.doing, dt = Math.min(raw, 0.05)
    if (hands.thing && (hands.stage === 'hold' || (hands.stage === 'throw' && !KINDS[hands.thing.kind].palm))) figure.hands('carry')
    else figure.hands(STRIDE.wave.value ? 'wave' : undefined, true)
    figure.stride(STRIDE.phase.value, now ? 0 : STRIDE.swing.value, STRIDE.speed.value)
    pose.sink = now ? 0 : STRIDE.sink.value
    // A running jump keeps the legs of the run.
    const hop = !now && !hands.act && jump.stage ? leaping(jump) : null
    if (hop) Object.assign(leapt, hop, { arms: jump.run })
    pose.act = now ? now.act : hands.act ?? (hop && leapt)
    pose.limp = now?.limp; pose.slack = now?.slack ?? 0
    pose.lean = s || now ? 0 : me.lean; pose.bank = s || now ? 0 : me.bank
    // Each foot finds its own height, so one can stand on the kerb and the other in the road.
    const sin = Math.sin(player.facing), cos = Math.cos(player.facing)
    for (const i of [0, 1]) {
      const f = soles[i * 2], r = soles[i * 2 + 1], to = s || now || STRIDE.speed.value > 3 || jump.stage === 'air' || me.on ? 0 : Math.max(-0.2, Math.min(0.2, floor(player.x + sin * f + cos * r, player.z - cos * f + sin * r) - y))
      feet[i] += Math.max(-1.6 * dt, Math.min(1.6 * dt, to - feet[i]))
    }
    pose.left = Math.abs(feet[0]) > 0.004 ? feet[0] : 0; pose.under = Math.abs(feet[1]) > 0.004 ? feet[1] : 0
    pose.keep = me.moment
    figure.draw(gait, 0)
    me.posed = figure.posed
    if (s) place(m, ...s.at, ...s.face)
    else if (now) place(m, now.at.x, now.at.y, now.at.z, Math.sin(now.at.facing), -Math.cos(now.at.facing))
    else place(m, player.x, y + jump.up, player.z, sin, -cos)
    ref.current.setMatrixAt(0, m)
    ref.current.instanceMatrix.needsUpdate = true
  }, -0.5)
  return <group visible={!bare}><instancedMesh ref={ref} args={[undefined, material, 1]} geometry={geometry} frustumCulled={false} /><Patches of={ref} count={1} size={[1, 0.9]} lift={high} /></group>
}
const high = () => jump.up
const leapt = { name: 'jump', at: 0, much: 0, arms: false }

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
