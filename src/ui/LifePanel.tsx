import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { paintPicture } from '../life/art'
import { BUYOUT, HOMES } from '../life/path'
import { FINALE } from '../life/chapters'
import { PARTY, moveCost, partyBlock } from '../life/grow'
import { EATERIES, RESTAURANT } from '../city/listing'
import { EATS } from '../life/eats'
import { GALLERIES, PRINT, VISIT } from '../life/nights'
import { BONUS, LIFT, isDone, progress, tasksFor } from '../life/tasks'
import { shareOf, tripOver, tripPay } from '../life/gaatjie'
import type { Trip } from '../life/gaatjie'
import { DAYS, DORM, MENUS, RENT, canMake, canSleep, clock, has, hiring, napGain, priceOf, raise, rand, rentOf, shiftOver, shiftPay } from '../life/rules'
import type { Life, Meal, Shift, Week } from '../life/rules'
import type { SpotId } from '../life/places'
import { THINGS, canPutAway, lift, thing } from '../life/things'
import type { Piece, Thing } from '../life/things'
import { bed, buyHome, buyThing, callOut, cook, look, moveUp, open, putAway, setSelf, closePanel, doneReading, finishShift, finishTrip, handBack, nap, order, phone, pullOff, rent, serve, shop, throwParty, useLife } from '../life/store'
import { Cart } from './Cart'
import { BodyChoices } from './Creator'
import { RoundDone, Working } from './Fares'
import { Selling, StallDone } from './Selling'
import { BUTTON } from './LifeHud'
import { Sheet } from './Sheet'
import { ChapterDone, Goals, Show } from './Goals'
import { Talk } from './Talk'
import { Trade } from './Trade'

const ROW = 'flex min-h-14 w-full items-center justify-between gap-4 border-b border-slate-200 py-2 text-left last:border-0 disabled:opacity-45'

export function LifePanel() {
  const life = useLife((s) => s.life)!, panel = useLife((s) => s.panel)
  if (life.report) return <Report />
  if (panel === 'fruit') return <Sheet title="Fruit and snacks" close={closePanel} closeLabel="Leave"><MyMenu meals={MENUS.fruit} choose={shop} /></Sheet>
  if (panel === 'till' || panel === 'seat') return <Eatery sitting={panel === 'seat'} />
  if (panel === 'braai') return <Sheet title="Boerie rolls" close={closePanel} closeLabel="Leave"><MyMenu meals={MENUS.braai} choose={shop} /></Sheet>
  if (panel === 'gallery') return <Gallery />
  if (panel === 'today') return <Today />
  if (panel === 'goals') return <Goals />
  if (panel === 'talk') return <Talk />
  if (panel === 'chapter' && life.path.news >= 0) return <ChapterDone />
  if (panel === 'mine' || panel === 'shop') return <Trade at={panel} />
  if (panel === 'table') return <Table />
  if (panel === 'room' || panel === 'dorm') return <Bed dorm={panel === 'dorm'} />
  if (panel === 'clothes') return <Things title="Langstraat Vintage" kind="clothes" shop />
  if (panel === 'furniture') return <Things title="Second Time Around" kind="room" shop />
  if (panel === 'wardrobe') return <Things title="Get dressed" kind="clothes" />
  if (panel === 'decor') return <Things title="Your furniture" kind="room" />
  if (panel === 'cooker') return <Sheet title="Cook something" close={closePanel} closeLabel="Back"><MyMenu meals={MENUS.cooker} choose={cook} /></Sheet>
  if (panel === 'taxi' && life.trip) return <Round trip={life.trip} />
  if (panel === 'stall' && life.shift) return <Stall shift={life.shift} />
  if (panel === 'coffee' && life.bar) return <Cart />
  return null
}

/** Work that can only be started at some hours. */
const JOBS: SpotId[] = ['stall', 'crew', 'cart']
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
              {!done && !(JOBS.includes(t.spot!) && !hiring(life.time).includes(t.spot as never)) && <span className="ml-auto shrink-0"><Show spot={t.spot} /></span>}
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

/** One of the places to eat. At the till you take it with you. At a table it is brought over. */
function Eatery({ sitting }: { sitting: boolean }) {
  const place = useLife((s) => s.place), coming = useLife((s) => s.order), { name, kitchen } = EATERIES[place]
  return (
    <Sheet title={name} close={closePanel} closeLabel={sitting ? 'Stand up' : 'Leave'} low={sitting}>
      {coming ? <p role="status" className="mt-3 pb-2 text-lg leading-snug">{coming.stage === 'cooking' ? 'They’re getting it ready: ' : 'You’re having: '}<b>{coming.meal.name}</b>.</p>
        : <MyMenu meals={EATS[kitchen]} choose={sitting ? order : shop} />}
    </Sheet>
  )
}

function Table() {
  const coming = useLife((s) => s.order)
  return (
    <Sheet title={RESTAURANT} close={closePanel} closeLabel="Stand up">
      {coming ? (
        <p role="status" className="mt-3 pb-2 text-lg leading-snug">{coming.stage === 'cooking' ? <>“Coming right up, my darling.” Your <b>{coming.meal.name.toLowerCase()}</b> is on its way.</> : <>You take your time over the <b>{coming.meal.name.toLowerCase()}</b>.</>}</p>
      ) : <MyMenu meals={MENUS.table} choose={order} />}
    </Sheet>
  )
}

function MyMenu({ meals, choose }: { meals: Meal[]; choose: (meal: Meal) => void }) {
  const life = useLife((s) => s.life)!
  return <Menu meals={meals} choose={choose} cash={life.cash} food={life.food} can={(meal) => canMake(life, meal)} />
}
export function Menu({ meals, choose, cash, food, can }: { meals: Meal[]; choose: (meal: Meal) => void; cash: number; food: number; can: (meal: Meal) => boolean }) {
  const [had, setHad] = useState('')
  return (
    <>
      {/* The bars are out of sight on a phone, so this says how hungry they are and that the last tap bought something. */}
      <p role="status" className="mt-1 text-sm text-slate-600">{had && <b className="text-ink">You had: {had}. </b>}Food is at {Math.round(food)} of 100.</p>
      <ul className="mt-2">
        {meals.map((meal) => (
          <li key={meal.name}>
            <button className={ROW} disabled={cash < meal.price || !can(meal)} onClick={() => { choose(meal); setHad(meal.name) }}>
              <span>
                <span className="block font-bold">{meal.name}</span>
                <span className="text-sm text-slate-600">{!can(meal) ? 'Not while the power is off' : [['Food', meal.food], ['Energy', meal.energy], ['Mood', meal.mood]].filter(([, v]) => v).map(([n, v]) => `${n} +${v}`).join(', ')}</span>
              </span>
              <span className="text-lg font-bold">{rand(meal.price)}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}

export const option = (name: string, detail: string, act: () => void, off = false) => (
  <li key={name}><button className={ROW} disabled={off} onClick={act}><span><span className="block font-bold">{name}</span><span className="text-sm text-slate-600">{detail}</span></span></button></li>
)
function Bed({ dorm }: { dorm: boolean }) {
  const life = useLife((s) => s.life)!, sleepy = canSleep(life), { home, owned, chapter } = life.path, up = HOMES[home + 1], cost = moveCost(life), due = rentOf(life), party = partyBlock(life)
  return (
    <Sheet title={dorm ? 'Backpackers dorm' : HOMES[home].name} close={closePanel} closeLabel="Go out">
      <ul className="mt-2">
        {option('Sleep until morning', !sleepy ? 'You can turn in after 18:00, or when you’re worn out' : dorm ? (life.cash >= DORM ? `${rand(DORM)} for the bed. You won’t sleep as well as in your own room` : 'You can’t pay, so they let you have the couch') : 'Fills your energy', () => bed(), !sleepy)}
        {option('Rest for two hours', `Energy +${napGain(life)}`, nap, life.time > 21 * 60)}
        {!dorm && (life.decor.cooker || home > 0) && option('Cook something', 'Cheaper than eating out, but it takes time', () => open('cooker'))}
        {option('Phone home', life.phoned ? 'You’ve already phoned today' : 'Mood +14, takes 20 minutes', phone, life.phoned)}
        {!dorm && !owned && option(life.rentPaid ? 'Rent is paid for this week' : `Pay rent, ${rand(due)}`, life.rentPaid ? 'Next rent is due the Sunday after' : life.cash >= due ? 'Due Sunday night. Pay now and it’s done' : `You have ${rand(life.cash)}. It’s due Sunday night`, rent, life.rentPaid || life.cash < due)}
        {!dorm && option('Get dressed', 'Change your clothes and how you look', () => open('wardrobe'))}
        {!dorm && option('Move furniture', 'Put out or put away what you own', () => open('decor'))}
        {!dorm && up && option(`Move to ${up.name.toLowerCase()}, ${rand(cost)}`, `${up.about} ${rand(up.rent)} a week from then on.${life.cash < cost ? ` You have ${rand(life.cash)}.` : ''}`, moveUp, life.cash < cost)}
        {!dorm && home === 2 && !owned && option(`Buy your home, ${rand(BUYOUT)}`, `No more rent, ever.${life.cash < BUYOUT ? ` You have ${rand(life.cash)}.` : ''}`, buyHome, life.cash < BUYOUT)}
        {!dorm && chapter > FINALE && option(`Throw a street party, ${rand(PARTY)}`, party ?? 'Tonight on Church Street, with the band and the braai', throwParty, !!party)}
      </ul>
    </Sheet>
  )
}

const SLOTS: Record<Thing['slot'], string> = { top: 'Tops', legs: 'Trousers and skirts', shoes: 'Shoes', hat: 'Hats', bed: 'Bed', walls: 'Walls', rug: 'Rug', print: 'Picture', plant: 'Plant', lamp: 'Lamp', chair: 'Chair', cooker: 'Cooker', lights: 'Lights', music: 'Music', sofa: 'Sofa', dining: 'Table', shelf: 'Bookshelf', jungle: 'Big plant', scope: 'Telescope' }
const swatch = (colour: number) => `#${colour.toString(16).padStart(6, '0')}`

/** The clothes and furniture shops, and changing what you already own. Tapping something shows it straight away. */
function Things({ title, kind, shop = false }: { title: string; kind: Thing['kind']; shop?: boolean }) {
  const life = useLife((s) => s.life)!, trying = useLife((s) => s.trying)
  const list = THINGS.filter((t) => t.kind === kind && (shop ? t.price > 0 && !t.prize && (t as Piece).gallery === undefined : has(life, t.id))), wanted = trying ? thing(trying) : undefined
  const tooBig = (t: Thing) => t.kind === 'room' && (t.floor ?? 0) > life.path.home
  const inUse = (t: Thing) => (t.kind === 'clothes' ? life.outfit[t.slot] : life.decor[t.slot]) === t.id
  const slots = [...new Set(list.map((t) => t.slot))], left = wanted ? life.cash - priceOf(life, wanted) : 0
  const does = (t: Thing) => (t.kind === 'clothes' ? `Mood +${lift(t)} when you buy it` : [(t as Piece).cosy ? `Mood +${(t as Piece).cosy} every morning` : '', (t as Piece).extra ?? ''].filter(Boolean).join('. '))
  return (
    <Sheet title={title} close={closePanel} closeLabel={shop ? 'Leave' : 'Back'} low>
      <p className="mt-1 text-sm text-slate-600">{shop ? (kind === 'clothes' ? 'Tap something to try it on.' : 'Tap something to see it in your room.') : kind === 'clothes' ? 'Tap to change. You can buy more at Langstraat Vintage.' : 'Tap to put something out or away. You can buy more at Second Time Around.'}</p>
      {!shop && kind === 'clothes' && <BodyChoices self={life.self} change={setSelf} />}
      {slots.map((slot) => (
        <section key={slot} aria-label={SLOTS[slot]}>
          <h3 className="mt-3 text-sm font-bold text-slate-600">{SLOTS[slot]}</h3>
          <ul>
            {list.filter((t) => t.slot === slot).map((t) => {
              const mine = has(life, t.id), on = inUse(t), away = !shop && on && canPutAway(t)
              return (
                <li key={t.id}>
                  <button disabled={tooBig(t)} aria-pressed={shop ? trying === t.id : on} className={`${ROW} -mx-2 w-[calc(100%+1rem)]! px-2 ${trying === t.id ? 'rounded-lg bg-sun/30' : ''}`} onClick={() => (away ? putAway(t.id) : look(t.id))}>
                    <span className="flex items-center gap-3">
                      {(t as Piece).gallery !== undefined ? <Painting id={t.id} className="w-11 shrink-0 rounded-sm" /> : <span aria-hidden="true" className="size-8 shrink-0 rounded-full border border-slate-300" style={{ background: t.id === 'none' ? 'transparent' : swatch(t.kind === 'clothes' ? t.cut.colour : t.colour) }} />}
                      <span><span className="block leading-tight font-bold">{t.name}</span>{shop && !mine && <span className="text-sm leading-tight text-slate-600">{tooBig(t) ? `Needs ${HOMES[(t as Piece).floor!].name.toLowerCase()}` : does(t)}</span>}</span>
                    </span>
                    <span className="shrink-0 font-bold">{shop && !mine ? rand(priceOf(life, t)) : on ? (t.kind === 'clothes' ? 'Wearing' : away ? 'Put away' : 'In use') : t.kind === 'clothes' ? 'Wear' : 'Put out'}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {wanted && (
        <div className="sticky -bottom-5 -mx-5 mt-3 -mb-5 border-t border-slate-200 bg-white p-4">
          <p role="status" className="text-sm text-slate-700">{left < 0 ? `You need ${rand(-left)} more for this.` : `You’d have ${rand(left)} left.${!life.rentPaid && left < rentOf(life) ? ` Rent is ${rand(rentOf(life))} on Sunday.` : ''}`}</p>
          <button className={`${BUTTON} mt-2 w-full`} disabled={left < 0} onClick={() => buyThing(wanted.id)}>Buy for {rand(priceOf(life, wanted))}</button>
        </div>
      )}
    </Sheet>
  )
}

function Stall({ shift }: { shift: Shift }) {
  const more = useLife((s) => (shift.own ? 0 : raise(s.life!, 'stall', shiftPay(shift))))
  if (shiftOver(shift)) return <StallDone own={shift.own} raise={more} pay={shiftPay(shift) + more} from={shift.sales.length} done={finishShift} button={shift.own ? 'Pack up the table' : 'Take your pay'} />
  return <Selling shift={shift} say={serve} />
}

/** Work as the gaatjie, on your own. */
function Round({ trip }: { trip: Trip }) {
  const more = useLife((s) => raise(s.life!, 'taxi', tripPay(trip)))
  if (tripOver(trip) && !trip.hands.length) return <RoundDone pay={tripPay(trip) + more} raise={more} carried={trip.carried} detail={{ takings: trip.takings, share: shareOf(trip), lost: trip.lost }} done={finishTrip} button="Take your pay" />
  return <Working trip={trip} call={callOut} go={pullOff} give={handBack} />
}

function Report() {
  const { report, lodging, time, path } = useLife((s) => s.life)!, canSave = useLife((s) => s.canSave)
  return <WeekReport report={report!} lodging={lodging} path={path} done={doneReading}>It’s {DAYS[0]}, {clock(time)}. {canSave ? 'Your progress is saved in this browser.' : 'This browser won’t save your progress.'}</WeekReport>
}
export function WeekReport({ report: r, lodging, path: { home, owned }, done, children }: { report: Week; lodging: Life['lodging']; path: Pick<Life['path'], 'home' | 'owned'>; done: () => void; children?: ReactNode }) {
  const lines: [string, number][] = [['Earned', r.earned], ['Food', -r.food], ['Taxis', -r.taxi], ['Dorm', -r.bed], ['Rent', -r.rent], ['Daily tasks', r.bonus ?? 0], ['Shopping and tips', -(r.things ?? 0)], ['Clinic', -(r.clinic ?? 0)], ['Your own sales', r.sales ?? 0], ['Goods and your business', -(r.stock ?? 0)], ['Moving home', -(r.home ?? 0)]]
  return (
    <Sheet title={r.kept ? `You made it through week ${r.week}` : `Week ${r.week}: you lost the room`}>
      <p className="mt-1 text-slate-700">{r.down ? `You couldn’t pay for the bigger home, so you’re back in your old room at ${rand(RENT)} a week.` : r.kept ? (owned ? 'No rent to pay: this home is yours.' : `The rent is paid and the ${HOMES[home].short} is yours for another week.`) : `You couldn’t pay the ${rand(RENT)} rent. You have a dorm bed for ${rand(DORM)} a night until you can pay a week up front.`}</p>
      <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1 tabular-nums">
        {lines.filter(([, v]) => v).map(([name, v]) => <div key={name} className="contents"><dt>{name}</dt><dd className="text-right">{v < 0 ? `−${rand(-v)}` : rand(v)}</dd></div>)}
        <dt className="border-t border-slate-300 pt-1 text-lg font-extrabold">In your pocket</dt><dd className="border-t border-slate-300 pt-1 text-right text-lg font-extrabold">{rand(r.cash)}</dd>
      </dl>
      <button className={`${BUTTON} mt-4 w-full`} onClick={done}>{lodging === 'room' ? `Start week ${r.week + 1}` : 'Try to get it back'}</button>
      {children && <p className="mt-2 text-center text-sm text-slate-600">{children}</p>}
    </Sheet>
  )
}
