import { describe, expect, it } from 'vitest'
import { personGeometry } from '../src/city/loft'
import { seatedGeometry } from '../src/city/seated'
import './people'
import * as r from '../src/life/rules'
import { FIRST_DECOR, FIRST_OUTFIT, FIRST_SELF, HAIR, STARTERS, THINGS, TONES, anyLook, changed, cosiness, dressed, thing, tidy } from '../src/life/things'

const rich = { ...r.newLife(4), cash: 5000 }
describe('clothes and furniture', () => {
  it('takes the price once, records it, and puts the thing to use', () => {
    for (const t of THINGS.filter((t) => t.price)) {
      const s = r.buyThing({ ...rich, path: { ...rich.path, home: 2 } }, t.id)
      expect(s.cash).toBe(5000 - t.price)
      expect(s.ledger.at(-1)).toMatchObject({ kind: 'things', amount: -t.price })
      expect(t.kind === 'clothes' ? s.outfit[t.slot] : s.decor[t.slot]).toBe(t.id)
      expect(r.buyThing(s, t.id)).toBe(s)
    }
  })
  it('refuses what you can’t afford, don’t own or that doesn’t exist', () => {
    const s = r.newLife(1)
    expect(r.buyThing(s, 'chair')).toBe(s)
    expect(r.buyThing(s, 'yacht')).toBe(s)
    expect(r.useThing(s, 'denim')).toBe(s)
  })
  it('puts furniture away and out again, but never the bed or the walls', () => {
    const s = r.buyThing(rich, 'lamp'), away = r.putAway(s, 'lamp')
    expect(away.decor.lamp).toBeUndefined()
    expect(r.useThing(away, 'lamp').decor.lamp).toBe('lamp')
    expect(r.putAway(s, 'bedBlue')).toBe(s)
  })
  it('makes mornings and rests better in your own room only', () => {
    let s = { ...rich, mood: 30, energy: 20 }
    for (const id of ['bedOchre', 'chair', 'music']) s = { ...r.buyThing(s, id), mood: 30 }
    expect(r.sleep(s).mood - r.sleep({ ...s, decor: FIRST_DECOR }).mood).toBe(cosiness(s.decor))
    expect(r.sleep({ ...s, lodging: 'dorm' }).mood).toBe(r.sleep({ ...s, lodging: 'dorm', decor: FIRST_DECOR }).mood)
    expect(r.napGain(s)).toBe(40)
    expect(r.napGain({ ...s, lodging: 'dorm' })).toBe(25)
  })
  it('keeps everything in the save, opens older saves, and drops things that were never bought', () => {
    const s = r.putAway(r.buyThing(r.buyThing(rich, 'shwe'), 'plant'), 'rugOld')
    expect(r.readLife(JSON.stringify(s))).toEqual(s)
    const { owned: _a, outfit: _b, self: _c, decor: _d, ...old } = r.newLife(2)
    expect(r.readLife(JSON.stringify(old))).toEqual(r.newLife(2))
    const cheat = r.readLife(JSON.stringify({ ...s, owned: ['plant', 'yacht', 7], outfit: { top: 'denim', legs: 4 }, self: { shape: 'x', skin: 99 }, decor: { bed: 'chair', chair: 'chair', plant: 'plant' } }))!
    expect(cheat).toMatchObject({ owned: ['plant'], outfit: FIRST_OUTFIT, self: FIRST_SELF, decor: { bed: 'bedBlue', walls: 'wallCream', plant: 'plant' } })
    expect(cheat.decor.chair).toBeUndefined()
  })
  it('counts it in the week’s report', () => {
    expect(r.sleep({ ...r.buyThing(rich, 'red'), day: 7 }).report).toMatchObject({ things: thing('red')!.price })
  })
  it('draws every haircut on every skin tone, with and without a hat', () => {
    for (const shape of ['man', 'woman'] as const) for (const { id } of HAIR[shape]) for (const skin of TONES.keys()) for (const hat of ['none', 'cap', 'doek'])
      expect(personGeometry('player', true, dressed({ ...FIRST_OUTFIT, hat }, { shape, skin, hair: id })).attributes.position.count).toBeGreaterThan(5000)
  })
  it('only starts people in clothes and hair they can keep', () => {
    for (const { outfit } of STARTERS) expect(tidy([], outfit, null, null).outfit).toEqual(outfit)
    for (let i = 0; i < 200; i++) { const { self, outfit } = anyLook(); expect(tidy([], outfit, self, null)).toMatchObject({ self, outfit }) }
  })
  it('keeps hair that suits the body, and the look of people saved before hair could be chosen', () => {
    expect(changed({ shape: 'man', skin: 0, hair: 'locs' }, { shape: 'woman' })).toEqual({ shape: 'woman', skin: 0, hair: 'cornrows' })
    expect(changed({ shape: 'man', skin: 0, hair: 'fade' }, { shape: 'woman', skin: 3 }).hair).toBe('fade')
    expect(tidy([], null, { shape: 'woman', skin: 3 }, null).self).toEqual({ shape: 'woman', skin: 3, hair: 'long01' })
    expect(tidy([], null, { shape: 'man', skin: 1, hair: '__proto__' }, null).self.hair).toBe('locs')
  })
  it('draws every garment on both shapes, standing and seated', () => {
    for (const t of THINGS) if (t.kind === 'clothes') for (const shape of ['man', 'woman'] as const) {
      const wear = dressed(FIRST_OUTFIT, { shape, skin: 2, hair: HAIR[shape][0].id }, t.id)
      for (const g of [personGeometry('player', true, wear), seatedGeometry('player', wear)]) {
        expect([...g.attributes.position.array].every(Number.isFinite)).toBe(true)
        expect(g.attributes.position.count).toBeLessThan(26000)
      }
    }
  })
})
