import { BufferAttribute, BufferGeometry, Vector3 } from 'three'
import type { MountainFile } from '../shared/format'
import { hex } from './mesher'
import type { Rgb } from './mesher'

const ROCK = hex(0x8f8880), DARK_ROCK = hex(0x77706a), FYNBOS = hex(0x65704f), DRY = hex(0x84825a), PINE = hex(0x4d6046), TOWN = hex(0xb9b1a0)

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** Table Mountain, Devil's Peak, Lion's Head and Signal Hill: sandstone where steep, fynbos where not. */
export function buildMountain({ v, f }: MountainFile) {
  const pos = new Float32Array(f.length * 3), col = new Float32Array(f.length * 3)
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3()
  for (let i = 0; i < f.length; i += 3) {
    a.fromArray(v, f[i] * 3); b.fromArray(v, f[i + 1] * 3); c.fromArray(v, f[i + 2] * 3)
    n.copy(b).sub(a).cross(c.clone().sub(a)).normalize()
    if (n.y < 0) { [b.x, b.y, b.z, c.x, c.y, c.z] = [c.x, c.y, c.z, b.x, b.y, b.z]; n.negate() }
    const y = (a.y + b.y + c.y) / 3, jitter = (((f[i] * 73 + f[i + 1] * 31) % 17) / 17 - 0.5) * 0.12
    const steep = Math.min(1, Math.max(0, ((y > 480 ? 0.93 : 0.84) - n.y) / 0.2))
    const plants = y < 90 ? TOWN : y < 330 ? mix(PINE, DRY, Math.min(1, Math.max(0, (y - 120) / 160 + jitter * 3))) : FYNBOS
    const colour = mix(plants, y > 550 && n.y < 0.6 ? ROCK : DARK_ROCK, y < 90 ? 0 : steep)
    for (const [k, p] of [a, b, c].entries()) {
      p.toArray(pos, (i + k) * 3)
      for (let j = 0; j < 3; j++) col[(i + k) * 3 + j] = colour[j] * (1 + jitter)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('color', new BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

/** Points along the front rim of the plateau, where the tablecloth cloud pours over. */
export function plateauRim({ v }: MountainFile) {
  const rim: Vector3[] = []
  for (let x = -2100; x <= 800; x += 90) {
    let best: Vector3 | null = null
    for (let i = 0; i < v.length; i += 3)
      if (Math.abs(v[i] - x) < 70 && v[i + 1] > 960 && v[i + 2] > 3000 && (!best || v[i + 2] < best.z)) best = new Vector3(v[i], v[i + 1], v[i + 2])
    if (best) rim.push(best)
  }
  return rim
}
