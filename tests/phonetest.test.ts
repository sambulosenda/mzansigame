import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { readCity } from '../src/city/data'
import { boundsOf } from '../src/player/bounds'
import { wayUp } from '../src/player/wayup'
import { browserOf, judge, message } from '../src/ui/verdict'

const of = (n: number, ms: number) => Array.from({ length: n }, () => ms)

it('judges steady, slow and hitching phones the way they feel', () => {
  expect(judge(of(1800, 16.7))).toMatchObject({ fps: 60, late: 0, verdict: 'Smooth' })
  expect(judge(of(900, 33.3))).toMatchObject({ fps: 30, verdict: 'Okay' })
  expect(judge(of(450, 66)).verdict).toBe('Stutters')
  // Sixty frames a second most of the time, but stuck for a quarter of a second every second.
  expect(judge(Array.from({ length: 30 }, () => [...of(45, 16.7), 250]).flat()).verdict).toBe('Stutters')
  expect(judge([]).verdict).toBe('Stutters')
})

it('names the browsers people here use', () => {
  const chrome = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko)'
  expect(browserOf(`${chrome} Chrome/143.0.0.0 Mobile Safari/537.36`)).toBe('Chrome 143 on Android')
  expect(browserOf(`${chrome} SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36`)).toBe('Samsung Internet 29 on Android')
  expect(browserOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1')).toBe('Safari 26 on iPhone')
  expect(browserOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0')).toBe('Edge 143 on Windows')
})

it('writes a message with the result and only the questions that were answered', () => {
  const r = judge(of(900, 33.3)), d = { wide: 390, high: 844, dots: 3, drawn: 1.2, browser: 'Safari 26 on iPhone' }
  const bare = message(r, d, { feels: '', broke: '', what: '', again: '' })
  expect(bare).toContain('Okay, 30 frames a second')
  expect(bare).not.toMatch(/Cape Town:|broke|tomorrow/)
  const full = message(r, d, { feels: 'Yes', broke: 'Yes', what: ' The taxi got stuck ', again: 'Maybe' })
  expect(full).toContain('Feels like Cape Town: Yes\nSomething broke: The taxi got stuck\nWould play again tomorrow: Maybe')
  expect(message(r, d, { feels: '', broke: 'No', what: '', again: '' })).toContain('Something broke: No')
})

it('finds a way up Long Street clear of everything solid', () => {
  const read = (name: string) => JSON.parse(readFileSync(`public/city/${name}.json`, 'utf8'))
  const city = readCity({ buildings: read('buildings'), ground: read('ground'), mountain: read('mountain'), props: read('props'), streets: read('streets') } as never)
  const way = wayUp(city), bounds = boundsOf(city)
  expect(way.filter((p) => !bounds.clear(...p))).toEqual([])
  expect(way[way.length - 1][1]).toBeGreaterThan(way[0][1] + 100)
})
