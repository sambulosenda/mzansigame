/** Where the player lives, works, eats and catches a taxi, placed on the real street. */
import { RESTAURANT } from '../city/listing'
import { distance } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import type { City } from '../city/data'
import { OUT, cartAt } from '../city/cart'
import { createPath } from '../city/props'
import { CHAIR, TABLES } from '../city/venue'
import type { Venue } from '../city/venue'
import type { EatRoom } from '../city/eateries'
import { GALLERIES } from './nights'
import { ACROSS, BAND, BOARD, BRAAI, HANGS, mallAt, wallAt } from './mall'
import { STOPS, buildLoop } from './route'
import type { Corner } from './moments'

export type SpotId = 'home' | 'dorm' | 'stall' | 'crew' | 'cart' | 'fruit' | 'eat' | 'clothes' | 'furniture' | 'mine' | 'shop' | 'braai' | 'band' | /** Whoever is waiting to talk to you. It moves. */ 'moment' | 'seapoint' | 'mountain' | 'town' | 'up' | 'down' | 'bench' | /** Car hire, and along Chapman's Peak Drive the toll booth, the lookout and the two ends of the road. */ 'hire' | 'booth' | 'lookout' | 'hout' | 'noordhoek' | `gallery${number}` | `table${number}` | `food${number}` | `till${number}` | `seat${number}_${number}` | `stop${number}`
export type Spot = {
  id: SpotId
  label: string
  /** Where the player stands to use it. */
  at: Pt
  /** Direction from the street towards the door or counter. */
  face: Pt
  /** How close you must be to use it, where the usual reach is too far. */
  reach?: number
}

/** A market stall: `at(along, out)` measures from its middle, along the table and out towards the customer. `turned` sells from the other side. */
function stallFrame(stalls: number[], i: number, turned = false) {
  const x = stalls[i * 3] / 10, z = stalls[i * 3 + 1] / 10, a = ((stalls[i * 3 + 2] + (turned ? 180 : 0)) * Math.PI) / 180
  const axis: Pt = [Math.cos(a), Math.sin(a)], out: Pt = [-axis[1], axis[0]]
  return { axis, out, at: (s: number, t: number): Pt => [x + axis[0] * s + out[0] * t, z + axis[1] * s + out[1] * t] }
}
export type StallFrame = ReturnType<typeof stallFrame>

const WORK_STALL = 0, /** On the open side of the square, facing whoever has just arrived. */ FRUIT_STALL = 35, /** The empty pitch, on the edge of the square. */ OWN_STALL = 26
/** Metres along the street to the shop that is to let. */
const SHOP_DOOR = 814
/** Where a new player first stands, and what they look towards: stalls, a church spire and Table Mountain. The only spot this near work that sees so much of the mountain. */
const ARRIVE: { at: Pt; way: number } = { at: [121, -54], way: 199 }
/** The taxi that fills up on the square, with its nose towards new players, and which way it points. */
const FILLING: { at: Pt; way: number } = { at: [112.3, -38.6], way: 40 }
const towards = (degrees: number): Pt => [Math.sin((degrees * Math.PI) / 180), -Math.cos((degrees * Math.PI) / 180)]

/** The stop where a round as the gaatjie begins and ends: Long and Longmarket. */
export const BASE = 1
export const stopAt = (stop: number) => (BASE + stop) % STOPS.length

/** The door of a place to eat, its till, and a chair at each table. */
export const eatSpots = (r: EatRoom): Spot[] => [
  { id: `food${r.index}`, label: r.name, at: r.outside, face: r.into, reach: 0 },
  { id: `till${r.index}`, label: 'Order here', at: r.till, face: r.into, reach: 1.5 },
  ...r.tables.map((table, i): Spot => ({ id: `seat${r.index}_${i}`, label: 'Free table', at: r.beside(table), face: r.into, reach: 1.1 })),
]

export function findPlaces(city: Pick<City, 'route' | 'collider' | 'streets'> & { props: { stalls: number[]; signals: number[] }; venue?: Venue | null; rooms?: EatRoom[] }) {
  const path = createPath(city.route)
  /** On the left pavement (the side the taxis stop), a step from the wall. */
  const door = (d: number): Pick<Spot, 'at' | 'face'> => {
    const p = path.sample(d), face: Pt = [p.dz, -p.dx]
    let out = 5.6
    while (out < 9 && !city.collider.solidAt(p.x + face[0] * (out + 0.9), 0, p.z + face[1] * (out + 0.9))) out += 0.1
    return { at: city.collider.resolve(p.x + face[0] * out, p.z + face[1] * out, 0.5), face }
  }
  const loop = buildLoop(city), work = stallFrame(city.props.stalls, WORK_STALL), fruit = stallFrame(city.props.stalls, FRUIT_STALL, true), own = stallFrame(city.props.stalls, OWN_STALL)
  /** Sis Nomvula stands out in front, because clothes hang behind her. */
  const seller = fruit.at(-1.3, 1.35)
  const { venue, rooms = [] } = city
  /** The driver looking for a gaatjie waits a little way up from his stop, on the same line as the people queueing. */
  const crew = (() => {
    const { d, wait } = loop.stops[BASE], a = loop.path.sample(d), p = loop.path.sample(d + 8.5), out = (wait[0] - a.x) * a.dz - (wait[1] - a.z) * a.dx
    return { at: city.collider.resolve(p.x + p.dz * out, p.z - p.dx * out, 0.4), face: [p.dz, -p.dx] as Pt }
  })()
  /** Taxis to Sea Point line up just behind the first stop, at Long and Castle. */
  const rank = (() => {
    const { d, wait } = loop.stops[0], a = loop.path.sample(d), p = loop.path.sample(d - 9), out = (wait[0] - a.x) * a.dz - (wait[1] - a.z) * a.dx
    return { at: city.collider.resolve(p.x + p.dz * out, p.z - p.dx * out, 0.4), face: [-p.dz, p.dx] as Pt }
  })()
  /** Taxis up to the cable car wait at Long and Dorp, in a gap between the parked cars. */
  const climb = (() => {
    const near = loop.path.sample(loop.stops[0].d), [x, z] = loop.stops[0].wait, p = loop.path.sample(loop.stops[1].d + 236), out = (x - near.x) * near.dz - (z - near.z) * near.dx
    return { at: city.collider.resolve(p.x + p.dz * out, p.z - p.dx * out, 0.4), face: [-p.dz, p.dx] as Pt }
  })()
  /** First Thursdays, in the Church Street mall. */
  const walls = HANGS.map(({ s, side }) => wallAt(city.collider.solidAt, s, side))
  const night: Spot[] = [
    ...HANGS.map(({ s, side }, i): Spot => ({ id: `gallery${i}`, label: GALLERIES[i].name, at: mallAt(s, (walls[i] - BOARD - 2) * side), face: [ACROSS[0] * side, ACROSS[1] * side] })),
    { id: 'braai', label: 'Boerie rolls', at: mallAt(BRAAI.s + 0.2, BRAAI.t + 1.6), face: [-ACROSS[0], -ACROSS[1]] },
    { id: 'band', label: 'Marimba band', at: mallAt(BAND.s, BAND.t - 2), face: ACROSS },
  ]
  /** Where people who stop you stand, with their back to a wall or the square. */
  const up = (d: number) => door(d), wall = wallAt(city.collider.solidAt, 34, 1)
  const corners: Record<Corner, Pick<Spot, 'at' | 'face'>> = {
    hout: up(494), shortmarket: up(574), longmarket: up(642), wale: up(797), dorp: up(886), pepper: up(1002), bloem: up(1086), green: up(1126),
    square: { at: work.at(1, 8), face: work.out }, mall: { at: mallAt(34, wall - 0.9), face: ACROSS },
    // On the open side of the square, looking at whoever has just arrived.
    market: { at: [118, -47.9], face: [-0.44, 0.898] },
  }
  const spots: Spot[] = [
    // Moved to a corner when someone is there.
    { id: 'moment', label: '', at: [...corners.wale.at], face: corners.wale.face },
    ...(venue ? [
      { id: 'eat', label: RESTAURANT, at: venue.outside, face: venue.into, reach: 0 } as Spot,
      ...TABLES.map(({ s, t }, i): Spot => ({ id: `table${i}`, label: 'Free table', at: venue.flat(s, t + (t > 6 ? -0.95 : 0.95)), face: venue.into, reach: 1.25 })),
    ] : []),
    // The other places to eat: the door, the till, and a chair at each table.
    ...rooms.flatMap(eatSpots),
    { id: 'home', label: 'Your room', ...door(1066) },
    { id: 'dorm', label: 'Backpackers dorm', ...door(1012) },
    { id: 'clothes', label: 'Langstraat Vintage', ...door(700) },
    { id: 'furniture', label: 'Second Time Around', ...door(915) },
    { id: 'hire', label: 'Open Road Car Hire', ...door(960) },
    { id: 'mine', label: 'Pitch to let', at: own.at(0, 2.1), face: [-own.out[0], -own.out[1]] },
    { id: 'shop', label: 'Shop to let', ...door(SHOP_DOOR) },
    { id: 'stall', label: 'Auntie Joy’s stall', at: work.at(0, 2.1), face: [-work.out[0], -work.out[1]] },
    { id: 'crew', label: 'Uncle Faiez’s taxi', ...crew },
    { id: 'cart', label: 'Lindiwe’s coffee cart', at: cartAt(0.3, 1.5), face: [-OUT[0], -OUT[1]] },
    { id: 'fruit', label: 'Fruit and snacks', at: fruit.at(0, 2.1), face: [-fruit.out[0], -fruit.out[1]] },
    { id: 'seapoint', label: 'Taxi: Sea Point', ...rank },
    { id: 'mountain', label: 'Taxi: Table Mountain', ...climb },
    ...night,
    ...loop.stops.map((s, i): Spot => { const p = loop.path.sample(s.d); return { id: `stop${i}`, label: `Taxi: ${s.name}`, at: s.wait, face: [-p.dz, p.dx] } }),
  ]
  /** Doorways with music coming out: shops with a radio on, and bars that open for the evening. */
  const music: { at: Pt; tune: 'piano' | 'goema' | 'marimba'; when: 'shop' | 'bar' | 'diner' }[] = [
    ...(venue ? [{ at: venue.outside, tune: 'goema', when: 'diner' } as const] : []),
    { at: door(806).at, tune: 'goema', when: 'shop' }, { at: door(470).at, tune: 'marimba', when: 'shop' },
    { at: door(610).at, tune: 'piano', when: 'bar' }, { at: door(905).at, tune: 'marimba', when: 'bar' }, { at: door(1020).at, tune: 'piano', when: 'bar' },
  ]
  /** Places worth a walk, for the daily tasks. */
  const sights: { mark: string; at: Pt; within: number }[] = [
    { mark: 'see:square', at: work.at(0, 6), within: 22 }, { mark: 'see:top', at: loop.stops[3].wait, within: 28 }, { mark: 'see:mall', at: mallAt(54, 0), within: 8 },
    { mark: 'see:flowers', at: [333.5, 51.5], within: 14 },
    // For the city book.
    { mark: 'see:foot', at: [230, -240], within: 26 }, { mark: 'see:adderley', at: [320, 14], within: 24 }, { mark: 'see:georges', at: [169, 67], within: 14 },
    { mark: 'see:garden', at: [148, 212], within: 22 }, { mark: 'see:bokaap', at: [-388, -208], within: 34 },
  ]
  const arrive = { at: ARRIVE.at, way: towards(ARRIVE.way) }
  /** The taxi filling up on the square. Its gaatjie stands by its nose, on the door's side. */
  const filling = (() => {
    const { at: [x, z] } = FILLING, way = towards(FILLING.way), left: Pt = [way[1], -way[0]], by = (on: number, out: number): Pt => [x + way[0] * on + left[0] * out, z + way[1] * on + left[1] * out]
    return { at: FILLING.at, way, by, caller: by(3.2, 1.2) }
  })()
  return { loop, corners, walls, sights, arrive, filling, seller, spots, rooms, music, work, fruit, own, spot: (id: SpotId) => spots.find((s) => s.id === id)! }
}
export type Places = ReturnType<typeof findPlaces>

/** Which chair the player takes at a table, and where the camera stands to see them and the street behind. */
export function seatAt(venue: Venue, table: number) {
  const { s, t } = TABLES[table], k = s + 2.1 < venue.wide ? 1 : -1
  return {
    chair: venue.at(s - k * CHAIR, 0, t), way: [venue.along[0] * k, venue.along[1] * k] as Pt, plate: venue.at(s - k * 0.24, 0.746, t),
    eye: venue.at(s + k * 1.6, 1.6, t + 1.2), look: venue.at(s - k * 0.4, 0.92, t - 0.25),
  }
}

/** The place to eat a spot belongs to, and the table if it is a chair. */
export function eatingAt(id: SpotId) {
  const [, kind, place, table] = /^(food|till|seat)(\d+)(?:_(\d+))?$/.exec(id) ?? []
  return kind ? { kind: kind as 'food' | 'till' | 'seat', place: Number(place), table: Number(table ?? -1) } : null
}

export const REACH = 3.2
export function nearestSpot(places: Places, p: Pt, usable: (s: Spot) => boolean = () => true): Spot | null {
  let best: Spot | null = null, gap = REACH
  for (const s of places.spots) { const d = distance(p, s.at); if (d < gap && d < (s.reach ?? REACH) && usable(s)) { gap = d; best = s } }
  return best
}
