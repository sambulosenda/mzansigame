/** Turns ten frames a second into smooth movement, by showing the street a moment behind and filling the gaps. */
import type { Frame, Mover, Walker } from './protocol'

/** How far behind the server the street is shown, in milliseconds: two frames and a bit, so one late frame isn't seen. */
export const BEHIND = 220
/** How long to keep things moving when nothing arrives, before they stand still. */
const GUESS = 350

const mix = (a: number, b: number, k: number) => a + (b - a) * k
const turn = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k

export function createMotion(lengths: [number, number]) {
  let frames: Frame[] = [], offset = NaN, seen: { at: number; gap: number }[] = []
  const vehicles = (a: Mover[], b: Mover[], k: number, length: number) => a.map((t, i): Mover => {
    // Round the end of the loop, never backwards the long way.
    let step = b[i].d - t.d
    if (step < -length / 2) step += length
    if (step > length / 2) step -= length
    return { d: (((t.d + step * k) % length) + length) % length, speed: mix(t.speed, b[i].speed, Math.min(1, k)), blocked: b[i].blocked }
  })
  return {
    /** `now` is this device's own clock when the frame arrived. */
    add(f: Frame, now: number) {
      if (frames.length && f.ms <= frames[frames.length - 1].ms) return
      frames.push(f)
      if (frames.length > 20) frames.shift()
      // The quickest frame of the last ten seconds says most about how far apart the two clocks are.
      seen.push({ at: now, gap: f.ms - now })
      seen = seen.filter((s) => now - s.at < 10_000)
      const best = Math.max(...seen.map((s) => s.gap))
      offset = Math.abs(best - offset) < 1000 ? mix(offset, best, 0.1) : best
    },
    /** Starts afresh after a dropped connection. */
    clear() { frames = []; seen = [] },
    /** The street's own time now, or NaN before the first frame. */
    time: (now: number) => now + offset,
    /** What to draw. */
    at(now: number): Frame | null {
      if (!frames.length) return null
      const last = frames[frames.length - 1], ms = Math.min(now + offset - BEHIND, last.ms + GUESS)
      if (frames.length === 1 || ms <= frames[0].ms) return frames[0]
      let i = frames.length - 2
      while (i > 0 && frames[i].ms > ms) i--
      const a = frames[i], b = frames[i + 1], k = (ms - a.ms) / (b.ms - a.ms)
      const walkers = b.walkers.map((w): Walker => {
        const from = a.walkers.find((o) => o.slot === w.slot)
        // Someone put somewhere else appears there rather than sliding.
        if (!from || from.area !== w.area || Math.hypot(w.x - from.x, w.z - from.z) > 12) return w
        return { slot: w.slot, area: w.area, x: mix(from.x, w.x, k), z: mix(from.z, w.z, k), facing: turn(from.facing, w.facing, Math.min(1, k)), speed: mix(from.speed, w.speed, Math.min(1, k)) }
      })
      return { ms, taxis: vehicles(a.taxis, b.taxis, k, lengths[0]), cars: vehicles(a.cars, b.cars, k, lengths[1]), walkers }
    },
  }
}
export type Motion = ReturnType<typeof createMotion>
