import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { GOODS, middle } from '../life/haggle'
import { DAYS, DORM, MENUS, RENT, STALL, canSleep, clock, rand, shiftOver, shiftPay } from '../life/rules'
import type { Meal } from '../life/rules'
import { bed, closePanel, doneReading, finishShift, nap, order, phone, rent, serve, shop, useLife } from '../life/store'
import { useGame } from '../store'
import { BUTTON } from './LifeHud'

/** A sheet along the bottom on phones and down the right on wide screens, so the 3D scene stays in view. */
function Sheet({ title, close, closeLabel, children }: { title: string; close?: () => void; closeLabel?: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null), leave = useRef(close)
  leave.current = close
  useEffect(() => {
    ref.current?.focus()
    const key = (e: KeyboardEvent) => { if (e.code === 'Escape' && leave.current && !useGame.getState().menu) { e.preventDefault(); leave.current() } }
    addEventListener('keydown', key, true)
    return () => removeEventListener('keydown', key, true)
  }, [])
  return (
    <section
      ref={ref} role="dialog" aria-label={title} tabIndex={-1}
      className="absolute inset-x-0 bottom-0 z-20 mx-auto max-h-[62%] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl outline-none sm:right-6 sm:bottom-6 sm:left-auto sm:max-h-[80%] sm:max-w-md sm:rounded-2xl"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-extrabold">{title}</h2>
        {close && <button className="h-11 shrink-0 rounded-full bg-slate-200 px-5 font-bold" onClick={close}>{closeLabel ?? 'Close'}</button>}
      </div>
      {children}
    </section>
  )
}

const ROW = 'flex min-h-14 w-full items-center justify-between gap-4 border-b border-slate-200 py-2 text-left last:border-0 disabled:opacity-45'

export function LifePanel() {
  const life = useLife((s) => s.life)!, panel = useLife((s) => s.panel)
  if (life.report) return <Report />
  if (panel === 'cafe' || panel === 'fruit') return <Food kind={panel} />
  if (panel === 'table') return <Table />
  if (panel === 'room' || panel === 'dorm') return <Bed dorm={panel === 'dorm'} />
  if (panel === 'stall' && life.shift) return <Stall />
  return null
}

function Food({ kind }: { kind: 'cafe' | 'fruit' }) {
  return <Sheet title={kind === 'cafe' ? 'Corner café' : 'Fruit and snacks'} close={closePanel} closeLabel="Leave"><Menu meals={MENUS[kind]} choose={shop} /></Sheet>
}

function Table() {
  const coming = useLife((s) => s.order)
  return (
    <Sheet title="Mama Zola’s" close={closePanel} closeLabel="Stand up">
      {coming ? (
        <p role="status" className="mt-3 pb-2 text-lg leading-snug">{coming.stage === 'cooking' ? <>“Coming right up, my darling.” Your <b>{coming.meal.name.toLowerCase()}</b> is on its way.</> : <>You take your time over the <b>{coming.meal.name.toLowerCase()}</b>.</>}</p>
      ) : <Menu meals={MENUS.table} choose={order} />}
    </Sheet>
  )
}

function Menu({ meals, choose }: { meals: Meal[]; choose: (meal: Meal) => void }) {
  const life = useLife((s) => s.life)!
  return (
      <ul className="mt-2">
        {meals.map((meal) => (
          <li key={meal.name}>
            <button className={ROW} disabled={life.cash < meal.price} onClick={() => choose(meal)}>
              <span>
                <span className="block font-bold">{meal.name}</span>
                <span className="text-sm text-slate-600">{[['Food', meal.food], ['Energy', meal.energy], ['Mood', meal.mood]].filter(([, v]) => v).map(([n, v]) => `${n} +${v}`).join(', ')}</span>
              </span>
              <span className="text-lg font-bold">{rand(meal.price)}</span>
            </button>
          </li>
        ))}
      </ul>
  )
}

function Bed({ dorm }: { dorm: boolean }) {
  const life = useLife((s) => s.life)!, sleepy = canSleep(life)
  const option = (name: string, detail: string, act: () => void, off = false) => (
    <li><button className={ROW} disabled={off} onClick={act}><span><span className="block font-bold">{name}</span><span className="text-sm text-slate-600">{detail}</span></span></button></li>
  )
  return (
    <Sheet title={dorm ? 'Backpackers dorm' : 'Your room'} close={closePanel} closeLabel="Go out">
      <ul className="mt-2">
        {option('Sleep until morning', !sleepy ? 'You can turn in after 18:00, or when you’re worn out' : dorm ? (life.cash >= DORM ? `${rand(DORM)} for the bed. You won’t sleep as well as in your own room` : 'You can’t pay, so they let you have the couch') : 'Fills your energy', () => bed(), !sleepy)}
        {option('Rest for two hours', 'Energy +25', nap, life.time > 21 * 60)}
        {option('Phone home', life.phoned ? 'You’ve already phoned today' : 'Mood +14, takes 20 minutes', phone, life.phoned)}
        {!dorm && option(life.rentPaid ? 'Rent is paid for this week' : `Pay rent, ${rand(RENT)}`, life.rentPaid ? 'Next rent is due the Sunday after' : life.cash >= RENT ? 'Due Sunday night. Pay now and it’s done' : `You have ${rand(life.cash)}. It’s due Sunday night`, rent, life.rentPaid || life.cash < RENT)}
      </ul>
    </Sheet>
  )
}

function Stall() {
  const life = useLife((s) => s.life)!, reply = useLife((s) => s.reply), shift = life.shift!
  if (shiftOver(shift)) {
    return (
      <Sheet title="Shift done">
        <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1.5 text-lg">
          <dt>Pay for the shift</dt><dd className="text-right tabular-nums">{rand(STALL.basePay)}</dd>
          <dt>Your cut of {shift.sales.length} {shift.sales.length === 1 ? 'sale' : 'sales'}</dt><dd className="text-right tabular-nums">{rand(shiftPay(shift) - STALL.basePay)}</dd>
          <dt className="font-extrabold">You earned</dt><dd className="text-right font-extrabold tabular-nums">{rand(shiftPay(shift))}</dd>
        </dl>
        {reply && <p className="mt-3 text-slate-600">Last customer: {reply}</p>}
        <button className={`${BUTTON} mt-4 w-full`} onClick={finishShift}>Take your pay</button>
      </Sheet>
    )
  }
  const c = shift.customer, good = GOODS[c.good], half = middle(c), first = c.ask === good.tag
  const choice = 'min-h-14 flex-1 rounded-xl px-2 py-2 font-bold leading-tight'
  return (
    <Sheet title={`Customer ${shift.served + 1} of ${STALL.customers}`}>
      <p className="mt-1 min-h-6 text-sm text-slate-600">{reply || 'You keep half of whatever you sell above cost.'}</p>
      <p className="mt-2 text-lg leading-snug">“{c.line}”</p>
      <p className="mt-2 leading-snug">They want the <b>{good.name}</b>. {first ? `The ticket says ${rand(good.tag)}` : `You asked ${rand(c.ask)}`}, and the stall paid {rand(good.cost)} for it. They offer <b>{rand(c.offer)}</b>.</p>
      <div className="mt-4 flex gap-2">
        <button className={`${choice} bg-slate-200`} onClick={() => serve('take')}>Take {rand(c.offer)}</button>
        {half > c.offer && half < c.ask && <button className={`${choice} bg-sun`} onClick={() => serve('middle')}>Ask {rand(half)}</button>}
        {c.ask > c.offer && <button className={`${choice} bg-slate-200`} onClick={() => serve('hold')}>Stay at {rand(c.ask)}</button>}
      </div>
    </Sheet>
  )
}

function Report() {
  const { report, lodging, time } = useLife((s) => s.life)!, r = report!, canSave = useLife((s) => s.canSave)
  const lines: [string, number][] = [['Earned', r.earned], ['Food', -r.food], ['Taxis', -r.taxi], ['Dorm', -r.bed], ['Rent', -r.rent]]
  return (
    <Sheet title={r.kept ? `You made it through week ${r.week}` : `Week ${r.week}: you lost the room`}>
      <p className="mt-1 text-slate-700">{r.kept ? 'The rent is paid and the room is yours for another week.' : `You couldn’t pay the ${rand(RENT)} rent. You have a dorm bed for ${rand(DORM)} a night until you can pay a week up front.`}</p>
      <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1 tabular-nums">
        {lines.filter(([, v]) => v).map(([name, v]) => <div key={name} className="contents"><dt>{name}</dt><dd className="text-right">{v < 0 ? `−${rand(-v)}` : rand(v)}</dd></div>)}
        <dt className="border-t border-slate-300 pt-1 text-lg font-extrabold">In your pocket</dt><dd className="border-t border-slate-300 pt-1 text-right text-lg font-extrabold">{rand(r.cash)}</dd>
      </dl>
      <button className={`${BUTTON} mt-4 w-full`} onClick={doneReading}>{lodging === 'room' ? `Start week ${r.week + 1}` : 'Try to get it back'}</button>
      <p className="mt-2 text-center text-sm text-slate-600">It’s {DAYS[0]}, {clock(time)}. {canSave ? 'Your progress is saved in this browser.' : 'This browser won’t save your progress.'}</p>
    </Sheet>
  )
}
