/** One shared street: who is on it, where they are, and the traffic they all see. Knows nothing about connections. */
import { robotClock } from '../src/city/robots'
import type { Places } from '../src/life/places'
import { CARS, TAXIS, inRoad, moveCars, moveTaxis, startCars, startTaxis } from '../src/life/taxis'
import { powerOn } from '../src/life/weather'
import { FIRST, GOES, LAST, MOST, PHRASES, REACH, WAITS, WAVE, pack, timeOn } from '../src/friends/protocol'
import type { Company, JoinAsk, Person } from '../src/friends/protocol'
import { THINGS, tidy } from '../src/life/things'
import type { Pt } from '../src/shared/geometry'

/** Metres a second, a little over a run with the wind behind you, and how much may be saved up while a connection stutters. */
const FASTEST = 6.6, SAVED = 20 * FASTEST
/** Milliseconds between two phrases or waves. */
const QUIET = 700, STEP = 50

type Player = Person & { x: number; z: number; facing: number; speed: number; /** Metres they may still move. */ room: number; spoke: number }
type Bounds = { x0: number; x1: number; z0: number; z1: number }
/** A part of the city: its edges, and where the taxi to the other part stands. */
export type Part = Bounds & { rank: { at: Pt; face: Pt } }

const EVERYTHING = THINGS.map((t) => t.id)
const inside = (v: unknown, list: unknown[]) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < list.length

/** Checks what a newcomer says about themselves, and drops anything that isn't on our lists. */
export function readAsk(ask: Partial<JoinAsk> | undefined): Pick<Person, 'nick' | 'outfit' | 'self'> {
  const nick = Array.isArray(ask?.nick) && inside(ask.nick[0], FIRST) && inside(ask.nick[1], LAST) ? [ask.nick[0], ask.nick[1]] as Person['nick'] : [0, 0] as Person['nick']
  const { outfit, self } = tidy(EVERYTHING, ask?.outfit, ask?.self, null)
  return { nick, outfit, self }
}

export function createStreet({ loop }: Pick<Places, 'loop'>, parts: Part[]) {
  const taxis = startTaxis(loop), cars = startCars(loop), players = new Map<number, Player>()
  const lengths: [number, number] = [loop.path.length, loop.cars.path.length]
  let ms = 0, owed = 0, changed = true
  /** When each part's taxi leaves, or 0. */
  const leaves = parts.map(() => 0)
  const stuck = { taxis: new Array<boolean>(TAXIS).fill(false), cars: new Array<boolean>(CARS).fill(false) }

  const step = (dt: number) => {
    ms += dt * 1000
    const { day, minutes } = timeOn(ms), seconds = ms / 1000
    // Shared by every street in this process, so set it again each time.
    robotClock.on = powerOn(Math.ceil(day / 7), ((day - 1) % 7) + 1, minutes)
    // Only people on Long Street can stand in front of its traffic.
    const here = [...players.values()].filter((p) => p.area === 0), blocked = (lane: typeof loop | typeof loop.cars, d: number, nose: number) => here.some((p) => inRoad(lane, d, nose, p.x, p.z))
    moveTaxis(loop, taxis, dt, { waiting: -1, riding: -1, off: -1, blocked: (i) => (stuck.taxis[i] = blocked(loop, taxis[i].d, 2.7)) }, seconds)
    moveCars(loop.cars, cars, dt, (i) => (stuck.cars[i] = blocked(loop.cars, cars[i].d, 2.1)), seconds)
    for (const p of players.values()) p.room = Math.min(SAVED, p.room + FASTEST * dt)
  }

  const riders = (area: number) => [...players.values()].filter((p) => p.area === area && p.aboard)
  /** Works out again when a part's taxi leaves, after someone got in or out, came or went. */
  const plan = (area: number) => {
    changed = true
    if (!riders(area).length) { leaves[area] = 0; return }
    leaves[area] ||= ms + WAITS
    // Nobody waits for someone whose connection has dropped.
    if ([...players.values()].every((p) => p.area !== area || p.aboard || p.away)) leaves[area] = Math.min(leaves[area], ms + GOES)
  }
  /** Takes everyone in a part's taxi to the other part, and says who. */
  const depart = (area: number) => {
    const to = 1 - area, { at, face } = parts[to].rank, gone = riders(area)
    for (const p of gone) {
      // Side by side along the pavement, looking across it.
      const along = (p.slot - (MOST - 1) / 2) * 0.9
      Object.assign(p, { area: to, aboard: false, x: at[0] - face[1] * along, z: at[1] + face[0] * along, facing: Math.atan2(-face[0], face[1]), speed: 0, room: 4 })
    }
    plan(area)
    plan(to)
    return gone.map((p) => p.slot)
  }

  return {
    lengths,
    get ms() { return ms },
    get size() { return players.size },
    company: (): Company => ({ people: [...players.values()].map(({ slot, nick, outfit, self, away, area, aboard }) => ({ slot, nick, outfit, self, away, area, aboard })), leaves: [...leaves] }),
    /** True once after anything in `company` has changed. */
    news() { const was = changed; changed = false; return was },
    get: (slot: number) => players.get(slot),

    /** Lets someone in, side by side on the pavement at Long and Longmarket. Null when the street is full. */
    enter(ask: Partial<JoinAsk> | undefined): Player | null {
      let slot = 0
      while (players.has(slot)) slot++
      if (slot >= MOST) return null
      const stop = loop.stops[1], at = loop.path.sample(stop.d), along = (slot - (MOST - 1) / 2) * 1.1 - 2
      const p: Player = {
        ...readAsk(ask), slot, away: false, area: 0, aboard: false, x: stop.wait[0] + at.dx * along, z: stop.wait[1] + at.dz * along,
        // Looking up the street, towards the mountain.
        facing: Math.atan2(at.dx, -at.dz), speed: 0, room: 4, spoke: -Infinity,
      }
      players.set(slot, p)
      plan(0)
      return p
    },
    leave(slot: number) {
      const p = players.get(slot)
      if (players.delete(slot) && p) plan(p.area)
    },
    /** Their connection dropped, or came back. */
    away(slot: number, away: boolean) {
      const p = players.get(slot)
      if (p) { p.away = away; plan(p.area) }
    },

    /** Gets in or out of the taxi. */
    board(slot: number, inside: boolean) {
      const p = players.get(slot)
      if (!p || p.aboard === inside || (inside && Math.hypot(p.x - parts[p.area].rank.at[0], p.z - parts[p.area].rank.at[1]) > REACH + 1)) return
      p.aboard = inside
      plan(p.area)
    },
    /** Someone in the taxi doesn't want to wait any longer. */
    go(slot: number) {
      const p = players.get(slot)
      if (!p?.aboard) return
      leaves[p.area] = Math.min(leaves[p.area], ms + GOES)
      changed = true
    },

    /** True if they could have walked there. If not, they stay where they were. */
    move(slot: number, to: { area: number; x: number; z: number; facing: number; speed: number }) {
      const p = players.get(slot)
      if (!p) return false
      // Sent before they knew the taxi had taken them somewhere else. Nothing to put right.
      if (to.area !== p.area) return true
      const bounds = parts[p.area], { rank } = bounds
      const far = Math.hypot(to.x - p.x, to.z - p.z)
      if (far > p.room || to.x < bounds.x0 || to.x > bounds.x1 || to.z < bounds.z0 || to.z > bounds.z1) return false
      p.room -= far
      Object.assign(p, { x: to.x, z: to.z, facing: to.facing, speed: Math.min(to.speed, FASTEST) })
      if (p.aboard && Math.hypot(p.x - rank.at[0], p.z - rank.at[1]) > REACH + 2) { p.aboard = false; plan(p.area) }
      return true
    },

    /** True if everyone should hear it. */
    say(slot: number, what: unknown): what is number {
      const p = players.get(slot)
      if (!p || (what !== WAVE && !inside(what, PHRASES)) || ms - p.spoke < QUIET) return false
      p.spoke = ms
      return true
    },

    /** Moves the street on in small steps, so a busy server doesn't send taxis through a red robot. Says who has just been driven to the other part. */
    pass(gone: number): number[] {
      owed = Math.min(1000, owed + gone)
      while (owed >= STEP) { owed -= STEP; step(STEP / 1000) }
      return leaves.flatMap((at, area) => (at && at <= ms ? depart(area) : []))
    },

    frame: () => pack({
      ms, taxis: taxis.map((t, i) => ({ d: t.d, speed: t.speed, blocked: stuck.taxis[i] })), cars: cars.map((t, i) => ({ d: t.d, speed: t.speed, blocked: stuck.cars[i] })),
      walkers: [...players.values()].map(({ slot, area, x, z, facing, speed, away }) => ({ slot, area, x, z, facing, speed: away ? 0 : speed })),
    }, lengths),
  }
}
export type SharedStreet = ReturnType<typeof createStreet>
