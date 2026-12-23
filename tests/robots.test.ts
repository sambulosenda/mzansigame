import { expect, it } from 'vitest'
import { CYCLE, robotFor } from '../src/city/robots'

it('never lets a street and the one across it go together', () => {
  const seen = new Set<string>()
  for (let t = 0; t < CYCLE * 2; t += 0.1) {
    const long = robotFor('Long Street', t), wale = robotFor('Wale Street', t)
    if (long !== 'stop') expect(wale, `at ${t}`).toBe('stop')
    seen.add(long); seen.add(wale)
  }
  expect(seen.size).toBe(3)
})
