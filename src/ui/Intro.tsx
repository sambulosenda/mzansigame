import { useState } from 'react'
import { DAYS, rand } from '../life/rules'
import { begin, known, lookOf, make, useLife, world } from '../life/store'
import { anyLook } from '../life/things'
import { SERVER, invited, useFriends } from '../friends/shared'
import { useGame } from '../store'
import { nameOf } from '../friends/protocol'
import { readNick } from '../friends/shared'
import { Creator } from './Creator'
import { FriendsStart, useJoin } from './FriendsStart'

export function Intro({ ready: loaded, progress, error, retry }: { ready: boolean; progress: number; error: string; retry: () => void }) {
  const touch = matchMedia('(pointer: coarse)').matches
  const ready = useLife((s) => s.ready) && loaded
  const saved = useLife((s) => s.saved), canSave = useLife((s) => s.canSave), elsewhere = useLife((s) => s.elsewhere)
  const [sure, setSure] = useState(false), [friends, setFriends] = useState(() => !!invited() || !!useFriends.getState().error)
  const making = useLife((s) => s.making), have = useLife(known), nick = have ? readNick() : null, joining = useJoin()
  // What the character screen was opened for: a new week, going straight to friends, or only a change of look.
  const [aim, setAim] = useState<'week' | 'join' | 'change'>('week')
  const create = (to: typeof aim) => { setAim(to); make(have ? lookOf() : anyLook()) }
  const main = 'mt-6 short:mt-3 h-14 w-fit rounded-full bg-sun px-10 text-lg font-bold text-ink disabled:opacity-60'
  const other = 'h-12 rounded-full bg-white/20 px-6 max-[400px]:px-4 max-[400px]:text-sm font-semibold text-white'
  if (making) return <Creator look={making} fresh={aim === 'week'} button={aim === 'week' ? 'Start your week' : aim === 'change' ? 'Done' : joining.link ? 'Join them' : 'Open a street'} done={(name) => { if (aim === 'week') begin(true); else if (aim === 'join') void joining.go(name) }} />
  return (
    <div className="absolute inset-0 z-40 flex flex-col justify-end text-white">
      {/* Dark only behind the words, so the mountain and the street stay clear. */}
      <div className="bg-gradient-to-t from-ink/90 via-ink/60 via-65% to-transparent p-6 pt-16 pb-8 sm:w-3/4 sm:bg-[radial-gradient(farthest-side_at_0_100%,rgb(19_33_43/0.92),rgb(19_33_43/0.6)_55%,transparent)] sm:p-12 sm:pt-36 short:p-6 short:pt-16">
        <h1 className="text-5xl leading-none font-extrabold tracking-tight sm:text-7xl short:text-4xl">Cape Town</h1>
        {!(SERVER && friends && ready) && <p className="mt-3 max-w-md text-lg leading-snug">You’ve just arrived with a bag and R150. Work, eat and make rent by Sunday night.</p>}
        {error ? (
          <div className="mt-6 flex items-center gap-4">
            <button className="h-14 rounded-full bg-sun px-8 text-lg font-bold text-ink" onClick={retry}>Try again</button>
            <p>The street didn’t load. Check your connection.</p>
          </div>
        ) : !ready ? (
          <button className={main} disabled>{progress < 1 ? `Loading ${Math.round(progress * 100)}%` : 'Building the street…'}</button>
        ) : SERVER && friends ? <FriendsStart joining={joining} have={have} create={() => create(have ? 'change' : 'join')} back={() => setFriends(false)} /> : sure ? (
          <div className="mt-6">
            <p className="font-semibold">Starting again replaces your saved week.</p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button className={other} onClick={() => setSure(false)}>Keep it</button>
              <button className={other} onClick={() => { setSure(false); create('week') }}>Start again</button>
            </div>
          </div>
        ) : (
          <>
            <button className={main} onClick={() => (saved ? begin(false) : create('week'))}>{saved ? 'Continue' : 'Create your character'}</button>
            {saved && <p className="mt-2 text-white/85">{nick && `${nameOf(nick)}. `}Week {saved.life.week}, {DAYS[saved.life.day - 1]}, {rand(saved.life.cash)}</p>}
            {saved && !canSave && <p className="mt-1 text-white/85">This browser won’t save your progress. Keep this page open to carry on.</p>}
            {elsewhere && <p className="mt-1 text-white/85">You opened your week in another tab, so it stopped here.</p>}
            <div className="mt-4 flex flex-wrap gap-3">
              {saved && <button className={other} onClick={() => setSure(true)}>Start again</button>}
              {SERVER && <button className={other} onClick={() => setFriends(true)}>Play with friends</button>}
              <button className={other} onClick={() => { if (useLife.getState().area === 'town') world.arrive(); useGame.getState().set({ started: true }) }}>Just look around</button>
            </div>
          </>
        )}
        {!touch && <p className="mt-5 text-sm text-white/85">WASD to walk, Shift to run, Space to jump, drag to look, E to use things.</p>}
        <p className="mt-3 text-sm text-white/70">Map data © OpenStreetMap contributors</p>
      </div>
    </div>
  )
}
