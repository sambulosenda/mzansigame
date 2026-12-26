/**
 * The rules of a week on Long Street: time, needs, money, rent.
 * Every function takes a life and returns the next one, so a server can run the same rules later.
 */
import * as coffee from './coffee'
import type { Bar, Cup, Made } from './coffee'
import * as gaatjie from './gaatjie'
import type { Change, Trip } from './gaatjie'
import { CHAPTERS, nextStep } from './chapters'
import { GOODS, answer, meet } from './haggle'
import type { Answer, Customer } from './haggle'
import { NIGHT, TIP, VISIT, isFirstThursday, isParty, openNow } from './nights'
import { ADAMS_OFF, HEART, BUYOUT, HOMES, JOBS as WORK, NEW_PATH, SHOP_PRICE, STALL_PRICE, bondOf, counted, isClose, keeps, raiseOf, readPath, trade } from './path'
import type { Job, Path } from './path'
import type { SpotId } from './places'
import { ALL, BONUS, LIFT, ate, isDone, tasksFor } from './tasks'
import { FIRST_DECOR, FIRST_OUTFIT, FIRST_SELF, canPutAway, cosiness, lift, thing, tidy } from './things'
import type { Decor, Outfit, Self, Thing } from './things'
import { CORNERS, momentAt } from './moments'
import { forecast, powerOn } from './weather'

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export const RENT = 1100, FARE = gaatjie.FARE, DORM = 80, /** A visit to the clinic after a knock. */ CLINIC = 250, START_CASH = 150
export const WAKE = 7 * 60, NOON = 12 * 60, MIDNIGHT = 24 * 60, SUNDAY = 7
export const STALL = { opens: 8 * 60, lastStart: 14 * 60, basePay: 100, customers: 6, minutesEach: 40 }
export const ROUND = { opens: 6 * 60, lastStart: 14 * 60, minutesEach: 32 }
export const CART = { opens: 6.5 * 60, lastStart: 14 * 60, minutesEach: 29 }
/** Below these you are too hungry or tired to start a shift. */
export const FIT = { food: 12, energy: 30 }
export const BEDTIME = 18 * 60

export type Kind = 'wage' | 'food' | 'taxi' | 'rent' | 'bed' | 'things' | 'bonus' | 'clinic' | /** Selling at your own stall, and what your people sold. */ 'sales' | /** Goods, and everything else the business needs. */ 'stock' | /** Deposits, and buying the top floor. */ 'home'
export type Entry = { day: number; kind: Kind; amount: number }
export type Shift = { served: number; customer: Customer; sales: number[]; lost: number; /** At the player's own stall, where they keep the whole price. */ own?: boolean }
export type Week = { week: number; earned: number; food: number; taxi: number; rent: number; bed: number; /** Clothes and furniture. Missing from older saves. */ things?: number; /** For finishing all three daily tasks. Missing from older saves. */ bonus?: number; /** After being knocked over. Missing from older saves. */ clinic?: number; /** Your own business, and moving home. Missing from older saves. */ sales?: number; stock?: number; home?: number; /** Couldn't keep the bigger home, but the old room was still there. */ down?: boolean; kept: boolean; cash: number }

export type Life = {
  v: 1
  seed: number
  week: number
  /** 1 is Monday. */
  day: number
  /** Minutes since midnight. */
  time: number
  cash: number
  food: number; energy: number; mood: number
  lodging: 'room' | 'dorm'
  rentPaid: boolean
  /** Phoned home today. */
  phoned: boolean
  shiftsToday: number
  shift: Shift | null
  /** A round as the gaatjie. */
  trip: Trip | null
  /** A shift at the coffee cart. */
  bar: Bar | null
  /** Clothes and furniture bought so far, by id. */
  owned: string[]
  outfit: Outfit
  self: Self
  /** What stands in the room. It waits in storage while the room is lost. */
  decor: Decor
  /** What the player has done today, for the daily tasks and First Thursdays. */
  did: string[]
  /** Days on which all three tasks were finished. */
  stamps: number
  /** Every change to `cash` this week. */
  ledger: Entry[]
  /** Set when a week ends, until the player has read it. */
  report: Week | null
  /** What is built up over weeks. */
  path: Path
}

export const newLife = (seed: number): Life => ({
  v: 1, seed: seed >>> 0, week: 1, day: 1, time: WAKE + 30, cash: START_CASH, food: 55, energy: 90, mood: 60,
  lodging: 'room', rentPaid: false, phoned: false, shiftsToday: 0, shift: null, trip: null, bar: null, owned: [], outfit: FIRST_OUTFIT, self: FIRST_SELF, decor: FIRST_DECOR, did: [], stamps: 0, ledger: [], report: null, path: NEW_PATH,
})

export const clamp = (v: number) => Math.min(100, Math.max(0, v))

/** The only place cash changes. */
export function pay(s: Life, kind: Kind, amount: number): Life {
  if (s.cash + amount < 0) throw new Error(`Can't pay ${-amount} from ${s.cash}`)
  return { ...s, cash: s.cash + amount, ledger: [...s.ledger, { day: s.day, kind, amount }] }
}

/** Notes that something was done today, and rewards any daily task it finishes. Doing it again changes nothing. */
export function mark(s: Life, ...marks: string[]): Life {
  const fresh = marks.filter((m) => !s.did.includes(m))
  if (!fresh.length) return s
  const did = [...s.did, ...fresh], found = fresh.filter((m) => keeps(m) && !s.path.seen.includes(m)), tasks = tasksFor(s.week, s.day), won = tasks.filter((t) => isDone(t, did) && !isDone(t, s.did)).length
  const next = { ...s, did, mood: clamp(s.mood + won * LIFT), ...(found.length ? { path: { ...s.path, seen: [...s.path.seen, ...found] } } : {}) }
  if (did.includes(ALL) || !tasks.every((t) => isDone(t, did))) return next
  return { ...pay(next, 'bonus', BONUS), did: [...did, ALL], stamps: s.stamps + 1, path: counted(next.path, 'days') }
}

/** Lets time go by and the needs run down. `effort` is extra energy spent. Stops at midnight. */
export function pass(s: Life, minutes: number, effort = 0): Life {
  const m = Math.min(minutes, MIDNIGHT - s.time), h = m / 60, starving = s.food <= 0, hungry = s.food < 20
  return {
    ...s, time: s.time + m, food: clamp(s.food - 5 * h), energy: clamp(s.energy - (starving ? 8 : 2.5) * h - effort), mood: clamp(s.mood - (hungry ? 5 : 2.2) * h),
  }
}

export type Meal = { name: string; price: number; food: number; energy: number; mood: number; /** Time it takes, ten unless it says so. */ minutes?: number; /** Can't be made without electricity. */ hot?: boolean; /** What it looks like on the plate. */ dish?: Dish }
/** What can stand on a table: the first five at Mama Africa, the rest at the other places to eat. */
export type Dish = 'bobotie' | 'samp' | 'hake' | 'malva' | 'tea' | 'cup' | 'glass' | 'plate' | 'salad' | 'sandwich' | 'cake' | 'breakfast' | 'burger' | 'chicken' | 'steak' | 'pizza' | 'wrap' | 'mezze' | 'injera' | 'sushi' | 'bowl' | 'curry' | 'bunny' | 'samoosas' | 'cone' | 'gatsby' | 'vetkoek'
export const MENUS: Record<'cafe' | 'fruit' | 'table' | 'cooker' | 'braai', Meal[]> = {
  // Sold up and down the street: `EATS` says where.
  cafe: [
    { name: 'Half a steak gatsby', price: 60, food: 60, energy: 4, mood: 8, hot: true },
    { name: 'Vetkoek and mince', price: 32, food: 34, energy: 2, mood: 4, hot: true },
    { name: 'Three samoosas', price: 20, food: 20, energy: 0, mood: 3 },
    { name: 'Coffee', price: 25, food: 2, energy: 14, mood: 4, hot: true },
  ],
  fruit: [
    { name: 'Bag of naartjies', price: 15, food: 13, energy: 3, mood: 3 },
    { name: 'Roast mealie', price: 20, food: 22, energy: 0, mood: 2 },
    { name: 'Cold ginger beer', price: 18, food: 4, energy: 7, mood: 5 },
  ],
  // Only on First Thursdays.
  braai: [
    { name: 'Boerewors roll', price: 45, food: 42, energy: 2, mood: 10 },
    { name: 'Two koesisters', price: 16, food: 16, energy: 4, mood: 7 },
    { name: 'Cold ginger beer', price: 18, food: 4, energy: 7, mood: 5 },
  ],
  // Cheap, but it takes your time and needs the power on.
  cooker: [
    { name: 'Pap and chakalaka', price: 14, food: 38, energy: 2, mood: 4, minutes: 40, hot: true },
    { name: 'Eggs on toast', price: 16, food: 28, energy: 2, mood: 3, minutes: 15, hot: true },
    { name: 'Butternut curry and rice', price: 26, food: 58, energy: 3, mood: 9, minutes: 60, hot: true },
  ],
  // Sitting down costs more and takes longer, but nothing lifts your mood like it.
  table: [
    { name: 'Bobotie and yellow rice', price: 95, food: 60, energy: 4, mood: 20, minutes: 45, dish: 'bobotie' },
    { name: 'Umngqusho and lamb stew', price: 85, food: 66, energy: 4, mood: 17, minutes: 45, dish: 'samp' },
    { name: 'Fried hake and slap chips', price: 105, food: 64, energy: 4, mood: 21, minutes: 45, dish: 'hake' },
    { name: 'Malva pudding and custard', price: 45, food: 20, energy: 3, mood: 15, minutes: 20, dish: 'malva' },
    { name: 'Pot of rooibos', price: 24, food: 2, energy: 9, mood: 8, minutes: 15, dish: 'tea' },
  ],
}

/** `stamp` is the page of the city book for the place it was eaten at. */
export function eat(s: Life, meal: Meal, stamp?: string): Life {
  const t = pass(pay(s, 'food', -meal.price), meal.minutes ?? 10)
  const path = stamp && !t.path.ate.includes(stamp) ? counted({ ...t.path, ate: [...t.path.ate, stamp] }, 'places') : t.path
  return mark({ ...t, path, food: clamp(t.food + meal.food), energy: clamp(t.energy + meal.energy), mood: clamp(t.mood + meal.mood) }, ate(meal.name), ...(stamp ? [stamp] : []))
}

/** Too hungry to work and too poor to eat would be a dead end, so whoever you work for shares their lunch. */
export const broke = (s: Life) => s.food < FIT.food && s.cash < 20

const JOBS = { stall: { ...STALL, early: 'The stall opens at' }, taxi: { ...ROUND, early: 'The first round is at' }, cart: { ...CART, early: 'The coffee cart opens at' } }
/** Why a shift can't start now, or null when it can. */
export function shiftBlock(s: Life, job: keyof typeof JOBS = 'stall'): string | null {
  const { opens, lastStart, early } = JOBS[job]
  if (s.time < opens) return `${early} ${clock(opens)}.`
  if (s.time > lastStart) return `Too late to start today. Shifts start before ${clock(lastStart)}.`
  if (s.food < FIT.food && !broke(s)) return 'You’re too hungry to work. Eat something first.'
  if (s.energy < FIT.energy) return 'You’re too tired to work. Get some rest first.'
  return null
}

/** A repeatable random number, kept in the save so reloading can't reroll a customer. */
function roller(s: Life) {
  let seed = s.seed
  const random = () => {
    seed = (seed + 0x6d2b79f5) >>> 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return { random, seed: () => seed }
}

/** Counts a finished shift: towards the next promotion, the week's goal, and how well the boss knows you. */
function worked(s: Life, job: Job, pay: number): Life {
  const id = WORK.find((j) => j.id === job)!.boss, bond = bondOf(s.path, id), path = counted(counted(s.path, 'shifts'), 'earned', pay)
  return { ...s, path: { ...path, work: { ...path.work, [job]: path.work[job] + 1 }, people: { ...path.people, [id]: { ...bond, heart: bond.heart + HEART.shift } } } }
}
/** What the last wage came to. */
export const lastPay = (s: Life) => s.ledger.findLast((e) => e.kind === 'wage')?.amount ?? 0
/** What a promotion adds to a shift's pay. */
export const raise = (s: Life, job: Job, amount: number) => raiseOf(s.path.work[job], amount)

/** Behind Auntie Joy's table, or your own if there is anything on it to sell. */
export function startShift(s: Life, own = false): Life {
  if (shiftBlock(s) || s.shift || s.trip || s.bar || (own && !s.path.shop?.stock)) return s
  const r = roller(s), shift: Shift = { ...openShift(r.random, s.mood), ...(own ? { own } : {}) }
  return { ...s, food: broke(s) ? 35 : s.food, seed: r.seed(), shift }
}
export const openShift = (random: () => number, mood: number): Shift => ({ served: 0, customer: meet(random, mood), sales: [], lost: 0 })

/** Your half of what a sale made above cost. */
export const cut = (good: number, price: number) => Math.max(0, Math.round((price - GOODS[good].cost) / 2))
export const shiftPay = (shift: Shift) => (shift.own ? 0 : STALL.basePay) + shift.sales.reduce((a, b) => a + b, 0)
export const shiftOver = (shift: Shift) => shift.served >= STALL.customers

/** One answer to the customer at the stall. Once they buy or walk off, the next one is there. */
export function sell(shift: Shift, a: Answer, random: () => number, mood: number): { shift: Shift; result: ReturnType<typeof answer> } | null {
  if (shiftOver(shift)) return null
  const result = answer(shift.customer, a)
  if ('customer' in result) return { result, shift: { ...shift, customer: result.customer } }
  const sold = 'sold' in result, served = shift.served + 1, customer = served < STALL.customers ? meet(random, mood) : shift.customer
  return { result, shift: { served, customer, sales: sold ? [...shift.sales, cut(shift.customer.good, result.sold)] : shift.sales, lost: shift.lost + (sold ? 0 : 1) } }
}

export function serve(s: Life, a: Answer): { life: Life; result: ReturnType<typeof answer> } | null {
  if (!s.shift) return null
  const t = pass(s, STALL.minutesEach, 4.5), r = roller(s), out = sell(s.shift, a, r.random, t.mood)
  if (!out) return null
  const { result } = out
  let shift: Shift = s.shift.own ? { ...out.shift, own: true } : out.shift, path = t.path
  if (shift.own && path.shop && 'sold' in result) {
    // Your own goods, so the whole price is yours. With the table empty there is nobody left to serve.
    const stock = path.shop.stock - 1
    path = { ...path, shop: { ...path.shop, stock, sold: path.shop.sold + 1 } }
    shift = { ...shift, sales: [...shift.sales.slice(0, -1), result.sold], served: stock ? shift.served : STALL.customers }
  }
  if ('customer' in result) return { result, life: { ...s, shift } }
  return { result, life: { ...t, seed: r.seed(), mood: clamp(t.mood + ('sold' in result ? 1 : -2)), shift, path } }
}

export function endShift(s: Life): Life {
  if (!s.shift || !shiftOver(s.shift)) return s
  const base = shiftPay(s.shift), good = s.shift.sales.length >= 4 ? ['stall:good'] : [], done = { shift: null, shiftsToday: s.shiftsToday + 1 }, sold = counted(s.path, 'sold', s.shift.sales.length)
  if (s.shift.own) return mark({ ...(base ? pay(s, 'sales', base) : s), ...done, path: counted(counted(sold, 'shifts'), 'earned', base) }, ...good)
  const total = base + raise(s, 'stall', base)
  return mark(worked({ ...pay(s, 'wage', total), ...done, path: sold }, 'stall', total), 'stall', ...good)
}

export function startTrip(s: Life): Life {
  if (shiftBlock(s, 'taxi') || s.shift || s.trip || s.bar) return s
  const r = roller(s), trip = gaatjie.openTrip(r.random)
  return { ...s, food: broke(s) ? 35 : s.food, seed: r.seed(), trip }
}

export function callOut(s: Life) {
  if (!s.trip || !gaatjie.canCall(s.trip)) return null
  const r = roller(s), { trip, came, left } = gaatjie.call(s.trip, r.random, s.mood)
  return { life: { ...pass(s, 2, 0.4), seed: r.seed(), trip }, came, left }
}

export function pullOff(s: Life): Life {
  if (!s.trip || s.trip.moving) return s
  const r = roller(s), trip = gaatjie.depart(s.trip, r.random)
  return { ...s, seed: r.seed(), trip }
}

export function handBack(s: Life, amount: number): { life: Life; result: Change } | null {
  const out = s.trip && gaatjie.giveChange(s.trip, amount)
  if (!out) return null
  return { result: out.result, life: { ...s, trip: out.trip, mood: clamp(s.mood + (out.result === 'right' ? 0.5 : -1.5)) } }
}

export function reachStop(s: Life) {
  if (!s.trip?.moving) return null
  const { trip, off, gone } = gaatjie.arrive(s.trip)
  return { life: { ...pass(s, ROUND.minutesEach, 4), trip }, off, gone }
}

export function endTrip(s: Life): Life {
  if (!s.trip || !gaatjie.tripOver(s.trip) || s.trip.hands.length) return s
  const base = gaatjie.tripPay(s.trip), total = base + raise(s, 'taxi', base)
  return mark(worked({ ...pay(s, 'wage', total), trip: null, shiftsToday: s.shiftsToday + 1, path: counted(s.path, 'riders', s.trip.carried) }, 'taxi', total), 'taxi')
}

export function startBar(s: Life): Life {
  if (shiftBlock(s, 'cart') || s.shift || s.trip || s.bar) return s
  const r = roller(s), order = coffee.nextOrder(r.random, 0)
  return { ...s, food: broke(s) ? 35 : s.food, seed: r.seed(), bar: { served: 0, order, tips: [], lost: 0 } }
}

/** Hands a cup to whoever is next. `at` is where the dial was stopped. */
export function handCup(s: Life, cup: Cup, at: number): { life: Life; made: Made; tip: number } | null {
  if (!s.bar || coffee.barOver(s.bar)) return null
  const { bar } = s, made = coffee.hand(bar.order, cup, at)
  if (made === 'wrong') { const t = pass(s, 5, 0.5); return { made, tip: 0, life: { ...t, mood: clamp(t.mood - 1.5), bar: { ...bar, order: { ...bar.order, again: true } } } } }
  const tip = made === 'gone' ? 0 : coffee.tipFor(made, bar.order.again, s.mood), t = pass(s, CART.minutesEach, 3.4), r = roller(s), served = bar.served + 1
  const order = served < coffee.CUSTOMERS ? coffee.nextOrder(r.random, served) : bar.order
  return {
    made, tip, life: {
      ...t, seed: r.seed(), path: made === 'perfect' ? counted(t.path, 'cups') : t.path, mood: clamp(t.mood + (made === 'perfect' ? 1.5 : made === 'gone' ? -2 : 0.5)),
      bar: { served, order, tips: made === 'gone' ? bar.tips : [...bar.tips, tip], lost: bar.lost + (made === 'gone' ? 1 : 0) },
    },
  }
}

export function endBar(s: Life): Life {
  if (!s.bar || !coffee.barOver(s.bar)) return s
  const base = coffee.barPay(s.bar), total = base + raise(s, 'cart', base)
  return mark(worked({ ...pay(s, 'wage', total), bar: null, shiftsToday: s.shiftsToday + 1 }, 'cart', total), 'cart', ...(s.bar.lost ? [] : ['cart:good']))
}

/** Uncle Faiez's friends don't pay. */
export const fareOf = (s: Life) => (isClose(s.path, 'faiez') ? 0 : FARE)
const fared = (s: Life, fare: number) => (fare ? pay(s, 'taxi', -fare) : s)
export const boardTaxi = (s: Life): Life => mark(fared(s, fareOf(s)), 'ride')

/** Minutes between Long Street and Sea Point, waiting included. */
export const FAR = 25
/** A taxi to another part of the city. Nobody is left stranded: with less than the fare, the driver takes what there is. */
export const rideFar = (s: Life): Life => pass(mark(fared(s, Math.min(fareOf(s), s.cash)), 'ride'), FAR)
const SEA_AIR = 8
/** The sea lifts everyone's mood, once a day. */
export function seaAir(s: Life): Life {
  if (s.did.includes('see:sea')) return s
  const t = mark(s, 'see:sea')
  return { ...t, mood: clamp(t.mood + SEA_AIR) }
}

/** Pays the week's rent, or a week up front to get a lost room back. */
export const payRent = (s: Life): Life => (s.rentPaid || s.cash < rentOf(s) ? s : { ...pay(s, 'rent', -rentOf(s)), rentPaid: true, lodging: 'room', path: { ...s.path, rents: s.path.rents + 1 } })
/** What a week in the player's home costs. Someone in the dorm gets the first room back, whatever they had before. */
export const rentOf = (s: Life) => (s.path.owned ? 0 : HOMES[s.path.home].rent)

export const phoneHome = (s: Life): Life => {
  if (s.phoned) return s
  const t = pass(s, 20)
  return mark({ ...t, phoned: true, mood: clamp(t.mood + 14) }, 'phone')
}

/** Looks round a gallery on a First Thursday. Each one lifts your mood once a night. */
export function visit(s: Life, gallery: number): Life {
  const m = `gallery${gallery}`
  if (!openNow(s) || s.did.includes(m)) return s
  const t = pass(s, VISIT.minutes, 1)
  return mark({ ...t, mood: clamp(t.mood + VISIT.mood) }, m, 'live:night')
}
/** Puts a note in the band's hat and stays for a song, once a night. */
export function tipBand(s: Life): Life {
  if (!openNow(s) || s.did.includes('band') || s.cash < TIP.price) return s
  const t = pass(pay(s, 'things', -TIP.price), TIP.minutes)
  return mark({ ...t, mood: clamp(t.mood + TIP.mood) }, 'band')
}

/** Stumbling after a car clips you. It never tires you so much that you drop off on the road. */
export const clipped = (s: Life): Life => ({ ...s, energy: Math.min(s.energy, Math.max(5, s.energy - 8)), mood: clamp(s.mood - 7) })
/** Minutes a clinic visit takes. They let you out before midnight. */
const VISITING = 180, OUT_BY = 23.5 * 60
/** Being checked over at the clinic. Nobody is turned away: those who can't pay it all pay what they have. */
export function clinic(s: Life): Life {
  const t = pass(s, Math.max(0, Math.min(VISITING, OUT_BY - s.time))), fee = Math.min(CLINIC, s.cash)
  return { ...(fee ? pay(t, 'clinic', -fee) : t), energy: Math.min(s.energy, Math.max(20, t.energy - 10)), mood: clamp(t.mood - 14) }
}

export const nap = (s: Life): Life => {
  const t = pass(s, 120)
  return { ...t, energy: clamp(t.energy + napGain(s)) }
}
/** A good mattress makes a rest worth more. It is only in your own room. */
export const napGain = (s: Life) => (s.lodging === 'room' && s.decor.bed !== FIRST_DECOR.bed ? 40 : 25)

export const has = (s: Life, id: string) => { const t = thing(id); return (!t?.price && !t?.prize) || s.owned.includes(id) }
/** What something costs this player. Mr Adams looks after his friends. */
export const priceOf = (s: Life, t: Thing) => (t.kind === 'room' && t.gallery === undefined && isClose(s.path, 'adams') ? Math.round(t.price * (1 - ADAMS_OFF)) : t.price)
/** Buys something and puts it on, or puts it in the room. */
export function buyThing(s: Life, id: string): Life {
  const t = thing(id)
  if (!t || t.prize || has(s, id) || s.cash < priceOf(s, t) || (t.kind === 'room' && (t.floor ?? 0) > s.path.home)) return s
  const paid = pay(s, 'things', -priceOf(s, t))
  return useThing({ ...paid, owned: [...s.owned, id], mood: clamp(s.mood + lift(t)) }, id)
}
/** Puts on, or puts out, something you own. */
export function useThing(s: Life, id: string): Life {
  const t = thing(id)
  if (!t || !has(s, id)) return s
  return t.kind === 'clothes' ? { ...s, outfit: { ...s.outfit, [t.slot]: id } } : { ...s, decor: { ...s.decor, [t.slot]: id } }
}
export function putAway(s: Life, id: string): Life {
  const t = thing(id)
  if (!t || t.kind !== 'room' || !canPutAway(t) || s.decor[t.slot] !== id) return s
  const { [t.slot]: _, ...decor } = s.decor
  return { ...s, decor }
}

export const canSleep = (s: Life) => s.time >= BEDTIME || s.energy < 35

function closeWeek(s: Life): Life {
  const tried = s.rentPaid ? s : payRent(s)
  // Someone who can't keep a bigger home goes back down to the first room, if they can pay for that.
  const down = !tried.rentPaid && s.path.home > 0, paid = down ? payRent({ ...s, path: { ...s.path, home: 0 } }) : tried, kept = paid.rentPaid
  const sum = (kind: Kind) => Math.abs(paid.ledger.filter((e) => e.kind === kind).reduce((a, e) => a + e.amount, 0))
  return {
    ...paid, lodging: kept ? 'room' : 'dorm', week: s.week + 1, day: 1, rentPaid: paid.path.owned, ledger: [], path: { ...paid.path, week: {}, ate: [], won: false },
    report: { week: s.week, earned: sum('wage'), food: sum('food'), taxi: sum('taxi'), rent: sum('rent'), bed: sum('bed'), things: sum('things'), bonus: sum('bonus'), clinic: sum('clinic'), ...(paid.path.shop || sum('home') ? { sales: paid.ledger.filter((e) => e.kind === 'sales').reduce((a, e) => a + e.amount, 0), stock: sum('stock'), home: sum('home') } : {}), ...(down ? { down } : {}), kept, cash: paid.cash },
  }
}

/** Whoever works for you counts up, pays themselves and the pitch, and leaves you the rest. */
function shutUp(s: Life): Life {
  if (!s.path.shop) return s
  const r = roller(s), { shop, night } = trade(s.path.shop, s.day, forecast(s.week, s.day), r.random, bondOf(s.path, 'joy').told), left = night ? night.takings - night.wages - night.pitch : 0
  return { ...(left ? pay(s, 'sales', left) : s), seed: r.seed(), path: { ...s.path, shop } }
}

/** Sleeps to the next morning. `rough` is dropping off wherever you were, which costs you. */
export function sleep(before: Life, rough = false): Life {
  const s = shutUp(before)
  const dorm = s.lodging === 'dorm', bed = dorm && s.cash >= DORM ? pay(s, 'bed', -DORM) : s
  const good = rough ? 65 : dorm ? 82 : 100
  const morning: Life = {
    ...bed, food: clamp(s.food - 14), energy: s.food < 10 ? good - 25 : good, mood: clamp(s.mood + (rough ? -12 : dorm ? 0 : 8 + cosiness(s.decor, s.path.home))),
    time: rough ? WAKE + 120 : WAKE, phoned: false, shiftsToday: 0, did: [], shift: null, trip: null, bar: null,
  }
  return s.day === 7 ? closeWeek(morning) : { ...morning, day: s.day + 1 }
}

/** During load-shedding the café sells only what is already made. The restaurant has a generator, and the fruit stall cooks on coals. */
export const canMake = (s: Life, meal: Meal) => !meal.hot || powerOn(s.week, s.day, s.time)

/** The fruit stall. */
export const SHOPS = { opens: 7 * 60, closes: 21 * 60 }
/** The clothes shop and the furniture shop. */
export const STORES = { opens: 9 * 60, closes: 18 * 60 }
export const storeOpen = (time: number) => time >= STORES.opens && time < STORES.closes
export const shopOpen = (time: number) => time >= SHOPS.opens && time <= SHOPS.closes

export type Goal = { text: string; spot: 'work' | 'cafe' | 'home' | 'shops' | 'gallery'; /** One place in particular. */ id?: SpotId; /** Nothing presses, so no arrow: the day's tasks have ideas. */ free?: boolean }
/** The next useful thing to do, for the pointer on screen. */
/** The jobs you can start now. Before any has opened, the first to open. */
export const hiring = (time: number) => {
  const open = ([['stall', STALL], ['crew', ROUND], ['cart', CART]] as const).filter(([, { opens, lastStart }]) => time >= opens && time <= lastStart).map(([id]) => id)
  return open.length ? open : (['crew'] as const)
}

export function goal(s: Life): Goal {
  if (s.food < 30 && s.cash >= 20 && s.time < 21 * 60) return { text: 'Get something to eat', spot: 'cafe' }
  if (s.energy >= 15 && isParty(s) && s.time >= 16.5 * 60 && s.time < 20.75 * 60) return { text: s.time < NIGHT.opens ? `Your street party starts at ${clock(NIGHT.opens)}` : 'Go to your street party', spot: 'gallery', id: 'braai' }
  if (s.energy >= 15 && isFirstThursday(s.week, s.day) && s.time >= 16.5 * 60 && s.time < 20.75 * 60) {
    const seen = s.did.filter((m) => m.startsWith('gallery')).length
    if (seen < 4) return { text: seen ? 'Visit another gallery' : 'It’s First Thursdays: visit a gallery', spot: 'gallery' }
  }
  if (s.energy < FIT.energy || s.time >= BEDTIME) return { text: 'Go home and sleep', spot: 'home' }
  if (s.lodging === 'dorm' && s.cash >= rentOf(s)) return { text: 'Pay a week’s rent to get your room back', spot: 'home' }
  if (!s.rentPaid && s.cash >= rentOf(s) + 100) return { text: 'Go home and pay the rent', spot: 'home' }
  if (s.rentPaid && !s.owned.length && s.shiftsToday && s.cash >= 250 && storeOpen(s.time)) return { text: 'Treat yourself to clothes or something for your room', spot: 'shops' }
  if (s.time <= STALL.lastStart && !s.shiftsToday) return { text: 'Work a shift', spot: 'work' }
  // With a day's work done, the next thing in the longer story.
  const next = nextStep(s)
  if (next && ready(s, next.spot)) return { text: next.step.text, spot: 'work', id: next.spot }
  if (s.time <= STALL.lastStart) return { text: 'Work another shift, or explore', spot: 'work' }
  // Too late for work and too early for bed: time for whoever is about.
  const about = momentAt(s)
  if (about) return { text: `See what’s happening at ${CORNERS[about.moment.at]}`, spot: 'home', id: 'moment' }
  return { text: tasksFor(s.week, s.day).every((t) => isDone(t, s.did)) ? 'Free until evening: explore, or rest at home' : 'Free until evening', spot: 'home', free: true }
}
/** Something can be done there now: it is open, and what it takes is in your pocket. */
function ready(s: Life, spot: SpotId) {
  const { shop, home } = s.path, early = s.time <= STALL.lastStart
  if (spot === 'home') return home === 2 ? s.cash >= BUYOUT : !!HOMES[home + 1] && s.cash >= HOMES[home + 1].deposit + HOMES[home + 1].rent
  if (spot === 'mine') return shop ? early && shop.stock > 0 : s.cash >= STALL_PRICE + (s.rentPaid ? 0 : rentOf(s))
  if (spot === 'shop') return !!shop && s.cash >= SHOP_PRICE + (s.rentPaid ? 0 : rentOf(s))
  if (spot === 'stall' || spot === 'crew' || spot === 'cart') return early
  if (spot === 'furniture') return storeOpen(s.time) && s.cash >= 250 + (s.rentPaid ? 0 : rentOf(s))
  if (spot.startsWith('food') || spot === 'eat') return s.food < 70 && s.cash >= 150 && s.time >= 11 * 60 && s.time < 21 * 60
  return true
}

export const clock = (time: number) => {
  const t = Math.floor(time) % MIDNIGHT
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}
export const rand = (v: number) => `R${Math.round(v)}`

const numbers = (o: unknown, keys: string[]) => !!o && typeof o === 'object' && keys.every((k) => Number.isFinite((o as Record<string, unknown>)[k]))
const goodShift = (s: Shift) =>
  numbers(s, ['served', 'lost']) && Array.isArray(s.sales) && s.sales.every(Number.isFinite)
  && numbers(s.customer, ['good', 'offer', 'most', 'patience', 'ask']) && !!GOODS[s.customer.good] && typeof s.customer.line === 'string'

/** Reads a save back, or null when it is missing, damaged or from another version. */
export function readLife(text: string | null): Life | null {
  try {
    const s = JSON.parse(text ?? 'null') as Life | null, blank = newLife(0)
    if (!s || s.v !== 1) return null
    for (const k of ['seed', 'week', 'day', 'time', 'cash', 'food', 'energy', 'mood'] as const) if (!Number.isFinite(s[k])) return null
    if (!Number.isInteger(s.week) || s.week < 1 || !Number.isInteger(s.day) || s.day < 1 || s.day > 7 || s.cash < 0 || s.time < 0 || s.time > MIDNIGHT || !Array.isArray(s.ledger)) return null
    if (!s.ledger.every((e) => numbers(e, ['day', 'amount']) && typeof e.kind === 'string')) return null
    if (s.lodging !== undefined && s.lodging !== 'room' && s.lodging !== 'dorm') return null
    if (s.shift && !goodShift(s.shift)) return null
    if (s.trip && (s.shift || !gaatjie.goodTrip(s.trip))) return null
    if (s.bar && (s.shift || s.trip || !coffee.goodBar(s.bar))) return null
    if (s.path && typeof s.path !== 'object') return null
    if (s.report && !numbers(s.report, ['week', 'earned', 'food', 'taxi', 'rent', 'bed', 'cash'])) return null
    if (s.did !== undefined && !(Array.isArray(s.did) && s.did.every((d) => typeof d === 'string'))) return null
    if (s.stamps !== undefined && !(Number.isInteger(s.stamps) && s.stamps >= 0)) return null
    return { ...blank, ...s, ...tidy(s.owned, s.outfit, s.self, s.decor), path: readPath(s.path, s.week, CHAPTERS.length) }
  } catch { return null }
}
