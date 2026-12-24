/**
 * A round as the gaatjie: call people in at each stop, collect the fares on the way to the next, give the right change.
 * No drawing or timing in here, so it can be tested and later run by a server.
 */
export const SEATS = 15, FARE = 12
/** Stops worked in one round of the loop. The round ends back where it began. */
export const ROUND = 7
/** What the gaatjie keeps of the fares, after the driver, the petrol and the owner. A guess until a Capetonian checks it. */
export const SHARE = 0.6
/** Calls people will sit through before they start climbing out again. */
export const PATIENCE = 2
/** Notes and coins in the money bag, in rand. */
export const MONEY = [100, 50, 20, 10, 5, 2, 1]

/** People travelling together. `off` counts stops from the start of the round. */
export type Group = { people: number; off: number; paid: boolean }
/** Money passed forward, waiting for change. */
export type Hand = { people: number; given: number; /** You already gave too little once. */ short: boolean; /** With friends in the crew: whose hands it was put in. */ by?: number }
export type Trip = {
  /** Stops reached so far. */
  stop: number
  moving: boolean
  /** Groups at the stop, or at the next one while driving. */
  kerb: number[]
  aboard: Group[]
  hands: Hand[]
  calls: number
  carried: number
  takings: number
  /** Change handed out that wasn't owed. It comes out of your share. */
  lost: number
}
type Random = () => number

/** Friends who can work one taxi together. */
export const CREW = 4
/** Metres from the middle of a taxi at a stop, along it and out from it, where each gaatjie stands: in front of the door, clear of whoever is getting in. */
export const beside = (n: number): [number, number] => [0.85 + n * 0.72, 1.5]

const total = (groups: { people: number }[]) => groups.reduce((a, g) => a + g.people, 0)
export const seated = (t: Trip) => total(t.aboard)
export const waiting = (t: Trip) => t.kerb.reduce((a, b) => a + b, 0)
export const tripOver = (t: Trip) => !t.moving && t.stop >= ROUND
export const changeFor = (h: Hand) => h.given - h.people * FARE
export const shareOf = (t: Trip) => Math.round(t.takings * SHARE)
export const tripPay = (t: Trip) => Math.max(0, shareOf(t) - t.lost)

/** One to three people in each group, with more groups at some stops than others. */
const crowd = (random: Random) => Array.from({ length: 3 + Math.floor(random() * 3) }, () => { const r = random(); return r < 0.5 ? 1 : r < 0.85 ? 2 : 3 })

export const openTrip = (random: Random): Trip => ({ stop: 0, moving: false, kerb: crowd(random), aboard: [], hands: [], calls: 0, carried: 0, takings: 0, lost: 0 })

/** Calling is only possible once the last fares are settled. */
export const canCall = (t: Trip) => !t.moving && !tripOver(t) && !t.hands.length && t.kerb.length > 0 && seated(t) < SEATS

/** Shouts for passengers. A tired, glum gaatjie pulls in fewer, and people already seated won't wait for ever. */
export function call(t: Trip, random: Random, mood: number): { trip: Trip; came: number[]; left: number } {
  if (!canCall(t)) return { trip: t, came: [], left: 0 }
  const chance = mood < 30 ? 0.45 : 0.6, came: number[] = [], kerb: number[] = [], aboard = [...t.aboard]
  let room = SEATS - seated(t), left = 0
  // Whoever hasn't paid yet has nothing to lose by getting out.
  if (t.calls >= PATIENCE && random() < 0.4) {
    const k = aboard.findIndex((g) => !g.paid)
    if (k >= 0) { left = aboard[k].people; room += left; aboard.splice(k, 1) }
  }
  for (const people of t.kerb) {
    if (random() < chance && people <= room) {
      room -= people
      came.push(people)
      aboard.push({ people, off: Math.min(ROUND, t.stop + 1 + Math.floor(random() * 4)), paid: false })
    } else kerb.push(people)
  }
  return { trip: { ...t, kerb, aboard, calls: t.calls + 1, carried: t.carried + total(came.map((people) => ({ people }))) - left }, came, left }
}

/** Someone with R22 for a R12 fare wants a ten back. The rest hand over the next note up, or the one after. */
function note(people: number, random: Random) {
  const due = people * FARE, options = [Math.ceil(due / 10) * 10, ...[50, 100, 200].filter((n) => n > due + 9).slice(0, 2)]
  if (people === 1) options.push(22)
  return options[Math.floor(random() * options.length)]
}

/** Pulls off. Up to two rows pass money forward and need change, or one for each gaatjie in a bigger crew; everyone else has it right. */
export function depart(t: Trip, random: Random, rows = 2): Trip {
  if (t.moving || tripOver(t) || t.hands.length) return t
  const owing = t.aboard.filter((g) => !g.paid), hands = owing.slice(0, rows).map(({ people }): Hand => ({ people, given: note(people, random), short: false }))
  return {
    ...t, moving: true, kerb: crowd(random), calls: 0, hands, takings: t.takings + total(owing.slice(rows)) * FARE,
    aboard: t.aboard.map((g) => ({ ...g, paid: true })),
  }
}

export type Change = 'right' | 'short' | 'over'
export function giveChange(t: Trip, amount: number, by?: number): { trip: Trip; result: Change } | null {
  const hand = t.hands.find((h) => h.by === by), rest = t.hands.filter((h) => h !== hand)
  if (!hand || !Number.isInteger(amount) || amount < 0) return null
  const owed = changeFor(hand)
  if (amount < owed) return { result: 'short', trip: { ...t, hands: [{ ...hand, short: true }, ...rest] } }
  return { result: amount > owed ? 'over' : 'right', trip: { ...t, hands: rest, takings: t.takings + hand.people * FARE, lost: t.lost + amount - owed } }
}

/** Pulls in at the next stop. If the fares aren't settled the driver waits, and someone at the stop gives up and walks. */
export function arrive(t: Trip): { trip: Trip; off: number; gone: number } {
  if (!t.moving) return { trip: t, off: 0, gone: 0 }
  const stop = t.stop + 1, last = stop >= ROUND, off = t.aboard.filter((g) => g.off <= stop), late = t.hands.length > 0 && !last && t.kerb.length > 1
  return {
    off: total(off), gone: late ? t.kerb[0] : 0,
    trip: { ...t, stop, moving: false, aboard: t.aboard.filter((g) => g.off > stop), kerb: last ? [] : late ? t.kerb.slice(1) : t.kerb },
  }
}

const whole = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0
/** Checks a trip read back from a save. */
export const goodTrip = (t: Trip) =>
  !!t && [t.stop, t.calls, t.carried, t.takings, t.lost].every(whole) && t.stop <= ROUND && typeof t.moving === 'boolean' && !(t.moving && t.stop >= ROUND)
  && Array.isArray(t.kerb) && t.kerb.every((n) => whole(n) && n > 0 && n < 4)
  && Array.isArray(t.aboard) && t.aboard.every((g) => !!g && whole(g.people) && whole(g.off) && typeof g.paid === 'boolean')
  && Array.isArray(t.hands) && t.hands.every((h) => !!h && whole(h.people) && whole(h.given) && changeFor(h) >= 0)
