/**
 * Lines spoken out loud, in voices made with ElevenLabs. They are made ahead of time by `npm run city:voices`, so the
 * game itself never talks to ElevenLabs. A line with no voice is only read on the screen.
 */

/** Which of the three voices tried is the gaatjie: 'a', 'b' or 'c'. Run `npm run city:voices` after changing it. */
export const GAATJIE: 'a' | 'b' | 'c' = 'a'

export type Line = { /** The words, exactly as the game shows them. */ says: string; /** Whose voice it is, so a line never comes out of the wrong person. */ shape: 'man' | 'woman' }
const lines = <T extends Record<string, Line>>(all: T) => all as Record<keyof T, Line>
/** Each is `public/voices/<name>.mp3`. */
export const VOICES = lines({
  kaap: { says: 'Kaap! Kaap! Kaap toe!', shape: 'man' },
  kaaptoe: { says: 'Kaap toe! Kaap toe!', shape: 'man' },
  aweh: { says: 'Aweh, wake up my bru! This is a road!', shape: 'man' },
  darling: { says: 'Hello my darling, come look! Special price today!', shape: 'woman' },
  komkyk: { says: 'Kom kyk, my skat! Lekker goedkoop vandag!', shape: 'woman' },
  molo: { says: 'Molo sisi! Two for a hundred, come see!', shape: 'man' },
  coming: { says: 'Coming right up, my darling.', shape: 'woman' },
  sharp: { says: 'Sharp, I’ll take it.', shape: 'woman' },
  wrap: { says: 'Sharp, I’ll take it. Can you wrap it for me?', shape: 'woman' },
  lekker: { says: 'Aweh, hoe gaan dit, my bru? Lekker, man, lekker!', shape: 'man' },
})
export type VoiceName = keyof typeof VOICES
export const isVoice = (name: string): name is VoiceName => name in VOICES

/** The voice for words on the screen, if they were recorded for someone of this shape. Quotation marks and what follows them don't count. */
export function voiceFor(text: string, shape?: Line['shape']): VoiceName | null {
  const words = /^“([^”]*)”/.exec(text)?.[1] ?? text
  return (Object.keys(VOICES) as VoiceName[]).find((n) => VOICES[n].says === words && (!shape || VOICES[n].shape === shape)) ?? null
}
/** What sellers call out to people walking past, for a man or a woman. */
export const CALLS: Record<Line['shape'], VoiceName[]> = { man: ['molo'], woman: ['darling', 'komkyk'] }
