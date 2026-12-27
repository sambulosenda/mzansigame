/** The hatchback and sedan made from real models by `pipeline/cars.py`. Until they arrive, or if they don't, `cars.ts` and `far.ts` draw their own. */
import type { BufferGeometry } from 'three'
import { arch, axlesOf, wheel } from '../city/loft'
import type { CarShape } from '../city/loft'
import { Mesher, hex } from '../city/mesher'
import type { Rgb } from '../city/mesher'
import { LAYER } from '../city/surfaces'
import { fineCar } from './cars'
import { farCar, farWheels } from './far'

/** Metres one step of a stored position stands for, as in the pipeline. */
const STEP = 1 / 10000
/** What parts are made of, in the pipeline's order: paint, glass, trim, grille, chrome, lights, red lamps, number plates. White paint takes each car's own colour. */
const KINDS: { colour: Rgb; layer: number }[] = [
  { colour: [1, 1, 1], layer: LAYER.gloss }, { colour: hex(0x0b0f12), layer: LAYER.carGlass }, { colour: hex(0x15171a), layer: LAYER.gloss }, { colour: hex(0x08090a), layer: LAYER.plain },
  { colour: hex(0xc3c7ca), layer: LAYER.metal }, { colour: hex(0x9aa2a8), layer: LAYER.gloss }, { colour: hex(0x9a0d10), layer: LAYER.gloss }, { colour: hex(0xecebe2), layer: LAYER.plain },
]

type File = { items: Record<string, { count: number; corners: number; from: number }>; data: string }
let file: { items: File['items']; data: ArrayBuffer } | null = null

export const read = ({ items, data }: File) => { file = { items, data: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer } }
export async function loadCars() {
  const res = await fetch('./fine/cars.json')
  if (!res.ok) throw new Error(`Could not load the cars (${res.status})`)
  read(await res.json() as File)
}

/** One stored car, with its wheels unless it is moving, when they are drawn apart so they can turn. */
function model(shape: CarShape, far: boolean, moving: boolean): BufferGeometry | null {
  const it = file?.items[`${shape}-${far ? 1 : 0}`]
  if (!file || !it) return null
  const { count, corners, from } = it, at = new Int16Array(file.data, from, count * 3), index = new Uint16Array(file.data, from + count * 6, corners), facing = new Int8Array(file.data, from + count * 6 + corners * 2, count * 3), kind = new Uint8Array(file.data, from + count * 9 + corners * 2, count)
  const m = new Mesher(), { front, back, out, r } = axlesOf(shape)
  if (far) farWheels(m, shape, moving)
  else for (const x of [front, back]) for (const k of [-1, 1]) { arch(m, x, out * k, r); if (!moving) wheel(m, x, out * k, r) }
  for (let i = 0; i < count; i++) {
    const { colour, layer } = KINDS[kind[i]], glass = layer === LAYER.carGlass
    // Glass says how far up the seats behind it are, and whether someone drives.
    m.vertex([at[i * 3] * STEP, at[i * 3 + 1] * STEP, at[i * 3 + 2] * STEP], [facing[i * 3] / 127, facing[i * 3 + 1] / 127, facing[i * 3 + 2] / 127], colour, 0, glass && moving ? 1 : 0, layer)
  }
  const first = m.pos.length / 3 - count
  for (let i = 0; i < corners; i += 3) m.tri(first + index[i], first + index[i + 1], first + index[i + 2])
  return m.build()
}

export const car = (shape: CarShape, moving: boolean) => model(shape, false, moving) ?? fineCar(shape, moving)
export const distantCar = (shape: CarShape, moving: boolean) => model(shape, true, moving) ?? farCar(shape, moving)
