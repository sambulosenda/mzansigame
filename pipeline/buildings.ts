/**
 * The only file that knows where building shapes and heights come from.
 * To switch to the City of Cape Town's own footprints, return the same
 * SourceBuilding list from their data instead.
 */
import { existsSync, readFileSync } from 'node:fs'
import { RAW_DIR, toLonLat, toWorld } from './area'
import { inside, orientedBox } from '../src/shared/geometry'
import type { Pt, Ring } from '../src/shared/geometry'
import { loadRaster, pixelAt } from './rasters'
import type { Raster } from './rasters'

export const SOURCE = 'OpenStreetMap footprints via Overture Maps; heights from the City of Cape Town 2023 laser survey, else OpenStreetMap or Google Open Buildings 2.5D'

/**
 * Whether to use the City's measured heights. Commercial use of City data is not confirmed yet:
 * set this to false and rebuild to fall back to open sources only.
 */
const USE_CITY_HEIGHTS = true

export type SourceBuilding = {
  id: string
  name?: string
  ring: Ring
  height: number
  heightFrom: 'laser' | 'surveyed' | 'floors' | 'satellite' | 'guess'
  type?: string
  /** Mapped number of floors, where known. */
  floors?: number
}

const FLOOR = 3.4

function sampler(kind: string) {
  // A small area can lie on a single satellite tile.
  const rasters = [0, 1].map((i) => `google-${kind}-${i}`).filter((name) => existsSync(`${RAW_DIR}/${name}.meta.json`)).map(loadRaster)
  return (p: Pt) => {
    const at = toLonLat(p)
    for (const r of rasters as Raster[]) {
      const v = pixelAt(r, at)
      if (v > -90) return v
    }
    return NaN
  }
}

/** Median satellite height inside the footprint, away from blurred edges where possible. */
function satelliteHeight(ring: Ring, height: (p: Pt) => number, presence: (p: Pt) => number) {
  const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1])
  const { half } = orientedBox(ring)
  const step = Math.max(1.5, Math.min(half[0], half[1]) / 6)
  const values: number[] = []
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += step)
    for (let z = Math.min(...zs); z <= Math.max(...zs); z += step)
      if (inside([x, z], ring) && presence([x, z]) > 0.2) values.push(height([x, z]))
  values.sort((a, b) => a - b)
  return values.length > 2 ? values[values.length >> 1] : NaN
}

/**
 * The satellite reads this dense centre too tall: neighbours blur together. These pairs
 * (satellite metres, likely real metres) are typical values from about 330 local buildings
 * whose floors are mapped. Single buildings can still be off by a third or more.
 */
const CALIBRATION = [[0, 3.5], [6.5, 6], [9.5, 8], [16, 11], [21, 15], [28, 17.5], [37, 24], [48, 32], [62, 41], [85, 50], [100, 60]]

function calibrate(h: number) {
  const i = CALIBRATION.findIndex(([from]) => h < from)
  if (i < 1) return i < 0 ? h * 0.6 : NaN
  const [a, b] = [CALIBRATION[i - 1], CALIBRATION[i]]
  return a[1] + ((h - a[0]) / (b[0] - a[0])) * (b[1] - a[1])
}

/**
 * The City's outlines are traced by machine and rougher than the map's, so only their heights
 * are used: sample points inside our footprint and take the block most of them land on.
 */
function cityHeights() {
  const path = `${RAW_DIR}/city-heights.json`
  if (!USE_CITY_HEIGHTS || !existsSync(path)) return () => null
  const CELL = 40
  type Block = { height: number; rings: Ring[] }
  const grid = new Map<string, Block[]>()
  for (const row of JSON.parse(readFileSync(path, 'utf8')) as { height: number; rings: number[][][] }[]) {
    const block = { height: row.height, rings: row.rings.map((r) => r.map(toWorld)) }
    const xs = block.rings[0].map((p) => p[0]), zs = block.rings[0].map((p) => p[1])
    for (let x = Math.floor(Math.min(...xs) / CELL); x <= Math.max(...xs) / CELL; x++)
      for (let z = Math.floor(Math.min(...zs) / CELL); z <= Math.max(...zs) / CELL; z++)
        grid.set(`${x},${z}`, [...(grid.get(`${x},${z}`) ?? []), block])
  }
  return (ring: Ring) => {
    const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1])
    const wide = Math.max(...xs) - Math.min(...xs), deep = Math.max(...zs) - Math.min(...zs), step = Math.max(1, Math.min(wide, deep) / 10)
    const found: Block[] = []
    let points = 0
    for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step)
      for (let z = Math.min(...zs) + step / 2; z < Math.max(...zs); z += step) {
        if (!inside([x, z], ring)) continue
        points++
        const hit = grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`)?.find((b) => b.rings.filter((r) => inside([x, z], r)).length % 2)
        if (hit) found.push(hit)
      }
    if (found.length < 3 || found.length < points * 0.35) return null
    found.sort((a, b) => a.height - b.height)
    return found[found.length >> 1]
  }
}

export function loadBuildings(): SourceBuilding[] {
  const rows = JSON.parse(readFileSync(`${RAW_DIR}/buildings.json`, 'utf8')) as any[]
  const height = sampler('height'), presence = sampler('presence'), measured = cityHeights()
  const found = rows.flatMap((row) => {
    const polygons = row.geometry.type === 'Polygon' ? [row.geometry.coordinates] : row.geometry.coordinates
    return polygons.map((polygon: number[][][], i: number) => {
      const ring = polygon[0].slice(0, -1).map(toWorld) as Ring
      return { row, ring, id: (i ? `${row.id}/${i}` : row.id) as string, seen: satelliteHeight(ring, height, presence), block: measured(ring) }
    })
  }) as { row: any; ring: Ring; id: string; seen: number; block: { height: number } | null }[]

  // The City often traces a whole terrace as one block and gives its highest point. The
  // satellite is too tall overall but does tell neighbours apart, so it shares the height out.
  const tallest = new Map<object, number>()
  for (const f of found) if (f.block && f.seen > 0) tallest.set(f.block, Math.max(tallest.get(f.block) ?? 0, f.seen))

  return found.map(({ row, ring, id, seen, block }): SourceBuilding => {
    const satellite = calibrate(seen), floors = row.num_floors as number | undefined
    const base = { id, name: row.names?.primary, ring, type: row.class ?? undefined, floors }
    if (block && block.height > 2.2) {
      const share = seen > 0 ? Math.max(0.55, seen / tallest.get(block)!) : 0.85
      const laser = block.height * share
      return { ...base, height: floors ? Math.min(laser, floors * 4.2 + 2.5) : laser, heightFrom: 'laser' }
    }
    if (floors) return { ...base, height: floors * FLOOR + 1, heightFrom: 'floors' }
    // Mapped heights under 6 m are often a podium or a typo, so let the satellite overrule them.
    if (row.height && (row.height >= 6 || !(satellite > 10))) return { ...base, height: row.height, heightFrom: 'surveyed' }
    if (satellite > 0) return { ...base, height: satellite, heightFrom: 'satellite' }
    return { ...base, height: 4.5, heightFrom: 'guess' }
  })
}
