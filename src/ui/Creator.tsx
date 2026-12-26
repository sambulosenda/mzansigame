/** Making a character before the first week, or before joining friends. The person stands in the room behind this screen. */
import { useState } from 'react'
import { FIRST, LAST, nameOf } from '../friends/protocol'
import type { Nick } from '../friends/protocol'
import { keepNick, readNick } from '../friends/shared'
import { made, useLife } from '../life/store'
import { HAIR, STARTERS, TONES, anyLook, changed, sameOutfit, thing } from '../life/things'
import type { Garment, Look, Outfit, Self } from '../life/things'
import { BUTTON } from './LifeHud'
import { Sheet } from './Sheet'

const any = (n: number) => Math.floor(Math.random() * n)
const anyNick = (): Nick => [any(FIRST.length), any(LAST.length)]
/** The name this browser has kept, or a new one. */
export const nickNow = (): Nick => { const n = readNick(); return n && FIRST[n[0]] && LAST[n[1]] ? n : anyNick() }

const swatch = (colour: number) => `#${colour.toString(16).padStart(6, '0')}`
const chip = (on: boolean) => `h-11 shrink-0 rounded-full px-3.5 max-[400px]:px-3 font-bold ${on ? 'bg-ink text-white' : 'bg-slate-200'}`

/** Man or woman, skin tone and hair. The wardrobe has these too. */
export function BodyChoices({ self, change }: { self: Self; change: (to: Partial<Self>) => void }) {
  return (
    <>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <div className="flex gap-1.5" role="group" aria-label="Body">
          {(['man', 'woman'] as const).map((shape) => <button key={shape} aria-pressed={self.shape === shape} className={chip(self.shape === shape)} onClick={() => change({ shape })}>{shape === 'man' ? 'Man' : 'Woman'}</button>)}
        </div>
        <div className="flex gap-1.5" role="group" aria-label="Skin tone">
          {TONES.map((tone, skin) => <button key={tone} aria-label={`Skin tone ${skin + 1} of ${TONES.length}`} aria-pressed={self.skin === skin} className={`size-11 max-[400px]:size-9 rounded-full border-4 ${self.skin === skin ? 'border-ink' : 'border-white'}`} style={{ background: swatch(tone) }} onClick={() => change({ skin })} />)}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label="Hair">
        {HAIR[self.shape].map((h) => <button key={h.id} aria-pressed={self.hair === h.id} className={`h-11 rounded-full px-2.5 text-sm font-bold max-[400px]:px-1.5 max-[400px]:text-xs ${self.hair === h.id ? 'bg-ink text-white' : 'bg-slate-200'}`} onClick={() => change({ hair: h.id })}>{h.name}</button>)}
      </div>
    </>
  )
}

/** The outfit as a small drawing in its own colours. */
function Drawing({ outfit }: { outfit: Outfit }) {
  const cut = (id: string) => (thing(id) as Garment).cut, top = swatch(cut(outfit.top).colour), legs = cut(outfit.legs), below = swatch(legs.colour), shoes = swatch(cut(outfit.shoes).colour)
  return (
    <svg viewBox="0 0 40 60" className="h-14" aria-hidden="true">
      <path d="M13 4h14l9 7-4 7-4-3v17H12V15l-4 3-4-7z" fill={top} />
      {legs.style === 'skirt' ? <path d="M13 32h14l5 16H8z" fill={below} /> : <path d={legs.style === 'shorts' ? 'M12 32h16v12h-7l-1-7-1 7h-7z' : 'M12 32h16l-1 21h-6l-1-15-1 15h-6z'} fill={below} />}
      <path d="M12 54h7v4H9zM21 54h7l3 4H21z" fill={shoes} stroke="#64748b" strokeWidth="0.6" />
    </svg>
  )
}

/** `fresh` makes someone for a new week. `done` runs once they are kept. */
export function Creator({ look, fresh, button, done }: { look: Look; fresh: boolean; button: string; done: (nick: Nick) => void }) {
  const [nick, setNick] = useState(nickNow), { self, outfit } = look
  // Clothes from the shops stay on offer to whoever came in wearing them.
  const [own] = useState(() => (STARTERS.some((s) => sameOutfit(s.outfit, outfit)) ? [] : [{ name: 'What you’re wearing', outfit }]))
  const set = (to: Partial<Look>) => useLife.setState({ making: { ...look, ...to } })
  const pick = 'h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 text-base font-bold'
  return (
    <Sheet title="Create your character" close={() => useLife.setState({ making: null })} closeLabel="Back">
      <div className="mt-3 flex gap-1.5" role="group" aria-label={`Name: ${nameOf(nick)}`}>
        <select aria-label="First part of your name" className={pick} value={nick[0]} onChange={(e) => setNick([+e.target.value, nick[1]])}>{FIRST.map((n, i) => <option key={n} value={i}>{n}</option>)}</select>
        <select aria-label="Second part of your name" className={pick} value={nick[1]} onChange={(e) => setNick([nick[0], +e.target.value])}>{LAST.map((n, i) => <option key={n} value={i}>{n}</option>)}</select>
        <button className={chip(false)} onClick={() => { setNick(anyNick()); set(anyLook()) }}>Surprise me</button>
      </div>
      <BodyChoices self={self} change={(to) => set({ self: changed(self, to) })} />
      <div className="mt-2 flex gap-1.5" role="group" aria-label="First outfit">
        {[...own, ...STARTERS].map((s) => {
          const on = sameOutfit(s.outfit, outfit)
          return <button key={s.name} aria-label={s.name} aria-pressed={on} className={`flex min-w-0 flex-1 justify-center rounded-xl border-3 bg-slate-100 py-1 ${on ? 'border-ink' : 'border-transparent'}`} onClick={() => set({ outfit: s.outfit })}><Drawing outfit={s.outfit} /></button>
        })}
      </div>
      <div className="sticky -bottom-5 -mx-5 mt-3 -mb-5 bg-white px-5 pt-1 pb-4">
        <button className={`${BUTTON} w-full`} onClick={() => { keepNick(nick); made(look, fresh); done(nick) }}>{button}</button>
      </div>
    </Sheet>
  )
}
