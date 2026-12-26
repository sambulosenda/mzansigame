/** Work at the market stall, alone or on a street with friends: argue out a price with one customer after another. */
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { Selling as Shift } from '../friends/protocol'
import { GOODS, middle } from '../life/haggle'
import type { Answer } from '../life/haggle'
import { STALL, rand } from '../life/rules'
import { useLife } from '../life/store'
import { BUTTON } from './LifeHud'
import { Sheet } from './Sheet'

/** What the shift came to. `from` is how many sales it took, where that is known. */
export function StallDone({ pay, from, done, button, children, raise = 0, own }: { pay: number; /** What a promotion adds, already in `pay`. */ raise?: number; /** At the player's own stall. */ own?: boolean; from?: number; done: () => void; button: string; children?: ReactNode }) {
  const reply = useLife((s) => s.reply)
  return (
    <Sheet title="Shift done">
      <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1.5 text-lg">
        {!own && <><dt>Pay for the shift</dt><dd className="text-right tabular-nums">{rand(STALL.basePay)}</dd></>}
        <dt>{own ? 'For' : 'Your cut of'} {from === undefined ? 'the sales' : `${from} ${from === 1 ? 'sale' : 'sales'}`}</dt><dd className="text-right tabular-nums">{rand(own ? pay : pay - STALL.basePay - raise)}</dd>
        {raise > 0 && <><dt>Extra for your promotion</dt><dd className="text-right tabular-nums">{rand(raise)}</dd></>}
        <dt className="font-extrabold">You earned</dt><dd className="text-right font-extrabold tabular-nums">{rand(pay)}</dd>
      </dl>
      {reply && <p className="mt-3 text-slate-600">Last customer: {reply}</p>}
      {children}
      <button className={`${BUTTON} mt-4 w-full`} onClick={done}>{button}</button>
    </Sheet>
  )
}

export function Selling({ shift, say, stop }: { shift: Shift; say: (a: Answer) => void; /** Lets the player leave before the last customer. */ stop?: () => void }) {
  const reply = useLife((s) => s.reply), [sure, setSure] = useState(false)
  // Someone who carries on has changed their mind.
  useEffect(() => setSure(false), [shift])
  const c = shift.customer, good = GOODS[c.good], half = middle(c), first = c.ask === good.tag
  const choice = 'min-h-14 flex-1 rounded-xl px-2 py-2 font-bold leading-tight'
  return (
    <Sheet title={`Customer ${shift.served + 1} of ${STALL.customers}`} close={stop && (() => (sure ? stop() : setSure(true)))} closeLabel={sure ? 'Yes, stop' : 'Stop'}>
      <p role="status" className="mt-1 min-h-6 text-sm text-slate-600">{sure ? `If you stop now you keep your cut so far, but not the ${rand(STALL.basePay)} for the shift.` : reply || (shift.own ? 'Your table, your goods, your money.' : 'You keep half of whatever you sell above cost.')}</p>
      <p className="mt-2 text-lg leading-snug">“{c.line}”</p>
      <p className="mt-2 leading-snug">They want the <b>{good.name}</b>. {first ? `The ticket says ${rand(good.tag)}` : `You asked ${rand(c.ask)}`}, and {shift.own ? `it cost you about ${rand(good.cost)}` : `the stall paid ${rand(good.cost)} for it`}. They offer <b>{rand(c.offer)}</b>.</p>
      <div className="mt-4 flex gap-2">
        <button className={`${choice} bg-slate-200`} onClick={() => say('take')}>Take {rand(c.offer)}</button>
        {half > c.offer && half < c.ask && <button className={`${choice} bg-sun`} onClick={() => say('middle')}>Ask {rand(half)}</button>}
        {c.ask > c.offer && <button className={`${choice} bg-slate-200`} onClick={() => say('hold')}>Stay at {rand(c.ask)}</button>}
      </div>
    </Sheet>
  )
}
