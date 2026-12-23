import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useRef, useState } from 'react'
import { loadAssets } from './city/assets'
import type { Assets } from './city/assets'
import { loadCity } from './city/data'
import type { City } from './city/data'
import { Scene } from './city/Scene'
import { useKeyboard, useLook } from './player/controls'
import { Player } from './player/Player'
import { distance, nearestOnSegment } from './shared/geometry'
import { toWorld } from './shared/projection'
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

/** Counts frames, and drops the resolution on phones that can't keep up. */
function Meter() {
  const { gl, setDpr, setFrameloop } = useThree()
  const state = useRef({ frames: 0, since: performance.now(), slow: 0, total: 0 })
  useFrame(() => {
    const s = state.current
    s.frames++
    // ?frames=20 stops after that many frames, for screenshots on machines with no graphics card.
    if (LIMIT && ++s.total >= LIMIT) { setFrameloop('never'); document.title = 'still' }
    const now = performance.now(), gone = now - s.since
    if (gone < 1000) return
    stats.fps = Math.round((s.frames * 1000) / gone)
    stats.calls = gl.info.render.calls
    stats.triangles = gl.info.render.triangles
    s.slow = stats.fps < 28 && gone < 2000 ? s.slow + 1 : 0
    if (!LIMIT && s.slow >= 4 && gl.getPixelRatio() > 0.8) {
      setDpr(Math.max(0.75, gl.getPixelRatio() * 0.8))
      s.slow = 0
    }
    s.frames = 0
    s.since = now
  })
  return null
}

export function App() {
  const [city, setCity] = useState<City | null>(null)
  const [error, setError] = useState('')
  const [assets, setAssets] = useState<Assets | null>(null), [progress, setProgress] = useState(0)
  const started = useGame((s) => s.started), bare = useGame((s) => s.bare)
  const stage = useRef<HTMLDivElement>(null)
  useKeyboard()
  useLook(stage)

  const load = useCallback(() => {
    setError('')
    Promise.all([loadCity(), loadAssets(setProgress)]).then(([c, a]) => {
      goTo(c, START)
      openHash(c)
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
      <div ref={stage} className="absolute inset-0 isolate touch-none">
        {city && assets && (
          <Canvas
            shadows="percentage" dpr={[1, assets.phone ? 1.5 : 2]} flat
            camera={{ fov: 62, near: 0.25, far: 20000 }} gl={{ antialias: false, powerPreference: 'high-performance' }}
          >
            <Scene city={city} assets={assets} />
            <Player city={city} />
            <Meter />
          </Canvas>
        )}
      </div>
      {started && !bare && city && <Hud goTo={(v) => goTo(city, v)} />}
      {!started && <Intro ready={!!city} progress={progress} error={error} retry={load} />}
      {bare && (
        <button
          className="absolute inset-0 opacity-0" aria-label="Show the controls again"
          onClick={() => useGame.getState().set({ bare: false })}
        />
      )}
    </div>
  )
}
