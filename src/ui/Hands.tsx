/** Buttons for things that can be picked up, carried and thrown. They only show beside something, or while holding it. */
import { useEffect, useState } from 'react'
import { KINDS } from '../physics/things'
import { hands, pickUp, putDown, throwIt } from '../player/me'
import { browsing, } from '../store'

const ROUND = 'pointer-events-auto min-h-12 rounded-full bg-white px-5 font-bold text-ink shadow-md'
const Key = ({ name }: { name: string }) => <kbd className="ml-3 rounded border border-ink/40 px-1.5 font-sans text-sm">{name}</kbd>
/** What the hands could do now: '' for nothing, 'hold', or the name of what is in reach. */
const now = () => (hands.thing ? (hands.stage === 'hold' ? 'hold' : '') : hands.near ? KINDS[hands.near.kind].name! : '')

export function Hands({ touch, friends }: { touch: boolean; friends: boolean }) {
  const [can, setCan] = useState(now)
  useEffect(() => { const t = setInterval(() => setCan(now()), 120); return () => clearInterval(t) }, [])
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || browsing()) return
      if (e.code === 'KeyF') { if (hands.thing) throwIt(); else pickUp() }
      else if (e.code === 'KeyQ') putDown()
    }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [])
  if (!can) return null
  const tap = (act: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.blur(); act(); setCan(now()) }
  // On a phone it sits over the main button and whatever is stacked on it, clear of the thumb that walks. Friends have a row more there.
  return (
    <div className={`pointer-events-none absolute z-10 flex gap-3 ${touch ? `right-5 flex-col items-end ${friends ? 'bottom-[calc(max(2rem,env(safe-area-inset-bottom))+8.5rem)]' : 'bottom-[calc(max(2rem,env(safe-area-inset-bottom))+max(4.5rem,var(--acts,0px)+0.75rem))]'}` : 'bottom-8 left-5'}`}>
      {can === 'hold' ? <><button className={ROUND} onClick={tap(throwIt)}>Throw{!touch && <Key name="F" />}</button><button className={ROUND} onClick={tap(putDown)}>Put down{!touch && <Key name="Q" />}</button></>
        : <button className={ROUND} onClick={tap(pickUp)}>Pick up the {can}{!touch && <Key name="F" />}</button>}
    </div>
  )
}
