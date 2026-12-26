import { describe, expect, it } from 'vitest'
import { createPace, sharpest } from '../src/pace'
import type { Load } from '../src/pace'

const FULL: Load = { sharp: 1.42, tier: 3, fine: true }
/** Plays for so many seconds on a computer that takes `cost` milliseconds a picture. */
const play = (pace: ReturnType<typeof createPace>, seconds: number, cost: (l: Load, at: number) => number) => {
  const changes: Load[] = []
  for (let t = 0; t < seconds * 1000;) { const ms = cost(pace.now, t); t += ms; const next = pace.add(ms); if (next) changes.push(next) }
  return changes
}

describe('keeping the game moving', () => {
  it('draws a big sharp screen with far fewer dots, and leaves ordinary screens and phones alone', () => {
    const mac = sharpest({ wide: 1512, high: 860, dots: 2, phone: false }, true)
    expect(mac).toBeGreaterThan(1.3)
    expect(1512 * 860 * mac ** 2).toBeLessThan(2.7e6)
    expect(sharpest({ wide: 1440, high: 800, dots: 1, phone: false }, true)).toBe(1)
    expect(sharpest({ wide: 2560, high: 1440, dots: 2, phone: false }, true)).toBe(1)
    expect(sharpest({ wide: 390, high: 844, dots: 3, phone: true }, false)).toBe(1.5)
  })
  it('changes nothing on a computer that keeps up, whatever stutters or hidden tabs come along', () => {
    let n = 0
    expect(play(createPace(FULL), 120, () => (++n % 40 === 0 ? 90 : n % 900 === 0 ? 5000 : 16.7))).toEqual([])
  })
  it('gets a slow computer moving within ten seconds, sharpness first', () => {
    const pace = createPace(FULL), cost = (l: Load) => Math.max(16.7, (l.fine ? 24 : 9) * l.sharp ** 2 * (l.tier > 1 ? 1.1 : 1)), changes = play(pace, 10, cost)
    expect(changes[0].tier).toBe(3)
    expect(changes[0].sharp).toBeLessThan(FULL.sharp)
    expect(cost(pace.now)).toBeLessThan(21)
    expect(pace.now.fine).toBe(true)
    expect(play(pace, 60, cost)).toEqual([])
  })
  it('drops the look only when nothing else is enough', () => {
    const pace = createPace(FULL), cost = (l: Load) => Math.max(16.7, (l.fine ? 60 : 12) * l.sharp ** 2)
    play(pace, 40, cost)
    expect(pace.now.fine).toBe(false)
    expect(cost(pace.now)).toBeLessThan(21)
  })
  it('keeps the look on a computer that manages thirty-five pictures a second with it', () => {
    const pace = createPace(FULL)
    play(pace, 60, (l) => (l.fine ? 34 : 12) * Math.max(0.81, l.sharp ** 2))
    expect(pace.now.fine).toBe(true)
  })
  it('gives everything back when a battery saver holds the speed down', () => {
    const pace = createPace(FULL)
    play(pace, 30, () => 33.3)
    expect(pace.now).toEqual(FULL)
    expect(play(pace, 120, () => 33.3)).toEqual([])
  })
  it('never goes below the least a picture needs', () => {
    const pace = createPace(FULL)
    play(pace, 200, (l) => 400 * l.sharp ** 2)
    expect(pace.now.sharp).toBeGreaterThanOrEqual(0.75)
  })
})
