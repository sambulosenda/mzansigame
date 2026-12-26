/** Friends working as gaatjies: which taxis they are in, and everything that happens in them. The street in street.ts moves the taxis. */
import type { Put, Round, RoundNews } from '../src/friends/protocol'
import { MOST, REACH } from '../src/friends/protocol'
import { CREW, arrive, beside, call, canCall, changeFor, depart, giveChange, openTrip, shareOf, tripOver } from '../src/life/gaatjie'
import type { Trip } from '../src/life/gaatjie'
import { stopAt } from '../src/life/places'
import type { Places } from '../src/life/places'
import { ahead } from '../src/life/route'
import type { Taxi } from '../src/life/taxis'

/** Milliseconds the driver gives the crew at a stop, and longer at the first, so friends can still join. Then he drives on, so the taxis behind aren't stuck for ever. */
export const STANDS = 45_000, FIRST_STAND = 60_000
/** Stops in a row where nobody does anything before the driver calls it a day. */
const ASLEEP = 2
/** Milliseconds between two calls, and from a call to pulling off, so people have time to get in. */
const BREATH = 1800
/** Metres from Uncle Faiez's spot at which he stops waiting for someone. */
const GONE = 11
/** Everyone calls with the same contented face. */
const MOOD = 60
/** A taxi closer to the stop than this has no room to pull in. */
const BRAKES = 35

type Worker = { slot: number; area: number; aboard: boolean; bar: unknown; shift: unknown; x: number; z: number; facing: number; speed: number; room: number }
/** What working in a taxi does to someone's own life. */
type Hands = { pay: (slot: number, amount: number) => void; /** They can work now. */ fit: (slot: number) => boolean; /** Their shift has begun. */ begin: (slot: number) => void; /** Another stop's work is behind them. */ tire: (slot: number) => void }
type Running = Round & { trip: Trip | null; /** Stops in a row that nobody did anything. */ idle: number; busy: boolean; called: number }

export function createRounds({ loop, spot }: Pick<Places, 'loop' | 'spot'>, taxis: Taxi[], players: Map<number, Worker>, now: () => number, random: () => number, crew: Hands) {
  const running = new Map<number, Running>(), heading = new Map<number, number>()
  let news: RoundNews[] = []

  const roundOf = (slot: number) => [...running.values()].find((r) => r.crew.some((c) => c.slot === slot))
  const shown = ({ taxi, trip, crew, until }: Running): Round => ({ taxi, trip, crew, until })
  const tell = (r: Running, did: RoundNews['did'], by: number, more: Partial<RoundNews> = {}) => { news.push({ taxi: r.taxi, round: running.has(r.taxi) ? shown(r) : null, did, by, ...more }) }
  const near = (p: Worker, within: number) => { const [x, z] = spot('crew').at; return p.area === 0 && Math.hypot(p.x - x, p.z - z) <= within }
  /** Rand someone has made in a round so far. */
  const made = (r: Running, slot: number) => (r.trip ? Math.max(0, shareOf(r.trip) - (r.crew.find((c) => c.slot === slot)?.lost ?? 0)) : 0)

  /** Puts the crew beside the door at a stop, or in the taxi on the road. */
  const place = (r: Running) => {
    const { trip } = r
    if (!trip) return
    const at = loop.path.sample(trip.moving ? taxis[r.taxi].d : loop.stops[stopAt(trip.stop)].d)
    r.crew.forEach(({ slot }, n) => {
      const p = players.get(slot), [along, out] = trip.moving ? [0, 0] : beside(n)
      if (!p) return
      const x = at.x + at.dx * along + at.dz * out, z = at.z + at.dz * along - at.dx * out
      // Turned to the people waiting behind the door.
      const back = -2.6 - along, aside = trip.moving ? 0 : 3.4 - out, dx = at.dx * back + at.dz * aside, dz = at.dz * back - at.dx * aside
      Object.assign(p, { x, z, speed: 0, facing: trip.moving ? Math.atan2(at.dx, -at.dz) : Math.atan2(dx, -dz) })
    })
  }
  /** Pays people and puts them on the pavement at the stop. */
  const letOut = (r: Running, slots: number[]) => {
    const trip = r.trip!, stop = loop.stops[stopAt(trip.stop)], at = loop.path.sample(stop.d)
    return slots.flatMap((slot) => {
      const p = players.get(slot), pay = made(r, slot), n = r.crew.findIndex((c) => c.slot === slot)
      if (!p) return []
      const put: Put = { area: 0, at: [stop.wait[0] - at.dx * n * 0.9, stop.wait[1] - at.dz * n * 0.9], facing: Math.atan2(at.dx, -at.dz) }
      crew.pay(slot, pay)
      Object.assign(p, { x: put.at[0], z: put.at[1], facing: put.facing, speed: 0, room: 6 })
      return [{ slot, pay, carried: trip.carried, ...put }]
    })
  }
  /** Shares a row's money out among whoever is left. */
  const deal = (r: Running) => { if (r.trip) r.trip = { ...r.trip, hands: r.trip.hands.map((h, i) => (r.crew.some((c) => c.slot === h.by) ? h : { ...h, by: r.crew[(r.trip!.stop + i) % r.crew.length].slot })) } }
  const over = (r: Running) => {
    const paid = letOut(r, r.crew.map((c) => c.slot))
    running.delete(r.taxi)
    heading.delete(r.taxi)
    tell(r, 'over', -1, { paid })
  }
  const go = (r: Running, by: number) => {
    const trip = depart(r.trip!, random, Math.max(2, r.crew.length))
    // Whoever had nothing to do last time goes first.
    r.trip = { ...trip, hands: trip.hands.map((h, i) => ({ ...h, by: r.crew[(trip.stop * 2 + i) % r.crew.length].slot })) }
    heading.set(r.taxi, stopAt(trip.stop + 1))
    tell(r, 'go', by)
  }
  const stopped = (r: Running, stop: number) => taxis[r.taxi].halt > 0 && taxis[r.taxi].last === stop
  const act = (r: Running) => { r.busy = true; r.idle = 0 }

  return {
    heading,
    /** Every taxi with a crew. */
    all: () => [...running.values()].map(shown),
    /** In a round that has begun, so the taxi decides where they are. */
    riding: (slot: number) => !!roundOf(slot)?.trip,
    earned: (slot: number) => { const r = roundOf(slot); return r ? made(r, slot) : 0 },
    /** What has happened since this was last asked. */
    news() { const was = news; news = []; return was },

    /** Once a step, after the taxis have moved. */
    step() {
      for (const r of [...running.values()]) {
        const t = taxis[r.taxi]
        if (!r.trip) {
          // Anyone who wandered off is no longer expected.
          const here = r.crew.filter(({ slot }) => { const p = players.get(slot); return p && !p.aboard && near(p, GONE) })
          if (here.length < r.crew.length) {
            const gone = r.crew.filter((c) => !here.includes(c))
            r.crew = here
            if (!here.length) { running.delete(r.taxi); heading.delete(r.taxi) }
            for (const { slot } of gone) tell(r, 'leave', slot)
            if (!here.length) continue
          }
          if (!stopped(r, stopAt(0))) continue
          Object.assign(r, { trip: openTrip(random), until: now() + FIRST_STAND, busy: false })
          for (const c of r.crew) crew.begin(c.slot)
          tell(r, 'open', -1)
        } else if (r.trip.moving) {
          if (stopped(r, stopAt(r.trip.stop + 1))) {
            const { trip, off, gone } = arrive(r.trip)
            Object.assign(r, { trip, until: now() + STANDS, busy: false, called: -Infinity })
            for (const c of r.crew) crew.tire(c.slot)
            tell(r, 'stop', -1, { off, gone })
          }
        } else if (now() >= r.until) {
          if (!r.busy && ++r.idle >= ASLEEP) { over(r); continue }
          // He settles what is left himself, and keeps it.
          r.trip = { ...r.trip, hands: [] }
          if (!tripOver(r.trip)) go(r, -1)
        }
        if (r.trip && tripOver(r.trip) && !r.trip.hands.length) { over(r); continue }
        // Stands for as long as the crew needs it to, then shuts the door and goes.
        if (r.trip && !r.trip.moving) t.halt = 9
        else if (r.trip && t.last === stopAt(r.trip.stop)) t.halt = Math.min(t.halt, 1.1)
        place(r)
      }
    },

    /** Signs on with Uncle Faiez: in a taxi that is coming or still at the first stop, or else the next one along. */
    join(slot: number) {
      const p = players.get(slot)
      if (!p || p.aboard || p.bar || p.shift || roundOf(slot) || !near(p, REACH + 1) || !crew.fit(slot)) return
      const open = [...running.values()].find((r) => r.crew.length < CREW && (!r.trip || (!r.trip.stop && !r.trip.moving)))
      if (open) { open.crew = [...open.crew, { slot, lost: 0 }]; if (open.trip) crew.begin(slot); act(open); place(open); return tell(open, 'join', slot) }
      const base = stopAt(0), free = taxis.map((_, i) => i).filter((i) => !running.has(i)), far = (i: number) => { const gap = ahead(loop, taxis[i].d, loop.stops[base].d); return gap < BRAKES ? gap + loop.path.length : gap }
      if (!free.length || running.size >= MOST) return
      const taxi = free.reduce((a, b) => (far(b) < far(a) ? b : a)), r: Running = { taxi, trip: null, crew: [{ slot, lost: 0 }], until: 0, idle: 0, busy: false, called: -Infinity }
      // It may have stopped here a moment ago in another round.
      taxis[taxi].last = -1
      running.set(taxi, r)
      heading.set(taxi, base)
      tell(r, 'join', slot)
    },
    /** Gets off at a stop with what they have made so far, or changes their mind before the taxi comes. `gone` is for someone who left the street, wherever the taxi is. */
    leave(slot: number, gone = false) {
      const r = roundOf(slot)
      if (!r || (!gone && r.trip?.moving)) return
      const paid = r.trip && !gone ? letOut(r, [slot]) : []
      r.crew = r.crew.filter((c) => c.slot !== slot)
      if (!r.crew.length) { running.delete(r.taxi); heading.delete(r.taxi) } else deal(r)
      tell(r, 'leave', slot, { paid })
    },
    call(slot: number) {
      const r = roundOf(slot)
      if (!r?.trip || !canCall(r.trip) || now() - r.called < BREATH) return
      const { trip, came, left } = call(r.trip, random, MOOD)
      r.trip = trip
      r.called = now()
      act(r)
      tell(r, 'call', slot, { came, left })
    },
    go(slot: number) {
      const r = roundOf(slot)
      if (!r?.trip || r.trip.moving || r.trip.hands.length || tripOver(r.trip) || now() - r.called < BREATH) return
      act(r)
      go(r, slot)
    },
    change(slot: number, amount: unknown) {
      const r = roundOf(slot), hand = r?.trip?.hands.find((h) => h.by === slot)
      if (!r?.trip || !hand || !Number.isInteger(amount) || (amount as number) > 200) return
      const was = r.trip.lost, out = giveChange(r.trip, amount as number, slot)
      if (!out) return
      const extra = out.trip.lost - was
      r.trip = out.trip
      r.crew = r.crew.map((c) => (c.slot === slot ? { ...c, lost: c.lost + extra } : c))
      act(r)
      tell(r, 'change', slot, { change: out.result, owed: changeFor(hand), extra })
    },
  }
}
