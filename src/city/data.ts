import { unpackRing } from '../shared/format'
import type { CityFile, GroundFile, MountainFile, PropsFile, StreetsFile } from '../shared/format'
import { createGround } from './ground'
import { createCollider } from './collider'
import { createVenue } from './venue'
import { carve, createRooms } from './eateries'
import { kioskRings } from './kiosks'
import { distance } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import type { LampPost } from './lamps'
import type { ParkedCar } from './parked'

/** Reads one of the map files. Each part of the city keeps its own folder. */
export const get = async <T,>(name: string, from = 'city'): Promise<T> => {
  const res = await fetch(`./${from}/${name}.json`)
  if (!res.ok) throw new Error(`Could not load ${name} (${res.status})`)
  return res.json()
}

export type Files = { ground: GroundFile; mountain: MountainFile; buildings: CityFile; streets: StreetsFile; props: PropsFile }

export async function loadCity() {
  const [ground, mountain, buildings, streets, props] = await Promise.all([
    get<GroundFile>('ground'), get<MountainFile>('mountain'), get<CityFile>('buildings'),
    get<StreetsFile>('streets'), get<PropsFile>('props'),
  ])
  return readCity({ ground, mountain, buildings, streets, props })
}

/** Turns the map files into a city. The shared street's server reads the same files, so both agree where everything is. */
export function readCity({ ground, mountain, buildings, streets, props }: Files) {
  const near = buildings.near.map((b) => ({ ...b, ring: unpackRing(b.p), base: b.g / 10, height: b.h / 10 }))
  const far = buildings.far.map((b) => ({ ...b, ring: unpackRing(b.p), base: b.g / 10, height: b.h / 10 }))
  const lines = streets.streets.map((s) => ({ name: s.n, kind: s.k, width: s.w / 10, oneway: !!s.oneway, line: unpackRing(s.p) as Pt[] }))
  // Crossings leave stubs a few metres long with a width of their own: give them their neighbours', or the kerb bulges.
  for (const s of lines) {
    if (!s.name || s.line.length > 2 || distance(s.line[0], s.line[1]) > 12) continue
    const joined = lines.filter((o) => o !== s && o.name === s.name && s.line.some((p) => o.line.some((q) => distance(p, q) < 0.2)))
    if (joined.length) s.width = Math.max(...joined.map((o) => o.width))
  }
  const land = createGround(ground)
  // The flower sellers' kiosks are as solid as the buildings.
  const solid = [...near, ...kioskRings(props.kiosks).map((ring) => ({ ring, w: '', base: land.heightAt(...ring[0]), height: 3.5 }))]
  const collider = createCollider(solid.map((b) => ({ ring: b.ring, top: b.base + b.height }))), venue = createVenue(solid, land), rooms = createRooms(near, land)
  // What stops people and the camera: the same blocks, but with the rooms people can walk into cut out of them.
  const walls = createCollider([
    ...solid.filter((b) => b !== venue?.of).map((b) => { const cuts = rooms.filter((r) => r.of === b); return { ring: cuts.length ? carve(b.ring, cuts.map((r) => r.cut)) : b.ring, top: b.base + b.height } }),
    ...(venue?.solids ?? []), ...rooms.flatMap((r) => r.solids),
  ])
  return {
    ground: land, mountain, near, far, streets: lines, route: unpackRing(streets.route), props,
    /** Every building as a solid block, for placing things in the street. */
    collider,
    walls, venue,
    /** The smaller places to eat, from the bottom of the street up. */
    rooms,
    /** The room a point is in, if any. */
    indoors: (x: number, z: number) => [venue, ...rooms].find((r) => r?.holds(x, z)) ?? null,
  }
}

/** What is different in a part of the city away from Long Street, such as Sea Point. */
export type Away = {
  /** The same place without the shore, for laying streets on. */
  land: City
  posts: LampPost[]
  cars: ParkedCar[]
  /** Where people may walk: up to the barriers and the water. */
  within: (x: number, z: number) => boolean
  /** What the sign at the top of the screen says, where no street is near. */
  label: (x: number, z: number) => string
  /** The middle of it. Far walls that face away from here are never seen. */
  heart: Pt
  /** Round all the dry land. The rest is sea. */
  coast: Pt[]
  /** The promenade's middle line, and round each beach. */
  sands: { walk: Pt[]; beaches: Pt[][] }
  /** How high the water stands at a point, as the waves go by, and how it pulls along x and z. */
  sea: (x: number, z: number, time: number) => readonly [number, number, number] | null
  /** Draws its own hills, because more of them are in sight than from anywhere else. */
  wide?: true
  /** Round its buildings, for the map, where they aren't on the city's own list. */
  outlines?: Pt[][]
}
export type City = ReturnType<typeof readCity> & { away?: Away }
export type Building = City['near'][number]
export type Street = City['streets'][number]
