/**
 * What a player builds up over weeks: promotions, a business, a better home, friends and a book of the city.
 * Only lists, sums and looking things up in here. `rules.ts` keeps it in the life, and `grow.ts` changes it for money.
 */
import { EATERIES, PLACES_TO_EAT, TOP_CAFE } from '../city/listing'
import type { SpotId } from './places'
import { GALLERIES } from './nights'
import { readMet } from './moments'
import type { Met } from './moments'
import type { Forecast } from './weather'

/** Everything drawn at random goes through one of these, so a save can repeat it. */
type Random = () => number

// Promotions

export type Job = 'stall' | 'taxi' | 'cart'
export const JOBS: { id: Job; boss: PersonId; name: string; spot: SpotId }[] = [
  { id: 'stall', boss: 'joy', name: 'Market stall', spot: 'stall' }, { id: 'taxi', boss: 'faiez', name: 'Taxi rounds', spot: 'crew' }, { id: 'cart', boss: 'lindiwe', name: 'Coffee cart', spot: 'cart' },
]
/** Shifts it takes to be promoted, and what it adds to the pay. */
export const RANKS = [{ from: 0, name: 'New', raise: 0 }, { from: 4, name: 'Regular', raise: 0.1 }, { from: 12, name: 'Trusted', raise: 0.2 }, { from: 25, name: 'Right hand', raise: 0.35 }]
export const rankOf = (shifts: number) => RANKS.reduce((best, r, i) => (shifts >= r.from ? i : best), 0)
export const raiseOf = (shifts: number, pay: number) => Math.round(pay * RANKS[rankOf(shifts)].raise)

// Homes

export type Home = 0 | 1 | 2
/** Three homes in the same building, each higher up. `deposit` is paid once, `cosy` is mood each morning. */
export const HOMES = [
  { name: 'Your room', short: 'room', rent: 1100, deposit: 0, cosy: 0, about: 'One window, one bed, and the mountain.' },
  { name: 'The flat upstairs', short: 'flat', rent: 1600, deposit: 3500, cosy: 5, about: 'Twice the space, a kitchen of its own, and room for a sofa, a table and a bookshelf.' },
  { name: 'The top floor', short: 'top floor', rent: 2400, deposit: 9000, cosy: 10, about: 'Glass from wall to wall, with Table Mountain filling it. You can buy it one day.' },
] as const
/** What the top floor costs to own. After that there is no rent. */
export const BUYOUT = 45000

// The business

export type Kit = 'board' | 'lights' | 'machine' | 'makers' | 'window' | 'online'
export type Shop = { /** Which of NAMES. */ name: number; /** Which of PAINTS. */ paint: number; /** Pieces waiting to be sold. */ stock: number; helper: boolean; kit: Kit[]; /** The shop on Long Street, as well as the stall. */ shop: boolean; /** Pieces sold since the start. */ sold: number; /** How yesterday went without you. */ last: Night | null }
export type Night = { sold: number; takings: number; wages: number; pitch: number }

/** Names to put on the board. Chosen from a list, so nobody can write something ugly where friends will see it. */
export const NAMES = ['Long & Lekker', 'Small Wonders', 'Windblown', 'Kaapse Hands', 'Made on the Square', 'Sunday Best', 'The Good Gecko', 'Mountain Side']
export const PAINTS = [0x1f4a3d, 0x7a2347, 0x1f4f8f, 0xb5472e, 0x2c2a28, 0x8a5b16]
/** What it takes to start, with a first box of goods, and what the shop on Long Street costs to open. */
export const STALL_PRICE = 3000, SHOP_PRICE = 18000
/** Goods come in boxes. A bigger box is cheaper by the piece. */
export const BOXES = [{ pieces: 12, price: 720 }, { pieces: 36, price: 1980 }, { pieces: 90, price: 4680 }]
export const FIRST_BOX = 12
export const SHELF = { stall: 60, shop: 240 }
export const KIT: { id: Kit; name: string; price: number; does: string; /** Only for the shop. */ shop?: boolean }[] = [
  { id: 'board', name: 'Painted name board', price: 600, does: 'One more customer a day' },
  { id: 'lights', name: 'Strings of lights', price: 900, does: 'One more customer a day' },
  { id: 'machine', name: 'Card machine', price: 1500, does: 'Two more customers a day' },
  { id: 'makers', name: 'Goods from local makers', price: 2600, does: 'Every piece sells for R20 more' },
  { id: 'window', name: 'Window display', price: 3800, does: 'Three more customers a day', shop: true },
  { id: 'online', name: 'Orders and deliveries', price: 6500, does: 'Four more customers a day', shop: true },
]
const DRAW: Record<Kit, number> = { board: 1, lights: 1, machine: 2, makers: 0, window: 3, online: 4 }
export const MAKERS = 20
/** What a day costs, taken out of what was sold and never out of your pocket. */
export const WAGE = { stall: 140, shop: 320 }, PITCH = { stall: 40, shop: 180 }
const CROWD = { stall: 6, shop: 13 }, EACH = 112

/** Customers a helper can expect on an ordinary day. */
export const footfall = (b: Shop) => (b.shop ? CROWD.shop : CROWD.stall) + b.kit.reduce((n, k) => n + DRAW[k], 0)
export const pieceFor = (b: Shop, heart = 0) => EACH + (b.kit.includes('makers') ? MAKERS : 0) + (heart >= STORY ? JOY_EXTRA : 0)

/** A day's trade without you. Nobody works on a Sunday, or with nothing to sell. */
export function trade(b: Shop, day: number, weather: Forecast, random: Random, heart = 0): { shop: Shop; night: Night | null } {
  if (!b.helper || day === 7 || !b.stock) return { shop: { ...b, last: null }, night: null }
  const at = b.shop ? 'shop' : 'stall', wind = weather.windy && !b.shop ? 0.75 : 1, dark = weather.outage && weather.outage.from < 16 * 60 ? 0.8 : 1
  const sold = Math.min(b.stock, Math.max(1, Math.round(footfall(b) * wind * dark * (0.8 + random() * 0.4)))), takings = Math.round(sold * pieceFor(b, heart) * (0.92 + random() * 0.16))
  // On a bad day the helper and the pitch take less, so a business never puts anyone in debt.
  const wages = Math.min(takings, WAGE[at]), pitch = Math.min(takings - wages, PITCH[at]), night = { sold, takings, wages, pitch }
  return { night, shop: { ...b, stock: b.stock - sold, sold: b.sold + sold, last: night } }
}

// People

export type PersonId = 'joy' | 'faiez' | 'lindiwe' | 'nomvula' | 'adams'
const PERSONS: string[] = ['joy', 'faiez', 'lindiwe', 'nomvula', 'adams']
export type Bond = { heart: number; /** Parts of their story heard. */ told: number; /** The day of the last chat, and the week of the last gift, counted from the start. */ chat: number; gift: number }
/** Closeness needed for each part of a story, and for all of it to be told. */
export const PARTS = [2, 8, 16, 26, 38], STORY = PARTS.length
export const HEART = { chat: 2, shift: 2, gift: 5, favour: 3 }, GIFT = 60
/** Goods sell for this much more once Auntie Joy's makers know you. */
export const JOY_EXTRA = 12
/** Mr Adams' price once he knows you. */
export const ADAMS_OFF = 0.2

// The city book

export type Entry = { id: string; name: string; hint: string; spot?: SpotId }
export type Page = { id: string; name: string; entries: Entry[]; /** What finishing the page puts in the wardrobe or the room. */ gift: string }
/** A place to eat keeps its page even if its sign changes, so it goes by where its door is. */
export const stampOf = (place: number) => `at:${Math.round(PLACES_TO_EAT[place].door[0])}`
export const MAMA = 'at:mama'
const see = (id: string, name: string, hint: string): Entry => ({ id: `see:${id}`, name, hint })
export const BOOK: Page[] = [
  { id: 'eat', name: 'Places to eat', gift: 'jacketRust', entries: [
    ...EATERIES.map((e, i): Entry => ({ id: stampOf(i), name: e.name, hint: 'Eat something there', spot: `food${i}` })), { id: MAMA, name: 'Mama Africa', hint: 'Sit down for a meal', spot: 'eat' },
  ] },
  { id: 'see', name: 'Sights', gift: 'bucketSea', entries: [
    see('square', 'Greenmarket Square', 'Cobbles and market stalls'), see('mall', 'Church Street mall', 'Between Long and Burg'), see('top', 'The top of Long Street', 'Up towards the mountain'),
    see('foot', 'The bottom of Long Street', 'Where it meets Strand Street'), see('flowers', 'The flower sellers', 'Trafalgar Place, off Adderley'), see('adderley', 'Adderley Street', 'At the corner of Hout Street'),
    see('georges', 'St George’s Mall', 'Where Longmarket Street crosses it'), see('garden', 'The gate of the Company’s Garden', 'Top of Adderley, where Wale Street begins'),
    see('bokaap', 'The painted houses of Bo-Kaap', 'Wale Street and Chiappini Street'), see('sea', 'Sea Point Promenade', 'By taxi from Long and Castle'),
    see('table', 'The top of Table Mountain', 'By taxi from Long and Dorp, then the cable car or the steps'),
    see('chapmans', 'Chapman’s Peak lookout', 'Hire a car on Long Street'),
  ] },
  { id: 'live', name: 'Only in Cape Town', gift: 'shirtNight', entries: [
    { id: 'gun', name: 'The noon gun', hint: 'Be outside at 12:00, but not on a Sunday' }, { id: 'live:wind', name: 'The south-easter', hint: 'Be out in the street on a windy day' },
    { id: 'live:dark', name: 'Load-shedding', hint: 'Be out in the street when the lights go' }, { id: 'live:dusk', name: 'Sunset at Sea Point', hint: 'Be on the promenade between 19:00 and 20:30' },
    { id: 'live:peak', name: 'Sunset on Table Mountain', hint: 'The last car up is at 20:00, the last down at 21:00' }, { id: 'live:chapmans', name: 'Sunset on Chapman’s Peak', hint: 'Be at the lookout by about 20:00. The last car goes out at 18:45' }, { id: 'live:dassie', name: 'A dassie', hint: 'On top of Table Mountain. Walk up slowly' },
    { id: stampOf(PLACES_TO_EAT.indexOf(TOP_CAFE)), name: 'A meal above the city', hint: 'The Summit Café on Table Mountain, until 20:30' },
    { id: 'live:gorge', name: 'Platteklip Gorge on foot', hint: 'From the lower cable station, by 17:00. It’s free' },
    { id: 'live:night', name: 'First Thursdays', hint: 'Every fourth Thursday, from 17:00' }, { id: 'band', name: 'The marimba band', hint: 'Tip them on a First Thursday' },
  ] },
  { id: 'art', name: 'Prints for your wall', gift: 'rugSea', entries: GALLERIES.flatMap((g) => g.pictures.map((p): Entry => ({ id: `own:${p.id}`, name: p.name, hint: `${p.artist}, at ${g.name} on a First Thursday` }))) },
]
const KEEPS = new Set(BOOK.flatMap((p) => p.entries.map((e) => e.id)))
/** Marks that go in the book for good. The rest are forgotten each night. */
export const keeps = (mark: string) => KEEPS.has(mark)
export const filled = (page: Page, seen: string[]) => page.entries.filter((e) => seen.includes(e.id)).length

// A goal for the week

/** What is counted during a week. */
export type Count = 'shifts' | 'sold' | 'cups' | 'riders' | 'days' | 'places' | 'chats' | 'earned'
export type Weekly = { text: string; hint: string; count: Count; need: number }
const WEEKLY: Weekly[] = [
  { text: 'Work eight shifts', hint: 'Any job counts', count: 'shifts', need: 8 },
  { text: 'Eat at five different places', hint: 'Every door on Long Street has something else', count: 'places', need: 5 },
  { text: 'Finish all three daily tasks on four days', hint: 'They’re under Today', count: 'days', need: 4 },
  { text: 'Sell 18 pieces with your own hands', hint: 'At Auntie Joy’s stall or your own', count: 'sold', need: 18 },
  { text: 'Stop and chat eight times', hint: 'Once a day with each person', count: 'chats', need: 8 },
  { text: 'Pour ten perfect coffees', hint: 'Stop the needle in the dark green', count: 'cups', need: 10 },
  { text: 'Carry 60 passengers', hint: 'Rounds with Uncle Faiez', count: 'riders', need: 60 },
  { text: 'Earn R3000 from work', hint: 'Wages and sales at your own stall', count: 'earned', need: 3000 },
]
export const WEEKLY_PAY = 250
/** The same for everyone in the city, and never the same two weeks running. */
export const weeklyFor = (week: number) => WEEKLY[(week - 1) % WEEKLY.length]

// All of it together

export type Path = {
  /** Chapters finished, and the one whose ending hasn't been read yet, or -1. */
  chapter: number; news: number
  /** Weeks of rent paid. */
  rents: number
  /** Shifts finished in each job. */
  work: Record<Job, number>
  home: Home
  /** The home is bought, so there is no rent. */
  owned: boolean
  shop: Shop | null
  people: Partial<Record<PersonId, Bond>>
  /** Whoever you have done a favour for. */
  helped: PersonId[]
  /** The city book, and the pages already rewarded. */
  seen: string[]; pages: string[]
  /** This week's counts, the places eaten at, and whether its goal was paid. */
  week: Partial<Record<Count, number>>; ate: string[]; won: boolean
  /** Weekly goals reached since the start. */
  goals: number
  /** The day of the player's own street party, counted from the start, or 0. */
  party: number
  /** Who stopped you in the street, when, and what you answered. */
  met: Met
}
export const NEW_PATH: Path = { chapter: 0, news: -1, rents: 0, work: { stall: 0, taxi: 0, cart: 0 }, home: 0, owned: false, shop: null, people: {}, helped: [], seen: [], pages: [], week: {}, ate: [], won: false, goals: 0, party: 0, met: {} }

export const dayNumber = (l: { week: number; day: number }) => (l.week - 1) * 7 + l.day
export const NO_BOND: Bond = { heart: 0, told: 0, chat: 0, gift: 0 }
export const bondOf = (p: Path, id: PersonId) => p.people[id] ?? NO_BOND
/** Everything someone had to tell has been told. */
export const isClose = (p: Path, id: PersonId) => bondOf(p, id).told >= STORY
export const counted = (p: Path, count: Count, by = 1): Path => ({ ...p, week: { ...p.week, [count]: (p.week[count] ?? 0) + by } })

const whole = (v: unknown, top = 1e9) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= top ? (v as number) : 0)
const list = (v: unknown, ok: (s: string) => boolean) => [...new Set(Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && ok(s)) : [])]
const bag = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, never>
/** Reads what a save holds, keeping only what makes sense. A save from before there were goals starts at the beginning, with its rents counted. */
export function readPath(raw: unknown, week: number, chapters: number): Path {
  if (!raw || typeof raw !== 'object') return { ...NEW_PATH, rents: week - 1 }
  const r = bag(raw), work = bag(r.work), counts = bag(r.week), people = bag(r.people), s = r.shop as Shop | null
  const bond = (b: Bond): Bond => ({ heart: whole(b?.heart), told: whole(b?.told, STORY), chat: whole(b?.chat), gift: whole(b?.gift) })
  const night = (n: Night | null) => (n && typeof n === 'object' ? { sold: whole(n.sold), takings: whole(n.takings), wages: whole(n.wages), pitch: whole(n.pitch) } : null)
  return {
    chapter: whole(r.chapter, chapters), news: Number.isInteger(r.news) && r.news >= 0 && r.news < chapters ? r.news : -1, rents: whole(r.rents),
    work: { stall: whole(work.stall), taxi: whole(work.taxi), cart: whole(work.cart) }, home: whole(r.home, 2) as Home, owned: r.owned === true && r.home === 2,
    shop: s && typeof s === 'object' ? { name: whole(s.name, NAMES.length - 1), paint: whole(s.paint, PAINTS.length - 1), stock: whole(s.stock, SHELF.shop), helper: s.helper === true, kit: list(s.kit, (k) => KIT.some((o) => o.id === k)) as Kit[], shop: s.shop === true, sold: whole(s.sold), last: night(s.last) } : null,
    people: Object.fromEntries(PERSONS.filter((id) => people[id]).map((id) => [id, bond(people[id])])),
    helped: list(r.helped, (id) => PERSONS.includes(id)) as PersonId[], seen: list(r.seen, keeps), pages: list(r.pages, (id) => BOOK.some((p) => p.id === id)),
    week: Object.fromEntries((['shifts', 'sold', 'cups', 'riders', 'days', 'places', 'chats', 'earned'] as Count[]).filter((k) => whole(counts[k])).map((k) => [k, whole(counts[k])])),
    ate: list(r.ate, keeps), won: r.won === true, goals: whole(r.goals), party: whole(r.party), met: readMet(r.met),
  }
}
