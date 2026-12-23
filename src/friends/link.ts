/** Talks to the shared street's server. Loaded only when someone plays with friends. */
import { Client } from '@colyseus/sdk'
import type { Room } from '@colyseus/sdk'
import { leave as leaveLife, useLife, world } from '../life/store'
import { FIRST_OUTFIT, FIRST_SELF } from '../life/things'
import { STRIDE, daytime, input, player, useGame } from '../store'
import { createMotion } from './motion'
import { CODE, RATE, ROOM, packMe, unpack } from './protocol'
import type { JoinAsk, Nick, Person, Said, Welcome } from './protocol'
import { SERVER, shared, useFriends } from './shared'

const get = useFriends.getState, set = useFriends.setState
const WORDS: Record<number, string> = {
  4103: 'This street is full. Eight people can be on it at once.', 4104: 'Every street is busy. Try again in a few minutes.', 4105: 'That link isn’t right. Ask your friend to send it again.',
}
let room: Room | null = null, timer = 0, ids = 0

export async function join(code: string, nick: Nick) {
  if (get().phase === 'joining' || room) return
  if (!CODE.test(code)) return set({ error: WORDS[4105] })
  set({ phase: 'joining', code, error: '', people: [], said: {} })
  const { saved } = useLife.getState(), ask: JoinAsk = { code, nick, outfit: saved?.life.outfit ?? FIRST_OUTFIT, self: saved?.life.self ?? FIRST_SELF }
  try {
    room = await new Client(SERVER).joinOrCreate(ROOM, ask)
  } catch (e) {
    room = null
    return set({ phase: 'off', error: WORDS[(e as { code?: number }).code ?? 0] ?? 'The street didn’t answer. Check your connection and try again.' })
  }
  const { lengths } = shared, motion = createMotion(lengths), mine = room
  let entered = false
  // Old places are no use after a gap, and the next one replaces them all.
  Object.assign(mine.reconnection, { minUptime: 0, maxEnqueuedMessages: 0, maxRetries: 12, maxDelay: 3000 })
  // Messages still on their way when someone leaves mean nothing any more.
  const on = <T,>(type: string, then: (message: T) => void) => mine.onMessage(type, (message: T) => { if (room === mine) then(message) })
  on('frame', (bytes: Uint8Array) => { const f = unpack(bytes, lengths); if (f) motion.add(f, performance.now()) })
  // Places are used again, so what someone said goes when they do.
  on('people', (people: Person[]) => set({ people, said: Object.fromEntries(Object.entries(get().said).filter(([slot]) => people.some((p) => p.slot === +slot))) }))
  on('said', ({ slot, what }: Said) => set({ said: { ...get().said, [slot]: { what, id: ++ids } } }))
  on('back', (at: [number, number]) => world.put(at))
  on('welcome', (w: Welcome) => {
    set({ slot: w.slot, people: w.people })
    set({ phase: 'on' })
    // Only the first welcome puts them on the street, even if the line dropped before it came.
    if (entered) return
    entered = true
    world.put(w.at)
    player.facing = input.yaw = w.facing
    shared.motion = motion
    useGame.getState().set({ started: true })
    timer = window.setInterval(report, 1000 / RATE)
  })
  mine.onDrop(() => set({ phase: 'lost' }))
  mine.onReconnect(() => { motion.clear(); mine.send('ready') })
  mine.onLeave(() => { if (room === mine) end('The connection to the street was lost.') })
  mine.send('ready')
}

let still = 0, sent = [0, 0]
function report() {
  if (!room || get().phase !== 'on') return
  // Ten times a second on the move, once a second standing about.
  const speed = STRIDE.speed.value
  // Someone who shuffles aside has moved too, though they aren't walking.
  if (Math.hypot(player.x - sent[0], player.z - sent[1]) > 0.02) still = 0
  if (speed < 0.05 && ++still > 2 && still % RATE) return
  if (speed >= 0.05) still = 0
  sent = [player.x, player.z]
  room.sendBytes('me', packMe(player.x, player.z, player.facing, speed))
}

export function say(what: number) { if (get().phase === 'on') room?.send('say', what) }

export function leave() {
  const mine = room
  end('')
  void mine?.leave()
}

function end(error: string) {
  room = null
  clearInterval(timer)
  shared.motion = shared.now = null
  set({ phase: 'off', people: [], said: {}, slot: -1, error })
  leaveLife()
  daytime.reset()
}
