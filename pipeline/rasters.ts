/** Cut-outs of public GeoTIFFs, read over HTTP range requests. */
import { readFileSync, writeFileSync } from 'node:fs'
import { fromUrl } from 'geotiff'
import proj4 from 'proj4'
import { RAW_DIR } from './area'
import type { Bbox } from './overture'

export type Raster = {
  width: number; height: number
  /** Projected coordinates of the top-left corner, and pixel size. */
  left: number; top: number; pixel: [number, number]
  utm: boolean
  data: Float32Array
}

const UTM34S = '+proj=utm +zone=34 +south +datum=WGS84 +units=m'
const utm = proj4('WGS84', UTM34S)

/** `shrink` reads the smaller copy of the picture that is so many times coarser, where the file holds one. */
export async function cutRaster(url: string, box: Bbox, isUtm: boolean, band = 0, shrink = 1): Promise<Raster | null> {
  const tiff = await fromUrl(url), whole = await tiff.getImage()
  let image = whole
  if (shrink > 1) for (let i = 1, n = await tiff.getImageCount(); i < n; i++) { const o = await tiff.getImage(i); if (Math.round(whole.getWidth() / o.getWidth()) === shrink) image = o }
  const [ox, oy] = whole.getOrigin(), [rx, ry] = whole.getResolution().map((v, i) => (v * (i ? whole.getHeight() : whole.getWidth())) / (i ? image.getHeight() : image.getWidth()))
  const corners = [[box.west, box.north], [box.east, box.north], [box.west, box.south], [box.east, box.south]]
    .map((c) => (isUtm ? utm.forward(c) : c))
  const xs = corners.map((c) => c[0]), ys = corners.map((c) => c[1])
  const x0 = Math.max(0, Math.floor((Math.min(...xs) - ox) / rx))
  const x1 = Math.min(image.getWidth(), Math.ceil((Math.max(...xs) - ox) / rx))
  const y0 = Math.max(0, Math.floor((Math.max(...ys) - oy) / ry))
  const y1 = Math.min(image.getHeight(), Math.ceil((Math.min(...ys) - oy) / ry))
  if (x1 <= x0 || y1 <= y0) return null
  const [data] = await image.readRasters({ window: [x0, y0, x1, y1], samples: [band] }) as unknown as Float32Array[]
  return {
    width: x1 - x0, height: y1 - y0, left: ox + x0 * rx, top: oy + y0 * ry,
    pixel: [rx, ry], utm: isUtm, data: Float32Array.from(data),
  }
}

export function saveRaster(name: string, { data, ...head }: Raster) {
  writeFileSync(`${RAW_DIR}/${name}.meta.json`, JSON.stringify(head))
  writeFileSync(`${RAW_DIR}/${name}.f32`, Buffer.from(data.buffer))
}

export function loadRaster(name: string): Raster {
  const head = JSON.parse(readFileSync(`${RAW_DIR}/${name}.meta.json`, 'utf8'))
  const file = readFileSync(`${RAW_DIR}/${name}.f32`)
  return { ...head, data: new Float32Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)) }
}

/** Nearest pixel value at a longitude and latitude, or NaN outside the raster. */
export function pixelAt(r: Raster, lonLat: number[]) {
  const [px, py] = r.utm ? utm.forward(lonLat) : lonLat
  const c = Math.floor((px - r.left) / r.pixel[0]), row = Math.floor((py - r.top) / r.pixel[1])
  return c < 0 || row < 0 || c >= r.width || row >= r.height ? NaN : r.data[row * r.width + c]
}
