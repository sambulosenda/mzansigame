import { boundsOf } from '../player/bounds'
import { footings } from '../city/footing'
/** Everything the day in the life adds to the street: taxis, stalls' people, signs, the pointer and the room. */
import { Html } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AdditiveBlending, Color, DoubleSide, DynamicDrawUsage, Matrix4 } from 'three'
import type { BufferGeometry, Group, InstancedMesh, Material, Mesh } from 'three'
import type { RefObject } from 'react'
import type { Assets } from '../city/assets'
import type { City } from '../city/data'
import { strideTurn } from '../city/gait'
import { DOORWAY, TAXI_LAMPS } from '../city/cab'
import { ROUNDS, TO_MOUNTAIN, TO_SEA_POINT } from '../city/livery'
import { axlesOf, carGeometry, farCar, personGeometry } from '../city/loft'
import { cabinGeometry, taxiDoorGeometry, taxiGeometry } from '../city/minibus'

import { Mesher, hex } from '../city/mesher'
import { Headlights } from '../city/Lighting'
import { Patches, place } from '../city/moving'
import { standersIn } from '../city/standers'
import type { Stander } from '../city/standers'
import { Figure, manned } from '../city/poses'
import { robotClock } from '../city/robots'
import { sight } from '../city/sight'
import { Vehicles, afoot, downed, newUnit } from '../city/vehicles'
import { PAVEMENT, ROAD } from '../city/streets'
import { LAYER } from '../city/surfaces'
import { distance } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { browsing, STRIDE, daytime, input, player, useGame, view } from '../store'
import { Friends } from '../friends/Friends'
import { SERVER, freePost, onlooker, shared, useFriends } from '../friends/shared'
import { Coffee } from './CoffeeCart'
import { compass } from './compass'
import { Wayfinder } from '../map/Wayfinder'
import { picked, useAtlas } from '../map/atlas'
import { createGuide } from './guide'
import { FarTaxi } from './FarTaxi'
import { Filling } from './Filling'
import { Kombi, boardCab, cab } from './Kombi'
import { Round } from './Round'
import { eatingAt, findPlaces, nearestSpot, stopAt } from './places'
import type { Places, Spot } from './places'
import { Restaurant, dining } from './Restaurant'
import { isPicture } from './art'
import { buildRoom } from './room'
import { FIRST_DECOR, furnished } from './things'
import { openNow } from './nights'
import { FirstThursday, Hung } from './FirstThursday'
import { ahead, buildPassing } from './route'
import type { Lane } from './route'
import { PLACES_TO_EAT, isServing } from '../city/eateries'
import { EATS } from './eats'
import { Eateries, guests } from './Eateries'
import { STALL, canMake, goal, hiring, rentOf, shopOpen } from './rules'
import { Business, follow, standsAt } from './Business'
import { Moments, strangerAt } from './StreetMoments'
import { labelOf } from './label'
import { forecast } from './weather'
import { aboard, arrived, board, did, hire, inRoom, rank, reachStop, save, say, talker, tick, tripOf, useLife, world } from './store'
import { Sound } from '../sound/Sound'
import { TOWN, bayAt } from './bay'
import { TAXI_AXLES as AXLES, carry, driving, facing, steer } from './steer'
import { obstacles } from '../physics/obstacles'
import { me } from '../player/me'
import { fall } from '../player/road'
import { CARS, TAXIS, fleet, hull, inRoad, lookOut, moveCars, moveTaxis, start, startTaxis, waitFor } from './taxis'

export const usable = (s: Spot) => {
  const { life } = useLife.getState()
  if (s.id === 'mine') return !!life
  if (s.id === 'moment') return talker()?.said === -1
  // The shop to let is no use to someone without a stall, and new players begin right beside it.
  if (s.id === 'shop') return !!life?.path.shop
  if (s.id === 'braai' || s.id === 'band' || s.id.startsWith('gallery')) return !!life && openNow(life)
  if (s.id === 'seapoint' || s.id === 'mountain') return !shared.now
  // The road is only for someone living a week here, on their own.
  if (s.id === 'hire') return !!life && !shared.now
  const eating = eatingAt(s.id)
  if (eating) return isServing(PLACES_TO_EAT[eating.place]) && (eating.kind !== 'seat' || !guests.busy[eating.place]?.[eating.table])
  return s.id.startsWith('table') ? !dining.busy[Number(s.id.slice(5))] : s.id !== 'dorm' || life?.lodging === 'dorm'
}

export function LifeWorld({ city, assets, solid, crowd, kombi, riders }: { city: City; assets: Assets; solid: Material; crowd: Material; /** The same two, lit for the inside of a taxi. */ kombi: Material; riders: Material }) {
  // Worked out while the street loads, not when someone presses start.
  const places = useMemo(() => findPlaces(city), [city]), guide = useMemo(() => createGuide(city), [city])
  const bay = useMemo(() => bayAt(places.loop, places.spot('seapoint').at, TOWN), [places]), climb = useMemo(() => bayAt(places.loop, places.spot('mountain').at, TOWN), [places])
  const friends = useFriends((s) => s.phase !== 'off')
  const work = useMemo(() => ({ cart: places.spot('cart'), stall: places.spot('stall'), crew: places.spot('crew') }), [places])
  const playing = useLife((s) => !!s.life), heading = useAtlas((s) => !!s.to), next = useCallback(() => targetOf(places), [places])

  useEffect(() => {
    world.put = ([x, z], face, exact) => {
      const [px, pz] = exact ? [x, z] : boundsOf(city).free(x, z)
      Object.assign(player, { x: px, z: pz, y: city.ground.heightAt(px, pz) })
      if (face) { player.facing = Math.atan2(face[0], -face[1]); input.yaw = player.facing }
    }
    world.arrive = () => { world.put(places.arrive.at, places.arrive.way) }
    world.go = (id) => {
      const s = places.spot(id)
      // Come out of a door looking down the street, so the camera isn't pressed against the wall. The same goes for the coffee cart, and for the taxi at the kerb.
      world.put(s.at, id === 'home' || id === 'dorm' || id === 'cart' || id === 'mine' || id === 'shop' || id === 'hire' || id === 'seapoint' || id === 'mountain' ? [s.face[1], -s.face[0]] : [-s.face[0], -s.face[1]])
    }
    shared.lengths = [places.loop.path.length, places.loop.cars.path.length]
    shared.waits = places.loop.stops.map((s) => s.wait)
    arrived('town')
    return () => useLife.setState({ ready: false })
  }, [city, places])

  return (
    <>
      {SERVER && <Friends city={city} material={crowd} rank={places.spot('seapoint')} work={work} />}
      <Sound city={city} places={places} />
      <Taxis city={city} places={places} material={solid} />
      <FarTaxi city={city} bay={bay} material={solid} signs={TO_SEA_POINT} />
      {!friends && <FarTaxi city={city} bay={climb} material={solid} signs={TO_MOUNTAIN} route="mountain" />}
      <Filling city={city} filling={places.filling} solid={solid} crowd={crowd} />
      <Kombi solid={kombi} crowd={riders} />
      <Cars city={city} places={places} material={solid} />
      <Signs city={city} places={places} material={solid} />
      <Sellers city={city} places={places} material={crowd} />
      {playing && <Clock city={city} places={places} />}
      <Wayfinder spots={places.spots} goal={next} guide={guide} />
      {playing && <Labels city={city} places={places} />}
      {(playing || heading) && <Pointer city={city} find={() => picked() ?? next()} />}
      <Restaurant city={city} solid={solid} crowd={crowd} />
      <Eateries city={city} solid={solid} crowd={crowd} phone={assets.phone} />
      <Round city={city} places={places} crowd={crowd} />
      <Coffee city={city} solid={solid} crowd={crowd} />
      <FirstThursday city={city} places={places} solid={solid} crowd={crowd} phone={assets.phone} />
      <Shopper city={city} places={places} material={crowd} />
      <Business city={city} places={places} solid={solid} crowd={crowd} />
      <Moments city={city} places={places} crowd={crowd} />
      <Camera city={city} places={places} material={solid} />
    </>
  )
}

/** Game minutes in a real second. */
export const RATE = 0.5
/** Runs the clock. Also works out what is in reach and what the next goal is. */
function Clock({ city, places }: { city: City; places: Places }) {
  const wait = useRef(0), sinceSave = useRef(0)
  useFrame((_, raw) => {
    wait.current += Math.min(raw, 0.2)
    if (wait.current < 0.2) return
    const dt = wait.current
    wait.current = 0
    tick(dt * RATE, STRIDE.speed.value > 3)
    if ((sinceSave.current += dt) > 5) { sinceSave.current = 0; if (useLife.getState().riding < 0) save() }
    const s = useLife.getState(), here: Pt = [player.x, player.z]
    if (!s.life) return
    daytime.day = (s.life.week - 1) * 7 + s.life.day
    // A round moves on a stop at a time, so let the light catch up gently.
    daytime.minutes = s.life.trip && Math.abs(s.life.time - daytime.minutes) < 60 ? daytime.minutes + (s.life.time - daytime.minutes) * Math.min(1, dt * 0.35) : s.life.time
    const near = !s.far && s.riding < 0 ? nearestSpot(places, here, usable)?.id ?? null : null
    if (near !== s.near) useLife.setState({ near })
    if (s.waiting >= 0 && distance(here, s.hired ? places.spot('crew').at : places.loop.stops[s.waiting].wait) > (s.hired ? 11 : 5)) {
      if (s.hired) say('Uncle Faiez drove on without you.')
      useLife.setState({ waiting: -1, hired: false, taxiHere: false })
    }
    if (s.riding < 0 && !s.far) {
      for (const v of places.sights) if (distance(here, v.at) < v.within) did(v.mark)
      // Weather only counts when you are out in it.
      const { windy, outage } = forecast(s.life.week, s.life.day), { time } = s.life
      if (!s.panel && !city.indoors(...here)) { if (windy && time > 9 * 60) did('live:wind'); if (outage && time >= outage.from && time < outage.to) did('live:dark') }
    }
    const aim = targetOf(places)?.id ?? null
    if (aim !== s.aim) useLife.setState({ aim })
  })
  return null
}

function targetOf(places: Places) {
  const { life } = useLife.getState()
  if (!life) return null
  const { spot, id, free } = goal(life)
  if (free) return null
  if (id) return places.spot(id)
  if (spot === 'home') return places.spot(life.lodging === 'dorm' && life.cash < rentOf(life) ? 'dorm' : 'home')
  const here: Pt = [player.x, player.z], left = places.spots.filter((s) => s.id.startsWith('gallery') && !life.did.includes(s.id))
  if (spot === 'cafe') {
    const inside = places.rooms.find((r) => r.holds(...here))
    if (inside) return places.spot(`till${inside.index}`)
    // Somewhere open that sells a proper meal they can pay for, or the fruit stall.
    const fed = places.rooms.filter((r) => isServing(r.spec) && EATS[r.spec.kitchen].some((m) => m.food >= 20 && m.price <= life.cash && canMake(life, m)))
    const open = [...(shopOpen(life.time) ? [places.spot('fruit')] : []), ...fed.map((r) => places.spot(`food${r.index}`))]
    if (open.length) return open.reduce((best, s) => (distance(here, s.at) < distance(here, best.at) ? s : best))
  }
  const options = spot === 'gallery' && left.length ? left : (spot === 'cafe' ? ['fruit'] as const : spot === 'shops' ? ['clothes', 'furniture'] as const : hiring(life.time)).map(places.spot)
  return options.reduce((best, s) => (distance(here, s.at) < distance(here, best.at) ? s : best))
}

const LIVERY = Array.from({ length: TAXIS }, (_, i) => ROUNDS[i % ROUNDS.length])

/** Minibus taxis go round the loop, stop for the player when asked, and brake for anyone in the road. */
function Taxis({ city, places, material }: { city: City; places: Places; material: Material }) {
  const { loop } = places
  const { stops, path } = loop
  const ref = useRef<InstancedMesh>(null), doors = useRef<InstancedMesh>(null), cabins = useRef<InstancedMesh>(null)
  const { geometry, distant, cabin, door, open, m, part, taxis, units } = useMemo(() => ({ geometry: taxiGeometry(true), distant: taxiGeometry(true, false, true), cabin: cabinGeometry(), door: taxiDoorGeometry(), open: new Float32Array(TAXIS), m: new Matrix4(), part: new Matrix4(), taxis: startTaxis(loop), units: Array.from({ length: TAXIS }, newUnit) }), [loop])
  useEffect(() => () => { [geometry, distant, cabin, door].forEach((g) => g.dispose()) }, [geometry, distant, cabin, door])
  const last = useRef(0)
  useEffect(() => { driving.set(loop, taxis); return () => { driving.delete(loop) } }, [loop, taxis])
  useFrame((_, raw) => {
    // Opening the menu holds a ride where it is, like the clock.
    const s = useLife.getState(), still = s.riding >= 0 && browsing(), dt = still ? 0 : Math.min(raw, 0.05), { now } = shared
    // On a shared street the server drives, so everyone sees the same traffic.
    if (now) {
      robotClock.seconds = shared.seconds
      taxis.forEach((t, i) => Object.assign(t, { d: now.taxis[i].d, speed: now.taxis[i].speed, halt: 0 }))
      // A taxi with friends working in it keeps its door open at a stop.
      for (const { taxi, trip } of useFriends.getState().rounds) if (trip && !trip.moving && taxis[taxi].speed < 0.05) Object.assign(taxis[taxi], { halt: 9, last: stopAt(trip.stop) })
    }
    else robotClock.seconds += dt
    const trip = s.riding >= 0 ? tripOf(s) : null
    if (trip) {
      const t = taxis[s.riding], off = trip.moving ? stopAt(trip.stop + 1) : stopAt(trip.stop)
      // The taxi stands at the stop for as long as the round needs it to.
      if (!trip.moving) { t.halt = 9; t.last = off }
      else if (t.last === stopAt(trip.stop)) t.halt = Math.min(t.halt, 1.1)
      if (s.off !== off) useLife.setState({ off })
      compass.gap = ahead(loop, t.d, stops[off].d)
    } else if (s.riding >= 0) {
      const d = taxis[s.riding].d
      let next = 0
      // A stop too close to brake for counts as passed.
      stops.forEach((p, i) => { if (ahead(loop, d + 28, p.d) < ahead(loop, d + 28, stops[next].d)) next = i })
      if (s.off === -2) useLife.setState({ off: next, nextStop: next })
      else if (s.off < 0 && next !== s.nextStop) useLife.setState({ nextStop: next })
    }
    const stuck: boolean[] = []
    if (now) now.taxis.forEach((t, i) => { stuck[i] = t.blocked })
    // Even standing still, a taxi beside its stop would arrive.
    else if (!still) moveTaxis(loop, taxis, dt, {
      waiting: s.waiting, riding: s.riding, off: s.off,
      blocked: (i) => {
        return (stuck[i] = inTheWay(loop, taxis[i].d, 2.7))
      },
      room: (i, dt) => Math.min(waitFor(loop, taxis[i], fallen()), lookOut(loop, taxis[i], 2.7, people(), obstacles, dt)),
    }, robotClock.seconds)
    taxis.forEach((t, i) => {
      steer(units[i], loop, t, city, AXLES)
      if (still) units[i].speed = 0
      const u = units[i], x = (u.front.x + u.back.x) / 2, z = (u.front.z + u.back.z) / 2
      fleet[i] = { x, z, speed: units[i].speed, halt: t.halt, blocked: !!stuck[i] }
      if (i !== s.riding) return
      last.current = trip && !trip.moving ? facing(u) : carry(u, last.current)
    })
    const here = s.waiting >= 0 && taxis.some((t) => t.halt > 0 && t.last === s.waiting)
    if (here !== s.taxiHere) useLife.setState({ taxiHere: here })
    // With friends, the street says when the taxi has reached a stop.
    if (trip) { if (!now && trip.moving && s.off === stopAt(trip.stop + 1) && taxis[s.riding].halt > 0 && taxis[s.riding].last === s.off) reachStop() }
    else if (s.riding >= 0 && s.off >= 0 && taxis[s.riding].halt > 0 && taxis[s.riding].last === s.off) {
      const p = path.sample(stops[s.off].d)
      taxis[s.riding].halt = 2.5
      view.ride = false
      useGame.getState().set({ hidden: false })
      useLife.setState({ riding: -1, off: -1 })
      world.put(stops[s.off].wait, [p.dx, p.dz])
      say(`You got off at ${stops[s.off].name}.`)
      save()
    }
  }, -2)
  // The sliding doors, once each taxi is in place.
  useFrame((_, raw) => {
    if (!ref.current || !doors.current || !cabins.current) return
    const dt = Math.min(raw, 0.05), { riding } = useLife.getState()
    taxis.forEach((t, i) => {
      open[i] = Math.min(1, Math.max(0, open[i] + (t.halt > 0.9 && t.speed === 0 ? dt : -dt) / 0.75))
      const k = open[i] * open[i] * (3 - 2 * open[i])
      if (i === riding) boardCab(ref.current, i, units[i], last.current, k, dt)
      ref.current!.getMatrixAt(i, m)
      // From inside, the player sees the finer seats and door in Kombi.tsx instead.
      if (i === riding && cab.on) m.multiply(part.makeScale(0, 0, 0))
      cabins.current!.setMatrixAt(i, m)
      doors.current!.setMatrixAt(i, m.multiply(part.makeTranslation(-DOORWAY.slide * k, 0, -DOORWAY.out * Math.min(1, open[i] * 5))))
    })
    cabins.current.instanceMatrix.needsUpdate = doors.current.instanceMatrix.needsUpdate = true
  }, -1.4)
  useEffect(() => {
    hull.mesh = ref.current
    const at = (stop: number) => taxis.findIndex((t) => t.halt > 0 && t.last === stop)
    rank.board = (stop) => { const i = at(stop); if (i >= 0) { taxis[i].halt = 0.6; board(i) } }
    rank.hire = (stop) => { const i = at(stop); if (i >= 0) hire(i) }
    rank.resume = (stop) => {
      // The nearest taxi backs up or skips forward, so none end up on top of each other.
      const { d } = loop.stops[stop], gaps = taxis.map((t) => Math.min(ahead(loop, t.d, d), ahead(loop, d, t.d))), i = gaps.indexOf(Math.min(...gaps))
      Object.assign(taxis[i], { d, speed: 0, halt: 9, last: stop })
      return i
    }
    rank.drop = (stop) => {
      const i = at(stop), p = path.sample(stops[stop].d)
      if (i >= 0) taxis[i].halt = 2.5
      view.ride = false
      world.put(stops[stop].wait, [p.dx, p.dz])
    }
    return () => { hull.mesh = null }
  }, [taxis, loop])
  return <><Vehicles units={units} geometry={geometry} distant={distant} axles={AXLES} material={material} body={ref} shadow={[5.4, 1.84]} liveries={LIVERY} /><instancedMesh ref={cabins} args={[cabin, material, TAXIS]} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage} /><instancedMesh ref={doors} args={[door, material, TAXIS]} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage} /><Headlights of={ref} units={units} {...TAXI_LAMPS} /></>
}

/** The player is standing in the road just ahead of a vehicle with its nose at `nose`. */
function inTheWay(lane: Lane, d: number, nose: number) {
  return (!view.shot && !view.ride && !view.film && inRoad(lane, d, nose, player.x, player.z)) || afoot.some(([x, z]) => inRoad(lane, d, nose, x, z))
}

/** Everyone drivers should slow down for: where they are, and where the player is about to be. */
function people(): [number, number][] {
  return view.shot || view.ride || view.film ? afoot : [[player.x, player.z], [player.x + me.vx * 0.7, player.z + me.vz * 0.7], ...afoot]
}

/** Whoever lies in the road or is getting up. */
const fallen = (): [number, number][] => [...(fall.now ? [fall.now] : []), ...downed].map((f) => [f.x, f.z])

const PAINTS = ['#c9ccd0', '#7d1f1c', '#22364f', '#e9e7e1', '#4b4f54', '#8d9aa3', '#1b1c1f', '#a5342a']
/** Metres beyond which moving cars are not drawn. */
const SEEN = 230
type Shape = 'hatch' | 'sedan' | 'suv' | 'taxi'
/** Where each shape's lamps are, and the size of its shadow. */
const LAMPS: Record<Shape, { nose: number; tail: number; high: number; back: number; out: number; apart?: number; shadow: [number, number] }> = {
  hatch: { nose: 2.03, tail: -1.98, high: 0.555, back: 0.7, out: 0.47, shadow: [4.1, 1.72] },
  sedan: { nose: 2.03, tail: -2.28, high: 0.555, back: 0.7, out: 0.47, shadow: [4.1, 1.72] },
  suv: { nose: 2.03, tail: -1.98, high: 0.755, back: 0.9, out: 0.47, shadow: [4.1, 1.72] },
  taxi: { ...TAXI_LAMPS, shadow: [5.4, 1.84] },
}
const CARS_ONLY: Shape[] = ['hatch', 'sedan', 'suv'], WITH_TAXIS: Shape[] = ['taxi', 'hatch', 'suv', 'sedan', 'hatch']

/** Private cars in the taxis' other lane, and everything that drives up and down Adderley Street. */
function Cars({ city, places, material }: { city: City; places: Places; material: Material }) {
  const { loop } = places, passing = useMemo(() => buildPassing(city), [city])
  return (
    <>
      <Traffic city={city} lane={loop.cars} count={CARS} shapes={CARS_ONLY} material={material} together />
      <Traffic city={city} lane={passing[0]} count={20} shapes={WITH_TAXIS} material={material} />
      <Traffic city={city} lane={passing[1]} count={16} shapes={CARS_ONLY} material={material} />
    </>
  )
}

/** One lane of traffic, sharing out the shapes in turn. */
export function Traffic({ city, lane, count, shapes, material, together }: { city: City; lane: Lane; count: number; shapes: Shape[]; material: Material; /** On a shared street the server drives these. */ together?: boolean }) {
  const { cars, kinds } = useMemo(() => {
    const cars = start(lane, count)
    const kinds = [...new Set(shapes)].map((shape) => {
      const mine = cars.map((_, i) => i).filter((i) => shapes[i % shapes.length] === shape), taxi = shape === 'taxi'
      return {
        shape, mine, axles: axlesOf(shape), geometry: taxi ? taxiGeometry() : carGeometry(shape, true), distant: taxi ? taxiGeometry(true, false, true) : farCar(shape, true), door: taxi ? taxiDoorGeometry() : null,
        units: mine.map(newUnit), paints: taxi ? undefined : mine.map((i) => PAINTS[i % PAINTS.length]), liveries: taxi ? mine.map((_, n) => ROUNDS[(n + 3) % ROUNDS.length]) : undefined, body: { current: null as InstancedMesh | null },
      }
    })
    return { cars, kinds }
  }, [lane, count, shapes])
  useEffect(() => () => kinds.forEach((k) => { k.geometry.dispose(); k.distant?.dispose(); k.door?.dispose() }), [kinds])
  useEffect(() => { driving.set(lane, cars); return () => { driving.delete(lane) } }, [lane, cars])
  useFrame(({ camera }, raw) => {
    const seen = sight(camera)
    if (together && shared.now) shared.now.cars.forEach((t, i) => Object.assign(cars[i], { d: t.d, speed: t.speed }))
    else {
      const nose = (i: number) => (shapes[i % shapes.length] === 'taxi' ? 2.8 : 2.1), all = people()
      moveCars(lane, cars, Math.min(raw, 0.05), (i) => inTheWay(lane, cars[i].d, nose(i)), robotClock.seconds, (i, dt) => Math.min(waitFor(lane, cars[i], fallen()), lookOut(lane, cars[i], nose(i), all, obstacles, dt)))
    }
    for (const k of kinds) k.mine.forEach((i, n) => {
      const at = lane.path.sample(cars[i].d), u = k.units[n]
      // Nor are those outside the picture.
      u.away = Math.hypot(at.x - camera.position.x, at.z - camera.position.z) > SEEN || !seen(at.x, at.z)
      if (!u.away) steer(u, lane, cars[i], city, k.axles)
    })
  }, -1.8)
  return kinds.map((k) => {
    const { shadow, ...lamps } = LAMPS[k.shape]
    return (
      <Fragment key={k.shape}>
        <Vehicles units={k.units} geometry={k.geometry} distant={k.distant} axles={k.axles} material={material} body={k.body} shadow={shadow} paints={k.paints} liveries={k.liveries} />
        {k.door && <Shut geometry={k.door} material={material} of={k.body} count={k.units.length} />}
        <Headlights of={k.body} units={k.units} apart={0.09} {...lamps} />
      </Fragment>
    )
  })
}
/** The sliding doors of taxis that only drive past. */
function Shut({ geometry, material, of, count }: { geometry: BufferGeometry; material: Material; of: RefObject<InstancedMesh | null>; count: number }) {
  const ref = useRef<InstancedMesh>(null)
  useEffect(() => { if (ref.current && of.current) ref.current.instanceMatrix = of.current.instanceMatrix }, [of])
  useFrame(() => { if (ref.current && of.current) ref.current.count = of.current.count })
  return <instancedMesh ref={ref} args={[geometry, material, count]} frustumCulled={false} />
}

/** Taxi stop poles, and pavement boards outside the places you can use. */
function Signs({ city, places, material }: { city: City; places: Places; material: Material }) {
  const geometry = useMemo(() => {
    const m = new Mesher(true), BLUE = hex(0x1f4f8f), WHITE = hex(0xf1efe8), POLE = hex(0x8d9496)
    for (const s of places.spots) {
      // Beside where the player stands, not in the way.
      // At the clothes shop it goes on the far side, out of the picture while you try things on.
      const k = s.id === 'clothes' ? -1 : 1, side: Pt = [-s.face[1] * k, s.face[0] * k], x = s.at[0] + side[0] * 1.3, z = s.at[1] + side[1] * 1.3, y = city.ground.heightAt(x, z) + PAVEMENT
      if (s.id.startsWith('stop') || s.id === 'seapoint' || s.id === 'mountain') {
        m.column([x, y, z], 0.04, 0.035, 2.6, POLE, 8, true, LAYER.metal)
        m.box([x, y + 1.95, z], s.face, [0.05, 0.62, 0.5], BLUE, 'fblrtu', LAYER.gloss)
        // A white minibus on the blue plate, both sides.
        for (const k of [-1, 1]) {
          const at = (t: number, up: number): [number, number, number] => [x + s.face[0] * 0.03 * k + side[0] * t, y + up, z + s.face[1] * 0.03 * k + side[1] * t]
          m.box(at(0, 2.2), s.face, [0.01, 0.16, 0.34], WHITE)
          m.box(at(0.02, 2.27), s.face, [0.014, 0.06, 0.26], BLUE)
          for (const w of [-0.1, 0.1]) m.box(at(w, 2.155), s.face, [0.012, 0.06, 0.07], WHITE)
        }
      } else if (s.id === 'dorm' || s.id === 'clothes' || s.id === 'furniture' || s.id === 'shop' || s.id === 'hire') {
        const lean = 0.2, high = 0.95, c = hex(({ clothes: 0x7a2347, furniture: 0x8a4b1f, shop: 0x2c2a28, hire: 0x1f7f7c } as Record<string, number>)[s.id] ?? 0x274a66)
        m.block([x, y, z], side, 0.64, 0.4, high)
        for (const k of [-1, 1]) {
          const at = (t: number, up: number, off = 0): [number, number, number] => [x - s.face[0] * k * (lean * (1 - up / high) + off) + side[0] * t, y + up, z - s.face[1] * k * (lean * (1 - up / high) + off) + side[1] * t]
          const flat = (w: number, y0: number, y1: number, colour: [number, number, number], off: number, layer: number) => {
            const q = [at(-w, y0, off), at(w, y0, off), at(w, y1, off), at(-w, y1, off)] as const
            m.quad(q[0], q[1], q[2], q[3], colour, layer)
            m.quad(q[1], q[0], q[3], q[2], colour, layer)
          }
          flat(0.32, 0, high, hex(0x7a5638), 0, LAYER.planks)
          flat(0.27, 0.12, high - 0.06, c, 0.012, LAYER.stucco)
          for (let i = 0; i < 4; i++) flat(0.2 - (i % 2) * 0.05, 0.68 - i * 0.14, 0.72 - i * 0.14, WHITE, 0.018, LAYER.plain)
        }
      }
    }
    boundsOf(city).add('signs', footings(m.blocks, city.ground.heightAt))
    return m.build()
  }, [city, places])
  return <mesh geometry={geometry} material={material} castShadow receiveShadow />
}

/** The player is behind Auntie Joy's table, not their own. */
const forJoy = (s: ReturnType<typeof useLife.getState>) => s.panel === 'stall' && !s.life?.shift?.own
/** Someone is selling at the stall, whether the player or a friend. */
const staffed = () => forJoy(useLife.getState()) || useFriends.getState().people.some((p) => p.job === 'stall')
/** The people behind the counters. The stallholder steps aside while you work. */
function Sellers({ city, places, material }: { city: City; places: Places; material: Material }) {
  const mine = useLife(forJoy), working = useFriends((s) => s.people.some((p) => p.job === 'stall')) || mine
  const ref = useRef<InstancedMesh>(null)
  const { geometry, gait } = useMemo(() => manned(personGeometry('woman'), 2), []), figures = useMemo(() => [new Figure(1, 'talk2'), new Figure(5, 'wait0')], [])
  const stood = useRef<Stander[]>([])
  useFrame(() => figures.forEach((f, i) => { if (!i) f.rest(working ? 'wait0' : 'talk2'); if (ref.current) follow(ref.current, i, stood.current[i]); f.draw(gait, i) }), -0.5)
  useEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const m = new Matrix4()
    const spots: [Pt, Pt, string][] = [
      [working ? places.work.at(-2.5, 0.2) : places.work.at(0.2, -0.55), places.work.out, '#7a4fa3'],
      [places.seller, places.fruit.out, '#2f8f83'],
    ]
    stood.current = spots.map(([[x, z], [dx, dz]], i) => standersIn(city).stand('clerk', { x, z, dx, dz, y: city.ground.heightAt(x, z) + ROAD }, { figure: figures[i], steady: true, there: () => staffed() === working }))
    spots.forEach(([[x, z], [dx, dz], colour], i) => {
      mesh.setMatrixAt(i, place(m, x, city.ground.heightAt(x, z) + ROAD, z, dx, dz, 0.95))
      mesh.setColorAt(i, new Color(colour))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [working, city, places, figures])
  return <><instancedMesh ref={ref} args={[geometry, material, 2]} frustumCulled={false} /><Patches of={ref} count={2} size={[1, 0.9]} /><Driver city={city} places={places} material={material} /></>
}

/** Uncle Faiez, who is looking for a gaatjie. During a round he is behind the wheel. */
function Driver({ city, places, material }: { city: City; places: Places; material: Material }) {
  const driving = useLife((s) => !!tripOf(s))
  const ref = useRef<InstancedMesh>(null)
  const { geometry, gait } = useMemo(() => manned(personGeometry('jacket'), 1), []), figure = useMemo(() => new Figure(6, 'wait2'), [])
  const stood = useRef<Stander | null>(null)
  useFrame(() => { if (!driving) { if (ref.current) follow(ref.current, 0, stood.current, 1); figure.draw(gait, 0) } }, -0.5)
  useEffect(() => {
    if (!ref.current) return
    const { at, face } = places.spot('crew'), [x, z] = city.walls.resolve(at[0] + face[0] * 1.5 + face[1], at[1] + face[1] * 1.5 - face[0], 0.35)
    const dx = at[0] - x, dz = at[1] - z, l = Math.hypot(dx, dz) || 1
    stood.current = standersIn(city).stand('driver', { x, z, dx: dx / l, dz: dz / l, y: city.ground.heightAt(x, z) + PAVEMENT }, { figure, steady: true, there: () => !tripOf() })
    ref.current.setMatrixAt(0, place(new Matrix4(), x, city.ground.heightAt(x, z) + PAVEMENT, z, at[0] - x, at[1] - z))
    ref.current.setColorAt(0, new Color('#5d6b4a'))
    ref.current.instanceMatrix.needsUpdate = true
  }, [city, places, figure])
  return <group visible={!driving}><instancedMesh ref={ref} args={[geometry, material, 1]} frustumCulled={false} /><Patches of={ref} count={1} size={[1, 0.9]} /></group>
}

const SHIRTS = ['#d9483b', '#f0b429', '#4a6fb5', '#f3efe6', '#e07a9b', '#3b3f46']

/** Metres a second, up to the stall and away. */
const PACE = 1.4
/** Whoever is at the stall: walks up, argues, walks off. */
function Shopper({ city, places, material }: { city: City; places: Places; material: Material }) {
  const men = useRef<InstancedMesh>(null), women = useRef<InstancedMesh>(null)
  const shapes = useMemo(() => [manned(personGeometry('man'), 6), manned(personGeometry('woman'), 6)], []), figure = useMemo(() => new Figure(8, 'talk0'), []), watched = useMemo(() => onlooker('stall', STALL.customers), [])
  const t = useRef({ who: -1, s: 0 }), m = useMemo(() => new Matrix4(), [])
  useFrame((_, raw) => {
    const { life, panel } = useLife.getState(), shift = panel === 'stall' ? life?.shift ?? useFriends.getState().shift : watched(), dt = Math.min(raw, 0.05)
    if (!men.current || !women.current) return
    const show = !!shift && shift.served < STALL.customers
    if (show && t.current.who !== shift.served) t.current = { who: shift.served, s: 2.6 }
    if (!show) t.current.who = -1
    const step = t.current.s > 0
    t.current.s = Math.max(0, t.current.s - dt * PACE)
    const { phase, swing } = figure.doing
    figure.stride(phase + (step ? strideTurn(PACE * dt, PACE) : 0), swing + ((step ? 1 : 0) - swing) * Math.min(1, dt * 8), PACE)
    const who = t.current.who
    ;[men.current, women.current].forEach((mesh, kind) => {
      const work = life?.shift?.own ? places.own : places.work
      for (let i = 0; i < 6; i++) {
        const here = show && who === i && (who + (life?.day ?? 0)) % 2 === kind
        const [x, z] = work.at(-0.35 - t.current.s, 1.75), side = work.axis, dir: Pt = step ? side : [-work.out[0], -work.out[1]]
        if (here) figure.draw(shapes[kind].gait, i)
        mesh.setMatrixAt(i, place(m, x, city.ground.heightAt(x, z) + ROAD, z, dir[0], dir[1], here ? 0.96 : 0.0001))
      }
      mesh.count = show ? who + 1 : 0
      mesh.instanceMatrix.needsUpdate = true
    })
  }, -0.5)
  useEffect(() => {
    [men, women].forEach((r, k) => { for (let i = 0; i < 6; i++) r.current?.setColorAt(i, new Color(SHIRTS[(i * 2 + k) % 6])) })
  }, [])
  return <>{shapes.map((g, k) => <instancedMesh key={k} ref={k ? women : men} args={[g.geometry, material, 6]} frustumCulled={false} />)}</>
}

/** Name tags over nearby places. */
export function Labels({ city, places }: { city: City; places: Pick<Places, 'spots'> }) {
  const [shown, setShown] = useState<Spot[]>([])
  const busy = useLife((s) => !!s.panel || aboard(s) || !!s.life?.report), life = useLife((s) => s.life), photo = useGame((s) => s.photo)
  const wait = useRef(0), [reach] = useState(() => (matchMedia('(pointer: coarse)').matches ? 13 : 38))
  useFrame((_, dt) => {
    if ((wait.current -= dt) > 0) return
    wait.current = 0.4
    const next = places.spots.filter((s) => {
      // Someone waiting to talk calls out for themselves.
      if (s.id === 'moment' || !usable(s)) return false
      const room = city.indoors(player.x, player.z), indoors = /^(table|till|seat)/.test(s.id)
      return room ? indoors && room.holds(...s.at) && distance(s.at, [player.x, player.z]) < 6 : !indoors && distance(s.at, [player.x, player.z]) < reach
    })
    if (next.length !== shown.length || next.some((s, i) => s !== shown[i])) setShown(next)
  })
  if (busy || photo) return null
  return shown.map((s) => (
    <Html key={s.id} position={[s.at[0], (city.indoors(...s.at)?.floor ?? city.ground.heightAt(...s.at) + 1.4) + 1.35, s.at[1]]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
      <p className="rounded bg-ink/80 px-2 py-0.5 text-sm font-semibold whitespace-nowrap text-white">{labelOf(s, life)}</p>
    </Html>
  ))
}

/** A ring on the ground and a soft column of light at the next goal. */
export function Pointer({ city, find }: { city: City; find: () => Spot | null }) {
  const ref = useRef<Group>(null), beam = useRef<Mesh>(null)
  useFrame(({ clock }) => {
    const target = find(), g = ref.current
    if (!g) return
    if (!target) { g.visible = false; return }
    const s = useLife.getState(), [x, z] = target.at
    g.visible = !s.panel && s.riding < 0 && !useGame.getState().photo
    g.position.set(x, (city.indoors(x, z)?.floor ?? city.ground.heightAt(x, z) + 0.2) + 0.04, z)
    g.rotation.y = clock.elapsedTime * 0.6
    if (beam.current) beam.current.visible = distance(target.at, [player.x, player.z]) > 6
  })
  return (
    <group ref={ref}>
      <mesh rotation-x={-Math.PI / 2}><ringGeometry args={[0.62, 0.78, 40]} /><meshBasicMaterial color="#ffb81e" side={DoubleSide} fog={false} /></mesh>
      <mesh ref={beam} position-y={20}><cylinderGeometry args={[0.28, 0.28, 40, 12, 1, true]} /><meshBasicMaterial color="#ffb020" transparent opacity={0.4} blending={AdditiveBlending} depthWrite={false} side={DoubleSide} fog={false} /></mesh>
    </group>
  )
}

/** Where sellers stand along the stall's table, best first. */
const POSTS = [0.15, 0.82, -0.52, 1.45, -1.2]
/** Fixed camera positions for the room, the clothes shop and the stall. */
function Camera({ city, places, material }: { city: City; places: Places; material: Material }) {
  const panel = useLife((s) => s.panel), focus = useLife((s) => s.focus), making = useLife((s) => !!s.making)
  const gl = useThree((s) => s.gl), phone = useThree((s) => s.size.height > s.size.width)
  const decor = useLife((s) => s.life?.decor) ?? FIRST_DECOR, trying = useLife((s) => s.trying)
  const atHome = inRoom(panel) || making, atWork = panel === 'stall', own = useLife((s) => s.panel === 'stall' && !!s.life?.shift?.own), home = useLife((s) => s.life?.path.home ?? 0), dressing = panel === 'wardrobe' || making, atShop = panel === 'clothes', trading = panel === 'mine' || panel === 'shop' ? panel : null, facing = useLife((s) => (s.panel === 'talk' ? s.talk?.id ?? null : s.panel === 'moment' ? 'stranger' as const : null))
  // Only built while someone is in it.
  const room = useMemo(() => (atHome ? buildRoom(city, places.spot('home').at, furnished(decor, trying), home) : null), [atHome, city, places, decor, trying, home])
  useEffect(() => { gl.shadowMap.needsUpdate = true; return () => room?.geometry.dispose() }, [room, gl])
  const aim = useRef<[number, number, number] | null>(null), front = useRef(0)
  if (room) aim.current = dressing ? room[phone ? 'tall' : 'stand'].look : panel === 'cooker' ? room.spots.cooker : (panel === 'decor' || panel === 'furniture') && focus ? room.spots[focus] : room.look
  const now = useRef(room)
  now.current = room
  // Turn towards whatever is being chosen rather than jumping to it.
  useFrame((_, raw) => {
    if (!atHome || !view.shot || !aim.current) return
    const k = 1 - Math.exp(-Math.min(raw, 0.1) * 6)
    // Dragging turns the player round, to see their hair and clothes from behind.
    const stand = now.current?.[phone ? 'tall' : 'stand']
    if (view.stand && stand) { const a = input.yaw - front.current, [x, z] = stand.face; view.stand.face = [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)] }
    view.shot.look.forEach((v, i) => { view.shot!.look[i] = v + (aim.current![i] - v) * k })
  }, -1.2)
  useEffect(() => {
    const r = now.current
    if (atHome && r) {
      useGame.getState().set({ hidden: !dressing })
      const stand = r[phone ? 'tall' : 'stand']
      // A phone has room for a closer look while choosing a face and hair.
      const near = making && phone ? 0.22 : 0, eye = stand.eye.map((v, i) => v + (stand.look[i] - v) * near) as typeof stand.eye
      view.shot = dressing ? { eye, look: [...stand.look] } : { eye: r.eye, look: [...(aim.current ?? r.look)] }
      view.stand = dressing ? { at: stand.at, face: stand.face } : null
      view.lamp = r.lamp
      front.current = input.yaw
    } else if (atWork) {
      const work = own ? places.own : places.work, y = city.ground.heightAt(...work.at(0, 0)), eye = work.at(2.5, 3.5), look = work.at(-0.1, 0.55)
      world.put(freePost(POSTS.map((s) => work.at(s, -0.5))), work.out, true)
      view.shot = { eye: [eye[0], y + 1.95, eye[1]], look: [look[0], y + 1.2, look[1]] }
    } else if (atShop) {
      // Out on the pavement beside the door, looking along the street.
      const { at, face } = places.spot('clothes'), way: Pt = [-face[1], face[0]], far = phone ? 3.7 : 2.5, eye: Pt = [at[0] + way[0] * far - face[0] * 0.7, at[1] + way[1] * far - face[1] * 0.7], y = city.ground.heightAt(...at)
      world.put(at, [eye[0] - at[0], eye[1] - at[1]])
      view.shot = { eye: [eye[0], y + 1.55, eye[1]], look: [at[0], y + (phone ? 1.3 : 1.16), at[1]] }
    } else if (facing) {
      // Eye to eye with whoever is being talked to, over the counter or beside the door.
      const { at, eye, up } = facing === 'stranger' ? strangerAt(city, places) : standsAt(city, places, facing), dx = at[0] - eye[0], dz = at[1] - eye[1], far = Math.hypot(dx, dz), side = phone ? 0 : 0.42 / far
      useGame.getState().set({ hidden: true })
      // On a wide screen the words are on the right, so they stand on the left. On a phone they are above the words.
      view.shot = { eye: [eye[0], up + 1.55, eye[1]], look: [at[0] - dz * side, up + (phone ? 1.12 : 1.42), at[1] + dx * side] }
    } else if (trading) {
      // The whole stall, or the front of the shop from over the road.
      const { own } = places, { at, face } = places.spot('shop'), eye = trading === 'mine' ? own.at(phone ? 2.2 : 1.6, phone ? 4.4 : 4.6) : [at[0] - face[0] * 4.6 - face[1] * 2.4, at[1] - face[1] * 4.6 + face[0] * 2.4], look = trading === 'mine' ? own.at(phone ? 0 : 1.1, 0.4) : [at[0] + (phone ? 0 : -face[1] * 1.6), at[1] + (phone ? 0 : face[0] * 1.6)]
      const y = city.ground.heightAt(look[0], look[1])
      useGame.getState().set({ hidden: true })
      view.shot = { eye: [eye[0], y + (trading === 'mine' ? 1.9 : 2.7), eye[1]], look: [look[0], y + (trading === 'mine' ? (phone ? 0.6 : 1.35) : phone ? 1.6 : 2.4), look[1]] }
    } else return
    gl.shadowMap.needsUpdate = true
    return () => {
      view.shot = view.lamp = view.stand = null
      if (atWork && useLife.getState().life) world.go(own ? 'mine' : 'stall')
      // Clear of the customer, since a friend may still be selling.
      else if (atWork && useFriends.getState().phase !== 'off') { const { work } = places; world.put(work.at(1.9, 2.6), [-work.axis[0], -work.axis[1]]) }
      useGame.getState().set({ hidden: useLife.getState().riding >= 0 })
      gl.shadowMap.needsUpdate = true
    }
  }, [atHome, dressing, making, atWork, own, atShop, home, facing, trading, phone, places, city, gl])
  const hung = furnished(decor, trying).print
  return room && <><mesh geometry={room.geometry} material={material} castShadow receiveShadow />{isPicture(hung) && <Hung id={hung} at={room.frame} />}</>
}
