/** The player's own life on a shared street: how they are, eating, going to bed, the rent, and how the week went. The server decides it all. */
import { nameOf } from '../friends/protocol'
import type { AtHome, Mine } from '../friends/protocol'
import { useFriends } from '../friends/shared'
import { DORM, RENT, SHOPS, clock, rand } from '../life/rules'
import { canCook, canTurnIn, isNight, menuOf, nightsLeft, openToEat } from '../life/together'
import type { EatAt } from '../life/together'
import { NEW_PATH } from '../life/path'
import { closePanel, useLife } from '../life/store'
import { EATERIES } from '../city/listing'
import { daytime } from '../store'
import { BUTTON, LOW, Need } from './LifeHud'
import { Menu, WeekReport, option } from './LifePanel'
import { Sheet } from './Sheet'

/** The need that is lowest on the player's mind, or nothing. */
export const lowOf = (m: Mine) => (m.food < LOW ? 'Food' : m.energy < LOW ? 'Energy' : m.mood < LOW ? 'Mood' : '')
/** What they had better do next, and where. */
export function needOf(m: Mine, minutes: number, till: boolean): { text: string; to: 'till' | 'fruit' | 'home' | 'dorm' } | null {
  const bed = m.lodging === 'dorm' ? 'dorm' : 'home'
  if (m.food < LOW && (till || (m.cash >= 15 && openToEat('fruit', minutes)))) return { text: 'Get something to eat', to: till ? 'till' : 'fruit' }
  if (m.energy < LOW || (isNight(minutes) && !m.slept)) return { text: 'Go home and sleep', to: bed }
  if (!m.rentPaid && nightsLeft(m.day) < 3 && m.cash >= RENT) return { text: 'Pay the rent', to: 'home' }
  return null
}
const nights = (n: number) => (n === 1 ? 'tonight' : `in ${n} nights`)
const due = (m: Mine) => (m.rentPaid ? 'Rent paid for this week' : m.lodging === 'dorm' ? `${rand(RENT)} gets your room back` : `Rent ${rand(RENT)}, due ${nights(nightsLeft(m.day))}`)

export function How({ mine }: { mine: Mine }) {
  return (
    <div className="mt-1 mb-2 text-sm">
      <p className="font-semibold">{due(mine)}</p>
      <div className="mt-1 grid grid-cols-3 gap-3"><Need name="Food" value={mine.food} /><Need name="Energy" value={mine.energy} /><Need name="Mood" value={mine.mood} /></div>
    </div>
  )
}

export function Living({ mine, live }: { mine: Mine; live: (what: AtHome) => void }) {
  const panel = useLife((s) => s.panel), place = useLife((s) => s.place), dawn = useLife((s) => s.dawn)
  return (
    <>
      {mine.report && (!panel || panel === 'room' || panel === 'dorm') ? <WeekReport report={mine.report} lodging={mine.lodging} path={NEW_PATH} done={() => live('read')} />
        : mine.bed ? <Lying mine={mine} live={live} />
          : panel === 'till' || panel === 'fruit' ? <Eating at={panel === 'till' ? place : panel} mine={mine} live={live} />
            : panel === 'room' || panel === 'dorm' ? <Home dorm={panel === 'dorm'} mine={mine} live={live} /> : null}
      {dawn && <div key={dawn.id} className="dawn pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-black text-3xl font-bold text-white">{dawn.text}</div>}
    </>
  )
}

function Eating({ at, mine, live }: { at: EatAt; mine: Mine; live: (what: AtHome) => void }) {
  const { day, minutes } = daytime, open = openToEat(at, minutes), meals = menuOf(at)
  return (
    <Sheet title={at === 'fruit' ? 'Fruit and snacks' : EATERIES[at].name} close={closePanel} closeLabel="Leave">
      {open ? <Menu meals={meals} cash={mine.cash} food={mine.food} can={(meal) => canCook(meal, day, minutes)} choose={(meal) => live({ eat: at, meal: meals.indexOf(meal) })} />
        : <p className="mt-3 pb-2">They’re closed for the night. They open again at {clock(at === 'fruit' ? SHOPS.opens : EATERIES[at].opens)}.</p>}
      {open && <p role="status" className="mt-2 text-sm text-slate-600">You have {rand(mine.cash)}. Energy {mine.energy}, mood {mine.mood}.</p>}
    </Sheet>
  )
}

function Home({ dorm, mine, live }: { dorm: boolean; mine: Mine; live: (what: AtHome) => void }) {
  const sleepy = canTurnIn(mine.energy, mine.slept, daytime.minutes)
  return (
    <Sheet title={dorm ? 'Backpackers dorm' : 'Your room'} close={closePanel} closeLabel="Go out">
      <ul className="mt-2">
        {option('Go to bed', !sleepy ? (mine.slept ? 'You’ve slept already. You can again if you’re worn out' : 'You can turn in after 18:00, or when you’re worn out') : dorm ? (mine.cash >= DORM ? `${rand(DORM)} for the bed. You won’t sleep as well as in your own room` : 'You can’t pay, so they let you have the couch') : 'Fills your energy. When everyone is in bed, it’s morning', () => live('sleep'), !sleepy)}
        {option('Lie down for a bit', `Energy ${mine.energy}. It comes back slowly while you rest`, () => live('rest'), mine.energy >= 100)}
        {option('Phone home', mine.phoned ? 'You’ve already phoned today' : 'Mood +14', () => live('phone'), mine.phoned)}
        {!dorm && option(mine.rentPaid ? 'Rent is paid for this week' : `Pay rent, ${rand(RENT)}`, mine.rentPaid ? 'Nothing to pay until next week' : `${mine.cash >= RENT ? 'Pay now and it’s done' : `You have ${rand(mine.cash)}`}. It’s due ${nights(nightsLeft(mine.day))}`, () => live('rent'), mine.rentPaid || mine.cash < RENT)}
      </ul>
    </Sheet>
  )
}

/** In bed, until morning or until they get up. */
function Lying({ mine, live }: { mine: Mine; live: (what: AtHome) => void }) {
  const { people, slot } = useFriends(), up = people.filter((p) => p.slot !== slot && !p.bed && !p.away)
  return (
    <Sheet title={mine.bed === 'sleep' ? 'Sleeping' : 'Lying down'}>
      <p role="status" className="mt-2">{mine.bed === 'rest' ? `Energy ${mine.energy}. It’s ${clock(daytime.minutes)}.` : up.length ? `Still up: ${up.map((p) => nameOf(p.nick)).join(', ')}. If they stay up, you’ll wake rested in a minute.` : 'Everyone’s asleep. Morning is on its way.'}</p>
      <button className={`${BUTTON} mt-4 w-full`} onClick={() => live('up')}>Get up</button>
    </Sheet>
  )
}
