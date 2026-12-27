/** Step 1: download the raw map data for the area into data/raw. */
import { execFile, execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { promisify } from 'node:util'
import { AREA, HORIZON, PLACE, RAW_DIR } from './area'
import { fetchLooks } from './looks'
import { retry } from './net'
import { readOverture } from './overture'
import { cutRaster, saveRaster } from './rasters'

const json = (_: string, v: unknown) => (typeof v === 'bigint' ? Number(v) : v)
const save = (name: string, rows: unknown[]) => {
  writeFileSync(`${RAW_DIR}/${name}.json`, JSON.stringify(rows, json))
  console.log(name, rows.length)
}

mkdirSync(RAW_DIR, { recursive: true })
const only = process.argv.slice(2)
type Layer = [string, string, string, typeof AREA.playable, string[]]
const layers: Layer[] = PLACE === 'coast' ? [
  ['roads', 'transportation', 'segment', AREA.backdrop, ['id', 'geometry', 'names', 'class', 'subclass', 'subtype', 'road_flags', 'road_surface', 'speed_limits']],
  ['land', 'base', 'land', AREA.playable, ['id', 'geometry', 'names', 'class', 'subtype']],
  ['infrastructure', 'base', 'infrastructure', AREA.playable, ['id', 'geometry', 'names', 'class', 'subtype']],
  ['places', 'places', 'place', AREA.playable, ['id', 'geometry', 'names', 'basic_category', 'confidence']],
  ['buildings', 'buildings', 'building', AREA.backdrop, ['id', 'geometry', 'height', 'num_floors', 'class', 'names', 'sources']],
  ['water', 'base', 'water', HORIZON, ['id', 'geometry', 'names', 'class', 'subtype']],
] : PLACE === 'mountain' ? [
  ['paths', 'transportation', 'segment', AREA.playable, ['id', 'geometry', 'names', 'class', 'subclass', 'subtype', 'road_surface', 'width_rules']],
  ['land', 'base', 'land', AREA.playable, ['id', 'geometry', 'names', 'class', 'subtype']],
  ['infrastructure', 'base', 'infrastructure', AREA.playable, ['id', 'geometry', 'names', 'class', 'subtype']],
  ['topbuildings', 'buildings', 'building', AREA.playable, ['id', 'geometry', 'height', 'num_floors', 'class', 'names', 'sources']],
  ['buildings', 'buildings', 'building', AREA.backdrop, ['id', 'geometry', 'height', 'num_floors', 'class', 'sources']],
  ['roads', 'transportation', 'segment', AREA.backdrop, ['id', 'geometry', 'names', 'class', 'subtype']],
  ['landuse', 'base', 'land_use', AREA.backdrop, ['id', 'geometry', 'class', 'subtype']],
  ['water', 'base', 'water', HORIZON, ['id', 'geometry', 'names', 'class', 'subtype']],
] : [
  ['buildings', 'buildings', 'building', AREA.backdrop, ['id', 'geometry', 'height', 'num_floors', 'class', 'subtype', 'names', 'sources', 'has_parts']],
  ['parts', 'buildings', 'building_part', AREA.playable, ['id', 'geometry', 'height', 'min_height', 'num_floors', 'building_id', 'sources']],
  ['streets', 'transportation', 'segment', AREA.playable, ['id', 'geometry', 'names', 'class', 'subclass', 'subtype', 'width_rules', 'road_surface', 'road_flags', 'access_restrictions', 'sources']],
  ['places', 'places', 'place', AREA.playable, ['id', 'geometry', 'names', 'basic_category', 'confidence', 'sources']],
  ['land', 'base', 'land', AREA.playable, ['id', 'geometry', 'names', 'class', 'subtype', 'sources']],
  ['land_use', 'base', 'land_use', AREA.playable, ['id', 'geometry', 'names', 'class', 'subtype', 'surface', 'sources']],
  ['infrastructure', 'base', 'infrastructure', AREA.playable, ['id', 'geometry', 'names', 'class', 'subtype', 'sources']],
  ['water', 'base', 'water', AREA.terrain, ['id', 'geometry', 'names', 'class', 'subtype', 'sources']],
]
for (const [name, theme, type, box, columns] of layers) {
  if (only.length && !only.includes(name)) continue
  save(name, await readOverture(AREA.overtureRelease, theme, type, box, columns))
}

if ((PLACE === 'mountain' || PLACE === 'coast') && (!only.length || only.includes('rasters'))) {
  const { googleHeights, terrain, aerial } = AREA.rasters, sheet = PLACE === 'coast' ? terrain.replaceAll('S34_00', 'S35_00') : terrain
  const jobs = googleHeights.flatMap((url, i) => (['height', 'presence'] as const).map(async (name, band) => { const cut = await cutRaster(url, AREA.backdrop, true, band + 1, 4); if (cut) saveRaster(`google-${name}-${i}`, cut) }))
  // Close by at ten metres a dot, then the whole horizon at eighty.
  for (const [name, box, shrink] of [['near', AREA.backdrop, 1], ['far', HORIZON, 8]] as const) for (const band of [0, 1, 2]) jobs.push(cutRaster(aerial, box, true, band, shrink).then((cut) => saveRaster(`aerial-${name}-${band}`, cut!)))
  jobs.push(cutRaster(sheet, AREA.backdrop, false).then((cut) => saveRaster('terrain', cut!)))
  // The horizon lies on two sheets of the height map.
  ;[terrain, terrain.replaceAll('S34_00', 'S35_00')].forEach((url, i) => jobs.push(cutRaster(url, HORIZON, false, 0, 4).then((cut) => { if (cut) saveRaster(`terrain-far-${i}`, cut) })))
  await Promise.all(jobs)
  console.log('rasters saved')
} else if (PLACE !== 'mountain' && PLACE !== 'coast' && (!only.length || only.includes('rasters'))) {
  const { googleHeights, terrain } = AREA.rasters
  await Promise.all(googleHeights.flatMap((url, i) =>
    (['height', 'presence'] as const).map(async (name, band) => {
      const cut = await cutRaster(url, AREA.backdrop, true, band + 1)
      if (cut) saveRaster(`google-${name}-${i}`, cut)
    })))
  saveRaster('terrain', (await cutRaster(terrain, AREA.terrain, false))!)
  console.log('rasters saved')
}

const far = PLACE === 'mountain' || PLACE === 'coast'
if (!far && (!only.length || only.includes('heights'))) {
  const { west, south, east, north } = AREA.backdrop
  const rows: { height: number; rings: number[][][] }[] = []
  for (let from = 0, more = true; more; from += 2000) {
    const query = new URLSearchParams({
      where: '1=1', geometry: [west, south, east, north].join(), geometryType: 'esriGeometryEnvelope', inSR: '4326', outSR: '4326',
      spatialRel: 'esriSpatialRelIntersects', outFields: 'BLD_HGHT', orderByFields: 'OBJECTID', resultOffset: String(from), resultRecordCount: '2000', f: 'json',
    })
    // The City's server drops connections from Node's fetch, but answers curl.
    const page = await retry(async () => JSON.parse(execFileSync('curl', ['-sf', '-m', '90', `${AREA.cityHeights}?${query}`], { maxBuffer: 1e8 }).toString()))
    if (!page.features) throw new Error(JSON.stringify(page))
    for (const f of page.features) if (f.attributes.BLD_HGHT > 0) rows.push({ height: f.attributes.BLD_HGHT, rings: f.geometry.rings })
    more = page.features.length === 2000
  }
  save('city-heights', rows)
}

if (!far && (!only.length || only.includes('looks'))) await fetchLooks()

// The laser survey of the cliffs, a few lines at a time, because the City's server gives up on long answers.
if (PLACE === 'coast' && (!only.length || only.includes('contours'))) {
  const { west, south, east, north } = AREA.playable
  const ask = (query: Record<string, string>) => retry(async () => {
    const page = JSON.parse((await promisify(execFile)('curl', ['-sf', '-m', '60', `${AREA.contours}?${new URLSearchParams({ f: 'json', ...query })}`], { maxBuffer: 1e9 })).stdout)
    if (page.error) throw new Error(JSON.stringify(page.error))
    return page
  })
  const { objectIds } = await ask({ geometry: [west, south, east, north].join(), geometryType: 'esriGeometryEnvelope', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', returnIdsOnly: 'true' }) as { objectIds: number[] }
  const rows: { y: number; lines: number[][][] }[] = []
  const EDGE = 0.002
  let next = 0
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (next < objectIds.length) {
      const ids = objectIds.slice(next, (next += 30)), page = await ask({ objectIds: ids.join(), outSR: '4326', geometryPrecision: '7', outFields: 'ELVT' })
      // One line can wind through half the city. Only what lies here is kept.
      for (const f of page.features) {
        const lines: number[][][] = []
        for (const path of f.geometry.paths as number[][][]) {
          let part: number[][] = []
          for (const p of path) {
            if (p[0] > west - EDGE && p[0] < east + EDGE && p[1] > south - EDGE && p[1] < north + EDGE) part.push(p)
            else { if (part.length > 1) lines.push(part); part = [] }
          }
          if (part.length > 1) lines.push(part)
        }
        if (lines.length) rows.push({ y: f.attributes.ELVT, lines })
      }
    }
  }))
  save('contours', rows)
}
