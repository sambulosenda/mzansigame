import { expect, it } from 'vitest'
import * as c from '../src/life/coffee'
import * as r from '../src/life/rules'
import type { Life } from '../src/life/rules'

const dice = (seed: number) => () => ((seed = (seed * 16807 + 11) % 2147483647) / 2147483647)
const right = ({ drink, sugar }: c.Order): c.Cup => ({ base: c.DRINKS[drink].base, top: c.DRINKS[drink].top, sugar })
const wrong = (o: c.Order): c.Cup => ({ ...right(o), sugar: (o.sugar + 1) % 3 })

/** Plays a shift. `miss` is how far off the needle stops, `slips` how often the first cup is wrong. */
function shift(s: Life, miss: number, slips: number, random: () => number) {
  s = r.startBar(s)
  for (let n = 0; s.bar && !c.barOver(s.bar); n++) {
    if (n > 30) throw new Error('The shift never ends')
    const { order } = s.bar
    s = r.handCup(s, !order.again && random() < slips ? wrong(order) : right(order), order.target + (random() * 2 - 1) * miss)!.life
  }
  return s
}

it('says each order in plain words that match the drink and the sugar', () => {
  const random = dice(5)
  for (let i = 0; i < 1500; i++) {
    const o = c.nextOrder(random, i % c.CUSTOMERS), line = o.line.toLowerCase()
    expect(line).toContain(c.DRINKS[o.drink].name)
    expect(line).toContain(['no sugar', 'one sugar', 'two sugars'][o.sugar])
    expect(line).not.toMatch(/\bname\b|\ba [aeiou]|\ban [^aeiou]/)
    expect(o.target + c.PERFECT).toBeLessThan(100); expect(o.target - c.FINE).toBeGreaterThan(30); expect(o.seconds).toBeGreaterThan(1.8)
  }
  const kinds = new Set(c.DRINKS.map((d) => `${d.base} ${d.top}`))
  expect(kinds.size).toBe(c.DRINKS.length)
})

it('takes a wrong cup back once, then loses the customer', () => {
  let s = r.startBar({ ...r.newLife(4), time: 540 })
  const { order } = s.bar!
  const first = r.handCup(s, wrong(order), order.target)!
  expect(first).toMatchObject({ made: 'wrong', tip: 0 })
  expect(first.life.mood).toBeLessThan(s.mood - 1.5)
  s = first.life
  expect(s.bar).toMatchObject({ served: 0, order: { ...order, again: true } })
  const mended = r.handCup(s, right(order), order.target)!, straight = c.tipFor('perfect', false, s.mood)
  expect(mended.made).toBe('perfect'); expect(mended.tip).toBeLessThan(straight)
  expect(r.handCup(s, wrong(order), order.target)).toMatchObject({ made: 'gone', life: { bar: { served: 1, lost: 1, tips: [] } } })
})

it('pays about the same as the other jobs, and more for care', () => {
  const mean = (miss: number, slips: number) => {
    let sum = 0
    for (let i = 0; i < 300; i++) { const s = shift({ ...r.newLife(i * 7919 + 1), time: 510 }, miss, slips, dice(i + 1)); sum += c.barPay(s.bar!) }
    return sum / 300
  }
  const careful = mean(8, 0.05), careless = mean(45, 0.4)
  console.log({ careful, careless, best: mean(0, 0) })
  expect(careful).toBeGreaterThan(225); expect(careful).toBeLessThan(275); expect(careless).toBeLessThan(careful - 40)
})

it('fits in a day, records the pay, and can’t be mixed with another job', () => {
  const at = { ...r.newLife(8), time: r.CART.lastStart }, s = shift(at, 8, 0, dice(2))
  expect(s.time).toBeLessThan(19 * 60); expect(s.energy).toBeGreaterThan(20)
  const done = r.endBar(s)
  expect(done.cash - s.cash).toBe(c.barPay(s.bar!)); expect(done.bar).toBeNull(); expect(done.ledger.at(-1)!.kind).toBe('wage')
  const busy = r.startBar(at)
  expect(r.startShift(busy)).toBe(busy); expect(r.startTrip(busy)).toBe(busy); expect(r.endBar(busy)).toBe(busy)
  expect(r.shiftBlock({ ...at, time: 380 }, 'cart')).toContain('06:30')
})

it('reads a shift back from a save, and refuses a damaged one', () => {
  const s = r.startBar({ ...r.newLife(3), time: 600 }), bar = s.bar!
  expect(r.readLife(JSON.stringify(s))).toEqual(s)
  const old = JSON.parse(JSON.stringify(r.newLife(3)))
  delete old.bar
  expect(r.readLife(JSON.stringify(old))!.bar).toBeNull()
  for (const bad of [{ ...bar, tips: [9999] }, { ...bar, served: -1 }, { ...bar, order: null }, { ...bar, order: { ...bar.order, drink: 40 } }]) expect(r.readLife(JSON.stringify({ ...s, bar: bad }))).toBeNull()
})
