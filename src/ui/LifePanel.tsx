import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { paintPicture } from '../life/art'
import { GALLERIES, PRINT, VISIT } from '../life/nights'
import { BONUS, LIFT, isDone, progress, tasksFor } from '../life/tasks'
import { BASES, BASE_PAY, CUSTOMERS, DRINKS, FINE, PERFECT, TOPS, barOver, barPay, recipe } from '../life/coffee'
import type { Base, Top } from '../life/coffee'
import { compass } from '../life/compass'
import { FARE, MONEY, PATIENCE, ROUND, SEATS, canCall, changeFor, seated, shareOf, tripOver, tripPay, waiting } from '../life/gaatjie'
import { GOODS, middle } from '../life/haggle'
import { DAYS, DORM, MENUS, RENT, STALL, canMake, canSleep, clock, has, napGain, rand, shiftOver, shiftPay } from '../life/rules'
import type { Meal } from '../life/rules'
import { THINGS, TONES, canPutAway, lift, thing } from '../life/things'
import type { Piece, Thing } from '../life/things'
import { stopAt } from '../life/places'
import { STOPS } from '../life/route'
import { bed, brew, buyThing, callOut, cook, look, open, putAway, setSelf, closePanel, doneReading, finishBar, finishShift, finishTrip, handBack, handCup, nap, order, phone, pullOff, rent, serve, shop, useLife } from '../life/store'
import { useGame } from '../store'
import { BUTTON } from './LifeHud'

/** A sheet along the bottom on phones and down the right on wide screens, so the 3D scene stays in view. */
function Sheet({ title, close, closeLabel, low, children }: { title: string; close?: () => void; closeLabel?: string; /** Leaves more of the scene in view on a phone. */ low?: boolean; children: ReactNode }) {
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
      className={`absolute inset-x-0 bottom-0 z-20 mx-auto ${low ? 'max-h-[52%]' : 'max-h-[62%]'} w-full max-w-xl overflow-y-auto rounded-t-2xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl outline-none sm:right-6 sm:bottom-6 sm:left-auto sm:max-h-[80%] sm:max-w-md sm:rounded-2xl`}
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
  if (panel === 'braai') return <Sheet title="Boerie rolls" close={closePanel} closeLabel="Leave"><Menu meals={MENUS.braai} choose={shop} /></Sheet>
  if (panel === 'gallery') return <Gallery />
  if (panel === 'today') return <Today />
  if (panel === 'table') return <Table />
  if (panel === 'room' || panel === 'dorm') return <Bed dorm={panel === 'dorm'} />
  if (panel === 'clothes') return <Things title="Langstraat Vintage" kind="clothes" shop />
  if (panel === 'furniture') return <Things title="Second Time Around" kind="room" shop />
  if (panel === 'wardrobe') return <Things title="Get dressed" kind="clothes" />
  if (panel === 'decor') return <Things title="Your furniture" kind="room" />
  if (panel === 'cooker') return <Sheet title="Cook something" close={closePanel} closeLabel="Back"><Menu meals={MENUS.cooker} choose={cook} /></Sheet>
  if (panel === 'taxi' && life.trip) return <Round />
  if (panel === 'stall' && life.shift) return <Stall />
  if (panel === 'coffee' && life.bar) return <Cart />
  return null
}

/** The day's three small tasks. The clock stands still while you read them. */
function Today() {
  const life = useLife((s) => s.life)!, tasks = tasksFor(life.week, life.day), left = tasks.filter((t) => !isDone(t, life.did)).length
  return (
    <Sheet title={`Today, ${DAYS[life.day - 1]}`} close={closePanel}>
      <ul className="mt-2">
        {tasks.map((t) => {
          const done = isDone(t, life.did)
          return (
            <li key={t.text} className="flex min-h-14 items-center gap-3 border-b border-slate-200 py-2 last:border-0">
              <svg viewBox="0 0 24 24" className="size-7 shrink-0" role="img" aria-label={done ? 'Done' : 'Not done yet'}><circle cx="12" cy="12" r="10" fill={done ? '#2e7d4f' : 'none'} stroke="#2e7d4f" strokeWidth="2" />{done && <path d="M7.5 12.5l3 3 6-6.5" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />}</svg>
              <span><span className={`block font-bold ${done ? 'text-slate-500 line-through' : ''}`}>{t.text}</span><span className="text-sm text-slate-600">{t.need > 1 && !done ? `${progress(t, life.did)} of ${t.need}. ` : ''}{t.hint}</span></span>
            </li>
          )
        })}
      </ul>
      <p className="mt-3 text-sm text-slate-700">{left ? `Each one lifts your mood by ${LIFT}. Finish all three and the street chips in ${rand(BONUS)}. New ones tomorrow.` : 'All done. You’ll have three new ones tomorrow.'}</p>
      {life.stamps > 0 && <p className="mt-1 text-sm font-bold">Full days so far: {life.stamps}</p>}
    </Sheet>
  )
}

function Painting({ id, className }: { id: string; className: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => { const c = ref.current?.getContext('2d'); if (c) paintPicture(c, id, 0, 0, 160, 120) }, [id])
  return <canvas ref={ref} width={160} height={120} aria-hidden="true" className={className} />
}

/** Looking at a gallery's two pictures on a First Thursday. The picture itself hangs in the street behind this. */
function Gallery() {
  const life = useLife((s) => s.life)!, n = useLife((s) => s.gallery), k = useLife((s) => s.picture), { name, pictures } = GALLERIES[n], p = pictures[k], mine = has(life, p.id)
  return (
    <Sheet title={name} close={closePanel} closeLabel="Leave" low>
      <p className="mt-3 text-lg leading-tight font-bold">{p.name}</p>
      <p className="text-slate-600">{p.artist}</p>
      <p className="mt-2 leading-snug">{p.about}</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button className="min-h-12 rounded-full bg-slate-200 px-4 font-bold" onClick={() => useLife.setState({ picture: k ? 0 : 1 })}>See the other one</button>
        <button className={BUTTON} disabled={mine || life.cash < PRINT} onClick={() => buyThing(p.id)}>{mine ? 'It’s yours' : `Buy a print, ${rand(PRINT)}`}</button>
      </div>
      <p className="mt-3 text-sm text-slate-600">{mine ? 'It’s hanging over your bed.' : life.cash < PRINT ? `You have ${rand(life.cash)}. Looking is free.` : `A print goes over your bed. Visiting each gallery lifts your mood by ${VISIT.mood}.`}</p>
    </Sheet>
  )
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
            <button className={ROW} disabled={life.cash < meal.price || !canMake(life, meal)} onClick={() => choose(meal)}>
              <span>
                <span className="block font-bold">{meal.name}</span>
                <span className="text-sm text-slate-600">{!canMake(life, meal) ? 'Not while the power is off' : [['Food', meal.food], ['Energy', meal.energy], ['Mood', meal.mood]].filter(([, v]) => v).map(([n, v]) => `${n} +${v}`).join(', ')}</span>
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
        {option('Rest for two hours', `Energy +${napGain(life)}`, nap, life.time > 21 * 60)}
        {!dorm && life.decor.cooker && option('Cook something', 'Cheaper than eating out, but it takes time', () => open('cooker'))}
        {option('Phone home', life.phoned ? 'You’ve already phoned today' : 'Mood +14, takes 20 minutes', phone, life.phoned)}
        {!dorm && option(life.rentPaid ? 'Rent is paid for this week' : `Pay rent, ${rand(RENT)}`, life.rentPaid ? 'Next rent is due the Sunday after' : life.cash >= RENT ? 'Due Sunday night. Pay now and it’s done' : `You have ${rand(life.cash)}. It’s due Sunday night`, rent, life.rentPaid || life.cash < RENT)}
        {!dorm && option('Get dressed', 'Change your clothes and how you look', () => open('wardrobe'))}
        {!dorm && option('Move furniture', 'Put out or put away what you own', () => open('decor'))}
      </ul>
    </Sheet>
  )
}

const SLOTS: Record<Thing['slot'], string> = { top: 'Tops', legs: 'Trousers and skirts', shoes: 'Shoes', hat: 'Hats', bed: 'Bed', walls: 'Walls', rug: 'Rug', print: 'Picture', plant: 'Plant', lamp: 'Lamp', chair: 'Chair', cooker: 'Cooker', lights: 'Lights', music: 'Music' }
const swatch = (colour: number) => `#${colour.toString(16).padStart(6, '0')}`

/** The clothes and furniture shops, and changing what you already own. Tapping something shows it straight away. */
function Things({ title, kind, shop = false }: { title: string; kind: Thing['kind']; shop?: boolean }) {
  const life = useLife((s) => s.life)!, trying = useLife((s) => s.trying)
  const list = THINGS.filter((t) => t.kind === kind && (shop ? t.price > 0 && (t as Piece).gallery === undefined : has(life, t.id))), wanted = trying ? thing(trying) : undefined
  const inUse = (t: Thing) => (t.kind === 'clothes' ? life.outfit[t.slot] : life.decor[t.slot]) === t.id
  const slots = [...new Set(list.map((t) => t.slot))], left = wanted ? life.cash - wanted.price : 0
  const does = (t: Thing) => (t.kind === 'clothes' ? `Mood +${lift(t)} when you buy it` : [(t as Piece).cosy ? `Mood +${(t as Piece).cosy} every morning` : '', (t as Piece).extra ?? ''].filter(Boolean).join('. '))
  return (
    <Sheet title={title} close={closePanel} closeLabel={shop ? 'Leave' : 'Back'} low>
      <p className="mt-1 text-sm text-slate-600">{shop ? (kind === 'clothes' ? 'Tap something to try it on.' : 'Tap something to see it in your room.') : kind === 'clothes' ? 'Tap to change. You can buy more at Langstraat Vintage.' : 'Tap to put something out or away. You can buy more at Second Time Around.'}</p>
      {!shop && kind === 'clothes' && (
        <div className="mt-3 flex items-center gap-1.5" role="group" aria-label="Your body">
          {(['man', 'woman'] as const).map((shape) => <button key={shape} aria-pressed={life.self.shape === shape} className={`h-11 rounded-full px-4 font-bold ${life.self.shape === shape ? 'bg-ink text-white' : 'bg-slate-200'}`} onClick={() => setSelf({ shape })}>{shape === 'man' ? 'Man' : 'Woman'}</button>)}
          {TONES.map((tone, skin) => <button key={tone} aria-label={`Skin tone ${skin + 1} of ${TONES.length}`} aria-pressed={life.self.skin === skin} className={`size-11 min-w-0 rounded-full border-4 ${life.self.skin === skin ? 'border-ink' : 'border-white'}`} style={{ background: swatch(tone) }} onClick={() => setSelf({ skin })} />)}
        </div>
      )}
      {slots.map((slot) => (
        <section key={slot} aria-label={SLOTS[slot]}>
          <h3 className="mt-3 text-sm font-bold text-slate-600">{SLOTS[slot]}</h3>
          <ul>
            {list.filter((t) => t.slot === slot).map((t) => {
              const mine = has(life, t.id), on = inUse(t), away = !shop && on && canPutAway(t)
              return (
                <li key={t.id}>
                  <button aria-pressed={shop ? trying === t.id : on} className={`${ROW} -mx-2 w-[calc(100%+1rem)]! px-2 ${trying === t.id ? 'rounded-lg bg-sun/30' : ''}`} onClick={() => (away ? putAway(t.id) : look(t.id))}>
                    <span className="flex items-center gap-3">
                      {(t as Piece).gallery !== undefined ? <Painting id={t.id} className="w-11 shrink-0 rounded-sm" /> : <span aria-hidden="true" className="size-8 shrink-0 rounded-full border border-slate-300" style={{ background: t.id === 'none' ? 'transparent' : swatch(t.kind === 'clothes' ? t.cut.colour : t.colour) }} />}
                      <span><span className="block leading-tight font-bold">{t.name}</span>{shop && !mine && <span className="text-sm leading-tight text-slate-600">{does(t)}</span>}</span>
                    </span>
                    <span className="shrink-0 font-bold">{shop && !mine ? rand(t.price) : on ? (t.kind === 'clothes' ? 'Wearing' : away ? 'Put away' : 'In use') : t.kind === 'clothes' ? 'Wear' : 'Put out'}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {wanted && (
        <div className="sticky -bottom-5 -mx-5 mt-3 -mb-5 border-t border-slate-200 bg-white p-4">
          <p role="status" className="text-sm text-slate-700">{left < 0 ? `You need ${rand(-left)} more for this.` : `You’d have ${rand(left)} left.${!life.rentPaid && left < RENT ? ` Rent is ${rand(RENT)} on Sunday.` : ''}`}</p>
          <button className={`${BUTTON} mt-2 w-full`} disabled={left < 0} onClick={() => buyThing(wanted.id)}>Buy for {rand(wanted.price)}</button>
        </div>
      )}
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

const NOTES: Record<number, string> = { 100: 'bg-[#2f6db0] text-white', 50: 'bg-[#a8323a] text-white', 20: 'bg-[#8a5a34] text-white', 10: 'bg-[#2e7d4f] text-white' }
const NUMBERS = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six']

/** Work as the gaatjie: fares and change on the move, calling people in at the stops. */
function Round() {
  const trip = useLife((s) => s.life!.trip!), reply = useLife((s) => s.reply), boarding = useLife((s) => s.boarding)
  const next = STOPS[stopAt(trip.stop + 1)].name, here = STOPS[stopAt(trip.stop)].name, left = waiting(trip)
  if (tripOver(trip) && !trip.hands.length) {
    return (
      <Sheet title="Round done">
        <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1.5 text-lg">
          <dt>{trip.carried} passengers at {rand(FARE)}</dt><dd className="text-right tabular-nums">{rand(trip.takings)}</dd>
          <dt>Your share</dt><dd className="text-right tabular-nums">{rand(shareOf(trip))}</dd>
          {trip.lost > 0 && <><dt>Extra change you gave</dt><dd className="text-right tabular-nums">−{rand(trip.lost)}</dd></>}
          <dt className="font-extrabold">You earned</dt><dd className="text-right font-extrabold tabular-nums">{rand(tripPay(trip))}</dd>
        </dl>
        <button className={`${BUTTON} mt-4 w-full`} onClick={finishTrip}>Take your pay</button>
      </Sheet>
    )
  }
  const title = trip.moving ? 'On the road' : `Stop ${trip.stop + 1} of ${ROUND}: ${here}`
  return (
    <Sheet title={trip.hands.length ? 'Collect the fares' : title}>
      <p className="mt-1 flex justify-between gap-3 text-sm font-semibold text-slate-600 tabular-nums">
        <span>{seated(trip)} of {SEATS} seats taken</span>
        {trip.moving ? <span>{next}, <Gap /></span> : <span>{rand(trip.takings)} collected</span>}
      </p>
      {trip.hands.length > 0 ? <Fares key={`${trip.stop}-${trip.hands.length}`} /> : trip.moving ? (
        <p role="status" className="mt-3 text-lg leading-snug">{reply || 'All the fares are in.'} Get ready to call at {next}.</p>
      ) : (
        <>
          <p role="status" className="mt-2 min-h-6 leading-snug text-slate-700">{reply || 'Shout for passengers, then tell Uncle Faiez to go.'}</p>
          <p className="mt-1 leading-snug">
            {seated(trip) >= SEATS ? 'The taxi is full.' : left ? <><b>{left}</b> {left === 1 ? 'person is' : 'people are'} still at the stop.</> : 'Nobody is left at the stop.'}
            {left > 0 && trip.calls >= PATIENCE && seated(trip) > 0 && ' The people inside want to go. Call again and someone may climb out.'}
          </p>
          <div className="mt-4 flex gap-2">
            <button className="min-h-14 flex-1 rounded-xl bg-sun px-2 py-2 leading-tight font-bold disabled:opacity-45" disabled={boarding || !canCall(trip)} onClick={callOut}>“Kaap! Kaap! Kaap!”</button>
            <button className="min-h-14 flex-1 rounded-xl bg-slate-200 px-2 py-2 leading-tight font-bold disabled:opacity-45" disabled={boarding} onClick={pullOff}>“Sharp, let’s go!”</button>
          </div>
        </>
      )}
    </Sheet>
  )
}

/** Metres to the next stop, kept up to date without redrawing the panel. */
function Gap() {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const show = () => { if (ref.current) ref.current.textContent = `${Math.round(compass.gap / 10) * 10} m` }
    // Not straight away: the taxi has only just been told where to go.
    const t = setInterval(show, 250)
    return () => clearInterval(t)
  }, [])
  return <span ref={ref} />
}

function Fares() {
  const trip = useLife((s) => s.life!.trip!), reply = useLife((s) => s.reply), hand = trip.hands[0]
  const [given, setGiven] = useState<number[]>([]), sum = given.reduce((a, b) => a + b, 0)
  return (
    <>
      <p role="status" className="mt-2 min-h-6 text-sm leading-snug text-slate-600">{!trip.moving && !hand.short ? 'Uncle Faiez is waiting. Finish the fares before anyone gets in.' : reply || `The fare is ${rand(FARE)} each. Tap the change, then hand it over.`}</p>
      <p className="mt-2 text-lg leading-snug">“{NUMBERS[hand.people]}, from <b>{rand(hand.given)}</b>.”</p>
      <div className="mt-3 grid grid-cols-7 gap-1">
        {MONEY.map((v) => (
          <button key={v} aria-label={`Add ${rand(v)}`} disabled={sum + v > 200} onClick={() => setGiven([...given, v])}
            className={`h-12 text-sm font-extrabold shadow-sm disabled:opacity-40 ${v >= 10 ? `rounded-md ${NOTES[v]}` : 'mx-auto w-12 max-w-full rounded-full border-2 border-[#a98d45] bg-[#e4d9b4] text-ink'}`}>{rand(v)}</button>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <button className="min-h-12 rounded-xl bg-slate-200 px-4 font-bold disabled:opacity-45" disabled={!given.length} onClick={() => setGiven(given.slice(0, -1))}>Take back</button>
        <button className="min-h-12 flex-1 rounded-xl bg-sun px-2 font-bold tabular-nums disabled:opacity-45" disabled={!sum && changeFor(hand) > 0} onClick={() => { handBack(sum); setGiven([]) }}>Hand over {rand(sum)}</button>
      </div>
    </>
  )
}

const PICK = 'min-h-11 flex-1 rounded-xl px-1 py-1.5 text-sm leading-tight font-bold sm:text-base'
/** Work as the barista: put the order together, then stop the machine at the right moment. */
function Cart() {
  const bar = useLife((s) => s.life!.bar!), first = useLife((s) => s.life!.week === 1 && !s.life!.ledger.some((e) => e.kind === 'wage')), reply = useLife((s) => s.reply), brewing = useLife((s) => s.brewing)
  if (barOver(bar)) {
    return (
      <Sheet title="Shift done">
        <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1.5 text-lg">
          <dt>Pay for the shift</dt><dd className="text-right tabular-nums">{rand(BASE_PAY)}</dd>
          <dt>Tips from {bar.tips.length} {bar.tips.length === 1 ? 'customer' : 'customers'}</dt><dd className="text-right tabular-nums">{rand(barPay(bar) - BASE_PAY)}</dd>
          <dt className="font-extrabold">You earned</dt><dd className="text-right font-extrabold tabular-nums">{rand(barPay(bar))}</dd>
        </dl>
        {reply && <p className="mt-3 text-slate-600">Last customer: {reply}</p>}
        <button className={`${BUTTON} mt-4 w-full`} onClick={finishBar}>Take your pay</button>
      </Sheet>
    )
  }
  return (
    <Sheet title={`Customer ${bar.served + 1} of ${CUSTOMERS}`}>
      <p role="status" className="mt-1 min-h-6 text-sm leading-snug text-slate-600">{reply || 'Make what they ask for. A good cup earns a better tip.'}</p>
      <p className="mt-1 text-lg leading-snug">“{bar.order.line}”</p>
      {brewing ? <Dial target={bar.order.target} seconds={bar.order.seconds} /> : <Order key={`${bar.served}-${bar.order.again}`} first={first && bar.served === 0} />}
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
function Dial({ target, seconds }: { target: number; seconds: number }) {
  const needle = useRef<HTMLDivElement>(null), at = useRef(0), held = useRef(false)
  // A finger going down stops the needle, and lifting it hands the cup over, so the tap can't land on what comes next.
  const stop = () => { if (at.current > 6) handCup(at.current) }
  useEffect(() => {
    let frame = 0, was = performance.now()
    const move = (now: number) => {
      // By what has been shown on screen, so a slow phone is never unfair.
      if (!useGame.getState().menu && !held.current) at.current = Math.min(100, at.current + (Math.min(100, Math.max(0, now - was)) / 10 / seconds))
      was = now
      if (needle.current) needle.current.style.left = `${at.current}%`
      if (at.current >= 100) handCup(100)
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

function Report() {
  const { report, lodging, time } = useLife((s) => s.life)!, r = report!, canSave = useLife((s) => s.canSave)
  const lines: [string, number][] = [['Earned', r.earned], ['Food', -r.food], ['Taxis', -r.taxi], ['Dorm', -r.bed], ['Rent', -r.rent], ['Daily tasks', r.bonus ?? 0], ['Shopping and tips', -(r.things ?? 0)], ['Clinic', -(r.clinic ?? 0)]]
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
