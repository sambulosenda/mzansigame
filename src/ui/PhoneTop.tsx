/** The top of the screen on a phone: one small row and an arrow, so the street stays in view. The rest is a tap away. */
import { useEffect, useState } from 'react'
import { DAYS, clock, rand } from '../life/rules'
import type { Life } from '../life/rules'
import { useLife } from '../life/store'
import { useGame } from '../store'
import { readFor } from '../shared/reading'
import { Free, LOW } from './LifeHud'
import { useCompass } from './compass'

/** How long the details stay up, and how long a new goal is spelled out before only the arrow is left. */
const DETAILS = 8000, SPELL = 7000

export function PhoneTop({ life, target, free, children, lesson, opened }: { life: Life; /** What to do next, or nothing while a panel is open. */ target: string; /** Nowhere to be. */ free: boolean; /** Everything else, shown by a tap on the money. */ children: React.ReactNode; lesson: React.ReactNode; /** They looked at the details. */ opened: () => void }) {
  const note = useLife((s) => s.note), won = useLife((s) => s.won), street = useGame((s) => s.street)
  const [open, setOpen] = useState(false)
  useEffect(() => { if (!open) return; const t = setTimeout(() => setOpen(false), DETAILS); return () => clearTimeout(t) }, [open])
  const short = life.food < LOW ? 'Food' : life.energy < LOW ? 'Energy' : life.mood < LOW ? 'Mood' : ''
  // One message at a time.
  const said = note ?? won
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col items-start gap-1.5 p-3">
      <button aria-expanded={open} aria-label={`${rand(life.cash)}, ${DAYS[life.day - 1]} ${clock(life.time)}. Food ${Math.round(life.food)}, energy ${Math.round(life.energy)}, mood ${Math.round(life.mood)}. Show more`} className="pointer-events-auto mr-26 flex min-h-11 flex-wrap items-center gap-x-2.5 rounded-xl bg-ink/70 px-3 py-1 text-left text-white tabular-nums" onClick={() => { opened(); setOpen(!open) }}>
        <span className="text-lg leading-tight font-extrabold">{rand(life.cash)}</span>
        <span className="text-sm font-semibold">{DAYS[life.day - 1].slice(0, 3)} {clock(life.time)}</span>
        {short && <span className="rounded bg-[#c93a1c] px-1.5 text-sm font-bold">{short} low</span>}
        <svg viewBox="0 0 24 24" className={`size-4 shrink-0 ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 9l7 7 7-7" /></svg>
      </button>
      {open && <div className="w-[calc(100%-6.5rem)] max-w-sm rounded-xl bg-ink/80 p-3 text-white">{children}</div>}
      {/* Beside the small map, never under it. */}
      {!open && <div className="mr-26 flex max-w-[calc(100%-6.5rem)] flex-wrap items-center gap-1.5">
        {target && (free ? <Free text={target} /> : <Arrow key={target} text={target} />)}
        {street && <span key={street} className="note shrink-0 rounded border border-white bg-[#0b5d3b] px-2 py-0.5 text-sm font-bold text-white" style={{ animationDuration: '3.5s' }}>{street}</span>}
      </div>}
      {said ? <p key={said.id} role="status" className={`note max-w-[calc(100%-6.5rem)] rounded-lg px-3 py-1.5 text-sm leading-snug font-semibold shadow ${said === won ? 'bg-[#2e7d4f] text-white' : 'bg-white'}`} style={{ animationDuration: `${readFor(said.text)}ms` }}>{said.text}</p> : !open && lesson}
    </div>
  )
}

/** The way to go. It says what for when that changes, or when tapped. */
function Arrow({ text }: { text: string }) {
  const [full, setFull] = useState(true), { arrow, gap } = useCompass()
  useEffect(() => { if (!full) return; const t = setTimeout(() => setFull(false), SPELL); return () => clearTimeout(t) }, [full])
  return (
    <button className="pointer-events-auto flex min-h-9 min-w-0 items-center gap-1.5 rounded-xl bg-sun px-2.5 py-1 text-left text-sm leading-tight font-semibold text-ink shadow" onClick={() => setFull(!full)}>
      <svg ref={arrow} viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden="true"><path d="M12 2l7 19-7-4.5L5 21z" fill="currentColor" /></svg>
      <span className={full ? '' : 'sr-only'}>{text}</span><span ref={gap} className="font-normal whitespace-nowrap tabular-nums" />
    </button>
  )
}
