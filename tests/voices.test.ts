import { readdirSync, statSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import { SHOUTS } from '../src/player/road'
import { CALLS, VOICES, voiceFor } from '../src/sound/voices'
import type { VoiceName } from '../src/sound/voices'

// The store listens to the page, which isn't here.
for (const name of ['window', 'document']) vi.stubGlobal(name, { addEventListener() {} })
vi.stubGlobal('addEventListener', () => {})
const { haggleText, shoutFor } = await import('../src/life/store')

const names = Object.keys(VOICES) as VoiceName[]
it('has a small file for every line and no strays', () => {
  expect(readdirSync('public/voices').sort()).toEqual(names.map((n) => `${n}.mp3`).sort())
  expect(names.reduce((sum, n) => sum + statSync(`public/voices/${n}.mp3`).size, 0) / 1024).toBeLessThan(300)
})
it('says the words that are on the screen', () => {
  expect([0, 1, 2].map((calls) => voiceFor(shoutFor(calls), 'man'))).toEqual(['kaap', 'kaaptoe', null])
  expect(SHOUTS.miss.map((s) => voiceFor(`“${s}”`)).filter(Boolean)).toEqual(['aweh'])
  expect([0, 1, 2].map((served) => voiceFor(haggleText({ sold: 100 }, 0, served), 'woman'))).toEqual(['sharp', null, 'wrap'])
  expect(voiceFor('You got off at Church Street.')).toBeNull()
})
it('never gives a man a woman’s voice, or the other way round', () => {
  expect(voiceFor(shoutFor(0), 'woman')).toBeNull()
  expect(voiceFor(haggleText({ sold: 100 }, 0, 0), 'man')).toBeNull()
  for (const shape of ['man', 'woman'] as const) for (const n of CALLS[shape]) expect(VOICES[n].shape).toBe(shape)
})
