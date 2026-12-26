/** Everything on screen while playing with friends: who is here, the link, the time, and things to say. */
import { useEffect, useState } from 'react'
import { AREAS, PHRASES, WAVE, nameOf } from '../friends/protocol'
import type { AtCart, AtHome, AtStall, AtTaxi, Job, Person } from '../friends/protocol'
import { EATERIES } from '../city/listing'
import { inviteLink, shared, taxiWay, doorWay, useFriends } from '../friends/shared'
import type { Door, Work } from '../friends/shared'
import { CREW, shareOf } from '../life/gaatjie'
import { DAYS, RENT, clock, rand } from '../life/rules'
import { workBlock } from '../life/together'
import { say as tell, skipRide, useLife } from '../life/store'
import { browsing, daytime, useGame } from '../store'
import { Making, Paid } from './Cart'
import { How, Living, lowOf, needOf } from './Living'
import { compass } from '../life/compass'
import { picked, useAtlas } from '../map/atlas'
import { useCompass } from './compass'
import { Coach } from './Coach'
import { RoundDone, Working } from './Fares'
import { Selling, StallDone } from './Selling'

const say = (what: number) => import('../friends/link').then((l) => l.say(what))
const taxi = (what: 'in' | 'out' | 'go') => void import('../friends/link').then((l) => l.taxi(what))
const atCart = (what: AtCart) => void import('../friends/link').then((l) => l.cart(what))
const atStall = (what: AtStall) => void import('../friends/link').then((l) => l.stall(what))
const inTaxi = (what: AtTaxi) => void import('../friends/link').then((l) => l.crew(what))
const live = (what: AtHome) => void import('../friends/link').then((l) => l.live(what))
const paid = () => void import('../friends/link').then((l) => l.paid())
/** The parts of the city, as people say them. */
const NAMES = ['Long Street', 'Sea Point']
/** What people are at, in the list of who is here, and what each place to work offers. */
const AT: Record<Job, string> = { cart: ', at the coffee cart', stall: ', at the market stall', taxi: ', working in a taxi' }
const WORK: Record<Work, { way: string; button: string }> = { cart: { way: 'Work at the coffee cart', button: 'Make coffee' }, stall: { way: 'Sell at Auntie Joy’s stall', button: 'Sell at the stall' }, crew: { way: 'Be the gaatjie', button: 'Be the gaatjie' } }
const isWork = (d: Door): d is Work => d in WORK
const IN: Record<Exclude<Door, Work>, string> = { home: 'Go inside', dorm: 'Go inside', till: 'Order food', fruit: 'Buy a snack' }
/** How long the way to the taxi stays up after arriving somewhere. */
const SHOWN = 9000
const ROUND = 'pointer-events-auto min-h-12 rounded-full px-5 font-bold shadow-md'

export function FriendsHud({ touch }: { touch: boolean }) {
  const { people, slot, phase, code, leaves, near, by, eat, bar, served, shift, rounds, done, mine: life } = useFriends(), panel = useLife((s) => s.panel), joint = useLife((s) => s.joint), working = !!panel, note = useLife((s) => s.note), [listed, setListed] = useState(() => !touch), menu = useGame(browsing), street = useGame((s) => s.street)
  const [talking, setTalking] = useState(false), [copied, setCopied] = useState<'' | 'yes' | 'no'>(''), [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t) }, [])
  useEffect(() => { if (copied !== 'yes') return; const t = setTimeout(() => setCopied(''), 2500); return () => clearTimeout(t) }, [copied])
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.repeat || menu || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'KeyT') setTalking((t) => !t)
      else if (e.code === 'KeyG') void say(WAVE)
    }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [menu])
  // On a phone only the time and who is here stay up, and the invitation while nobody else is.
  const small = touch && !listed
  const area = useLife((s) => AREAS.indexOf(s.area)), other = NAMES[1 - area], me = people.find((p) => p.slot === slot)
  // Someone who came by a friend's link may never have played before.
  const [fresh, setFresh] = useState(true), learning = useLife((s) => !s.saved)
  useEffect(() => { setFresh(true); const t = setTimeout(() => setFresh(false), SHOWN); return () => clearTimeout(t) }, [area])
  const far = useLife((s) => s.far), onWay = !!far && far.leg !== 'wait'
  const riders = people.filter((p) => p.area === area && p.aboard), left = Math.max(1, Math.ceil(((leaves[area] ?? 0) - (shared.now?.ms ?? 0)) / 1000))
  // Worth walking to the taxi for: someone is in it, or everyone else is where it goes.
  const call = me?.aboard ? `Leaves for ${other} in ${left} s` : near ? `Taxi to ${other}${riders.length ? `, ${riders.length} in` : ''}` : riders.length ? `${nameOf(riders[0].nick)} is in the taxi to ${other}` : people.length > 1 && people.every((p) => p.slot === slot || p.area !== area) ? `Your friends are at ${other}. Taxi:` : listed || fresh ? `Taxi to ${other}` : ''
  const low = life && lowOf(life), want = life && needOf(life, daytime.minutes, eat >= 0), lost = by === 'home' && life?.lodging === 'dorm'
  const start = (at: Work) => {
    const no = life && workBlock(life, at === 'crew' ? 'taxi' : at, daytime.minutes)
    if (no) tell(no)
    else if (at === 'cart') atCart('start')
    else if (at === 'stall') atStall('start')
    else inTaxi('join')
  }
  const enter = (at: Exclude<Door, Work>) => {
    if (!lost) useLife.setState({ panel: at === 'home' ? 'room' : at, place: at === 'till' ? eat : -1 })
    else if (life!.cash < RENT) tell(`You need ${rand(RENT)} for a week up front. You have ${rand(life!.cash)}.`)
    else live('rent')
  }
  const mine = rounds.find((r) => r.crew.some((c) => c.slot === slot))
  // A friend whose taxi is still at the first stop, or on its way there, has room for more.
  const open = rounds.find((r) => r.crew.length < CREW && (!r.trip || (!r.trip.stop && !r.trip.moving))), host = open && people.find((p) => p.slot === open.crew[0].slot)
  const place = useAtlas((s) => picked(s)?.label), link = inviteLink(code), day = DAYS[(daytime.day + 6) % 7]
  // Phones open their own share sheet, with WhatsApp in it. Closing it is not a failure.
  const sendable = touch && !!navigator.share
  const send = () => navigator.share({ text: 'Come walk down Long Street with me', url: link }).catch((e: Error) => { if (e.name !== 'AbortError') void copy() })
  const copy = () => navigator.clipboard?.writeText(link).then(() => setCopied('yes'), () => setCopied('no')) ?? setCopied('no')
  const lesson = learning && !working && !far && <Coach touch={touch} tip="mt-2 w-fit rounded-lg bg-white px-3 py-1.5 text-sm leading-snug font-bold shadow" last={touch ? `Tap “${people.length} of 8 here” to see where you can work.` : 'Hold Shift to run, and press Space to jump. Follow an arrow on the left to work.'} />
  return (
    <>
      {!touch && lesson}
      <div className={`pointer-events-none absolute inset-x-0 top-0 z-10 ${touch ? 'p-3 pr-28' : 'p-4 pr-24'}`}>
        <div className={`w-fit max-w-full rounded-xl text-white ${small ? 'bg-ink/70 px-3' : 'bg-ink/80 px-4 py-3 shadow-md'}`}>
          <p className="flex flex-wrap items-baseline gap-x-4 tabular-nums">
            <span className="font-extrabold">{day?.slice(0, 3)} {clock(daytime.minutes)}</span>
            {life && <span className="font-extrabold" aria-label={`You have ${rand(life.cash)}`}>{rand(life.cash)}</span>}
            {low && <span className="rounded bg-[#c93a1c] px-1.5 text-sm font-bold">{low} low</span>}
            <button className={`pointer-events-auto ${small ? 'min-h-11' : '-my-3 min-h-12'} text-sm font-semibold underline underline-offset-4`} aria-expanded={listed} onClick={(e) => { e.currentTarget.blur(); setListed(!listed) }}>{people.length} of 8 here</button>
          </p>
          {listed && life && <How mine={life} />}
          {listed && <ul className="mt-1 text-sm">
            {people.map((p) => <li key={p.slot} className={p.away ? 'text-white/60' : ''}>{nameOf(p.nick)}{p.slot === slot ? ' (you)' : p.away ? ' (reconnecting)' : ''}{p.area !== area ? `, at ${NAMES[p.area]}` : p.bed ? ', at home' : p.aboard ? ', in the taxi' : p.job ? AT[p.job] : ''}{p.earned > 0 && <b className="ml-2 font-extrabold tabular-nums">{rand(p.earned)}</b>}</li>)}
          </ul>}
          {listed && !area && !working && (Object.keys(WORK) as Work[]).map((w) => <WorkWay key={w} at={w} />)}
          {listed && !area && !working && life && <><WorkWay at={eat < 0 ? 'fruit' : 'till'} /><WorkWay at={life.lodging === 'dorm' ? 'dorm' : 'home'} /></>}
          {(!small || people.length < 2) && <button className={`pointer-events-auto w-full rounded-full bg-sun px-5 ${small ? 'mb-2 min-h-11 text-sm' : 'mt-2 min-h-12'} font-bold text-ink`} onClick={sendable ? send : copy}>{copied === 'yes' ? 'Link copied' : sendable ? 'Invite friends' : 'Copy link for friends'}</button>}
          {copied === 'no' && <input readOnly aria-label="Link for friends" value={link} className="pointer-events-auto mt-2 h-12 w-full rounded bg-white px-2 text-sm text-ink select-text" onFocus={(e) => e.target.select()} />}
        </div>
        {want && !place && !working && !onWay && !area && <Way text={want.text} to={doorWay[want.to]} far={by !== want.to} />}
        {call && !(want && !area) && !working && !onWay && <Way text={call} far={!near} />}
        {place && !working && !onWay && <Way text={place} far to={compass} />}
        {touch && lesson}
        {note && <p key={note.id} role="status" className="note mt-2 w-fit rounded-lg bg-white px-3 py-1.5 text-sm font-semibold shadow">{note.text}</p>}
        {street && !working && <p key={touch ? street : ''} style={touch ? { animationDuration: '3.5s' } : undefined} className={`${touch ? 'note' : ''} mt-2 w-fit rounded border border-white bg-[#0b5d3b] px-2.5 py-0.5 text-sm font-bold text-white shadow`}>{street}</p>}
      </div>
      {phase === 'lost' && <p role="status" className={`absolute inset-x-4 z-20 mx-auto w-fit rounded-lg bg-white font-semibold shadow-lg ${touch ? 'top-28 px-3 py-1.5 text-sm' : 'top-1/3 px-4 py-2.5'}`}>Connection lost. Trying to get you back…</p>}
      {panel === 'coffee' && bar && <Making bar={bar} first={!me?.earned} hand={(at) => { const { made } = useLife.getState(); if (made) atCart({ cup: made, at }) }} stop={() => atCart('stop')} />}
      {panel === 'coffee' && !bar && served?.pay !== undefined && <Paid pay={served.pay} done={paid} button="Back to the street"><Today people={people} slot={slot} /></Paid>}
      {panel === 'stall' && shift && <Selling shift={shift} say={(say) => atStall({ say })} stop={() => atStall('stop')} />}
      {panel === 'stall' && !shift && done?.job === 'stall' && <StallDone pay={done.pay} done={paid} button="Back to the street"><Today people={people} slot={slot} /></StallDone>}
      {panel === 'taxi' && joint && mine && <Working trip={joint.trip} call={() => inTaxi('call')} go={() => inTaxi('go')} give={(change) => inTaxi({ change })} crew={{
        slot, names: joint.mates.map((p) => nameOf(p.nick)), busy: joint.mates.filter((p) => joint.trip.hands.some((h) => h.by === p.slot)).map((p) => nameOf(p.nick)),
        made: Math.max(0, shareOf(joint.trip) - (mine.crew.find((c) => c.slot === slot)?.lost ?? 0)), left: Math.max(0, Math.ceil((mine.until - (shared.now?.ms ?? 0)) / 1000)), stop: () => inTaxi('leave'),
      }} />}
      {panel === 'taxi' && !joint && done?.job === 'taxi' && <RoundDone pay={done.pay} carried={done.carried ?? 0} done={paid} button="Back to the street"><Today people={people} slot={slot} /></RoundDone>}
      {life && <Living mine={life} live={live} />}
      {!working && <div className={`pointer-events-none absolute right-5 bottom-[max(2rem,env(safe-area-inset-bottom))] z-10 flex flex-col items-end gap-3 ${touch ? 'max-w-[calc(100%-12.5rem)]' : 'max-w-sm'}`}>
        {talking && (
          <div role="group" aria-label="Things to say" className="pointer-events-auto flex max-h-[46vh] flex-wrap justify-end gap-2 overflow-y-auto">
            {PHRASES.map((text, i) => <button key={text} className="min-h-12 rounded-2xl bg-white px-3.5 text-left font-semibold text-ink shadow-md" onClick={() => { void say(i); setTalking(false) }}>{text}</button>)}
          </div>
        )}
        {onWay && !talking && <button className={`${ROUND} bg-white`} onClick={skipRide}>Skip the ride</button>}
        {near && !talking && !onWay && (me?.aboard ? <div className="flex flex-wrap justify-end gap-3">
          <button className={`${ROUND} bg-white`} onClick={() => taxi('out')}>Get out</button>
          <button className={`${ROUND} bg-sun`} onClick={() => taxi('go')}>Go now</button>
        </div> : <button className={`${ROUND} bg-sun`} aria-label={`Get in the taxi to ${other}`} onClick={() => taxi('in')}>Get in</button>)}
        {mine && !talking && <button className={`${ROUND} bg-white`} onClick={() => inTaxi('leave')}>Don’t wait for the taxi</button>}
        {by && !(by === 'dorm' && life?.lodging !== 'dorm') && !mine && !talking && !me?.aboard && !far && <button className={`${ROUND} bg-sun`} onClick={() => (isWork(by) ? start(by) : enter(by))}>{by === 'crew' && host ? `Work with ${nameOf(host.nick)}` : isWork(by) ? WORK[by].button : lost ? `Get your room back for ${rand(RENT)}` : IN[by]}</button>}
        {/* One row, even on a narrow phone: Hands.tsx puts its button just above the two rows here. */}
        <div className="flex justify-end gap-3">
          <button className={`${ROUND} bg-white`} onClick={(e) => { e.currentTarget.blur(); void say(WAVE) }}>Wave{!touch && <Key name="G" />}</button>
          <button className={`${ROUND} bg-sun`} aria-expanded={talking} onClick={(e) => { e.currentTarget.blur(); setTalking(!talking) }}>{talking ? 'Close' : 'Say'}{!touch && <Key name="T" />}</button>
        </div>
      </div>}
    </>
  )
}
/** About the taxi, or what the player needs most: an arrow to it from further off, and what it is doing. */
function Way({ text, far, to = taxiWay }: { text: string; far: boolean; to?: typeof taxiWay }) {
  const { arrow, gap } = useCompass(to)
  return (
    <p role="status" className="mt-2 flex w-fit max-w-full items-center gap-1.5 rounded-xl bg-sun px-2.5 py-1.5 text-sm leading-tight font-semibold text-ink shadow">
      {far && <svg ref={arrow} viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden="true"><path d="M12 2l7 19-7-4.5L5 21z" fill="currentColor" /></svg>}
      <span className="tabular-nums">{text}</span>{far && <span ref={gap} className="font-normal whitespace-nowrap tabular-nums" />}
    </p>
  )
}
/** Everyone's earnings on the street's day so far, most first. */
function Today({ people, slot }: { people: Person[]; slot: number }) {
  const some = people.filter((p) => p.earned > 0).sort((a, b) => b.earned - a.earned)
  if (people.length < 2) return <Safe />
  return (
    <>
      <Safe />
      <h3 className="mt-4 font-extrabold">Earned today</h3>
      <ol className="mt-1 max-h-36 overflow-y-auto">{some.map((p) => <li key={p.slot} className={`flex justify-between gap-4 py-0.5 ${p.slot === slot ? 'font-bold' : ''}`}><span>{nameOf(p.nick)}{p.slot === slot && ' (you)'}</span><span className="tabular-nums">{rand(p.earned)}</span></li>)}</ol>
    </>
  )
}
/** Whether the pay is safely written down, and what the player has now. Nothing where money isn't kept. */
function Safe() {
  const { mine, keeping } = useFriends()
  if (!mine?.kept) return keeping === 'down' ? <p className="mt-3 text-slate-600">Saving isn’t working right now, so this won’t be kept.</p> : null
  return <p role="status" className="mt-3 font-semibold">{mine.saving ? 'Saving your pay…' : <>Saved. You now have <span className="tabular-nums">{rand(mine.cash)}</span>.</>}</p>
}
/** Where to earn money, eat and sleep, under the list of who is here. */
function WorkWay({ at }: { at: Door }) {
  const { arrow, gap } = useCompass(doorWay[at])
  return <p className="mt-2 flex items-center gap-1.5 text-sm"><svg ref={arrow} viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden="true"><path d="M12 2l7 19-7-4.5L5 21z" fill="currentColor" /></svg>{isWork(at) ? WORK[at].way : at === 'till' ? `Eat at ${EATERIES[useFriends.getState().eat]?.name}` : at === 'fruit' ? 'Fruit and snacks' : at === 'home' ? 'Your room' : 'Backpackers dorm'} <span ref={gap} className="whitespace-nowrap tabular-nums" /></p>
}
const Key = ({ name }: { name: string }) => <kbd className="ml-3 rounded border border-ink/40 px-1.5 font-sans text-sm">{name}</kbd>
