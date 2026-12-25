/** Stacks the photo-scanned surfaces, plus a few painted ones, into two texture arrays. */
import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace } from 'three'
import { LOOKS, LOOK_NAMES, TINT_LEVEL } from '../shared/looks'
import type { Texture } from 'three'
import type { Look, LookName } from '../shared/looks'
import { paintStickers } from './livery'
import { paintPlates } from './plates'

const PAINTED = ['signsA', 'signsB', 'plates', 'stripes', 'mosaic', 'stickers'] as const
type Painted = (typeof PAINTED)[number]
/** Surfaces made in the shader, with no scan behind them. `person` reads the sheet of faces and clothes. `glow` is flat by day and shines after dark. */
const SHADED = { person: 39, plain: 40, gloss: 41, metal: 42, glass: 43, shopGlass: 44, sashRow: 45, officeRow: 46, curtainRow: 47, shopRow: 48, glow: 49 } as const

/** What people are made of. `person` is skin and shoes as pictured. From `cotton` on it is cloth, woven or printed by the shader in `cloth.ts`; the last few let each walker pick their own. */
const BODY = [
  'skin', 'eye', 'hair', 'coils', 'braid',
  'cotton', 'knit', 'denim', 'canvas', 'breton', 'check', 'pinstripe', 'hoops', 'wax', 'shweshwe', 'floral', 'graphic', 'corduroy', 'fleece',
  'anyTee', 'anyShirt', 'anyKnit', 'anyJacket', 'anySkirt', 'anyDoek', 'anyTrousers', 'anyVest',
] as const
/** The first of them. */
export const BODY_FROM = 60

export const LAYER = {
  ...Object.fromEntries([...LOOK_NAMES, ...PAINTED].map((name, i) => [name, i])) as Record<LookName | Painted, number>,
  ...SHADED,
  ...Object.fromEntries(BODY.map((name, i) => [name, BODY_FROM + i])) as Record<(typeof BODY)[number], number>,
}
const COUNT = LOOK_NAMES.length + PAINTED.length

/** Metres to texture repeats, and the brightness correction for tinted scans. */
export const LAYER_SCALE = Array.from({ length: COUNT }, (_, i) => (i < LOOK_NAMES.length ? 1 / LOOKS[LOOK_NAMES[i]].metres : 1))
export const LAYER_GAIN = Array.from({ length: COUNT }, (_, i) => (i < LOOK_NAMES.length && (LOOKS[LOOK_NAMES[i]] as Look).tint ? 1 / TINT_LEVEL : 1))

/** Invented names only. Real brands wait for a signed deal. */
export const SIGNS = [
  'KAAP KOFFIE', 'LANGSTRAAT BOOKS', 'Mama Zola’s', 'THE STOEP', 'Boeta’s Gatsby', 'TAFELBERG VINYL', 'Ubuntu Fabrics', 'BACKPACKERS',
]

function paintSigns(c: CanvasRenderingContext2D, size: number, from: number) {
  const boards = [['#17332b', '#f4e3b2'], ['#8c1f28', '#fff4dc'], ['#1e1b16', '#f2c230'], ['#1d3f72', '#ffffff']]
  const row = size / 4
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (let i = 0; i < 4; i++) {
    const [board, ink] = boards[(i + from / 4) % 4]
    c.fillStyle = board
    c.fillRect(0, i * row, size, row)
    c.strokeStyle = c.fillStyle = ink
    c.lineWidth = size / 170
    c.strokeRect(size * 0.02, (i + 0.09) * row, size * 0.96, row * 0.82)
    let px = row * 0.56
    do c.font = `700 ${px--}px Georgia, "Times New Roman", serif`
    while (c.measureText(SIGNS[from + i]).width > size * 0.88)
    c.fillText(SIGNS[from + i], size / 2, (i + 0.53) * row)
  }
}

/** `people` is the sheet of faces, hair and clothes: only light and dark, coloured by whoever wears it. */
export type Surfaces = { colour: DataArrayTexture; detail: DataArrayTexture; people: Texture }

export async function loadSurfaces(size: number, file: (name: string) => string, progress: (done: number) => void): Promise<Omit<Surfaces, 'people'>> {
  const layer = size * size * 4
  const colour = new Uint8Array(layer * COUNT), detail = new Uint8Array(layer * COUNT)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  // Canvas rows start at the top, texture rows at the bottom.
  c.setTransform(1, 0, 0, -1, 0, size)
  const store = (into: Uint8Array, at: number) => into.set(c.getImageData(0, 0, size, size).data, at * layer)

  let done = 0
  await Promise.all(LOOK_NAMES.flatMap((name, i) => [[colour, name], [detail, `${name}-n`]].map(async ([into, name]) => {
    const res = await fetch(file(name as string))
    if (!res.ok) throw new Error(`Could not load ${name} (${res.status})`)
    const image = await createImageBitmap(await res.blob())
    c.drawImage(image, 0, 0, size, size)
    image.close()
    store(into as Uint8Array, i)
    progress(++done / (LOOK_NAMES.length * 2))
  })))

  for (const [k, name] of PAINTED.entries()) {
    if (name === 'stripes') {
      c.fillStyle = '#fff'
      c.fillRect(0, 0, size, size)
      c.fillStyle = '#e9dfc9'
      for (let x = 0; x < 4; x++) c.fillRect((x * size) / 4, 0, size / 8, size)
    } else if (name === 'mosaic') {
      // A metre of small upright tiles, pale blue and off-white with a scatter of maroon.
      c.fillStyle = '#8f9496'
      c.fillRect(0, 0, size, size)
      const cols = 40, rows = 18, w = size / cols, h = size / rows
      for (let i = 0; i < cols * rows; i++) {
        const dice = (Math.imul(i + 7, 2654435761) >>> 0) / 4294967296
        c.fillStyle = dice < 0.16 ? '#6e2f3c' : dice < 0.55 ? '#a9c3cf' : dice < 0.75 ? '#8fb0c0' : '#d3d6d2'
        c.fillRect((i % cols) * w + w * 0.08, Math.floor(i / cols) * h + h * 0.04, w * 0.84, h * 0.92)
      }
    } else if (name === 'plates') paintPlates(c, size)
    else if (name === 'stickers') paintStickers(c, size)
    else paintSigns(c, size, k * 4)
    store(colour, LOOK_NAMES.length + k)
    c.fillStyle = 'rgb(128,128,150)'
    c.fillRect(0, 0, size, size)
    store(detail, LOOK_NAMES.length + k)
  }

  const array = (data: Uint8Array<ArrayBuffer>, srgb: boolean) => {
    const t = new DataArrayTexture(data, size, size, COUNT)
    t.wrapS = t.wrapT = RepeatWrapping
    t.minFilter = LinearMipmapLinearFilter
    t.magFilter = LinearFilter
    t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace
    t.generateMipmaps = true
    t.anisotropy = 8
    t.needsUpdate = true
    return t
  }
  return { colour: array(colour, true), detail: array(detail, false) }
}
