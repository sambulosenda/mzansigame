/** Talks to the shared street's server. Loaded only when someone plays with friends. */
import { Client } from '@colyseus/sdk'
import type { Room } from '@colyseus/sdk'
import { alight, leave as leaveLife, move, say as note, useLife, world } from '../life/store'
import { answer } from '../life/coffee'
import { FIRST_OUTFIT, FIRST_SELF } from '../life/things'
import { STRIDE, daytime, input, player, useGame } from '../store'
import { createMotion } from './motion'
import { AREAS, CODE, RATE, ROOM, VERSION, packMe, unpack } from './protocol'
import type { Bar } from '../life/coffee'
import type { AtCart, Company, JoinAsk, Nick, Put, Said, Served, Welcome } from './protocol'
import { SERVER, shared, useFriends } from './shared'

const get = useFriends.getState, set = useFriends.setState
const WORDS: Record<number, string> = {
  4103: 'This street is full. Eight people can be on it at once.', 4104: 'Every street is busy. Try again in a few minutes.', 4105: 'That link isn’t right. Ask your friend to send it again.',
  4106: 'The game has been updated. Refresh this page, then join again.',
}
let room: Room | null = null, timer = 0, ids = 0

export async function join(code: string, nick: Nick) {
  if (get().phase === 'joining' || room) return
  if (!CODE.test(code)) return set({ error: WORDS[4105] })
  set({ phase: 'joining', code, error: '', people: [], said: {} })
  const { saved } = useLife.getState(), ask: JoinAsk = { version: VERSION, code, nick, outfit: saved?.life.outfit ?? FIRST_OUTFIT, self: saved?.life.self ?? FIRST_SELF }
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
  on('company', ({ people, leaves }: Company) => { set({ people, leaves, said: Object.fromEntries(Object.entries(get().said).filter(([slot]) => people.some((p) => p.slot === +slot))) }); seat() })
  on('said', ({ slot, what }: Said) => set({ said: { ...get().said, [slot]: { what, id: ++ids } } }))
  on('served', (s: Served) => {
    const before = get().bar
    set({ bar: s.bar, served: { ...s, id: ++ids } })
    if (s.made && before) useLife.setState({ brewing: false, reply: answer(s.made, s.tip ?? 0, before.served) })
    else shift(s.bar)
    if (!s.made && !s.bar) note(s.pay ? `You stopped early and kept R${s.pay} in tips.` : 'You left the cart.')
  })
  // Behind the counter there is nowhere better to stand.
  on('back', (at: [number, number]) => { const { journey, far, panel } = useLife.getState(); if (!journey && !far && panel !== 'coffee') world.put(at) })
  on('put', drive)
  on('welcome', (w: Welcome) => {
    set({ slot: w.slot, people: w.people, leaves: w.leaves, bar: w.bar })
    set({ phase: 'on' })
    // The line may have dropped in the middle of a shift, or of an answer about one.
    if (w.bar || !get().served?.pay) shift(w.bar)
    // Only the first welcome puts them on the street, even if the line dropped before it came. After that, only if the taxi left with them meanwhile.
    if (entered) { const { area, far } = useLife.getState(); if (far && far.leg !== 'wait') return; if (w.area !== AREAS.indexOf(area)) { alight(); goTo(w) } else seat(); return }
    entered = true
    shared.motion = motion
    goTo(w)
    useGame.getState().set({ started: true })
    timer = window.setInterval(report, 1000 / RATE)
  })
  mine.onDrop(() => set({ phase: 'lost' }))
  mine.onReconnect(() => { motion.clear(); mine.send('ready') })
  mine.onLeave(() => { if (room === mine) end('The connection to the street was lost.') })
  mine.send('ready')
}

/** Puts the player down somewhere, taking them to that part of the city first if they aren't there. */
function goTo({ area, at, facing }: Put) {
  move(AREAS[area], WAY[area], () => { world.put(at); player.facing = input.yaw = facing }, missed(room))
}
const WAY = ['To Long Street', 'To Sea Point']
/** What to do when the other part can't be loaded: without it there is no street to be on. */
const missed = (mine: Room | null) => () => { if (room === mine) { void mine?.leave(); end('That part of the city didn’t load. Check your connection and join again.') } }

/** The others sitting in the player's taxi. */
const mates = () => { const { people, slot } = get(), me = people.find((p) => p.slot === slot); return people.filter((p) => p !== me && p.aboard && p.area === me?.area) }
/** Puts the player in the taxi at the kerb, or back on the pavement, once the street says so, and seats whoever else is in. */
function seat() {
  const { people, slot } = get(), { far, area, journey } = useLife.getState(), me = people.find((p) => p.slot === slot), to = 1 - AREAS.indexOf(area)
  if (journey || (far && far.leg !== 'wait')) return
  if (me?.aboard) useLife.setState({ far: { leg: 'wait', to: AREAS[to], text: WAY[to], mates: mates(), done: () => {}, lost: missed(room) } })
  else if (far) { alight(); world.go(far.to) }
}
/** The taxi leaves. The street already has everyone at the other end, so each player watches the ride for themselves. */
function drive({ area, at, facing }: Put) {
  useLife.setState({ far: { leg: 'off', to: AREAS[area], text: WAY[area], mates: mates(), lost: missed(room), done: () => {
    world.put(at)
    player.facing = input.yaw = facing
    note(area ? 'Sea Point. Taxis back to town stop here too.' : 'You got off at Long and Castle.')
  } } })
}

let still = 0, sent = [0, 0]
function report() {
  // On the way somewhere else, they are nowhere to be seen yet.
  const { journey, far } = useLife.getState()
  if (!room || get().phase !== 'on' || journey || (far && far.leg !== 'wait')) return
  // Ten times a second on the move, once a second standing about.
  const speed = STRIDE.speed.value
  // Someone who shuffles aside has moved too, though they aren't walking.
  if (Math.hypot(player.x - sent[0], player.z - sent[1]) > 0.02) still = 0
  if (speed < 0.05 && ++still > 2 && still % RATE) return
  if (speed >= 0.05) still = 0
  sent = [player.x, player.z]
  room.sendBytes('me', packMe(AREAS.indexOf(useLife.getState().area), player.x, player.z, player.facing, speed))
}

export function say(what: number) { if (get().phase === 'on') room?.send('say', what) }

/** Gets in or out of the taxi to the other part of the city, or tells it not to wait. */
export function taxi(what: 'in' | 'out' | 'go') { if (get().phase === 'on') room?.send('taxi', what) }

/** Begins, stops or carries on a shift at the coffee cart. The answer comes back as `served` in the store. */
export function cart(what: AtCart) {
  if (get().phase === 'on') room?.send('cart', what)
  if (typeof what === 'string') return
  // An answer that never comes must not leave someone at a stopped machine.
  const { made } = useLife.getState()
  setTimeout(() => { const s = useLife.getState(); if (s.brewing && s.made === made) useLife.setState({ brewing: false, reply: 'That cup got lost on the way. Make it again.' }) }, 4000)
}

/** Puts the player behind the counter, or takes them out from behind it. */
function shift(bar: Bar | null) {
  const working = useLife.getState().panel === 'coffee'
  if (bar || working) useLife.setState({ panel: bar ? 'coffee' : null, made: null, brewing: false, reply: '' })
}
/** Closes the sheet that says what the shift came to. */
export function paid() { set({ served: null }); shift(null) }

export function leave() {
  const mine = room
  end('')
  void mine?.leave()
}

function end(error: string) {
  room = null
  clearInterval(timer)
  shared.motion = shared.now = null
  set({ phase: 'off', people: [], leaves: [0, 0], near: false, byCart: false, bar: null, served: null, said: {}, slot: -1, error })
  leaveLife()
  daytime.reset()
}
