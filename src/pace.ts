/**
 * How sharply the game is drawn, and how much of the high-quality look is on, so that it keeps moving on slower computers and phones.
 * Kept apart from the 3D scene so it can be tested.
 */

/** Most dots drawn to start with. A big sharp screen has far more, and every one costs the graphics card the same. */
const DOTS = { phone: Infinity, plain: 5e6, fine: 2.6e6 }
/** Dots to each point: the most anyone gets, and the fewest. */
const MOST = { phone: 1.5, computer: 2 }, LEAST = 0.75
/** Below this the picture looks soft beside the screen's own text, so the costliest extras go first. */
const SOFT = 1.15

export type Screen = { wide: number; high: number; /** Dots to each point on this screen. */ dots: number; phone: boolean }
/** What is asked of the graphics card. `tier` is how much of the high-quality look is on, see src/fine/tier.ts. */
export type Load = { sharp: number; tier: number; fine: boolean }

const round = (v: number) => Math.round(v * 100) / 100
/** How sharp to start: as sharp as the screen, unless that is more dots than most graphics cards manage. */
export function sharpest({ wide, high, dots, phone }: Screen, fine: boolean) {
  const most = Math.min(Math.max(1, dots), phone ? MOST.phone : MOST.computer), room = Math.sqrt((phone ? DOTS.phone : fine ? DOTS.fine : DOTS.plain) / Math.max(1, wide * high))
  return round(Math.max(1, Math.min(most, room)))
}

/** How much of the high-quality look this computer manages: 3 is all of it, 1 leaves out the lit air, the grass blades and reflections of what is on screen. */
export const tier = { level: 3 }

/** Milliseconds a picture may take: just under fifty a second on a computer, and thirty-five on a phone. */
export const GOAL = { computer: 21, phone: 28 }
/** Only a computer slower than this, with everything else given up, loses the high-quality look itself. */
const BAD = 30
/** The next thing to give up when pictures take `ms` each, or nothing if there is nothing left. */
export function ease(now: Load, ms: number, goal = GOAL.computer): Load | null {
  // The time goes mostly by the number of dots, so aim a little past the right sharpness in one go, but never by more than a third.
  const to = (least: number) => round(Math.max(least, now.sharp * Math.min(0.9, Math.max(0.7, Math.sqrt((goal * 0.9) / ms)))))
  if (now.fine) {
    if (now.sharp > SOFT) return { ...now, sharp: to(SOFT) }
    if (now.tier > 1) return { ...now, tier: 1 }
    if (now.sharp > 0.9) return { ...now, sharp: to(0.9) }
    return ms > BAD ? { sharp: 1, tier: 1, fine: false } : null
  }
  return now.sharp > LEAST ? { ...now, sharp: to(LEAST) } : null
}

/** Milliseconds that are judged together, how many slow stretches in a row it takes, and how long to leave things alone when nothing helped. */
const SPAN = 1000, SLOW = 2, REST = 300_000
/** A gap this long is another tab in front, or a place being put up. */
const GAP = 1000

/** What a picture usually takes, leaving out the slowest tenth: a short stutter says nothing about the graphics card. */
function usual(times: number[]) {
  const kept = times.sort((a, b) => a - b).slice(0, Math.max(1, Math.floor(times.length * 0.9)))
  return kept.reduce((a, b) => a + b, 0) / kept.length
}

/** Watches how long pictures take and says when to change something. */
export function createPace(first: Load, goal = GOAL.computer) {
  let now = first, times: number[] = [], sum = 0, slow = 0, skip = 2, rest = 0
  /** Where things stood when giving something up last helped, how long pictures took then, and how many times it hasn't helped since. */
  let last: { load: Load; ms: number; vain: number } | null = null
  const clear = () => { times = []; sum = 0 }
  return {
    get now() { return now },
    /** Starts afresh, after arriving somewhere or when the player picks a look. */
    begin(load: Load) { now = load; slow = 0; skip = 2; rest = 0; last = null; clear() },
    /** Takes the time since the last picture. Returns what to change to, if anything. */
    add(ms: number): Load | null {
      if (ms > GAP) { clear(); return null }
      times.push(ms); sum += ms
      if (sum < SPAN) return null
      const took = usual(times), all = sum
      clear()
      if (skip > 0) { skip--; return null }
      if (rest > 0) { rest -= all; return null }
      slow = took > goal ? slow + 1 : 0
      if (last && took < last.ms * 0.95) last = null
      if (slow < SLOW) return null
      // Drawing far less twice over changed nothing: the screen or a battery saver sets the speed, so take back what was given up.
      if (last && ++last.vain >= 2) { const { load } = last; rest = REST; slow = 0; last = null; return (now = load) }
      const next = ease(now, took, goal)
      if (!next) return null
      last ??= { load: now, ms: took, vain: 0 }
      // If it is still slow after this there is no need to wait as long again.
      slow = SLOW - 1; skip = 1
      return (now = next)
    },
  }
}

const KEY = 'long-street-pace', WEEK = 7 * 24 * 3600_000
/** What this browser managed last time, so a slow computer isn't slow again at the start of every visit. Forgotten after a week, or on another size of screen. */
export function recall({ wide, high }: Screen): Load | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (!v || Date.now() - v.when > WEEK || Math.abs(v.points / (wide * high) - 1) > 0.2 || !(v.sharp >= LEAST && v.sharp <= MOST.computer)) return null
    return { sharp: v.sharp, tier: v.tier === 1 ? 1 : 3, fine: v.fine === true }
  } catch { return null }
}
export function remember({ wide, high }: Screen, load: Load | null) {
  try { if (load) localStorage.setItem(KEY, JSON.stringify({ ...load, points: wide * high, when: Date.now() })); else localStorage.removeItem(KEY) } catch { /* It is found out again next time. */ }
}
