/** Connects players to a shared street. */
import { randomUUID } from 'node:crypto'
import { Room, ServerError } from '@colyseus/core'
import type { AuthContext, Client } from '@colyseus/core'
import { CODE, RATE, VERSION, unpackMe } from '../src/friends/protocol'
import type { JoinAsk, Mine, Put, Said, Welcome, Woke } from '../src/friends/protocol'
import type { Life } from '../src/life/rules'
import type { Book } from './book'
import { keyFrom } from './keeping'
import type { Lives } from './lives'
import { readAsk, selling } from './street'
import type { SharedStreet } from './street'

/** Close codes and errors the browser turns into words. */
export const FULL = 4103, NO_ROOM = 4104, BAD_LINK = 4105, OLD_PAGE = 4106, ELSEWHERE = 4107
/** Seconds a dropped player's place is kept, and milliseconds between two notes of how everyone is. */
const KEPT = 20, NOTE = 30_000
/** The longest anyone waits, in milliseconds, for what they did on their last visit to be written down. */
const WRITTEN = 6000

/** Set by the server before the first player arrives. */
export const host: { street: () => SharedStreet; /** Streets that may be open at once, which caps the cost. */ most: number; open: number; /** Where lives are kept, if anywhere. */ kept: { lives: Lives; book: Book } | null } = { street: () => { throw new Error('The city is not loaded') }, most: 20, open: 0, kept: null }
/** Who is living each life now. A life can only be in one place at a time. */
const living = new Map<string, { client: Client; room: StreetRoom; /** This visit. */ holder: string }>()
/** The last to come in for each life, so two at once take turns. */
const arriving = new Map<string, Promise<unknown>>()
/** Tells someone how they are doing, if they are still here. */
export const tellMine = (life: string) => { const l = living.get(life); l?.room.tell(l.client) }
/** Which life a player has the key to, or null when what they earn can't be kept. */
type Auth = { life: string; key: string } | { life: null }

const unreached = (e: unknown) => console.error(`A life couldn't be reached: ${(e as Error).message}`)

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
      return life ? { life: life.id, key } : { life: null }
    } catch (e) {
      // Better to play without keeping anything than not at all. The page says so.
      unreached(e)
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
    let last = performance.now(), noted = last
    this.clock.setInterval(() => {
      const now = performance.now()
      const driven = this.street.pass(now - last)
      this.settle()
      last = now
      const woken = this.street.woken(), fresh = this.street.fresh()
      for (const client of this.clients) {
        const p = this.mine(client), woke = p && woken.find((w) => w.slot === p.slot)
        if (woke) client.send('woke', { rough: woke.rough, morning: woke.morning } satisfies Woke)
        if (p && fresh.includes(p.slot)) this.tell(client)
      }
      if (now - noted > NOTE) {
        noted = now
        for (const [life, l] of living) { const p = l.room === this && this.mine(l.client); if (p) host.kept?.book.note(life, l.holder, p.life) }
      }
      for (const client of this.clients) { const p = this.mine(client); if (p && driven.includes(p.slot)) { client.send('put', at(p)); for (const b of this.street.left(p.area)) client.sendBytes('things', b) } }
      for (const n of this.street.heard()) this.broadcast('round', n)
      if (this.street.news()) this.broadcast('company', this.street.company())
      this.broadcastBytes('frame', this.street.frame(), {})
    }, 1000 / RATE)

    // Sent once the browser is listening, on joining and on coming back.
    this.onMessage('ready', (client) => {
      const p = this.mine(client)
      if (!p) return
      client.send('welcome', { slot: p.slot, bar: p.bar, shift: p.shift && selling(p.shift), mine: this.how(client, p.slot), ...at(p), ...this.street.company() } satisfies Welcome)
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
    this.onMessage('live', (client, what: unknown) => {
      const p = this.mine(client)
      if (!p) return
      this.street.live(p.slot, what)
      this.settle()
      this.tell(client)
    })
    // Anything else is ignored.
    this.onMessage('*', () => {})
  }

  override async onJoin(client: Client, ask?: Partial<JoinAsk>) {
    if (ask?.code !== this.code) throw new ServerError(BAD_LINK, 'That link is not right')
    const auth = client.auth as Auth
    if (!auth.life) return this.seat(client, ask)
    const turn = (arriving.get(auth.life) ?? Promise.resolve()).then(() => this.bring(client, ask, auth))
    // Whoever is next doesn't care how this one went.
    const over = turn.catch(() => {})
    arriving.set(auth.life, over)
    try { await turn } finally { if (arriving.get(auth.life) === over) arriving.delete(auth.life) }
  }

  /** Fetches a life and puts its player on the street. */
  private async bring(client: Client, ask: Partial<JoinAsk>, auth: Auth & { life: string }) {
    const { life, key } = auth, holder = randomUUID()
    // The same life in another tab or on another phone stops there, and gives up its place here.
    living.get(life)?.room.moveOut(life)
    let mine: Life | undefined
    try {
      if (!host.kept || !await host.kept.book.done(life, WRITTEN)) throw new Error('Their last visit is still being saved')
      mine = await host.kept.lives.claim(life, key, readAsk(ask), holder)
    } catch (e) {
      unreached(e)
      client.auth = { life: null } satisfies Auth
    }
    this.seat(client, ask, mine)
    if (mine) living.set(life, { client, room: this, holder })
  }

  private seat(client: Client, ask: Partial<JoinAsk>, life?: Life) {
    const p = this.street.enter(ask, life)
    if (!p) throw new ServerError(FULL, 'This street is full')
    this.slots.set(client.sessionId, p.slot)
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
    this.letGo(client)
    client.leave(ELSEWHERE)
  }

  /** Frees someone's place, pays them what they have made and keeps how they are. Doing it again changes nothing. */
  private letGo(client: Client) {
    const slot = this.slots.get(client.sessionId), { life } = client.auth as Auth
    if (slot === undefined) return
    const last = this.street.leave(slot)
    this.settle()
    this.slots.delete(client.sessionId)
    const l = life ? living.get(life) : undefined
    if (!life || l?.client !== client) return
    living.delete(life)
    if (last) host.kept?.book.note(life, l.holder, last, true)
  }

  /** Has all the money that just came or went written down. */
  private settle() {
    for (const { slot, kind, amount, life: state } of this.street.changes()) {
      const id = [...this.slots].find(([, s]) => s === slot)?.[0], [life, l] = [...living].find(([, l]) => l.room === this && l.client.sessionId === id) ?? []
      if (life && l) host.kept?.book.pay(life, l.holder, state, kind, amount)
    }
  }

  /** Tells a player how they are doing. */
  tell(client: Client) { const p = this.mine(client); if (p) client.send('mine', this.how(client, p.slot)) }
  private how(client: Client, slot: number): Mine {
    const { life } = client.auth as Auth
    return { ...this.street.mine(slot), kept: !!life, saving: !!life && !!host.kept?.book.saving(life) }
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
