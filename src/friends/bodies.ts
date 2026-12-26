/** Plays back how friends fell, bent down or threw something, a moment late so that it runs smoothly. */
import { moment, towards } from '../city/skeleton'
import type { Moving } from './pieces'

/** Milliseconds behind what has arrived, which keeps a body in step with where its owner walks. */
const LATE = 260
/** How long it takes to go over from walking and back again, and how long to wait for more when nothing comes. */
const IN = 120, OUT = 260, GAP = 600
type Seen = Moving & { at: number; began: number }
export type Shown = { x: number; y: number; z: number; facing: number; /** How much of it shows, from 0 to 1. */ slack: number; moment: Float32Array; /** Lying or tumbling, rather than using their hands. */ falling: boolean }

export function createBodies() {
  const all = new Map<number, Seen[]>(), out: Shown = { x: 0, y: 0, z: 0, facing: 0, slack: 0, moment: moment(), falling: false }
  return {
    add(b: Moving, now: number) {
      const list = all.get(b.slot) ?? [], was = list.at(-1)
      list.push({ ...b, at: now, began: was && !was.last && now - was.at < GAP ? was.began : now })
      if (list.length > 20) list.shift()
      all.set(b.slot, list)
    },
    /** What to draw of someone's body now, or null if they only walk or stand. The answer is used again for the next question. */
    at(slot: number, now: number): Shown | null {
      const list = all.get(slot), t = now - LATE
      if (!list) return null
      while (list.length > 1 && list[1].at <= t) list.shift()
      const [a, b] = list
      if (t < a.at) return null
      const over = t - a.at, ends = a.last || (!b && over > GAP)
      if (ends && over - (a.last ? 0 : GAP) > OUT) { list.shift(); if (!list.length) all.delete(slot); return null }
      out.slack = ends ? 1 - (over - (a.last ? 0 : GAP)) / OUT : Math.min(1, (t - a.began) / IN)
      const same = b && !a.last && b.part === a.part, k = same ? over / (b.at - a.at || 1) : 0, from = b && !a.last && !same && over > (b.at - a.at) / 2 ? b : a
      out.x = from.x; out.y = from.y; out.z = from.z; out.facing = from.facing; out.falling = from.part > 1
      out.moment.set(from.moment)
      if (same) {
        out.x += (b.x - a.x) * k; out.y += (b.y - a.y) * k; out.z += (b.z - a.z) * k
        out.facing += Math.atan2(Math.sin(b.facing - a.facing), Math.cos(b.facing - a.facing)) * k
        towards(out.moment, b.moment, k)
      }
      return out
    },
  }
}
export type Bodies = ReturnType<typeof createBodies>
