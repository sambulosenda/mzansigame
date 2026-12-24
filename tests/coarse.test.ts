import { describe, expect, it } from 'vitest'
import { coarse } from '../src/city/coarse'
import { WALKERS, carGeometry, personGeometry } from '../src/city/loft'
import './people'

describe('light copies for far away', () => {
  it('have far fewer triangles but the same size', () => {
    for (const [full, cell] of [[carGeometry('sedan'), 0.2], [carGeometry('suv'), 0.2]] as const) {
      const light = coarse(full, cell)
      expect(light.index!.count).toBeLessThan(full.index!.count * 0.45)
      full.computeBoundingBox(); light.computeBoundingBox()
      expect(light.boundingBox!.min.distanceTo(full.boundingBox!.min)).toBeLessThan(cell)
      expect(light.boundingBox!.max.distanceTo(full.boundingBox!.max)).toBeLessThan(cell)
    }
  })
  it('keep every person recognisable: same size, same limbs, far fewer triangles', () => {
    for (const kind of WALKERS) {
      const full = personGeometry(kind), light = personGeometry(kind, true, undefined, true)
      expect(full.index!.count / 3).toBeLessThan(16000)
      expect(light.index!.count / 3).toBeLessThan(3600)
      full.computeBoundingBox(); light.computeBoundingBox()
      expect(light.boundingBox!.min.distanceTo(full.boundingBox!.min)).toBeLessThan(0.06)
      expect(light.boundingBox!.max.distanceTo(full.boundingBox!.max)).toBeLessThan(0.06)
      const parts = (g: typeof full) => [...new Set(Array.from({ length: g.attributes.limb.count }, (_, i) => g.attributes.limb.getX(i)))].sort().join()
      expect(parts(light)).toBe(parts(full))
    }
  })
})
