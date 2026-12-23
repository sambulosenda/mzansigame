/** Everything photographic the street needs: surfaces, sky and the satellite picture. */
import {
  ClampToEdgeWrapping, DataTexture, DataUtils, EquirectangularReflectionMapping, FloatType, HalfFloatType, LinearFilter, LinearSRGBColorSpace,
  RGBAFormat, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector3,
} from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { loadSurfaces } from './surfaces'

/** Compass bearing of the sun: north-west, so the mountain's city face and one side of Long Street are lit. */
const SUN_BEARING = 318

/** Turns the photographed sky so its sun stands at our bearing, and takes the sun itself out of the soft light. */
async function loadSky() {
  const raw = await new HDRLoader().setDataType(FloatType).loadAsync('./looks/sky.hdr')
  const { width, height, data } = raw.image as { width: number; height: number; data: Float32Array }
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
  raw.dispose()
  const light = new DataTexture(turned, width, height, RGBAFormat, HalfFloatType)
  light.mapping = EquirectangularReflectionMapping
  light.colorSpace = LinearSRGBColorSpace
  light.minFilter = light.magFilter = LinearFilter
  light.flipY = true
  light.needsUpdate = true
  return { light, sun, turn: shift / width }
}

export async function loadAssets(progress: (done: number) => void) {
  const phone = matchMedia('(pointer: coarse)').matches
  const pictures = new TextureLoader()
  const [surfaces, sky, dome, aerial] = await Promise.all([
    loadSurfaces(phone ? 512 : 1024, progress), loadSky(), pictures.loadAsync('./looks/sky.jpg'), pictures.loadAsync('./looks/aerial.jpg'),
  ])
  dome.colorSpace = aerial.colorSpace = SRGBColorSpace
  dome.wrapS = RepeatWrapping
  dome.wrapT = ClampToEdgeWrapping
  dome.generateMipmaps = false
  dome.minFilter = LinearFilter
  aerial.anisotropy = 8
  return { surfaces, sky, dome, aerial, phone }
}

export type Assets = Awaited<ReturnType<typeof loadAssets>>
