/** The taxi between Long Street and Sea Point. It stands at its sign, drives off with the player in it, and pulls in at the other end. */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DynamicDrawUsage, Matrix4 } from 'three'
import type { InstancedMesh, Material } from 'three'
import type { City } from '../city/data'
import { Headlights } from '../city/Lighting'
import { DOORWAY, TAXI_LAMPS } from '../city/cab'
import { cabinGeometry, taxiDoorGeometry, taxiGeometry } from '../city/minibus'
import { robotClock } from '../city/robots'
import { Vehicles, newUnit } from '../city/vehicles'
import { shared } from '../friends/shared'
import { browsing, player, } from '../store'
import { boundsOf } from '../player/bounds'
import { past, swing, underTaxi } from './bay'
import type { Bay } from './bay'
import { boardCab, cab } from './Kombi'
import { ahead } from './route'
import { getOff, leaveArea, routeOf, useLife } from './store'
import type { Area, Far } from './store'
import { TAXI_AXLES, carry, cleared, driving, steer } from './steer'
import { drive, robotRoom } from './taxis'
import type { Taxi } from './taxis'

const CRUISE = 11
/** Metres behind this taxi with no other traffic, when it sets off and while it drives. */
const EMPTY = 140, CLEAR = 30
/** Seconds: the door shuts before it pulls away, the longest it is watched leaving, the door opens before you're out, and the dark takes to lift. */
const SHUT = 1.1, LONGEST = 24, OPEN = 1.5, DARK = 1.1
const solid = new WeakMap<City, Set<Area>>()
/** Where it is, for the sound of it. */
export const farTaxi = { x: 0, z: 0, speed: 0 }

export function FarTaxi({ city, bay, material, signs, route = 'seapoint' }: { city: City; bay: Bay; material: Material; /** The part of the city at the other end of its trips. */ route?: Area; /** Its row in `LIVERIES`: where the card behind the windscreen says it is going. */ signs: number }) {
  const body = useRef<InstancedMesh>(null), cabin = useRef<InstancedMesh>(null), door = useRef<InstancedMesh>(null)
  const going = useMemo(() => [signs], [signs])
  const kit = useMemo(() => ({ shell: taxiGeometry(true), distant: taxiGeometry(true, false, true), cabin: cabinGeometry(), door: taxiDoorGeometry(), units: [newUnit()], m: new Matrix4(), part: new Matrix4() }), [])
  const at = useMemo(() => ({ t: { d: bay.d, speed: 0, halt: 0, last: -1, gave: -1, waited: 0 } as Taxi, leg: null as Far['leg'] | null, since: 0, stood: 0, open: 1, facing: 0 }), [bay])
  /** The ride under way, if it is this taxi's. */
  const mine = () => { const { far } = useLife.getState(); return far && routeOf(far) === route ? far : null }
  // Nobody walks through it while it stands there, and the camera stays out of it.
  useEffect(() => {
    const ring = underTaxi(bay), body = { ring, top: city.ground.heightAt(...ring[0]) + 2.9, when: () => !mine() }
    boundsOf(city).add(`far taxi ${route}`, [body], body.when)
    const had = solid.get(city) ?? new Set<Area>()
    if (!had.has(route)) city.walls.add(body)
    solid.set(city, had.add(route))
  }, [city, bay, route])
  useEffect(() => () => { kit.shell.dispose(); kit.distant.dispose(); kit.cabin.dispose(); kit.door.dispose(); cleared.clear() }, [kit])
  useFrame((_, raw) => {
    const { journey, waiting, life, far: any } = useLife.getState(), far = mine(), { t } = at, others = driving.get(bay.lane) ?? [], leg = far?.leg ?? null
    // The menu holds a ride where it is, unless friends are waiting at the other end.
    const dt = far && browsing() && !shared.now ? 0 : Math.min(raw, 0.05), behind = (o: Taxi) => ahead(bay.lane, o.d, t.d)
    if (leg !== at.leg) {
      Object.assign(at, { leg, since: 0, stood: 0, open: leg === 'on' ? 0 : 1 })
      Object.assign(t, { d: leg === 'on' ? bay.d - bay.from : bay.d, speed: leg === 'on' ? 9 : 0, gave: -1, waited: 0 })
      if (leg === 'off') others.forEach((o) => { if (behind(o) < EMPTY) cleared.add(o) })
      // Nobody has seen this road yet, so it can be empty all the way to the sign.
      if (leg === 'on') others.forEach((o) => { if (ahead(bay.lane, t.d - EMPTY, o.d) < EMPTY + bay.from + 8) cleared.add(o) })
    }
    // The road fills up again out of sight.
    if (!any) for (const o of cleared) { const p = bay.lane.path.sample(o.d); if (waiting >= 0 || Math.hypot(p.x - player.x, p.z - player.z) > 70) cleared.delete(o) }
    if (leg === 'off' || (leg === 'on' && !journey)) {
      at.since += dt
      others.forEach((o) => { if (behind(o) < CLEAR) cleared.add(o) })
      const all = [t, ...others.filter((o) => !cleared.has(o))]
      if (leg === 'off') {
        if (at.since > SHUT) drive(bay.lane, all, 0, robotRoom(bay.lane, t, robotClock.seconds, dt), CRUISE, dt)
        if (past(bay, t.d) > bay.to || at.since > LONGEST) leaveArea()
      } else if (at.since > (life ? DARK : 0)) {
        const left = -past(bay, t.d)
        if (left > 0.3) drive(bay.lane, all, 0, left, CRUISE, dt)
        else { t.speed = 0; if ((at.stood += dt) > OPEN) getOff() }
      }
    }
    const [u] = kit.units
    steer(u, bay.lane, t, city, TAXI_AXLES, (d) => swing(bay, d))
    if (!dt) u.speed = 0
    // Asked again, because they may have just got out.
    if (mine()) at.facing = carry(u, at.facing)
    if (far || (!any && route === 'seapoint')) Object.assign(farTaxi, { x: (u.front.x + u.back.x) / 2, z: (u.front.z + u.back.z) / 2, speed: u.speed })
    const wide = leg === 'on' ? at.stood > 0 : leg !== 'off'
    at.open = Math.min(1, Math.max(0, at.open + (wide ? dt : -dt) / 0.75))
  }, -2)
  useFrame((_, raw) => {
    if (!body.current || !cabin.current || !door.current) return
    const { m, part } = kit, { journey, riding, far: any } = useLife.getState(), far = mine(), k = at.open * at.open * (3 - 2 * at.open)
    if (far) {
      boardCab(body.current, 0, kit.units[0], at.facing, k, Math.min(raw, 0.05))
      // Friends wait in the back row. The view moves up once the taxi leaves.
      if (far.leg === 'wait' || (far.leg === 'on' && journey)) cab.since = 0
    } else if (riding < 0 && !any) boardCab(null, 0, null, 0, 0, 0)
    body.current.getMatrixAt(0, m)
    if (far && cab.on) m.multiply(part.makeScale(0, 0, 0))
    cabin.current.setMatrixAt(0, m)
    door.current.setMatrixAt(0, m.multiply(part.makeTranslation(-DOORWAY.slide * k, 0, -DOORWAY.out * Math.min(1, at.open * 5))))
    cabin.current.instanceMatrix.needsUpdate = door.current.instanceMatrix.needsUpdate = true
  }, -1.4)
  return (
    <>
      <Vehicles units={kit.units} geometry={kit.shell} distant={kit.distant} axles={TAXI_AXLES} material={material} body={body} shadow={[5.4, 1.84]} liveries={going} />
      <instancedMesh ref={cabin} args={[kit.cabin, material, 1]} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage} />
      <instancedMesh ref={door} args={[kit.door, material, 1]} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage} />
      <Headlights of={body} units={kit.units} {...TAXI_LAMPS} />
    </>
  )
}
