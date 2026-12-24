import { readFileSync } from 'node:fs'
import { Matrix4, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { readCity } from '../src/city/data'
import { axlesOf } from '../src/city/loft'
import { stand } from '../src/city/moving'
import { parkedCars } from '../src/city/parked'
import { ROAD, buildStreets } from '../src/city/streets'

const read = (name: string) => JSON.parse(readFileSync(`public/city/${name}.json`, 'utf8'))
const city = readCity({ ground: read('ground'), mountain: read('mountain'), buildings: read('buildings'), streets: read('streets'), props: read('props') })

/** Height of the road as it is drawn, not as it is worked out. */
const cells = new Map<string, number[][]>(), CELL = 10
for (const { attributes: { position: p }, index } of buildStreets(city).top) for (let i = 0; i < index!.count; i += 3) {
  const t = [0, 1, 2].map((k) => index!.getX(i + k)).flatMap((n) => [p.getX(n), p.getY(n), p.getZ(n)]), range = (a: number) => [Math.min(t[a], t[a + 3], t[a + 6]), Math.max(t[a], t[a + 3], t[a + 6])].map((v) => Math.floor(v / CELL))
  const [x0, x1] = range(0), [z0, z1] = range(2)
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const key = `${x},${z}`; if (!cells.has(key)) cells.set(key, []); cells.get(key)!.push(t) }
}
function road(x: number, z: number) {
  let top: number | null = null
  for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) {
    const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz), u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d
    if (Math.abs(d) > 1e-9 && u >= 0 && v >= 0 && u + v <= 1) top = Math.max(top ?? -Infinity, u * ay + v * by + (1 - u - v) * cy)
  }
  return top
}

it('stands every parked car with all four wheels on the road, on hills too', () => {
  const m = new Matrix4(), p = new Vector3()
  let wheels = 0
  for (const shape of ['hatch', 'sedan', 'suv'] as const) for (const c of parkedCars(city).cars) {
    const axles = axlesOf(shape)
    stand(m, city.ground, c.x, c.z, c.dx, c.dz, axles, ROAD)
    for (const a of [axles.front, axles.back]) for (const s of [-1, 1]) {
      p.set(a, 0, axles.out * s).applyMatrix4(m)
      const top = road(p.x, p.z)
      wheels++
      expect(top, `no road under a wheel at ${Math.round(p.x)},${Math.round(p.z)}`).not.toBeNull()
      expect(Math.abs(p.y - top!)).toBeLessThan(0.05)
    }
  }
  expect(wheels).toBeGreaterThan(500)
})
