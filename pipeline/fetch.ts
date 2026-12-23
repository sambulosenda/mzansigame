/** Step 1: download the raw map data for the area into data/raw. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { AREA, RAW_DIR } from './area'
import { readOverture } from './overture'
import { cutRaster, saveRaster } from './rasters'

const json = (_: string, v: unknown) => (typeof v === 'bigint' ? Number(v) : v)
const save = (name: string, rows: unknown[]) => {
  writeFileSync(`${RAW_DIR}/${name}.json`, JSON.stringify(rows, json))
  console.log(name, rows.length)
}

mkdirSync(RAW_DIR, { recursive: true })
const only = process.argv.slice(2)
const layers: [string, string, string, typeof AREA.playable, string[]][] = [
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

if (!only.length || only.includes('rasters')) {
  const { googleHeights, terrain } = AREA.rasters
  await Promise.all(googleHeights.flatMap((url, i) =>
    (['height', 'presence'] as const).map(async (name, band) => {
      const cut = await cutRaster(url, AREA.backdrop, true, band + 1)
      if (cut) saveRaster(`google-${name}-${i}`, cut)
    })))
  saveRaster('terrain', (await cutRaster(terrain, AREA.terrain, false))!)
  console.log('rasters saved')
}
