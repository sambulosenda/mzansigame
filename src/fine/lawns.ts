import type { BufferGeometry } from 'three'
import { seeded } from '../city/buildings'

export type Tuft = { x: number; y: number; z: number; turn: number; size: number; colour: [number, number, number] }

/** Side of the squares that remember which pieces of lawn cross them, in metres. */
const WIDE = 8

/**
 * Finds the lawns among the ground's pieces. The result gives the tufts on any square metre, the same ones every time.
 * `tone` is the lawn picture's own average colour, so blades match the ground they stand on.
 */
export function lawnsOf(ground: BufferGeometry[], layer: number, tone: readonly [number, number, number], thick: number) {
  type Piece = { p: number[]; colour: [number, number, number] }
  const squares = new Map<string, Piece[]>(), known = new Map<string, Tuft[]>()
  for (const g of ground) {
    const pos = g.attributes.position.array, col = g.attributes.color?.array, id = g.attributes.layer?.array, index = g.index?.array
    if (!col || !id || !index) continue
    for (let i = 0; i < index.length; i += 3) {
      if (id[index[i]] !== layer) continue
      const p = [0, 1, 2].flatMap((k) => { const v = index[i + k] * 3; return [pos[v], pos[v + 1], pos[v + 2]] }), v = index[i] * 3
      const piece: Piece = { p, colour: [0, 1, 2].map((k) => (col[v + k] / 255) ** 2 * tone[k]) as [number, number, number] }
      const low = (k: number) => Math.floor(Math.min(p[k], p[k + 3], p[k + 6]) / WIDE), high = (k: number) => Math.floor(Math.max(p[k], p[k + 3], p[k + 6]) / WIDE)
      for (let x = low(0); x <= high(0); x++) for (let z = low(2); z <= high(2); z++) {
        const key = `${x},${z}`, had = squares.get(key)
        if (had) had.push(piece)
        else squares.set(key, [piece])
      }
    }
  }
  const NONE: Tuft[] = []
  return (cx: number, cz: number): Tuft[] => {
    const pieces = squares.get(`${Math.floor(cx / WIDE)},${Math.floor(cz / WIDE)}`)
    if (!pieces) return NONE
    const key = `${cx},${cz}`, had = known.get(key)
    if (had) return had
    if (known.size > 6000) known.clear()
    const r = seeded(cx, cz), out: Tuft[] = []
    for (let n = 0; n < thick; n++) {
      const x = cx + r(), z = cz + r(), turn = r() * 6.28, size = 0.75 + r() * 0.6, shade = 0.8 + r() * 0.4, dry = r()
      for (const { p, colour } of pieces) {
        const d = (p[5] - p[8]) * (p[0] - p[6]) + (p[6] - p[3]) * (p[2] - p[8])
        if (!d) continue
        const a = ((p[5] - p[8]) * (x - p[6]) + (p[6] - p[3]) * (z - p[8])) / d, b = ((p[8] - p[2]) * (x - p[6]) + (p[0] - p[6]) * (z - p[8])) / d, c = 1 - a - b
        if (a < 0 || b < 0 || c < 0) continue
        // One blade in eight has dried in the wind.
        const [red, green, blue] = colour, straw = dry > 0.88 ? 1.6 : 1
        out.push({ x, y: a * p[1] + b * p[4] + c * p[7], z, turn, size, colour: [red * shade * straw, green * shade, blue * shade] })
        break
      }
    }
    known.set(key, out)
    return out
  }
}
