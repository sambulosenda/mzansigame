import { expect, it } from 'vitest'
import { strideLength } from '../src/city/gait'
import { wheelGeometry } from '../src/city/loft'
import { MOST, newUnit, settle } from '../src/city/vehicles'

it('builds wheels the right way out, so the tyre shows and not its inside', () => {
  for (const blurred of [false, true]) {
    const g = wheelGeometry(0.35, blurred), at = g.getAttribute('position'), index = g.index!
    let volume = 0
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => { const n = index.getX(i + k); return [at.getX(n), at.getY(n), at.getZ(n)] })
      const face = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])]
      const mid = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3]
      // Only the tread, where outwards means away from the axle.
      if (Math.hypot(mid[0], mid[1]) > 0.32) volume += face[0] * mid[0] + face[1] * mid[1]
    }
    expect(volume).toBeGreaterThan(0)
  }
})

it('never turns a wheel so far between two pictures that it seems to go backwards', () => {
  const axles = { front: 1.2, back: -1.2, out: 0.8, r: 0.31 }
  for (const dt of [1 / 60, 1 / 30, 0.05]) for (const speed of [0.5, 3, 7, 14]) {
    const u = newUnit()
    u.speed = speed
    settle(u, axles, dt)
    expect(u.spin).toBeGreaterThan(0)
    expect(u.spin).toBeLessThanOrEqual(MOST)
  }
})

it('takes unhurried steps at walking speed', () => {
  // Two steps to a stride. Real walkers take 100 to 130 a minute.
  for (const speed of [1.1, 1.4, 1.7]) expect((speed / strideLength(speed)) * 120).toBeLessThan(130)
})
