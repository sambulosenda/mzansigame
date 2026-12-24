/** The shared street this browser is on, if any. Small and always loaded, so the one-player game can ask cheaply. */
import { create } from 'zustand'
import type { Motion } from './motion'
import type { Bar } from '../life/coffee'
import type { Frame, Nick, Person, Served } from './protocol'

/** Changes every frame, so it lives outside React. `now` is the moment being drawn. */
export const shared: { motion: Motion | null; now: Frame | null; /** The street's clock in seconds, for anything that keeps time. */ seconds: number; /** Metres round the taxis' loop and the cars', set by the 3D world. */ lengths: [number, number] } = { motion: null, now: null, seconds: 0, lengths: [0, 0] }

/** Distance and direction of the taxi to the other part of the city. Changes every frame too. */
export const taxiWay = { gap: 0, bearing: 0 }

/** The same for the coffee cart on Long Street. */
export const cartWay = { gap: 0, bearing: 0 }

type State = {
  phase: 'off' | 'joining' | 'on' | 'lost'
  code: string
  slot: number
  people: Person[]
  /** When the taxi in each part of the city leaves, by the street's clock in milliseconds, or 0. */
  leaves: number[]
  /** Standing beside the taxi to the other part. */
  near: boolean
  /** Close enough to the coffee cart to work there. */
  byCart: boolean
  /** This player's shift at the coffee cart, and what came of the last thing they did there. The server decides both. */
  bar: Bar | null
  served: (Served & { id: number }) | null
  /** The last thing each person said, by their slot. */
  said: Record<number, { what: number; id: number }>
  error: string
}
export const useFriends = create<State>(() => ({ phase: 'off', code: '', slot: -1, people: [], leaves: [0, 0], near: false, byCart: false, bar: null, served: null, said: {}, error: '' }))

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
