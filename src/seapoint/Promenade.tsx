/** Sea Point Promenade: everything on it, and the small part of the day in the life that goes on while the player is there. */
import { useFrame } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { DoubleSide, InstancedMesh, Matrix4, BufferAttribute, BufferGeometry, MeshStandardMaterial, Quaternion, Vector3 } from 'three'
import type { Material } from 'three'
import type { Assets } from '../city/assets'
import { seeded } from '../city/buildings'
import type { City } from '../city/data'
import { footings } from '../city/footing'
import { Mesher, hex } from '../city/mesher'
import { robotClock } from '../city/robots'
import { Stage } from '../city/Scene'
import type { Own } from '../city/Scene'
import { PAVEMENT } from '../city/streets'
import { LAYER } from '../city/surfaces'
import { Wayfinder } from '../map/Wayfinder'
import type { Spot } from '../life/places'
import { SEA, bayAt } from '../life/bay'
import { TO_TOWN } from '../city/livery'
import { FarTaxi } from '../life/FarTaxi'
import { Kombi } from '../life/Kombi'
import type { Lane } from '../life/route'
import { Friends } from '../friends/Friends'
import { SERVER } from '../friends/shared'
import { arrived, did, save, say, tick, useLife, world } from '../life/store'
import { Labels, Pointer, RATE, Traffic } from '../life/World'
import { boundsOf } from '../player/bounds'
import { distance } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { STRIDE, daytime, input, player } from '../store'
import { buildPromenade } from './build'
import type { SeaPoint } from './load'
import { beachLanes, rank } from './rank'
import { buildSea, poolMaterial, robbenIsland, shoreGeometry, shoreMaterial } from './sea'
import { SeaSound } from './Sound'
import { strolls } from './strolls'

export function Promenade({ place, assets }: { place: SeaPoint; assets: Assets }) {
  const { city, shore } = place
  const spot = useMemo(() => rank(place), [place]), spots = useMemo(() => [spot], [spot]), goal = useCallback(() => spot, [spot]), walks = useMemo(() => strolls(place), [place])
  const lanes = useMemo(() => beachLanes(place), [place]), bay = useMemo(() => bayAt(lanes[0], spot.at, SEA), [lanes, spot])
  const built = useMemo(() => {
    const made = buildPromenade(place)
    boundsOf(city).add('promenade', made.footings)
    return { ...made, shore: shoreGeometry(shore), sea: buildSea(shore), ground: shoreMaterial(assets.surfaces), island: robbenIsland(), pool: poolMaterial(), sign: taxiSign(place, spot) }
  }, [place, city, shore, assets, spot])
  const own = useMemo<Own>(() => ({ ground: [built.base, ...built.tiles.flatMap((t) => t.top ?? [])], fixtures: built.tiles.flatMap((t) => (t.solid ? [{ solid: t.solid, leaves: t.leaves ?? null }] : [])) }), [built])
  useEffect(() => () => { built.sea.dispose(); built.ground.dispose(); built.pool.dispose() }, [built])

  useEffect(() => {
    world.put = ([x, z], face, exact) => {
      const [px, pz] = exact ? [x, z] : boundsOf(city).free(x, z)
      Object.assign(player, { x: px, z: pz, y: city.ground.heightAt(px, pz) })
      if (face) { player.facing = Math.atan2(face[0], -face[1]); input.yaw = player.facing }
    }
    // Out of the taxi and looking along the promenade, so the taxi isn't in front of the camera.
    world.go = () => world.put(spot.at, [spot.face[1], -spot.face[0]])
    world.arrive = () => world.go('town')
    arrived('seapoint')
    return () => useLife.setState({ ready: false })
  }, [city, spot])
  const playing = useLife((s) => !!s.life)

  return (
    <Stage city={city} assets={assets} walks={walks} own={own}>
      {(mats) => (
        <>
          {SERVER && <Friends city={city} material={mats.crowd} rank={spot} />}
          <mesh geometry={built.base} material={mats.city} receiveShadow />
          <mesh geometry={built.water} material={built.pool} receiveShadow />
          {built.tiles.map((t, i) => (
            <group key={i}>
              {t.top && <mesh geometry={t.top} material={mats.road} receiveShadow />}
              {t.solid && <mesh geometry={t.solid} material={mats.city} castShadow receiveShadow />}
              {t.leaves && <mesh geometry={t.leaves} material={mats.leaves} castShadow receiveShadow />}
            </group>
          ))}
          {built.shore.map((g) => <mesh key={g.id} geometry={g} material={built.ground} receiveShadow />)}
          <mesh geometry={built.sea.geometry} material={built.sea.material} frustumCulled={false} renderOrder={1} />
          <mesh geometry={built.island}><meshStandardMaterial color="#5d6350" roughness={1} side={DoubleSide} /></mesh>
          <mesh geometry={built.sign} material={mats.city} castShadow receiveShadow />
          <BeachRoad city={city} lanes={lanes} material={mats.city} />
          <FarTaxi city={city} bay={bay} material={mats.city} signs={TO_TOWN} />
          <Kombi solid={mats.kombi} crowd={mats.riders} />
          <Gulls />
          <SeaSound shore={shore} />
          <Edge at={built.barriers} />
          {playing && <Clock spot={spot} />}
          <Wayfinder spots={spots} goal={goal} />
          {playing && <Labels city={city} places={{ spots: [spot] }} />}
          {playing && <Pointer city={city} find={() => spot} />}
        </>
      )}
    </Stage>
  )
}

/** The same blue plate as in town, on a pole beside the spot. */
function taxiSign({ city }: SeaPoint, { at, face }: Spot) {
  const m = new Mesher(true), side: Pt = [-face[1], face[0]], x = at[0] + side[0] * 1.3 + face[0] * 0.6, z = at[1] + side[1] * 1.3 + face[1] * 0.6, y = city.ground.heightAt(x, z) + PAVEMENT, BLUE = hex(0x1f4f8f), WHITE = hex(0xf1efe8)
  m.column([x, y, z], 0.04, 0.035, 2.6, hex(0x8d9496), 8, true, LAYER.metal)
  m.box([x, y + 1.95, z], face, [0.05, 0.62, 0.5], BLUE, 'fblrtu', LAYER.gloss)
  m.box([x, y + 2.2, z], face, [0.07, 0.16, 0.34], WHITE)
  m.box([x + side[0] * 0.02, y + 2.27, z + side[1] * 0.02], face, [0.078, 0.06, 0.26], BLUE)
  boundsOf(city).add('sign', footings(m.blocks, city.ground.heightAt))
  return m.build()
}

const SHAPES_OUT = ['hatch', 'suv', 'taxi', 'sedan', 'hatch', 'suv'] as ('hatch' | 'suv' | 'taxi' | 'sedan')[], SHAPES_BACK = ['sedan', 'hatch', 'suv', 'taxi', 'suv'] as typeof SHAPES_OUT
/** Traffic along both halves of Beach Road, two lanes each way. */
function BeachRoad({ city, lanes, material }: { city: City; lanes: Lane[]; material: Material }) {
  useFrame((_, dt) => { robotClock.seconds += Math.min(dt, 0.05) }, -2)
  return <><Traffic city={city} lane={lanes[0]} count={18} shapes={SHAPES_OUT} material={material} /><Traffic city={city} lane={lanes[1]} count={15} shapes={SHAPES_BACK} material={material} /></>
}

/** The clock and everything in reach. Long Street's own does the same with far more to look for. */
function Clock({ spot }: { spot: Spot }) {
  const wait = useRef(0), sinceSave = useRef(0)
  useFrame((_, raw) => {
    if ((wait.current += Math.min(raw, 0.2)) < 0.2) return
    const dt = wait.current
    wait.current = 0
    tick(dt * RATE, STRIDE.speed.value > 3)
    if ((sinceSave.current += dt) > 5) { sinceSave.current = 0; save() }
    const s = useLife.getState()
    if (!s.life || s.journey || s.far) return
    daytime.day = (s.life.week - 1) * 7 + s.life.day
    daytime.minutes = s.life.time
    if (s.life.time >= 19 * 60 && s.life.time < 20.5 * 60) did('live:dusk')
    const gap = distance([player.x, player.z], spot.at), near = gap < 3.2 ? 'town' : null
    if (near !== s.near || s.aim !== 'town') useLife.setState({ near, aim: 'town' })
  })
  return null
}

/** Says why nobody gets past the barriers. */
function Edge({ at }: { at: Pt[] }) {
  const last = useRef(-99)
  useFrame(({ clock }) => {
    if (clock.elapsedTime - last.current < 12 || !player.moved || !at.some((p) => distance(p, [player.x, player.z]) < 1.4)) return
    last.current = clock.elapsedTime
    if (useLife.getState().life) say('That’s as far as Sea Point goes for now.')
  })
  return null
}

const FLOCK = 9
/** Gulls hanging on the wind along the wall. */
function Gulls() {
  const ref = useRef<InstancedMesh>(null)
  const { geometry, material, birds, m, q, tilt, at, one, up, along } = useMemo(() => {
    const r = seeded(71, 9), geometry = new BufferGeometry()
    // Wings in two bends each side, a body between them. The first number of `wing` says how far out a corner is.
    const pos: number[] = [], wing: number[] = [], idx: number[] = []
    for (const k of [-1, 1]) for (const [s, w] of [[0.06, 0.13], [0.34, 0.12], [0.72, 0.03]]) { pos.push(w, 0, s * k, -w * 0.9, 0, s * k); wing.push(s, s) }
    for (const b of [0, 6]) idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3, b + 2, b + 3, b + 4, b + 4, b + 3, b + 5)
    const body = pos.length / 3
    for (const [x, y, z] of [[0.3, 0, 0], [0.05, 0.05, 0.07], [0.05, 0.05, -0.07], [0.05, -0.07, 0], [-0.32, 0.01, 0.06], [-0.32, 0.01, -0.06]]) { pos.push(x, y, z); wing.push(0) }
    for (const f of [[0, 1, 2], [0, 3, 1], [0, 2, 3], [1, 4, 2], [2, 4, 5], [3, 4, 1], [3, 2, 5], [3, 5, 4]]) idx.push(...f.map((v) => v + body))
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
    geometry.setAttribute('wing', new BufferAttribute(new Float32Array(wing), 1))
    geometry.setIndex(idx)
    geometry.computeVertexNormals()
    const material = new MeshStandardMaterial({ color: '#e9ebec', roughness: 0.8, side: DoubleSide }), time = { value: 0 }
    material.userData.time = time
    material.onBeforeCompile = (shader) => {
      shader.uniforms.time = time
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float wing; uniform float time;')
        // Mostly gliding, with a few beats now and then.
        .replace('#include <begin_vertex>', 'vec3 transformed = position; float own = float(gl_InstanceID) * 2.3, beat = smoothstep(0.2, 0.7, sin(time * 0.5 + own)); transformed.y += wing * (0.12 + 0.55 * beat * sin(time * 8.0 + own)) - wing * wing * 0.18;')
    }
    return { geometry, material, m: new Matrix4(), q: new Quaternion(), tilt: new Quaternion(), at: new Vector3(), one: new Vector3(1.25, 1.25, 1.25), up: new Vector3(0, 1, 0), along: new Vector3(1, 0, 0),
      birds: Array.from({ length: FLOCK }, () => ({ turn: r() * 6.3, wide: 14 + r() * 26, high: 7 + r() * 13, pace: (0.16 + r() * 0.14) * (r() > 0.5 ? 1 : -1), dx: (r() - 0.5) * 90, dz: (r() - 0.5) * 90 })) }
  }, [])
  useEffect(() => () => material.dispose(), [material])
  const middle = useRef<Pt | null>(null)
  useFrame((_, raw) => {
    const mesh = ref.current, dt = Math.min(raw, 0.05)
    if (!mesh) return
    material.userData.time.value += dt
    // The flock drifts after the player, never quite overhead.
    const to: Pt = [player.x - 22, player.z - 18], c = (middle.current ??= to)
    for (const k of [0, 1] as const) c[k] += (to[k] - c[k]) * Math.min(1, dt * 0.12)
    mesh.visible = daytime.minutes > 330 && daytime.minutes < 1160
    birds.forEach((b, i) => {
      b.turn += b.pace * dt
      const way = Math.sign(b.pace), dx = -Math.sin(b.turn) * way, dz = Math.cos(b.turn) * way
      at.set(c[0] + b.dx + Math.cos(b.turn) * b.wide, player.y + b.high + Math.sin(b.turn * 2 + i) * 1.6, c[1] + b.dz + Math.sin(b.turn) * b.wide)
      mesh.setMatrixAt(i, m.compose(at, q.setFromAxisAngle(up, Math.atan2(-dz, dx)).multiply(tilt.setFromAxisAngle(along, 0.35 * way)), one))
    })
    mesh.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[geometry, material, FLOCK]} frustumCulled={false} />
}
