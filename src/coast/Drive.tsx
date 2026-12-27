/** Driving Chapman's Peak: the hired car and whoever is in it, the others on the road, the booms, the camera behind, the sounds and the day going by. */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DynamicDrawUsage, Matrix4, MeshStandardMaterial, Vector3 } from 'three'
import type { InstancedMesh, Material, Mesh, PerspectiveCamera, SpotLight } from 'three'
import type { Assets } from '../city/assets'
import { seeded } from '../city/buildings'
import { SKY, WIND } from '../city/daylight'
import { Headlights } from '../city/Lighting'
import { axlesOf, carGeometry, farCar } from '../city/loft'
import type { CarShape } from '../city/loft'
import { PAINTS } from '../city/parked'
import { Figure, manned } from '../city/poses'
import { Stage } from '../city/Scene'
import { DROP, seatedGeometry } from '../city/seated'
import { Vehicles, newUnit } from '../city/vehicles'
import type { Unit } from '../city/vehicles'
import { DRIVING, DUE, isSunset, tollPaid } from '../life/coast'
import { useDressed } from '../life/dress'
import { SUNSET } from '../life/peak'
import type { SpotId } from '../life/places'
import { clock as told } from '../life/rules'
import { arrived, returnCar, save, say, sawCoast, stand, tick, useLife, world } from '../life/store'
import { RATE } from '../life/World'
import { Wayfinder } from '../map/Wayfinder'
import { isReady, listen, muffle, play, prepare, running } from '../sound/mixer'
import type { Voice } from '../sound/mixer'
import type { SoundName } from '../sound/synth'
import { browsing, daytime, input, player, useGame, view } from '../store'
import { boomGeometry } from './built'
import { AXLES, SEAT, roadster, screenGeometry } from './car'
import { Coastline } from './Coastline'
import { Skids } from './Skids'
import { FROM, atBooth, atLookout, crowd, flow, start, step, wayOf } from './steering'
import type { Drive as Driving, Other } from './steering'
import type { Coast } from './load'
import type { Bed, Road } from './road'
import { wheel } from './wheel'

/** How many times faster the clock runs on the wall at the lookout. */
const FASTER = 12
/** Which way the sun goes down from here, as a compass bearing in radians. */
const WEST = (-114 * Math.PI) / 180
/** The place on the wall by the lookout from which the least land stands in front of the sunset, in metres along the road. */
function bestSeat({ road, ground }: Coast) {
  let best = road.lookout, least = Infinity
  for (let d = road.lookout - 40; d <= road.lookout + 40; d += 4) {
    if (!road.walled(d)) continue
    const b = road.at(d), eye = b.y + 1.62, [x, z] = road.beside(d, b.r + 0.6)
    let high = -9
    for (const turn of [-0.3, 0, 0.3]) for (let far = 3; far < 260; far *= 1.25) { const y = ground.heightAt(x + Math.sin(WEST + turn) * far, z - Math.cos(WEST + turn) * far); if (y !== null) high = Math.max(high, (y - eye) / far) }
    if (high < least) { least = high; best = d }
  }
  return best
}
type Game = { road: Road; car: Driving; others: Other[]; /** 0 is down and 1 is up. */ booms: number; r: () => number; bump: number; scrape: number; /** How much the view still shakes from a knock. */ shake: number; /** They have driven off, so the way back is no longer where they stand. */ off: boolean }

const ahead = new Vector3()
/** Puts a vehicle's wheels on the road, `a` radians off the way to Noordhoek. */
function seat(u: Unit, road: Road, d: number, o: number, a: number, v: number, turn: number, { front: f, back: b }: { front: number; back: number }, bed: Bed) {
  road.at(d, bed)
  const x = bed.x - bed.dz * o, z = bed.z + bed.dx * o, c = Math.cos(a), s = Math.sin(a), dx = bed.dx * c - bed.dz * s, dz = bed.dz * c + bed.dx * s
  const y = (by: number) => road.at(d + by * c, bed).y + 0.03
  u.front.set(x + dx * f, y(f), z + dz * f); u.back.set(x + dx * b, y(b), z + dz * b)
  u.speed = Math.abs(v); u.tip = 0
  u.aim.copy(u.front).add(ahead.set(dx * Math.cos(turn) - dz * Math.sin(turn), 0, dz * Math.cos(turn) + dx * Math.sin(turn)).multiplyScalar(3))
  return { x, z, dx, dz }
}

export function Drive({ place, assets }: { place: Coast; assets: Assets }) {
  const { city, road } = place, r = useMemo(() => seeded(Date.now() % 9973, 3), [])
  const game = useMemo<Game>(() => { const car = start(road); return { road, car, others: crowd(assets.phone ? 7 : 12, r, road, car), booms: 0, r, bump: 0, scrape: 0, shake: 0, off: false } }, [road, assets, r])
  useMemo(() => {
    // Before the first picture, so the camera never looks out from under the sea.
    const { x, z } = road.at(game.car.d)
    Object.assign(player, { x, z, y: road.at(game.car.d).y })
  }, [road, game])
  useEffect(() => {
    /** Here a place is metres along the road and metres towards the sea. */
    const park = (d: number, o: number, a = 0) => {
      Object.assign(game.car, start(road, Math.min(road.length - 20, Math.max(20, d))), { o, a })
      const { x, z, dx, dz } = { ...road.at(game.car.d) }
      Object.assign(player, { x: x - dz * o, z: z + dx * o, y: road.at(game.car.d).y, facing: Math.atan2(dx, -dz) + a })
      input.yaw = player.facing; input.pitch = 0.12
      game.others.splice(0, Infinity, ...crowd(game.others.length, game.r, road, game.car))
    }
    world.put = ([d, o]) => park(d, o)
    world.go = () => park(FROM, -road.lane(FROM))
    world.arrive = () => world.go('hire')
    wheel.turn = () => { const { car } = game; if (Math.abs(car.v) > 1) return; car.v = car.u = car.w = 0; car.a = wayOf(car) > 0 ? Math.PI : 0; car.o = -Math.cos(car.a) * road.lane(car.d) }
    arrived('coast')
    return () => { wheel.turn = () => {}; wheel.hand = false; useLife.setState({ ready: false }) }
  }, [road, game])
  const spots = useMemo(() => {
    const at = (id: SpotId, label: string, d: number, o: number) => { const { dx, dz } = road.at(d); return { id, label, at: road.beside(d, o), face: [-dz, dx] as [number, number] } }
    return [at('hout', 'Hout Bay: give the car back', FROM, 0), at('booth', 'Toll plaza', road.toll, 0), at('lookout', 'Chapman’s Peak lookout', road.lookout, 6), at('noordhoek', 'Noordhoek: give the car back', road.length - FROM, 0)]
  }, [road])
  /** The way anywhere is along the road. */
  const guide = useMemo(() => ({ trail: (from: [number, number], to: [number, number]) => {
    const a = road.nearest(...from).d, b = road.nearest(...to).d, n = Math.ceil(Math.abs(b - a) / 14)
    return [from, ...Array.from({ length: Math.max(0, n - 1) }, (_, i): [number, number] => road.beside(a + ((b - a) * (i + 1)) / n, 0)), to]
  } }), [road])
  const goal = useMemo(() => () => spots.find((s) => s.id === aimOf(game)) ?? null, [spots, game]), playing = useLife((s) => !!s.life)
  return (
    <Stage city={city} assets={assets} walks={NOBODY}>
      {(mats) => (
        <>
          <Coastline place={place} assets={assets} mats={mats} />
          <Motor game={game} solid={mats.city} crowd={mats.crowd} phone={assets.phone} />
          <Others game={game} material={mats.city} />
          <Booms game={game} material={mats.city} />
          <Watching game={game} place={place} />
          <Day game={game} />
          <RoadSound game={game} />
          {playing && <Wayfinder spots={spots} goal={goal} guide={guide} />}
        </>
      )}
    </Stage>
  )
}
const NOBODY: never[] = []

/** Where the arrow leads: the toll, the lookout, then on to whichever end the player is heading for. */
function aimOf({ car, road }: Game): SpotId | null {
  const { life } = useLife.getState()
  if (!life) return null
  if (!tollPaid(life) && car.d < road.toll) return 'booth'
  if (!life.did.includes('see:chapmans') || (life.time < SUNSET.to && life.time > SUNSET.from - 60 && !life.did.includes('live:chapmans'))) return 'lookout'
  return wayOf(car) > 0 ? 'noordhoek' : 'hout'
}

/** Metres across its lamps. */
const ROUND: [number, number] = [0.1, 0.05]
/** The hired car, with the player at the wheel. */
function Motor({ game, solid, crowd, phone }: { game: Game; solid: Material; crowd: Material; phone: boolean }) {
  const { road, car } = game, body = useRef<InstancedMesh>(null), driver = useRef<InstancedMesh>(null), glass = useRef<Mesh>(null), lamp = useRef<SpotLight>(null), outfit = useDressed()
  const kit = useMemo(() => ({ units: [newUnit()], geometry: roadster(), screen: screenGeometry(), springs: { at: 0, rate: 0, y: NaN, climb: 0 }, clear: new MeshStandardMaterial({ color: 0xbfd6d8, transparent: true, opacity: 0.13, roughness: 0.05, metalness: 0.2, depthWrite: false, side: 2 }), m: new Matrix4(), part: new Matrix4(), bed: {} as Bed }), [])
  const { geometry, gait } = useMemo(() => manned(seatedGeometry('player', outfit), 1), [outfit]), figure = useMemo(() => new Figure(3, 'ride'), [])
  useEffect(() => () => { kit.geometry.dispose(); kit.screen.dispose(); kit.clear.dispose() }, [kit])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame((_, raw) => {
    const { resting, journey, life } = useLife.getState(), still = browsing() || !!journey || resting || !useGame.getState().started, dt = still ? 0 : Math.min(raw, 0.05), feet = still || useGame.getState().bare ? { x: 0, y: 0 } : { x: input.x, y: input.y, hand: wheel.hand }
    if (dt) {
      const shut = !!life && !tollPaid(life)
      // Two short steps, so nothing passes through anything on a slow phone.
      for (let k = 0; k < 2; k++) { step(car, road, feet, game.others, shut, dt / 2); game.bump = Math.max(game.bump, car.hit); if (car.scrape) game.scrape = 0.15 }
      flow(game.others, car, road, game.r, dt)
    }
    const at = seat(kit.units[0], road, car.d, car.o, car.a, still ? 0 : car.v, car.wheels, AXLES, kit.bed)
    if (dt) {
      // The body keeps going up when the road stops climbing, and sinks in the dips.
      const u = kit.units[0], s = kit.springs, y = road.at(car.d).y, climb = Number.isNaN(s.y) || Math.abs(y - s.y) > 1 ? 0 : (y - s.y) / dt, jolt = Math.max(-14, Math.min(14, (climb - s.climb) / dt))
      u.inked = true; s.y = y; s.climb += (climb - s.climb) * Math.min(1, dt * 14)
      s.rate += (-s.at * 95 - s.rate * 5.5 - jolt * 0.5) * dt
      s.at = Math.max(-0.07, Math.min(0.09, s.at + s.rate * dt)); u.lift = s.at
      if (game.bump > 1.2 && game.shake < game.bump * 0.02) {
        // A knock throws the body about on its springs.
        const hard = Math.min(1, game.bump / 12)
        game.shake = Math.min(0.24, game.bump * 0.022); s.rate += hard * 1.1; u.pitchRate -= hard * 0.9; u.rollRate += hard * 1.1 * (car.o > 0 ? 1 : -1)
      }
    }
    Object.assign(player, { x: at.x, z: at.z, y: road.at(car.d).y, facing: Math.atan2(at.dx, -at.dz) })
    Object.assign(wheel, { speed: car.v, lookout: (road.lookout - car.d) * wayOf(car) })
  }, -2)
  useFrame(() => {
    if (!body.current || !driver.current || !glass.current) return
    if (lamp.current) {
      const { front: f, back: b } = kit.units[0], on = ahead.copy(f).sub(b).normalize()
      lamp.current.intensity = SKY.lamps.value * 190
      lamp.current.position.copy(f).addScaledVector(on, 0.75); lamp.current.position.y += 0.75
      lamp.current.target.position.copy(f).addScaledVector(on, 16); lamp.current.target.updateMatrixWorld()
    }
    figure.hands('carry')
    figure.draw(gait, 0)
    body.current.getMatrixAt(0, kit.m)
    glass.current.matrix.copy(kit.m)
    driver.current.setMatrixAt(0, kit.m.multiply(kit.part.makeTranslation(SEAT[0], SEAT[1] - (0.92 - DROP) + 0.05, SEAT[2])))
    driver.current.instanceMatrix.needsUpdate = true
  }, -1.4)
  return (
    <>
      <Vehicles units={kit.units} geometry={kit.geometry} axles={AXLES} material={solid} body={body} shadow={[4.3, 1.7]} spring={1.35} />
      <Skids car={car} unit={kit.units[0]} road={road} phone={phone} scraping={() => game.scrape} />
      {/* Always there and only turned up at dusk, because a light that comes and goes would have every surface worked out again. */}
      <spotLight ref={lamp} color={0xffe2b0} intensity={0} angle={0.62} penumbra={0.85} distance={90} decay={1.35} />
      <mesh ref={glass} geometry={kit.screen} material={kit.clear} matrixAutoUpdate={false} frustumCulled={false} />
      <instancedMesh ref={driver} args={[geometry, crowd, 1]} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage} castShadow receiveShadow />
      <Headlights of={body} units={kit.units} nose={1.96} tail={-2.035} high={0.63} back={0.6} out={0.585} apart={-0.085} round={ROUND} />
    </>
  )
}

const SHAPES: CarShape[] = ['hatch', 'suv', 'sedan']
/** Other people out for a drive. */
function Others({ game, material }: { game: Game; material: Material }) {
  const { road, others } = game
  const kinds = useMemo(() => SHAPES.map((shape, k) => {
    const mine = others.map((_, i) => i).filter((i) => i % SHAPES.length === k)
    return { shape, mine, axles: axlesOf(shape), geometry: carGeometry(shape, true), distant: farCar(shape, true), units: mine.map(newUnit), paints: mine.map((i) => PAINTS[(i * 3) % PAINTS.length]), body: { current: null as InstancedMesh | null } }
  }), [others])
  const bed = useMemo(() => ({} as Bed), [])
  useFrame(({ camera }) => {
    for (const k of kinds) k.mine.forEach((i, n) => {
      const c = others[i], u = k.units[n], a = (c.way > 0 ? 0 : Math.PI) + c.a
      const { x, z } = seat(u, road, c.d, c.o - c.way * road.lane(c.d), a, c.v, road.at(c.d + c.way * 5).bend * c.way * 5, k.axles, bed)
      u.away = Math.hypot(x - camera.position.x, z - camera.position.z) > 900
    })
  }, -1.8)
  return kinds.map((k) => (
    <group key={k.shape}>
      <Vehicles units={k.units} geometry={k.geometry} distant={k.distant} axles={k.axles} material={material} body={k.body} shadow={[4.2, 1.76]} paints={k.paints} />
      <Headlights of={k.body} units={k.units} apart={0.09} nose={2} tail={k.shape === 'sedan' ? -2.25 : -1.95} />
    </group>
  ))
}

/** One boom for each lane, which go up for anyone who has paid. */
function Booms({ game, material }: { game: Game; material: Material }) {
  const { road, others, car } = game, left = useRef<Mesh>(null), right = useRef<Mesh>(null), geometry = useMemo(boomGeometry, []), up = useRef([0, 0])
  useEffect(() => () => geometry.dispose(), [geometry])
  const { x, y, z, dx, dz } = useMemo(() => ({ ...road.at(road.toll) }), [road]), turn = Math.atan2(-dz, dx)
  useFrame((_, raw) => {
    const { life } = useLife.getState(), paid = !life || tollPaid(life)
    ;[left.current, right.current].forEach((m, i) => {
      if (!m) return
      const way = i ? -1 : 1, near = (d: number) => Math.abs(d - road.toll) < 9
      const open = others.some((c) => c.way === way && near(c.d)) && !(near(car.d) && !paid) || (paid && Math.abs(car.d - road.toll) < 16)
      up.current[i] += Math.max(-raw * 1.1, Math.min(raw * 1.6, (open ? 1 : 0) - up.current[i]))
      m.rotation.set(0, turn + (i ? -Math.PI / 2 : Math.PI / 2), up.current[i] * 1.4)
    })
  }, -1.7)
  const at = (o: number): [number, number, number] => [x - dz * o, y + 1.05, z + dx * o]
  return <><mesh ref={left} geometry={geometry} material={material} position={at(-0.9)} rotation-order="YXZ" castShadow /><mesh ref={right} geometry={geometry} material={material} position={at(0.9)} rotation-order="YXZ" castShadow /></>
}

/** The camera: behind the car on the road, or the player's own eyes on the wall at the lookout. */
function Watching({ game, place }: { game: Game; place: Coast }) {
  const { road, car } = game, resting = useLife((s) => s.resting), journey = useLife((s) => !!s.journey)
  useEffect(() => {
    const eye = new Vector3(), to = new Vector3(), bed = {} as Bed
    useGame.getState().set({ hidden: true })
    if (resting) {
      const d = bestSeat(place), b = road.at(d), o = b.r + 0.6, [x, z] = road.beside(d, o)
      eye.set(x, b.y + 1.62, z)
      // Towards the sun, wherever it stands.
      input.yaw = (Math.min(-90, -90 - 0.02 * (useLife.getState().life?.time ?? 0)) * Math.PI) / 180
      // On a tall screen the view is raised, to be filled with sky and sea instead of grass.
      input.pitch = innerWidth < innerHeight ? -0.13 : 0.02
      view.hold = (camera) => { const k = Math.cos(input.pitch); camera.position.copy(eye); camera.lookAt(to.set(Math.sin(input.yaw) * k, -Math.sin(input.pitch), -Math.cos(input.yaw) * k).add(eye)) }
    } else {
      let lag = car.a, round = 0, tilt = 0, was = input.yaw, high = 0.12, began = false
      input.pitch = input.looked === Infinity ? input.pitch : 0.12
      const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
      view.hold = (camera, dt) => {
        road.at(car.d, bed)
        if (!began) { began = true; lag = car.a; was = player.facing; if (input.looked === Infinity) round = wrap(input.yaw - player.facing) }
        else round = wrap(round + wrap(input.yaw - was))
        // The view swings back behind the car once it is moving and nobody is looking round.
        if (performance.now() - input.looked > 1400) { const back = Math.min(1, dt * Math.min(2.2, Math.abs(car.v) * 0.35)); round -= round * back; high += (0.12 - high) * back; input.pitch += (0.12 - input.pitch) * back }
        high = input.pitch
        lag = lag + wrap(car.a - lag) * Math.min(1, dt * 4.2)
        tilt += (Math.max(0, Math.min(1, Math.abs(car.v) / 22)) - tilt) * Math.min(1, dt * 2)
        const way = lag + round, tall = (camera as PerspectiveCamera).aspect < 0.8 ? 1.12 : 1, far = (5.3 + tilt * 0.9) * tall * Math.max(0.45, Math.cos(high * 0.9)), b = road.at(car.d - Math.cos(way) * far, {} as Bed)
        // Never inside the cliff, and never further out than the wall and a step.
        const o = Math.min(b.r + 2.2, Math.max(-b.l - 0.7, car.o - Math.sin(way) * far)), [x, z] = road.beside(car.d - Math.cos(way) * far, o), y = road.at(car.d).y
        eye.set(x, Math.max(b.y + 0.7, y + 1.32 + Math.sin(high) * 5.2), z)
        const f = player.facing + round * 0.0
        to.set(player.x + Math.sin(f) * 1.2 * Math.cos(round), y + 1.12 + Math.max(0, -high) * 3, player.z - Math.cos(f) * 1.2 * Math.cos(round))
        if (game.shake > 0.002) {
          const t = performance.now() / 1000, k = game.shake
          eye.x += Math.sin(t * 61) * k * 0.5; eye.y += Math.sin(t * 73 + 1) * k * 0.6; eye.z += Math.sin(t * 67 + 2) * k * 0.5
          game.shake *= Math.exp(-dt * 5.5)
        }
        camera.position.copy(eye); camera.lookAt(to)
        input.yaw = was = wrap(player.facing + round)
      }
    }
    return () => { view.hold = null; useGame.getState().set({ hidden: false }) }
  }, [resting, road, car, place, journey])
  return null
}

/** The clock, what is in reach, and getting the car back in time. */
function Day({ game }: { game: Game }) {
  const { road, car } = game, c = useRef({ wait: 0, saved: 0, light: false, warned: false })
  useFrame((_, raw) => {
    const now = c.current
    if ((now.wait += Math.min(raw, 0.2)) < 0.2) return
    const dt = now.wait
    now.wait = 0
    const { resting } = useLife.getState()
    tick(dt * (resting ? RATE * FASTER : DRIVING), false)
    if ((now.saved += dt) > 5) { now.saved = 0; save() }
    const s = useLife.getState(), still = Math.abs(car.v) < 0.6
    if (s.journey) return
    // Somebody only looking round can sit on the wall too.
    let near: SpotId | null = null
    if (car.d > 120) game.off = true
    if (!resting && still) near = atLookout(car, road) ? 'lookout' : !s.life ? null : !tollPaid(s.life) && atBooth(car, road) ? 'booth' : game.off && car.d < 90 ? 'hout' : car.d > road.length - 90 ? 'noordhoek' : null
    const aim = aimOf(game)
    if (near !== s.near || aim !== s.aim) useLife.setState({ near, aim })
    if (!s.life) return
    daytime.day = (s.life.week - 1) * 7 + s.life.day
    daytime.minutes = s.life.time
    const { time } = s.life
    if (Math.abs(car.d - road.lookout) < 60 && (still || resting)) sawCoast(isSunset(time))
    if (resting) { if (time < SUNSET.to) now.light = true; else if (now.light) { now.light = false; stand(); say(`The sun is down. The car is due back by ${told(DUE)}.`) } else if (time > DUE - 30) stand() }
    if (!now.warned && time > DUE - 25) { now.warned = true; say(`The car is due back at ${told(DUE)}!`) }
    if (time < DUE - 30) now.warned = false
    if (time >= DUE) { say('The hire office sent someone to fetch the car, and you.'); returnCar('noordhoek') }
  })
  return null
}

const still = (slide: number) => slide < 0.12 || browsing()
function RoadSound({ game }: { game: Game }) {
  const { car, road } = game, voices = useRef(new Map<string, Voice>()), t = useRef({ next: 0, gull: 6 })
  useEffect(() => {
    const all = voices.current, making = setInterval(() => { if (!prepare()) clearInterval(making) }, 80)
    const stop = useLife.subscribe((s, was) => { if (s.life && was.life && s.life.cash < was.life.cash) play('pay', { gain: 0.5, indoors: true }) })
    return () => { clearInterval(making); stop(); all.forEach((v) => v.stop()); all.clear() }
  }, [])
  useFrame((_, raw) => {
    const d = running(), c = t.current, all = voices.current
    if (!d) return
    if (game.bump > 1) {
      play('thud', { gain: Math.min(1, game.bump * 0.11), rate: (game.bump > 5 ? 0.7 : 0.9) + Math.random() * 0.2 })
      // Metal and stone, for a hard one.
      if (game.bump > 5) play('plate', { gain: Math.min(0.6, game.bump * 0.05), rate: 0.55 + Math.random() * 0.15 })
    }
    game.bump = 0
    game.scrape = Math.max(0, game.scrape - raw)
    if ((c.next -= Math.min(raw, 0.2)) > 0) return
    c.next = 0.05
    const { started } = useGame.getState(), { resting } = useLife.getState(), blow = WIND.strength.value, fast = Math.abs(car.v), sea = 1 - Math.min(1, road.at(car.d).y / 190)
    listen(d, { x: player.x, y: player.y + 1.4, z: player.z }, input.yaw)
    muffle(d, started ? 1 : 0)
    if (!started) { all.forEach((v) => v.stop()); all.clear(); return }
    const keep = (id: string, name: SoundName, gain: number) => {
      let v = all.get(id)
      if (!v && gain > 0.01 && isReady(name)) { v = play(name, { loop: true, gain: 0 }) ?? undefined; if (v) all.set(id, v) }
      v?.gain(gain, 0.2)
      return v
    }
    // Four gears, heard as the note dropping back at each change.
    const gear = [0, 6, 11.5, 17].filter((v) => fast >= v).length, low = [0, 6, 11.5, 17][gear - 1], high = [6, 11.5, 17, 24][gear - 1], turn = 0.72 + (gear > 1 ? 0.22 : 0) + ((fast - low) / (high - low)) * 0.62, push = Math.max(0, input.y)
    keep('engine', 'engine', resting || browsing() ? 0 : 0.26 + 0.16 * push + fast * 0.006)?.rate(turn)
    keep('wind', 'wind', 0.12 + 0.5 * blow * blow + (fast / 22) ** 2 * 0.42)?.rate(0.85 + 0.35 * blow + fast * 0.012)
    keep('surf', 'surf', 0.14 + 0.34 * sea)
    keep('scrape', 'skid', game.scrape > 0 && fast > 1 ? 0.22 : 0)?.rate(0.5)
    const slide = Math.max(car.front * 0.8, car.back)
    keep('skid', 'squeal', still(slide) ? 0 : 0.1 + slide * 0.34)?.rate(0.82 + Math.min(0.3, fast * 0.012))
    if ((c.gull -= 0.05) < 0) { c.gull = 9 + Math.random() * 16; play('gull', { gain: 0.18, rate: 0.9 + Math.random() * 0.2 }) }
  })
  return null
}
