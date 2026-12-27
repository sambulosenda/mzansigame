/** Holds the running life, saves it in the browser, and turns taps into rules. */
import { readFor } from '../shared/reading'
import { create } from 'zustand'
import { isOpen } from '../city/venue'
import { PLACES_TO_EAT, isServing } from '../city/eateries'
import { RESTAURANT } from '../city/listing'
import type { Pt } from '../shared/geometry'
import { browsing, daytime, player, useGame, view } from '../store'
import type { Person } from '../friends/protocol'
import { answer } from './coffee'
import type { Cup } from './coffee'
import { changeFor } from './gaatjie'
import type { Change, Trip } from './gaatjie'
import type { Answer } from './haggle'
import { FIRST_OUTFIT, FIRST_SELF, changed, thing, tidy } from './things'
import type { Look, RoomSlot, Self } from './things'
import { eatingAt, stopAt } from './places'
import type { SpotId } from './places'
import * as grow from './grow'
import { chapterOf, stepDone } from './chapters'
import { BOOK, JOBS, KIT, MAMA, RANKS, WEEKLY_PAY, isClose, rankOf, stampOf } from './path'
import type { Kit, PersonId } from './path'
import { PEOPLE } from './stories'
import * as rules from './rules'
import * as coast from './coast'
import * as peak from './peak'
import { forecast, news } from './weather'
import { NIGHT, TIP, isFirstThursday, isNightOut, isParty, openNow } from './nights'
import { ALL, BONUS, isDone, tasksFor } from './tasks'
import type { Moment, Part } from './moments'
import { talkedTo } from '../mountain/people'
import type { Local } from '../mountain/people'
import { gunBetween } from '../sound/day'
import type { Life, Meal } from './rules'

const KEY = 'long-street-life'
/** `by` is the tab that wrote it, so carrying on an unchanged week still tells other tabs about it. */
type Save = { life: Life; at: Pt; /** The part of the city, Long Street unless it says so. */ area?: Area; by?: string }
/** Parts of the city with a 3D world of their own. */
export type Area = 'town' | 'seapoint' | 'mountain' | 'coast'
const TAB = Math.random().toString(36).slice(2)

function readSave(): Save | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null'), life = rules.readLife(JSON.stringify(raw?.life ?? null))
    return life && { life, at: Array.isArray(raw.at) && raw.at.length === 2 && raw.at.every(Number.isFinite) ? raw.at : [0, 0], ...(raw.area === 'seapoint' || raw.area === 'mountain' ? { area: raw.area } : {}) }
  } catch { return null }
}

/** The character made in this browser, for before there is a week to keep it in, and for playing with friends without one. */
const ME = 'long-street-me'
function readMe(): Look | null {
  try {
    const raw = JSON.parse(localStorage.getItem(ME) ?? 'null')
    if (!raw?.self) return null
    const { self, outfit } = tidy([], raw.outfit, raw.self, null)
    return { self, outfit }
  } catch { return null }
}

export type Panel = 'room' | 'dorm' | 'till' | 'seat' | 'fruit' | 'stall' | 'table' | 'taxi' | 'coffee' | 'clothes' | 'wardrobe' | 'furniture' | 'decor' | 'cooker' | 'gallery' | 'braai' | 'today' | 'goals' | 'talk' | 'mine' | 'shop' | 'chapter' | 'moment' | null

/** Screens that show the player's own room. The furniture shop does too, so you see a thing in its place before you buy it. */
const ROOM: Panel[] = ['room', 'wardrobe', 'decor', 'cooker', 'furniture']
export const inRoom = (panel: Panel) => ROOM.includes(panel)

/** `then` puts the player down once the other place is there, and `back` picks up where they were if it can't be loaded. */
type Journey = { to: Area; text: string; then: () => void; back: () => void; up: boolean }

/**
 * The taxi to the other part of the city, once the player is in it: standing at the kerb while friends get in, driving off, and
 * pulling in at the far end. The screen is dark between the last two, because the road between isn't in the game.
 */
export type Far = { leg: 'wait' | 'off' | 'on'; to: Area; /** Sea Point, where it isn't given. */ from?: Area; text: string; /** The friends in it, or null when strangers fill the seats. */ mates: Person[] | null; /** Sees the player out at the far end. */ done: () => void; /** What to do when the other place can't be loaded. */ lost: () => void }

export type Talk = { id: PersonId; lines: string[]; ask?: string; /** This is a part of their story. */ part?: number }
type State = {
  /** The 3D world is up and can move the player. */
  ready: boolean
  /** The part of the city that is up, and the trip to another one, shown over black until that one is up. */
  area: Area
  journey: Journey | null
  far: Far | null
  /** On the cable car, and which way it is going. */
  car: 'up' | 'down' | null
  /** Sitting on the bench at the edge, watching the sun go down. */
  resting: boolean
  /** Null while looking around without playing. */
  life: Life | null
  /** The taxi round being worked with friends, and who else is in it. A round worked alone is part of the life. */
  joint: { trip: Trip; mates: Person[] } | null
  saved: Save | null
  /** The character made here, if any, and the one being made now. */
  me: Look | null
  making: Look | null
  /** False when the browser refuses to store anything. */
  canSave: boolean
  /** The week was opened in another tab, so this one stopped. */
  elsewhere: boolean
  panel: Panel
  /** The spot in reach, and its distance pointer. */
  near: SpotId | null
  /** The spot the yellow arrow points to. */
  aim: SpotId | null
  /** Waiting at this taxi stop, or -1. */
  waiting: number
  /** A taxi has pulled up beside the player. */
  taxiHere: boolean
  /** Index of the taxi the player is in, or -1, the stop asked for, and the next stop. */
  riding: number
  off: number
  nextStop: number
  note: { text: string; id: number } | null
  /** Uncle Faiez has you down for the next round, and his taxi is on its way. */
  hired: boolean
  /** What you last shouted as the gaatjie, and whether people are still getting in. */
  shout: { text: string; id: number } | null
  boarding: boolean
  /** The last cup made at the coffee cart, and whether the machine is running. */
  made: Cup | null
  brewing: boolean
  /** Shown over black while a night passes. */
  dawn: { text: string; id: number } | null
  /** What the last customer said back. */
  reply: string
  /** The clothes or furniture being looked at before buying, by id. */
  trying: string | null
  /** The part of the room being changed, for the camera to turn to. */
  focus: RoomSlot | null
  /** The place to eat the player is ordering in, as in PLACES_TO_EAT, or -1. */
  place: number
  /** The table they are sitting at there or at Mama Africa, or -1, and what is on its way to them. */
  seat: number
  order: { meal: Meal; stage: 'cooking' | 'eating' } | null
  /** The gallery being visited, and which of its two pictures is in front of you. */
  gallery: number
  picture: 0 | 1
  /** Who the player is talking to, and what they just said. `ask` is what they want from you. */
  talk: Talk | null
  /** Whoever is waiting in the street to stop you, and which answer you gave, or -1. They stay until you have walked off. */
  stranger: { moment: Moment; part: Part; said: number } | null
  /** The same, for whoever is in reach at the top of the mountain. */
  met: { who: Local; said: number } | null
  /** A daily task that was just finished. */
  won: { text: string; id: number } | null
}

export const useLife = create<State>(() => ({
  ready: false, area: 'town', journey: null, far: null, car: null, resting: false, life: null, joint: null, saved: readSave(), me: readMe(), making: null, canSave: true, elsewhere: false, panel: null, near: null, aim: null, waiting: -1, taxiHere: false, riding: -1, off: -1, nextStop: -1, hired: false, shout: null, boarding: false, made: null, brewing: false, note: null, dawn: null, reply: '', place: -1, seat: -1, order: null, trying: null, focus: null, gallery: 0, picture: 0, talk: null, stranger: null, met: null, won: null,
}))
const get = useLife.getState, set = useLife.setState

const FIRST_LOOK: Look = { self: FIRST_SELF, outfit: FIRST_OUTFIT }
/** How the player looks now. A week keeps its own look, because clothes are bought in it. */
export const lookOf = (s = get()): Look => s.making ?? s.life ?? s.saved?.life ?? s.me ?? FIRST_LOOK
/** This browser has a character already. */
export const known = (s = get()) => !!(s.saved ?? s.me)

let ids = 0
/** Shows a message, and forgets it once it has faded, so it can't come back when the screen is redrawn. */
export function say(text: string) {
  const id = ++ids
  set({ note: { text, id } })
  setTimeout(() => { if (get().note?.id === id) set({ note: null }) }, readFor(text))
}

/** How things stood when the player got into a taxi. Kept as the save until the ride ends, so leaving halfway costs nothing. */
let beforeRide: Save | null = null

/** The tab that wrote the save in the browser now. */
const owner = () => { try { return (JSON.parse(localStorage.getItem(KEY) ?? 'null') as Save | null)?.by } catch { return undefined } }
/** True once this tab has written the week it is playing. */
let mine = false
/** Another tab has taken the week over, so this one stops. */
function handOver() { mine = false; close(); set({ saved: readSave(), elsewhere: true }) }

export function save() {
  const { life } = get()
  if (!life) return
  // Another tab may have saved something newer before this one was told.
  const last = owner()
  if (mine && last && last !== TAB) return handOver()
  const { area, journey } = get()
  // The hired car isn't kept: whoever comes back later is at the office, with what is left of the day.
  const record: Save = (aboard() || journey) && beforeRide ? beforeRide : area === 'coast' ? { life, at: office } : { life, at: [player.x, player.z], ...(area === 'town' ? {} : { area }) }
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...record, by: TAB }))
    mine = true
    set({ saved: record, canSave: true })
  } catch { set({ saved: record, canSave: false }) }
}
function apply(next: Life) {
  const { life: old, panel } = get()
  // Work and meals move the clock on too, and may carry it past the noon gun. Out of doors, that counts.
  const heard = old && old.week === next.week && old.day === next.day && !inRoom(panel) && panel !== 'dorm' && gunBetween(next.day, old.time, next.time)
  set({ life: grow.advance(heard ? rules.mark(next, 'gun') : next) })
  save()
}

/** Moves the player, set by the 3D world once it is ready. */
export const world: { put: (at: Pt, face?: Pt, /** Behind a counter, where nobody could walk. */ exact?: boolean) => void; go: (id: SpotId) => void; /** Where a new week 1 begins. */ arrive: () => void } = { put: () => {}, go: () => {}, arrive: () => {} }

/** Gets the player into the taxi standing at a stop. Set by the 3D world, which knows where the taxis are. */
export const rank: { board: (stop: number) => void; hire: (stop: number) => void; /** Puts a taxi back at a stop, to carry on a saved round. */ resume: (stop: number) => number; /** Lets the player out at the end of a round. */ drop: (stop: number) => void } = {
  board: () => {}, hire: () => {}, resume: () => 0, drop: () => {},
}

/** The people at the stops during a round, moved by the 3D world. */
export const crowd: {
  /** Puts groups at a stop. */
  stand: (stop: number, groups: number[]) => void
  /** These groups walk over and climb in. */
  come: (groups: number[]) => void
  /** This many get out and walk off. */
  out: (people: number) => void
  /** This group gives up and walks off. */
  leave: (people: number) => void
} = { stand: () => {}, come: () => {}, out: () => {}, leave: () => {} }

/** Takes the player to another part of the city. App loads it, then calls `arrived` and, once it has been drawn, `landed`. */
export function move(to: Area, text: string, then: () => void, back = () => {}) {
  if (get().area === to) return then()
  if (!get().journey) set({ journey: { to, text, then, back, up: false }, near: null, aim: null })
}
/** The other place is up, so the player can be put down in it. */
export function arrived(area: Area) {
  const { journey } = get()
  set({ area, ready: true })
  if (journey?.to !== area || journey.up) return
  set({ journey: { ...journey, up: true } })
  journey.then()
}
export function landed() {
  const { journey, life } = get()
  if (!journey?.up) return
  const id = ++ids
  if (!get().far) beforeRide = null
  set({ journey: null, dawn: life ? { text: journey.text, id } : null })
  setTimeout(() => { if (get().dawn?.id === id) set({ dawn: null }) }, 2600)
  save()
}
export function lost() {
  const { journey } = get()
  beforeRide = null
  set({ journey: null })
  journey?.back()
}

const NAMED: Record<Area, string> = { town: 'Long Street', seapoint: 'Sea Point', mountain: 'Table Mountain', coast: 'Chapman’s Peak' }
/** The sign a taxi pulls in at. In town that depends on where it comes from. */
const stopFor = (to: Area, from: Area = 'seapoint'): SpotId => (to === 'town' ? (from === 'mountain' ? 'mountain' : 'seapoint') : 'town')
/** Which of the two taxis out of town this ride is. */
export const routeOf = (far: Far): Area => (far.to === 'town' ? far.from ?? 'seapoint' : far.to)

/** Catches a taxi between Long Street and another part of the city. It is paid for on arrival, so closing the game halfway costs nothing. */
function rideTo(to: Area) {
  const { life, area } = get()
  if (!life) return
  beforeRide = { life, at: [player.x, player.z], ...(area === 'town' ? {} : { area }) }
  const text = to === 'town' ? 'Back to Long Street' : `To ${NAMED[to]}`, lost = () => say('The taxi couldn’t get through. Check your connection and try again.')
  set({ far: { leg: 'off', to, from: area, text, mates: null, lost, done: () => {
    // Down at the stop for the way back.
    world.go(stopFor(to, area))
    const { life: now } = get()
    if (!now) return
    const next = rules.rideFar(now)
    set({ life: grow.advance(to === 'seapoint' ? rules.seaAir(next) : next) })
    say(to === 'seapoint' ? 'Sea Point. Breathe in that sea air! Taxis back to town stop here too.' : to === 'mountain' ? peak.closed(next) ?? `The lower cable station. Tickets are ${rules.rand(peak.TICKET)}, there and back. The steps up are free.` : area === 'mountain' ? 'You got off at Long and Dorp.' : 'You got off at Long and Castle.')
  } }, near: null })
}

/** The round the player is working as a gaatjie, alone or with friends. */
export const tripOf = (s = get()) => s.life?.trip ?? s.joint?.trip ?? null
/** The friends in the taxi with the player, on either kind of ride, or null when there are none to expect. */
export const matesOf = (s = get()) => s.far?.mates ?? s.joint?.mates ?? null
/** The player is in a taxi, on either kind of ride. */
export const aboard = (s = get()) => s.riding >= 0 || !!s.far || !!s.car
/** Back to walking, wherever they now stand. */
export function alight() {
  if (!get().far) return
  set({ far: null })
  view.ride = false
  useGame.getState().set({ hidden: false })
}
/** The taxi has left this part of the city behind, or the player doesn't want to watch it do so. */
export function leaveArea(skip = false) {
  const { far, journey } = get()
  if (!far || journey) return
  move(far.to, far.text, () => {
    // They may have left the game or the street while it was loading.
    if (get().far !== far) return
    world.go(stopFor(far.to, far.from))
    // Loading the place turned the view, so it starts again looking down the road.
    view.ride = false
    if (skip) getOff()
    else set({ far: { ...far, leg: 'on' } })
  }, () => { alight(); world.go(far.to === 'town' ? 'town' : far.to as SpotId); far.lost() })
}
/** The taxi has pulled in at the other end. */
export function getOff() {
  const { far } = get()
  if (!far) return
  alight()
  beforeRide = null
  far.done()
  save()
}
export function skipRide() {
  const leg = get().far?.leg
  if (leg === 'off') leaveArea(true)
  else if (leg === 'on') getOff()
}

/** Steps into the cable car. Paid for at the top, so closing the game halfway costs nothing. */
export function rideCar(way: 'up' | 'down') {
  const { life, area, car } = get()
  if (!life || car) return
  const why = way === 'up' ? peak.block(life) : null
  if (why) return say(why)
  beforeRide = { life, at: [player.x, player.z], area }
  const id = ++ids
  set({ car: way, resting: false, near: null, dawn: { text: way === 'up' ? 'Up Table Mountain' : 'Back down', id } })
  setTimeout(() => { if (get().dawn?.id === id) set({ dawn: null }) }, 2600)
}
/** The doors open at the other end, or the player doesn't want to watch any longer. */
export function leaveCar() {
  const { car, life } = get()
  if (!car) return
  const id = ++ids, up = car === 'up', first = !!life && !life.path.seen.includes('see:table')
  beforeRide = null
  world.go(up ? 'down' : 'up')
  set({ car: null, dawn: { text: up ? 'The top, 1 067 metres' : 'The lower station', id } })
  setTimeout(() => { if (get().dawn?.id === id) set({ dawn: null }) }, 2600)
  if (!life) return
  set({ life: grow.advance(up ? peak.wentUp(life) : peak.wentDown(life)) })
  say(up ? (first ? 'You’re on top of Table Mountain! Walk the paths, and look out for dassies.' : `You’re at the top. The last car down is at ${rules.clock(peak.LAST_DOWN)}.`) : 'Back at the lower station. The taxi to town stops down the road.')
  save()
}
/** Said as the black screen with the place's name lifts. */
const sayAfter = (text: string) => { setTimeout(() => { if (get().life) say(text) }, 2200) }
/** Up or down Platteklip Gorge on foot, which costs nothing but time and energy. */
export function climb(way: 'up' | 'down') {
  const { life, car } = get()
  if (!life || car) return
  const why = way === 'up' ? peak.cantClimb(life) : null
  if (why) return say(why)
  const id = ++ids, up = way === 'up', first = !life.path.seen.includes('live:gorge')
  world.go(up ? 'down' : 'up')
  set({ resting: false, near: null, dawn: { text: up ? 'Up Platteklip Gorge on foot' : 'Down Platteklip Gorge', id } })
  setTimeout(() => { if (get().dawn?.id === id) set({ dawn: null }) }, 2600)
  apply(up ? peak.climbedUp(life) : peak.climbedDown(life))
  sayAfter(!up ? 'Down again, on shaky legs. The taxi to town stops down the road.' : first ? 'Two and a half hours of giant steps, and everyone coming down said “nearly there”. You did it!' : 'You’re at the top, on your own two feet.')
}
/** From Long Street to the lower station on foot, for whoever hasn't the taxi fare. */
function walkThere() {
  const { life } = get()
  if (!life) return
  const why = peak.cantWalk(life)
  if (why) return say(`${why} A shift will earn you the taxi fare.`)
  beforeRide = { life, at: [player.x, player.z] }
  move('mountain', 'Walking up to the mountain', () => {
    world.go('up')
    const { life: now } = get()
    if (!now) return
    set({ life: grow.advance(peak.walkedThere(now)) })
    sayAfter(`You walked up Kloof Nek Road. The steps to the top are free. The cable car is ${rules.rand(peak.TICKET)}.`)
  }, () => { world.go('mountain'); say('The mountain wouldn’t load. Check your connection and try again.') })
}
/** Where the player stood when they took the keys. */
let office: Pt = [0, 0]
/** Hires the car, which waits at the Hout Bay end of Chapman's Peak Drive. */
function takeCar() {
  const { life } = get()
  if (!life) return
  const why = coast.cantHire(life)
  if (why) return say(why)
  office = [player.x, player.z]
  beforeRide = { life, at: office }
  move('coast', 'Through Hout Bay to Chapman’s Peak', () => {
    world.go('hire')
    const { life: now } = get()
    if (!now) return
    set({ life: grow.advance(coast.hired(now)) })
    sayAfter('She’s yours for the day. Keep left, and stop at the toll. The lookout is five kilometres on.')
  }, () => { world.go('hire'); say('The road wouldn’t load. Check your connection and try again.') })
}
/** Hands the keys back at either end, and rides home to Long Street. */
export function returnCar(end: 'hout' | 'noordhoek') {
  const { life, journey } = get()
  if (!life || journey) return
  stand()
  move('town', 'Back to Long Street', () => {
    world.go('hire')
    const { life: now } = get()
    if (!now) return
    set({ life: grow.advance(coast.drivenHome(now, end)) })
    say(now.did.includes('live:chapmans') ? 'Keys back, sand in your shoes, and a sunset you won’t forget.' : 'You gave the keys back. What a road!')
  }, () => say('The way back wouldn’t load. Check your connection and try again.'))
}
/** Pays at the booth. The boom goes up for whoever has. */
export function toll() {
  const { life } = get()
  if (!life || coast.tollPaid(life)) return
  apply(coast.payToll(life))
  say(`${rules.rand(coast.TOLL)} for the toll. “Enjoy the drive, and keep an eye out for baboons!”`)
}
/** The view from the lookout, and staying for the sunset. */
export function sawCoast(sunset: boolean) {
  const { life } = get()
  if (!life) return
  const next = sunset ? coast.sawSunset(life) : coast.sawPeak(life)
  if (next !== life) apply(next)
}

/** What someone without the taxi fare is told. */
const short = (life: Life) => `The fare is ${rules.rand(rules.fareOf(life))}, and you have ${rules.rand(life.cash)}. Work a shift to earn more.`
/** Up from the bench. */
export const stand = () => { if (get().resting) set({ resting: false }) }

/** Opens the character screen. It is in the player's room, which is on Long Street. */
export const make = (look: Look) => move('town', 'Long Street', () => set({ making: look }))
/** Keeps the character. A saved week gets the new look too, unless it is about to be replaced. */
export function made(look: Look, fresh: boolean) {
  try { localStorage.setItem(ME, JSON.stringify(look)) } catch { /* It lasts until the page closes. */ }
  set({ me: look, making: null })
  if (fresh || !get().saved) return
  try {
    // Read again, and still signed by the tab that wrote it, so a week being played in another tab isn't disturbed.
    const by = owner(), saved = readSave() ?? get().saved!, record = { ...saved, life: { ...saved.life, ...look } }
    set({ saved: record })
    localStorage.setItem(KEY, JSON.stringify({ ...record, by }))
  } catch { set({ canSave: false }) }
}

export function begin(fresh: boolean) {
  const { saved } = get(), area = (!fresh && saved?.area) || 'town'
  // A week saved by the sea carries on there. If that can't be loaded, it carries on from the taxi stop in town.
  if (get().area !== area) return move(area, NAMED[area], () => begin(fresh), () => {
    if (!saved) return
    set({ saved: { life: saved.life, at: saved.at } })
    begin(false)
    world.go(stopFor('town', area))
    say(`${NAMED[area]} didn’t load, so you’re back on Long Street.`)
  })
  mine = false
  set({ elsewhere: false })
  if (fresh || !saved) {
    set({ life: { ...rules.newLife(Date.now()), ...(get().me ?? FIRST_LOOK) } })
    world.arrive()
    say(`Your room is up Long Street. The rent, ${rules.rand(rules.RENT)}, is due on Sunday night.`)
  } else {
    const { shift, trip, bar } = saved.life
    set({ life: saved.life, panel: shift ? 'stall' : trip ? 'taxi' : bar ? 'coffee' : null })
    if (trip) {
      beforeRide = null
      set({ riding: rank.resume(stopAt(trip.stop)), off: -1 })
      crowd.stand(stopAt(trip.stop + (trip.moving ? 1 : 0)), trip.kerb)
    } else if (shift || bar) world.go(bar ? 'cart' : shift?.own ? 'mine' : 'stall')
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
  alight()
  set({ car: null, resting: false })
  view.shot = null
  view.ride = false
  daytime.reset()
  set({ life: null, stranger: null, joint: null, panel: null, place: -1, seat: -1, order: null, waiting: -1, hired: false, riding: -1, off: -1, taxiHere: false, near: null, shout: null, boarding: false, made: null, brewing: false, reply: '', trying: null })
  useGame.getState().set({ started: false, menu: false, photo: false, hidden: false })
}

/** True while the clock should stand still. */
export const paused = () => { const s = get(); return !s.life || !!s.panel || !!s.journey || !!s.far || !!s.car || !!s.life.report || browsing() || useGame.getState().photo || document.hidden }

export function tick(minutes: number, running: boolean) {
  const { life, riding } = get()
  if (!life || paused()) return
  const next = rules.pass(life, minutes, running && riding < 0 ? minutes * 0.07 : 0)
  set({ life: gunBetween(life.day, life.time, next.time) ? grow.advance(rules.mark(next, 'gun')) : next })
  if ((next.time >= rules.MIDNIGHT || next.energy <= 0) && riding < 0) bed(true)
}

/** Says so when a shift brought a promotion. */
const promoted = (was: Life, now: Life) => { const up = JOBS.find((j) => rankOf(now.path.work[j.id]) > rankOf(was.path.work[j.id])); return up ? ` ${PEOPLE[up.boss].name} promotes you: ${RANKS[rankOf(now.path.work[up.id])].name}, ${Math.round(RANKS[rankOf(now.path.work[up.id])].raise * 100)}% more pay!` : '' }

const nights: Record<'rough' | 'dorm' | 'room', string> = {
  rough: 'You were worn out and dropped off. Someone walked you home.', dorm: 'You slept badly in the dorm.', room: 'You slept well.',
}
export function bed(rough = false) {
  const { life } = get()
  if (!life) return
  const next = rules.sleep(life, rough), id = ++ids
  const from = get().area
  set({ panel: null, resting: false, place: -1, seat: -1, order: null, trying: null, waiting: -1, hired: false, taxiHere: false, dawn: { text: `${rules.DAYS[next.day - 1]}, ${rules.clock(next.time)}`, id } })
  setTimeout(() => { if (get().dawn?.id === id) set({ dawn: null }) }, 2600)
  apply(next)
  const home = () => world.go(next.lodging === 'room' ? 'home' : 'dorm')
  if (get().area === 'town') home()
  else {
    // Asleep far from home. Were the game closed now, they would wake up here.
    beforeRide = from === 'coast' ? { life: next, at: office } : { life: next, at: [player.x, player.z], area: from }
    move('town', `${rules.DAYS[next.day - 1]}, ${rules.clock(next.time)}`, home, () => say(from === 'coast' ? 'They fetched the car, and you slept in the hire office.' : from === 'mountain' ? 'You slept at the cable station.' : 'You slept on a bench by the sea.'))
  }
  say(`${nights[rough ? 'rough' : life.lodging]}${forecast(next.week, next.day).windy ? ' The south-easter is blowing today.' : ''}${isFirstThursday(next.week, next.day) ? ` It’s First Thursdays: the galleries on Church Street open at ${rules.clock(NIGHT.opens)}.` : ''}`)
  save()
}

/** A car clipped the player. */
export function hurt() {
  const { life } = get()
  if (!life) return
  // The taxi they were waiting for doesn't matter now.
  set({ waiting: -1, hired: false, taxiHere: false })
  apply(rules.clipped(life))
}
/** After a bad knock: the clinic, shown over black, and then a lift back to a taxi stop. */
export function clinicVisit() {
  const { life, area } = get()
  if (!life) return
  const next = rules.clinic(life), paid = life.cash - next.cash, id = ++ids
  set({ dawn: { text: `The clinic, ${rules.clock(next.time)}`, id } })
  setTimeout(() => { if (get().dawn?.id === id) set({ dawn: null }) }, 2600)
  apply(next)
  world.go(area === 'town' ? 'stop1' : 'town')
  say(`${paid === rules.CLINIC ? `Nothing broken. The clinic cost ${rules.rand(paid)}` : paid ? `Nothing broken. The clinic took the ${rules.rand(paid)} you had` : 'Nothing broken, and the clinic saw you for free'}. Cross at the green man!`)
}

export const doneReading = () => { const { life } = get(); if (life) apply({ ...life, report: null }) }

export function use(id: SpotId) {
  const { life } = get()
  if (!life) return
  if (id === 'home') {
    if (life.lodging === 'room') return set({ panel: 'room' })
    if (life.cash < rules.rentOf(life)) return say(`Your old room costs ${rules.rand(rules.rentOf(life))} up front. The dorm is just down the road.`)
    apply(rules.payRent(life))
    set({ panel: 'room' })
    return say('You paid a week’s rent and got your room back.')
  }
  if (id === 'dorm') return life.lodging === 'dorm' ? set({ panel: 'dorm' }) : say('You have your own room up the road.')
  const eating = eatingAt(id)
  if (eating) {
    if (eating.kind === 'food' || !isServing(PLACES_TO_EAT[eating.place], life.time)) return
    return set({ panel: eating.kind, place: eating.place, seat: eating.table, order: null })
  }
  if (id === 'fruit') {
    if (!rules.shopOpen(life.time)) return say('Closed. It opens from 07:00 to 21:00.')
    return set({ panel: id })
  }
  if (id === 'clothes' || id === 'furniture') {
    if (!rules.storeOpen(life.time)) return say('Closed. It opens from 09:00 to 18:00.')
    if (id === 'furniture' && life.lodging === 'dorm') return say('You need a room of your own before you buy furniture.')
    return set({ panel: id, trying: null, focus: null })
  }
  if (id === 'up' && peak.byFoot(life)) return climb('up')
  if (id === 'down' && !peak.ridesDown(life)) return climb('down')
  if (id === 'up' || id === 'down') return rideCar(id)
  if (id === 'bench' || id === 'lookout') return set({ resting: true, near: null })
  if (id === 'hire') return takeCar()
  if (id === 'booth') return toll()
  if (id === 'hout' || id === 'noordhoek') return returnCar(id)
  if (id === 'seapoint' || id === 'mountain' || id === 'town') {
    if (id !== 'town' && life.cash < rules.fareOf(life)) return id === 'mountain' ? walkThere() : say(short(life))
    return rideTo(id)
  }
  if (id.startsWith('gallery')) {
    const gallery = Number(id.slice(7))
    apply(rules.visit(life, gallery))
    return set({ panel: 'gallery', gallery, picture: 0 })
  }
  if (id === 'moment') return talker()?.said === -1 ? set({ panel: 'moment' }) : undefined
  if (id === 'braai') return set({ panel: 'braai' })
  if (id === 'band') {
    if (life.did.includes('band')) return say('“Shot, my friend! Stay for another one.”')
    if (life.cash < TIP.price) return say(`You’d like to give them ${rules.rand(TIP.price)}, but you don’t have it.`)
    apply(rules.tipBand(life))
    return say(`You put ${rules.rand(TIP.price)} in the hat and stayed for a song.`)
  }
  if (id.startsWith('table')) return set({ panel: 'table', seat: Number(id.slice(5)), order: null })
  if (id === 'stall') {
    const why = rules.shiftBlock(life)
    if (why) return say(why)
    if (rules.broke(life)) say('Auntie Joy sees you’re hungry and shares her lunch.')
    set({ panel: 'stall', reply: '' })
    return apply(rules.startShift(life))
  }
  if (id === 'mine') return set({ panel: 'mine' })
  if (id === 'shop') return set({ panel: 'shop' })
  if (id === 'cart') {
    const why = rules.shiftBlock(life, 'cart')
    if (why) return say(why)
    if (rules.broke(life)) say('Lindiwe sees you’re hungry and gives you a muffin.')
    set({ panel: 'coffee', reply: '', made: null, brewing: false })
    return apply(rules.startBar(life))
  }
  if (id === 'crew') {
    const why = rules.shiftBlock(life, 'taxi')
    if (why) return say(why)
    set({ hired: true, waiting: stopAt(0) })
    return say(rules.broke(life) ? 'Uncle Faiez sees you’re hungry and shares his roti. His taxi is on its way.' : 'You’re on. Uncle Faiez’s taxi is on its way.')
  }
  if (life.cash < rules.fareOf(life)) return say(short(life))
  set({ waiting: Number(id.slice(4)) })
}

export function buy(meal: Meal) {
  const { life, panel, place } = get()
  if (!life || life.cash < meal.price) return
  // Each place to eat has its own stamp in the city book.
  apply(rules.eat(life, meal, panel === 'till' || panel === 'seat' ? stampOf(place) : panel === 'table' ? MAMA : undefined))
}

/** Buys over a counter. Eating takes time, so the shop may shut before there is time for more. */
export function shop(meal: Meal) {
  const before = get().life
  if (!before || !rules.canMake(before, meal)) return
  buy(meal)
  const { life, panel, place } = get()
  if (life && !(panel === 'braai' ? openNow(life) : panel === 'till' ? isServing(PLACES_TO_EAT[place], life.time) : rules.shopOpen(life.time))) { closePanel(); say('They’re closing up for the night.') }
}

/** At a table: ask for a dish, have it put down, and finish it. The bill is paid at the end. */
export function order(meal: Meal) {
  const { life, order } = get()
  if (life && !order && life.cash >= meal.price && rules.canMake(life, meal)) set({ order: { meal, stage: 'cooking' } })
}
export const served = () => { const { order } = get(); if (order) set({ order: { ...order, stage: 'eating' } }) }
export function finishMeal() {
  const { order } = get()
  if (!order) return
  buy(order.meal)
  set({ order: null })
  const { life, panel, place } = get()
  if (panel === 'seat') {
    if (life && !isServing(PLACES_TO_EAT[place], life.time)) { closePanel(); say('They’re closing up. Come again!') }
  } else if (life && !isOpen(life.time)) { closePanel(); say(`${RESTAURANT} is closing. Thank you, come again!`) }
}

const SOLD = ['Sharp, I’ll take it.', 'Deal. Thank you!', 'Sharp, I’ll take it. Can you wrap it for me?']
const BETTER = ['Hmm. What about', 'Too much for me. I can do', 'Come on, help me out:']
/** What the customer says back. `served` is how many came before them. */
export const haggleText = (result: { sold?: number; offer?: number }, good: number, served: number, /** At the player's own stall. */ own = false) =>
  result.sold !== undefined ? `“${SOLD[served % 3]}” Sold for ${rules.rand(result.sold)}.${own ? '' : ` Your cut: ${rules.rand(rules.cut(good, result.sold))}.`}`
    : result.offer !== undefined ? `“${BETTER[served % 3]} ${rules.rand(result.offer)}?”` : 'They shake their head and walk on.'
export function serve(a: Answer) {
  const { life } = get(), out = life && rules.serve(life, a)
  if (!life || !out) return
  const { result } = out, { customer, served } = life.shift!
  set({ reply: haggleText('customer' in result ? { offer: result.customer.offer } : 'sold' in result ? result : {}, customer.good, served, life.shift!.own) })
  apply(out.life)
}
export function finishShift() {
  const { life } = get()
  if (!life?.shift) return
  const { own } = life.shift, next = rules.endShift(life)
  set({ panel: null, reply: '' })
  apply(next)
  say(`${own ? 'Table packed away. You took' : 'Shift done. You earned'} ${rules.rand(next.cash - life.cash)}.${promoted(life, next)}`)
}

/** Starts the machine. The panel runs the dial and says where it was stopped. */
export const brew = (made: Cup) => set({ made, brewing: true, reply: '' })
export function handCup(at: number) {
  const { life, made: cup, brewing } = get(), out = life && cup && brewing && rules.handCup(life, cup, at)
  if (!life?.bar || !out) return
  const { made, tip } = out
  set({ brewing: false, reply: answer(made, tip, life.bar.served) })
  apply(out.life)
}
export function finishBar() {
  const { life } = get()
  if (!life?.bar) return
  const next = rules.endBar(life)
  set({ panel: null, reply: '', made: null })
  apply(next)
  say(`Shift done. You earned ${rules.rand(rules.lastPay(next))}.${promoted(life, next)}`)
}

/** The taxi has pulled up and you take the door. */
export function hire(taxi: number) {
  const { life } = get()
  if (!life) return
  const next = rules.startTrip(life)
  if (!next.trip) {
    // The day moved on while they waited.
    set({ hired: false, waiting: -1, taxiHere: false })
    return say(rules.shiftBlock(life, 'taxi') ?? 'Uncle Faiez drove on without you.')
  }
  beforeRide = null
  set({ riding: taxi, off: -1, waiting: -1, hired: false, taxiHere: false, panel: 'taxi', reply: '' })
  crowd.stand(stopAt(0), next.trip.kerb)
  apply(next)
}

const people = (n: number) => (n === 1 ? 'One person' : `${['', '', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen'][n] ?? n} people`)
const SHOUTS = ['Kaap! Kaap! Kaap toe!', 'Kaap toe! Kaap toe!', 'Come, come, still space!', 'Last ones, let’s go!']
/** What a gaatjie shouts, after this many calls at the same stop. */
export const shoutFor = (calls: number) => SHOUTS[Math.min(calls, SHOUTS.length - 1)]
export const calledText = (came: number[], left: number) => `${came.length ? `${people(came.reduce((a, b) => a + b, 0))} came over.` : 'Nobody came.'}${left ? ` ${people(left)} got tired of waiting and climbed out.` : ''}`
export const changeText = (result: Change, owed: number, extra: number) =>
  result === 'short' ? `“Hey, my change is short!” It should be ${rules.rand(owed)}.` : result === 'over' ? `You gave ${rules.rand(extra)} too much. It comes out of your share.` : '“Shot, thanks.” That’s right.'
export const stopText = (off: number, gone: number, who = 'you') => [off ? `${people(off)} got off.` : '', gone ? `${people(gone)} gave up waiting while ${who} did the fares.` : ''].filter(Boolean).join(' ')
export function callOut() {
  const { life, boarding } = get(), out = life && !boarding && rules.callOut(life)
  if (!life?.trip || !out) return
  set({ shout: { text: shoutFor(life.trip.calls), id: ++ids }, reply: calledText(out.came, out.left), boarding: out.came.length > 0 })
  if (out.left) crowd.out(out.left)
  crowd.come(out.came)
  apply(out.life)
}
export const boarded = () => { if (get().boarding) set({ boarding: false }) }

export function pullOff() {
  const { life, boarding } = get()
  if (!life?.trip || boarding || life.trip.hands.length) return
  const next = rules.pullOff(life)
  set({ reply: '', shout: null })
  crowd.stand(stopAt(next.trip!.stop + 1), next.trip!.kerb)
  apply(next)
}

export function handBack(amount: number) {
  const { life } = get(), hand = life?.trip?.hands[0], out = life && rules.handBack(life, amount)
  if (!life || !hand || !out) return
  const owed = changeFor(hand)
  set({ reply: changeText(out.result, owed, amount - owed) })
  apply(out.life)
}

/** The 3D world calls this when the taxi stops at the next stop. */
export function reachStop() {
  const { life } = get(), out = life && rules.reachStop(life)
  if (!out) return
  set({ reply: stopText(out.off, out.gone) })
  apply(out.life)
  crowd.out(out.off)
  if (out.gone) crowd.leave(out.gone)
}

export function finishTrip() {
  const { life } = get()
  if (!life?.trip) return
  const at = stopAt(life.trip.stop), next = rules.endTrip(life)
  if (next.trip) return
  rank.drop(at)
  set({ panel: null, riding: -1, off: -1, reply: '', shout: null, boarding: false })
  apply(next)
  say(`Round done. You earned ${rules.rand(rules.lastPay(next))}.${promoted(life, next)}`)
}

export const rent = () => { const { life } = get(); if (life) { apply(rules.payRent(life)); say('Rent paid for this week.') } }
export const phone = () => { const { life } = get(); if (life) { apply(rules.phoneHome(life)); say('You caught up with your family. That helped.') } }
export const nap = () => { const { life } = get(); if (life) { apply(rules.nap(life)); say('You slept for two hours.') } }
/** Leaves a screen. The wardrobe, the furniture and the cooker are in the room, so they lead back to it. */
export const closePanel = () => {
  const { panel } = get()
  set({ panel: panel === 'wardrobe' || panel === 'decor' || panel === 'cooker' ? 'room' : null, place: -1, seat: -1, order: null, trying: null })
  save()
}
export const open = (panel: 'wardrobe' | 'decor' | 'cooker' | 'today' | 'goals') => set({ panel, trying: null, focus: null })

/** Looks at something before buying it. Things you own go straight on. */
export function look(id: string) {
  const { life, trying } = get(), t = thing(id)
  if (!life || !t) return
  if (t.kind === 'room') set({ focus: t.slot })
  if (rules.has(life, id)) { set({ trying: null }); return apply(rules.useThing(life, id)) }
  set({ trying: trying === id ? null : id })
}
export function buyThing(id: string) {
  const { life } = get(), next = life && rules.buyThing(life, id)
  if (!life || !next || next === life) return
  set({ trying: null })
  apply(next)
  say(thing(id)!.kind === 'clothes' ? 'It suits you. You’re wearing it now.' : id.startsWith('art') ? 'Sold! It’s hanging over your bed.' : 'Sold. It’s waiting in your room.')
}
export const putAway = (id: string) => { const { life } = get(); if (life) apply(rules.putAway(life, id)) }
export const setSelf = (self: Partial<Self>) => { const { life } = get(); if (life) apply({ ...life, self: changed(life.self, self) }) }
export function cook(meal: Meal) {
  const { life } = get()
  if (life && rules.canMake(life, meal)) buy(meal)
}

export function board(taxi: number) {
  const { life } = get()
  if (!life || life.cash < rules.fareOf(life)) return
  beforeRide = { life, at: [player.x, player.z] }
  set({ life: rules.boardTaxi(life), riding: taxi, waiting: -1, taxiHere: false, off: -1 })
  save()
}

// Tells the player about load-shedding as the clock passes it.
useLife.subscribe((s, was) => {
  const { life } = s, old = was.life
  if (!life || !old || life === old || life.week !== old.week || life.day !== old.day || life.time <= old.time) return
  const { outage } = forecast(life.week, life.day), what = news(life.week, life.day, old.time, life.time)
  if (!outage || !what) return
  // After this change has settled, so it isn't lost under the message of whatever moved the clock.
  setTimeout(() => say(what === 'soon' ? `Load-shedding from ${rules.clock(outage.from)} to ${rules.clock(outage.to)}.` : what === 'off' ? `The power is off until ${rules.clock(outage.to)}.${s.area === 'mountain' || s.area === 'coast' ? '' : ' The robots are out too, so take care crossing.'}` : 'The power is back on.'))
})

/** Notes something done today, such as reaching a place. */
export const did = (mark: string) => { const { life } = get(); if (life && !life.did.includes(mark)) apply(rules.mark(life, mark)) }

// Cheers when a daily task is finished, and says when First Thursdays starts and ends.
useLife.subscribe((s, was) => {
  const { life } = s, old = was.life
  if (!life || !old || life === old || life.week !== old.week || life.day !== old.day) return
  if (life.did !== old.did) {
    const done = tasksFor(life.week, life.day).filter((t) => isDone(t, life.did) && !isDone(t, old.did)), all = life.did.includes(ALL) && !old.did.includes(ALL)
    if (done.length) {
      const id = ++ids
      set({ won: { id, text: all ? `All three done today! The street chips in ${rules.rand(BONUS)}.` : `Done: ${done[0].text}` } })
      setTimeout(() => { if (get().won?.id === id) set({ won: null }) }, 9000)
    }
  }
  if (!isNightOut(life)) return
  const passed = (at: number) => old.time < at && life.time >= at
  if (isParty(life)) {
    if (passed(NIGHT.opens)) setTimeout(() => say('Your party has started. Everyone’s on Church Street!'))
    else if (passed(NIGHT.closes)) setTimeout(() => say('The last song. People hug you on their way home.'))
  } else if (passed(NIGHT.opens)) setTimeout(() => say('First Thursdays has started. Follow the music to Church Street!'))
  else if (passed(NIGHT.closes)) setTimeout(() => say('The galleries are closing up. See you next month!'))
})

// People

/** Stops to talk to someone. The first chat of the day may bring the next part of their story. */
export function talkTo(id: PersonId) {
  const { life } = get()
  if (!life) return
  const { life: next, part } = grow.chat(life, id), who = PEOPLE[id], told = next.path.people[id]!.told
  const asked = grow.favourOf(next, id)
  set({ panel: 'talk', talk: { id, lines: part ? part.text : [who.small[(life.week * 7 + life.day) % who.small.length]], ask: part?.favour?.text ?? asked?.text, part: part ? told : undefined } })
  apply(next)
}
/** Whoever is waiting to talk where the player is. */
export const talker = ({ area, met, stranger } = get()) => (area === 'mountain' ? met && { ...met.who, said: met.said } : stranger && { ...stranger.moment, said: stranger.said })
/** Answers whoever stopped you. */
export function answerStranger(said: number) {
  const { life, stranger, met, area } = get()
  if (area === 'mountain') {
    const next = life && met && met.said < 0 && grow.passTime(life, met.who.replies[said], talkedTo(met.who.id))
    if (!next || next === life) return
    set({ met: { ...met, said } })
    return apply(next)
  }
  if (!life || !stranger || stranger.said >= 0) return
  const next = grow.meet(life, stranger.moment.id, said, stranger.part)
  if (next === life) return
  set({ stranger: { ...stranger, said } })
  apply(next)
}
export function bringGift() {
  const { life, talk } = get()
  if (!life || !talk || !grow.canGive(life, talk.id)) return
  set({ talk: { ...talk, lines: [PEOPLE[talk.id].giftThanks], part: undefined } })
  apply(grow.give(life, talk.id))
}
export function doFavour() {
  const { life, talk } = get(), favour = life && talk && grow.favourOf(life, talk.id)
  if (!life || !talk || !favour) return
  const next = grow.help(life, talk.id)
  if (next === life) return
  set({ talk: { id: talk.id, lines: [favour.thanks] } })
  apply(next)
}

// The business and the home. Each says what happened, or does nothing when the rules say no.

const deal = (change: (life: Life) => Life, text: string) => { const { life } = get(), next = life && change(life); if (!life || !next || next === life) return; apply(next); if (text) say(text) }
export const openStall = () => deal(grow.openStall, 'The pitch is yours. There’s a first box of goods under the table.')
export const openShop = () => deal(grow.openShop, 'The keys are yours. Someone to mind it starts tomorrow.')
export const restock = (box: number) => deal((l) => grow.restock(l, box), '')
export const improve = (id: Kit) => deal((l) => grow.improve(l, id), `${KIT.find((k) => k.id === id)!.name}: done.`)
export const hireHelp = (on: boolean) => deal((l) => grow.hireHelp(l, on), '')
export const paint = (to: { name?: number; paint?: number }) => deal((l) => grow.paint(l, to), '')
export const moveUp = () => deal(grow.moveUp, 'You carried it all up the stairs. It took four trips.')
export const buyHome = () => deal(grow.buyHome, 'It’s yours. No more rent, ever.')
export const throwParty = () => deal(grow.throwParty, `The word is out: Church Street, from ${rules.clock(NIGHT.opens)}.`)
/** Behind your own table for a shift. */
export function sellOwn() {
  const { life } = get()
  if (!life) return
  const why = rules.shiftBlock(life)
  if (why) return say(why)
  if (!life.path.shop?.stock) return say('There’s nothing on the table. Buy a box of goods first.')
  set({ panel: 'stall', reply: '' })
  apply(rules.startShift(life, true))
}
export function readChapter() {
  const { life } = get()
  if (!life) return
  set({ panel: null })
  apply(grow.readNews(life))
}

// Shows the end of a chapter as soon as nothing else is on the screen, and cheers for the smaller things.
useLife.subscribe((s, was) => {
  const { life } = s, old = was.life
  if (life && life.path.news >= 0 && !s.panel && !life.report && !s.journey && !aboard(s) && !s.dawn) set({ panel: 'chapter' })
  if (!life || !old || life.path === old.path) return
  const cheer = (text: string) => { const id = ++ids; set({ won: { id, text } }); setTimeout(() => { if (get().won?.id === id) set({ won: null }) }, 9000) }
  const page = BOOK.find((p) => life.path.pages.includes(p.id) && !old.path.pages.includes(p.id)), close = (Object.keys(PEOPLE) as PersonId[]).find((id) => isClose(life.path, id) && !isClose(old.path, id)), stamp = life.path.seen.find((m) => !old.path.seen.includes(m)), steps = chapterOf(life)?.steps.filter((x) => stepDone(life, x)) ?? []
  if (page) cheer(`Your city book: “${page.name}” is full! Something is waiting ${thing(page.gift)?.kind === 'clothes' ? 'in your wardrobe' : 'in your room'}.`)
  else if (life.path.won && !old.path.won) cheer(`Goal of the week reached! ${rules.rand(WEEKLY_PAY)} for you.`)
  else if (close) cheer(PEOPLE[close].perk)
  else if (life.path.chapter === old.path.chapter && steps.some((x) => !stepDone(old, x))) cheer(`Chapter ${life.path.chapter + 1}: ${steps.find((x) => !stepDone(old, x))!.text}. Done!`)
  else if (stamp) { const entry = BOOK.flatMap((p) => p.entries).find((e) => e.id === stamp); if (entry) cheer(`New in your city book: ${entry.name}`) }
})

addEventListener('pagehide', save)
// The tab that opened the week last keeps it. Any other stops, so an old copy never overwrites a newer one.
addEventListener('storage', (e) => {
  // Late news of an older save doesn't stop the tab that has saved since.
  if ((e.key !== KEY && e.key !== null) || (mine && owner() === TAB)) return
  if (get().life) handOver()
  else set({ saved: readSave() })
})
document.addEventListener('visibilitychange', () => { if (document.hidden) save() })
