/**
 * Cuts the spoken lines the game plays from the originals in `pipeline/voices`, all equally loud. An original that isn't
 * there is made with ElevenLabs first, which spends credits and needs ELEVENLABS_API_KEY. Never commit the key.
 * Run with `npm run city:voices`. Needs ffmpeg.
 */
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { GAATJIE, VOICES } from '../src/sound/voices'
import type { VoiceName } from '../src/sound/voices'
import { HZ, ffmpeg, loudness } from './loudness'

const FROM = 'pipeline/voices', OUT = 'public/voices', LOUD = 0.14

/** Voices from the ElevenLabs library. Words in square brackets say how to speak, and aren't spoken. */
const KAAP = '[shouting] Kaap! Kaap! Kaap toe!'
const ORIGINALS: Record<string, { voice: string; text: string; language: 'en' | 'af' }> = {
  'gaatjie-a': { voice: 'ec0Fx65Vil8JBr4VRwe6', text: KAAP, language: 'en' },
  'gaatjie-b': { voice: 'jfLeFmLoH5V4th81km3O', text: KAAP, language: 'en' },
  'gaatjie-c': { voice: 'vfHjAzBDDjup1YnV36Y1', text: KAAP, language: 'en' },
  driver: { voice: 'u9JMHD7JqMJ7AOtFgcLs', text: '[shouting] Aweh, wake up my bru! This is a road!', language: 'en' },
  darling: { voice: '5UkNoRUDhqQOOzSLmd8W', text: '[calling out] Hello my darling, come look! Special price today!', language: 'en' },
  molo: { voice: 'jfLeFmLoH5V4th81km3O', text: '[calling out] Molo sisi! Two for a hundred, come see!', language: 'en' },
  komkyk: { voice: '9wGsRxxIoCNiTQ2Qm0P2', text: '[calling out] Kom kyk, my skat! Lekker goedkoop vandag!', language: 'af' },
  coming: { voice: 'M4LD0oQR3qzTWe6AcPso', text: '[warmly] Coming right up, my darling.', language: 'en' },
  sharp: { voice: 'r8XTDZCx9nnTPYmkFIeg', text: "Sharp, I'll take it. Can you wrap it for me?", language: 'en' },
  lekker: { voice: 'wYRWpu4LwRgqnXnLyMji', text: '[laughs] Aweh, hoe gaan dit, my bru? Lekker, man, lekker!', language: 'af' },
}
/** Where “Kaap toe!” starts in each gaatjie's call. */
const TOE = { a: 1.53, b: 1.52, c: 1.52 }
/** The parts of an original that make up a line, in seconds. All of it, unless given. */
const LINES: Record<VoiceName, { of: string; parts?: [number, number][] }> = {
  kaap: { of: `gaatjie-${GAATJIE}` }, kaaptoe: { of: `gaatjie-${GAATJIE}`, parts: [[TOE[GAATJIE], 2.6], [TOE[GAATJIE], 2.6]] },
  aweh: { of: 'driver' }, darling: { of: 'darling' }, molo: { of: 'molo' }, komkyk: { of: 'komkyk' }, coming: { of: 'coming' },
  sharp: { of: 'sharp', parts: [[0, 1.6]] }, wrap: { of: 'sharp' }, lekker: { of: 'lekker' },
}

async function original(name: string) {
  const path = `${FROM}/${name}.mp3`, { voice, text, language } = ORIGINALS[name]
  if (existsSync(path)) return path
  const key = process.env.ELEVENLABS_API_KEY
  if (!key) throw new Error(`${path} is missing. Set ELEVENLABS_API_KEY to make it.`)
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
    method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json' },
    body: JSON.stringify({ text, model_id: 'eleven_v4_turbo', language_code: language, voice_settings: { stability: 0.35, similarity_boost: 0.8 } }),
  })
  if (!res.ok) throw new Error(`${name}: ${res.status} ${await res.text()}`)
  writeFileSync(path, Buffer.from(await res.arrayBuffer()))
  return path
}

mkdirSync(OUT, { recursive: true })
for (const name of Object.keys(VOICES) as VoiceName[]) {
  const { of, parts = [[0, 30]] } = LINES[name], from = await original(of), out = `${OUT}/${name}.mp3`
  const cuts = parts.map(([a, b], i) => `[0:a]atrim=${a}:${b},asetpts=PTS-STARTPTS,highpass=f=80,afade=t=in:d=0.01[p${i}]`).join(';')
  // Quiet at either end is dropped, so a voice starts when its words do.
  const trim = 'silenceremove=start_periods=1:start_threshold=-45dB', ends = `${trim},areverse,${trim},afade=t=in:d=0.03,areverse`
  const gain = LOUD / loudness(['-i', from])
  ffmpeg(['-y', '-i', from, '-filter_complex', `${cuts};${parts.map((_, i) => `[p${i}]`).join('')}concat=n=${parts.length}:v=0:a=1,${ends},volume=${gain.toFixed(4)},alimiter=limit=0.8:level=0[o]`, '-map', '[o]', '-map_metadata', '-1', '-ac', '1', '-ar', String(HZ), '-c:a', 'libmp3lame', '-b:a', '56k', out])
  console.log(name.padEnd(9), `${(statSync(out).size / 1024).toFixed(0)} KB`)
}
for (const f of readdirSync(OUT)) if (!(f.replace('.mp3', '') in VOICES)) rmSync(`${OUT}/${f}`)
