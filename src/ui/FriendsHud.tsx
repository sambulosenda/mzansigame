/** Everything on screen while playing with friends: who is here, the link, the time, and things to say. */
import { useEffect, useState } from 'react'
import { AREAS, PHRASES, WAVE, nameOf } from '../friends/protocol'
import type { AtCart, Person } from '../friends/protocol'
import { cartWay, inviteLink, shared, taxiWay, useFriends } from '../friends/shared'
import { DAYS, clock, rand } from '../life/rules'
import { skipRide, useLife } from '../life/store'
import { daytime, useGame } from '../store'
import { Making, Paid } from './Cart'
import { useCompass } from './compass'

const say = (what: number) => import('../friends/link').then((l) => l.say(what))
const taxi = (what: 'in' | 'out' | 'go') => void import('../friends/link').then((l) => l.taxi(what))
const atCart = (what: AtCart) => void import('../friends/link').then((l) => l.cart(what))
const paid = () => void import('../friends/link').then((l) => l.paid())
/** The parts of the city, as people say them. */
const NAMES = ['Long Street', 'Sea Point']
/** How long the way to the taxi stays up after arriving somewhere. */
const SHOWN = 9000
const ROUND = 'pointer-events-auto min-h-12 rounded-full px-5 font-bold shadow-md'

export function FriendsHud({ touch }: { touch: boolean }) {
  const { people, slot, phase, code, leaves, near, byCart, bar, served } = useFriends(), working = useLife((s) => s.panel === 'coffee'), note = useLife((s) => s.note), [listed, setListed] = useState(() => !touch), menu = useGame((s) => s.menu), street = useGame((s) => s.street)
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
  const [fresh, setFresh] = useState(true)
  useEffect(() => { setFresh(true); const t = setTimeout(() => setFresh(false), SHOWN); return () => clearTimeout(t) }, [area])
  const far = useLife((s) => s.far), onWay = !!far && far.leg !== 'wait'
  const riders = people.filter((p) => p.area === area && p.aboard), left = Math.max(1, Math.ceil(((leaves[area] ?? 0) - (shared.now?.ms ?? 0)) / 1000))
  // Worth walking to the taxi for: someone is in it, or everyone else is where it goes.
  const call = me?.aboard ? `Leaves for ${other} in ${left} s` : near ? `Taxi to ${other}${riders.length ? `, ${riders.length} in` : ''}` : riders.length ? `${nameOf(riders[0].nick)} is in the taxi to ${other}` : people.length > 1 && people.every((p) => p.slot === slot || p.area !== area) ? `Your friends are at ${other}. Taxi:` : listed || fresh ? `Taxi to ${other}` : ''
  const link = inviteLink(code), day = DAYS[(daytime.day + 6) % 7]
  // Phones open their own share sheet, with WhatsApp in it. Closing it is not a failure.
  const sendable = touch && !!navigator.share
  const send = () => navigator.share({ text: 'Come walk down Long Street with me', url: link }).catch((e: Error) => { if (e.name !== 'AbortError') void copy() })
  const copy = () => navigator.clipboard?.writeText(link).then(() => setCopied('yes'), () => setCopied('no')) ?? setCopied('no')
  return (
    <>
      <div className={`pointer-events-none absolute inset-x-0 top-0 z-10 ${touch ? 'p-3 pr-28' : 'p-4 pr-24'}`}>
        <div className={`w-fit max-w-full rounded-xl text-white ${small ? 'bg-ink/70 px-3' : 'bg-ink/80 px-4 py-3 shadow-md'}`}>
          <p className="flex flex-wrap items-baseline gap-x-4 tabular-nums">
            <span className="font-extrabold">{day?.slice(0, 3)} {clock(daytime.minutes)}</span>
            <button className={`pointer-events-auto ${small ? 'min-h-11' : '-my-3 min-h-12'} text-sm font-semibold underline underline-offset-4`} aria-expanded={listed} onClick={(e) => { e.currentTarget.blur(); setListed(!listed) }}>{people.length} of 8 here</button>
          </p>
          {listed && <ul className="mt-1 text-sm">
            {people.map((p) => <li key={p.slot} className={p.away ? 'text-white/60' : ''}>{nameOf(p.nick)}{p.slot === slot ? ' (you)' : p.away ? ' (reconnecting)' : ''}{p.area !== area ? `, at ${NAMES[p.area]}` : p.aboard ? ', in the taxi' : p.working ? ', at the coffee cart' : ''}{p.earned > 0 && <b className="ml-2 font-extrabold tabular-nums">{rand(p.earned)}</b>}</li>)}
          </ul>}
          {listed && !area && !working && <CartWay />}
          {(!small || people.length < 2) && <button className={`pointer-events-auto w-full rounded-full bg-sun px-5 ${small ? 'mb-2 min-h-11 text-sm' : 'mt-2 min-h-12'} font-bold text-ink`} onClick={sendable ? send : copy}>{copied === 'yes' ? 'Link copied' : sendable ? 'Invite friends' : 'Copy link for friends'}</button>}
          {copied === 'no' && <input readOnly aria-label="Link for friends" value={link} className="pointer-events-auto mt-2 h-12 w-full rounded bg-white px-2 text-sm text-ink select-text" onFocus={(e) => e.target.select()} />}
        </div>
        {call && !working && !onWay && <Way text={call} far={!near} />}
        {note && <p key={note.id} role="status" className="note mt-2 w-fit rounded-lg bg-white px-3 py-1.5 text-sm font-semibold shadow">{note.text}</p>}
        {street && !working && <p key={touch ? street : ''} style={touch ? { animationDuration: '3.5s' } : undefined} className={`${touch ? 'note' : ''} mt-2 w-fit rounded border border-white bg-[#0b5d3b] px-2.5 py-0.5 text-sm font-bold text-white shadow`}>{street}</p>}
      </div>
      {phase === 'lost' && <p role="status" className={`absolute inset-x-4 z-20 mx-auto w-fit rounded-lg bg-white font-semibold shadow-lg ${touch ? 'top-28 px-3 py-1.5 text-sm' : 'top-1/3 px-4 py-2.5'}`}>Connection lost. Trying to get you back…</p>}
      {working && bar && <Making bar={bar} first={!me?.earned} hand={(at) => { const { made } = useLife.getState(); if (made) atCart({ cup: made, at }) }} stop={() => atCart('stop')} />}
      {working && !bar && served?.pay !== undefined && <Paid pay={served.pay} done={paid} button="Back to the street"><Today people={people} slot={slot} /></Paid>}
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
        {byCart && !talking && !me?.aboard && !far && <button className={`${ROUND} bg-sun`} onClick={() => atCart('start')}>Make coffee</button>}
        <div className="flex flex-wrap justify-end gap-3">
          <button className={`${ROUND} bg-white`} onClick={(e) => { e.currentTarget.blur(); void say(WAVE) }}>Wave{!touch && <Key name="G" />}</button>
          <button className={`${ROUND} bg-sun`} aria-expanded={talking} onClick={(e) => { e.currentTarget.blur(); setTalking(!talking) }}>{talking ? 'Close' : 'Say'}{!touch && <Key name="T" />}</button>
        </div>
      </div>}
    </>
  )
}
/** About the taxi: an arrow to it from further off, and what it is doing. */
function Way({ text, far }: { text: string; far: boolean }) {
  const { arrow, gap } = useCompass(taxiWay)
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
  if (people.length < 2) return null
  return (
    <>
      <h3 className="mt-4 font-extrabold">Earned today</h3>
      <ol className="mt-1 max-h-36 overflow-y-auto">{some.map((p) => <li key={p.slot} className={`flex justify-between gap-4 py-0.5 ${p.slot === slot ? 'font-bold' : ''}`}><span>{nameOf(p.nick)}{p.slot === slot && ' (you)'}</span><span className="tabular-nums">{rand(p.earned)}</span></li>)}</ol>
    </>
  )
}
/** Where to earn money, under the list of who is here. */
function CartWay() {
  const { arrow, gap } = useCompass(cartWay)
  return <p className="mt-2 flex items-center gap-1.5 text-sm"><svg ref={arrow} viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden="true"><path d="M12 2l7 19-7-4.5L5 21z" fill="currentColor" /></svg>Work at the coffee cart <span ref={gap} className="whitespace-nowrap tabular-nums" /></p>
}
const Key = ({ name }: { name: string }) => <kbd className="ml-3 rounded border border-ink/40 px-1.5 font-sans text-sm">{name}</kbd>
