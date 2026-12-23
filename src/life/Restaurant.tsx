/** Mama Zola's, running: diners who come and go with the hour, a cook, a waitress, and the player's own table. */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Color, Matrix4 } from 'three'
import type { Group, InstancedMesh, Material, Mesh, Texture } from 'three'
import type { Assets } from '../city/assets'
import { seeded } from '../city/buildings'
import type { City } from '../city/data'
import { strideTurn } from '../city/gait'
import { personGeometry } from '../city/loft'
import type { PersonKind } from '../city/loft'
import { cityMaterial } from '../city/materials'
import { place } from '../city/moving'
import { seatedGeometry } from '../city/seated'
import { CHAIR, TABLES, isOpen } from '../city/venue'
import type { Venue } from '../city/venue'
import { distance } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { daytime, player, useGame, view } from '../store'
import { DISHES, buildDiner, buildDish, buildDoors } from './diner'
import { seatAt } from './places'
import type { Dish } from './diner'
import { REST, wayTo } from './way'
import { finishMeal, say, served, useLife, world } from './store'
import { useDressed } from './dress'

/** Which tables are taken. The player can have any of the others. */
export const dining = { busy: TABLES.map(() => false) }
/** How full the room is through the day: a rush at one and a bigger one at half past seven. */
export const fullness = (minutes: number) => {
  if (!isOpen(minutes)) return 0
  const h = minutes / 60, near = (at: number, wide: number) => Math.exp(-(((h - at) / wide) ** 2))
  return Math.min(0.8, 0.22 + 0.5 * near(13, 1.3) + 0.62 * near(19.5, 1.7))
}
/** Always left free: one by the window, one at the back. */
const KEPT = [2, 9]

const KINDS: PersonKind[] = ['man', 'bob', 'elder', 'woman', 'jacket', 'long', 'runner'], SHIRTS = ['#d9483b', '#f0b429', '#4a6fb5', '#f3efe6', '#7a4fa3', '#2f8f83', '#3b3f46', '#e07a9b']
const SEATS = TABLES.flatMap((_, table) => [-1, 1].map((side) => ({ table, side }))), GONE = 0.0001
export function Restaurant({ city, assets, street, solid, still }: { city: City; assets: Assets; street: { value: Texture | null }; solid: Material; still: Material }) {
  return city.venue && <Room venue={city.venue} assets={assets} street={street} solid={solid} still={still} />
}

function Room({ venue, assets, street, solid, still }: { venue: Venue; assets: Assets; street: { value: Texture | null }; solid: Material; still: Material }) {
  const all = useRef<Group>(null), openDoor = useRef<Mesh>(null), shutDoor = useRef<Mesh>(null)
  const people = useRef<(InstancedMesh | null)[]>([]), dishes = useRef<(InstancedMesh | null)[]>([]), me = useRef<InstancedMesh>(null), cook = useRef<InstancedMesh>(null), waiter = useRef<InstancedMesh>(null)
  const kit = useMemo(() => {
    const stride = { phase: { value: 0 }, swing: { value: 0 }, speed: { value: 1.5 } }
    return {
      room: buildDiner(venue), doors: [buildDoors(venue, true), buildDoors(venue, false)], bodies: KINDS.map((kind) => seatedGeometry(kind)), dishes: DISHES.map(buildDish),
      cook: personGeometry('jacket'), waiter: personGeometry('skirt'), stride, walking: cityMaterial(assets.surfaces, street, {}, stride), m: new Matrix4(),
    }
  }, [venue, assets, street])
  useEffect(() => () => { kit.walking.dispose(); [kit.room, ...kit.doors, ...kit.bodies, ...kit.dishes, kit.cook, kit.waiter].forEach((g) => g.dispose()) }, [kit])
  const outfit = useDressed(), mine = useMemo(() => seatedGeometry('player', outfit), [outfit])
  useEffect(() => () => mine.dispose(), [mine])
  const t = useRef({ filled: '', at: 0, back: true, wait: 0, clock: 0, carrying: null as Dish | null, path: [REST] as Pt[] })

  /** Decides who is in and what they are eating. Only done while nobody is there to see people vanish. */
  const fill = () => {
    const r = seeded(Math.floor(daytime.minutes / 40) + (useLife.getState().life?.day ?? 0) * 50, 3), full = fullness(daytime.minutes)
    dining.busy = TABLES.map((_, i) => r() < full && !KEPT.includes(i))
    SEATS.forEach(({ table }, i) => {
      const alone = r() < 0.2 && i % 2 === 1, here = dining.busy[table] && !alone, dish = Math.floor(r() * DISHES.length)
      seats.current[i] = { here, dish, turn: r() * 6 }
      dishes.current.forEach((mesh, k) => mesh?.setMatrixAt(i, plateAt(i, here && k === dish)))
    })
    dishes.current.forEach((mesh) => { if (mesh) mesh.instanceMatrix.needsUpdate = true })
  }
  const seats = useRef(SEATS.map(() => ({ here: false, dish: 0, turn: 0 })))
  const plateAt = (i: number, here: boolean) => {
    const { table, side } = SEATS[i], { s, t } = TABLES[table], [x, y, z] = venue.at(s + side * 0.24, 0.746, t)
    return place(kit.m, x, y, z, venue.along[0], venue.along[1], here ? 1 : GONE)
  }

  useEffect(() => {
    KINDS.forEach((_, k) => SEATS.forEach((_, i) => people.current[k]?.setColorAt(i, new Color(SHIRTS[(i * 3 + k) % SHIRTS.length]))))
    cook.current?.setColorAt(0, new Color('#f4f1ea'))
    waiter.current?.setColorAt(0, new Color('#1f6f6b'))
    t.current.filled = ''
  }, [kit])

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05), c = t.current, s = useLife.getState(), here: Pt = [player.x, player.z], gap = distance(here, venue.entrance), open = isOpen(), inside = venue.holds(...here)
    if (!all.current || !me.current || !cook.current || !waiter.current) return
    all.current.visible = gap < 75
    if (openDoor.current) openDoor.current.visible = open
    if (shutDoor.current) shutDoor.current.visible = !open
    if (gap >= 75) return
    if (!open && inside && !view.shot && s.life) { world.put(venue.outside, [-venue.into[0], -venue.into[1]]); say('Mama Zola’s is open from 11:00 to 22:00.') }
    const now = `${s.life?.day ?? 0}/${Math.floor(daytime.minutes / 40)}`
    // A new sitting starts once the player is far enough away, or the place has shut.
    if (now !== c.filled && (c.filled === '' || gap > 30 || !open)) { c.filled = now; fill() }
    c.clock += dt

    // Diners breathe and lean a little as they talk.
    people.current.forEach((mesh, k) => {
      if (!mesh) return
      let n = 0
      SEATS.forEach(({ table, side }, i) => {
        if (!seats.current[i].here || i % KINDS.length !== k) return
        const { s: a, t: b } = TABLES[table], sway = Math.sin(c.clock * 0.7 + seats.current[i].turn) * 0.07, [x, y, z] = venue.at(a + side * CHAIR, 0, b)
        const dx = -venue.along[0] * side, dz = -venue.along[1] * side
        mesh.setMatrixAt(n++, place(kit.m, x, y, z, dx * Math.cos(sway) - dz * Math.sin(sway), dz * Math.cos(sway) + dx * Math.sin(sway), 0.97))
      })
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
    })
    const put = (mesh: InstancedMesh, [x, y, z]: readonly [number, number, number], [dx, dz]: Pt, scale = 1) => { mesh.setMatrixAt(0, place(kit.m, x, y, z, dx, dz, scale)); mesh.instanceMatrix.needsUpdate = true }
    const stir = Math.sin(c.clock * 0.5) * 0.5
    put(cook.current, venue.at(4.4 + Math.sin(c.clock * 0.21) * 0.5, 0, 7.75), [venue.into[0] * Math.cos(stir) * -1 + venue.along[0] * Math.sin(stir), venue.into[1] * Math.cos(stir) * -1 + venue.along[1] * Math.sin(stir)], open ? 1 : GONE)

    // The waitress brings the player's dish, then goes back.
    const { order, seat } = s
    if (order?.stage === 'cooking' && !c.carrying && c.back && c.at <= 0) {
      c.wait += dt
      if (c.wait > 1.2) { c.carrying = order.meal.dish ?? 'tea'; c.path = wayTo(TABLES[seat]); c.back = false; c.at = 0 }
    } else if (order?.stage === 'eating') {
      if (!useGame.getState().menu) c.wait += dt
      if (c.wait > 5) { c.wait = 0; finishMeal() }
    } else if (!order) { c.wait = 0; if (c.carrying) { c.carrying = null; c.back = true } }
    const legs = c.path.slice(1).map((p, i) => distance(p, c.path[i])), whole = legs.reduce((a, b) => a + b, 0)
    const moving = c.back ? c.at > 0 : c.at < whole, pace = 2.1
    c.at = Math.min(whole, Math.max(0, c.at + (c.back ? -1 : 1) * pace * dt))
    if (!c.back && c.at >= whole && c.carrying) { c.carrying = null; c.back = true; c.wait = 0; served() }
    let left = c.at, i = 0
    while (i < legs.length - 1 && left > legs[i]) left -= legs[i++]
    const from = c.path[i], to = c.path[i + 1] ?? from, k = legs[i] ? left / legs[i] : 0, spot: Pt = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k]
    let way: Pt = [to[0] - from[0], to[1] - from[1]]
    if (c.back) way = [-way[0], -way[1]]
    if (!moving || !legs.length) way = [0.3, -1]
    const len = Math.hypot(...way) || 1, dir: Pt = [(venue.along[0] * way[0] + venue.into[0] * way[1]) / len, (venue.along[1] * way[0] + venue.into[1] * way[1]) / len]
    const at = venue.at(spot[0], 0, spot[1])
    put(waiter.current, at, dir, open ? 0.95 : GONE)
    kit.stride.speed.value = pace
    kit.stride.swing.value += ((moving ? 1 : 0) - kit.stride.swing.value) * Math.min(1, dt * 10)
    if (moving) kit.stride.phase.value += strideTurn(pace * dt, pace)

    // The player, and the plate that is carried in, set down and slowly emptied.
    const sitting = s.panel === 'table' && seat >= 0, seated = sitting ? seatAt(venue, seat) : null
    if (seated) put(me.current, seated.chair, seated.way, 0.98)
    me.current.visible = sitting
    DISHES.forEach((dish, k) => {
      const mesh = dishes.current[k]
      if (!mesh) return
      let p = venue.at(0, 0, 0), size = GONE
      if (c.carrying === dish) { p = [at[0] + dir[0] * 0.36, at[1] + 1.02, at[2] + dir[1] * 0.36]; size = 1 }
      else if (seated && order?.stage === 'eating' && order.meal.dish === dish) { p = seated.plate; size = 1 }
      mesh.setMatrixAt(SEATS.length, place(kit.m, p[0], p[1], p[2], seated?.way[0] ?? 1, seated?.way[1] ?? 0, size))
      mesh.instanceMatrix.needsUpdate = true
    })
  }, -0.9)

  // Sitting down hands the camera over to a view across the table.
  const seat = useLife((s) => (s.panel === 'table' ? s.seat : -1))
  useEffect(() => {
    if (seat < 0) return
    const { eye, look } = seatAt(venue, seat)
    useGame.getState().set({ hidden: true })
    view.shot = { eye, look }
    return () => { view.shot = null; useGame.getState().set({ hidden: useLife.getState().riding >= 0 }) }
  }, [seat, venue])

  return (
    <group ref={all}>
      <mesh geometry={kit.room} material={solid} receiveShadow />
      <mesh ref={openDoor} geometry={kit.doors[0]} material={solid} receiveShadow />
      <mesh ref={shutDoor} geometry={kit.doors[1]} material={solid} receiveShadow />
      {kit.bodies.map((g, k) => <instancedMesh key={k} ref={(r) => { people.current[k] = r }} args={[g, still, SEATS.length]} frustumCulled={false} />)}
      {kit.dishes.map((g, k) => <instancedMesh key={k} ref={(r) => { dishes.current[k] = r }} args={[g, solid, SEATS.length + 1]} frustumCulled={false} />)}
      <instancedMesh ref={me} args={[undefined, still, 1]} geometry={mine} frustumCulled={false} />
      <instancedMesh ref={cook} args={[kit.cook, still, 1]} frustumCulled={false} />
      <instancedMesh ref={waiter} args={[kit.waiter, kit.walking, 1]} frustumCulled={false} />
    </group>
  )
}
