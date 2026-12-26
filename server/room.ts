/** Connects players to a shared street. */
import { Room, ServerError } from '@colyseus/core'
import type { AuthContext, Client } from '@colyseus/core'
import { CODE, RATE, VERSION, unpackMe } from '../src/friends/protocol'
import type { JoinAsk, Put, Said, Welcome } from '../src/friends/protocol'
import type { Book } from './book'
import { keyFrom } from './keeping'
import type { Lives } from './lives'
import { readAsk, selling } from './street'
import type { SharedStreet } from './street'

/** Close codes and errors the browser turns into words. */
export const FULL = 4103, NO_ROOM = 4104, BAD_LINK = 4105, OLD_PAGE = 4106, ELSEWHERE = 4107
/** Seconds a dropped player's place is kept. */
const KEPT = 20

/** Set by the server before the first player arrives. */
export const host: { street: () => SharedStreet; /** Streets that may be open at once, which caps the cost. */ most: number; open: number; /** Where lives are kept, if anywhere. */ kept: { lives: Lives; book: Book } | null } = { street: () => { throw new Error('The city is not loaded') }, most: 20, open: 0, kept: null }
/** Who is living each life now. A life can only be in one place at a time. */
const living = new Map<string, { client: Client; room: StreetRoom }>()
/** Tells someone what they have, if they are still here. */
export const tellPurse = (life: string) => { if (host.kept) living.get(life)?.client.send('purse', host.kept.book.purse(life)) }
/** Which life a player has the key to, or null when what they earn can't be kept. */
type Auth = { life: string; key: string; cash: number } | { life: null }

const at = (p: { area: number; x: number; z: number; facing: number }): Put => ({ area: p.area, at: [p.x, p.z], facing: p.facing })

export class StreetRoom extends Room {
  // More seats than players, so a ninth friend is told the street is full instead of getting an empty one of their own.
  override maxClients = 64
  // Where someone is, what they kick about and how they fall come to thirty at most, and arrive in bunches after a stutter.
  override maxMessagesPerSecond = 90
  private street!: SharedStreet
  private slots = new Map<string, number>()
  private counted = false
  private code = ''

  /** Checked before looking for a street, because a missing code would match any of them. */
  static override async onAuth(_token: string, ask: Partial<JoinAsk> | undefined, context: AuthContext): Promise<Auth> {
    if (ask?.version !== VERSION) throw new ServerError(OLD_PAGE, 'The game has been updated')
    if (typeof ask?.code !== 'string' || !CODE.test(ask.code)) throw new ServerError(BAD_LINK, 'That link is not right')
    const key = keyFrom(context.headers.get('cookie'))
    if (!host.kept || !key) return { life: null }
    try {
      const life = await host.kept.lives.find(key)
      return life ? { life: life.id, key, cash: life.cash } : { life: null }
    } catch (e) {
      // Better to play without keeping anything than not at all. The page says so.
      console.error(`A life couldn't be reached: ${(e as Error).message}`)
      return { life: null }
    }
  }

  override onCreate({ code }: Partial<JoinAsk> = {}) {
    if (typeof code !== 'string' || !CODE.test(code)) throw new ServerError(BAD_LINK, 'That link is not right')
    if (host.open >= host.most) throw new ServerError(NO_ROOM, 'Every street is busy')
    host.open++
    this.code = code
    this.counted = true
    this.street = host.street()
    this.patchRate = null
    let last = performance.now()
    this.clock.setInterval(() => {
      const now = performance.now()
      const driven = this.street.pass(now - last)
      this.settle()
      last = now
      for (const client of this.clients) { const p = this.mine(client); if (p && driven.includes(p.slot)) { client.send('put', at(p)); for (const b of this.street.left(p.area)) client.sendBytes('things', b) } }
      for (const n of this.street.heard()) this.broadcast('round', n)
      if (this.street.news()) this.broadcast('company', this.street.company())
      this.broadcastBytes('frame', this.street.frame(), {})
    }, 1000 / RATE)

    // Sent once the browser is listening, on joining and on coming back.
    this.onMessage('ready', (client) => {
      const p = this.mine(client)
      if (!p) return
      const { life } = client.auth as Auth
      client.send('welcome', { slot: p.slot, bar: p.bar, shift: p.shift && selling(p.shift), purse: life && host.kept ? host.kept.book.purse(life) : null, ...at(p), ...this.street.company() } satisfies Welcome)
      for (const b of this.street.left(p.area)) client.sendBytes('things', b)
    })
    this.onMessageBytes('me', (client, bytes: unknown) => {
      const p = this.mine(client), to = unpackMe(bytes)
      if (p && to && !this.street.move(p.slot, to)) client.send('back', [p.x, p.z])
    })
    this.onMessageBytes('things', (client, bytes: unknown) => { const p = this.mine(client); if (p) this.pass(client, p.area, 'things', this.street.things(p.slot, bytes)) })
    this.onMessageBytes('body', (client, bytes: unknown) => { const p = this.mine(client); if (p) this.pass(client, p.area, 'body', this.street.body(p.slot, bytes)) })
    this.onMessage('say', (client, what: unknown) => {
      const p = this.mine(client)
      if (p && this.street.say(p.slot, what)) this.broadcast('said', { slot: p.slot, what } satisfies Said)
    })
    this.onMessage('taxi', (client, what: unknown) => {
      const p = this.mine(client)
      if (p) { if (what === 'go') this.street.go(p.slot); else this.street.board(p.slot, what === 'in') }
    })
    this.onMessage('cart', (client, what: unknown) => {
      const p = this.mine(client), answer = p && this.street.cart(p.slot, what)
      if (answer) client.send('served', answer)
      this.settle()
    })
    this.onMessage('stall', (client, what: unknown) => {
      const p = this.mine(client), answer = p && this.street.stall(p.slot, what)
      if (answer) client.send('sold', answer)
      this.settle()
    })
    this.onMessage('crew', (client, what: unknown) => {
      const p = this.mine(client)
      if (p) this.street.crew(p.slot, what)
    })
    // Anything else is ignored.
    this.onMessage('*', () => {})
  }

  override onJoin(client: Client, ask?: Partial<JoinAsk>) {
    if (ask?.code !== this.code) throw new ServerError(BAD_LINK, 'That link is not right')
    const auth = client.auth as Auth
    // The same life in another tab or on another phone stops there, and gives up its place here.
    if (auth.life) living.get(auth.life)?.room.moveOut(auth.life)
    const p = this.street.enter(ask)
    if (!p) throw new ServerError(FULL, 'This street is full')
    this.slots.set(client.sessionId, p.slot)
    if (!auth.life) return
    living.set(auth.life, { client, room: this })
    host.kept?.book.open(auth.life, auth.cash)
    host.kept?.lives.wear(auth.life, auth.key, readAsk(ask)).catch((e: Error) => console.error(`A look wasn't saved: ${e.message}`))
  }

  override onDrop(client: Client) {
    const p = this.mine(client)
    if (!p) return
    this.street.away(p.slot, true)
    // Turning them away once the time is up is normal, not an error. onLeave does the tidying.
    this.allowReconnection(client, KEPT).catch(() => {})
  }

  override onReconnect(client: Client) {
    const p = this.mine(client)
    if (p) this.street.away(p.slot, false)
  }

  override onLeave(client: Client) { this.letGo(client) }

  override onDispose() {
    for (const client of [...this.clients]) this.letGo(client)
    if (this.counted) host.open--
  }

  /** Sends away whoever is living this life here. */
  moveOut(life: string) {
    const client = living.get(life)?.client
    if (!client) return
    this.letGo(client, true)
    client.leave(ELSEWHERE)
  }

  /** Frees someone's place and pays them what they have made. Doing it again changes nothing. `moving` is for a life that carries on somewhere else straight away. */
  private letGo(client: Client, moving = false) {
    const slot = this.slots.get(client.sessionId), { life } = client.auth as Auth
    if (slot === undefined) return
    this.street.leave(slot)
    this.settle()
    this.slots.delete(client.sessionId)
    if (!life || living.get(life)?.client !== client) return
    living.delete(life)
    if (!moving) host.kept?.book.close(life)
  }

  /** Has everything people were just paid written down. */
  private settle() {
    for (const { slot, job, amount } of this.street.earnings()) {
      const id = [...this.slots].find(([, s]) => s === slot)?.[0], life = [...living].find(([, l]) => l.room === this && l.client.sessionId === id)?.[0]
      if (life) host.kept?.book.earn(life, job, amount)
    }
  }

  /** Sends something on to everyone else in the same part of the city. */
  private pass(from: Client, area: number, type: string, bytes: Uint8Array | null) {
    if (bytes) for (const c of this.clients) if (c !== from && this.mine(c)?.area === area) c.sendBytes(type, bytes)
  }

  private mine(client: Client) {
    const slot = this.slots.get(client.sessionId)
    return slot === undefined ? undefined : this.street.get(slot)
  }
}
