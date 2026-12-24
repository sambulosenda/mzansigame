/**
 * Real recordings that take the place of sounds made in code. `npm run city:sound` cuts them from the originals into
 * `public/sound`. A name with no recording here, or one that fails to download, plays the version in `synth.ts`.
 */
import type { SoundName } from './synth'

/** Only licences that allow a public game and a public repository. No "non-commercial" ones. */
export type Licence = 'CC0' | 'Public domain' | 'CC BY 3.0' | 'CC BY 4.0'
export const LICENCES: Record<Licence, string> = {
  CC0: 'https://creativecommons.org/publicdomain/zero/1.0/', 'Public domain': '',
  'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0/', 'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
}
export type Take = {
  /** Its name in `public/sound`, without the ending. */
  file: string
  /** Where the original can be found, and who made it. */
  page: string; title: string; by: string; licence: Licence
  /** Seconds in the original at which it starts and ends. */
  from: number; to: number
  /** Takes out rumble below this pitch, in Hz. */
  low?: number
}
/** Several takes of one sound are picked from at random. `loop` is how many seconds the end blends into the start. */
export type Recording = { loop?: number; /** Keeps left and right apart, for sounds that are all around rather than at a spot. */ wide?: boolean; takes: Take[] }

const COMMONS = 'https://commons.wikimedia.org/wiki/File:'

const BEETLE = { page: `${COMMONS}WWS_VolkswagenBeetle8211horn.ogg`, title: 'Volkswagen Beetle horn', by: 'Work With Sounds / Technical Museum of Slovenia', licence: 'CC BY 4.0' } as const

export const RECORDINGS: Partial<Record<SoundName, Recording>> = {
  // Waves on a stony shore, dragging the pebbles back, much like the rocks below the promenade.
  surf: { loop: 2.5, takes: [{ file: 'surf', page: `${COMMONS}Oceanwavescrushing.ogg`, title: 'Ocean waves crushing', by: 'Luftrum', licence: 'CC BY 3.0', from: 77, to: 109 }] },
  hum: { loop: 2, wide: true, takes: [{ file: 'traffic', page: `${COMMONS}Trafico_(largo)(1).wav`, title: 'Tráfico', by: 'MiguelGHdz', licence: 'CC0', from: 6.2, to: 31 }] },
  wind: { loop: 2, wide: true, takes: [{ file: 'wind', page: `${COMMONS}Joseph_SARDIN_-_Vent.ogg`, title: 'Vent (wind)', by: 'Joseph Sardin, BigSoundBank.com', licence: 'CC0', from: 2, to: 20 }] },
  coins: { takes: [[0.38, 1.24], [2.3, 3.0]].map(([from, to], i) => ({ file: `coins${i}`, page: `${COMMONS}Shaking_coins_in_palm.ogg`, title: 'Shaking coins in palm', by: 'ezwa', licence: 'Public domain', low: 300, from, to })) },
  // A festival in Germany, with so many people talking at once that single words shouldn't stand out.
  chatter: { loop: 2, takes: [{ file: 'crowd', page: `${COMMONS}Festival_concert_people_crowd.ogg`, title: 'Festival concert people crowd', by: 'stephan', licence: 'Public domain', from: 5, to: 29 }] },
  // An old Beetle's hooter: single taps to call for passengers, a tap and a long press when someone is in the way.
  toot: { takes: [[2.62, 2.98], [4.4, 4.8], [8.22, 8.62]].map(([from, to], i) => ({ ...BEETLE, file: `toot${i}`, from, to })) },
  hoot: { takes: [[4.4, 6.35], [6.48, 7.95], [10.55, 12.05]].map(([from, to], i) => ({ ...BEETLE, file: `hoot${i}`, from, to })) },
  // The European cousin of Cape Town's kelp gull, which nobody has shared a free recording of.
  gull: { takes: [[4.5, 7.8], [7.95, 10.6]].map(([from, to], i) => ({ file: `gull${i}`, page: `${COMMONS}XC707075_-_European_Herring_Gull_-_Larus_argentatus.mp3`, title: 'European Herring Gull', by: 'Sonothèque ADVL', licence: 'CC0', low: 900, from, to })) },
  hadeda: { takes: [[1.9, 5.75], [8.2, 12.3]].map(([from, to], i) => ({ file: `hadeda${i}`, page: `${COMMONS}Hadada_Ibis_(Bostrychia_hagedash)_(022A-WA03044X0019-0013M0).ogg`, title: 'Hadada Ibis', by: 'A.R. Gregory / The British Library Board', licence: 'CC BY 4.0', low: 500, from, to })) },
  // A small petrol van standing still. Played faster as the taxi speeds up.
  engine: { loop: 1, takes: [{ file: 'van', page: `${COMMONS}Citroën_Berlingo_1.4i_(LPG_conversion)_-_engine_and_exhaust_sound_(YouTube_RDTHLR9kQuY).opus`, title: 'Citroën Berlingo engine', by: 'wuudu', licence: 'CC BY 3.0', from: 8, to: 17 }] },
  steam: { loop: 1, takes: [{ file: 'espresso', page: `${COMMONS}Espresso_machine.ogg`, title: 'Espresso machine', by: 'hugh', licence: 'Public domain', from: 5.9, to: 14.2 }] },
  diners: { loop: 1.5, wide: true, takes: [{ file: 'diners', page: `${COMMONS}Restaurant_ambience.ogg`, title: 'Restaurant ambience', by: 'stephan', licence: 'Public domain', from: 31, to: 53 }] },
}

/** One line for each original, however many takes came from it. */
export const CREDITS = [...new Map(Object.values(RECORDINGS).flatMap((r) => r.takes).map((t) => [t.page, t])).values()]

/** An mp3 has a little silence added at each end, so loops are cut this much longer on both sides and trimmed here. */
export const SPARE = 0.12

/** Trims a decoded loop and blends its end into its start, so that it repeats without a click. */
export function seamless(w: Float32Array<ArrayBuffer>, rate: number, blend: number): Float32Array<ArrayBuffer> {
  const cut = Math.round(SPARE * rate), whole = w.slice(cut, w.length - cut), n = Math.min(Math.round(blend * rate), whole.length >> 1)
  const out = whole.slice(0, whole.length - n)
  for (let i = 0; i < n; i++) { const k = i / n; out[i] = whole[i] * Math.sqrt(k) + whole[out.length + i] * Math.sqrt(1 - k) }
  return out
}
