/** Tells friends about the player's falls and about what the player moves, and puts things where friends say they are. */
import { AREAS } from '../friends/protocol'
import { MANY, NOBODY, packBody, packPieces } from '../friends/pieces'
import type { Piece } from '../friends/pieces'
import { shared, useFriends } from '../friends/shared'
import { useLife } from '../life/store'
import { jump } from '../player/jump'
import { hands, me } from '../player/me'
import { fall } from '../player/road'
import { player } from '../store'
import type { Loose, Thing } from './street'

const TICK = 0.1
/** What the wind or a car moves is told less often than what somebody plays with. */
const SELDOM = 3
let wait = 0, ticks = 0, was: { x: number; y: number; z: number; facing: number } | null = null, part = 0, last: unknown = null

/** Changes whenever the body is drawn from another direction, so that friends don't blend the two. Below 2, only the hands are busy, or they are off the ground. */
function partOf(now: typeof fall.now) {
  const at = now ? (now.doll ? now : now.at) : (hands.act || jump.stage || me.on) && 1
  if (at !== last) { last = at; part = at === 1 ? 1 : at ? 2 + ((part + 1) % 120) : 0 }
  return part
}

export function tellFriends(loose: Loose, dt: number) {
  const { send, now: frame } = shared, { slot } = useFriends.getState()
  if (!send || !frame) return
  const area = AREAS.indexOf(useLife.getState().area)
  // Someone who has just arrived finds everything the way the street left it.
  if (shared.fresh) { shared.fresh = false; for (const t of loose.things) if (t !== hands.thing) loose.home(t) }
  const news = shared.pieces[area]
  if (news?.size) {
    for (const [id, { piece, slot: by }] of news) { const t = loose.things[id]; if (t && t !== hands.thing) hear(t, piece, by) }
    news.clear()
  }
  if ((wait -= dt) > 0) return
  wait = Math.max(0, wait + TICK)
  ticks++

  const now = fall.now
  if (now || hands.act || jump.stage || me.on) {
    was = now ? { ...now.at } : { x: player.x, y: player.y + player.step + jump.up, z: player.z, facing: player.facing }
    send('body', packBody({ slot, area, ...was, part: partOf(now), last: false, moment: me.moment }))
  } else if (was) { send('body', packBody({ slot, area, ...was, x: player.x, z: player.z, part, last: true, moment: me.moment })); was = null; last = null }

  const others = frame.walkers.filter((w) => w.slot !== slot && w.area === area), out: Thing[] = []
  /** Things nobody has touched lately are told by whoever is nearest. */
  const nearest = ({ body: b }: Thing) => { const mine = Math.hypot(b.x - player.x, b.z - player.z); return others.every((w) => mine < Math.hypot(b.x - w.x, b.z - w.z)) }
  for (const t of loose.things) {
    if (!t.moved || t.told) continue
    const still = t.body.asleep && t !== hands.thing
    if (still ? t.telling : t.mine > 0 || (ticks % SELDOM === 0 && nearest(t))) out.push(t)
  }
  out.sort((a, b) => b.mine - a.mine)
  const list = out.slice(0, MANY)
  if (!list.length) return
  send('things', packPieces(slot, area, list.map((t): Piece => {
    const { body: b } = t, held = t === hands.thing, rests = b.asleep && !held
    t.telling = !rests
    return { id: t.id, x: b.x, y: b.y, z: b.z, q: b.q, rests, held, big: b.reach > 0.24 }
  })))
}

/** Takes in where a friend's screen, or the street itself, says something is. */
function hear(t: Thing, { x, y, z, q, rests, held }: Piece, by: number) {
  const { body: b, told: old } = t
  t.moved = true
  t.telling = false
  if (by === NOBODY) { b.put(x, y, z, [...q]); b.held = false; t.told = null; t.mine = 0; if (rests) b.asleep = true; else b.wake(); return }
  // Just touched here, and nearer to this player: what is still on its way from the other screen is old news.
  const w = shared.now?.walkers.find((o) => o.slot === by)
  if (t.mine > 1.7 && !held && w && Math.hypot(b.x - player.x, b.z - player.z) < Math.hypot(b.x - w.x, b.z - w.z)) return
  const since = old && old.age > 0.03 && old.age < 0.6 && !rests && !held ? old.age : 0
  t.mine = 0
  t.told = { x, y, z, q, age: 0, last: rests, by, held, vx: since ? (x - old!.x) / since : 0, vy: since ? (y - old!.y) / since : 0, vz: since ? (z - old!.z) / since : 0 }
}
