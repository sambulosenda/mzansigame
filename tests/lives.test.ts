import express from 'express'
import type { AddressInfo } from 'node:net'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import { createBook } from '../server/book'
import { keeping, keyFrom } from '../server/keeping'
import { createLives } from '../server/lives'
import type { Payment } from '../server/lives'
import { FIRST_OUTFIT, FIRST_SELF } from '../src/life/things'

it('saves each payment once and in order, however often the database fails', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const paid = new Map<string, number>(), told: string[] = []
  let has = 100, calls = 0
  const pay = async ({ id, amount }: Payment) => {
    calls++
    if (calls % 3 === 1) throw new Error('No answer')
    // Saved, but the answer gets lost on the way back.
    const late = calls % 3 === 2 && !paid.has(id)
    if (!paid.has(id)) { paid.set(id, amount); has += amount }
    if (late) throw new Error('Cut off')
    return has
  }
  const book = createBook(pay, (life) => told.push(`${book.purse(life).cash} ${book.purse(life).saving}`), 1)
  book.open('a', 100)
  for (const amount of [5, 10, 20]) book.earn('a', 'stall', amount)
  expect(book.purse('a')).toEqual({ cash: 100, saving: true })
  // Leaving doesn't stop it.
  book.close('a')
  expect(await book.settle(2000)).toBe(true)
  expect([...paid.values()]).toEqual([5, 10, 20])
  expect(told.at(-1)).toBe('135 false')
})

it('says so when it can’t save before the server stops', async () => {
  const book = createBook(() => new Promise(() => {}), () => {}, 1)
  book.earn('a', 'cart', 5)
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

  it('pays the same payment once, and many at once in full', async () => {
    const { key, life } = (await lives.start(look))!, first = { id: randomUUID(), life: life.id, kind: 'cart' as const, amount: 40 }
    expect(await Promise.all([lives.pay(first), lives.pay(first), lives.pay(first)])).toEqual([190, 190, 190])
    await Promise.all(Array.from({ length: 20 }, () => lives.pay({ ...first, id: randomUUID(), amount: 1 })))
    expect((await lives.find(key))!.cash).toBe(210)
    await expect(lives.pay({ ...first, id: randomUUID(), amount: -500 })).rejects.toThrow()
    expect((await lives.find(key))!.cash).toBe(210)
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
      await lives.wear(id, two.slice(5), hat)
      expect(await get(one)).toEqual({ cash: 150, look: hat, elsewhere: true })
      expect((await get(two)).elsewhere).toBe(false)
      expect(await get('life=' + 'x'.repeat(32))).toBeNull()
    } finally { server.close() }
  })
})
