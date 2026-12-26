import { expect, it } from 'vitest'
import { leap, newJump, shown, split } from '../src/player/jump'

const able = { able: true, speed: 0, deep: 0, rise: 0 }
/** Jumps once and says how high and how long, and how hard the landing was. */
function hop(more: Partial<typeof able> = {}, dt = 1 / 60) {
  const j = newJump()
  let top = 0, air = 0, hard = 0, wild = 0, was = shown(j)
  j.asked = true
  for (let t = 0; t < 2; t += dt) {
    hard = Math.max(hard, leap(j, dt, { ...able, ...more }))
    top = Math.max(top, j.up)
    if (j.stage === 'air') air += dt
    const now = shown(j)
    if (j.stage) wild = Math.max(wild, Math.abs(now.much - was.much))
    was = now
  }
  return { j, top, air, hard, wild }
}

it('jumps about as high as a person, and lands standing', () => {
  for (const dt of [1 / 144, 1 / 60, 1 / 30]) {
    const { j, top, air, hard } = hop({}, dt)
    expect(top).toBeGreaterThan(0.5); expect(top).toBeLessThan(0.66)
    expect(air).toBeGreaterThan(0.6); expect(air).toBeLessThan(0.8)
    expect(hard).toBeGreaterThan(3)
    expect(j.stage).toBe(''); expect(j.up).toBe(0)
  }
})
it('lands sooner on a kerb than off one', () => {
  const at = (rise: number) => { const j = newJump(); j.asked = true; let n = 0; while (n < 300) { const step = j.stage === 'air' && j.vy < 0.2 && j.vy > 0 ? rise : 0; n++; if (leap(j, 1 / 60, { ...able, rise: step })) return n } return n }
  expect(at(0.15)).toBeLessThan(at(0)); expect(at(-0.15)).toBeGreaterThan(at(0))
})
it('does not jump when busy, in deep water, or twice in the air', () => {
  expect(hop({ able: false }).top).toBe(0)
  expect(hop({ deep: 0.6 }).top).toBe(0)
  expect(hop({ deep: 0.3 }).top).toBeLessThan(hop().top / 2)
  const j = newJump()
  j.asked = true
  while (j.stage !== 'air') leap(j, 1 / 60, able)
  const vy = j.vy
  j.asked = true
  leap(j, 1 / 60, able)
  expect(j.vy).toBeLessThan(vy); expect(j.asked).toBe(false)
})
it('holds the longest part of the stride at a run', () => {
  for (let p = -4; p < 20; p += 0.37) { const at = split(p); expect(Math.abs(at - p)).toBeLessThan(Math.PI); expect(Math.abs(Math.sin(at - 0.9 * Math.PI))).toBeLessThan(1e-6) }
  expect(hop({ speed: 5 }).j.run).toBe(true)
})
