/** The mountain's own files, read only when someone goes there. */
import { ClampToEdgeWrapping, SRGBColorSpace, TextureLoader } from 'three'
import type { Texture } from 'three'
import { get, readCity } from '../city/data'
import type { Away, City } from '../city/data'
import { carve } from '../city/eateries'
import { createCollider } from '../city/collider'
import type { Solid } from '../city/collider'
import { unpackRing } from '../shared/format'
import type { GroundFile, PropsFile } from '../shared/format'
import { distance, inside, nearestOnSegment } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import type { PictureName, TopFile, ViewFile, WayKind } from '../shared/mountain'
import { cafeRoom } from './cafe'
import { FOOT_STATION, TOP_STATION } from './cable'

const NOTHING: PropsFile = { trees: [], palms: [], lamps: [], signals: [], stalls: [], minarets: [], crossings: [], benches: [], bins: [], bollards: [], stops: [], squares: [], greens: [], paved: [], kiosks: [], flowers: [], lanterns: [], masts: [], flowerMarket: [] }

export type Pictures = Record<PictureName | 'maskNear' | 'maskFar', Texture>
async function pictures(phone: boolean): Promise<Pictures> {
  const loader = new TextureLoader(), from = phone ? './mountain/phone' : './mountain'
  const one = async (url: string, colour: boolean) => {
    const t = await loader.loadAsync(url)
    if (colour) t.colorSpace = SRGBColorSpace
    t.wrapS = t.wrapT = ClampToEdgeWrapping
    t.anisotropy = phone ? 4 : 12
    // Rows run north to south, like the map.
    t.flipY = false
    return t
  }
  const [city, near, far, maskNear, maskFar] = await Promise.all([one(`${from}/city.webp`, true), one(`${from}/near.webp`, true), one(`${from}/far.webp`, true), one('./mountain/mask-near.webp', false), one('./mountain/mask-far.webp', false)])
  return { city, near, far, maskNear, maskFar }
}

export async function loadMountain(phone: boolean) {
  const [ground, view, top, pics] = await Promise.all([get<GroundFile>('ground', 'mountain'), get<ViewFile>('view', 'mountain'), get<TopFile>('top', 'mountain'), pictures(phone)])
  return { ...readMountain(ground, top), view, pics }
}

export type Way = { kind: WayKind; wide: number; line: Pt[]; /** At the top, rather than by the road. */ up: boolean }

/** How far people may stray from a path at the top, and beside the road below. */
const STRAY = 13, VERGE = 2.6
/** Past here the path goes on to Maclear's Beacon, more than an hour away. */
const EAST = -1172, SOUTH = 4078

export function readMountain(ground: GroundFile, file: TopFile) {
  const x1 = ground.x + ground.step * (ground.cols - 1), all = unpackRing(file.road) as Pt[], road = all.filter(([x]) => x > ground.x + 8 && x < x1 - 8)
  const plain: City = readCity({ ground, mountain: { v: [], f: [] }, buildings: { source: '', near: [], far: [] }, props: NOTHING, streets: { route: [], streets: [] } })
  const land: City = { ...plain, streets: [{ name: 'Tafelberg Road', kind: 'road', width: 7.2, oneway: false, line: road }] }
  const ways = file.ways.map(({ k, w, p }): Way => { const line = unpackRing(p) as Pt[]; return { kind: k, wide: w, line, up: line[0][1] > 3500 } })
  const rim = unpackRing(file.rim) as Pt[], footway = unpackRing(file.footway) as Pt[]
  const near = (p: Pt, line: Pt[]) => { let d = Infinity; for (let i = 1; i < line.length; i++) d = Math.min(d, distance(p, nearestOnSegment(p, line[i - 1], line[i]))); return d }
  const plateau = [...rim, [-1000, 4200], [-1060, 4060]] as Pt[]

  // The way to the café's door, from the nearest path that doesn't lead through its walls.
  const cafe = cafeRoom(unpackRing(file.cafe) as Pt[], land.ground), door = cafe.outside, step = cafe.flat((cafe.door.s0 + cafe.door.s1) / 2, -3.4)
  const along = (a: Pt, b: Pt, k: number): Pt => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
  const from = ways.filter((w) => w.up && w.kind === 'path').flatMap((w) => w.line).filter((p) => [0.1, 0.3, 0.5, 0.7, 0.9].every((k) => near(along(step, p, k), cafe.ring) > 1.7)).reduce((a, b) => (distance(a, step) < distance(b, step) ? a : b))
  ways.push({ kind: 'path', wide: 1.9, line: [from, step, door], up: true })

  // Worked out once on a grid, because everyone who walks asks all the time.
  const onFoot = ways.filter((w) => w.kind !== 'wild' || w.up)
  const grid = (box: { x0: number; z0: number; x1: number; z1: number }, step: number, ok: (p: Pt) => boolean) => {
    const cols = Math.ceil((box.x1 - box.x0) / step), rows = Math.ceil((box.z1 - box.z0) / step), cells = new Uint8Array(cols * rows)
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells[r * cols + c] = ok([box.x0 + (c + 0.5) * step, box.z0 + (r + 0.5) * step]) ? 1 : 0
    return (x: number, z: number) => { const c = Math.floor((x - box.x0) / step), r = Math.floor((z - box.z0) / step); return c >= 0 && r >= 0 && c < cols && r < rows && cells[r * cols + c] === 1 }
  }
  const topWays = onFoot.filter((w) => w.up)
  const upThere = grid({ x0: -1490, z0: 3835, x1: EAST, z1: SOUTH }, 1, (p) => p[1] > 3849 - (p[0] < -1446 ? 0 : 6) && inside(p, plateau) && near(p, rim) > 1.6 && topWays.some((w) => near(p, w.line) < STRAY))
  const downThere = grid({ x0: -1600, z0: 2640, x1: -1390, z1: 2860 }, 1, (p) => near(p, road) < 6.2 || near(p, footway) < VERGE || (p[0] > -1512 && p[0] < -1424 && p[1] < 2856 && near(p, road) < 17 && above(p)))
  /** On the side of the road where the station stands. */
  function above(p: Pt) { let best = Infinity, side = 0; for (let i = 1; i < road.length; i++) { const a = road[i - 1], b = road[i], d = distance(p, nearestOnSegment(p, a, b)); if (d < best) { best = d; side = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) } } return side > 0 }

  const rings = { station: unpackRing(file.station) as Pt[], cafe: unpackRing(file.cafe) as Pt[], shop: unpackRing(file.shop) as Pt[], toilets: unpackRing(file.toilets) as Pt[], lower: unpackRing(file.lower) as Pt[], hall: unpackRing(file.hall) as Pt[], huts: file.huts.map((h) => unpackRing(h) as Pt[]) }
  const solids: Solid[] = [[rings.station, 14], [carve(cafe.of.ring, [cafe.cut]), 4.6], [rings.shop, 4.4], [rings.toilets, 3.6], [rings.lower, 16], [rings.hall, 8]].map(([ring, high]) => ({ ring: ring as Pt[], top: Math.max(...(ring as Pt[]).map((p) => land.ground.heightAt(...p))) + (high as number) }))
  const away: Away = {
    land, posts: [], cars: [], coast: [], heart: [-1450, 3400], sands: { walk: [], beaches: [] }, sea: () => null, wide: true, outlines: [...Object.values({ ...rings, huts: rings.huts[0] }), ...rings.huts],
    within: (x, z) => (z > 3400 ? upThere(x, z) || cafe.holds(x, z) : downThere(x, z)),
    label: (_, z) => (z > 3400 ? 'The top of Table Mountain' : 'Lower Cable Station'),
  }
  // The paths are on the map, but they are drawn as part of the mountain.
  const paths = onFoot.map((w): City['streets'][number] => ({ name: '', kind: 'foot', width: w.wide + 1, oneway: false, line: w.line }))
  const city: City = { ...land, streets: [...land.streets, ...paths], walls: createCollider([...solids, ...cafe.solids]), away, rooms: [cafe], indoors: (x, z) => (cafe.holds(x, z) ? cafe : null) }
  return {
    city, land,
    top: { cafe, file, ways, rim, plateau, road, footway, rings, heath: file.heath.map(unpackRing) as Pt[][], rock: file.rock.map(unpackRing) as Pt[][], walls: file.walls.map(unpackRing) as Pt[][], fences: file.fences.map(unpackRing) as Pt[][] },
  }
}
export { FOOT_STATION, TOP_STATION }
export type Mountain = Awaited<ReturnType<typeof loadMountain>>
export type Top = Mountain['top']
