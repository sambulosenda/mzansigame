/**
 * Turns the street around the player into a block of small cells, each with a colour and how much light it stops.
 * Light is bounced around in this rough copy, because following it through the real shapes would be far too slow.
 */
import { Matrix4, Vector3 } from 'three'
import type { BufferGeometry } from 'three'
import { LAYER } from '../city/surfaces'
import type { Pt } from '../shared/geometry'

/** Cells along the street, upwards and across, and the size of one in metres. */
export const NX = 160, NY = 36, NZ = 128, CELL = 1.2
/** What the fourth number of a cell is when it is a shop window. It stops light like any wall. */
export const SHOP = 254
/** Rows of cells below the road. */
const BELOW = 2

export type Frame = { centre: Pt; matrix: Matrix4; inverse: Matrix4 }

/** World to cells. The block is turned to lie along the street and leans with its slope, so walls and road line up with cells. */
export function frameAt(centre: Pt, along: Pt, heightAt: (x: number, z: number) => number): Frame {
  const [ux, uz] = along, far = 40
  const up = (heightAt(centre[0] + ux * far, centre[1] + uz * far) - heightAt(centre[0] - ux * far, centre[1] - uz * far)) / (far * 2)
  const side = (heightAt(centre[0] - uz * far, centre[1] + ux * far) - heightAt(centre[0] + uz * far, centre[1] - ux * far)) / (far * 2)
  const s = 1 / CELL, [gx, gz] = [up * ux - side * uz, up * uz + side * ux], y0 = heightAt(...centre)
  const matrix = new Matrix4().set(
    ux * s, 0, uz * s, NX / 2 - (ux * centre[0] + uz * centre[1]) * s,
    -gx * s, s, -gz * s, BELOW - (y0 - gx * centre[0] - gz * centre[1]) * s,
    -uz * s, 0, ux * s, NZ / 2 - (-uz * centre[0] + ux * centre[1]) * s,
    0, 0, 0, 1,
  )
  return { centre, matrix, inverse: matrix.clone().invert() }
}

/** Colour and brightness a surface gives back, by layer: average of its picture, or a share of the paint for drawn ones. */
export type Tones = (layer: number) => readonly [number, number, number]

export class Voxels {
  /** Red, green, blue and area gathered in each cell. */
  private sum = new Float32Array(NX * NY * NZ * 4)
  /** How much of that is shop window, which lights the pavement in front of it. */
  private shops = new Float32Array(NX * NY * NZ)
  readonly data = new Uint8Array(NX * NY * NZ * 4)

  clear() { this.sum.fill(0); this.shops.fill(0) }

  /** Adds every triangle of a shape that reaches into the block. `share` is how much of the area is solid, for railings and leaves. `from` and `to` pick out some of its triangles, to spread the work over several pictures. */
  add(g: BufferGeometry, frame: Frame, tones: Tones, share = 1, from = 0, to = Infinity) {
    const e = frame.matrix.elements, { sum, shops } = this
    const pos = g.attributes.position.array, col = g.attributes.color.array, nor = g.attributes.normal.array, layer = g.attributes.layer?.array, index = g.index!.array
    const unit = nor instanceof Int8Array ? 1 / 127 : 1, step = 0.7
    const p = new Float64Array(9)
    for (let i = from * 3, end = Math.min(index.length, to * 3); i < end; i += 3) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, z0 = 1e9, z1 = -1e9
      for (let k = 0; k < 3; k++) {
        const v = index[i + k] * 3, x = pos[v], y = pos[v + 1], z = pos[v + 2]
        const a = e[0] * x + e[8] * z + e[12], b = e[1] * x + e[5] * y + e[9] * z + e[13], c = e[2] * x + e[10] * z + e[14]
        p[k * 3] = a; p[k * 3 + 1] = b; p[k * 3 + 2] = c
        if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (c < z0) z0 = c; if (c > z1) z1 = c
      }
      if (x1 < 0 || z1 < 0 || x0 >= NX || z0 >= NZ || y0 >= NY) continue
      // Longest side first, then rows of samples climbing towards the far corner.
      const d = (a: number, b: number) => Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2])
      const ab = d(0, 3), bc = d(3, 6), ca = d(6, 0)
      const [A, B, C, long] = ab >= bc && ab >= ca ? [0, 3, 6, ab] : bc >= ca ? [3, 6, 0, bc] : [6, 0, 3, ca]
      const ux = p[B] - p[A], uy = p[B + 1] - p[A + 1], uz = p[B + 2] - p[A + 2], vx = p[C] - p[A], vy = p[C + 1] - p[A + 1], vz = p[C + 2] - p[A + 2]
      const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
      if (area < 1e-5) continue
      const n1 = Math.min(400, Math.ceil(long / step)), n2 = Math.min(400, Math.ceil((area * 2) / long / step))
      const v0 = index[i] * 3, id = layer ? layer[index[i]] : -1, tone = tones(id), shop = id === LAYER.shopGlass || id === LAYER.shopRow
      const r = (col[v0] / 255) ** 2 * tone[0], gg = (col[v0 + 1] / 255) ** 2 * tone[1], bl = (col[v0 + 2] / 255) ** 2 * tone[2]
      // Stands a wall a little way back into its building, so the air in front of it stays clear.
      const nx = nor[v0] * unit, nz = nor[v0 + 2] * unit, ox = -(e[0] * nx + e[8] * nz) * 0.4 * CELL, oz = -(e[2] * nx + e[10] * nz) * 0.4 * CELL, oy = -nor[v0 + 1] * unit * 0.3
      for (let m = 0; m < n2; m++) {
        const t = (m + 0.5) / n2, w = ((1 - t) * 2 * area * share) / (n1 * n2)
        for (let n = 0; n < n1; n++) {
          const s = ((n + 0.5) / n1) * (1 - t)
          const x = Math.floor(p[A] + ux * s + vx * t + ox), y = Math.floor(p[A + 1] + uy * s + vy * t + oy), z = Math.floor(p[A + 2] + uz * s + vz * t + oz)
          if (x < 0 || y < 0 || z < 0 || x >= NX || y >= NY || z >= NZ) continue
          const o = (z * NY * NX + y * NX + x) * 4
          sum[o] += r * w; sum[o + 1] += gg * w; sum[o + 2] += bl * w; sum[o + 3] += w
          if (shop) shops[o / 4] += w
        }
      }
    }
  }

  /** Works out the finished cells. Inside buildings and under the ground everything is solid, so light can't leak through cracks. `from` and `to` are the rows across to do now. */
  finish(frame: Frame, roofAt: (x: number, z: number) => number, heightAt: (x: number, z: number) => number, from = 0, to = NZ) {
    const { sum, shops, data } = this, at = new Vector3()
    for (let z = from; z < to; z++)
      for (let x = 0; x < NX; x++) {
        at.set(x + 0.5, 0, z + 0.5).applyMatrix4(frame.inverse)
        const roof = roofAt(at.x, at.z), ground = heightAt(at.x, at.z), base = at.y
        for (let y = 0; y < NY; y++) {
          const o = (z * NY * NX + y * NX + x) * 4, w = sum[o + 3], up = base + (y + 0.5) * CELL
          if (w > 0) for (let k = 0; k < 3; k++) data[o + k] = Math.min(255, Math.sqrt(sum[o + k] / w) * 255)
          else data[o] = data[o + 1] = data[o + 2] = up < ground ? 110 : 90
          const solid = up < ground || up < roof - CELL * 0.4 ? 255 : Math.min(255, Math.min(1, w * 1.1) * 255)
          data[o + 3] = shops[o / 4] > w * 0.3 && w > 0.2 ? SHOP : solid === SHOP ? SHOP - 1 : solid
        }
      }
    return data
  }
}
