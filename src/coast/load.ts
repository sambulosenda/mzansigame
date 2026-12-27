/** Chapman's Peak Drive's own files, read only when someone drives there. */
import { ClampToEdgeWrapping, SRGBColorSpace, TextureLoader } from 'three'
import type { Texture } from 'three'
import { get, readCity } from '../city/data'
import type { Away, City } from '../city/data'
import type { CoastView, RoadFile } from '../shared/coast'
import type { GroundFile, PropsFile } from '../shared/format'
import type { Pt } from '../shared/geometry'
import { readGround } from './ground'
import { HALF, readRoad } from './road'

const NOTHING: PropsFile = { trees: [], palms: [], lamps: [], signals: [], stalls: [], minarets: [], crossings: [], benches: [], bins: [], bollards: [], stops: [], squares: [], greens: [], paved: [], kiosks: [], flowers: [], lanterns: [], masts: [], flowerMarket: [] }

export type Pictures = { near: Texture; far: Texture; shore: Texture }
async function pictures(phone: boolean): Promise<Pictures> {
  const loader = new TextureLoader(), one = async (url: string, colour: boolean) => {
    const t = await loader.loadAsync(url)
    if (colour) t.colorSpace = SRGBColorSpace
    t.wrapS = t.wrapT = ClampToEdgeWrapping
    t.anisotropy = phone ? 4 : 12
    // Rows run north to south, like the map.
    t.flipY = false
    return t
  }
  // The horizon is the one seen from Table Mountain.
  const [near, far, shore] = await Promise.all([one(`./coast${phone ? '/phone' : ''}/near.webp`, true), one(`./mountain${phone ? '/phone' : ''}/far.webp`, true), one('./coast/shore.webp', false)])
  return { near, far, shore }
}
const land = async () => { const res = await fetch('./coast/land.bin'); if (!res.ok) throw new Error(`Could not load the coast (${res.status})`); return res.arrayBuffer() }

export async function loadCoast(phone: boolean) {
  const [road, view, bytes, pics] = await Promise.all([get<RoadFile>('road', 'coast'), get<CoastView>('view', 'coast'), land(), pictures(phone)])
  return { ...readCoast(road, bytes), view, pics }
}

export function readCoast(file: RoadFile, bytes: ArrayBuffer) {
  const road = readRoad(file), ground = readGround(bytes, road), line = Array.from({ length: Math.floor(road.length / 12) + 1 }, (_, i): Pt => { const b = road.at(i * 12); return [b.x, b.z] })
  const flat: GroundFile = { x: -2200, z: -4000, step: 4600, cols: 2, rows: 3, y: Array(6).fill(0) } as unknown as GroundFile
  const plain: City = readCity({ ground: flat, mountain: { v: [], f: [] }, buildings: { source: '', near: [], far: [] }, props: NOTHING, streets: { route: [], streets: [] } })
  /** Only looked up near the road, where the player is. */
  const heightAt = (x: number, z: number) => { const n = road.nearest(x, z); return Math.abs(n.o) < HALF + 1 && n.away < 12 ? n.y : ground.heightAt(x, z) ?? 0 }
  const away: Away = {
    land: plain, posts: [], cars: [], coast: [], heart: [0, 0], sands: { walk: [], beaches: [] }, sea: () => null, wide: true, within: () => true,
    label: (x, z) => {
      const { d } = road.nearest(x, z)
      return d < 1100 ? 'Hout Bay' : d > road.length - 700 ? 'Noordhoek' : Math.abs(d - road.lookout) < 120 ? 'Chapman’s Peak lookout' : 'Chapman’s Peak Drive'
    },
  }
  const city: City = { ...plain, ground: { ...plain.ground, heightAt }, streets: [{ name: 'Chapman’s Peak Drive', kind: 'road', width: HALF * 2, oneway: false, line }], away }
  return { city, road, ground }
}
export type Coast = Awaited<ReturnType<typeof loadCoast>>
