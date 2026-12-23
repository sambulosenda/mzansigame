import { expect, it } from 'vitest'
import { lightAt } from '../src/city/daylight'

const NOON = 0.9
it('keeps the afternoon exactly as the street was designed', () => {
  expect(lightAt(15 * 60, NOON)).toMatchObject({ bearing: -42, height: NOON, power: 4.6, soft: 0.95, exposure: 1.25, lamps: 0, sky: [1, 1, 1], moon: false })
})
it('never jumps from one minute to the next', () => {
  for (let m = 0; m < 1440; m++) {
    const a = lightAt(m, NOON), b = lightAt((m + 1) % 1440, NOON)
    for (const k of ['soft', 'exposure', 'lamps'] as const) expect(Math.abs(a[k] - b[k])).toBeLessThan(0.05)
    // At most 3% of full sun a minute, which is one real second.
    expect(Math.abs(a.power - b.power)).toBeLessThan(4.6 * 0.03)
    a.sky.forEach((v, i) => expect(Math.abs(v - b.sky[i])).toBeLessThan(0.03))
    // The sun and moon swap places only while neither gives light.
    if (a.moon !== b.moon) expect(Math.min(a.power, b.power)).toBeLessThan(0.1)
  }
})
it('lights the lamps at night only', () => {
  for (const h of [8, 12, 17]) expect(lightAt(h * 60, NOON).lamps).toBe(0)
  for (const h of [0, 3, 21, 23]) expect(lightAt(h * 60, NOON).lamps).toBe(1)
})
