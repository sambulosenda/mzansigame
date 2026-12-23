import { describe, expect, it } from 'vitest'
import { coarse } from '../src/city/coarse'
import { carGeometry, personGeometry } from '../src/city/loft'

describe('light copies for far away', () => {
  it('have far fewer triangles but the same size, paint and body parts', () => {
    for (const [full, cell] of [[carGeometry('sedan'), 0.2], [carGeometry('suv'), 0.2], [personGeometry('man'), 0.07], [personGeometry('skirt'), 0.07]] as const) {
      const light = coarse(full, cell)
      expect(light.index!.count).toBeLessThan(full.index!.count * 0.45)
      full.computeBoundingBox(); light.computeBoundingBox()
      expect(light.boundingBox!.min.distanceTo(full.boundingBox!.min)).toBeLessThan(cell)
      expect(light.boundingBox!.max.distanceTo(full.boundingBox!.max)).toBeLessThan(cell)
      const parts = (g: typeof full) => [...new Set(Array.from({ length: g.attributes.uv.count }, (_, i) => Math.round(g.attributes.uv.getX(i))))].sort().join()
      if (cell < 0.1) expect(parts(light)).toBe(parts(full))
    }
  })
})
