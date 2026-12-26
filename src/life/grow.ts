/** Everything that moves a player's longer story along: chats, gifts, the business, a better home, and finishing a chapter. */
import { CHAPTERS, FINALE, chapterOf, stepDone } from './chapters'
import { BOOK, BOXES, BUYOUT, FIRST_BOX, GIFT, HEART, HOMES, KIT, NAMES, PAINTS, PARTS, SHELF, SHOP_PRICE, STALL_PRICE, STORY, WEEKLY_PAY, bondOf, counted, dayNumber, filled, isClose, weeklyFor } from './path'
import type { Kit, Path, PersonId, Shop } from './path'
import { clamp, mark, pass, pay, payRent } from './rules'
import type { Life } from './rules'
import { PEOPLE } from './stories'
import { forecast } from './weather'
import type { Favour, Part } from './stories'
import { MOMENTS, affords, stopMark } from './moments'
import type { Part as DayPart, Reply } from './moments'

const step = (s: Life, path: Partial<Path>): Life => ({ ...s, path: { ...s.path, ...path } })
const bond = (s: Life, id: PersonId, change: Partial<ReturnType<typeof bondOf>>): Life => step(s, { people: { ...s.path.people, [id]: { ...bondOf(s.path, id), ...change } } })

// People

/** The part of their story that is next, if you are close enough and nothing they asked for is still open. */
export function nextPart(s: Life, id: PersonId): Part | null {
  const { told, heart } = bondOf(s.path, id)
  return told < STORY && heart >= PARTS[told] && !favourOf(s, id) ? PEOPLE[id].parts[told] : null
}
/** What they have asked of you and you haven't done yet. */
export function favourOf(s: Life, id: PersonId): Favour | null {
  const { told } = bondOf(s.path, id), favour = told ? PEOPLE[id].parts[told - 1].favour : undefined
  return favour && !s.path.helped.includes(id) ? favour : null
}
export const canHelp = (s: Life, f: Favour) => (!f.mark || s.did.includes(f.mark)) && s.cash >= (f.price ?? 0)

/** Stops for a chat. The first one of the day brings you closer, and may bring the next part of their story. */
export function chat(s: Life, id: PersonId): { life: Life; part: Part | null } {
  const today = dayNumber(s)
  if (bondOf(s.path, id).chat === today) return { life: s, part: null }
  let next = pass(s, 10)
  next = bond(next, id, { heart: bondOf(s.path, id).heart + HEART.chat, chat: today })
  next = { ...next, mood: clamp(next.mood + 4), path: counted(next.path, 'chats') }
  if (isClose(s.path, id)) {
    if (id === 'lindiwe') next = { ...next, energy: clamp(next.energy + 15) }
    if (id === 'nomvula') next = { ...next, food: clamp(next.food + 15) }
  }
  const part = nextPart(next, id)
  return { part, life: part ? bond(next, id, { told: bondOf(next.path, id).told + 1 }) : next }
}
export const canGive = (s: Life, id: PersonId) => s.cash >= GIFT && bondOf(s.path, id).gift !== s.week
export function give(s: Life, id: PersonId): Life {
  if (!canGive(s, id)) return s
  return bond({ ...pay(s, 'things', -GIFT), mood: clamp(s.mood + 3) }, id, { heart: bondOf(s.path, id).heart + HEART.gift, gift: s.week })
}
export function help(s: Life, id: PersonId): Life {
  const f = favourOf(s, id)
  if (!f || !canHelp(s, f)) return s
  const paid = f.price ? pay(s, 'things', -f.price) : s
  return bond({ ...step(paid, { helped: [...s.path.helped, id] }), mood: clamp(s.mood + 8) }, id, { heart: bondOf(s.path, id).heart + HEART.favour })
}

/** What an answer costs and brings. Talking to the same person again waits for `done`, the mark it leaves. */
export function passTime(s: Life, r: Reply | undefined, done: string): Life {
  if (!r || !affords(s.cash, r) || s.did.includes(done)) return s
  const t = pass(r.cost ? pay(s, 'things', -r.cost) : s, r.minutes)
  return mark({ ...t, mood: clamp(t.mood + r.mood), food: clamp(t.food + (r.food ?? 0)), energy: clamp(t.energy + (r.energy ?? 0)) }, done)
}
/** Answers someone who stopped you in the street. They remember which answer it was. */
export function meet(s: Life, id: string, answer: number, part: DayPart): Life {
  const next = passTime(s, MOMENTS.find((m) => m.id === id)?.replies[answer], stopMark(part))
  return next === s ? s : step(next, { met: { ...s.path.met, [id]: [dayNumber(s), answer] } })
}

// The business

const trading = (s: Life, change: Partial<Shop>): Life => step(s, { shop: { ...s.path.shop!, ...change } })
export function openStall(s: Life): Life {
  if (s.path.shop || s.cash < STALL_PRICE) return s
  return step(pay(s, 'stock', -STALL_PRICE), { shop: { name: s.seed % NAMES.length, paint: s.seed % PAINTS.length, stock: FIRST_BOX, helper: false, kit: [], shop: false, sold: 0, last: null } })
}
export function openShop(s: Life): Life {
  if (!s.path.shop || s.path.shop.shop || s.cash < SHOP_PRICE) return s
  return trading(pay(s, 'stock', -SHOP_PRICE), { shop: true, helper: true, stock: Math.min(SHELF.shop, s.path.shop.stock + 60) })
}
export const shelfOf = (b: Shop) => (b.shop ? SHELF.shop : SHELF.stall)
export function restock(s: Life, box: number): Life {
  const b = s.path.shop, o = BOXES[box]
  if (!b || !o || s.cash < o.price || b.stock + o.pieces > shelfOf(b)) return s
  return trading(pay(s, 'stock', -o.price), { stock: b.stock + o.pieces })
}
export function improve(s: Life, id: Kit): Life {
  const b = s.path.shop, k = KIT.find((o) => o.id === id)
  if (!b || !k || b.kit.includes(id) || (k.shop && !b.shop) || s.cash < k.price) return s
  return trading(pay(s, 'stock', -k.price), { kit: [...b.kit, id] })
}
export const hireHelp = (s: Life, helper: boolean): Life => (s.path.shop ? trading(s, { helper }) : s)
export const paint = (s: Life, to: Partial<Pick<Shop, 'name' | 'paint'>>): Life => (s.path.shop ? trading(s, to) : s)

// Homes

/** Moves up a floor. The deposit is paid now, with this week's rent if it wasn't yet. */
export const moveCost = (s: Life) => { const up = HOMES[s.path.home + 1]; return up ? up.deposit + (s.rentPaid ? 0 : up.rent) : 0 }
export function moveUp(s: Life): Life {
  const up = s.path.home + 1
  if (!HOMES[up] || s.lodging !== 'room' || s.cash < moveCost(s)) return s
  return payRent(step(pay(s, 'home', -HOMES[up].deposit), { home: up as Path['home'] }))
}
export function buyHome(s: Life): Life {
  if (s.path.home !== 2 || s.path.owned || s.lodging !== 'room' || s.cash < BUYOUT) return s
  return { ...step(pay(s, 'home', -BUYOUT), { owned: true }), rentPaid: true }
}

// The party

export const PARTY = 1500
/** Nobody wants a street party with the lights out. */
const dark = ({ week, day }: { week: number; day: number }) => (forecast(week, day).outage?.to ?? 0) > 17 * 60
/** The first evening from now with the power on. */
function nextEvening(s: Life) {
  let n = dayNumber(s) + (s.time > 18 * 60 ? 1 : 0)
  while (dark({ week: Math.floor((n - 1) / 7) + 1, day: ((n - 1) % 7) + 1 })) n++
  return n
}
/** What it takes to close Church Street for an evening. The first is on the street, at the end of the last chapter. */
export const partyBlock = (s: Life): string | null => (s.path.party === dayNumber(s) ? 'It’s tonight!' : dark(s) ? 'There’s load-shedding tonight. Pick another evening.' : s.time > 16 * 60 ? 'Too late to ask people for tonight. Try before 16:00.' : s.cash < PARTY ? `You need R${PARTY} for the food and the band.` : null)
export const throwParty = (s: Life): Life => (s.path.chapter <= FINALE || partyBlock(s) ? s : step(pay(s, 'things', -PARTY), { party: dayNumber(s) }))

/** Rewards whatever has been reached: the week's goal, a full page of the city book, the chapter. Changes nothing when nothing has. */
export function advance(s: Life): Life {
  let t = s
  const goal = weeklyFor(t.week)
  if (!t.path.won && (t.path.week[goal.count] ?? 0) >= goal.need) t = step(pay(t, 'bonus', WEEKLY_PAY), { won: true, goals: t.path.goals + 1 })
  // Prints bought before there was a book count too.
  const prints = BOOK.find((p) => p.id === 'art')!.entries.map((e) => e.id).filter((id) => t.owned.includes(id.slice(4)) && !t.path.seen.includes(id))
  if (prints.length) t = mark(t, ...prints)
  for (const page of BOOK) if (!t.path.pages.includes(page.id) && filled(page, t.path.seen) === page.entries.length) t = { ...step(t, { pages: [...t.path.pages, page.id] }), owned: [...new Set([...t.owned, page.gift])] }
  const now = chapterOf(t)
  // One ending at a time, so nobody misses one.
  if (!now || t.path.news >= 0 || !now.steps.every((x) => stepDone(t, x))) return t
  const n = t.path.chapter, last = n === FINALE
  return { ...step(pay(t, 'bonus', now.pay), { chapter: n + 1, news: n, ...(last ? { party: nextEvening(t) } : {}) }), mood: clamp(t.mood + 20) }
}
export const readNews = (s: Life): Life => step(s, { news: -1 })
export const TOTAL = CHAPTERS.length
