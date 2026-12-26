import { describe, expect, it } from 'vitest'
import { EATERIES } from '../src/city/listing'
import { CHAPTERS, chapterOf, nextStep, stepDone, titleOf } from '../src/life/chapters'
import { DRINKS } from '../src/life/coffee'
import { EATS } from '../src/life/eats'
import { changeFor, canCall, tripOver } from '../src/life/gaatjie'
import * as g from '../src/life/grow'
import { GOODS } from '../src/life/haggle'
import type { Answer, Customer } from '../src/life/haggle'
import { NIGHT, gathering, isFirstThursday, isParty } from '../src/life/nights'
import { BOOK, BOXES, BUYOUT, HOMES, KIT, MAMA, NEW_PATH, PARTS, RANKS, SHOP_PRICE, STALL_PRICE, bondOf, counted, dayNumber, footfall, isClose, pieceFor, stampOf, trade, weeklyFor } from '../src/life/path'
import type { Job, PersonId, Shop } from '../src/life/path'
import * as r from '../src/life/rules'
import type { Life } from '../src/life/rules'
import { PEOPLE, PERSON_IDS } from '../src/life/stories'
import { tasksFor } from '../src/life/tasks'
import { powerOn } from '../src/life/weather'
import { THINGS, cosiness, thing } from '../src/life/things'

const canny = (c: Customer): Answer => (/just looking|for less|little cash/.test(c.line) ? 'take' : c.patience < 1 && c.ask < GOODS[c.good].tag ? 'take' : 'middle')
const JOB: Record<Job, (s: Life) => Life> = {
  stall: (s) => sellOut(r.startShift(s)),
  taxi: (s) => {
    s = r.startTrip(s)
    while (s.trip && !tripOver(s.trip)) {
      while (canCall(s.trip!) && s.trip!.calls < 3) s = r.callOut(s)!.life
      s = r.pullOff(s)
      while (s.trip!.hands.length) s = r.handBack(s, changeFor(s.trip!.hands[0]))!.life
      s = r.reachStop(s)!.life
    }
    return r.endTrip(s)
  },
  cart: (s) => {
    s = r.startBar(s)
    while (s.bar && s.bar.served < 8) { const { drink, sugar, target } = s.bar.order, { base, top } = DRINKS[drink]; s = r.handCup(s, { base, top, sugar }, target + (s.bar.served % 3 ? 7 : 2))!.life }
    return r.endBar(s)
  },
}
function sellOut(s: Life) {
  while (s.shift && !r.shiftOver(s.shift)) s = r.serve(s, canny(s.shift.customer))!.life
  return r.endShift(s)
}

/** Money, needs and the ledger have to make sense after every single thing anyone does. */
function sound(s: Life) {
  if (s.cash < 0 || !Number.isInteger(s.cash)) throw new Error(`cash ${s.cash}`)
  if (s.path.shop && s.path.shop.stock < 0) throw new Error('stock')
  return g.advance(s)
}
type Player = { shifts: number; /** People they stop for in a day. */ chats: number; /** Eats somewhere new when there is money for it. */ curious: boolean }
const steady: Player = { shifts: 2, chats: 3, curious: true }, casual: Player = { shifts: 1, chats: 1, curious: true }

/** A day of someone who follows the chapters, in the order a person would: work first, then errands. */
function live(s: Life, p: Player, sights: string[]) {
  const spare = (keep = 150) => s.cash - (s.rentPaid ? 0 : r.rentOf(s)) - keep
  const act = (next: Life) => { s = sound(next) }
  const feed = () => {
    if (s.food > 55) return
    const fresh = EATERIES.map((_, i) => i).filter((i) => !s.path.seen.includes(stampOf(i))), at = p.curious && fresh.length && s.food > 35 ? fresh[0] : 0
    const meal = EATS[EATERIES[at].kitchen].filter((m) => (m.food >= 15 || (at === fresh[0] && s.food > 35 && spare() > 100)) && m.price <= s.cash && r.canMake(s, m)).sort((a, b) => a.price - b.price)[0]
    if (meal && (spare(meal.price) > 0 || s.food < 30)) return act(r.eat(s, meal, stampOf(at)))
    const snack = r.MENUS.fruit.find((m) => m.food > 10 && m.price <= s.cash)
    if (snack) act(r.eat(s, snack))
  }
  const keen = s.day % 2 === 1
  act(r.pass(s, 65, 3))
  for (let i = 0; i < p.shifts; i++) {
    feed()
    const { shop, work } = s.path
    if (shop && shop.stock > (shop.helper ? 12 : 0) && i === 1 - (p.shifts > 1 ? 0 : 1)) { act(sellOut(r.startShift(s, true))); continue }
    const jobs = (['stall', 'taxi', 'cart'] as Job[]).sort((a, b) => (s.path.chapter ? work[b] - work[a] : work[a] - work[b]))
    const asked = tasksFor(s.week, s.day)[0].marks[0].split(':')[0] as Job
    act(JOB[keen && !i ? asked : jobs[0]](s))
  }
  feed()
  // Every other day they do the small tasks as well, for the price of a snack.
  if (keen && s.cash > 60) { act(r.pay(s, 'food', -25)); act(r.mark(s, ...tasksFor(s.week, s.day).slice(1).flatMap((t) => t.marks.slice(0, t.need)))) }
  for (const id of [...PERSON_IDS].filter((id) => !isClose(s.path, id)).sort((a, b) => bondOf(s.path, b).heart - bondOf(s.path, a).heart).slice(0, p.chats)) {
    act(g.chat(s, id).life)
    const f = g.favourOf(s, id)
    if (f?.mark && !s.did.includes(f.mark)) act(r.mark(s, f.mark))
    if (f && g.canHelp(s, f)) act(g.help(s, id))
    if (spare(300) > 0) act(g.give(s, id))
  }
  if (s.day % 2 === 0 && sights.length) act(r.mark(s, sights.shift()!))
  if (!s.path.seen.includes(MAMA) && spare(200) > 95 && s.time < 20 * 60) act(r.eat(s, r.MENUS.table[0], MAMA))
  if (!s.rentPaid && s.cash >= r.rentOf(s)) act(r.payRent(s))
  if (s.rentPaid) {
    if (!s.owned.includes('plant') && spare() > 300) act(r.buyThing(s, 'plant'))
    if (!s.path.shop && spare() > STALL_PRICE) act(g.openStall(s))
    const { shop, home } = s.path
    if (shop) {
      if (!shop.helper && s.path.chapter >= 3) act(g.hireHelp(s, true))
      for (const box of [2, 1, 0]) if (shop.stock < 30 && s.path.shop!.stock === shop.stock && spare() > BOXES[box].price) act(g.restock(s, box))
      for (const k of KIT) if (s.path.chapter >= 3 && spare() > k.price + 800) act(g.improve(s, k.id))
      if (home > 0 && spare() > SHOP_PRICE + 1500) act(g.openShop(s))
    }
    if (home === 0 && s.path.chapter >= 3 && spare() > HOMES[1].deposit + 500) act(g.moveUp(s))
    if (home === 1 && s.path.shop?.shop && spare() > HOMES[2].deposit + 3000) act(g.moveUp(s))
    if (home === 2 && spare() > BUYOUT + 2000) act(g.buyHome(s))
  }
  act(r.pass(s, Math.max(20, 18 * 60 - s.time)))
  if (s.food < 45) feed()
  act(r.sleep(s))
  if (s.path.news >= 0) s = g.readNews(s)
  return s
}

function lifetime(seed: number, p: Player, weeks = 60) {
  let s = r.newLife(seed)
  const ends: number[] = [], sights = BOOK.find((b) => b.id === 'see')!.entries.map((e) => e.id)
  let dorm = 0
  while (s.week <= weeks && s.path.chapter < CHAPTERS.length) {
    const was = s.path.chapter
    s = live(s, p, sights)
    if (s.lodging === 'dorm') dorm++
    if (s.path.chapter > was) ends.push(dayNumber(s) / 7)
  }
  return { s, ends, dorm }
}
const middle = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]

describe('a life over many weeks', () => {
  const lives = Array.from({ length: 80 }, (_, i) => lifetime(i * 7919 + 1, steady)), slow = Array.from({ length: 40 }, (_, i) => lifetime(i * 104729 + 5, casual))
  const at = (list: typeof lives, n: number) => middle(list.map((l) => l.ends[n] ?? 99))
  it('spreads the six chapters over weeks, and everyone gets to the end', () => {
    if (process.env.SHOW) for (const list of [lives, slow]) console.log(CHAPTERS.map((_, n) => at(list, n).toFixed(1)).join(' '), 'dorm days', middle(list.map((l) => l.dorm)))
    for (const { s } of [...lives, ...slow]) expect(s.path.chapter).toBe(CHAPTERS.length)
    // The first ends in the first weeks, so there is something soon. The last takes months of the game's time.
    expect(at(lives, 0)).toBeLessThanOrEqual(1.5)
    expect(at(slow, 0)).toBeLessThan(3)
    for (const [list, from, to] of [[lives, 8, 20], [slow, 16, 40]] as const) { expect(at(list, 5)).toBeGreaterThan(from); expect(at(list, 5)).toBeLessThan(to) }
    // No chapter is over the moment it begins.
    for (let n = 1; n < CHAPTERS.length; n++) expect(at(slow, n) - at(slow, n - 1)).toBeGreaterThan(0.5)
  })
  it('keeps what is saved small, and reads it back the same', () => {
    for (const { s } of lives.slice(0, 20)) {
      expect(r.readLife(JSON.stringify(s))).toEqual(s)
      expect(JSON.stringify(s.path).length).toBeLessThan(2500)
    }
  })
})

const rich = (path: Partial<Life['path']> = {}, more: Partial<Life> = {}): Life => ({ ...r.newLife(4), cash: 80000, rentPaid: true, ...more, path: { ...NEW_PATH, ...path } })
const stall = (more: Partial<Shop> = {}): Shop => ({ name: 0, paint: 0, stock: 40, helper: false, kit: [], shop: false, sold: 0, last: null, ...more })
const adds = (s: Life, was: number) => s.cash - was === s.ledger.reduce((a, e) => a + e.amount, 0)

describe('saves', () => {
  it('starts a save from before there were goals at the first chapter, with its rents counted', () => {
    const { path: _, ...old } = r.newLife(3), s = r.readLife(JSON.stringify({ ...old, week: 5 }))!
    expect(s.path).toEqual({ ...NEW_PATH, rents: 4 })
  })
  it('puts right what makes no sense', () => {
    const s = r.readLife(JSON.stringify({ ...r.newLife(3), path: { chapter: 99, home: 7, owned: true, shop: { name: 80, stock: -4, kit: ['rocket', 'board'] }, people: { joy: { heart: 'x', told: 40 }, bob: {} }, seen: ['see:square', 'eat:lies'], week: { shifts: -2 } } }))!
    expect(s.path).toMatchObject({ chapter: 0, home: 0, owned: false, shop: { name: 0, stock: 0, kit: ['board'], shop: false }, people: { joy: { heart: 0, told: 0 } }, seen: ['see:square'], week: {} })
    expect(s.path.people).not.toHaveProperty('bob')
  })
})

describe('promotions', () => {
  it('pays more after enough shifts at one job, and only there', () => {
    const fresh = r.pass(rich(), 60), old = { ...fresh, path: { ...fresh.path, work: { stall: RANKS[3].from, taxi: 0, cart: 0 } } }
    const a = r.lastPay(JOB.stall(fresh)), b = r.lastPay(JOB.stall(old))
    expect(b).toBe(a + Math.round(a * RANKS[3].raise))
    expect(r.lastPay(JOB.cart(old))).toBe(r.lastPay(JOB.cart(fresh)))
  })
})

describe('the stall and the shop', () => {
  it('sells your own goods at the whole price, and stops when the table is empty', () => {
    const s = r.pass(rich({ shop: stall({ stock: 2 }) }), 60), end = sellOut(r.startShift(s, true)), made = end.ledger.filter((e) => e.kind === 'sales').reduce((a, e) => a + e.amount, 0)
    expect(end.path.shop!.stock).toBe(0)
    expect(end.path.shop!.sold).toBe(2)
    expect(made).toBeGreaterThan(120)
    expect(end.cash).toBe(s.cash + made)
    expect(end.path.work.stall).toBe(0)
    expect(r.startShift(end, true)).toBe(end)
  })
  it('makes money without you only when someone is hired, there is stock, and it isn’t Sunday', () => {
    const sold = (b: Shop, day = 2) => { const s = rich({ shop: b }, { day }), t = r.sleep(s); expect(adds(t, s.cash) || day === 7).toBe(true); return t.path.shop!.sold }
    expect(sold(stall())).toBe(0)
    expect(sold(stall({ helper: true }))).toBeGreaterThan(2)
    expect(sold(stall({ helper: true, stock: 0 }))).toBe(0)
    expect(sold(stall({ helper: true }), 7)).toBe(0)
  })
  it('never takes money from your pocket, however bad the day', () => {
    for (let i = 0; i < 50; i++) { const { night, shop } = trade(stall({ helper: true, stock: 1 + (i % 3) }), 3, { windy: true, outage: { from: 720, to: 870 } }, () => i / 50); expect(night!.takings - night!.wages - night!.pitch).toBeGreaterThanOrEqual(0); expect(shop.stock).toBeGreaterThanOrEqual(0) }
  })
  it('gets better with everything you add', () => {
    let b = stall({ shop: true })
    for (const k of KIT) { const next = { ...b, kit: [...b.kit, k.id] }; expect(footfall(next) > footfall(b) || pieceFor(next) > pieceFor(b), k.id).toBe(true); b = next }
  })
  it('refuses what you can’t pay for, or have no room for', () => {
    const poor = { ...rich({ shop: stall({ stock: 0 }) }), cash: 100 }
    for (const f of [g.openStall, g.openShop, g.moveUp, g.buyHome, (s: Life) => g.restock(s, 0), (s: Life) => g.improve(s, 'board')]) expect(f(poor)).toBe(poor)
    const full = rich({ shop: stall({ stock: 55 }) })
    expect(g.restock(full, 0)).toBe(full)
    expect(g.improve(full, 'window')).toBe(full)
    expect(g.openShop(rich())).toMatchObject({ path: { shop: null } })
  })
})

describe('homes', () => {
  it('takes the deposit once and the new rent from then on', () => {
    const s = { ...rich(), rentPaid: false }, up = g.moveUp(s)
    expect(up.cash).toBe(s.cash - HOMES[1].deposit - HOMES[1].rent)
    expect(up).toMatchObject({ rentPaid: true, path: { home: 1 } })
    expect(r.rentOf(up)).toBe(HOMES[1].rent)
  })
  it('goes back to the first room when the bigger rent can’t be paid, and to the dorm only without either', () => {
    const sunday = (cash: number) => r.sleep({ ...rich({ home: 1 }, { day: 7 }), cash, rentPaid: false })
    expect(sunday(1600)).toMatchObject({ lodging: 'room', cash: 0, path: { home: 1 }, report: { kept: true } })
    expect(sunday(1599)).toMatchObject({ lodging: 'room', cash: 499, path: { home: 0 }, report: { kept: true, down: true } })
    expect(sunday(900)).toMatchObject({ lodging: 'dorm', cash: 900, path: { home: 0 }, report: { kept: false } })
  })
  it('never asks for rent again once it is bought', () => {
    let s = g.buyHome(rich({ home: 2 }))
    expect(s.cash).toBe(80000 - BUYOUT)
    for (let i = 0; i < 21; i++) s = r.sleep(s)
    expect(s).toMatchObject({ week: 4, lodging: 'room', rentPaid: true, path: { home: 2, owned: true } })
    expect(s.cash).toBe(80000 - BUYOUT)
  })
  it('sells bigger furniture only to bigger homes, and wakes you happier there', () => {
    expect(r.buyThing(rich(), 'sofa').owned).toEqual([])
    const s = r.buyThing(rich({ home: 1 }), 'sofa')
    expect(s.decor.sofa).toBe('sofa')
    expect(cosiness(s.decor, 1)).toBeGreaterThan(cosiness(s.decor, 0))
  })
})

describe('people', () => {
  it('tells every story from beginning to end, a chat a day', () => {
    for (const id of PERSON_IDS) {
      let s = rich(), days = 0
      const heard: string[] = []
      while (!isClose(s.path, id) && days++ < 60) {
        const { life, part } = g.chat(s, id), f = g.favourOf(life, id)
        if (part) heard.push(part.text[0])
        s = life
        if (f?.mark) { expect(g.help(s, id)).toBe(s); s = r.mark(s, f.mark) }
        if (f) s = g.help(s, id)
        s = r.sleep(s)
      }
      expect(heard).toEqual(PEOPLE[id].parts.map((p) => p.text[0]))
      expect(days).toBeGreaterThan(14)
      expect(days).toBeLessThan(25)
    }
  })
  it('counts one chat a day and one gift a week', () => {
    const once = g.chat(rich(), 'joy').life
    expect(g.chat(once, 'joy').life).toBe(once)
    const given = g.give(once, 'joy')
    expect(g.give(given, 'joy')).toBe(given)
    expect(bondOf(given.path, 'joy').heart).toBeGreaterThan(bondOf(once.path, 'joy').heart)
  })
  it('gives what a friend promises', () => {
    const close = (id: PersonId) => rich({ people: { [id]: { heart: PARTS[4], told: 5, chat: 0, gift: 0 } } })
    expect(r.boardTaxi(close('faiez')).cash).toBe(80000)
    expect(r.boardTaxi(rich()).cash).toBe(80000 - r.FARE)
    expect(r.priceOf(close('adams'), thing('chair')!)).toBeLessThan(thing('chair')!.price)
    expect(pieceFor(stall(), 5)).toBeGreaterThan(pieceFor(stall(), 4))
    expect(g.chat({ ...close('nomvula'), food: 40 }, 'nomvula').life.food).toBeGreaterThan(50)
  })
  it('asks only for things the game can notice', () => {
    const known = [...r.MENUS.table.map((m) => `eat:${m.name}`), 'see:flowers', 'see:sea', 'see:top', 'gun']
    for (const p of Object.values(PEOPLE)) for (const { favour } of p.parts) if (favour?.mark) expect(known).toContain(favour.mark)
  })
})

describe('the city book and the week', () => {
  it('gives each page’s prize once, and never sells it', () => {
    for (const page of BOOK) {
      const s = g.advance(rich({ seen: page.entries.map((e) => e.id) }))
      expect(s.owned).toContain(page.gift)
      expect(s.path.pages).toEqual([page.id])
      expect(g.advance(s)).toBe(s)
      expect(r.has(rich(), page.gift)).toBe(false)
      expect(r.buyThing(rich(), page.gift).owned).toEqual([])
    }
    expect(THINGS.filter((t) => t.prize).map((t) => t.id).sort()).toEqual(BOOK.map((p) => p.gift).sort())
  })
  it('keeps a stamp for good, but only for what is in the book', () => {
    const s = r.mark(rich(), 'see:square', 'eat:Coffee', 'stall')
    expect(s.path.seen).toEqual(['see:square'])
    expect(r.sleep(s).path.seen).toEqual(['see:square'])
  })
  it('has a different goal each week, pays for it once, and starts again on Monday', () => {
    for (let w = 1; w < 20; w++) expect(weeklyFor(w)).not.toBe(weeklyFor(w + 1))
    const s = rich(), { count, need } = weeklyFor(1), won = g.advance({ ...s, path: counted(s.path, count, need) })
    expect(won.cash).toBeGreaterThan(s.cash)
    expect(g.advance(won)).toBe(won)
    let t = won
    while (t.week === 1) t = r.sleep(t)
    expect(t.path).toMatchObject({ week: {}, won: false, goals: 1, ate: [] })
  })
})

describe('chapters', () => {
  it('changes nothing until something is reached', () => { const s = r.newLife(1); expect(g.advance(s)).toBe(s) })
  it('ends one at a time, each with its own reading, and calls you something new', () => {
    const all = rich({ rents: 9, work: { stall: 30, taxi: 5, cart: 5 }, seen: BOOK.flatMap((p) => p.entries.map((e) => e.id)) }, { stamps: 3 }), once = g.advance(all)
    expect(once.path).toMatchObject({ chapter: 1, news: 0 })
    expect(titleOf(once)).toBe(CHAPTERS[0].title)
    expect(g.advance(once)).toBe(once)
    expect(g.readNews(once).path.news).toBe(-1)
  })
  it('points somewhere for what is left to do', () => {
    for (let chapter = 0; chapter < CHAPTERS.length; chapter++) expect(nextStep(rich({ chapter }))?.spot, CHAPTERS[chapter].name).toBeTruthy()
    expect(chapterOf(rich({ chapter: CHAPTERS.length }))).toBeNull()
    expect(nextStep(rich({ chapter: CHAPTERS.length }))).toBeNull()
  })
  it('never needs a step that can’t be done', () => { for (const c of CHAPTERS) { expect(c.steps).toHaveLength(4); for (const s of c.steps) expect(stepDone(rich(), s), s.text).toBe(false) } })
})

describe('the street party', () => {
  const end = rich({ chapter: CHAPTERS.length }, { week: 2 })
  it('fills Church Street on its evening only, with the power on', () => {
    for (let day = 1; day <= 7; day++) {
      const s = g.throwParty({ ...end, day, time: 600 })
      if (!isParty(s)) { expect(g.partyBlock({ ...end, day, time: 600 })).toContain('load-shedding'); continue }
      expect(gathering({ ...s, time: NIGHT.opens + 60 })).toBeGreaterThan(0.5)
      expect(powerOn(s.week, s.day, NIGHT.opens + 60)).toBe(true)
      expect(gathering({ ...s, time: 600 })).toBe(0)
      expect(isParty(r.sleep(s))).toBe(false)
      expect(g.throwParty(s)).toBe(s)
    }
  })
  it('is only for those who have finished, and leaves First Thursdays alone', () => {
    const s = { ...rich({ chapter: 3 }), time: 600 }
    expect(g.throwParty(s)).toBe(s)
    const week = [1, 2, 3, 4, 5].find((w) => isFirstThursday(w, 4))!
    expect(gathering({ week, day: 4, time: NIGHT.opens + 60 })).toBeGreaterThan(0.5)
  })
})

it('changes nothing in the week of someone who has none of this', () => {
  let s = { ...r.newLife(9), cash: 4000 }
  for (let i = 0; i < 7; i++) s = r.sleep(s)
  expect(s).toMatchObject({ week: 2, cash: 4000 - r.RENT, lodging: 'room', rentPaid: false })
  expect(s.report).toEqual({ week: 1, earned: 0, food: 0, taxi: 0, rent: r.RENT, bed: 0, things: 0, bonus: 0, clinic: 0, kept: true, cash: 4000 - r.RENT })
})
