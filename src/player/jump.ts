/** Jumping: bending the knees, leaving the ground, and landing. Nothing here draws, so it can be tested. */

/** Metres a second upwards at take-off, and the pull of the earth. Together about 60 cm and two thirds of a second. */
const UP = 3.45, PULL = 9.81
/** Seconds into the recording of a jump when the feet leave the ground, when they come back, and when it is over. */
export const LEAVES = 0.58, LANDS = 1.46, OVER = 2.42
/** Seconds spent bending the knees before a jump on the spot, and at a run, where one step is enough. */
const BEND = 0.17, STRIDE = 0.05
/** Seconds to stand up again after landing, on the spot and at a run. */
const RISE = 0.5, RUNS = 0.16
/** How deep in water someone can still jump. */
const DEEP = 0.45
/** Metres a second above which they jump from a stride. */
const FAST = 2.4

type Stage = '' | 'bend' | 'air' | 'land'
export type Jump = { stage: Stage; t: number; /** Metres the feet are off the ground, and metres a second upwards. */ up: number; vy: number; /** Taken from a run. */ run: boolean; /** Asked for since the last picture. */ asked: boolean }
export const newJump = (): Jump => ({ stage: '', t: 0, up: 0, vy: 0, run: false, asked: false })
export const jump = newJump()

/** Walking off the edge of something `drop` metres high. */
export const fallOff = (j: Jump, drop: number, speed: number) => { Object.assign(j, { stage: 'air', t: 0, up: drop, vy: 0, run: speed > FAST }) }

export const stop = (j: Jump) => { Object.assign(j, newJump()) }

/**
 * Moves a jump on. `able` is whether they may start one, and `rise` how much higher the ground under them is than a moment ago.
 * Says how hard they landed in metres a second, or 0.
 */
export function leap(j: Jump, dt: number, { able, speed, deep, rise }: { able: boolean; speed: number; deep: number; rise: number }): number {
  if (j.asked) { j.asked = false; if (able && deep < DEEP && (!j.stage || (j.stage === 'land' && j.t > 0.12))) Object.assign(j, { stage: 'bend', t: 0, run: speed > FAST }) }
  if (!j.stage) return 0
  j.t += dt
  if (j.stage === 'bend' && j.t >= (j.run ? STRIDE : BEND)) Object.assign(j, { stage: 'air', t: 0, up: 0, vy: UP * (1 - 0.7 * Math.min(1, deep / DEEP)) })
  else if (j.stage === 'air') {
    j.up += j.vy * dt - (PULL * dt * dt) / 2 - rise
    j.vy -= PULL * dt
    // Stepping onto something on the way up ends it too, or a bench would be a springboard.
    if (j.up <= 0 && (j.vy < 0 || rise > 0.05)) { const hard = Math.max(0.1, -j.vy); Object.assign(j, { stage: 'land', t: 0, up: 0, vy: 0 }); return hard }
    j.up = Math.max(0, j.up)
  } else if (j.stage === 'land' && j.t >= (j.run ? RUNS : RISE)) j.stage = ''
  return 0
}

const ease = (k: number) => { const v = Math.min(1, Math.max(0, k)); return v * v * (3 - 2 * v) }
/** Where in the recording they are, and how much of it shows. A running jump keeps the legs of the run. */
export function shown(j: Jump) {
  const bend = Math.min(1, j.t / (j.run ? STRIDE : BEND))
  if (j.stage === 'bend') return { at: j.run ? LEAVES - 0.1 * (1 - bend) : 0.12 + (LEAVES - 0.12) * bend, much: ease(bend * 1.6) }
  // By how fast they rise or fall, so the legs are ready whenever the ground comes.
  if (j.stage === 'air') return { at: LEAVES + (LANDS - LEAVES) * Math.min(1, Math.max(0, (UP - j.vy) / (2 * UP))), much: 1 }
  const k = Math.min(1, j.t / (j.run ? RUNS : RISE))
  return { at: LANDS + (OVER - LANDS) * 0.75 * k, much: 1 - ease((k - 0.35) / 0.65) }
}
/** The nearest point of the stride with one leg out in front and the other behind, for a running jump to hold on to. */
export function split(phase: number) {
  const half = Math.PI, at = 0.9 * half
  return at + Math.round((phase + 0.25 * half - at) / half) * half
}
