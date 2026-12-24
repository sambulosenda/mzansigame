/**
 * Cuts the recordings the game plays from the originals on Wikimedia Commons, one small mp3 for each take.
 * Run with `npm run city:sound`. Needs ffmpeg. Each cut is made as loud as the sound made in code that it replaces, so
 * the mix in `Sound.tsx` holds for both.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { RECORDINGS, SPARE } from '../src/sound/recordings'
import type { Recording, Take } from '../src/sound/recordings'
import { RATE, SOUNDS } from '../src/sound/synth'
import type { SoundName } from '../src/sound/synth'

const RAW = 'data/raw/sound', OUT = 'public/sound', HZ = 32000
/** Ears hear little below 60 Hz and most around 3 kHz, so loudness is measured through this. */
const EAR = 'highpass=f=60,highshelf=f=1700:g=4'
const wait = (seconds: number) => new Promise((r) => setTimeout(r, seconds * 1000))
const ffmpeg = (args: string[], input?: Buffer) => execFileSync('ffmpeg', ['-v', 'error', '-nostdin', ...args], { input, maxBuffer: 1 << 29 })

/** The mp3 copy that Commons plays to listeners. It asks tools to leave the original files alone. */
function copy(file: string) {
  const name = file.replaceAll(' ', '_'), hash = createHash('md5').update(name).digest('hex'), at = `${hash[0]}/${hash.slice(0, 2)}/${encodeURIComponent(name)}`
  return `https://upload.wikimedia.org/wikipedia/commons/${name.endsWith('.mp3') ? at : `transcoded/${at}/${encodeURIComponent(name)}.mp3`}`
}

/** Commons asks for one request at a time, and says how long to wait when it is busy. */
async function original(take: Take) {
  const file = decodeURIComponent(take.page.split('File:')[1]).replaceAll('_', ' '), path = `${RAW}/${file.replaceAll('/', '-')}`
  for (let tries = 1; !existsSync(path); tries++) {
    const res = await fetch(copy(file), { headers: { 'User-Agent': 'MzansiGameSoundFetch/1.0 (https://github.com/sambulosenda/mzansigame)' } })
    if (res.ok) writeFileSync(path, Buffer.from(await res.arrayBuffer()))
    else if (tries > 12 || res.status !== 429) throw new Error(`${file}: ${res.status}`)
    await wait(res.ok ? 15 : Math.max(5, Number(res.headers.get('retry-after')) || 0) + tries * 2)
  }
  return path
}

/** Loudness as ears take it in: the average of the 0.4 second blocks that aren't near silence. */
function loudness(args: string[], input?: Buffer) {
  const raw = ffmpeg([...args, '-af', EAR, '-ac', '1', '-ar', String(HZ), '-f', 'f32le', '-'], input)
  const w = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + (raw.length & ~3))), size = Math.min(w.length, Math.round(HZ * 0.4)), blocks: number[] = []
  for (let i = 0; i + size <= w.length; i += size >> 1) { let sum = 0; for (let k = i; k < i + size; k++) sum += w[k] * w[k]; blocks.push(sum / size) }
  const loud = blocks.filter((b) => b > Math.max(...blocks) / 100)
  return Math.sqrt(loud.reduce((a, b) => a + b, 0) / loud.length)
}

function cut(name: SoundName, { loop, wide }: Recording, take: Take, from: string) {
  const spare = loop ? SPARE : 0, start = take.from - spare, long = take.to - take.from + 2 * spare
  const part = ['-ss', String(start), '-t', String(long), '-i', from], made = SOUNDS[name]()
  const target = loudness(['-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', 'pipe:0'], Buffer.from(made.buffer))
  const clean = `highpass=f=${take.low ?? 40}`, gain = target / loudness([...part, '-af', clean])
  const fades = loop ? '' : `,afade=t=in:d=0.005,afade=t=out:st=${(long - Math.min(0.15, long / 4)).toFixed(3)}:d=${Math.min(0.15, long / 4).toFixed(3)}`
  ffmpeg(['-y', ...part, '-map', '0:a:0', '-map_metadata', '-1', '-af', `${clean},volume=${gain.toFixed(4)},alimiter=limit=0.75:level=0${fades}`, '-ac', wide ? '2' : '1', '-ar', String(HZ), '-c:a', 'libmp3lame', '-b:a', wide ? '80k' : loop ? '56k' : '64k', `${OUT}/${take.file}.mp3`])
  console.log(name.padEnd(9), take.file.padEnd(14), `${long.toFixed(1)} s`, `x${gain.toFixed(2)}`, `${(statSync(`${OUT}/${take.file}.mp3`).size / 1024).toFixed(0)} KB`)
}

mkdirSync(RAW, { recursive: true })
mkdirSync(OUT, { recursive: true })
const wanted = new Set<string>()
for (const [name, r] of Object.entries(RECORDINGS) as [SoundName, Recording][]) for (const take of r.takes) { cut(name, r, take, await original(take)); wanted.add(`${take.file}.mp3`) }
for (const f of readdirSync(OUT)) if (!wanted.has(f)) rmSync(`${OUT}/${f}`)
console.log('recordings', (readdirSync(OUT).reduce((sum, f) => sum + readFileSync(`${OUT}/${f}`).length, 0) / 1048576).toFixed(2), 'MB')
