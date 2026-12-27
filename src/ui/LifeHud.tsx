import { useCallback, useEffect, useRef } from 'react'
import { EATERIES } from '../city/listing'
import { eatingAt } from '../life/places'
import type { SpotId } from '../life/places'
import { DAYS, FAR, FARE, RENT, clock, fareOf, goal, rand, rentOf, storeOpen } from '../life/rules'
import type { Goal, Life } from '../life/rules'
import { forecast } from '../life/weather'
import { NIGHT, isNightOut, isParty, openNow } from '../life/nights'
import { isDone, tasksFor } from '../life/tasks'
import { aboard, open, rank, leaveCar, skipRide, stand, climb, talkTo, use, useLife } from '../life/store'
import { CHAPTERS, SPOTS, chapterOf, stepDone } from '../life/chapters'
import { labelOf } from '../life/label'
import { HOMES, bondOf, dayNumber } from '../life/path'
import { PEOPLE, PERSON_IDS } from '../life/stories'
import { STOPS } from '../life/route'
import { browsing, useGame } from '../store'
import { readFor } from '../shared/reading'
import { picked, useAtlas } from '../map/atlas'
import { Coach, TIP } from './Coach'
import { DUE, HIRE, OUT, TOLL, cantHire, isSunset } from '../life/coast'
import { DriveTip } from './Dash'
import { LAST_DOWN, TICKET, byFoot, cantClimb, cantWalk, climbed, closed as cableShut, ridesDown } from '../life/peak'
import { LifePanel } from './LifePanel'
import { PhoneTop } from './PhoneTop'
import { useCompass } from './compass'

export const BUTTON = 'min-h-12 rounded-full bg-sun px-6 font-bold text-ink shadow-md disabled:opacity-50'

export function LifeHud({ touch }: { touch: boolean }) {
  const life = useLife((s) => s.life)!, note = useLife((s) => s.note), dawn = useLife((s) => s.dawn), panel = useLife((s) => s.panel), canSave = useLife((s) => s.canSave), won = useLife((s) => s.won), aim = useLife((s) => s.aim)
  const here = useGame((s) => s.street), street = useLife((s) => s.car) ? '' : here, riding = useLife((s) => aboard(s))
  const { outage, windy } = forecast(life.week, life.day)
  const news = !outage || life.time >= outage.to ? '' : life.time >= outage.from ? `Power off until ${clock(outage.to)}` : `Load-shedding ${clock(outage.from)} to ${clock(outage.to)}`
  const chapter = chapterOf(life), tasks = tasksFor(life.week, life.day), done = tasks.filter((t) => isDone(t, life.did)).length
  const night = isNightOut(life) && life.time < NIGHT.closes ? (openNow(life) ? `${isParty(life) ? 'Your street party' : 'First Thursdays'} until ${clock(NIGHT.closes)}` : `${isParty(life) ? 'Your street party' : 'First Thursdays'} from ${clock(NIGHT.opens)}`) : ''
  const due = rentOf(life), low = life.cash < due && !life.rentPaid
  const rent = life.path.owned ? 'Your own home' : life.rentPaid ? 'Rent paid' : low ? `Rent ${rand(due)} due Sunday` : 'Rent is ready to pay'
  const today = !life.report && <button className="pointer-events-auto flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3 text-ink shadow-md" aria-label={`Today’s tasks, ${done} of ${tasks.length} done`} onClick={(e) => { e.currentTarget.blur(); if (!aboard()) open('today') }}>Today {tasks.map((t) => <span key={t.text} aria-hidden="true" className={`size-3 rounded-full border-2 border-[#2e7d4f] ${isDone(t, life.did) ? 'bg-[#2e7d4f]' : ''}`} />)}</button>
  const goals = !life.report && <button className="pointer-events-auto flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3 text-ink shadow-md" aria-label={`Your goals, chapter ${Math.min(CHAPTERS.length, life.path.chapter + 1)} of ${CHAPTERS.length}`} onClick={(e) => { e.currentTarget.blur(); if (!aboard()) open('goals') }}>Goals {chapter && <span className="font-normal tabular-nums" aria-hidden="true">{chapter.steps.filter((s) => stepDone(life, s)).length} of {chapter.steps.length}</span>}</button>
  const events = <>{night && <span className="rounded bg-[#8c1f5c] px-2.5 py-1 text-white">{night}</span>}{news && <span className="rounded bg-ink/80 px-2.5 py-1 text-white">{news}</span>}{windy && <span className="rounded bg-ink/80 px-2.5 py-1 text-white">South-easter blowing</span>}</>
  const to = useAtlas((s) => picked(s)), place = to && labelOf(to, life), next = goal(life), peak = useLife((s) => s.area === 'mountain' || s.area === 'coast'), road = useLife((s) => s.area === 'coast'), watching = useLife((s) => !!s.car || s.resting), free = !place && (peak ? !aim : !!next.free), text = watching ? '' : place ?? (peak && !aim ? (road ? 'Enjoy the drive' : 'Enjoy the view') : aimed(next, aim, life)), lesson = !panel && !riding && !life.report && (road ? !watching && <DriveTip touch={touch} /> : isNew(life) ? <Coach touch={touch} last={touch ? 'Follow the arrow to the yellow light. Tap Run to go faster.' : 'Follow the arrow to the yellow light. Hold Shift to run, and press Space to jump.'} /> : touch && firstDay(life) && life.shiftsToday && !peeked ? <p role="status" className={TIP}>Tap your money to see your goals and today’s tasks.</p> : null)
  return (
    <>
      {touch ? <PhoneTop life={life} target={panel ? '' : text} free={free} lesson={lesson} opened={() => { peeked = true }}>
        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          <p className="w-full">{rent}</p>
          <div className="grid w-full grid-cols-3 gap-3"><Need name="Food" value={life.food} /><Need name="Energy" value={life.energy} /><Need name="Mood" value={life.mood} /></div>
          {!panel && today}{!panel && goals}{events}
          {!canSave && <p className="w-full">This browser won’t save your progress.</p>}
        </div>
      </PhoneTop> : <div className="pointer-events-none absolute inset-x-0 top-0 z-10 p-4 pr-24">
        <div className="flex w-fit max-w-full flex-col gap-2 rounded-xl bg-ink/80 px-4 py-3 text-white shadow-md">
          <p className="flex flex-wrap items-baseline gap-x-4 tabular-nums">
            <span className="text-2xl leading-none font-extrabold">{rand(life.cash)}</span>
            <span className="font-semibold">{DAYS[life.day - 1].slice(0, 3)} {clock(life.time)}</span>
            <span className="text-sm text-white/80">{rent}</span>
          </p>
          <div className="grid min-w-56 grid-cols-3 gap-3">
            <Need name="Food" value={life.food} /><Need name="Energy" value={life.energy} /><Need name="Mood" value={life.mood} />
          </div>
        </div>
        {!panel && text && (free ? <Free text={text} /> : <Target text={text} />)}
        {!panel && <div className="mt-2 flex flex-wrap items-center gap-2 text-sm font-semibold">
          {today}{goals}
          {street && <span className="rounded border border-white bg-[#0b5d3b] px-2.5 py-0.5 font-bold text-white shadow">{street}</span>}
          {events}</div>}
        {!canSave && <p className="mt-2 w-fit rounded bg-ink/80 px-2.5 py-1 text-sm text-white">This browser won’t save your progress.</p>}
        {/* Under the rest, so nothing is ever hidden behind a message. It reaches past the buttons on the right. */}
        <div className="-mr-20 flex flex-col items-center gap-2 pt-3">
          {note && <p key={note.id} role="status" className="note w-fit max-w-sm rounded-lg bg-white px-4 py-2.5 text-center font-semibold shadow-lg" style={{ animationDuration: `${readFor(note.text)}ms` }}>{note.text}</p>}
          {won && <p key={won.id} role="status" className="note w-fit max-w-sm rounded-lg bg-[#2e7d4f] px-4 py-2.5 text-center font-bold text-white shadow-lg">{won.text}</p>}
        </div>
      </div>}
      {!panel && !life.report && <Action touch={touch} />}
      {!touch && lesson}
      <LifePanel />
      {dawn && <div key={dawn.id} className="dawn pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-black text-3xl font-bold text-white">{dawn.text}</div>}
    </>
  )
}

/** Says which place the arrow means, so nobody has to guess what "a shift" is. */
function aimed({ text, spot, id }: Goal, aim: SpotId | null, life: Life) {
  if (aim === 'town') return 'Taxi back to Long Street'
  if (aim === 'up') return byFoot(life) ? 'Walk up the mountain' : 'Take the cable car up'
  if (aim === 'down') return 'The cable car down'
  if (aim === 'booth') return 'The toll plaza'
  if (aim === 'lookout') return life.time > OUT.to ? 'Watch the sunset at the lookout' : 'Chapman’s Peak lookout'
  if (aim === 'noordhoek') return 'On to Noordhoek'
  if (aim === 'hout') return 'Back to Hout Bay'
  if (aim === 'bench') return 'Watch the sun go down'
  if (id) return text
  const place = spot === 'work' ? { stall: 'Auntie Joy’s stall', crew: 'Uncle Faiez’s taxi', cart: 'the coffee cart' }[aim as string] : spot === 'cafe' ? aim === 'fruit' ? 'the fruit stall' : EATERIES[(aim && eatingAt(aim)?.place) ?? -1]?.name : undefined
  if (!place) return text
  return spot === 'cafe' ? `${text} at ${place}` : text.startsWith('Work another') ? `Work again at ${place}` : `${text} at ${place}`
}

const firstDay = (life: Life) => life.week === 1 && life.day === 1
const isNew = (life: Life) => firstDay(life) && !life.shiftsToday
/** They have looked behind the money once, where the goals are on a phone. */
let peeked = false
/** Below this a need is called low. */
export const LOW = 25
function Need({ name, value }: { name: string; value: number }) {
  const low = value < LOW
  return (
    <div role="meter" aria-label={name} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100} className="min-w-0 sm:w-24">
      <p className="flex justify-between text-xs font-semibold"><span>{name}</span>{low && <span>Low</span>}</p>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/25"><div className={`h-full rounded-full ${low ? 'bg-[#ff6b4a]' : 'bg-white'}`} style={{ width: `${value}%` }} /></div>
    </div>
  )
}

/** What to do next, how far, and which way. */
function Target({ text }: { text: string }) {
  const { arrow, gap } = useCompass()
  return (
    <p className="mt-2 flex w-fit items-center gap-2 rounded-xl bg-sun px-3 py-1.5 font-semibold text-ink shadow-md">
      <svg ref={arrow} viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden="true"><path d="M12 2l7 19-7-4.5L5 21z" fill="currentColor" /></svg>
      <span>{text}</span><span ref={gap} className="font-normal whitespace-nowrap tabular-nums" />
    </p>
  )
}

/** In place of the arrow when there is nowhere to be. */
export function Free({ text }: { text: string }) {
  return <button className="pointer-events-auto mt-2 flex min-h-9 w-fit items-center rounded-xl bg-sun px-3 py-1.5 text-left text-sm leading-tight font-semibold text-ink shadow-md" onClick={(e) => { e.currentTarget.blur(); if (!aboard()) open('today') }}><span>{text}. <span className="underline underline-offset-2">See ideas</span></span></button>
}

const VERBS: Partial<Record<SpotId, string>> = { home: 'Go to your room', bench: 'Sit and watch the view', dorm: 'Go into the dorm', clothes: 'Look at clothes', furniture: 'Look at furniture', fruit: 'Buy a snack', stall: 'Work a shift', crew: 'Work as the gaatjie', cart: 'Work as the barista', moment: 'Talk', braai: 'Buy something to eat', band: 'Tip the band R10', mine: 'Look at the pitch', shop: 'Look at the shop', lookout: 'Sit on the wall', booth: `Pay the toll, ${rand(TOLL)}`, hout: 'Give the car back', noordhoek: 'Give the car back' }

/** Quieter than the others: most people will want to look out of the window. */
export const SKIP = 'min-h-12 rounded-full bg-white px-5 font-bold text-ink shadow-md'
/** The one button for whatever is in reach. E or Enter presses it too. */
function Action({ touch }: { touch: boolean }) {
  const { near, waiting, hired, taxiHere, riding, off, nextStop, life, far, car, resting } = useLife(), rides = aboard() || resting, area = useLife((s) => s.area), fare = life ? fareOf(life) : FARE
  // What a place offers is said for a moment. What someone is waiting for stays.
  let text = '', hint = '', act: (() => void) | null = null, walk = false
  if (far) { text = 'Skip the ride'; act = skipRide }
  else if (car) { text = 'Skip the ride'; act = leaveCar }
  else if (resting) { text = 'Stand up'; act = stand; hint = 'Time goes faster while you sit' }
  else if (riding >= 0) {
    if (off === -1) { text = 'Short left, driver!'; hint = nextStop >= 0 ? `Next stop: ${STOPS[nextStop].name}` : ''; act = () => useLife.setState({ off: -2 }) }
    else hint = `Stopping at ${STOPS[off >= 0 ? off : Math.max(0, nextStop)].name}`
  } else if (hired) {
    if (taxiHere) { text = 'Start the round'; act = () => rank.hire(waiting) } else hint = 'Your taxi is on its way. Wait here.'
  } else if (taxiHere) { text = fare ? `Get in for ${rand(fare)}` : 'Get in, no charge'; act = () => rank.board(waiting) }
  else if (waiting >= 0) hint = 'Waiting for a taxi. Stay by the sign.'
  else if (near) {
    text = VERBS[near] ?? (near.startsWith('till') ? 'Order something' : /^(table|seat)/.test(near) ? 'Sit down' : near.startsWith('gallery') ? 'Look at the pictures' : 'Wait for a taxi')
    if (near === 'home' && life?.lodging === 'dorm') text = `Get your room back for ${rand(life ? rentOf(life) : RENT)}`
    if (near.startsWith('stop')) hint = Number(near.slice(4)) < 4 ? 'Goes up Long Street, then back down Loop' : 'Goes down Loop Street, then back up Long'
    if (near === 'seapoint' || near === 'town') { text = near === 'town' ? `Taxi to Long Street for ${rand(Math.min(fare, life?.cash ?? fare))}` : `Taxi to Sea Point for ${rand(fare)}`; hint = near === 'town' ? `About ${FAR} minutes, back to ${area === 'mountain' ? 'Long and Dorp' : 'Long and Castle'}` : `The promenade and the beach, about ${FAR} minutes away` }
    if (near === 'mountain') { text = `Taxi to Table Mountain for ${rand(fare)}`; hint = (life && cableShut(life)) || `The cable car is ${rand(TICKET)} more, or walk up for free` }
    if (near === 'mountain' && life && life.cash < fare) { text = 'Walk there, free'; hint = cantWalk(life) ?? `The taxi is ${rand(fare)}. On foot it’s an hour and 20 minutes` }
    if (near === 'up' && life) { text = cableShut(life) ? 'Read the notice' : `Cable car up for ${rand(TICKET)}`; hint = cableShut(life) ?? `Last car down at ${clock(LAST_DOWN)}`; walk = !byFoot(life) && !cantClimb(life) }
    if (near === 'up' && life && byFoot(life)) { text = 'Walk up, free'; hint = cantClimb(life) ?? `The cable car is ${rand(TICKET)}. The steps take two and a half hours` }
    if (near === 'down') { text = 'Cable car down'; hint = `Last car at ${clock(LAST_DOWN)}. Your ticket covers it` }
    if (near === 'down' && life && climbed(life)) { const lift = ridesDown(life); text = lift ? 'Cable car down, free' : 'Walk down'; hint = lift ? 'The guide has kept you a place' : 'An hour and a half. At dusk, walkers ride down for free' }
    if (near === 'mine' && life?.path.shop) text = 'Your stall'
    if (near === 'shop' && life?.path.shop?.shop) text = 'Your shop'
    if (near === 'home' && life?.lodging === 'room') text = `Go to your ${HOMES[life.path.home].short}`
    if (near === 'crew') hint = 'Call people in, collect fares, give change'
    if (near.startsWith('gallery')) hint = life?.did.includes(near) ? 'You’ve been here tonight, but look as long as you like' : 'Two pictures, and the stories behind them'
    if (near === 'cart') hint = 'Take orders, make coffee, earn tips'
    if (near === 'hire') { text = `Hire a car for ${rand(HIRE)}`; hint = (life && cantHire(life)) || `Chapman’s Peak Drive, and ${rand(TOLL)} for the toll. Back by ${clock(DUE)}` }
    if (near === 'lookout' && life) hint = isSunset(life.time) ? 'The sun is going down' : life.time < OUT.to ? 'The sun goes down at about eight' : ''
    if (near === 'hout' || near === 'noordhoek') hint = `You’re back on Long Street in ${near === 'hout' ? 35 : 50} minutes`
    if (near === 'furniture') hint = 'See each piece in your own room before you buy it'
    act = () => use(near)
  }
  // Whoever is standing there may have time for a chat.
  const who = !rides && waiting < 0 && near && life ? PERSON_IDS.find((id) => SPOTS[id] === near && (id !== 'adams' || storeOpen(life.time))) : undefined, chatted = who && life && bondOf(life.path, who).chat === dayNumber(life)
  const now = useRef(act), talk = useRef(who)
  now.current = act
  talk.current = who
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.code === 'KeyT' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && talk.current && !browsing()) { e.preventDefault(); return talkTo(talk.current) }
      if ((e.code !== 'KeyE' && e.code !== 'Enter') || e.repeat || !now.current || browsing() || e.target instanceof HTMLButtonElement) return
      e.preventDefault()
      now.current()
    }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [])
  // How tall the stack of buttons is, for whatever has to sit on top of it.
  const tall = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    const root = document.documentElement.style, seen = new ResizeObserver(() => root.setProperty('--acts', `${el.offsetHeight}px`))
    seen.observe(el)
    return () => { seen.disconnect(); root.removeProperty('--acts') }
  }, [])
  if (!text && !hint) return null
  return (
    <div ref={tall} className={`pointer-events-none absolute bottom-[max(2rem,env(safe-area-inset-bottom))] z-10 flex flex-col gap-2 ${touch && !rides ? 'right-5 max-w-[calc(100%-12.5rem)] short:max-w-[calc(100%-20rem)] items-end text-right' : 'inset-x-4 items-center text-center'}`}>
      {hint && <p key={hint} className={`rounded-lg bg-ink/80 px-3 py-1.5 text-sm font-semibold text-white ${touch && act && !rides ? 'note' : ''}`} style={{ animationDuration: `${readFor(hint)}ms` }}>{hint}</p>}
      {who && <button className={`${SKIP} pointer-events-auto`} onClick={(e) => { e.currentTarget.blur(); talkTo(who) }}>{chatted ? `Talk to ${PEOPLE[who].name} again` : `Talk to ${PEOPLE[who].name}`}{!touch && <kbd className="ml-3 rounded border border-ink/40 px-1.5 font-sans text-sm">T</kbd>}</button>}
      {walk && <button className={`${SKIP} pointer-events-auto`} onClick={(e) => { e.currentTarget.blur(); climb('up') }}>Walk up, free</button>}
      {act && <button className={`${far || car || resting ? SKIP : BUTTON} pointer-events-auto text-lg`} onClick={(e) => { e.currentTarget.blur(); act!() }}>{text}{!touch && <kbd className="ml-3 rounded border border-ink/40 px-1.5 font-sans text-sm">E</kbd>}</button>}
    </div>
  )
}
