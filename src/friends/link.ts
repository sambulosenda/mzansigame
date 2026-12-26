/** Talks to the shared street's server. Loaded only when someone plays with friends. */
import { Client } from '@colyseus/sdk'
import type { Room } from '@colyseus/sdk'
import { stopAt } from '../life/places'
import { alight, boarded, calledText, changeText, crowd, haggleText, leave as leaveLife, lookOf, move, say as note, shoutFor, stopText, useLife, world } from '../life/store'
import { answer } from '../life/coffee'
import { STRIDE, daytime, input, player, useGame, view } from '../store'
import { startLife } from './life'
import { createMotion } from './motion'
import { createBodies } from './bodies'
import { unpackBody, unpackPieces } from './pieces'
import { AREAS, CODE, RATE, ROOM, VERSION, WAVE, nameOf, packMe, unpack } from './protocol'
import type { AtCart, AtHome, AtStall, AtTaxi, Company, JoinAsk, Mine, Nick, Put, Round, RoundNews, Said, Served, Sold, Welcome, Woke } from './protocol'
import { SERVER, shared, useFriends } from './shared'

const get = useFriends.getState, set = useFriends.setState
const WORDS: Record<number, string> = {
  4103: 'This street is full. Eight people can be on it at once.', 4104: 'Every street is busy. Try again in a few minutes.', 4105: 'That link isn’t right. Ask your friend to send it again.',
  4106: 'The game has been updated. Refresh this page, then join again.', 4107: 'You carried on with this life in another tab or on another phone, so it stopped here.',
}
let room: Room | null = null, timer = 0, ids = 0

export async function join(code: string, nick: Nick) {
  if (get().phase === 'joining' || room) return
  if (!CODE.test(code)) return set({ error: WORDS[4105] })
  set({ phase: 'joining', code, error: '', people: [], said: {} })
  const { outfit, self } = lookOf(), ask: JoinAsk = { version: VERSION, code, nick, outfit, self }
  // Without a life they can still play, but nothing they earn is kept.
  await startLife({ nick, outfit, self })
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
  on('body', (bytes: Uint8Array) => { const b = unpackBody(bytes); if (b) shared.bodies.add(b, performance.now()) })
  on('things', (bytes: Uint8Array) => { const said = unpackPieces(bytes); if (said) for (const piece of said.all) shared.pieces[said.area]?.set(piece.id, { piece, slot: said.slot }) })
  // Places are used again, so what someone said goes when they do.
  on('company', ({ people, leaves, rounds, skipped }: Company) => {
    shared.skipped = skipped
    const was = get().people, came = people.find((p) => p.slot !== get().slot && !was.some((w) => w.slot === p.slot)), went = was.find((w) => !people.some((p) => p.slot === w.slot))
    if (entered && came) note(`${nameOf(came.nick)} is here.`)
    else if (entered && went) note(`${nameOf(went.nick)} has left.`)
    set({ people, leaves, rounds, said: Object.fromEntries(Object.entries(get().said).filter(([slot]) => people.some((p) => p.slot === +slot))) })
    seat()
    ride()
  })
  on('round', heard)
  on('mine', (mine: Mine) => set({ mine, life: { cash: mine.cash } }))
  on('woke', woke)
  on('said', ({ slot, what }: Said) => set({ said: { ...get().said, [slot]: { what, id: ++ids } } }))
  on('served', (s: Served) => {
    const before = get().bar
    set({ bar: s.bar, served: { ...s, id: ++ids } })
    if (s.made && before) useLife.setState({ brewing: false, reply: answer(s.made, s.tip ?? 0, before.served) })
    else work('coffee', !!s.bar)
    if (!s.made && !s.bar) note(s.pay ? `You stopped early and kept R${s.pay} in tips.` : 'You left the cart.')
  })
  on('sold', ({ shift, pay, ...result }: Sold) => {
    const { shift: before } = get(), answered = result.sold !== undefined || result.offer !== undefined || result.left
    set({ shift, done: pay === undefined ? null : { job: 'stall', pay, whole: !!answered } })
    if (answered && before) useLife.setState({ reply: haggleText(result, before.customer.good, before.served) })
    else work('stall', !!shift)
    if (!shift && !answered) { set({ done: null }); note(pay ? `You stopped early and kept R${pay}.` : 'You left the stall.') }
  })
  // Behind the counter there is nowhere better to stand.
  on('back', (at: [number, number]) => { const { journey, far, panel } = useLife.getState(); if (!journey && !far && panel !== 'coffee' && panel !== 'stall' && panel !== 'taxi') world.put(at) })
  on('put', (to: Put) => { shared.pieces[to.area]?.clear(); shared.fresh = true; drive(to) })
  on('welcome', (w: Welcome) => {
    // Where things lie comes straight after this.
    shared.pieces.forEach((p) => p.clear())
    shared.fresh = true
    shared.skipped = w.skipped
    shared.send = (type, bytes) => { if (room === mine && get().phase === 'on') mine.sendBytes(type, bytes) }
    set({ slot: w.slot, people: w.people, leaves: w.leaves, rounds: w.rounds, bar: w.bar, shift: w.shift, mine: w.mine })
    if (!entered && !w.mine.kept && get().keeping !== 'no') { set({ keeping: 'down' }); note('Saving isn’t working right now. What you earn on this visit won’t be kept.') }
    set({ phase: 'on' })
    // The line may have dropped in the middle of a shift, or of an answer about one.
    if (w.bar || !get().served?.pay) work('coffee', !!w.bar)
    if (w.shift || get().done?.job !== 'stall') work('stall', !!w.shift)
    const rode = !!useLife.getState().joint
    ride()
    // The round ended without them. They stand where the street put them.
    if (rode && !useLife.getState().joint) { work('taxi', false); world.put(w.at) }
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
  mine.onLeave((code) => { if (room === mine) end(WORDS[code] ?? 'The connection to the street was lost.') })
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
  const { journey, far, riding } = useLife.getState()
  if (!room || get().phase !== 'on' || journey || riding >= 0 || (far && far.leg !== 'wait')) return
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

/** Begins or stops a shift at the market stall, or answers the customer. The answer comes back as `shift` in the store. */
export function stall(what: AtStall) { if (get().phase === 'on') room?.send('stall', what) }
/** Eats, lies down, gets up, pays the rent. How the player is after it comes back as `mine` in the store. */
export function live(what: AtHome) { if (get().phase === 'on') room?.send('live', what) }
/** The player has slept, whether they meant to or not. */
function woke({ rough, morning }: Woke) {
  const { mine } = get(), id = ++ids, dorm = mine?.lodging === 'dorm'
  if (rough || useLife.getState().panel === 'room' || useLife.getState().panel === 'dorm') useLife.setState({ panel: null })
  useLife.setState({ dawn: { id, text: morning ? 'Good morning' : rough ? 'Worn out' : 'A few hours later' } })
  setTimeout(() => { if (useLife.getState().dawn?.id === id) useLife.setState({ dawn: null }) }, 2600)
  note(rough ? 'You were worn out and dropped off where you stood.' : `${dorm ? 'You slept badly in the dorm.' : 'You slept well.'}${morning ? '' : ' Your friends are still up.'}`)
}
/** Joins or leaves a taxi's crew, or does something in it. What comes of it is told to the whole street. */
export function crew(what: AtTaxi) { if (get().phase === 'on') room?.send('crew', what) }

/** Puts the player at their work, or takes them away from it. */
function work(at: 'coffee' | 'stall' | 'taxi', on: boolean) {
  if (on || useLife.getState().panel === at) useLife.setState({ panel: on ? at : null, made: null, brewing: false, reply: '' })
}
/** Closes the sheet that says what the shift came to. */
export function paid() {
  const { panel } = useLife.getState()
  set({ served: null, done: null })
  if (panel === 'coffee' || panel === 'stall' || panel === 'taxi') work(panel, false)
}

/** The player's own round, whether the taxi has come yet or not. */
const mineOf = (rounds: Round[]) => rounds.find((r) => r.crew.some((c) => c.slot === get().slot))
/** Puts the player in the taxi they work in, or out of it, once the street says so. */
function ride() {
  const { rounds, people, slot } = get(), r = mineOf(rounds), { joint, waiting } = useLife.getState()
  if (r?.trip) {
    const mates = r.crew.flatMap((c) => people.filter((p) => p.slot === c.slot && p.slot !== slot))
    useLife.setState({ joint: { trip: r.trip, mates }, riding: r.taxi, waiting: -1 })
    if (!joint) { work('taxi', true); useLife.setState({ boarding: false, shout: null }); set({ done: null }); show(r) }
    return
  }
  if (joint) {
    view.ride = false
    useLife.setState({ joint: null, riding: -1, off: -1, boarding: false, shout: null })
    useGame.getState().set({ hidden: false })
  }
  // The street gets a kombi ready while the player waits for one.
  const stop = r ? stopAt(0) : -1
  if (stop !== waiting) useLife.setState({ waiting: stop })
}

/** The taxi whose passengers are drawn: the player's own, or else one that a friend is working nearby. */
let shown = -1
/** Puts the people at a taxi's stop, for someone who sees it for the first time. */
function show({ taxi, trip }: Round, gone = 0) {
  shown = taxi
  if (trip) crowd.stand(stopAt(trip.stop + (trip.moving ? 1 : 0)), gone ? [gone, ...trip.kerb] : trip.kerb)
}
const near = (r: Round | undefined) => {
  const wait = r?.trip && !r.trip.moving && shared.waits[stopAt(r.trip.stop)]
  return !!wait && useLife.getState().area === 'town' && Math.hypot(wait[0] - player.x, wait[1] - player.z) < 60
}

let getting = 0
/** Something happened in a taxi that friends work in. */
function heard(n: RoundNews) {
  const { rounds: before, slot, people } = get(), rounds = [...before.filter((r) => r.taxi !== n.taxi), ...(n.round ? [n.round] : [])]
  const was = before.find((r) => r.taxi === n.taxi), mine = !!mineOf([was, n.round].filter((r) => !!r)), paid = n.paid?.find((p) => p.slot === slot), who = people.find((p) => p.slot === n.by), me = n.by === slot
  const { came = [], left = 0, off = 0, gone = 0 } = n, name = who ? nameOf(who.nick) : 'Uncle Faiez'
  set({ rounds })
  ride()

  // The people at the stops, as everyone sees them.
  const now = rounds.find((r) => r.taxi === shown)
  if (n.round && shown !== n.taxi && !mineOf(rounds) && near(n.round) && !near(now)) show(n.round, gone)
  else if (n.round?.trip && shown === n.taxi && (n.did === 'open' || n.did === 'go')) show(n.round)
  if (shown === n.taxi) {
    if (left) crowd.out(left)
    if (came.length) crowd.come(came)
    if (off) crowd.out(off)
    if (gone) crowd.leave(gone)
  }
  if (!n.round && shown === n.taxi) { crowd.stand(0, []); shown = -1 }

  if (n.did === 'call') {
    const text = shoutFor(was?.trip?.calls ?? 0), id = ++ids
    if (me) useLife.setState({ shout: { text, id } })
    else set({ said: { ...get().said, [n.by]: { what: WAVE, text, id } } })
    if (mine) {
      useLife.setState({ reply: calledText(came, left), boarding: came.length > 0 })
      // The others don't wait for a slow phone to show everyone getting in.
      clearTimeout(getting)
      getting = window.setTimeout(boarded, 9000)
    }
  }
  if (mine) {
    if (n.did === 'open') useLife.setState({ reply: '' })
    if (n.did === 'go') useLife.setState({ shout: null, boarding: false, reply: me || n.round?.trip?.hands.some((h) => h.by === slot) ? '' : `${name} ${who ? 'told Uncle Faiez to go.' : 'couldn’t wait any longer.'}` })
    if (n.did === 'stop') useLife.setState({ reply: stopText(off, gone, was!.crew.length > 1 ? 'the crew' : 'you') })
    if (n.did === 'change' && me) useLife.setState({ reply: changeText(n.change!, n.owed!, n.extra!) })
    if (n.did === 'join' && !me) { if (useLife.getState().joint) useLife.setState({ reply: `${name} joined the crew.` }); else note(`${name} is coming along.`) }
    if (n.did === 'leave' && !me && useLife.getState().joint) useLife.setState({ reply: `${name} got off.` })
    if (n.did === 'join' && me && !n.round?.trip) note('You’re on. Uncle Faiez’s taxi is on its way.')
    if (n.did === 'leave' && me && !paid) note('Uncle Faiez will find someone else.')
  }
  if (!paid) return
  const { at, facing, pay, carried } = paid
  world.put(at)
  player.facing = input.yaw = facing
  if (n.did === 'over') set({ done: { job: 'taxi', pay, carried, whole: true } })
  else { work('taxi', false); note(`You got off and kept R${pay}.`) }
}

export function leave() {
  const mine = room
  end('')
  void mine?.leave()
}

function end(error: string) {
  room = null
  shown = -1
  clearInterval(timer)
  shared.motion = shared.now = shared.send = null
  shared.bodies = createBodies()
  shared.pieces.forEach((p) => p.clear())
  set({ phase: 'off', people: [], leaves: [0, 0], near: false, by: null, eat: -1, bar: null, served: null, shift: null, rounds: [], done: null, said: {}, slot: -1, mine: null, error })
  leaveLife()
  daytime.reset()
}
