import type { GroundFile } from '../shared/format'

/** Height of the ground mesh, exactly as drawn: each cell is two flat triangles. */
export function createGround(file: GroundFile) {
  const { x: x0, z: z0, step, cols, rows } = file
  const y = Float32Array.from(file.y, (v) => v / 10)
  const heightAt = (x: number, z: number) => {
    const u = Math.min(cols - 1.001, Math.max(0, (x - x0) / step)), v = Math.min(rows - 1.001, Math.max(0, (z - z0) / step))
    const c = Math.floor(u), r = Math.floor(v), fu = u - c, fv = v - r
    const a = y[r * cols + c], b = y[r * cols + c + 1], d = y[(r + 1) * cols + c], e = y[(r + 1) * cols + c + 1]
    return fu + fv <= 1 ? a + (b - a) * fu + (d - a) * fv : e + (d - e) * (1 - fu) + (b - e) * (1 - fv)
  }
  return { x0, z0, step, cols, rows, y, heightAt, x1: x0 + (cols - 1) * step, z1: z0 + (rows - 1) * step }
}

export type Ground = ReturnType<typeof createGround>
