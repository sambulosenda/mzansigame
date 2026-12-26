/** Real body shapes, faces, hair and clothes, made by `pipeline/people.py`. No browser needed, so tests can read them too. */
import { BufferAttribute, BufferGeometry } from 'three'
import { PART } from './gait'
import type { Rgb } from './mesher'
import { LAYER } from './surfaces'

/** Metres per step of a stored position. */
const STEP = 1 / 16000
type Level = { count: number; position: Int16Array; uv: Uint16Array; index: Uint16Array; normal: Int8Array; /** Part of the body, and how firmly the corner belongs to it out of 127. */ limb: Int8Array }
type People = Map<string, [Level, Level]>

let people: People | null = null

/** `people.json`. `data` is every piece's numbers, one after the other, in base 64. */
export type PeopleFile = { pieces: Record<string, [number, number, number][]>; data: string }

/** Takes in a file, on top of any before it. Bodies can be built once this is done. */
export function readPeople({ pieces, data }: PeopleFile) {
  const { buffer } = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
  const level = ([count, corners, from]: [number, number, number]): Level => {
    let at = from
    const take = (bytes: number) => { at += bytes; return at - bytes }
    return {
      count, position: new Int16Array(buffer, take(count * 6), count * 3), uv: new Uint16Array(buffer, take(count * 4), count * 2), index: new Uint16Array(buffer, take(corners * 2), corners),
      normal: new Int8Array(buffer, take(count * 3), count * 3), limb: new Int8Array(buffer, take(count * 2), count * 2),
    }
  }
  people = new Map([...(people ?? []), ...Object.entries(pieces).map(([name, levels]): [string, [Level, Level]] => [name, [level(levels[0]), level(levels[1])]])])
}

/** One thing on a body: its name in the file, the colour it is dyed, and what it is made of, which is plain skin or leather if left out. */
export type Worn = { piece: string; colour: Rgb; layer?: number; /** Arms under short sleeves, drawn in a little so they don't come through when bent. */ tuck?: boolean; /** Metres it is drawn in at the waist or the shoulders, to stay under a jersey or jacket. */ slim?: number; /** Hair under a hat: everything above the brim lies flat. */ flat?: boolean }
/** Where short sleeves end, and how far an arm is drawn in above that. */
const HEM = 1.25, TUCK = 0.013
/** Where trousers go under what is worn on top, where bare necks begin, and where hats do. */
const WAIST = 0.88, COLLAR = 1.54, BRIM = 1.74

/**
 * One body from the pieces it wears, plus `extra` shapes made here, such as hats. In `extra`, `uv.x` holds the body part.
 * `limb` says which part of the body each corner follows and how firmly, for the shader that moves them.
 */
export function dress(worn: Worn[], extra: BufferGeometry, far = false) {
  if (!people) throw new Error('People are not loaded yet')
  const pieces = people
  const parts = worn.map((w) => {
    const levels = pieces.get(w.piece)
    if (!levels) throw new Error(`No such piece of a person: ${w.piece}`)
    return { ...w, level: levels[far ? 1 : 0] }
  })
  const more = extra.attributes.position.count, count = parts.reduce((n, p) => n + p.level.count, more), corners = parts.reduce((n, p) => n + p.level.index.length, extra.index!.count)
  const position = new Float32Array(count * 3), normal = new Int8Array(count * 3), color = new Uint8Array(count * 3), uv = new Float32Array(count * 2), layer = new Uint8Array(count), limb = new Float32Array(count * 2)
  const index = new (count > 65535 ? Uint32Array : Uint16Array)(corners)
  position.set(extra.attributes.position.array)
  normal.set(extra.attributes.normal.array)
  color.set(extra.attributes.color.array)
  layer.set(extra.attributes.layer.array)
  index.set(extra.index!.array)
  for (let i = 0; i < more; i++) { limb[i * 2] = extra.attributes.uv.getX(i); limb[i * 2 + 1] = limb[i * 2] === PART.body ? 0 : 1 }
  let v = more, k = extra.index!.count
  for (const { level, colour, layer: made = LAYER.person, tuck, slim, flat } of parts) {
    const paint = colour.map((c) => Math.round(Math.min(1, Math.sqrt(c)) * 255))
    normal.set(level.normal, v * 3)
    layer.fill(made, v, v + level.count)
    for (let i = 0; i < level.count; i++) {
      const at = v + i
      for (let c = 0; c < 3; c++) { position[at * 3 + c] = level.position[i * 3 + c] * STEP; color[at * 3 + c] = paint[c] }
      if (tuck && position[at * 3 + 1] > HEM) for (let c = 0; c < 3; c++) position[at * 3 + c] -= (level.normal[i * 3 + c] / 127) * TUCK
      if (slim && position[at * 3 + 1] > WAIST && position[at * 3 + 1] < COLLAR) for (const c of [0, 1, 2]) position[at * 3 + c] -= (level.normal[i * 3 + c] / 127) * slim
      if (flat && position[at * 3 + 1] > BRIM) { position[at * 3] = 0.05 + (position[at * 3] - 0.05) * 0.8; position[at * 3 + 1] = BRIM + (position[at * 3 + 1] - BRIM) * 0.6; position[at * 3 + 2] *= 0.8 }
      uv[at * 2] = level.uv[i * 2] / 65535
      uv[at * 2 + 1] = level.uv[i * 2 + 1] / 65535
      limb[at * 2] = level.limb[i * 2]
      limb[at * 2 + 1] = level.limb[i * 2 + 1] / 127
    }
    for (let i = 0; i < level.index.length; i++) index[k + i] = level.index[i] + v
    v += level.count
    k += level.index.length
  }
  extra.dispose()
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(position, 3))
  g.setAttribute('normal', new BufferAttribute(normal, 3, true))
  g.setAttribute('color', new BufferAttribute(color, 3, true))
  g.setAttribute('uv', new BufferAttribute(uv, 2))
  g.setAttribute('layer', new BufferAttribute(layer, 1))
  g.setAttribute('limb', new BufferAttribute(limb, 2))
  g.setIndex(new BufferAttribute(index, 1))
  g.computeBoundingSphere()
  return g
}
