import { BufferAttribute, BufferGeometry } from 'three'

/**
 * A lighter copy of a shape for when it is far away: corners closer together than `cell` metres become one.
 * Corners stay apart when they differ in colour, surface or body part, so paint and limbs survive.
 */
export function coarse(from: BufferGeometry, cell: number) {
  const { position: p, normal: n, color: c, uv, layer } = from.attributes, index = from.index!
  const known = new Map<string, number>(), of = new Uint32Array(p.count), at: number[] = [], facing: number[] = [], first: number[] = [], many: number[] = []
  for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v / cell)).join()
      + '|' + [c.getX(i), c.getY(i), c.getZ(i)].map((v) => Math.round(v * 24)).join() + '|' + layer.getX(i) + '|' + Math.round(uv.getX(i))
    let k = known.get(key)
    if (k === undefined) { k = first.length; known.set(key, k); first.push(i); many.push(0); at.push(0, 0, 0); facing.push(0, 0, 0) }
    of[i] = k
    many[k]++
    at[k * 3] += p.getX(i); at[k * 3 + 1] += p.getY(i); at[k * 3 + 2] += p.getZ(i)
    facing[k * 3] += n.getX(i); facing[k * 3 + 1] += n.getY(i); facing[k * 3 + 2] += n.getZ(i)
  }
  const faces: number[] = [], seen = new Set<string>()
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, d] = [of[index.getX(i)], of[index.getX(i + 1)], of[index.getX(i + 2)]]
    if (a === b || b === d || a === d) continue
    const key = [a, b, d].sort((x, y) => x - y).join()
    if (seen.has(key)) continue
    seen.add(key)
    faces.push(a, b, d)
  }
  const g = new BufferGeometry(), take = <T extends Uint8Array | Float32Array>(made: T, get: (i: number, k: number) => number, size: number) => { first.forEach((i, v) => { for (let k = 0; k < size; k++) made[v * size + k] = get(i, k) }); return made }
  g.setAttribute('position', new BufferAttribute(new Float32Array(at.map((v, i) => v / many[Math.floor(i / 3)])), 3))
  g.setAttribute('normal', new BufferAttribute(new Int8Array(facing.map((v, i) => { const k = i - (i % 3); return Math.round((v / (Math.hypot(facing[k], facing[k + 1], facing[k + 2]) || 1)) * 127) })), 3, true))
  g.setAttribute('color', new BufferAttribute(take(new Uint8Array(first.length * 3), (i, k) => Math.round(c.getComponent(i, k) * 255), 3), 3, true))
  g.setAttribute('uv', new BufferAttribute(take(new Float32Array(first.length * 2), (i, k) => uv.getComponent(i, k), 2), 2))
  g.setAttribute('layer', new BufferAttribute(take(new Uint8Array(first.length), (i) => layer.getX(i), 1), 1))
  g.setIndex(faces)
  g.computeBoundingSphere()
  return g
}
