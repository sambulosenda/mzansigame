/** The smaller places to eat, running: rooms put up as the player comes near, someone behind the counter, guests, and the player's own meal. */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Color, Matrix4, Mesh } from 'three'
import type { BufferGeometry, Group, InstancedMesh, Material } from 'three'
import { seeded } from '../city/buildings'
import type { City } from '../city/data'
import { APART, chairAt } from '../city/eateries'
import type { EatRoom } from '../city/eateries'
import { personGeometry } from '../city/loft'
import type { PersonKind } from '../city/loft'
import { place } from '../city/moving'
import { Figure, manned } from '../city/poses'
import { seatedGeometry } from '../city/seated'
import { distance } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { browsing, daytime, player, useGame, view } from '../store'
import { buildFood } from './dishes'
import { useDressed } from './dress'
import { buildEatery, buildShut } from './eatery'
import { EATS } from './eats'
import { clock } from './rules'
import type { Dish } from './rules'
import { finishMeal, say, served, useLife, world } from './store'

/** Which tables are taken in the room nearest the player. They can have any of the others. */
export const guests: { busy: Record<number, boolean[]> } = { busy: {} }

/** How full a room is through the day. Coffee and breakfast fill up early, the rest at lunch and supper. */
const fullness = ({ spec }: EatRoom, minutes: number) => {
  const h = minutes / 60, near = (at: number, wide: number) => Math.exp(-(((h - at) / wide) ** 2)), early = spec.kitchen === 'coffee' || spec.kitchen === 'brunch' || spec.kitchen === 'summit'
  return Math.min(0.75, 0.2 + (early ? 0.55 * near(9, 1.8) : 0) + 0.5 * near(13, 1.4) + (early ? 0 : 0.5 * near(19, 2)))
}

const KINDS: PersonKind[] = ['woman', 'man', 'long', 'elder', 'bob', 'jacket'], SHIRTS = ['#f0b429', '#4a6fb5', '#f3efe6', '#7a4fa3', '#2f8f83', '#d9483b', '#3b3f46', '#e07a9b']
/** Who serves, turn about. */
const CLERKS: PersonKind[] = ['woman', 'man', 'long']
/** The most guests with the same body. */
const MOST = 12
/** Seconds to get a meal ready, and to eat it. */
const READY = 2.6, EATING = 5
type Guest = { dish: Dish; turn: number } | null

export function Eateries({ city, solid, crowd, phone }: { city: City; solid: Material; crowd: Material; phone: boolean }) {
  return city.rooms.length > 0 && <Rooms rooms={city.rooms} solid={solid} crowd={crowd} phone={phone} />
}

function Rooms({ rooms, solid, crowd, phone }: { rooms: EatRoom[]; solid: Material; crowd: Material; phone: boolean }) {
  /** Metres from the door at which a room is put up. Further away, the glass is all there is to see. */
  const reach = phone ? 30 : 46
  const all = useRef<Group>(null), people = useRef<(InstancedMesh | null)[]>([]), clerks = useRef<(InstancedMesh | null)[]>([]), me = useRef<InstancedMesh>(null), held = useRef<Mesh>(null)
  const kit = useMemo(() => ({
    shut: rooms.map((r) => { const mesh = new Mesh(buildShut(r), solid); mesh.receiveShadow = true; return mesh }),
    inside: rooms.map((): Mesh | null => null), food: new Map<Dish, BufferGeometry>(), plates: [] as Mesh[],
    bodies: KINDS.map((kind) => manned(seatedGeometry(kind), MOST)), clerks: CLERKS.map((kind) => manned(personGeometry(kind), 1)), m: new Matrix4(),
    figures: { guests: Array.from({ length: Math.max(...rooms.map((r) => r.tables.length)) * 2 }, (_, i) => new Figure(i * 7 + 2, 'eat')), clerk: new Figure(4, 'serve'), me: new Figure(3, 'chat') },
  }), [rooms, solid])
  const outfit = useDressed(), mine = useMemo(() => manned(seatedGeometry('player', outfit), 1), [outfit])
  useEffect(() => () => mine.geometry.dispose(), [mine])
  const food = (dish: Dish) => { let g = kit.food.get(dish); if (!g) kit.food.set(dish, (g = buildFood(dish))); return g }

  useEffect(() => {
    const group = all.current
    group?.add(...kit.shut)
    KINDS.forEach((_, k) => { for (let i = 0; i < MOST; i++) people.current[k]?.setColorAt(i, new Color(SHIRTS[(i * 3 + k) % SHIRTS.length])) })
    clerks.current.forEach((mesh, i) => mesh?.setColorAt(0, new Color(['#f3efe6', '#3b3f46', '#e9dcc0'][i])))
    return () => {
      group?.remove(...kit.shut, ...kit.inside.filter((r) => !!r), ...kit.plates)
      for (const g of [...kit.shut.map((s) => s.geometry), ...kit.inside.flatMap((r) => (r ? [r.geometry] : [])), ...kit.food.values(), ...kit.bodies.map((b) => b.geometry), ...kit.clerks.map((b) => b.geometry)]) g.dispose()
      guests.busy = {}
    }
  }, [kit])

  const t = useRef({ room: -1, sitting: '', clock: 0, wait: 0, seats: [] as Guest[] })
  /** Decides who is in and what they are having. */
  const fill = (room: EatRoom) => {
    const r = seeded(Math.floor(daytime.minutes / 40) + (useLife.getState().life?.day ?? 0) * 50, room.index + 11), full = fullness(room, daytime.minutes), menu = EATS[room.spec.kitchen]
    // Never the last free table.
    const kept = room.index % room.tables.length, busy = room.tables.map((_, i) => r() < full && i !== kept)
    t.current.seats = room.tables.flatMap((_, i) => [-1, 1].map((side): Guest => { const alone = r() < 0.3 && side > 0, dish = menu[Math.floor(r() * menu.length)].dish!, turn = r() * 6; return busy[i] && !alone ? { dish, turn } : null }))
    guests.busy = { [room.index]: busy }
    all.current?.remove(...kit.plates)
    kit.plates = t.current.seats.flatMap((g, i) => {
      if (!g) return []
      const table = room.tables[i >> 1], side = i % 2 ? 1 : -1, mesh = new Mesh(food(g.dish), solid)
      mesh.position.set(...room.at(table.s + side * 0.2, 0.741, table.t))
      return [mesh]
    })
    if (kit.plates.length) all.current?.add(...kit.plates)
  }

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05), c = t.current, s = useLife.getState(), here: Pt = view.shot ? [view.shot.eye[0], view.shot.eye[2]] : [player.x, player.z]
    if (!all.current || !me.current || !held.current) return
    let near: EatRoom | null = null, gap = Infinity, built = false
    rooms.forEach((room, i) => {
      const far = distance(here, room.entrance), open = room.serving()
      let mesh = kit.inside[i]
      // One at a time, so that walking past never stutters.
      if (!mesh && open && far < reach + 6 && !built) { built = true; mesh = kit.inside[i] = new Mesh(buildEatery(room), solid); mesh.receiveShadow = true; all.current!.add(mesh) }
      else if (mesh && far > reach + 40) { all.current!.remove(mesh); mesh.geometry.dispose(); mesh = kit.inside[i] = null }
      const seen = !!mesh && open && far < reach
      if (mesh) mesh.visible = seen
      kit.shut[i].visible = !seen && far < 260
      if (seen && far < gap) { gap = far; near = room }
      if (!open && !view.shot && s.life && !s.panel && room.holds(player.x, player.z)) {
        world.put(room.outside, [-room.into[0], -room.into[1]])
        say(`${room.name} is open from ${clock(room.spec.opens)} to ${clock(room.spec.closes)}.`)
      }
    })
    const room = near as EatRoom | null
    c.clock += dt
    for (const mesh of [...people.current, ...clerks.current, ...kit.plates]) if (mesh) mesh.visible = !!room
    if (!room) { c.room = -1; me.current.visible = held.current.visible = false; return }
    // New guests only while nobody is in there to see them come and go.
    const sitting = `${s.life?.day ?? 0}/${Math.floor(daytime.minutes / 40)}`
    if (c.room !== room.index || (sitting !== c.sitting && gap > 14)) { c.room = room.index; c.sitting = sitting; fill(room) }

    const inside = room.holds(player.x, player.z), every = inside ? 1 : 3
    people.current.forEach((mesh, k) => {
      if (!mesh) return
      let n = 0
      c.seats.forEach((g, i) => {
        if (!g || (i * 5 + room.index) % KINDS.length !== k || n >= MOST) return
        const table = room.tables[i >> 1], side = i % 2 ? 1 : -1, [x, y, z] = room.at(table.s + side * APART, 0, table.t), figure = kit.figures.guests[i]
        figure.rest(Math.sin(c.clock * 0.12 + g.turn) > -0.2 ? 'eat' : 'chat')
        figure.draw(kit.bodies[k].gait, n, n, every)
        mesh.setMatrixAt(n++, place(kit.m, x, y, z, -room.along[0] * side, -room.along[1] * side, 0.97))
      })
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
    })
    const { order, seat } = s, mineHere = s.panel === 'seat' && s.place === room.index && seat >= 0, busy = mineHere && order?.stage === 'cooking'
    // Whoever serves stands at the till, and turns to the back while something is being made.
    const door = (room.door.s0 + room.door.s1) / 2, [x, y, z] = room.at(Math.min(room.wide - 0.6, door + (busy ? -0.5 : 0.1)), 0, room.counter.t1 + 0.34), k = busy ? 1 : -1
    kit.figures.clerk.rest(busy ? 'stir' : 'serve')
    const who = room.index % CLERKS.length, server = clerks.current[who]
    clerks.current.forEach((mesh, i) => { if (mesh) mesh.visible = i === who })
    kit.figures.clerk.draw(kit.clerks[who].gait, 0, 0, every)
    server?.setMatrixAt(0, place(kit.m, x, y, z, room.into[0] * k, room.into[1] * k, 0.97))
    if (server) server.instanceMatrix.needsUpdate = true

    me.current.visible = mineHere
    held.current.visible = mineHere && order?.stage === 'eating'
    if (!mineHere) { c.wait = 0; return }
    if (order && !browsing()) c.wait += dt
    if (order?.stage === 'cooking' && c.wait > READY) { c.wait = 0; served() }
    else if (order?.stage === 'eating' && c.wait > EATING) { c.wait = 0; finishMeal() }
    const { chair, way, plate } = chairAt(room, seat)
    kit.figures.me.rest(order?.stage === 'eating' ? 'eat' : 'chat')
    kit.figures.me.draw(mine.gait, 0)
    me.current.setMatrixAt(0, place(kit.m, ...chair, way[0], way[1], 0.98))
    me.current.instanceMatrix.needsUpdate = true
    if (order?.meal.dish) held.current.geometry = food(order.meal.dish)
    held.current.position.set(...plate)
  }, -0.9)

  // Sitting down hands the camera over to a view across the table.
  const at = useLife((s) => (s.panel === 'seat' ? s.place : -1)), seat = useLife((s) => (s.panel === 'seat' ? s.seat : -1))
  useEffect(() => {
    const room = rooms.find((r) => r.index === at)
    if (!room || seat < 0) return
    const { eye, look } = chairAt(room, seat)
    useGame.getState().set({ hidden: true })
    view.shot = { eye, look }
    return () => { view.shot = null; useGame.getState().set({ hidden: useLife.getState().riding >= 0 }) }
  }, [at, seat, rooms])

  return (
    <group ref={all}>
      {kit.bodies.map((g, k) => <instancedMesh key={k} ref={(r) => { people.current[k] = r }} args={[g.geometry, crowd, MOST]} frustumCulled={false} />)}
      {kit.clerks.map((g, k) => <instancedMesh key={`clerk${k}`} ref={(r) => { clerks.current[k] = r }} args={[g.geometry, crowd, 1]} frustumCulled={false} />)}
      <instancedMesh ref={me} args={[undefined, crowd, 1]} geometry={mine.geometry} frustumCulled={false} visible={false} />
      <mesh ref={held} material={solid} visible={false} />
    </group>
  )
}
