import { BufferAttribute, BufferGeometry } from 'three'
import { expect, test } from 'vitest'
import { LAYER } from '../src/city/surfaces'
import { lawnsOf } from '../src/fine/lawns'

/** A sloping triangle of ground covering half of a ten metre square. */
function ground(layer: number) {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 10, 10, 3, 0]), 3))
  g.setAttribute('color', new BufferAttribute(new Uint8Array(9).fill(255), 3))
  g.setAttribute('layer', new BufferAttribute(new Uint8Array(3).fill(layer), 1))
  g.setIndex([0, 1, 2])
  return g
}
const all = (tufts: ReturnType<typeof lawnsOf>) => Array.from({ length: 144 }, (_, i) => tufts(Math.floor(i / 12) - 1, (i % 12) - 1)).flat()

test('grass grows only on lawns', () => {
  expect(all(lawnsOf([ground(LAYER.slabs)], LAYER.grass, [0.2, 0.3, 0.1], 20))).toHaveLength(0)
  const tufts = all(lawnsOf([ground(LAYER.grass)], LAYER.grass, [0.2, 0.3, 0.1], 20))
  // Fifty square metres of lawn.
  expect(tufts.length).toBeGreaterThan(850)
  expect(tufts.length).toBeLessThan(1150)
  for (const t of tufts) {
    expect(t.x >= 0 && t.z >= 0 && t.x + t.z <= 10).toBe(true)
    expect(t.y).toBeCloseTo(1 + t.x * 0.2, 5)
  }
})

test('grass stands in the same places when the player comes back', () => {
  const one = lawnsOf([ground(LAYER.grass)], LAYER.grass, [0.2, 0.3, 0.1], 20), two = lawnsOf([ground(LAYER.grass)], LAYER.grass, [0.2, 0.3, 0.1], 20)
  expect(one(2, 3)).toEqual(two(2, 3))
})
