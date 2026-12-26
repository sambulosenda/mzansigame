/** Writes down what players earn and spend, and how they are. What can't be saved is tried again until it is, and the player is told once it is safe. */
import { randomUUID } from 'node:crypto'
import type { Kind, Life } from '../src/life/rules'
import type { Change } from './lives'

const FIRST_WAIT = 500, LONGEST = 10_000

export function createBook(write: (c: Change) => Promise<void>, told: (life: string) => void, first = FIRST_WAIT) {
  const queues = new Map<string, Change[]>(), busy = new Map<string, Promise<void>>()
  /** One at a time for each life, in the order things happened. */
  async function work(life: string, queue: Change[]) {
    for (let wait = first; queue.length;) {
      try {
        await write(queue[0])
        queue.shift()
        wait = first
      } catch (e) {
        console.error(`A life isn't saved yet: ${(e as Error).message}`)
        await new Promise((done) => setTimeout(done, wait))
        wait = Math.min(LONGEST, wait * 2)
        continue
      }
      if (!queue.length) { queues.delete(life); busy.delete(life); told(life) }
    }
  }
  const add = (next: Change) => {
    const queue = queues.get(next.life)
    if (queue) return void queue.push(next)
    const started = [next]
    queues.set(next.life, started)
    busy.set(next.life, work(next.life, started))
  }
  /** Waits for something, but not for ever. True if it came. */
  const within = async (what: Promise<unknown>, longest: number) => {
    let timer: NodeJS.Timeout
    const late = new Promise<false>((done) => { timer = setTimeout(done, longest, false) })
    return Promise.race([what.then(() => true), late]).finally(() => clearTimeout(timer))
  }
  return {
    /** Money came in or went out. `state` is the life it left them with, so the two are saved together or not at all. */
    pay(life: string, holder: string, state: Life, kind: Kind, amount: number) { add({ life, holder, state, payment: { id: randomUUID(), kind, amount } }) },
    /** How someone is, now and then. Skipped while other things wait to be written, unless this is the `last` of them. */
    note(life: string, holder: string, state: Life, last = false) { if (last || !queues.has(life)) add({ life, holder, state }) },
    saving: (life: string) => queues.has(life),
    /** Waits until everything about one life is written down. False if that takes too long. */
    done: (life: string, longest: number) => within(busy.get(life) ?? Promise.resolve(), longest),
    /** The same for everyone, before the server stops. */
    settle: (longest: number) => within(Promise.all(busy.values()), longest),
  }
}
export type Book = ReturnType<typeof createBook>
