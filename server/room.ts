/** Connects players to a shared street. */
import { Room, ServerError } from '@colyseus/core'
import type { Client } from '@colyseus/core'
import { CODE, RATE, unpackMe } from '../src/friends/protocol'
import type { JoinAsk, Said, Welcome } from '../src/friends/protocol'
import type { SharedStreet } from './street'

/** Close codes and errors the browser turns into words. */
export const FULL = 4103, NO_ROOM = 4104, BAD_LINK = 4105
/** Seconds a dropped player's place is kept. */
const KEPT = 20

/** Set by the server before the first player arrives. */
export const host: { street: () => SharedStreet; /** Streets that may be open at once, which caps the cost. */ most: number; open: number } = { street: () => { throw new Error('The city is not loaded') }, most: 20, open: 0 }

export class StreetRoom extends Room {
  // More seats than players, so a ninth friend is told the street is full instead of getting an empty one of their own.
  override maxClients = 64
  override maxMessagesPerSecond = 40
  private street!: SharedStreet
  private slots = new Map<string, number>()
  private counted = false
  private code = ''

  /** Checked before looking for a street, because a missing code would match any of them. */
  static override async onAuth(_token: string, ask?: Partial<JoinAsk>) {
    if (typeof ask?.code !== 'string' || !CODE.test(ask.code)) throw new ServerError(BAD_LINK, 'That link is not right')
    return true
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
      this.street.pass(now - last)
      last = now
      this.broadcastBytes('frame', this.street.frame(), {})
    }, 1000 / RATE)

    // Sent once the browser is listening, on joining and on coming back.
    this.onMessage('ready', (client) => {
      const p = this.mine(client)
      if (p) client.send('welcome', { slot: p.slot, at: [p.x, p.z], facing: p.facing, people: this.street.people() } satisfies Welcome)
    })
    this.onMessageBytes('me', (client, bytes: unknown) => {
      const p = this.mine(client), to = unpackMe(bytes)
      if (p && to && !this.street.move(p.slot, to)) client.send('back', [p.x, p.z])
    })
    this.onMessage('say', (client, what: unknown) => {
      const p = this.mine(client)
      if (p && this.street.say(p.slot, what)) this.broadcast('said', { slot: p.slot, what } satisfies Said)
    })
    // Anything else is ignored.
    this.onMessage('*', () => {})
  }

  override onJoin(client: Client, ask?: Partial<JoinAsk>) {
    if (ask?.code !== this.code) throw new ServerError(BAD_LINK, 'That link is not right')
    const p = this.street.enter(ask)
    if (!p) throw new ServerError(FULL, 'This street is full')
    this.slots.set(client.sessionId, p.slot)
    this.tell()
  }

  override onDrop(client: Client) {
    const p = this.mine(client)
    if (!p) return
    p.away = true
    this.tell()
    // Turning them away once the time is up is normal, not an error. onLeave does the tidying.
    this.allowReconnection(client, KEPT).catch(() => {})
  }

  override onReconnect(client: Client) {
    const p = this.mine(client)
    if (p) p.away = false
    this.tell()
  }

  override onLeave(client: Client) {
    const slot = this.slots.get(client.sessionId)
    if (slot === undefined) return
    this.street.leave(slot)
    this.slots.delete(client.sessionId)
    this.tell()
  }

  override onDispose() { if (this.counted) host.open-- }

  private mine(client: Client) {
    const slot = this.slots.get(client.sessionId)
    return slot === undefined ? undefined : this.street.get(slot)
  }
  private tell() { this.broadcast('people', this.street.people()) }
}
