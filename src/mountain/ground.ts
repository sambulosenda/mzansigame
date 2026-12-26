import { BufferAttribute, BufferGeometry } from 'three'
import type { Ground } from '../city/ground'
import type { Surfaces } from '../city/surfaces'
import { PAVEMENT } from '../city/streets'
import { PICTURES } from '../shared/mountain'
import type { Pt } from '../shared/geometry'
import type { Pictures, Top } from './load'
import { closeUp, groundMask } from './stone'
import { gapTo } from './top'
import { nearMaterial } from './view'

/** The slope between the two stations and the top, as people walk on it. Its edges hang down, so no gap shows where it meets the hills around it. */
export function groundGeometry(ground: Ground, road: Pt[]) {
  const { x0, z0, step, cols, rows, y } = ground, b = PICTURES.near, wide = cols + 2, high = rows + 2, n = wide * high
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), index: number[] = []
  const at = (c: number, r: number) => y[Math.min(rows - 1, Math.max(0, r)) * cols + Math.min(cols - 1, Math.max(0, c))]
  for (let r = 0; r < high; r++) for (let c = 0; c < wide; c++) {
    const i = r * wide + c, gc = Math.min(cols - 1, Math.max(0, c - 1)), gr = Math.min(rows - 1, Math.max(0, r - 1)), skirt = gc !== c - 1 || gr !== r - 1, x = x0 + gc * step, z = z0 + gr * step
    // People stand a kerb's height above the map, except on the road.
    pos.set([x, at(gc, gr) + (z < 2900 && gapTo([x, z], road) < 9 ? -0.05 : PAVEMENT - 0.02) - (skirt ? 26 : 0), z], i * 3)
    const nx = (at(gc - 1, gr) - at(gc + 1, gr)) / (2 * step), nz = (at(gc, gr - 1) - at(gc, gr + 1)) / (2 * step), len = Math.hypot(nx, 1, nz)
    nor.set([nx / len, 1 / len, nz / len], i * 3)
    uv.set([(x - b.x0) / (b.x1 - b.x0), (z - b.z0) / (b.z1 - b.z0)], i * 2)
  }
  for (let r = 0; r + 1 < high; r++) for (let c = 0; c + 1 < wide; c++) { const a = r * wide + c; index.push(a, a + wide, a + 1, a + 1, a + wide, a + wide + 1) }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 3)); g.setAttribute('uv', new BufferAttribute(uv, 2))
  g.setIndex(index)
  return g
}

export function groundMaterial(pics: Pictures, surfaces: Surfaces, top: Top, phone: boolean) {
  return nearMaterial(pics, surfaces, closeUp(groundMask(top, phone)))
}
