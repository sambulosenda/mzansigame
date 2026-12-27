import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BoxGeometry, BufferAttribute, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import type { BufferGeometry } from 'three'
import { axlesOf } from '../src/city/loft'
import { taxiDoorGeometry, taxiGeometry } from '../src/city/minibus'
import type { CarShape } from '../src/city/loft'
import { finish } from '../src/city/finish'
import { fineCar } from '../src/fine/cars'
import { farCar } from '../src/fine/far'
import { car, distantCar, read } from '../src/fine/models'
import { wallsRound } from '../src/fine/measure'
import { NX, NY, NZ, Voxels, frameAt } from '../src/fine/voxels'

const box = (g: BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox! }

describe('the high-quality look', () => {
  it('is off unless something loads it, so phones never get the heavy parts', () => {
    expect(finish.parts).toBeNull()
  })

  it('keeps every car standing on its own wheels, with nothing missing or broken', () => {
    for (const shape of ['hatch', 'sedan', 'suv'] as CarShape[]) {
      const g = fineCar(shape, true), b = box(g), { front, back } = axlesOf(shape)
      expect([...g.attributes.position.array].every(Number.isFinite)).toBe(true)
      expect(b.max.x).toBeGreaterThan(front + 0.5)
      expect(b.min.x).toBeLessThan(back - 0.5)
      expect(b.max.z).toBeCloseTo(-b.min.z, 1)
      expect(b.min.y).toBeGreaterThan(0)
    }
  })

  it('draws far cars simply, at the same size and without a hole in them', () => {
    for (const shape of ['hatch', 'sedan', 'suv'] as CarShape[]) {
      const near = fineCar(shape, true), far = farCar(shape, true), a = box(near), b = box(far)
      expect(far.index!.count).toBeLessThan(near.index!.count / 8)
      for (const k of ['x', 'z'] as const) expect(Math.abs(a.max[k] - b.max[k])).toBeLessThan(k === 'z' ? 0.25 : 0.05)
      // Looking down on it, and at its side, there is always something in the way. The near one says where its rounded corners end, give or take 3 cm.
      const mesh = new Mesh(far, new MeshBasicMaterial()), full = new Mesh(near, new MeshBasicMaterial()), hits = (from: Vector3, way: Vector3, what = mesh) => new Raycaster(from, way).intersectObject(what).length > 0
      for (let x = b.min.x + 0.15; x < b.max.x - 0.1; x += 0.07) for (let k = 0.03; k < 0.6; k += 0.07) if ((x < b.max.x - 0.25 && x > b.min.x + 0.25) || hits(new Vector3(x + Math.sign(x) * 0.03, 5, k + 0.03), new Vector3(0, -1, 0), full)) expect(hits(new Vector3(x, 5, k), new Vector3(0, -1, 0))).toBe(true)
      for (let x = -0.7; x < -0.1; x += 0.07) for (let y = 0.45; y < 1.3; y += 0.07) expect(hits(new Vector3(x, y, 5), new Vector3(0, 0, -1))).toBe(true)
    }
  })

  it('puts the real models where our own cars stood, with every side of them closed', () => {
    for (const shape of ['hatch', 'sedan'] as CarShape[]) expect(car(shape, true).index!.count).toBe(fineCar(shape, true).index!.count)
    read(JSON.parse(readFileSync('public/fine/cars.json', 'utf8')))
    for (const shape of ['hatch', 'sedan'] as CarShape[]) {
      const ours = box(fineCar(shape, true)), near = car(shape, true), far = distantCar(shape, true), a = box(near), b = box(far)
      expect(near.index!.count).toBeGreaterThan(30000)
      expect(far.index!.count).toBeLessThan(near.index!.count / 6)
      for (const k of ['x', 'y', 'z'] as const) {
        expect(Math.abs(a.max[k] - ours.max[k])).toBeLessThan(0.3)
        expect(Math.abs(a.max[k] - b.max[k])).toBeLessThan(0.06)
      }
      expect(Math.abs(a.min.x - ours.min.x)).toBeLessThan(0.15)
      expect(a.min.y).toBeGreaterThan(0)
      for (const g of [near, far]) {
        const mesh = new Mesh(g, new MeshBasicMaterial()), open: string[] = [], look = (from: Vector3, way: Vector3) => { if (!new Raycaster(from, way).intersectObject(mesh).length) open.push([shape, g === near ? 'near' : 'far', ...from.toArray().map((v) => v.toFixed(2))].join()) }
        for (let x = a.min.x + 0.3; x < a.max.x - 0.3; x += 0.17) for (let k = -0.59; k < 0.6; k += 0.13) look(new Vector3(x, 5, k), new Vector3(0, -1, 0))
        for (const side of [1, -1]) for (let x = -0.7; x < 0.3; x += 0.12) for (let y = 0.45; y < 1.1; y += 0.11) look(new Vector3(x, y, 5 * side), new Vector3(0, 0, -side))
        for (const end of [1, -1]) for (let z = -0.45; z < 0.5; z += 0.15) for (let y = 0.4; y < 1.2; y += 0.13) look(new Vector3(5 * end, y, z), new Vector3(-end, 0, 0))
        expect(open).toEqual([])
      }
    }
  })

  it('gives taxis the same size and doorway as the ordinary ones, so passengers still fit', () => {
    const a = box(taxiGeometry(false, true)), b = box(taxiGeometry(false, false)), c = box(taxiDoorGeometry(true)), d = box(taxiDoorGeometry(false))
    for (const k of ['x', 'y'] as const) {
      expect(Math.abs(a.max[k] - b.max[k])).toBeLessThan(0.15)
      expect(Math.abs(c.max[k] - d.max[k])).toBeLessThan(0.15)
      expect(Math.abs(c.min[k] - d.min[k])).toBeLessThan(0.15)
    }
  })

  it('closes the front and back of a car', () => {
    // Looking along the car, some face must cover the middle at each end.
    const g = fineCar('hatch', true), p = g.attributes.position.array, { max, min } = box(g)
    for (const end of [max.x, min.x]) {
      let near = 0
      for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i] - end) < 0.12 && Math.abs(p[i + 2]) < 0.05) near++
      expect(near).toBeGreaterThan(3)
    }
  })

  it('puts a wall in the cells it stands in, and leaves the air clear', () => {
    const frame = frameAt([0, 0], [1, 0], () => 0), voxels = new Voxels(), wall = new BoxGeometry(20, 12, 4).translate(0, 6, 20), n = wall.attributes.position.count
    wall.setAttribute('color', new BufferAttribute(new Uint8Array(n * 3).fill(255), 3))
    voxels.add(wall, frame, () => [0.5, 0.5, 0.5])
    const data = voxels.finish(frame, () => -Infinity, () => 0), at = (x: number, y: number, z: number) => {
      const e = frame.matrix.elements, c = [e[0] * x + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[10] * z + e[14]].map(Math.floor)
      return data[(c[2] * NY * NX + c[1] * NX + c[0]) * 4 + 3]
    }
    expect(at(0, 5, 18.5)).toBeGreaterThan(100)
    expect(at(0, 5, 10)).toBe(0)
    expect(at(0, -1, 0)).toBe(255)
    expect(data.length).toBe(NX * NY * NZ * 4)
  })

  it('measures the walls round a reflection, and looks past a post', () => {
    const solid = (x: number, z: number) => Math.abs(z) > 9 || (Math.abs(x - 5) < 0.6 && Math.abs(z) < 0.6)
    const [ahead, behind, left, right] = wallsRound([0, 0], [1, 0], solid)
    expect([ahead, behind]).toEqual([60, 60])
    // It looks in steps of half a metre.
    expect(Math.abs(left - 9)).toBeLessThanOrEqual(0.5)
    expect(Math.abs(right - 9)).toBeLessThanOrEqual(0.5)
  })

  it('comes out the same when the street is laid out bit by bit', () => {
    const frame = frameAt([0, 0], [1, 0], () => 0), wall = new BoxGeometry(20, 12, 4).translate(0, 6, 20), n = wall.attributes.position.count, whole = new Voxels(), bits = new Voxels()
    wall.setAttribute('color', new BufferAttribute(new Uint8Array(n * 3).fill(255), 3))
    whole.add(wall, frame, () => [0.5, 0.5, 0.5])
    for (let i = 0; i < 12; i += 5) bits.add(wall, frame, () => [0.5, 0.5, 0.5], 1, i, i + 5)
    whole.finish(frame, () => 8, () => 0)
    for (let z = 0; z < NZ; z += 30) bits.finish(frame, () => 8, () => 0, z, Math.min(NZ, z + 30))
    expect(Buffer.compare(Buffer.from(whole.data), Buffer.from(bits.data))).toBe(0)
  })
})
