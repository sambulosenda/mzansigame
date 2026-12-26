import { expect, it } from 'vitest'
import { ShaderChunk } from 'three'
import { extra, finish } from '../src/city/finish'
import { carGeometry, farCar } from '../src/city/loft'
import { mountainFor } from '../src/fine/cliffs'
import { fineCar } from '../src/fine/cars'
import { prepare } from '../src/phone'

it('gives phones the new cars and shader code of their own, and never the heavy parts', () => {
  const lights = ShaderChunk.lights_fragment_begin
  prepare()
  expect(finish.parts).toBeNull()
  expect(extra()).toBe(finish.phone)
  expect(carGeometry('sedan').index!.count).toBe(fineCar('sedan', false).index!.count)
  expect(farCar('sedan').index!.count).toBeLessThan(1200 * 3)
  const { fragment, person, vertex } = finish.phone!, code = [...Object.values(fragment), ...Object.values(vertex), person.head, person.surface, person.vertex, person.shape].join('\n')
  // Phones have one sun and no light grid, screen copy or height map, so nothing may ask for them.
  for (const missing of ['NUM_DIR_LIGHT_SHADOWS', 'bounceR', 'beforeDepth', 'groundMap', 'boxSize', 'vOver']) expect(code).not.toContain(missing)
  // Asking twice changes the sun's code once.
  const once = ShaderChunk.lights_fragment_begin
  expect(once).not.toBe(lights)
  prepare()
  expect(ShaderChunk.lights_fragment_begin).toBe(once)
})

it("asks for the mountain's shape far less often on phones", () => {
  const made = (['phone', 'computer'] as const).map((kind) => {
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: 'void main() { diffuseColor.rgb = mix(land, stone, cliff); normal = normalize(normal + (viewMatrix * vec4(bump * 1.5, 0.0)).xyz); }' }
    mountainFor(kind)(shader as never, 3)
    return shader.fragmentShader
  })
  expect(made[0]).not.toContain('toSun')
  expect(made[0]).toContain('slopeOf(b, g)')
  expect(made[1]).toContain('toSun')
})
