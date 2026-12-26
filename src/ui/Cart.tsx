/** Work as the barista, alone or on a street with friends: put the order together, then stop the machine at the right moment. */
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { BASES, BASE_PAY, CUSTOMERS, DRINKS, FINE, PERFECT, TOPS, barOver, barPay, recipe } from '../life/coffee'
import type { Bar, Base, Top } from '../life/coffee'
import { raise, rand } from '../life/rules'
import { brew, finishBar, handCup, useLife } from '../life/store'
import { browsing, } from '../store'
import { BUTTON } from './LifeHud'
import { Sheet } from './Sheet'

const PICK = 'min-h-11 flex-1 rounded-xl px-1 py-1.5 text-sm leading-tight font-bold sm:text-base'

export function Cart() {
  const bar = useLife((s) => s.life!.bar!), first = useLife((s) => s.life!.week === 1 && !s.life!.ledger.some((e) => e.kind === 'wage')), more = useLife((s) => raise(s.life!, 'cart', barPay(bar)))
  if (barOver(bar)) return <Paid pay={barPay(bar) + more} raise={more} from={bar.tips.length} done={finishBar} button="Take your pay" />
  return <Making bar={bar} first={first} hand={handCup} />
}

/** What the shift came to. `from` is how many customers tipped, where that is known. */
export function Paid({ pay, from, done, button, children, raise = 0 }: { pay: number; /** What a promotion adds, already in `pay`. */ raise?: number; from?: number; done: () => void; button: string; children?: ReactNode }) {
  const reply = useLife((s) => s.reply)
  return (
    <Sheet title="Shift done">
      <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1.5 text-lg">
        <dt>Pay for the shift</dt><dd className="text-right tabular-nums">{rand(BASE_PAY)}</dd>
        <dt>Tips{from !== undefined && ` from ${from} ${from === 1 ? 'customer' : 'customers'}`}</dt><dd className="text-right tabular-nums">{rand(pay - BASE_PAY - raise)}</dd>
        {raise > 0 && <><dt>Extra for your promotion</dt><dd className="text-right tabular-nums">{rand(raise)}</dd></>}
        <dt className="font-extrabold">You earned</dt><dd className="text-right font-extrabold tabular-nums">{rand(pay)}</dd>
      </dl>
      {reply && <p className="mt-3 text-slate-600">Last customer: {reply}</p>}
      {children}
      <button className={`${BUTTON} mt-4 w-full`} onClick={done}>{button}</button>
    </Sheet>
  )
}

/** One customer after another. `hand` gives the cup over, with the dial stopped where it says. */
export function Making({ bar, first, hand, stop }: { bar: Bar; first: boolean; hand: (at: number) => void; /** Lets the player leave before the last customer. */ stop?: () => void }) {
  const reply = useLife((s) => s.reply), brewing = useLife((s) => s.brewing), [sure, setSure] = useState(false)
  // Someone who carries on has changed their mind.
  useEffect(() => setSure(false), [bar, brewing])
  return (
    <Sheet title={`Customer ${bar.served + 1} of ${CUSTOMERS}`} close={stop && (() => (sure ? stop() : setSure(true)))} closeLabel={sure ? 'Yes, stop' : 'Stop'}>
      <p role="status" className="mt-1 min-h-6 text-sm leading-snug text-slate-600">{sure ? `If you stop now you keep your tips, but not the ${rand(BASE_PAY)} for the shift.` : reply || 'Make what they ask for. A good cup earns a better tip.'}</p>
      <p className="mt-1 text-lg leading-snug">“{bar.order.line}”</p>
      {brewing ? <Dial target={bar.order.target} seconds={bar.order.seconds} hand={hand} /> : <Order key={`${bar.served}-${bar.order.again}`} first={first && bar.served === 0} />}
    </Sheet>
  )
}

/** Opens with the recipes showing for someone who has never made a coffee here. */
function Order({ first }: { first: boolean }) {
  const [base, setBase] = useState<Base | null>(null), [top, setTop] = useState<Top | null>(null), [sugar, setSugar] = useState(0), [help, setHelp] = useState(first)
  const row = (name: string, options: [string, boolean, () => void][]) => (
    <div role="group" aria-label={name} className="mt-2 flex gap-1.5">
      {options.map(([text, on, choose]) => <button key={text} aria-pressed={on} onClick={choose} className={`${PICK} ${on ? 'bg-ink text-white' : 'bg-slate-200'}`}>{text}</button>)}
    </div>
  )
  return (
    <>
      {row('Base', (Object.keys(BASES) as Base[]).map((b) => [BASES[b], base === b, () => setBase(b)]))}
      {row('Add', (Object.keys(TOPS) as Top[]).map((t) => [TOPS[t], top === t, () => setTop(t)]))}
      {row('Sugar', ['No sugar', 'One sugar', 'Two sugars'].map((n, i) => [n, sugar === i, () => setSugar(i)]))}
      <div className="mt-3 flex gap-2">
        <button aria-expanded={help} className="min-h-12 rounded-xl bg-slate-200 px-4 font-bold" onClick={() => setHelp(!help)}>Recipes</button>
        <button className="min-h-12 flex-1 rounded-xl bg-sun px-2 font-bold disabled:opacity-45" disabled={!base || !top} onClick={() => brew({ base: base!, top: top!, sugar })}>Start the machine</button>
      </div>
      {help && <ul className="mt-3 grid gap-x-4 text-sm leading-relaxed sm:grid-cols-2">{DRINKS.map((d, i) => <li key={d.name}><b className="inline-block first-letter:uppercase">{d.name}</b>: {recipe(i)}</li>)}</ul>}
    </>
  )
}

/** The needle climbs, and the cup is best when it stops inside the green. Left too long, it boils over. */
function Dial({ target, seconds, hand }: { target: number; seconds: number; hand: (at: number) => void }) {
  const needle = useRef<HTMLDivElement>(null), at = useRef(0), held = useRef(false), given = useRef(false)
  const give = (at: number) => { if (!given.current) { given.current = true; hand(at) } }
  // A finger going down stops the needle, and lifting it hands the cup over, so the tap can't land on what comes next.
  const stop = () => { if (at.current > 6) give(at.current) }
  useEffect(() => {
    let frame = 0, was = performance.now()
    const move = (now: number) => {
      // By what has been shown on screen, so a slow phone is never unfair.
      if (!browsing() && !held.current) at.current = Math.min(100, at.current + (Math.min(100, Math.max(0, now - was)) / 10 / seconds))
      was = now
      if (needle.current) needle.current.style.left = `${at.current}%`
      if (given.current) return
      if (at.current >= 100) give(100)
      else frame = requestAnimationFrame(move)
    }
    frame = requestAnimationFrame(move)
    return () => cancelAnimationFrame(frame)
  }, [seconds])
  const band = (r: number, colour: string) => { const from = target - r, to = Math.min(100, target + r); return <div className={`absolute inset-y-0 ${colour}`} style={{ left: `${from}%`, width: `${to - from}%` }} /> }
  return (
    <>
      <div aria-hidden="true" className="relative mt-5 h-9 overflow-hidden rounded-lg bg-slate-200">
        {band(FINE, 'bg-[#bfe0c4]')}{band(PERFECT, 'bg-[#2e7d4f]')}
        <div ref={needle} className="absolute inset-y-0 w-1.5 -translate-x-1/2 bg-ink" />
      </div>
      <button autoFocus className="mt-4 min-h-16 w-full rounded-xl bg-sun text-xl font-extrabold" onPointerDown={() => { held.current = at.current > 6 }} onPointerCancel={() => { held.current = false }} onPointerLeave={() => { held.current = false }} onClick={stop}>Stop in the green</button>
    </>
  )
}
