import { existsSync, readdirSync, statSync } from 'node:fs'
import { expect, it } from 'vitest'
import { CREDITS, LICENCES, RECORDINGS, SPARE, seamless } from '../src/sound/recordings'

const takes = Object.values(RECORDINGS).flatMap((r) => r.takes), size = (file: string) => statSync(`public/sound/${file}.mp3`).size / 1024
it('has a file for every take and no strays', () => {
  for (const t of takes) expect(existsSync(`public/sound/${t.file}.mp3`), t.file).toBe(true)
  expect(readdirSync('public/sound').sort()).toEqual([...new Set(takes.map((t) => `${t.file}.mp3`))].sort())
})
it('credits every original, under a licence that allows a public game', () => {
  for (const t of takes) {
    expect(Object.keys(LICENCES), t.file).toContain(t.licence)
    expect(t.by && t.title && t.page.startsWith('https://commons.wikimedia.org/wiki/File:'), t.file).toBeTruthy()
    expect(CREDITS.some((c) => c.page === t.page), t.file).toBe(true)
  }
})
it('stays small enough for phones', () => {
  const all = takes.reduce((sum, t) => sum + size(t.file), 0)
  // The first download is 7.4 MB and may be 10.
  expect(all).toBeLessThan(2048)
})
it('repeats a recorded loop without a click', () => {
  const rate = 8000, w = new Float32Array(rate * 6).map((_, i) => Math.sin(i / 9) * 0.5 + Math.sin(i / 31) * 0.3)
  const out = seamless(w, rate, 1), biggest = (a: Float32Array) => a.reduce((m, v, i) => (i ? Math.max(m, Math.abs(v - a[i - 1])) : 0), 0)
  expect(out.length).toBe(rate * 6 - 2 * Math.round(SPARE * rate) - rate)
  expect(Math.abs(out[0] - out[out.length - 1])).toBeLessThanOrEqual(biggest(w) * 1.01)
})
