/** Measuring how loud a sound is, for `sound.ts` and `voices.ts`. Needs ffmpeg. */
import { execFileSync } from 'node:child_process'

export const HZ = 32000
/** Ears hear little below 60 Hz and most around 3 kHz, so loudness is measured through this. */
const EAR = 'highpass=f=60,highshelf=f=1700:g=4'
export const ffmpeg = (args: string[], input?: Buffer) => execFileSync('ffmpeg', ['-v', 'error', '-nostdin', ...args], { input, maxBuffer: 1 << 29 })

/** Loudness as ears take it in: the average of the 0.4 second blocks that aren't near silence. */
export function loudness(args: string[], input?: Buffer) {
  const raw = ffmpeg([...args, '-af', EAR, '-ac', '1', '-ar', String(HZ), '-f', 'f32le', '-'], input)
  const w = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + (raw.length & ~3))), size = Math.min(w.length, Math.round(HZ * 0.4)), blocks: number[] = []
  for (let i = 0; i + size <= w.length; i += size >> 1) { let sum = 0; for (let k = i; k < i + size; k++) sum += w[k] * w[k]; blocks.push(sum / size) }
  const loud = blocks.filter((b) => b > Math.max(...blocks) / 100)
  return Math.sqrt(loud.reduce((a, b) => a + b, 0) / loud.length)
}
