/** Where the player lives, works, eats and catches a taxi, placed on the real street. */
import { distance } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import type { City } from '../city/data'
import { createPath } from '../city/props'
import { buildLoop } from './route'

export type SpotId = 'home' | 'dorm' | 'stall' | 'cafe' | 'fruit' | `stop${number}`
export type Spot = {
  id: SpotId
  label: string
  /** Where the player stands to use it. */
  at: Pt
  /** Direction from the street towards the door or counter. */
  face: Pt
}

/** A market stall: `at(along, out)` measures from its middle, along the table and out towards the customer. */
function stallFrame(stalls: number[], i: number) {
  const x = stalls[i * 3] / 10, z = stalls[i * 3 + 1] / 10, a = (stalls[i * 3 + 2] * Math.PI) / 180
  const axis: Pt = [Math.cos(a), Math.sin(a)], out: Pt = [-axis[1], axis[0]]
  return { axis, out, at: (s: number, t: number): Pt => [x + axis[0] * s + out[0] * t, z + axis[1] * s + out[1] * t] }
}
export type StallFrame = ReturnType<typeof stallFrame>

const WORK_STALL = 0, FRUIT_STALL = 8

export function findPlaces(city: Pick<City, 'route' | 'collider' | 'streets'> & { props: { stalls: number[]; signals: number[] } }) {
  const path = createPath(city.route)
  /** On the left pavement (the side the taxis stop), a step from the wall. */
  const door = (d: number): Pick<Spot, 'at' | 'face'> => {
    const p = path.sample(d), face: Pt = [p.dz, -p.dx]
    let out = 5.6
    while (out < 9 && !city.collider.solidAt(p.x + face[0] * (out + 0.9), 0, p.z + face[1] * (out + 0.9))) out += 0.1
    return { at: city.collider.resolve(p.x + face[0] * out, p.z + face[1] * out, 0.5), face }
  }
  const loop = buildLoop(city), work = stallFrame(city.props.stalls, WORK_STALL), fruit = stallFrame(city.props.stalls, FRUIT_STALL)
  const spots: Spot[] = [
    { id: 'home', label: 'Your room', ...door(1066) },
    { id: 'dorm', label: 'Backpackers dorm', ...door(1012) },
    { id: 'cafe', label: 'Corner café', ...door(800) },
    { id: 'stall', label: 'Auntie Joy’s stall', at: work.at(0, 2.1), face: [-work.out[0], -work.out[1]] },
    { id: 'fruit', label: 'Fruit and snacks', at: fruit.at(0, 2.1), face: [-fruit.out[0], -fruit.out[1]] },
    ...loop.stops.map((s, i): Spot => { const p = loop.path.sample(s.d); return { id: `stop${i}`, label: `Taxi: ${s.name}`, at: s.wait, face: [-p.dz, p.dx] } }),
  ]
  /** Doorways with music coming out: the café's radio, a shop, and bars that open for the evening. */
  const music: { at: Pt; tune: 'piano' | 'goema' | 'marimba'; when: 'shop' | 'bar' }[] = [
    { at: door(806).at, tune: 'goema', when: 'shop' }, { at: door(470).at, tune: 'marimba', when: 'shop' },
    { at: door(610).at, tune: 'piano', when: 'bar' }, { at: door(905).at, tune: 'marimba', when: 'bar' }, { at: door(1020).at, tune: 'piano', when: 'bar' },
  ]
  return { loop, spots, music, work, fruit, spot: (id: SpotId) => spots.find((s) => s.id === id)! }
}
export type Places = ReturnType<typeof findPlaces>

export const REACH = 3.2
export function nearestSpot(places: Places, p: Pt, usable: (s: Spot) => boolean = () => true): Spot | null {
  let best: Spot | null = null, gap = REACH
  for (const s of places.spots) { const d = distance(p, s.at); if (d < gap && usable(s)) { gap = d; best = s } }
  return best
}
