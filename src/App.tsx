import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { loadAssets } from './city/assets'
import type { Assets } from './city/assets'
import { loadCity } from './city/data'
import type { City } from './city/data'
import type { SeaPoint } from './seapoint/load'
import type { Promenade } from './seapoint/Promenade'
import type { Mountain } from './mountain/load'
import type { Summit } from './mountain/Summit'
import type { Coast } from './coast/load'
import type { Drive } from './coast/Drive'
import { landed, lost, move, useLife, world } from './life/store'
import { Scene } from './city/Scene'
import { useKeyboard, useLook } from './player/controls'
import { Opening } from './player/Opening'
import { Player } from './player/Player'
import { Trial } from './player/Trial'
import { distance, nearestOnSegment } from './shared/geometry'
import { toWorld } from './shared/projection'
import { GOAL, createPace, recall, remember, sharpest, tier } from './pace'
import type { Screen } from './pace'
import { daytime, input, player, stats, useGame } from './store'
import { Hud } from './ui/Hud'
import { Intro } from './ui/Intro'
import { START, VIEWPOINTS } from './viewpoints'
import type { Viewpoint } from './viewpoints'

export function goTo(city: City, v: Viewpoint) {
  // Stand in the middle of the named street, whatever the rounding of the coordinates.
  const at = toWorld([v.lon, v.lat])
  const spots = city.streets.filter((s) => s.name === v.on).flatMap((s) => s.line.slice(1).map((p, i) => nearestOnSegment(at, s.line[i], p)))
  const [x, z] = city.collider.resolve(...spots.reduce((a, b) => (distance(b, at) < distance(a, at) ? b : a), spots[0] ?? at), 0.4)
  Object.assign(player, { x, z, y: city.ground.heightAt(x, z), facing: (v.yaw * Math.PI) / 180 })
  input.yaw = player.facing
  input.pitch = v.pitch ?? 0.02
}

const LIMIT = Number(new URLSearchParams(location.search).get('frames'))

/** ?time=20.5 lights the street for half past eight in the evening, for screenshots. */
const HOUR = parseFloat(new URLSearchParams(location.search).get('time') ?? '')
if (Number.isFinite(HOUR)) daytime.minutes = HOUR * 60
/** ?day=2 shows that day's wind and load-shedding. */
const DAY = Number(new URLSearchParams(location.search).get('day'))
if (Number.isInteger(DAY) && DAY > 0) daytime.day = DAY

/** #view-3 opens the third viewpoint with no controls, for screenshots. */
function openHash(city: City) {
  const n = Number(/^#view-(\d+)$/.exec(location.hash)?.[1])
  const view = VIEWPOINTS[n - 1]
  // #at:-120,340,215,0 stands anywhere: metres east and south of the middle, compass bearing, tilt.
  const at = /^#at:([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)$/.exec(location.hash)?.slice(1).map(Number)
  if (at) {
    Object.assign(player, { x: at[0], z: at[1], y: city.ground.heightAt(at[0], at[1]), facing: (at[2] * Math.PI) / 180 })
    input.yaw = player.facing
    input.pitch = at[3]
    useGame.getState().set({ started: true, bare: true })
    return true
  }
  if (!view) return false
  goTo(city, view)
  useGame.getState().set({ started: true, bare: true })
  return true
}

type Shore = { place: SeaPoint; Promenade: typeof Promenade }
type Peak = { place: Mountain; Summit: typeof Summit }
type Road = { place: Coast; Drive: typeof Drive }
/** Lets the player see a place once it has really been drawn, after the slow first frames. */
function Landing() {
  const frames = useRef(0), up = useLife((s) => !!s.journey?.up)
  useEffect(() => { frames.current = 0 }, [up])
  useFrame(() => { if (up && ++frames.current === 4) landed() })
  return null
}

/** #sea:-2950,-800,320,0 stands anywhere at Sea Point, and #mountain:-1370,3960,0,0 anywhere on the mountain, for screenshots. #coast:5300,3,0,0.1 parks the car 5 300 metres along Chapman's Peak Drive, 3 metres towards the sea. */
const AWAY = /^#(sea|mountain|coast):([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)$/

/** Counts frames. */
function Meter() {
  const { gl, setFrameloop } = useThree()
  const state = useRef({ frames: 0, since: performance.now(), last: performance.now(), longest: 0, total: 0 })
  // A new viewpoint starts the count again.
  useEffect(() => {
    if (!LIMIT) return
    const again = () => { state.current.total = 0; document.title = ''; setFrameloop('always') }
    addEventListener('hashchange', again)
    return () => removeEventListener('hashchange', again)
  }, [setFrameloop])
  useFrame(() => {
    const s = state.current
    s.frames++
    // ?frames=20 stops after that many frames, for screenshots on machines with no graphics card.
    if (LIMIT && !useLife.getState().journey && ++s.total >= LIMIT) { setFrameloop('never'); document.title = 'still' }
    const now = performance.now(), gone = now - s.since
    s.longest = Math.max(s.longest, now - s.last)
    s.last = now
    if (gone < 1000) return
    stats.fps = Math.round((s.frames * 1000) / gone)
    stats.calls = gl.info.render.calls
    stats.triangles = gl.info.render.triangles
    stats.longest = Math.round(s.longest)
    s.longest = 0
    s.frames = 0
    s.since = now
  })
  return null
}

/** This screen, for working out how sharply to draw. */
const screenNow = (phone: boolean): Screen => ({ wide: innerWidth, high: innerHeight, dots: devicePixelRatio, phone })

/** Draws less sharply, and then leaves out the costliest extras, until the game moves smoothly. Counts from when the player starts, not while the start screen is up. */
function Pacer({ phone }: { phone: boolean }) {
  const last = useRef(0), started = useGame((s) => s.started), fine = useGame((s) => s.fine), area = useLife((s) => s.area)
  const { width, height } = useThree((s) => s.size), points = useRef(width * height), chosen = useRef(fine)
  const pace = useMemo(() => createPace({ sharp: useGame.getState().sharp, tier: tier.level, fine: useGame.getState().fine }, phone ? GOAL.phone : GOAL.computer), [phone])
  useEffect(() => { pace.begin(pace.now) }, [pace, started, area])
  // Another size of window, or a look picked in the menu, gets a full try. A phone's address bar sliding away doesn't count.
  useEffect(() => {
    const resized = Math.abs((width * height) / points.current - 1) > 0.2
    if (!resized && fine === pace.now.fine) return
    points.current = width * height
    chosen.current = fine
    tier.level = 3
    const load = { sharp: sharpest(screenNow(phone), fine), tier: 3, fine }
    pace.begin(load)
    remember(screenNow(phone), null)
    useGame.getState().set({ sharp: load.sharp })
  }, [pace, phone, fine, width, height])
  useFrame(() => {
    const now = performance.now(), ms = now - last.current
    last.current = now
    if (LIMIT || !started || useLife.getState().journey) return
    const next = pace.add(ms)
    if (!next) return
    tier.level = next.tier
    // A look the player didn't turn off is tried again next time.
    if (next.fine === chosen.current) remember(screenNow(phone), next)
    useGame.getState().set({ sharp: next.sharp, fine: next.fine })
  })
  return null
}

export function App() {
  const [city, setCity] = useState<City | null>(null)
  const [error, setError] = useState('')
  const [assets, setAssets] = useState<Assets | null>(null), [progress, setProgress] = useState(0)
  const started = useGame((s) => s.started), bare = useGame((s) => s.bare), testing = useGame((s) => s.testing), sharp = useGame((s) => s.sharp)
  const stage = useRef<HTMLDivElement>(null)
  // Other parts of the city are fetched when someone goes there, and Long Street stays up until they are.
  const area = useLife((s) => s.area), journey = useLife((s) => s.journey), [shore, setShore] = useState<Shore | null>(null), [peak, setPeak] = useState<Peak | null>(null), [road, setRoad] = useState<Road | null>(null), to = journey?.to, [dark, setDark] = useState(false)
  const riding = useLife((s) => !!s.far)
  const at = dark && to && (to === 'town' || (to === 'seapoint' ? shore : to === 'coast' ? road : peak)) ? to : area
  // The screen goes black first, because putting up the other place keeps the browser busy for a moment.
  useEffect(() => {
    if (!to) return setDark(false)
    const wait = setTimeout(() => setDark(true), useLife.getState().far ? 450 : 80)
    return () => clearTimeout(wait)
  }, [to])
  const coming = useRef<Promise<Shore> | null>(null), soon = useLife((s) => s.far?.to), climbing = useRef<Promise<Peak> | null>(null), phone = !!assets?.phone
  useEffect(() => {
    if ((to !== 'mountain' && soon !== 'mountain') || peak) return
    const get = (climbing.current ??= import('./mountain').then(async (part) => ({ place: await part.loadMountain(phone), Summit: part.Summit })))
    get.then(setPeak).catch(() => { climbing.current = null; if (to) lost() })
  }, [to, soon, peak, phone])
  useEffect(() => {
    if ((to !== 'seapoint' && soon !== 'seapoint') || shore) return
    // Fetched from the moment someone gets in, so the dark in the middle is short.
    const get = (coming.current ??= import('./seapoint').then(async (part) => ({ place: await part.loadSeaPoint(), Promenade: part.Promenade })))
    get.then(setShore).catch(() => { coming.current = null; if (to) lost() })
  }, [to, soon, shore])
  const setting = useRef<Promise<Road> | null>(null)
  useEffect(() => {
    if (to !== 'coast' || road) return
    const get = (setting.current ??= import('./coast').then(async (part) => ({ place: await part.loadCoast(phone), Drive: part.Drive })))
    get.then(setRoad).catch(() => { setting.current = null; lost() })
  }, [to, road, phone])
  const here = (at === 'coast' && road ? road.place.city : at === 'seapoint' && shore ? shore.place.city : at === 'mountain' && peak ? peak.place.city : city)!
  useKeyboard()
  useLook(stage)
  // Until the street is really drawn, the start screen shows a picture of the same view from index.html.
  const [drawn, setDrawn] = useState(false), making = useLife((s) => !!s.making), begin = useCallback(() => { if (city) goTo(city, START) }, [city]), show = useCallback(() => setDrawn(true), [])
  useEffect(() => {
    if (!drawn && !started) return
    const wait = setTimeout(() => document.getElementById('first')?.remove(), started ? 0 : 1500)
    return () => clearTimeout(wait)
  }, [drawn, started])

  const load = useCallback(() => {
    setError('')
    // Computers get the high-quality look unless asked not to. Phones have a lighter one of their own.
    const search = new URLSearchParams(location.search), look = search.get('look'), rich = !matchMedia('(pointer: coarse)').matches
    const fine = rich ? import('./fine').then(async (f) => { await f.prepare(); useGame.getState().set({ fine: look ? look !== 'plain' : recall(screenNow(false))?.fine ?? true, rain: search.has('rain') }) }).catch(() => {}) : look === 'plain' ? null : import('./phone').then((p) => p.prepare()).catch(() => {})
    Promise.all([loadCity(), loadAssets(setProgress), fine]).then(([c, a]) => {
      goTo(c, START)
      openHash(c)
      const [, where, ...spot] = AWAY.exec(location.hash)?.map((v, i) => (i < 2 ? v : Number(v))) as [string, string, ...number[]] ?? []
      if (where) move(where === 'sea' ? 'seapoint' : where === 'coast' ? 'coast' : 'mountain', '', () => {
        if (where === 'coast') { world.put([spot[0], spot[1]], undefined, true); Object.assign(input, { yaw: input.yaw + (spot[2] * Math.PI) / 180, pitch: spot[3], looked: Infinity }); return useGame.getState().set({ started: true, bare: true }) }
        Object.assign(player, { x: spot[0], z: spot[1], facing: (spot[2] * Math.PI) / 180 })
        input.yaw = player.facing
        input.pitch = spot[3]
        useGame.getState().set({ started: true, bare: true })
      })
      const screen = screenNow(a.phone), { fine: on } = useGame.getState(), kept = LIMIT ? null : recall(screen)
      if (kept?.fine === on) tier.level = kept.tier
      useGame.getState().set({ sharp: kept?.fine === on ? kept.sharp : sharpest(screen, on) })
      setAssets(a)
      setCity(c)
    }).catch((e: Error) => setError(e.message))
  }, [])
  useEffect(load, [load])
  useEffect(() => {
    if (!city) return
    const change = () => { openHash(city) }
    addEventListener('hashchange', change)
    return () => removeEventListener('hashchange', change)
  }, [city])

  return (
    <div className="relative h-full font-sans text-ink">
      <div ref={stage} className={`absolute inset-0 isolate touch-none transition-opacity duration-1000 ${drawn || started ? '' : 'opacity-0'}`}>
        {city && assets && (
          <Canvas
            shadows="percentage" dpr={sharp} flat
            camera={{ fov: 62, near: 0.25, far: 20000 }} gl={{ antialias: false, powerPreference: 'high-performance' }}
          >
            {at === 'coast' && road ? <road.Drive place={road.place} assets={assets} /> : at === 'seapoint' && shore ? <shore.Promenade place={shore.place} assets={assets} /> : at === 'mountain' && peak ? <peak.Summit place={peak.place} assets={assets} /> : <Scene city={city} assets={assets} />}
            <Player key={at} city={here} />
            {/* Not while someone is on their way here to carry on, or it would move them to its own spot. */}
            {!started && !making && !journey && at === 'town' && <Opening city={city} start={begin} drawn={show} />}
            {testing && at === 'town' && <Trial city={city} />}
            <Landing />
            <Meter />
            <Pacer phone={assets.phone} />
          </Canvas>
        )}
      </div>
      {started && !bare && city && <Hud city={here} goTo={(v) => move('town', '', () => goTo(city, v))} lookAtSea={() => move('seapoint', 'Sea Point', () => world.go('town'))} lookFromMountain={() => move('mountain', 'Table Mountain', () => world.go('down'))} driveCoast={() => move('coast', 'Chapman’s Peak Drive', () => world.go('hire'))} />}
      {!started && <Intro ready={!!city} progress={progress} error={error} retry={load} />}
      {journey && <div className={`${riding ? 'dusk ' : ''}absolute inset-0 z-50 flex items-center justify-center bg-black text-3xl font-bold text-white`} role="status">{journey.text}</div>}
      {bare && (
        <button
          className="absolute inset-0 opacity-0" aria-label="Show the controls again"
          onClick={() => useGame.getState().set({ bare: false })}
        />
      )}
    </div>
  )
}
