import { expect, it } from 'vitest'
import { cropOf, whatsapp } from '../src/ui/picture'

it('crops tall phones and wide screens to shapes that chats show whole, keeping the middle', () => {
  for (const [w, h] of [[390, 844], [1280, 720], [768, 1024], [844, 390]]) {
    const c = cropOf(w, h)
    expect(c.h / c.w).toBeLessThanOrEqual(16 / 9 + 0.001)
    expect(c.w / c.h).toBeLessThanOrEqual(4 / 3 + 0.001)
    expect(c.x * 2 + c.w).toBeCloseTo(w)
    expect(c.y * 2 + c.h).toBeCloseTo(h)
  }
})

it('opens WhatsApp with the words and the play link intact', () => {
  const text = 'This is me on St George’s Mall & more: https://example.org/play?x=1'
  expect(new URL(whatsapp(text)).searchParams.get('text')).toBe(text)
})
