import { expect, it } from 'vitest'
import { barMusic, gunBetween, hadedas, market, shopMusic } from '../src/sound/day'
import { SOUNDS } from '../src/sound/synth'

const made = Object.entries(SOUNDS).map(([name, make]) => ({ name, wave: make() }))
it('makes every sound clean: no gaps, clipping or lean to one side', () => {
  for (const { name, wave } of made) {
    let top = 0, sum = 0
    for (const v of wave) { top = Math.max(top, Math.abs(v)); sum += v }
    expect(Number.isFinite(sum), name).toBe(true)
    expect(top, name).toBeGreaterThan(0.3)
    expect(top, name).toBeLessThan(1)
    expect(Math.abs(sum / wave.length), name).toBeLessThan(0.03)
  }
})
it('repeats the loops without a click', () => {
  for (const { name, wave } of made) {
    if (!['hum', 'wind', 'steam', 'engine', 'chatter', 'piano', 'goema', 'marimba'].includes(name)) continue
    // The jump at the seam is no bigger than the biggest jump inside the sound.
    let inside = 0
    for (let i = 1; i < wave.length; i++) inside = Math.max(inside, Math.abs(wave[i] - wave[i - 1]))
    expect(Math.abs(wave[0] - wave[wave.length - 1]), name).toBeLessThanOrEqual(inside)
  }
})
it('fires the noon gun once a day, and never on Sunday', () => {
  expect(gunBetween(3, 719.9, 720.1)).toBe(true)
  expect(gunBetween(3, 700, 740)).toBe(true)
  expect(gunBetween(3, 720.1, 720.3)).toBe(false)
  expect(gunBetween(3, 420, 900)).toBe(false)
  expect(gunBetween(7, 719.9, 720.1)).toBe(false)
})
it('gives each hour its own sounds', () => {
  expect(market(12)).toBe(1); expect(market(21)).toBe(0)
  expect(shopMusic(12)).toBe(1); expect(barMusic(12)).toBe(0); expect(barMusic(21)).toBe(1)
  expect(hadedas(7)).toBe(1); expect(hadedas(13)).toBe(0)
})
