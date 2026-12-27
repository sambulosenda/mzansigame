import { useEffect, useState } from 'react'
import type { City } from '../city/data'
import { finish } from '../city/finish'
import { BigMap } from '../map/BigMap'
import { MiniMap } from '../map/MiniMap'
import { showMini, useAtlas } from '../map/atlas'
import { setSound, soundOn } from '../sound/mixer'
import { CREDITS, LICENCES } from '../sound/recordings'
import type { Licence } from '../sound/recordings'
import { stats, useGame } from '../store'
import type { RideView } from '../store'
import { tier } from '../pace'
import { VIEWPOINTS } from '../viewpoints'
import type { Viewpoint } from '../viewpoints'
import { BEDTIME, FARE, RENT, STALL, clock, rand } from '../life/rules'
import { aboard, leave, tripOf, useLife } from '../life/store'
import { newBackCode } from '../friends/life'
import { SERVER, useFriends } from '../friends/shared'
import { HIRE, TOLL } from '../life/coast'
import { Dash } from './Dash'
import { FriendsHud } from './FriendsHud'
import { Hands } from './Hands'
import { Joystick } from './Joystick'
import { LifeHud } from './LifeHud'
import { PhoneTest, startTest } from './PhoneTest'
import { Photo, startPhoto } from './Photo'

const ROUND = 'pointer-events-auto grid place-items-center rounded-full bg-white shadow-md'

type Goes = { goTo: (v: Viewpoint) => void; /** Looks around Sea Point without playing. */ lookAtSea: () => void; /** The same from the top of Table Mountain. */ lookFromMountain: () => void; /** The coast road, with a car and nothing to pay. */ driveCoast: () => void }
export function Hud({ city, goTo, lookAtSea, lookFromMountain, driveCoast }: Goes & { city: City }) {
  const { street, menu, map, photo, testing, stats: showStats, set } = useGame()
  const [touch] = useState(() => matchMedia('(pointer: coarse)').matches)
  const playing = useLife((s) => !!s.life), still = useLife((s) => !!s.panel || aboard(s) || s.resting || !!s.life?.report)
  const driving = useLife((s) => s.area === 'coast' && !s.resting && !s.journey)
  const friends = useFriends((s) => !!SERVER && s.phase !== 'off'), riding = useLife((s) => aboard(s) && !s.car && tripOf(s)?.moving !== false)
  const mini = useAtlas((s) => s.mini), busy = useLife((s) => !!s.panel || !!s.life?.report || !!s.journey || !!s.car || s.resting || (!!s.far && s.far.leg !== 'wait'))
  useEffect(() => {
    const press = (e: KeyboardEvent) => { const g = useGame.getState(); if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !g.menu && !g.map && !g.photo && !g.testing && !busy) g.set({ map: true }) }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [busy])
  if (testing) return <PhoneTest />
  if (photo) return <Photo friends={friends} />
  return (
    <>
      {friends && <FriendsHud touch={touch} />}
      {playing && <LifeHud touch={touch} />}
      <div className={`pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 ${touch ? 'p-3' : 'p-4'}`}>
        {street && !playing && !friends
          ? <p className="rounded-md border-2 border-white bg-[#0b5d3b] px-4 py-1.5 text-lg font-bold text-white shadow-md" aria-live="polite">{street}</p>
          : <span />}
        <div className="relative z-20 flex flex-col items-end gap-2">
        <div className={`flex gap-2 ${touch ? 'flex-row-reverse' : 'flex-col items-end'}`}>
          {touch
            ? <button className={`${ROUND} size-11`} aria-label="Menu" onClick={() => set({ menu: true })}><svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg></button>
            : <button className="pointer-events-auto h-12 rounded-full bg-white px-5 font-bold shadow-md" onClick={() => set({ menu: true })}>Menu</button>}
          {riding && !menu && <ViewButton touch={touch} />}
          {!still && !driving && !menu && <button className={`${ROUND} ${touch ? 'size-11' : 'size-12'}`} aria-label="Take a photo" title="Take a photo" onClick={startPhoto}>
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M3 8h4l2-3h6l2 3h4v11H3z" /><circle cx="12" cy="13" r="3.6" /></svg>
          </button>}
        </div>
        {mini && !busy && !menu && !map && <MiniMap city={city} touch={touch} />}
        </div>
      </div>
      {map && !busy && <BigMap city={city} />}
      {showStats && <Speed />}
      {touch && !still && <Joystick driving={driving} />}
      {driving && !menu && <Dash touch={touch} playing={playing} />}
      {!still && !driving && !menu && <Hands touch={touch} friends={friends} />}
      {menu && <Menu goTo={goTo} lookAtSea={lookAtSea} lookFromMountain={lookFromMountain} driveCoast={driveCoast} />}
    </>
  )
}

const VIEWS: Record<RideView, { next: RideView; says: string }> = {
  seat: { next: 'front', says: 'Sit beside the driver' }, front: { next: 'outside', says: 'Look from outside' }, outside: { next: 'seat', says: 'Look from your seat' },
}
/** Goes round the ways of watching a taxi ride. V does the same. */
function ViewButton({ touch }: { touch: boolean }) {
  const ride = useGame((s) => s.ride), { next, says } = VIEWS[ride], turn = () => useGame.getState().set({ ride: next })
  useEffect(() => {
    const press = (e: KeyboardEvent) => { if (e.code === 'KeyV' && !e.repeat) turn() }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [next])
  return (
    <button className={`${ROUND} ${touch ? 'size-11' : 'size-12'}`} aria-label={says} title={touch ? says : `${says} (V)`} onClick={(e) => { e.currentTarget.blur(); turn() }}>
      <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M3 17V8q0-2 2-2h10l5 5q1 1 1 3v3z" /><path d="M3 11h17M10 6v5" /><circle cx="7.5" cy="17.5" r="2" fill="#fff" /><circle cx="16.5" cy="17.5" r="2" fill="#fff" /></svg>
    </button>
  )
}

function Speed() {
  const sharp = useGame((s) => s.sharp), fine = useGame((s) => s.fine)
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [])
  return (
    <p className="pointer-events-none absolute top-20 left-4 rounded-md bg-ink/80 px-3 py-2 text-sm text-white tabular-nums">
      {stats.fps} frames a second, longest wait {stats.longest} ms<br />Drawn at {sharp} of {Math.round(devicePixelRatio * 100) / 100}, {fine ? (tier.level > 1 ? 'full high-quality look' : 'lighter high-quality look') : 'ordinary look'}<br />{stats.calls} draw calls<br />{stats.triangles.toLocaleString('en-ZA')} triangles
    </p>
  )
}

function Menu({ goTo, lookAtSea, lookFromMountain, driveCoast }: Goes) {
  const { stats: showStats, fine, rain, set } = useGame()
  const playing = useLife((s) => !!s.life), friends = useFriends((s) => !!SERVER && s.phase !== 'off')
  const [sound, setHeard] = useState(soundOn)
  const close = () => set({ menu: false })
  const option = 'h-12 flex-1 rounded-lg px-4 font-semibold'
  return (
    <div className="absolute inset-0 z-30 flex justify-end bg-ink/40" onClick={close}>
      <section role="dialog" aria-label="Menu" className="h-full w-full max-w-sm overflow-y-auto bg-white p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-extrabold">Menu</h2>
          <button className="h-12 rounded-full bg-ink px-5 font-bold text-white" onClick={close} autoFocus>Close</button>
        </div>

        {friends && <BackCode />}
        <label className="mt-4 flex h-12 items-center gap-3">
          <input type="checkbox" className="size-5 accent-sea" checked={sound} onChange={(e) => { setSound(e.target.checked); setHeard(e.target.checked) }} />
          Sound
        </label>
        <label className="flex h-12 items-center gap-3">
          <input type="checkbox" className="size-5 accent-sea" checked={showStats} onChange={(e) => set({ stats: e.target.checked })} />
          Show frame rate
        </label>
        <MapChoice />
        {finish.parts && <>
          <label className="flex h-12 items-center gap-3">
            <input type="checkbox" className="size-5 accent-sea" checked={fine} onChange={(e) => set({ fine: e.target.checked })} />
            High-quality look
          </label>
          {fine && <label className="flex h-12 items-center gap-3">
            <input type="checkbox" className="size-5 accent-sea" checked={rain} onChange={(e) => set({ rain: e.target.checked })} />
            Street just after rain
          </label>}
        </>}

        <button className={`${option} mt-4 w-full bg-slate-200`} onClick={friends ? () => void import('../friends/link').then((l) => l.leave()) : leave}>{friends ? 'Leave this street' : playing ? 'Save and go to the start screen' : 'Back to the start screen'}</button>

        {!friends && <>
          <button className={`${option} mt-4 w-full bg-slate-200`} onClick={startTest}>Test my phone</button>
          <p className="mt-1 text-sm text-slate-600">Half a minute on Long Street shows how smoothly the game runs here.{playing && ' Your week is saved first.'}</p>
        </>}

        {playing && <>
          <h3 className="mt-6 font-bold">How to play</h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 leading-snug text-slate-700">
            <li>Make {rand(RENT)} for the rent by Sunday night, and pay it in your room.</li>
            <li>The yellow arrow shows what to do next. Walk to the yellow light and tap the button that appears.</li>
            <li>Tap the small map to see the whole area. Pick a place there and the arrow leads you to it.</li>
            <li>There are three jobs: the coffee cart on Church Street, Auntie Joy’s stall on Greenmarket Square and Uncle Faiez’s taxi on Long Street. The last shifts start at {clock(STALL.lastStart)}.</li>
            <li>Eat before Food runs low, and sleep in your room from {clock(BEDTIME)}.</li>
            <li>Taxis stop at the blue signs. They cost {rand(FARE)} and save your legs.</li>
            <li>There’s a longer story too: six chapters, from finding your feet to a home and a shop of your own. Tap Goals to see where you are. On a phone it’s under your money.</li>
            <li>Chat to the people you work with. Each has a story, and good friends help you.</li>
            <li>For the sea, catch the Sea Point taxi at Long and Castle.</li>
            <li>Save up {rand(HIRE + TOLL)} and hire a car further up Long Street. Chapman’s Peak Drive is yours for the day, and the sunset from the lookout is worth it.</li>
          </ul>
        </>}
        {!playing && !friends && <h3 className="mt-5 font-bold">Go to a viewpoint</h3>}
        {!playing && !friends && <ul className="mt-1">
          {VIEWPOINTS.map((v) => (
            <li key={v.name}>
              <button className="min-h-12 w-full border-b border-slate-200 py-2 text-left" onClick={() => { goTo(v); close() }}>{v.name}</button>
            </li>
          ))}
          <li><button className="min-h-12 w-full border-b border-slate-200 py-2 text-left" onClick={() => { lookAtSea(); close() }}>Sea Point Promenade</button></li>
          <li><button className="min-h-12 w-full border-b border-slate-200 py-2 text-left" onClick={() => { lookFromMountain(); close() }}>The top of Table Mountain</button></li>
          <li><button className="min-h-12 w-full border-b border-slate-200 py-2 text-left" onClick={() => { driveCoast(); close() }}>Drive Chapman’s Peak</button></li>
        </ul>}
        <button className={`${option} mt-4 w-full bg-slate-200`} onClick={() => set({ menu: false, bare: true })}>Hide controls for a screenshot</button>
        <p className="mt-1 text-sm text-slate-600">Tap the screen to bring them back.</p>

        <h3 className="mt-7 font-bold">Map credits</h3>
        <div className="mt-2 space-y-2 text-sm leading-relaxed text-slate-700">
          <p>Streets, building outlines, trees and place names © <a className="underline" href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, under the Open Database Licence, via the <a className="underline" href="https://overturemaps.org">Overture Maps Foundation</a>.</p>
          <p>Some building outlines from Google Open Buildings and Microsoft. Most building heights: City of Cape Town 2023 laser survey, shared out within terraces. Heights along Chapman’s Peak: City of Cape Town ground contours. The rest are estimates from <a className="underline" href="https://sites.research.google/gr/open-buildings/temporal">Google Open Buildings 2.5D Temporal</a>, under CC BY 4.0.</p>
          <p>Mountain and ground: produced using Copernicus WorldDEM-30 © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA; all rights reserved.</p>
          <p>Colours of the mountain: contains modified Copernicus Sentinel data 2026.</p>
          <p>Surface scans and sky from <a className="underline" href="https://polyhaven.com">Poly Haven</a> (CC0).</p>
          <p>Hatchback and sedan on computers: <a className="underline" href="https://sketchfab.com/3d-models/4a169a5dec9f4407a47aa9b74f6bf5e4">Mazda 3 Hatchback vector</a> and <a className="underline" href="https://sketchfab.com/3d-models/95f32d0d23bf4db48b1b28843385685f">Generic Electric sedan vector</a> by Antonis_zks, <a className="underline" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, changed: simplified, resized, badges and wheels left off.</p>
          <p>Sounds, cut and mixed from recordings on Wikimedia Commons: {CREDITS.map((c, i) => <span key={c.page}>{i > 0 && '; '}<a className="underline" href={c.page}>{c.title}</a> by {c.by} (<LicenceLink of={c.licence} />)</span>)}.</p>
          <p>Voices made with <a className="underline" href="https://elevenlabs.io">ElevenLabs</a>. They are computer voices, not recordings of people on Long Street.</p>
          <p>People made with <a className="underline" href="https://static.makehumancommunity.org">MakeHuman</a> (CC0). Their movement comes from <a className="underline" href="http://mocap.cs.cmu.edu">mocap.cs.cmu.edu</a>. That database was created with funding from NSF EIA-0196217.</p>
          <p>Places to eat on Long Street carry the names of the real ones, which belong to their owners. Their menus, prices and rooms here are invented, and none of them has endorsed this game. Other shop names are invented. Landmarks are simplified and not endorsed by their owners.</p>
        </div>
      </section>
    </div>
  )
}

/** The small map can be put away. The big one opens from here either way. */
function MapChoice() {
  const mini = useAtlas((s) => s.mini)
  return (
    <div className="flex h-12 items-center justify-between gap-3">
      <label className="flex h-12 items-center gap-3">
        <input type="checkbox" className="size-5 accent-sea" checked={mini} onChange={(e) => showMini(e.target.checked)} />
        Mini map
      </label>
      <button className="h-11 rounded-lg bg-slate-200 px-4 font-semibold" onClick={() => useGame.getState().set({ menu: false, map: true })}>Open the map</button>
    </div>
  )
}

/** The code that brings this life to another phone. Only its fingerprint is kept, so it is made anew each time someone asks. */
function BackCode() {
  const purse = useFriends((s) => s.purse), [code, setCode] = useState(''), [state, setState] = useState<'' | 'asking' | 'failed' | 'copied'>('')
  if (!purse) return null
  const ask = async () => { setState('asking'); const c = await newBackCode(); setCode(c ?? ''); setState(c ? '' : 'failed') }
  const copy = () => navigator.clipboard?.writeText(code).then(() => setState('copied'), () => {})
  return (
    <div className="mt-4 rounded-xl bg-slate-100 p-4">
      <h3 className="font-extrabold">Play on another phone</h3>
      {code
        ? <><p className="mt-2 text-2xl font-extrabold tracking-wide whitespace-nowrap select-text">{code}</p>
          <p className="mt-1 text-sm">Keep it somewhere safe. Anyone who has it can play as you and spend your money. An older code no longer works.</p>
          <button className="mt-3 h-12 w-full rounded-lg bg-ink font-semibold text-white" onClick={copy}>{state === 'copied' ? 'Copied' : 'Copy the code'}</button></>
        : <><p className="mt-1 text-sm">A come-back code brings this life and its money to another phone, or back to this one if your browser forgets you.</p>
          <button className="mt-3 h-12 w-full rounded-lg bg-ink font-semibold text-white disabled:opacity-60" disabled={state === 'asking'} onClick={() => void ask()}>Get a come-back code</button>
          {state === 'failed' && <p role="alert" className="mt-2 text-sm font-semibold">That didn’t get through. Try again in a moment.</p>}</>}
    </div>
  )
}

const LicenceLink = ({ of }: { of: Licence }) => LICENCES[of] ? <a className="underline" href={LICENCES[of]}>{of}</a> : of
