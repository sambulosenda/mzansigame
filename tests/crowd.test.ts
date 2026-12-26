import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { finish } from '../src/city/finish'
import { EXTRAS, isMan, personGeometry } from '../src/city/loft'
import { readPeople } from '../src/city/people'
import { LAYER } from '../src/city/surfaces'
import { PERSON } from '../src/fine/shaders'
import './people'

describe('the people only computers show', () => {
  beforeAll(() => { readPeople(JSON.parse(readFileSync('public/fine/people-more.json', 'utf8'))); finish.parts = { person: PERSON } as never })
  afterAll(() => { finish.parts = null })

  it('are whole, person-sized, and light when far away', () => {
    for (const kind of EXTRAS) {
      const full = personGeometry(kind), light = personGeometry(kind, true, undefined, true)
      for (const g of [full, light]) {
        g.computeBoundingBox()
        const { min, max } = g.boundingBox!
        expect([...g.attributes.position.array].every(Number.isFinite)).toBe(true)
        expect(min.y).toBeGreaterThan(-0.02); expect(max.y).toBeGreaterThan(1.7); expect(max.y).toBeLessThan(2)
        expect(max.z - min.z).toBeLessThan(0.75)
      }
      expect(full.index!.count / 3).toBeLessThan(22000)
      expect(light.index!.count / 3).toBeLessThan(4500)
    }
  })

  it('mark where a beard grows on men and on nobody else', () => {
    for (const kind of EXTRAS) {
      const { layer, limb, position } = personGeometry(kind).attributes
      const marks = Array.from({ length: layer.count }, (_, i) => i).filter((i) => layer.getX(i) === LAYER.skin && position.getY(i) > 1.62).map((i) => limb.getY(i) % 1)
      expect(marks.length).toBeGreaterThan(100)
      // The tip of the nose, in metres above the ground.
      for (const m of marks) if (isMan(kind)) { expect(m).toBeGreaterThan(0.62); expect(m).toBeLessThan(0.7) } else expect(m).toBeCloseTo(0, 5)
    }
  })
})
