/** Plays the sounds through the browser. Browsers stay silent until the first tap, so everything here waits for one. */
import { RATE, SOUNDS } from './synth'
import type { SoundName } from './synth'

const KEY = 'long-street-sound'
const remembered = () => { try { return localStorage.getItem(KEY) !== 'off' } catch { return true } }

type Desk = { ctx: AudioContext; master: GainNode; /** Everything outdoors goes through here, so walls can muffle it. */ street: BiquadFilterNode; outside: GainNode }
let desk: Desk | null = null
let on = remembered()
const made = new Map<SoundName, Float32Array<ArrayBuffer>>(), loaded = new Map<SoundName, AudioBuffer>()

export const soundOn = () => on
export function setSound(next: boolean) {
  on = next
  try { localStorage.setItem(KEY, on ? 'on' : 'off') } catch { /* The choice lasts until the page closes. */ }
  if (on) wake()
  desk?.master.gain.setTargetAtTime(on ? 0.9 : 0, desk.ctx.currentTime, 0.05)
  // Stop the work as well as the noise, once it has faded.
  if (!on) setTimeout(() => { if (!on) void desk?.ctx.suspend().catch(() => {}) }, 400)
}

function open(): Desk | null {
  if (!('AudioContext' in window)) return null
  const ctx = new AudioContext(), master = ctx.createGain(), limit = ctx.createDynamicsCompressor(), street = ctx.createBiquadFilter(), outside = ctx.createGain()
  limit.threshold.value = -10
  limit.ratio.value = 8
  street.type = 'lowpass'
  street.frequency.value = 20000
  street.connect(outside).connect(master).connect(limit).connect(ctx.destination)
  master.gain.value = 0.9
  return { ctx, master, street, outside }
}

/** Starts or restarts sound. Only works inside a tap or key press. */
export function wake() {
  if (!on || document.hidden) return
  desk ??= open()
  if (desk && desk.ctx.state !== 'running') void desk.ctx.resume().catch(() => {})
}
for (const type of ['pointerup', 'keydown', 'touchend']) addEventListener(type, wake, { passive: true })
document.addEventListener('visibilitychange', () => { if (document.hidden) void desk?.ctx.suspend().catch(() => {}); else wake() })

/** The running desk, or null while the browser is still silent. */
export const running = () => (on && desk?.ctx.state === 'running' ? desk : null)

/** Works out one more sound, so the work is spread out while the player reads the start screen. False when all are ready. */
export function prepare() {
  const next = (Object.keys(SOUNDS) as SoundName[]).find((n) => !made.has(n))
  if (next) made.set(next, SOUNDS[next]())
  return !!next
}
export const isReady = (name: SoundName) => made.has(name)
function buffer(ctx: AudioContext, name: SoundName) {
  let b = loaded.get(name)
  if (!b) {
    const w = made.get(name)!
    b = ctx.createBuffer(1, w.length, RATE)
    b.copyToChannel(w, 0)
    loaded.set(name, b)
  }
  return b
}

export type At = { x: number; y: number; z: number }
type Play = { gain?: number; rate?: number; at?: At; /** Metres at which it is at full loudness. */ near?: number; /** Falls off faster above 1. */ fade?: number; indoors?: boolean; muffle?: number; loop?: boolean }
export type Voice = { gain: (v: number, over?: number) => void; rate: (v: number) => void; move: (at: At) => void; stop: () => void }

export function play(name: SoundName, { gain = 1, rate = 1, at, near = 6, fade = 1.4, indoors = false, muffle = 0, loop = false }: Play = {}): Voice | null {
  const d = running()
  if (!d || !made.has(name)) return null
  const { ctx } = d, source = ctx.createBufferSource(), volume = ctx.createGain()
  source.buffer = buffer(ctx, name)
  source.loop = loop
  source.playbackRate.value = rate
  volume.gain.value = gain
  // Loops start part way in, so two of the same never line up.
  source.start(0, loop ? Math.random() * source.buffer.duration : 0)
  const out = indoors ? d.master : d.street
  let last: AudioNode = source.connect(volume)
  if (muffle) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = muffle; last = last.connect(f) }
  let pan: PannerNode | null = null
  const move = (p: At) => {
    if (!pan) return
    if (pan.positionX) { pan.positionX.value = p.x; pan.positionY.value = p.y; pan.positionZ.value = p.z }
    else pan.setPosition(p.x, p.y, p.z)
  }
  if (at) {
    pan = new PannerNode(ctx, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: near, rolloffFactor: fade, maxDistance: 2000 })
    move(at)
    last = last.connect(pan)
  }
  last.connect(out)
  const stop = () => { try { source.stop() } catch { /* Already over. */ } last.disconnect() }
  if (!loop) source.onended = () => last.disconnect()
  return { gain: (v, over = 0.15) => volume.gain.setTargetAtTime(v, ctx.currentTime, over), rate: (v) => source.playbackRate.setTargetAtTime(v, ctx.currentTime, 0.12), move, stop }
}

/** Puts the listener's ears at a point, facing `yaw`. */
export function listen(d: Desk, { x, y, z }: At, yaw: number) {
  const l = d.ctx.listener, fx = Math.sin(yaw), fz = -Math.cos(yaw)
  if (l.positionX) {
    l.positionX.value = x; l.positionY.value = y; l.positionZ.value = z
    l.forwardX.value = fx; l.forwardY.value = 0; l.forwardZ.value = fz
  } else { l.setPosition(x, y, z); l.setOrientation(fx, 0, fz, 0, 1, 0) }
}
/** How much of the street gets through: 1 outside, less in a taxi or a room. */
export function muffle(d: Desk, open: number) {
  d.street.frequency.setTargetAtTime(open > 0.95 ? 20000 : 300 + 2600 * open, d.ctx.currentTime, 0.2)
  d.outside.gain.setTargetAtTime(open, d.ctx.currentTime, 0.2)
}
