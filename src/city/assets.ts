/** Everything photographic the street needs: surfaces, sky and the satellite picture. */
import {
  ClampToEdgeWrapping, DataTexture, DataUtils, EquirectangularReflectionMapping, HalfFloatType, LinearFilter, LinearSRGBColorSpace,
  RGBAFormat, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector3,
} from 'three'
import { readPeople } from './people'
import { readMotion } from './skeleton'
import { loadSurfaces } from './surfaces'

/** Compass bearing of the sun: north-west, so the mountain's city face and one side of Long Street are lit. */
const SUN_BEARING = 318

/** Reads back the sky's brightness: colour in the top half of the picture, its power of two in the bottom half. */
async function readLight(from: string) {
  const response = await fetch(`${from}/sky-light.png`)
  if (!response.ok) throw new Error(`sky-light.png: ${response.status}`)
  const picture = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' })
  const { width } = picture, height = picture.height / 2
  const canvas = Object.assign(document.createElement('canvas'), { width, height: height * 2 })
  const paint = canvas.getContext('2d', { willReadFrequently: true })!
  paint.drawImage(picture, 0, 0)
  picture.close()
  const bytes = paint.getImageData(0, 0, width, height * 2).data
  const data = new Float32Array(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    const scale = 2 ** (bytes[(width * height + i) * 4] - 128) / 255
    for (let k = 0; k < 3; k++) data[i * 4 + k] = bytes[i * 4 + k] * scale
    data[i * 4 + 3] = 1
  }
  return { width, height, data }
}

/** Turns the photographed sky so its sun stands at our bearing, and takes the sun itself out of the soft light. */
async function loadSky(from: string) {
  const { width, height, data } = await readLight(from)
  let best = 0, at = 0
  for (let i = 0; i < width * height; i++) {
    const v = data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]
    if (v > best) { best = v; at = i }
  }
  const height01 = 1 - (Math.floor(at / width) + 0.5) / height, up = (height01 - 0.5) * Math.PI
  const a = (SUN_BEARING * Math.PI) / 180
  const sun = new Vector3(Math.sin(a) * Math.cos(up), Math.sin(up), -Math.cos(a) * Math.cos(up))
  // Three reads a panorama column as atan(z, x).
  const column = (Math.atan2(sun.z, sun.x) / (2 * Math.PI) + 0.5) * width
  const shift = Math.round(column - (at % width))
  const turned = new Uint16Array(width * height * 4)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const from = (y * width + x) * 4, to = (y * width + ((x + shift + width) % width)) * 4
      for (let k = 0; k < 4; k++) turned[to + k] = DataUtils.toHalfFloat(Math.min(data[from + k], 12))
    }
  const light = new DataTexture(turned, width, height, RGBAFormat, HalfFloatType)
  light.mapping = EquirectangularReflectionMapping
  light.colorSpace = LinearSRGBColorSpace
  light.minFilter = light.magFilter = LinearFilter
  light.flipY = true
  light.needsUpdate = true
  return { light, sun, turn: shift / width }
}

async function loadBodies(phone: boolean) {
  const [people, motion, more] = await Promise.all(['people/people', 'people/motion', ...(phone ? [] : ['fine/people-more'])].map(async (name) => {
    const response = await fetch(`./${name}.json`)
    if (!response.ok) throw new Error(`${name}.json: ${response.status}`)
    return response.json()
  }))
  readPeople(people)
  // More faces, hair and clothes for computers.
  if (more) readPeople(more)
  readMotion(motion)
}

export async function loadAssets(progress: (done: number) => void) {
  const phone = matchMedia('(pointer: coarse)').matches
  // Phones get their own, smaller pictures: a quarter of the download, and no larger than they can show.
  const from = phone ? './looks/phone' : './looks', type = phone ? 'webp' : 'jpg'
  const pictures = new TextureLoader()
  const [scans, sky, dome, aerial, people] = await Promise.all([
    loadSurfaces(phone ? 512 : 1024, (name) => `${from}/${name}.${type}`, progress), loadSky(from), pictures.loadAsync(`${from}/sky.${type}`), pictures.loadAsync(`${from}/aerial.${type}`),
    pictures.loadAsync(phone ? './people/people-phone.webp' : './fine/people.webp'), loadBodies(phone),
  ])
  people.colorSpace = SRGBColorSpace
  people.flipY = false
  people.anisotropy = phone ? 2 : 8
  dome.colorSpace = aerial.colorSpace = SRGBColorSpace
  dome.wrapS = RepeatWrapping
  dome.wrapT = ClampToEdgeWrapping
  dome.generateMipmaps = false
  dome.minFilter = LinearFilter
  aerial.anisotropy = 8
  return { surfaces: { ...scans, people }, sky, dome, aerial, phone }
}

export type Assets = Awaited<ReturnType<typeof loadAssets>>
