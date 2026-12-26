/** One shared street: who is on it, where they are, and the traffic they all see. Knows nothing about connections. */
import { robotClock } from '../src/city/robots'
import type { Places } from '../src/life/places'
import { CARS, TAXIS, inRoad, lookOut, moveCars, moveTaxis, startCars, startTaxis, waitFor } from '../src/life/taxis'
import { powerOn } from '../src/life/weather'
import { BASES, TOPS, barOver, barPay, hand, nextOrder, tipFor } from '../src/life/coffee'
import type { Bar, Cup } from '../src/life/coffee'
import { openShift, sell, shiftOver, shiftPay } from '../src/life/rules'
import type { Shift } from '../src/life/rules'
import { FIRST, GOES, LAST, MOST, PHRASES, REACH, WAITS, WAVE, pack, timeOn } from '../src/friends/protocol'
import type { AtCart, AtStall, Company, JoinAsk, Job, Person, Selling, Served, Sold } from '../src/friends/protocol'
import { createLeft } from './loose'
import { createRounds } from './rounds'
import { THINGS, tidy } from '../src/life/things'
import type { Pt } from '../src/shared/geometry'

/** Metres a second, a little over a run with the wind behind you, and how much may be saved up while a connection stutters. */
const FASTEST = 6.6, SAVED = 20 * FASTEST
/** Milliseconds between two phrases or waves. */
const QUIET = 700, STEP = 50
/** Customers see a contented face, the same for everyone. Nobody makes a cup faster than this, or answers a customer, in milliseconds. */
const MOOD = 60, QUICKEST = 1500, READS = 400

type Player = Omit<Person, 'job' | 'earned'> & { bar: Bar | null; shift: Shift | null; /** Paid out so far today. */ paid: number; handed: number; x: number; z: number; facing: number; speed: number; /** Metres they may still move. */ room: number; spoke: number }
type Bounds = { x0: number; x1: number; z0: number; z1: number }
/** Money somebody has just made. */
export type Earning = { slot: number; job: Job; amount: number }
/** A part of the city: its edges, and where the taxi to the other part stands. */
export type Part = Bounds & { rank: { at: Pt; face: Pt } }

const EVERYTHING = THINGS.map((t) => t.id)
const inside = (v: unknown, list: unknown[]) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < list.length

const has = (list: object, key: unknown) => typeof key === 'string' && Object.hasOwn(list, key)
/** A cup that could really have been made, or null. */
function readCup(what: unknown): { cup: Cup; at: number } | null {
  const { cup, at } = (what ?? {}) as { cup?: Partial<Cup>; at?: number }
  return cup && has(BASES, cup.base) && has(TOPS, cup.top) && inside(cup.sugar, [0, 1, 2]) && Number.isFinite(at) ? { cup: { base: cup.base!, top: cup.top!, sugar: cup.sugar! }, at: at! } : null
}

/** A shift as its player may see it. How far the customer would go stays here. */
export const selling = ({ customer: { good, line, offer, ask }, ...shift }: Shift): Selling => ({ ...shift, customer: { good, line, offer, ask } })

/** Checks what a newcomer says about themselves, and drops anything that isn't on our lists. */
export function readAsk(ask: Partial<JoinAsk> | undefined): Pick<Person, 'nick' | 'outfit' | 'self'> {
  const nick = Array.isArray(ask?.nick) && inside(ask.nick[0], FIRST) && inside(ask.nick[1], LAST) ? [ask.nick[0], ask.nick[1]] as Person['nick'] : [0, 0] as Person['nick']
  const { outfit, self } = tidy(EVERYTHING, ask?.outfit, ask?.self, null)
  return { nick, outfit, self }
}

export function createStreet({ loop, spot }: Pick<Places, 'loop' | 'spot'>, parts: Part[], random = Math.random) {
  const taxis = startTaxis(loop), cars = startCars(loop), players = new Map<number, Player>()
  const lengths: [number, number] = [loop.path.length, loop.cars.path.length]
  let ms = 0, owed = 0, changed = true, tidied = 0, earnings: Earning[] = []
  /** The only place anyone is paid. */
  const credit = (slot: number, job: Job, amount: number) => {
    const p = players.get(slot)
    if (!p || amount <= 0) return
    p.paid += amount
    earnings.push({ slot, job, amount })
    changed = true
  }
  const left = createLeft(players)
  const rounds = createRounds({ loop, spot }, taxis, players, () => ms, random, (slot, amount) => credit(slot, 'taxi', amount))
  /** When each part's taxi leaves, or 0. */
  const leaves = parts.map(() => 0)
  const stuck = { taxis: new Array<boolean>(TAXIS).fill(false), cars: new Array<boolean>(CARS).fill(false) }

  const step = (dt: number) => {
    const before = timeOn(ms).day
    ms += dt * 1000
    const { day, minutes } = timeOn(ms), seconds = ms / 1000
    // Everyone starts each morning level.
    if (day !== before) for (const p of players.values()) { p.paid = 0; changed = true }
    // Shared by every street in this process, so set it again each time.
    robotClock.on = powerOn(Math.ceil(day / 7), ((day - 1) % 7) + 1, minutes)
    // Only people on Long Street can stand in front of its traffic.
    const here = [...players.values()].filter((p) => p.area === 0 && !rounds.riding(p.slot)), blocked = (lane: typeof loop | typeof loop.cars, d: number, nose: number) => here.some((p) => inRoad(lane, d, nose, p.x, p.z))
    // Drivers also see where people are about to be, and what lies in the road.
    const seen = here.flatMap((p): [number, number][] => [[p.x, p.z], [p.x + Math.sin(p.facing) * p.speed * 0.7, p.z - Math.cos(p.facing) * p.speed * 0.7]]), things = left.big(), fallen = left.fallen(ms)
    moveTaxis(loop, taxis, dt, { waiting: -1, riding: -1, off: -1, rounds: rounds.heading, blocked: (i) => (stuck.taxis[i] = blocked(loop, taxis[i].d, 2.7)), room: (i, dt) => Math.min(waitFor(loop, taxis[i], fallen), lookOut(loop, taxis[i], 2.7, seen, things, dt)) }, seconds)
    moveCars(loop.cars, cars, dt, (i) => (stuck.cars[i] = blocked(loop.cars, cars[i].d, 2.1)), seconds, (i, dt) => Math.min(waitFor(loop.cars, cars[i], fallen), lookOut(loop.cars, cars[i], 2.1, seen, things, dt)))
    rounds.step()
    if (ms - tidied > 1000) { tidied = ms; left.tidy() }
    for (const p of players.values()) p.room = Math.min(SAVED, p.room + FASTEST * dt)
  }

  const add = (all: number[] = []) => all.reduce((a, b) => a + b, 0)
  /** Has their hands free, and stands where that work is. */
  const free = (p: Player, at: 'cart' | 'stall') => { const [x, z] = spot(at).at; return !p.bar && !p.shift && !p.aboard && p.area === 0 && !rounds.riding(p.slot) && Math.hypot(p.x - x, p.z - z) <= REACH + 1 }
  const riders = (area: number) => [...players.values()].filter((p) => p.area === area && p.aboard)
  /** Works out again when a part's taxi leaves, after someone got in or out, came or went. */
  const plan = (area: number) => {
    changed = true
    if (!riders(area).length) { leaves[area] = 0; return }
    leaves[area] ||= ms + WAITS
    // Nobody waits for someone whose connection has dropped.
    if ([...players.values()].every((p) => p.area !== area || p.aboard || p.away)) leaves[area] = Math.min(leaves[area], ms + GOES)
  }
  /** Takes everyone in a part's taxi to the other part, and says who. */
  const depart = (area: number) => {
    const to = 1 - area, { at, face } = parts[to].rank, gone = riders(area)
    for (const p of gone) {
      // In a row along the pavement, looking down it, so the taxi isn't in front of anyone's camera.
      const along = (p.slot - (MOST - 1) / 2) * 0.9
      Object.assign(p, { area: to, aboard: false, x: at[0] - face[1] * along, z: at[1] + face[0] * along, facing: Math.atan2(face[1], face[0]), speed: 0, room: 4 })
    }
    plan(area)
    plan(to)
    return gone.map((p) => p.slot)
  }

  return {
    lengths,
    get ms() { return ms },
    get size() { return players.size },
    company: (): Company => ({ people: [...players.values()].map(({ slot, nick, outfit, self, away, area, aboard, bar, shift, paid }) => ({
      slot, nick, outfit, self, away, area, aboard, job: bar ? 'cart' : shift ? 'stall' : rounds.riding(slot) ? 'taxi' : null, earned: paid + add(bar?.tips) + add(shift?.sales) + rounds.earned(slot),
    })), leaves: [...leaves], rounds: rounds.all() }),
    /** True once after anything in `company` has changed. */
    news() { const was = changed; changed = false; return was },
    /** What has happened in the taxis friends are working since this was last asked. */
    heard() { const all = rounds.news(); if (all.length) changed = true; return all },
    /** What people were paid since this was last asked. */
    earnings() { const all = earnings; earnings = []; return all },
    get: (slot: number) => players.get(slot),
    /** What a player says about loose things and their own fall, checked, for the others in that part of the city. */
    things: (slot: number, bytes: unknown) => left.tell(slot, bytes, ms),
    body: (slot: number, bytes: unknown) => left.body(slot, bytes, ms),
    /** Where loose things were left, for someone who has just arrived. */
    left: (area: number) => left.all(area),

    /** Lets someone in, along the kerb at Long and Longmarket. Null when the street is full. */
    enter(ask: Partial<JoinAsk> | undefined): Player | null {
      let slot = 0
      while (players.has(slot)) slot++
      if (slot >= MOST) return null
      const stop = loop.stops[1], at = loop.path.sample(stop.d), along = slot * 1.5 - 5.5
      const p: Player = {
        ...readAsk(ask), slot, away: false, area: 0, aboard: false, bar: null, shift: null, paid: 0, handed: -Infinity, x: stop.wait[0] + at.dx * along, z: stop.wait[1] + at.dz * along,
        // Looking up the street towards the mountain, but half turned to the road, so the friend ahead isn't in the way of it.
        facing: Math.atan2(at.dx - at.dz * 0.7, -at.dz - at.dx * 0.7), speed: 0, room: 4, spoke: -Infinity,
      }
      players.set(slot, p)
      plan(0)
      return p
    },
    leave(slot: number) {
      const p = players.get(slot)
      // They keep what they have made so far, as if they had stopped.
      if (p) { credit(slot, 'cart', add(p.bar?.tips)); credit(slot, 'stall', add(p.shift?.sales)); credit(slot, 'taxi', rounds.earned(slot)) }
      rounds.leave(slot, true)
      if (players.delete(slot) && p) plan(p.area)
    },
    /** Their connection dropped, or came back. */
    away(slot: number, away: boolean) {
      const p = players.get(slot)
      if (p) { p.away = away; plan(p.area) }
    },

    /** Gets in or out of the taxi. */
    board(slot: number, inside: boolean) {
      const p = players.get(slot)
      if (!p || p.bar || p.shift || rounds.riding(slot) || p.aboard === inside || (inside && Math.hypot(p.x - parts[p.area].rank.at[0], p.z - parts[p.area].rank.at[1]) > REACH + 1)) return
      p.aboard = inside
      plan(p.area)
    },
    /** A shift at the coffee cart. The orders and tips are worked out here, so nobody can make up a score. Null when there is nothing to answer. */
    cart(slot: number, what: AtCart | unknown): Served | null {
      const p = players.get(slot)
      if (!p) return null
      if (what === 'start') {
        if (!p.bar && !free(p, 'cart')) return null
        if (!p.bar) { p.bar = { served: 0, order: nextOrder(random, 0), tips: [], lost: 0 }; changed = true }
        return { bar: p.bar }
      }
      const { bar } = p
      if (!bar) return null
      const tips = add(bar.tips)
      if (what === 'stop') { p.bar = null; credit(slot, 'cart', tips); changed = true; return { bar: null, pay: tips } }
      const ask = readCup(what)
      if (!ask || ms - p.handed < QUICKEST) return null
      p.handed = ms
      changed = true
      const made = hand(bar.order, ask.cup, ask.at)
      if (made === 'wrong') { p.bar = { ...bar, order: { ...bar.order, again: true } }; return { bar: p.bar, made, tip: 0 } }
      const tip = made === 'gone' ? 0 : tipFor(made, bar.order.again, MOOD), served = bar.served + 1
      const next: Bar = { served, order: nextOrder(random, served), tips: made === 'gone' ? bar.tips : [...bar.tips, tip], lost: bar.lost + (made === 'gone' ? 1 : 0) }
      if (!barOver(next)) { p.bar = next; return { bar: next, made, tip } }
      const pay = barPay(next)
      p.bar = null
      credit(slot, 'cart', pay)
      return { bar: null, made, tip, pay }
    },
    /** A shift at the market stall. The customers are made up here, and how much they would pay never leaves. Null when there is nothing to answer. */
    stall(slot: number, what: AtStall | unknown): Sold | null {
      const p = players.get(slot)
      if (!p) return null
      if (what === 'start') {
        if (!p.shift && !free(p, 'stall')) return null
        if (!p.shift) { p.shift = openShift(random, MOOD); changed = true }
        return { shift: selling(p.shift) }
      }
      const { shift } = p
      if (!shift) return null
      const end = (pay: number) => { p.shift = null; credit(slot, 'stall', pay); changed = true; return { shift: null, pay } }
      if (what === 'stop') return end(add(shift.sales))
      const say = (what as { say?: unknown } | null)?.say
      if ((say !== 'take' && say !== 'middle' && say !== 'hold') || ms - p.handed < READS) return null
      p.handed = ms
      const { shift: next, result } = sell(shift, say, random, MOOD)!
      const news = 'sold' in result ? { sold: result.sold } : 'left' in result ? { left: true } : { offer: result.customer.offer }
      if (shiftOver(next)) return { ...news, ...end(shiftPay(next)) }
      p.shift = next
      changed ||= !('customer' in result)
      return { shift: selling(next), ...news }
    },
    /** Working as a gaatjie. What comes of it is in `heard`. */
    crew(slot: number, what: unknown) {
      if (what === 'join' || what === 'leave' || what === 'call' || what === 'go') rounds[what](slot)
      else if (what && typeof what === 'object') rounds.change(slot, (what as { change?: unknown }).change)
    },
    /** Someone in the taxi doesn't want to wait any longer. */
    go(slot: number) {
      const p = players.get(slot)
      if (!p?.aboard) return
      leaves[p.area] = Math.min(leaves[p.area], ms + GOES)
      changed = true
    },

    /** True if they could have walked there. If not, they stay where they were. */
    move(slot: number, to: { area: number; x: number; z: number; facing: number; speed: number }) {
      const p = players.get(slot)
      if (!p) return false
      // Sent before they knew the taxi had taken them somewhere else. Nothing to put right.
      if (to.area !== p.area) return true
      // The taxi takes them along.
      if (rounds.riding(slot)) return true
      const bounds = parts[p.area], { rank } = bounds
      const far = Math.hypot(to.x - p.x, to.z - p.z)
      if (far > p.room || to.x < bounds.x0 || to.x > bounds.x1 || to.z < bounds.z0 || to.z > bounds.z1) return false
      p.room -= far
      Object.assign(p, { x: to.x, z: to.z, facing: to.facing, speed: Math.min(to.speed, FASTEST) })
      if (p.aboard && Math.hypot(p.x - rank.at[0], p.z - rank.at[1]) > REACH + 2) { p.aboard = false; plan(p.area) }
      return true
    },

    /** True if everyone should hear it. */
    say(slot: number, what: unknown): what is number {
      const p = players.get(slot)
      if (!p || (what !== WAVE && !inside(what, PHRASES)) || ms - p.spoke < QUIET) return false
      p.spoke = ms
      return true
    },

    /** Moves the street on in small steps, so a busy server doesn't send taxis through a red robot. Says who has just been driven to the other part. */
    pass(gone: number): number[] {
      owed = Math.min(1000, owed + gone)
      while (owed >= STEP) { owed -= STEP; step(STEP / 1000) }
      return leaves.flatMap((at, area) => (at && at <= ms ? depart(area) : []))
    },

    frame: () => pack({
      ms, taxis: taxis.map((t, i) => ({ d: t.d, speed: t.speed, blocked: stuck.taxis[i] })), cars: cars.map((t, i) => ({ d: t.d, speed: t.speed, blocked: stuck.cars[i] })),
      walkers: [...players.values()].map(({ slot, area, x, z, facing, speed, away }) => ({ slot, area, x, z, facing, speed: away ? 0 : speed })),
    }, lengths),
  }
}
export type SharedStreet = ReturnType<typeof createStreet>
