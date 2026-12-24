/** Photo-scanned surfaces, the sky and the aerial picture of the mountain, packed for the game. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fromUrl } from 'geotiff'
import proj4 from 'proj4'
import sharp from 'sharp'
import { FloatType } from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { AREA, RAW_DIR, toLonLat, toWorld } from './area'
import { retry } from './net'
import { packPhone } from './phone'
import { LOOKS, TINT_LEVEL } from '../src/shared/looks'
import type { Look } from '../src/shared/looks'

const OUT = 'public/looks'
const FILES = 'https://dl.polyhaven.org/file/ph-assets'
const SIZE = 1024

/** Downloads once, then reads from disk. */
async function cached(url: string) {
  const path = `${RAW_DIR}/looks/${url.split('/').pop()}`
  if (!existsSync(path)) {
    const res = await retry(async () => {
      const r = await fetch(url, { headers: { 'User-Agent': 'street-prototype/0.1' } })
      if (!r.ok) throw new Error(`${r.status} ${url}`)
      return r
    })
    writeFileSync(path, Buffer.from(await res.arrayBuffer()))
  }
  return readFileSync(path)
}

const toLinear = Float32Array.from({ length: 256 }, (_, i) => (i <= 10 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4))
const toSrgb = (v: number) => Math.round(255 * Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055))

/** Writes `<name>.jpg` (colour) and `<name>-n.jpg` (normal in red and green, roughness in blue). */
async function packLook(name: string, look: Look) {
  const raw = async (map: string) => {
    const file = await cached(`${FILES}/Textures/jpg/1k/${look.asset}/${look.asset}_${map}_1k.jpg`)
    return sharp(file).resize(SIZE, SIZE, { fit: 'fill' }).removeAlpha().toColourspace('srgb').raw().toBuffer()
  }
  const [colour, normal, arm] = await Promise.all([raw('diff'), raw('nor_gl'), raw('arm')])
  const mean = [0, 0, 0]
  for (let i = 0; i < colour.length; i++) mean[i % 3] += toLinear[colour[i]] / (SIZE * SIZE)
  const detail = Buffer.alloc(colour.length)
  for (let i = 0; i < colour.length; i += 3) {
    const hollow = 0.45 + 0.55 * (arm[i] / 255)
    for (let c = 0; c < 3; c++) {
      const v = toLinear[colour[i + c]]
      colour[i + c] = toSrgb((look.tint ? (v / mean[c]) * TINT_LEVEL : v) * hollow)
    }
    detail[i] = normal[i]
    detail[i + 1] = normal[i + 1]
    detail[i + 2] = arm[i + 1]
  }
  const save = (data: Buffer, file: string, quality: number) =>
    sharp(data, { raw: { width: SIZE, height: SIZE, channels: 3 } }).jpeg({ quality, chromaSubsampling: '4:4:4', mozjpeg: true }).toFile(`${OUT}/${file}.jpg`)
  const sizes = await Promise.all([save(colour, name, 80), save(detail, `${name}-n`, 82)])
  return sizes.reduce((s, f) => s + f.size, 0)
}

/** The sky twice: a sharp picture to look at, and a small high-range one that lights the street. */
async function packSky() {
  const picture = await cached(`${FILES}/HDRIs/extra/Tonemapped%20JPG/${AREA.sky}.jpg`)
  const { width, height } = await sharp(picture, { limitInputPixels: false }).metadata()
  // Only the half above the horizon is ever seen.
  await sharp(picture, { limitInputPixels: false }).extract({ left: 0, top: 0, width: width!, height: Math.round(height! / 2) })
    .resize(4096, 1024, { fit: 'fill' }).jpeg({ quality: 84, mozjpeg: true }).toFile(`${OUT}/sky.jpg`)
  await packLight(await cached(`${FILES}/HDRIs/hdr/1k/${AREA.sky}_1k.hdr`))
}

/** The sky's brightness as a PNG, because many hosts refuse .hdr files: colour in the top half, its power of two in the bottom half. */
async function packLight(file: Buffer) {
  const { width, height, data } = new HDRLoader().setDataType(FloatType).parse(new Uint8Array(file).buffer) as { width: number; height: number; data: Float32Array }
  const out = Buffer.alloc(width * height * 2 * 3)
  for (let i = 0; i < width * height; i++) {
    const rgb = data.subarray(i * 4, i * 4 + 3), power = Math.ceil(Math.log2(Math.max(...rgb, 1e-6)))
    for (let k = 0; k < 3; k++) {
      out[i * 3 + k] = Math.round((rgb[k] / 2 ** power) * 255)
      out[(width * height + i) * 3 + k] = power + 128
    }
  }
  await sharp(out, { raw: { width, height: height * 2, channels: 3 } }).png({ compressionLevel: 9 }).toFile(`${OUT}/sky-light.png`)
}

/** Sentinel-2 true colour, straightened from the satellite's grid onto the game's metres. */
async function packAerial() {
  const utm = proj4('WGS84', '+proj=utm +zone=34 +south +datum=WGS84 +units=m')
  const image = await (await fromUrl(AREA.rasters.aerial)).getImage()
  const [ox, oy] = image.getOrigin(), [rx, ry] = image.getResolution()
  const { west, east, north, south } = AREA.terrain
  const corners = [[west, north], [east, north], [west, south], [east, south]].map((c) => utm.forward(c))
  const px = corners.map((c) => (c[0] - ox) / rx), py = corners.map((c) => (c[1] - oy) / ry)
  const x0 = Math.floor(Math.min(...px)) - 2, x1 = Math.ceil(Math.max(...px)) + 2, y0 = Math.floor(Math.min(...py)) - 2, y1 = Math.ceil(Math.max(...py)) + 2
  const data = await image.readRasters({ window: [x0, y0, x1, y1], interleave: true }) as unknown as Uint8Array
  const [w0, n0] = toWorld([west, north]), [w1, n1] = toWorld([east, south])
  const width = 1024, height = 1056, out = Buffer.alloc(width * height * 3), wide = x1 - x0
  for (let r = 0; r < height; r++)
    for (let c = 0; c < width; c++) {
      const [e, n] = utm.forward(toLonLat([w0 + ((c + 0.5) / width) * (w1 - w0), n0 + ((r + 0.5) / height) * (n1 - n0)]))
      const u = (e - ox) / rx - x0 - 0.5, v = (n - oy) / ry - y0 - 0.5, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j
      for (let k = 0; k < 3; k++) {
        const at = (a: number, b: number) => data[((j + b) * wide + i + a) * 3 + k]
        out[(r * width + c) * 3 + k] = (at(0, 0) * (1 - fu) + at(1, 0) * fu) * (1 - fv) + (at(0, 1) * (1 - fu) + at(1, 1) * fu) * fv
      }
    }
  await sharp(out, { raw: { width, height, channels: 3 } }).jpeg({ quality: 86, chromaSubsampling: '4:4:4', mozjpeg: true }).toFile(`${OUT}/aerial.jpg`)
}

export async function fetchLooks() {
  mkdirSync(OUT, { recursive: true })
  mkdirSync(`${RAW_DIR}/looks`, { recursive: true })
  let bytes = 0
  for (const [name, look] of Object.entries(LOOKS)) bytes += await packLook(name, look)
  console.log('surfaces', (bytes / 1048576).toFixed(1), 'MB')
  await packSky()
  await packAerial()
  await packPhone()
}
