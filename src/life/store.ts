/** Holds the running life, saves it in the browser, and turns taps into rules. */
import { create } from 'zustand'
import { isOpen } from '../city/venue'
import type { Pt } from '../shared/geometry'
import { daytime, player, useGame, view } from '../store'
import type { Answer } from './haggle'
import type { SpotId } from './places'
import * as rules from './rules'
import type { Life, Meal } from './rules'

const KEY = 'long-street-life'
type Save = { life: Life; at: Pt }

function readSave(): Save | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null'), life = rules.readLife(JSON.stringify(raw?.life ?? null))
    return life && { life, at: Array.isArray(raw.at) && raw.at.length === 2 && raw.at.every(Number.isFinite) ? raw.at : [0, 0] }
  } catch { return null }
}

export type Panel = 'room' | 'dorm' | 'cafe' | 'fruit' | 'stall' | 'table' | null

type State = {
  /** The 3D world is up and can move the player. */
  ready: boolean
  /** Null while looking around without playing. */
  life: Life | null
  saved: Save | null
  /** False when the browser refuses to store anything. */
  canSave: boolean
  /** The week was opened in another tab, so this one stopped. */
  elsewhere: boolean
  panel: Panel
  /** The spot in reach, and its distance pointer. */
  near: SpotId | null
  /** Waiting at this taxi stop, or -1. */
  waiting: number
  /** A taxi has pulled up beside the player. */
  taxiHere: boolean
  /** Index of the taxi the player is in, or -1, the stop asked for, and the next stop. */
  riding: number
  off: number
  nextStop: number
  note: { text: string; id: number } | null
  /** Shown over black while a night passes. */
  dawn: { text: string; id: number } | null
  /** What the last customer said back. */
  reply: string
  /** The restaurant table the player is sitting at, or -1, and what is on its way to them. */
  seat: number
  order: { meal: Meal; stage: 'cooking' | 'eating' } | null
}

export const useLife = create<State>(() => ({
  ready: false, life: null, saved: readSave(), canSave: true, elsewhere: false, panel: null, near: null, waiting: -1, taxiHere: false, riding: -1, off: -1, nextStop: -1, note: null, dawn: null, reply: '', seat: -1, order: null,
}))
const get = useLife.getState, set = useLife.setState

let ids = 0
/** Shows a message, and forgets it once it has faded, so it can't come back when the screen is redrawn. */
export function say(text: string) {
  const id = ++ids
  set({ note: { text, id } })
  setTimeout(() => { if (get().note?.id === id) set({ note: null }) }, 5000)
}

/** How things stood when the player got into a taxi. Kept as the save until the ride ends, so leaving halfway costs nothing. */
let beforeRide: Save | null = null

export function save() {
  const { life } = get()
  if (!life) return
  const record: Save = get().riding >= 0 && beforeRide ? beforeRide : { life, at: [player.x, player.z] }
  try {
    localStorage.setItem(KEY, JSON.stringify(record))
    set({ saved: record, canSave: true })
  } catch { set({ saved: record, canSave: false }) }
}
const apply = (life: Life) => { set({ life }); save() }

/** Moves the player, set by the 3D world once it is ready. */
export const world: { put: (at: Pt, face?: Pt) => void; go: (id: SpotId) => void } = { put: () => {}, go: () => {} }

/** Gets the player into the taxi standing at a stop. Set by the 3D world, which knows where the taxis are. */
export const rank: { board: (stop: number) => void } = { board: () => {} }

export function begin(fresh: boolean) {
  set({ elsewhere: false })
  const { saved } = get()
  if (fresh || !saved) {
    set({ life: rules.newLife(Date.now()) })
    world.go('home')
    say(`You’ve got a room, a bag and ${rules.rand(rules.START_CASH)}. Rent is ${rules.rand(rules.RENT)} on Sunday night.`)
  } else {
    set({ life: saved.life, panel: saved.life.shift ? 'stall' : null })
    if (saved.life.shift) world.go('stall')
    else world.put(saved.at)
  }
  save()
  useGame.getState().set({ started: true })
}

export function leave() {
  save()
  close()
}

function close() {
  view.shot = null
  view.ride = false
  daytime.reset()
  set({ life: null, panel: null, seat: -1, order: null, waiting: -1, riding: -1, off: -1, taxiHere: false, near: null })
  useGame.getState().set({ started: false, menu: false, hidden: false })
}

/** True while the clock should stand still. */
export const paused = () => { const s = get(); return !s.life || !!s.panel || !!s.life.report || useGame.getState().menu || document.hidden }

export function tick(minutes: number, running: boolean) {
  const { life, riding } = get()
  if (!life || paused()) return
  const next = rules.pass(life, minutes, running && riding < 0 ? minutes * 0.07 : 0)
  set({ life: next })
  if ((next.time >= rules.MIDNIGHT || next.energy <= 0) && riding < 0) bed(true)
}

const nights: Record<'rough' | 'dorm' | 'room', string> = {
  rough: 'You were worn out and dropped off. Someone walked you home.', dorm: 'You slept badly in the dorm.', room: 'You slept well.',
}
export function bed(rough = false) {
  const { life } = get()
  if (!life) return
  const next = rules.sleep(life, rough), id = ++ids
  set({ panel: null, seat: -1, order: null, waiting: -1, taxiHere: false, dawn: { text: `${rules.DAYS[next.day - 1]}, ${rules.clock(next.time)}`, id } })
  setTimeout(() => { if (get().dawn?.id === id) set({ dawn: null }) }, 2600)
  apply(next)
  world.go(next.lodging === 'room' ? 'home' : 'dorm')
  say(nights[rough ? 'rough' : life.lodging])
  save()
}

export const doneReading = () => { const { life } = get(); if (life) apply({ ...life, report: null }) }

export function use(id: SpotId) {
  const { life } = get()
  if (!life) return
  if (id === 'home') {
    if (life.lodging === 'room') return set({ panel: 'room' })
    if (life.cash < rules.RENT) return say(`Your old room costs ${rules.rand(rules.RENT)} up front. The dorm is just down the road.`)
    apply(rules.payRent(life))
    set({ panel: 'room' })
    return say('You paid a week’s rent and got your room back.')
  }
  if (id === 'dorm') return life.lodging === 'dorm' ? set({ panel: 'dorm' }) : say('You have your own room up the road.')
  if (id === 'cafe' || id === 'fruit') {
    if (!rules.shopOpen(life.time)) return say('Closed. It opens from 07:00 to 21:00.')
    return set({ panel: id })
  }
  if (id.startsWith('table')) return set({ panel: 'table', seat: Number(id.slice(5)), order: null })
  if (id === 'stall') {
    const why = rules.shiftBlock(life)
    if (why) return say(why)
    if (rules.broke(life)) say('Auntie Joy sees you’re hungry and shares her lunch.')
    set({ panel: 'stall', reply: '' })
    return apply(rules.startShift(life))
  }
  if (life.cash < rules.FARE) return say(`The fare is ${rules.rand(rules.FARE)}, and you have ${rules.rand(life.cash)}.`)
  set({ waiting: Number(id.slice(4)) })
}

export function buy(meal: Meal) {
  const { life } = get()
  if (!life || life.cash < meal.price) return
  apply(rules.eat(life, meal))
}

/** Buys over a counter. Eating takes time, so the shop may shut before there is time for more. */
export function shop(meal: Meal) {
  buy(meal)
  const { life } = get()
  if (life && !rules.shopOpen(life.time)) { closePanel(); say('They’re closing up for the night.') }
}

/** At a table: ask for a dish, have it put down, and finish it. The bill is paid at the end. */
export function order(meal: Meal) {
  const { life, order } = get()
  if (life && !order && life.cash >= meal.price) set({ order: { meal, stage: 'cooking' } })
}
export const served = () => { const { order } = get(); if (order) set({ order: { ...order, stage: 'eating' } }) }
export function finishMeal() {
  const { order } = get()
  if (!order) return
  buy(order.meal)
  set({ order: null })
  const { life } = get()
  if (life && !isOpen(life.time)) { closePanel(); say('Mama Zola’s is closing. Thank you, come again!') }
}

const SOLD = ['Sharp, I’ll take it.', 'Deal. Thank you!', 'Lovely. Can you wrap it for me?']
const BETTER = ['Hmm. What about', 'Too much for me. I can do', 'Come on, help me out:']
export function serve(a: Answer) {
  const { life } = get(), out = life && rules.serve(life, a)
  if (!life || !out) return
  const k = life.shift!.served % 3, { result } = out
  set({
    reply: 'sold' in result ? `“${SOLD[k]}” Sold for ${rules.rand(result.sold)}. Your cut: ${rules.rand(rules.cut(life.shift!.customer.good, result.sold))}.`
      : 'left' in result ? 'They shake their head and walk on.' : `“${BETTER[k]} ${rules.rand(result.customer.offer)}?”`,
  })
  apply(out.life)
}
export function finishShift() {
  const { life } = get()
  if (!life?.shift) return
  const earned = rules.shiftPay(life.shift)
  apply(rules.endShift(life))
  set({ panel: null, reply: '' })
  say(`Shift done. You earned ${rules.rand(earned)}.`)
}

export const rent = () => { const { life } = get(); if (life) { apply(rules.payRent(life)); say('Rent paid for this week.') } }
export const phone = () => { const { life } = get(); if (life) { apply(rules.phoneHome(life)); say('You caught up with your family. That helped.') } }
export const nap = () => { const { life } = get(); if (life) { apply(rules.nap(life)); say('You slept for two hours.') } }
export const closePanel = () => { set({ panel: null, seat: -1, order: null }); save() }

export function board(taxi: number) {
  const { life } = get()
  if (!life || life.cash < rules.FARE) return
  beforeRide = { life, at: [player.x, player.z] }
  set({ life: rules.boardTaxi(life), riding: taxi, waiting: -1, taxiHere: false, off: -1 })
  save()
}

addEventListener('pagehide', save)
// The tab that opened the week last keeps it. Any other stops, so an old copy never overwrites a newer one.
addEventListener('storage', (e) => {
  if (e.key !== KEY && e.key !== null) return
  set({ saved: readSave() })
  if (get().life) { close(); set({ elsewhere: true }) }
})
document.addEventListener('visibilitychange', () => { if (document.hidden) save() })
