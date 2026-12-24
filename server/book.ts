/** Writes down what players earn. A payment that can't be saved is tried again until it is, and the player is told once it is safe. */
import { randomUUID } from 'node:crypto'
import type { Job, Purse } from '../src/friends/protocol'
import type { Payment } from './lives'

const FIRST_WAIT = 500, LONGEST = 10_000

export function createBook(pay: (p: Payment) => Promise<number>, told: (life: string) => void, first = FIRST_WAIT) {
  const cash = new Map<string, number>(), queues = new Map<string, Payment[]>(), busy = new Set<Promise<void>>(), /** Those who went before their last pay was saved. */ left = new Set<string>()
  /** One at a time for each life, in the order they were earned. */
  async function work(life: string, queue: Payment[]) {
    for (let wait = first; queue.length;) {
      try {
        cash.set(life, await pay(queue[0]))
        queue.shift()
        wait = first
      } catch (e) {
        console.error(`A payment isn't saved yet: ${(e as Error).message}`)
        await new Promise((done) => setTimeout(done, wait))
        wait = Math.min(LONGEST, wait * 2)
        continue
      }
      if (!queue.length) queues.delete(life)
      told(life)
      if (!queue.length && left.delete(life)) cash.delete(life)
    }
  }
  return {
    /** What a life had when its player arrived. If they were just here, the book already knows better. */
    open(life: string, has: number) { left.delete(life); if (!cash.has(life)) cash.set(life, has) },
    close(life: string) { if (queues.has(life)) left.add(life); else cash.delete(life) },
    earn(life: string, kind: Job, amount: number) {
      const next = { id: randomUUID(), life, kind, amount }, queue = queues.get(life)
      if (queue) queue.push(next)
      else {
        const started = [next]
        queues.set(life, started)
        const done = work(life, started).finally(() => busy.delete(done))
        busy.add(done)
      }
      told(life)
    },
    purse: (life: string): Purse => ({ cash: cash.get(life) ?? 0, saving: queues.has(life) }),
    /** Waits for everything to be saved, but not for ever. True if it was. */
    async settle(longest: number) {
      const late = new Promise<void>((done) => { setTimeout(done, longest).unref() })
      await Promise.race([Promise.all(busy), late])
      return !queues.size
    },
  }
}
export type Book = ReturnType<typeof createBook>
