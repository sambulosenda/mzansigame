/** Orders at the coffee cart, how a cup is made and what it earns. No drawing or timing in here, so it can be tested. */
export type Base = 'coffee' | 'rooibos'
export type Top = 'none' | 'water' | 'milk' | 'foam'
export type Cup = { base: Base; top: Top; sugar: number }

/** A red cappuccino is a Cape idea: rooibos pressed like espresso. */
export const DRINKS: { name: string; base: Base; top: Top }[] = [
  { name: 'espresso', base: 'coffee', top: 'none' },
  { name: 'americano', base: 'coffee', top: 'water' },
  { name: 'flat white', base: 'coffee', top: 'milk' },
  { name: 'cappuccino', base: 'coffee', top: 'foam' },
  { name: 'rooibos latte', base: 'rooibos', top: 'milk' },
  { name: 'red cappuccino', base: 'rooibos', top: 'foam' },
]
export const BASES: Record<Base, string> = { coffee: 'Coffee', rooibos: 'Rooibos' }
export const TOPS: Record<Top, string> = { none: 'Nothing', water: 'Hot water', milk: 'Milk', foam: 'Foam' }
export const recipe = (drink: number) => {
  const { base, top } = DRINKS[drink], shot = base === 'coffee' ? 'coffee' : 'rooibos'
  return top === 'none' ? `just ${shot}` : `${shot} with ${{ water: 'hot water', milk: 'milk', foam: 'foam' }[top]}`
}

export const CUSTOMERS = 8, BASE_PAY = 120
const SUGARS = ['no sugar', 'one sugar', 'two sugars']
/** `name` is replaced by the drink and `sugar` by how they take it. */
const LINES = [
  'Morning! One name, sugar, please.', 'A name for me. sugar.', 'I’m late for work. name, sugar, quickly please!', 'What’s good? No, wait, a name. sugar.',
  'My usual, hey: name, sugar.', 'Can I get a name with sugar?', 'Shame, long night. A name, sugar.',
]

export type Order = {
  drink: number; sugar: number; line: string
  /** The right moment to stop, from 0 to 100, and how many seconds the needle takes to get to 100. */
  target: number; seconds: number
  /** They have already sent one cup back. */
  again: boolean
}
export type Bar = { served: number; order: Order; tips: number[]; lost: number }

export function nextOrder(random: () => number, served: number): Order {
  const drink = Math.floor(random() * DRINKS.length), sugar = Math.floor(random() * SUGARS.length)
  const name = DRINKS[drink].name, line = LINES[Math.floor(random() * LINES.length)].replace(/a name/i, (a) => (/^[aeiou]/.test(name) ? `${a[0]}n ${name}` : `${a[0]} ${name}`)).replace('name', name).replace('sugar', SUGARS[sugar])
  return {
    drink, sugar, again: false, target: Math.round(58 + random() * 24), seconds: Math.round((3.4 - served * 0.16) * 10) / 10,
    // A sentence may begin with the drink or the sugar.
    line: line.replace(/(^|[.!?] )([a-z])/g, (_, gap: string, letter: string) => gap + letter.toUpperCase()),
  }
}

/** How far from the right moment still counts. */
export const PERFECT = 5, FINE = 14
export type Made = 'wrong' | 'gone' | 'perfect' | 'fine' | 'bad'

/** Hands over a cup, stopped at `at` on the dial. A wrong cup is made again once, then they walk off. */
export function hand(order: Order, cup: Cup, at: number): Made {
  const { base, top } = DRINKS[order.drink]
  if (cup.base !== base || cup.top !== top || cup.sugar !== order.sugar) return order.again ? 'gone' : 'wrong'
  const off = Math.abs(at - order.target)
  return off <= PERFECT ? 'perfect' : off <= FINE ? 'fine' : 'bad'
}

const TIPS = { perfect: 20, fine: 14, bad: 5 }
/** People tip a friendly face more. Someone who had to wait for a second cup gives half. */
export const tipFor = (made: 'perfect' | 'fine' | 'bad', again: boolean, mood: number) => Math.round(TIPS[made] * (again ? 0.5 : 1) * (0.8 + mood / 250))

const THANKS = { perfect: ['“Yoh, that’s a proper coffee!”', '“Perfect. You’ve got the touch.”', '“Now that’s how you start a day.”'], fine: ['“Thanks, that’s nice.”', '“Lekker, thank you.”', '“Shot, have a good one.”'], bad: ['“Hmm. It’s a bit off, but thanks.”', '“It’s hot, at least.”', '“I’ll drink it.”'] }
/** What the customer says to it. `served` is how many came before them. */
export const answer = (made: Made, tip: number, served: number) =>
  made === 'wrong' ? '“Sorry, that’s not what I asked for.” Make it again.' : made === 'gone' ? 'Wrong again. They gave up and walked off.' : `${THANKS[made][served % 3]} R${tip} tip.`

export const barOver = (bar: Bar) => bar.served >= CUSTOMERS
export const barPay = (bar: Bar) => BASE_PAY + bar.tips.reduce((a, b) => a + b, 0)

const whole = (v: unknown, top: number) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= top
/** Checks a shift read back from a save. */
export const goodBar = (b: Bar) =>
  !!b && whole(b.served, CUSTOMERS) && whole(b.lost, CUSTOMERS) && Array.isArray(b.tips) && b.tips.length <= CUSTOMERS && b.tips.every((t) => whole(t, 30))
  && !!b.order && whole(b.order.drink, DRINKS.length - 1) && whole(b.order.sugar, 2) && typeof b.order.line === 'string' && typeof b.order.again === 'boolean'
  && whole(b.order.target, 100) && Number.isFinite(b.order.seconds) && b.order.seconds > 0.5
