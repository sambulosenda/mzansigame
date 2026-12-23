/**
 * Reads features inside a bounding box straight from Overture Maps' public
 * GeoParquet files over HTTP range requests, without downloading whole files.
 */
import { asyncBufferFromUrl, cachedAsyncBuffer, parquetMetadataAsync, parquetReadObjects } from 'hyparquet'
import type { FileMetaData, AsyncBuffer } from 'hyparquet'
import { compressors } from 'hyparquet-compressors'
import { retry } from './net'

const BUCKET = 'https://overturemaps-us-west-2.s3.amazonaws.com'

export type Bbox = { west: number; south: number; east: number; north: number }
export type Row = Record<string, any>

async function listFiles(release: string, theme: string, type: string) {
  const prefix = `release/${release}/theme=${theme}/type=${type}/`
  const xml = await retry(async () => (await fetch(`${BUCKET}/?list-type=2&prefix=${prefix}`)).text())
  return [...xml.matchAll(/<Key>([^<]+)<\/Key>.*?<Size>(\d+)<\/Size>/gs)].map((m) => ({
    url: `${BUCKET}/${m[1]}`,
    size: Number(m[2]),
  }))
}

/** Row ranges whose bbox statistics overlap the box. */
function matchingGroups(meta: FileMetaData, box: Bbox) {
  const hits: { start: number; end: number }[] = []
  let start = 0
  for (const group of meta.row_groups) {
    const end = start + Number(group.num_rows)
    const stat = (name: string) =>
      group.columns.find((c) => c.meta_data?.path_in_schema.join('.') === `bbox.${name}`)?.meta_data?.statistics
    const [xmin, xmax, ymin, ymax] = ['xmin', 'xmax', 'ymin', 'ymax'].map(stat)
    if (
      Number(xmin?.min_value) <= box.east && Number(xmax?.max_value) >= box.west &&
      Number(ymin?.min_value) <= box.north && Number(ymax?.max_value) >= box.south
    ) hits.push({ start, end })
    start = end
  }
  return hits
}

export async function readOverture(release: string, theme: string, type: string, box: Bbox, columns: string[]) {
  const files = await listFiles(release, theme, type)
  const rows: Row[] = []
  let next = 0
  const worker = async () => {
    while (next < files.length) {
      const { url, size } = files[next++]
      const raw = await asyncBufferFromUrl({ url, byteLength: size })
      const file: AsyncBuffer = cachedAsyncBuffer({
        byteLength: raw.byteLength,
        slice: (a, b) => retry(async () => raw.slice(a, b)),
      })
      const metadata = await parquetMetadataAsync(file)
      for (const { start, end } of matchingGroups(metadata, box)) {
        const part = await parquetReadObjects({
          file, metadata, compressors, columns: [...columns, 'bbox'], rowStart: start, rowEnd: end,
        })
        rows.push(...part.filter((r) =>
          r.bbox.xmin <= box.east && r.bbox.xmax >= box.west && r.bbox.ymin <= box.north && r.bbox.ymax >= box.south))
      }
    }
  }
  await Promise.all(Array.from({ length: 24 }, worker))
  return rows
}
