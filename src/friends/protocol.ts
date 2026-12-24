/** What the shared street's server and the players' browsers say to each other. Both sides import this file. */
import type { Bar, Cup, Made } from '../life/coffee'
import type { Change, Trip } from '../life/gaatjie'
import type { Answer, Customer } from '../life/haggle'
import type { Life, Shift, Week } from '../life/rules'
import type { Eatery } from '../life/together'
import type { Outfit, Self } from '../life/things'
import { CARS, TAXIS } from '../life/taxis'

export const ROOM = 'street', MOST = 8
/** Goes up whenever a page from before could no longer follow what the server says. Such a page is asked to refresh. */
export const VERSION = 8
/** The parts of the city a shared street reaches, in the order they are numbered in what is sent. */
export const AREAS = ['town', 'seapoint'] as const
/** A taxi to the other part leaves this long after the first person gets in, or this soon once everyone is in or someone says go. In milliseconds. */
export const WAITS = 60_000, GOES = 3000
/** Metres from the taxi within which you can get in. Walk further off than that and you are out again. */
export const REACH = 4
/** Frames a second from the server, and position reports a second from each player. */
export const RATE = 10
/** Streets open on a Saturday at ten in the morning, and the clock never skips. Two real seconds are a game minute. */
const OPENS = { day: 6, minutes: 10 * 60 }
export const MINUTE = 2000

export function timeOn(ms: number) {
  const total = OPENS.minutes + Math.max(0, ms) / MINUTE
  return { day: OPENS.day + Math.floor(total / 1440), minutes: total % 1440 }
}

/** Letters and numbers that are hard to misread. 12 of them give about 10^17 streets, too many to guess one. */
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789'
export const CODE = new RegExp(`^[${LETTERS}]{12}$`)
export function newCode() {
  let code = ''
  // Leave out bytes that would make some letters likelier than others.
  while (code.length < 12) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < 256 - (256 % LETTERS.length) && code.length < 12) code += LETTERS[b % LETTERS.length]
  return code
}

/** Names are picked, not typed, so nobody can write something nasty over their head. */
export const FIRST = ['Lekker', 'Lucky', 'Speedy', 'Sunny', 'Sleepy', 'Cheeky', 'Hungry', 'Windy', 'Golden', 'Jolly', 'Brave', 'Fancy']
export const LAST = ['Dassie', 'Penguin', 'Protea', 'Snoek', 'Gatsby', 'Koeksister', 'Hadeda', 'Springbok', 'Vetkoek', 'Guineafowl', 'Naartjie', 'Meerkat']
export type Nick = [number, number]
export const nameOf = ([a, b]: Nick) => `${FIRST[a]} ${LAST[b]}`

/** Everything players can say. Only the number is sent. Add new ones at the end. */
export const PHRASES = [
  'Howzit!', 'Aweh!', 'Follow me', 'Wait for me!', 'Let’s get a coffee', 'I’m hungry', 'Meet at Greenmarket Square', 'Look at the mountain!',
  'Nice outfit!', 'Yoh!', 'Yes', 'No', 'Sharp sharp', 'I’m off now, bye!', 'Let’s go to Sea Point',
]
/** Sent in place of a phrase. */
export const WAVE = -1

export type Person = { slot: number; nick: Nick; outfit: Outfit; self: Self; /** Their connection dropped and may come back. */ away: boolean; /** Which part of the city, as a number in `AREAS`. */ area: number; /** Sitting in the taxi to the other part. */ aboard: boolean; /** Asleep or resting in their room, so not on the street. */ bed: boolean; /** What they are working at, if anything. */ job: Job | null; /** Rand made on the street's day so far, a shift still going included. Only for comparing: what they have is in `Mine`. */ earned: number }
export type JoinAsk = { version: number; code: string; nick: Nick; outfit: Outfit; self: Self }
export type Job = 'cart' | 'stall' | 'taxi'
/** A player's own life, told to them alone. */
export type Mine = Pick<Life, 'cash' | 'food' | 'energy' | 'mood' | 'week' | 'day' | 'lodging' | 'rentPaid' | 'phoned' | 'shiftsToday'> & {
  /** What they are in bed for, if they are, and whether they have slept since the evening began. */
  bed: 'sleep' | 'rest' | null; slept: boolean
  /** How the week that just ended went, until they have read it. */
  report: Week | null
  /** Whether the server keeps this life at all, and whether the last of it is still being written down. */
  kept: boolean; saving: boolean
}
/** What a player asks to do in their own life. */
export type AtHome = 'sleep' | 'rest' | 'up' | 'rent' | 'phone' | 'read' | { eat: Eatery; meal: number }
/** They have slept. `rough` is dropping off where they stood, and `morning` is false when the street is still up. */
export type Woke = { rough: boolean; morning: boolean }
/** What the server answers about the life a browser has the key to. `elsewhere` is true when they last played with another browser. */
export type LifeNow = { cash: number; look: Pick<Person, 'nick' | 'outfit' | 'self'>; elsewhere: boolean }
/** Everyone on the street, how many milliseconds of night were skipped while all were asleep, when each part's taxi leaves by the street's clock, or 0 while it is empty, and the taxis with friends working in them. */
export type Company = { people: Person[]; skipped: number; leaves: number[]; rounds: Round[] }
/** Where a player now stands: when they join, come back or step out of the taxi. */
export type Put = { area: number; at: [number, number]; facing: number }
export type Welcome = Put & Company & { slot: number; bar: Bar | null; shift: Selling | null; mine: Mine }
/** What a player asks at the coffee cart: to begin, to stop early and keep the tips, or to hand over a cup with the dial stopped at `at`. */
export type AtCart = 'start' | 'stop' | { cup: Cup; at: number }
/** The answer, to that player only. `bar` is null once the shift is over, and `pay` is then what it came to. */
export type Served = { bar: Bar | null; made?: Made; tip?: number; pay?: number }

/** A shift at the market stall, without how far the customer would really go. */
export type Selling = Omit<Shift, 'customer'> & { customer: Omit<Customer, 'most' | 'patience'> }
/** What a player asks at the stall: to begin, to stop early and keep their cut so far, or their answer to the customer. */
export type AtStall = 'start' | 'stop' | { say: Answer }
/** The answer, to that player only. `shift` is null once it is over, and `pay` is then what it came to. */
export type Sold = { shift: Selling | null; /** What the customer did: paid this much, offered this much, or left. */ sold?: number; offer?: number; left?: boolean; pay?: number }

/** One taxi with friends working in it. Everyone in the crew earns the same share, less any extra change they gave out themselves. */
export type Round = {
  /** Which of the taxis, by its place in the frame. */
  taxi: number
  /** Null while it is still on its way to pick the crew up. */
  trip: Trip | null
  /** Who works it, in the order they joined, and what each gave away. */
  crew: { slot: number; lost: number }[]
  /** At a stop, when the driver goes on without being told, by the street's clock in milliseconds. */
  until: number
}
/** What a player asks about a round: to join or leave the crew, to call for passengers, to tell the driver to go, or to hand over change. */
export type AtTaxi = 'join' | 'leave' | 'call' | 'go' | { change: number }
/** Something that happened in one taxi, told to the whole street, so that everyone sees the same people getting in and out. */
export type RoundNews = {
  taxi: number
  /** How things now stand, or null once the round is over. */
  round: Round | null
  did: 'join' | 'leave' | 'open' | 'call' | 'go' | 'change' | 'stop' | 'over'
  /** Who did it, or -1 for the driver. */
  by: number
  /** Groups who came when called, people who climbed out, people who got off, and people who gave up waiting. */
  came?: number[]; left?: number; off?: number; gone?: number
  /** What the passenger made of the change, how much was owed and how much too much they got. */
  change?: Change; owed?: number; extra?: number
  /** Those who got off here with their money, and where they now stand. */
  paid?: (Put & { slot: number; pay: number; carried: number })[]
}
export type Said = { slot: number; what: number }

/** One moment on the street. */
export type Mover = { d: number; speed: number; blocked: boolean }
export type Walker = { slot: number; area: number; x: number; z: number; facing: number; speed: number }
export type Frame = { ms: number; taxis: Mover[]; cars: Mover[]; walkers: Walker[] }

const VEHICLE = 3, WALKER = 11, HEAD = 9, TURN = Math.PI * 2
const angle = (a: number) => Math.round((((a % TURN) + TURN) % TURN) / TURN * 256) & 255
/** Packs a frame: about 150 bytes with a full street. `lengths` are the taxi and car lanes, in metres. */
export function pack(f: Frame, lengths: [number, number]) {
  const all = [...f.taxis, ...f.cars], bytes = new Uint8Array(HEAD + all.length * VEHICLE + f.walkers.length * WALKER), v = new DataView(bytes.buffer)
  v.setFloat64(0, f.ms)
  v.setUint8(8, f.walkers.length)
  all.forEach((t, i) => {
    const at = HEAD + i * VEHICLE
    v.setUint16(at, Math.floor((t.d / lengths[i < f.taxis.length ? 0 : 1]) * 65536) & 65535)
    v.setUint8(at + 2, Math.min(127, Math.round(t.speed * 8)) | (t.blocked ? 128 : 0))
  })
  f.walkers.forEach((w, i) => {
    const at = HEAD + all.length * VEHICLE + i * WALKER
    v.setUint8(at, w.slot | (w.area << 4))
    v.setFloat32(at + 1, w.x)
    v.setFloat32(at + 5, w.z)
    v.setUint8(at + 9, angle(w.facing))
    v.setUint8(at + 10, Math.min(255, Math.round(w.speed * 32)))
  })
  return bytes
}

export function unpack(bytes: Uint8Array, lengths: [number, number]): Frame | null {
  const vehicles = TAXIS + CARS
  if (bytes.length < HEAD) return null
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), count = v.getUint8(8)
  if (bytes.length !== HEAD + vehicles * VEHICLE + count * WALKER) return null
  const all = Array.from({ length: vehicles }, (_, i): Mover => {
    const at = HEAD + i * VEHICLE, s = v.getUint8(at + 2)
    return { d: (v.getUint16(at) / 65536) * lengths[i < TAXIS ? 0 : 1], speed: (s & 127) / 8, blocked: s > 127 }
  })
  const walkers = Array.from({ length: count }, (_, i): Walker => {
    const at = HEAD + vehicles * VEHICLE + i * WALKER
    return { slot: v.getUint8(at) & 15, area: v.getUint8(at) >> 4, x: v.getFloat32(at + 1), z: v.getFloat32(at + 5), facing: (v.getUint8(at + 9) / 256) * TURN, speed: v.getUint8(at + 10) / 32 }
  })
  return { ms: v.getFloat64(0), taxis: all.slice(0, TAXIS), cars: all.slice(TAXIS), walkers }
}

/** A player telling the server where they are. */
export function packMe(area: number, x: number, z: number, facing: number, speed: number) {
  const v = new DataView(new ArrayBuffer(11))
  v.setFloat32(0, x); v.setFloat32(4, z); v.setUint8(8, angle(facing)); v.setUint8(9, Math.min(255, Math.round(speed * 32))); v.setUint8(10, area)
  return new Uint8Array(v.buffer)
}
export function unpackMe(bytes: unknown) {
  if (!(bytes instanceof Uint8Array) || bytes.length !== 11) return null
  const v = new DataView(bytes.buffer, bytes.byteOffset, 11), x = v.getFloat32(0), z = v.getFloat32(4)
  return Number.isFinite(x) && Number.isFinite(z) ? { area: v.getUint8(10), x, z, facing: (v.getUint8(8) / 256) * TURN, speed: v.getUint8(9) / 32 } : null
}
