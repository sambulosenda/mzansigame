/** The shared street this browser is on, if any. Small and always loaded, so the one-player game can ask cheaply. */
import { create } from 'zustand'
import { createBodies } from './bodies'
import type { Motion } from './motion'
import type { Piece } from './pieces'
import type { Bar } from '../life/coffee'
import type { Pt } from '../shared/geometry'
import type { Frame, Job, LifeNow, Mine, Nick, Person, Round, Selling, Served } from './protocol'

/** Changes every frame, so it lives outside React. `now` is the moment being drawn. */
export const shared: { motion: Motion | null; now: Frame | null; /** The street's clock in seconds, for anything that keeps time. */ seconds: number; /** Milliseconds of night skipped so far, which only the time of day counts. */ skipped: number; /** Metres round the taxis' loop and the cars', set by the 3D world. */ lengths: [number, number]; /** Where people wait at each taxi stop, set there too. */ waits: Pt[]
  /** Sends bytes to the street, while there is one. */ send: ((type: 'body' | 'things', bytes: Uint8Array) => void) | null
  /** How friends fall and use their hands. */ bodies: ReturnType<typeof createBodies>
  /** Where loose things were last said to be in each part of the city, until the 3D world has read it, and who said so. */ pieces: Map<number, { piece: Piece; slot: number }>[]
  /** The player has just arrived, so nothing they moved before counts. */ fresh: boolean } = { motion: null, now: null, seconds: 0, skipped: 0, lengths: [0, 0], waits: [], send: null, bodies: createBodies(), pieces: [new Map(), new Map()], fresh: false }

/** Distance and direction of the taxi to the other part of the city. Changes every frame too. */
export const taxiWay = { gap: 0, bearing: 0 }

/** Where there is work: the coffee cart, the market stall, and Uncle Faiez, who is looking for a gaatjie. */
export type Work = 'cart' | 'stall' | 'crew'
/** Those, and where to eat and sleep. */
export type Door = Work | 'home' | 'dorm' | 'fruit' | 'till'
/** Each of those but the tills, of which there are many: `eat` in the store says which one is meant. */
export const DOORS = ['cart', 'stall', 'crew', 'home', 'dorm', 'fruit'] as const satisfies Door[]
/** The same for each of those. */
export const doorWay = Object.fromEntries([...DOORS, 'till'].map((d) => [d, { gap: 0, bearing: 0 }])) as Record<Door, typeof taxiWay>

type State = {
  phase: 'off' | 'joining' | 'on' | 'lost'
  code: string
  slot: number
  people: Person[]
  /** When the taxi in each part of the city leaves, by the street's clock in milliseconds, or 0. */
  leaves: number[]
  /** Standing beside the taxi to the other part. */
  near: boolean
  /** Close enough to start work there, or to go in. */
  by: Door | null
  /** The till in reach or, away from any, the nearest that has a bite the player can pay for. -1 when there is none. */
  eat: number
  /** This player's shift at the coffee cart, and what came of the last thing they did there. The server decides both. */
  bar: Bar | null
  served: (Served & { id: number }) | null
  /** This player's shift at the market stall, as the server tells it. */
  shift: Selling | null
  /** The taxis with friends working in them. */
  rounds: Round[]
  /** What the last shift at the stall or round in the taxi came to, until the player has read it. `whole` is false if they stopped early. */
  done: { job: Job; pay: number; whole: boolean; carried?: number } | null
  /** The last thing each person said, by their slot. `text` is what a gaatjie shouts. */
  said: Record<number, { what: number; text?: string; id: number }>
  error: string
  /** The server keeps lives, or doesn't, or should but can't be reached for it. */
  keeping: 'no' | 'yes' | 'down'
  /** The life this browser has the key to, as last heard, and how the player is while they are on a street. */
  life: Pick<LifeNow, 'cash'> | null
  mine: Mine | null
}
export const useFriends = create<State>(() => ({ phase: 'off', code: '', slot: -1, people: [], leaves: [0, 0], near: false, by: null, eat: -1, bar: null, served: null, shift: null, rounds: [], done: null, said: {}, error: '', keeping: 'down', life: null, mine: null }))

/** Where the server is. Empty, as in the one-player build, leaves the whole feature out. `/` means the address the game itself came from. */
const SET: string = import.meta.env.VITE_FRIENDS_SERVER ?? ''
export const SERVER = SET === '/' ? location.origin : SET
/** `?street=` in the link a friend sent. */
export const invited = () => (SERVER ? new URLSearchParams(location.search).get('street') ?? '' : '')
export const inviteLink = (code: string) => { const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('street', code); return u.href }

const KEY = 'long-street-name'
export function readNick(): Nick | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return Array.isArray(v) && v.length === 2 && v.every(Number.isInteger) ? v as Nick : null
  } catch { return null }
}
export function keepNick(nick: Nick) { try { localStorage.setItem(KEY, JSON.stringify(nick)) } catch { /* Only a convenience. */ } }

/** A friend's shift, as others see it: only their earnings are known, and each time those go up another customer has been served. */
export function onlooker(job: Job, customers: number) {
  const seen = { people: null as unknown, slot: -1, earned: 0, served: 0 }
  return () => {
    const { people } = useFriends.getState()
    if (people !== seen.people) {
      const p = people.find((o) => o.job === job && o.slot === seen.slot) ?? people.find((o) => o.job === job)
      if (p?.slot !== seen.slot) Object.assign(seen, { slot: p?.slot ?? -1, served: 0 })
      else if (p && p.earned > seen.earned) seen.served = Math.min(customers - 1, seen.served + 1)
      Object.assign(seen, { people, earned: p?.earned ?? 0 })
    }
    return seen.slot < 0 ? null : seen
  }
}
/** The first of these places nobody else is standing at. Friends may work side by side. */
export const freePost = (posts: Pt[]) => {
  const { slot } = useFriends.getState(), others = shared.now?.walkers.filter((w) => w.slot !== slot && !w.area) ?? []
  return posts.find(([x, z]) => others.every((w) => Math.hypot(w.x - x, w.z - z) > 0.55)) ?? posts[0]
}
