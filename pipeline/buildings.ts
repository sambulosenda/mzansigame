/**
 * The only file that knows where building shapes and heights come from.
 * To switch to the City of Cape Town's own footprints, return the same
 * SourceBuilding list from their data instead.
 */
import { readFileSync } from 'node:fs'
import { RAW_DIR, toLonLat, toWorld } from './area'
import { inside, orientedBox } from '../src/shared/geometry'
import type { Pt, Ring } from '../src/shared/geometry'
import { loadRaster, pixelAt } from './rasters'
import type { Raster } from './rasters'

export const SOURCE = 'OpenStreetMap footprints via Overture Maps; heights from OpenStreetMap or Google Open Buildings 2.5D'

export type SourceBuilding = {
  id: string
  name?: string
  ring: Ring
  height: number
  heightFrom: 'surveyed' | 'floors' | 'satellite' | 'guess'
  type?: string
}

const FLOOR = 3.4

function sampler(kind: string) {
  const rasters = [0, 1].map((i) => loadRaster(`google-${kind}-${i}`))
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

export function loadBuildings(): SourceBuilding[] {
  const rows = JSON.parse(readFileSync(`${RAW_DIR}/buildings.json`, 'utf8')) as any[]
  const height = sampler('height'), presence = sampler('presence')
  return rows.flatMap((row) => {
    const polygons = row.geometry.type === 'Polygon' ? [row.geometry.coordinates] : row.geometry.coordinates
    return polygons.map((polygon: number[][][], i: number) => {
      const ring = polygon[0].slice(0, -1).map(toWorld)
      const satellite = calibrate(satelliteHeight(ring, height, presence))
      const base = { id: i ? `${row.id}/${i}` : row.id, name: row.names?.primary, ring, type: row.class ?? undefined }
      if (row.num_floors) return { ...base, height: row.num_floors * FLOOR + 1, heightFrom: 'floors' }
      // Mapped heights under 6 m are often a podium or a typo, so let the satellite overrule them.
      if (row.height && (row.height >= 6 || !(satellite > 10))) return { ...base, height: row.height, heightFrom: 'surveyed' }
      if (satellite > 0) return { ...base, height: satellite, heightFrom: 'satellite' }
      return { ...base, height: 4.5, heightFrom: 'guess' }
    }) as SourceBuilding[]
  })
}
