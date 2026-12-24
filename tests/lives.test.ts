import express from 'express'
import type { AddressInfo } from 'node:net'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import { createBook } from '../server/book'
import { keeping, keyFrom } from '../server/keeping'
import { createLives } from '../server/lives'
import type { Change } from '../server/lives'
import { newLife } from '../src/life/rules'
import type { Kind } from '../src/life/rules'
import { FIRST_OUTFIT, FIRST_SELF } from '../src/life/things'

it('saves each payment once and in order, however often the database fails', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const paid = new Map<string, number>(), notes: number[] = [], told: boolean[] = [], life = newLife(0)
  let calls = 0
  const write = async ({ payment, state }: Change) => {
    calls++
    if (calls % 3 === 1) throw new Error('No answer')
    if (!payment) return void notes.push(state.food)
    // Saved, but the answer gets lost on the way back.
    const late = calls % 3 === 2 && !paid.has(payment.id)
    paid.set(payment.id, payment.amount)
    if (late) throw new Error('Cut off')
  }
  const book = createBook(write, (life) => told.push(book.saving(life)), 1)
  for (const amount of [5, -10, 20]) book.pay('a', 'visit', life, 'wage', amount)
  expect(book.saving('a')).toBe(true)
  // How they are can wait while money is being written, but not when they leave.
  book.note('a', 'visit', { ...life, food: 1 })
  book.note('a', 'visit', { ...life, food: 2 }, true)
  expect(await book.done('a', 2000)).toBe(true)
  expect([...paid.values()]).toEqual([5, -10, 20])
  expect(notes).toEqual([2])
  expect(told).toEqual([false])
  expect(await book.done('nobody', 10)).toBe(true)
})

it('says so when it can’t save before the server stops', async () => {
  const book = createBook(() => new Promise(() => {}), () => {}, 1)
  book.pay('a', 'visit', newLife(0), 'wage', 5)
  expect(await book.done('a', 20)).toBe(false)
  expect(await book.settle(30)).toBe(false)
})

it('reads only its own cookie', () => {
  const key = 'x'.repeat(32)
  expect(keyFrom(`a=b; life=${key}; c=d`)).toBe(key)
  for (const c of [null, '', 'life=', 'life=short', `afterlife=${key}`, `life=${key}'--`]) expect(keyFrom(c)).toBeNull()
})

const url = process.env.TEST_DATABASE_URL
/** Needs an empty Postgres database on this machine, so it is skipped unless there is one. */
describe.skipIf(!url)('with a database', () => {
  const lives = url ? createLives(url) : null!, look = { nick: [1, 2] as [number, number], outfit: FIRST_OUTFIT, self: FIRST_SELF }
  afterAll(() => lives?.close())

  const paying = (life: string, holder: string, amount: number, kind: Kind = 'wage'): Change => ({ life, holder, state: { ...newLife(0), food: 33 }, payment: { id: randomUUID(), kind, amount } })

  it('pays the same payment once, and many at once in full', async () => {
    const { key, life: { id } } = (await lives.start(look))!, visit = randomUUID(), first = paying(id, visit, 40)
    await Promise.all([lives.write(first), lives.write(first), lives.write(first)])
    expect((await lives.find(key))!.cash).toBe(190)
    await Promise.all(Array.from({ length: 20 }, () => lives.write(paying(id, visit, 1))))
    expect((await lives.find(key))!.cash).toBe(210)
    await lives.write(paying(id, visit, -60, 'food'))
    expect((await lives.find(key))!.cash).toBe(150)
    // Two servers at once can both spend it. It never goes below nothing, and never gets stuck.
    await lives.write(paying(id, visit, -500, 'rent'))
    expect((await lives.find(key))!.cash).toBe(0)
  })

  it('gives a life back as it was left, and only believes the latest visit', async () => {
    const { key, life: { id } } = (await lives.start(look))!, [one, two] = [randomUUID(), randomUUID()]
    expect(await lives.claim(id, key, look, one)).toMatchObject({ cash: 150, food: 55, day: 1, lodging: 'room' })
    const mine = { ...newLife(0), cash: 999, food: 12, energy: 34, week: 3, day: 6, lodging: 'dorm' as const, phoned: true, shiftsToday: 2 }
    await lives.write({ life: id, holder: one, state: mine })
    // Money only ever changes with a record of it.
    expect(await lives.claim(id, key, look, two)).toMatchObject({ ...mine, cash: 150, outfit: look.outfit })
    await lives.write({ life: id, holder: one, state: { ...mine, food: 90 } })
    await lives.write(paying(id, one, 30))
    expect(await lives.claim(id, key, look, two)).toMatchObject({ food: 12, cash: 180 })
  })

  it('gives a life a key in a cookie, and brings it to another phone with a code', async () => {
    const app = express().use('/life', keeping(lives, (o) => o === 'https://game')), server = app.listen(0), at = `http://localhost:${(server.address() as AddressInfo).port}/life`
    const post = (path: string, body: object, cookie = '', origin = 'https://game') => fetch(at + path, { method: 'POST', headers: { origin, cookie, 'content-type': 'application/json', 'x-forwarded-proto': 'https' }, body: JSON.stringify(body) })
    const cookieOf = (r: Response) => r.headers.get('set-cookie')?.split(';')[0] ?? '', get = async (cookie: string) => (await fetch(at, { headers: { cookie } })).json()
    try {
      expect((await post('', look, '', 'https://elsewhere')).status).toBe(403)
      const r = await post('', look), one = cookieOf(r)
      expect(r.headers.get('set-cookie')).toMatch(/HttpOnly; SameSite=Lax; Secure/)
      expect(await r.json()).toEqual({ cash: 150, look, elsewhere: false })
      // Asking again starts no second life.
      expect(cookieOf(await post('', look, one))).toBe('')
      expect((await post('/code', {})).status).toBe(404)
      const { code: old } = await (await post('/code', {}, one)).json(), { code } = await (await post('/code', {}, one)).json()
      expect((await post('/back', { code: old })).status).toBe(404)
      for (const bad of [{}, { code: 7 }, { code: '' }]) expect((await post('/back', bad)).status).toBe(404)
      const back = await post('/back', { code: ` ${code.toUpperCase().match(/.{4}/g).join('-')} ` }), two = cookieOf(back)
      expect(await back.json()).toEqual({ cash: 150, look, elsewhere: true })
      expect(two).not.toBe(one)
      // Both phones have it now, and the one that didn't play last is told how they look.
      const { id } = (await lives.find(two.slice(5)))!, hat = { ...look, nick: [3, 4] as [number, number] }
      await lives.claim(id, two.slice(5), hat, randomUUID())
      expect(await get(one)).toEqual({ cash: 150, look: hat, elsewhere: true })
      expect((await get(two)).elsewhere).toBe(false)
      expect(await get('life=' + 'x'.repeat(32))).toBeNull()
    } finally { server.close() }
  })
})
