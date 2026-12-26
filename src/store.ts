import type { PerspectiveCamera } from 'three'
import { create } from 'zustand'

/** Where the player looks from in a taxi: their seat, beside the driver, or behind it. */
export type RideView = 'seat' | 'front' | 'outside'

type State = {
  started: boolean
  menu: boolean
  /** The big map is open. */
  map: boolean
  stats: boolean
  /** Hides every control, for screenshots and the recognition test. */
  bare: boolean
  /** The player's body is out of sight, such as inside a taxi. */
  hidden: boolean
  street: string
  /** Lining up a picture: the camera looks back at the player and everything else on the screen is out of the way. */
  photo: boolean
  /** Timing how smoothly the game runs on this device. */
  testing: boolean
  /** The high-quality look, on computers that can keep up with it. */
  fine: boolean
  /** Shows the street just after rain, in the high-quality look. */
  rain: boolean
  /** Dots drawn to each point of the screen. */
  sharp: number
  ride: RideView
  set: (patch: Partial<Omit<State, 'set'>>) => void
}

export const useGame = create<State>((set) => ({
  started: false, menu: false, map: false, stats: false, bare: false, hidden: false, photo: false, testing: false, fine: false, rain: false, sharp: 1, ride: 'seat', street: '',
  set,
}))

/** The menu or the big map covers the street, so whatever waits for the player waits. */
export const browsing = (s = useGame.getState()) => s.menu || s.map

/** Controls and player position change every frame, so they live outside React. */
export const input = { x: 0, y: 0, run: false, /** Shift is held down. */ shift: false, yaw: 0, pitch: 0.12, /** When the player last turned the view themselves. */ looked: 0 }
export const player = { x: 0, y: 0, z: 0, facing: 0, moved: false, step: 0 }
/** How the player's body is moving. `wave` is a raised right arm, `sink` a crouch, `fill` the light for photos. */
export const STRIDE = { phase: { value: 0 }, swing: { value: 0 }, speed: { value: 0 }, wave: { value: false }, sink: { value: 0 }, fill: { value: 0 } }
/** A camera that looks along `bearing` (radians, like a compass). `high` is how far down the picture the horizon lies, 0 to 1. */
export type Film = { eye: [number, number, number]; bearing: number; fov: number; high: number }
/**
 * Lets the game take over the camera. `shot` fixes it in place, `ride` follows a vehicle from further back,
 * and either one stops the player walking.
 */
export const view: { shot: { eye: [number, number, number]; look: [number, number, number] } | null; ride: boolean; /** A light bulb where the player is, indoors. */ lamp: [number, number, number] | null; /** Draws the player's body here instead of on the street, facing this way. */ stand: { at: [number, number, number]; face: [number, number] } | null; /** The opening's own camera, behind the start screen. */ film: Film | null; /** Puts the camera where it belongs on the cable car. */ hold: ((camera: PerspectiveCamera, dt: number) => void) | null } = { hold: null, shot: null, ride: false, lamp: null, stand: null, film: null }
/** Three in the afternoon, the light the street was designed in. */
const DEFAULT_TIME = 15 * 60
/** Time of day the scene is lit for, in minutes past midnight. */
export const daytime = {
  minutes: DEFAULT_TIME,
  /** Days since the first Monday, counting it as 1. 0 while only looking around, when the weather holds still. */
  day: 0,
  reset: () => { daytime.minutes = DEFAULT_TIME; daytime.day = 0 },
}
/** The camera while a picture is lined up. `take` is handed the finished picture as soon as it is drawn. */
export const lens: { away: number; wave: boolean; take: ((picture: HTMLCanvasElement) => void) | null } = { away: 2.6, wave: false, take: null }
/** "Test my phone": the frames timed so far, in milliseconds, and the seconds still to go. */
export const trial: { frames: number[]; left: number; /** How sharply the game was drawn by the end. */ drawn: number; done: () => void } = { frames: [], left: 0, drawn: 1, done: () => {} }
export const stats = { fps: 0, /** The longest wait for a picture in the last second, in milliseconds. */ longest: 0, calls: 0, triangles: 0 }
