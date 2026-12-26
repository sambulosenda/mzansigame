import { expect, it } from 'vitest'
import { createLeft } from '../server/loose'
import { MOMENT, moment } from '../src/city/skeleton'
import { createBodies } from '../src/friends/bodies'
import { BODY, MANY, NOBODY, packBody, packPieces, unpackBody, unpackPieces } from '../src/friends/pieces'
import type { Moving, Piece } from '../src/friends/pieces'

const still = () => { const m = moment(); for (let b = 0; b < 16; b++) m[b * 4 + 3] = 1; return m }
const body = (more: Partial<Moving> = {}): Moving => ({ slot: 0, area: 0, x: 0, y: 26, z: 0, facing: 1, part: 2, last: false, moment: still(), ...more })
const piece = (more: Partial<Piece> = {}): Piece => ({ id: 3, x: 0, y: 0, z: 0, q: [0, 0, 0, 1], rests: false, held: false, big: false, ...more })
const people = (...all: [x: number, z: number, area?: number][]) => new Map(all.map(([x, z, area = 0], slot) => [slot, { slot, area, x, z }]))

it('sends a whole body in under a hundred bytes, near enough that nobody sees the difference', () => {
  const m = moment()
  for (let b = 0; b < 16; b++) { const q = [Math.sin(b), Math.cos(b * 2), 0.4, b % 2 ? -0.7 : 0.9], l = Math.hypot(...q); q.forEach((v, i) => { m[b * 4 + i] = v / l }) }
  for (let i = 64; i < MOMENT; i++) m[i] = Math.sin(i) * 1.4
  const bytes = packBody(body({ slot: 5, x: -277.5, z: 310.4, facing: -1, part: 9, last: true, moment: m })), back = unpackBody(bytes)!
  expect(bytes.length).toBe(BODY)
  expect(BODY).toBeLessThan(100)
  expect(back).toMatchObject({ slot: 5, area: 0, x: -277.5, part: 9, last: true })
  expect(back.facing).toBeCloseTo(Math.PI * 2 - 1, 3)
  for (let b = 0; b < 16; b++) { let dot = 0; for (let i = 0; i < 4; i++) dot += m[b * 4 + i] * back.moment[b * 4 + i]; expect(Math.abs(dot)).toBeGreaterThan(0.999) }
  for (let i = 64; i < MOMENT; i++) expect(back.moment[i]).toBeCloseTo(m[i], 3)
  expect(unpackBody(bytes.slice(1))).toBeNull()
  expect(unpackBody(packBody(body({ x: NaN })))).toBeNull()
})

it('sends things and refuses nonsense', () => {
  const said = unpackPieces(packPieces(2, 1, [piece({ id: 169, x: -3018.25, q: [0, 0.6, 0, 0.8], held: true }), piece({ rests: true, big: true })]))!
  expect(said).toMatchObject({ slot: 2, area: 1 })
  expect(said.all[0]).toMatchObject({ id: 169, x: -3018.25, held: true, rests: false })
  expect(said.all[0].q[1]).toBeCloseTo(0.6, 2)
  expect(said.all[1]).toMatchObject({ rests: true, big: true })
  for (const bad of [null, 'x', new Uint8Array(1), new Uint8Array(9), packPieces(0, 0, [piece({ y: Infinity })]), packPieces(0, 0, [piece({ q: [0, 0, 0, 0] })])]) expect(unpackPieces(bad)).toBeNull()
})

it('lets whoever is nearer look after a ball, and nobody take one out of your hands', () => {
  const left = createLeft(people([0, 0], [10, 0], [0, 0, 1])), tell = (slot: number, ms: number, more: Partial<Piece>, area = 0) => left.tell(slot, packPieces(9, area, [piece(more)]), ms)
  const heard = unpackPieces(tell(0, 0, { x: 1 }))!
  expect(heard.slot, 'the street says who it was, not the sender').toBe(0)
  expect(tell(1, 100, { x: 3 }), 'further off').toBeNull()
  expect(tell(1, 200, { x: 8 }), 'nearer now').not.toBeNull()
  expect(tell(0, 250, { x: 8 })).toBeNull()
  expect(tell(0, 900, { x: 8 }), 'given up').not.toBeNull()
  expect(tell(1, 1000, { x: 10, held: true })).not.toBeNull()
  expect(tell(0, 1100, { x: 2 }), 'in their hands').toBeNull()
  expect(tell(0, 1100, { x: 30, held: true }), 'arms are not that long').toBeNull()
  expect(tell(0, 1100, { id: 4, x: 300 }), 'too far away').toBeNull()
  expect(tell(2, 1100, { id: 5 }), 'in the other part of the city').toBeNull()
  expect(left.tell(0, packPieces(0, 0, Array.from({ length: MANY + 1 }, (_, id) => piece({ id }))), 1100)).toBeNull()
})

it('keeps what was moved for newcomers, until everyone has gone', () => {
  const all = people([0, 0]), left = createLeft(all)
  for (let i = 0; i < 20; i++) left.tell(0, packPieces(0, 0, [piece({ id: i, x: i, rests: true, big: i === 7 })]), i)
  const said = left.all(0).map((b) => unpackPieces(b)!)
  expect(said.map((s) => s.all.length)).toEqual([MANY, 20 - MANY])
  expect(said[0].slot).toBe(NOBODY)
  expect(left.all(1)).toEqual([])
  expect(left.big()).toEqual([[7, 0]])
  left.tidy()
  expect(left.all(0).length).toBe(2)
  all.get(0)!.x = 200
  left.tidy()
  expect(left.all(0)).toEqual([])
})

it('passes on a fall only from where the player is, and tells drivers to wait', () => {
  const left = createLeft(people([0, 0], [50, 0]))
  expect(unpackBody(left.body(1, packBody(body({ slot: 0, x: 51 })), 0))!.slot).toBe(1)
  expect(left.body(0, packBody(body({ x: 51 })), 0)).toBeNull()
  expect(left.body(0, packBody(body({ area: 1 })), 0)).toBeNull()
  expect(left.fallen(100)).toEqual([[50, 0]])
  expect(left.fallen(1000)).toEqual([])
  left.body(1, packBody(body({ x: 50, last: true })), 1000)
  expect(left.fallen(1001)).toEqual([])
})

it('plays a fall back smoothly and hands over to walking at both ends', () => {
  const all = createBodies()
  for (let i = 0; i <= 10; i++) all.add(body({ x: i * 0.1, part: i < 5 ? 2 : 3, facing: i < 5 ? 0 : 3, last: i === 10 }), 1000 + i * 100)
  let was = 0, turned = 0, jump = 0, top = 0
  expect(all.at(0, 1100)).toBeNull()
  const seen: number[] = []
  for (let t = 1100; t < 2700; t += 16) {
    const s = all.at(0, t)
    if (!s) { seen.push(0); continue }
    seen.push(s.slack)
    expect([0, 3], 'never halfway between two directions').toContain(Math.round(s.facing * 1000) / 1000)
    // It may hop at the moment it is told from another direction, because the limbs hop back by as much.
    if (seen.length > 20 && s.facing === turned) jump = Math.max(jump, Math.abs(s.x - was))
    turned = s.facing
    was = s.x; top = Math.max(top, s.slack)
  }
  expect(top).toBe(1)
  expect(jump).toBeLessThan(0.06)
  expect(Math.max(...seen.slice(1).map((s, i) => Math.abs(s - seen[i])))).toBeLessThan(0.2)
  expect(all.at(0, 2700)).toBeNull()
})
