/** Work as the gaatjie, alone or in a crew of friends: call people in at the stops, and give the right change on the move. */
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { compass } from '../life/compass'
import { FARE, MONEY, PATIENCE, ROUND, SEATS, canCall, changeFor, seated, waiting } from '../life/gaatjie'
import type { Hand, Trip } from '../life/gaatjie'
import { stopAt } from '../life/places'
import { STOPS } from '../life/route'
import { rand } from '../life/rules'
import { useLife } from '../life/store'
import { BUTTON } from './LifeHud'
import { Sheet } from './Sheet'

const NOTES: Record<number, string> = { 100: 'bg-[#2f6db0] text-white', 50: 'bg-[#a8323a] text-white', 20: 'bg-[#8a5a34] text-white', 10: 'bg-[#2e7d4f] text-white' }
const NUMBERS = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six']

/** What the round came to. `detail` is how the money was shared, where that is known. */
export function RoundDone({ pay, carried, detail, done, button, children, raise = 0 }: { pay: number; /** What a promotion adds, already in `pay`. */ raise?: number; carried: number; detail?: { takings: number; share: number; lost: number }; done: () => void; button: string; children?: ReactNode }) {
  return (
    <Sheet title="Round done">
      <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1.5 text-lg">
        <dt>{carried} passengers at {rand(FARE)}</dt><dd className="text-right tabular-nums">{detail && rand(detail.takings)}</dd>
        {detail && <><dt>Your share</dt><dd className="text-right tabular-nums">{rand(detail.share)}</dd></>}
        {!!detail?.lost && <><dt>Extra change you gave</dt><dd className="text-right tabular-nums">−{rand(detail.lost)}</dd></>}
        {raise > 0 && <><dt>Extra for your promotion</dt><dd className="text-right tabular-nums">{rand(raise)}</dd></>}
        <dt className="font-extrabold">You earned</dt><dd className="text-right font-extrabold tabular-nums">{rand(pay)}</dd>
      </dl>
      {children}
      <button className={`${BUTTON} mt-4 w-full`} onClick={done}>{button}</button>
    </Sheet>
  )
}

/** Being in a crew on a street with friends. */
export type Crew = {
  /** The player's own number, to tell whose hands the money is in. */
  slot: number
  /** The others, by name, and whoever of them still has change to give. */
  names: string[]; busy: string[]
  /** What the player has made so far. */
  made: number
  /** Seconds until the driver goes on by himself. */
  left: number
  /** Gets off before the round is over. */
  stop: () => void
}
type Does = { call: () => void; go: () => void; give: (amount: number) => void }

const listed = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

export function Working({ trip, call, go, give, crew }: { trip: Trip; crew?: Crew } & Does) {
  const reply = useLife((s) => s.reply), boarding = useLife((s) => s.boarding), [sure, setSure] = useState(false)
  // Someone who carries on has changed their mind.
  useEffect(() => setSure(false), [trip.stop, trip.calls])
  const next = STOPS[stopAt(trip.stop + 1)].name, here = STOPS[stopAt(trip.stop)].name, left = waiting(trip), hand = trip.hands.find((h) => h.by === crew?.slot), last = trip.stop >= ROUND
  const title = trip.moving ? 'On the road' : last ? `Last stop: ${here}` : `Stop ${trip.stop + 1} of ${ROUND}: ${here}`
  const stop = crew && !trip.moving && !hand && !last ? () => (sure ? crew.stop() : setSure(true)) : undefined
  const others = crew?.busy.length ? `${listed(crew.busy)} still ${crew.busy.length > 1 ? 'have' : 'has'} change to give.` : ''
  return (
    <Sheet title={hand ? 'Collect the fares' : title} close={stop} closeLabel={sure ? 'Yes, get off' : 'Get off'}>
      <p className="mt-1 flex justify-between gap-3 text-sm font-semibold text-slate-600 tabular-nums">
        <span>{seated(trip)} of {SEATS} seats taken</span>
        {trip.moving ? <span>{next}, <Gap /></span> : <span>{rand(trip.takings)} collected</span>}
      </p>
      {!!crew?.names.length && !hand && <p className="mt-1 text-sm text-slate-600">Working with {listed(crew.names)}</p>}
      {sure ? <p role="status" className="mt-2 leading-snug text-slate-700">If you get off now you keep the {rand(crew!.made)} you’ve made so far.</p> : hand ? <Change trip={trip} hand={hand} give={give} /> : trip.moving ? (
        <p role="status" className="mt-3 text-lg leading-snug">{reply || (others ? 'Your fares are in.' : 'All the fares are in.')} {others || (trip.stop + 1 >= ROUND ? `${next} is the last stop.` : `Get ready to call at ${next}.`)}</p>
      ) : (
        <>
          <p role="status" className="mt-2 min-h-6 leading-snug text-slate-700">{reply || 'Shout for passengers, then tell Uncle Faiez to go.'}</p>
          <p className="mt-1 leading-snug">
            {others ? `${others} Nobody can get in until then.` : <>
              {seated(trip) >= SEATS ? 'The taxi is full.' : left ? <><b>{left}</b> {left === 1 ? 'person is' : 'people are'} still at the stop.</> : 'Nobody is left at the stop.'}
              {left > 0 && trip.calls >= PATIENCE && seated(trip) > 0 && ' The people inside want to go. Call again and someone may climb out.'}
            </>}
          </p>
          {crew && crew.left <= 15 && <p className="mt-1 text-sm font-bold tabular-nums">Uncle Faiez drives on in {crew.left} s.</p>}
          {!last && <div className="mt-4 flex gap-2">
            <button className="min-h-14 flex-1 rounded-xl bg-sun px-2 py-2 leading-tight font-bold disabled:opacity-45" disabled={boarding || !canCall(trip)} onClick={call}>“Kaap! Kaap! Kaap toe!”</button>
            <button className="min-h-14 flex-1 rounded-xl bg-slate-200 px-2 py-2 leading-tight font-bold disabled:opacity-45" disabled={boarding || trip.hands.length > 0} onClick={go}>“Sharp, let’s go!”</button>
          </div>}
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

function Change({ trip, hand, give }: { trip: Trip; hand: Hand; give: (amount: number) => void }) {
  const reply = useLife((s) => s.reply), [given, setGiven] = useState<number[]>([]), sum = given.reduce((a, b) => a + b, 0)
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
        <button className="min-h-12 flex-1 rounded-xl bg-sun px-2 font-bold tabular-nums disabled:opacity-45" disabled={!sum && changeFor(hand) > 0} onClick={() => { give(sum); setGiven([]) }}>Hand over {rand(sum)}</button>
      </div>
    </>
  )
}
