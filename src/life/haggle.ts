/** Customers at the market stall, and how a sale is argued out. No drawing or timing in here, so it can be tested. */

export type Good = { name: string; tag: number; cost: number }
/** Tag is the price on the ticket, cost what the stall paid. Prices are guesses until a Capetonian checks them. */
export const GOODS: Good[] = [
  { name: 'beaded gecko', tag: 160, cost: 60 },
  { name: 'wax-print wrap', tag: 220, cost: 90 },
  { name: 'wooden giraffe', tag: 260, cost: 110 },
  { name: 'enamel mug', tag: 120, cost: 45 },
  { name: 'print of the mountain', tag: 180, cost: 70 },
  { name: 'pair of wire earrings', tag: 90, cost: 30 },
]

/**
 * What someone says gives away how far they will go.
 * `most` and `opens` are shares of the ticket price; `patience` is how many refusals they sit through.
 */
const TYPES = [
  { most: [0.85, 1.05], opens: 0.72, patience: [1, 2], lines: ['We fly home tomorrow and I still need a gift.', 'It’s beautiful. Was it made here?', 'My daughter would love this.'] },
  { most: [0.68, 0.86], opens: 0.72, patience: [1, 2], lines: ['I work up the road. What’s your price for a local?', 'I walk past this every day. Today I’m buying.', 'It’s for my sister’s birthday, but I’m on a budget.'] },
  { most: [0.52, 0.7], opens: 0.8, patience: [0, 1], lines: ['The stall over there has the same one for less.', 'I’m just looking. How much?', 'I only have a little cash on me.'] },
] as const

export type Customer = {
  good: number
  line: string
  /** What they offer now, and the most they would ever pay. */
  offer: number
  most: number
  patience: number
  /** The last price you asked. */
  ask: number
}

export type Answer = 'take' | 'middle' | 'hold'

const five = (v: number) => Math.round(v / 5) * 5

/** `mood` from 0 to 100: a tired face gets lower offers. */
export function meet(random: () => number, mood: number): Customer {
  const type = TYPES[Math.floor(random() * TYPES.length)], good = Math.floor(random() * GOODS.length), { tag, cost } = GOODS[good]
  const between = ([a, b]: readonly [number, number]) => a + (b - a) * random()
  const most = Math.max(five(tag * between(type.most) * (mood < 30 ? 0.9 : 1)), five(cost) + 10)
  return {
    good, most, line: type.lines[Math.floor(random() * type.lines.length)],
    offer: Math.max(five(most * type.opens), five(cost) + 5), patience: Math.round(between(type.patience)), ask: tag,
  }
}

/** The price halfway between the last ask and their offer. */
export const middle = (c: Pick<Customer, 'ask' | 'offer'>) => Math.max(c.offer, five((c.ask + c.offer) / 2))

/** Either a sale, a walk-off, or the same customer with a better offer. */
export function answer(c: Customer, a: Answer): { sold: number } | { left: true } | { customer: Customer } {
  if (a === 'take') return { sold: c.offer }
  const ask = a === 'hold' ? c.ask : middle(c)
  if (ask <= c.most) return { sold: ask }
  if (c.patience <= 0) return { left: true }
  return { customer: { ...c, ask, patience: c.patience - 1, offer: Math.min(c.most, five(c.offer + (c.most - c.offer) * 0.6)) } }
}
