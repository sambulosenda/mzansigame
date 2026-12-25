import './people'
import { describe, expect, it } from 'vitest'
import type { BufferGeometry } from 'three'
import { DOORWAY } from '../src/city/cab'
import { cabinGeometry, taxiGeometry } from '../src/city/minibus'
import { DRIVER, PLACES, kombiDoorGeometry, kombiGeometry, wayIn, wheelGeometry, windscreen } from '../src/city/kombi'

const box = (g: BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox! }
const count = (g: BufferGeometry) => g.index!.count / 3
/** Whether anything solid lies between two points. */
function blocked(g: BufferGeometry, from: number[], to: number[]) {
  const p = g.attributes.position, ix = g.index!, d = to.map((v, i) => v - from[i])
  const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  for (let i = 0; i < ix.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => { const n = ix.getX(i + k); return [p.getX(n), p.getY(n), p.getZ(n)] })
    const e = b.map((v, k) => v - a[k]), f = c.map((v, k) => v - a[k]), h = cross(d, f), det = dot(e, h)
    if (Math.abs(det) < 1e-9) continue
    const s = from.map((v, k) => v - a[k]), u = dot(s, h) / det, q = cross(s, e), v = dot(d, q) / det, t = dot(f, q) / det
    if (u >= 0 && v >= 0 && u + v <= 1 && t > 0.001 && t < 0.999) return true
  }
  return false
}

describe('the inside of the kombi', () => {
  const body = kombiGeometry(false), door = kombiDoorGeometry(), eye = wayIn(1).slice(0, 3)
  it('fits inside the taxi seen from the street', () => {
    const a = box(body), b = box(taxiGeometry())
    expect(a.min.x).toBeGreaterThan(b.min.x)
    expect(a.max.x).toBeLessThan(b.max.x)
    expect(a.max.y).toBeLessThan(b.max.y)
    expect(a.max.z).toBeLessThanOrEqual(b.max.z)
  })
  it('has light that knows which way every corner faces', () => {
    for (const g of [body, door, wheelGeometry(), windscreen()]) {
      const n = g.attributes.normal
      for (let i = 0; i < n.count; i++) expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 1)
    }
  })
  it('lets the player see the road ahead, and out of both sides and the back', () => {
    expect(blocked(body, eye, [12, 1.1, 0])).toBe(false)
    expect(blocked(body, eye, [2.5, 1.55, 4])).toBe(false)
    expect(blocked(body, eye, [-0.16, 1.55, 4])).toBe(false)
    expect(blocked(body, eye, [6, 2.6, 0]), 'the roof is there').toBe(true)
    expect(blocked(body, [-2.3, 1.6, 0], [-8, 1.5, 0])).toBe(false)
  })
  it('has a doorway on the left that the door shuts, with a window in it', () => {
    const x = (DOORWAY.front + DOORWAY.back) / 2
    expect(blocked(body, [x, 0.9, -0.5], [x, 0.9, -3])).toBe(false)
    expect(blocked(door, [x, 0.9, -0.5], [x, 0.9, -3])).toBe(true)
    expect(blocked(door, [x, 1.6, -0.5], [x, 1.6, -3])).toBe(false)
  })
  it('puts the driver on the right, and keeps the way in clear of heads and headrests', () => {
    expect(DRIVER[1]).toBeGreaterThan(0)
    for (let t = 0; t <= 1; t += 0.02) {
      const [x, y, z] = wayIn(t)
      expect(y).toBeLessThan(1.8)
      // Heads are a little ahead of the hips they sit on.
      for (const [px, pz] of PLACES) expect(Math.hypot(x - px - 0.05, z - pz), `at ${t.toFixed(2)}`).toBeGreaterThan(0.24)
      for (const [dx, dz] of [[0.28, 0], [0, 0.1], [0, -0.1]]) expect(blocked(body, [x, y, z], [x + dx, y, z + dz]), `at ${t.toFixed(2)}`).toBe(false)
    }
  })
  it('costs phones little, and a taxi without its inside still has one to show', () => {
    expect(count(body) + count(door)).toBeLessThan(16000)
    expect(count(taxiGeometry(true)) + count(cabinGeometry())).toBe(count(taxiGeometry()))
  })
})
