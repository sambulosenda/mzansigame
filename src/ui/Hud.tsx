import { useEffect, useState } from 'react'
import { stats, useGame } from '../store'
import { VIEWPOINTS } from '../viewpoints'
import type { Viewpoint } from '../viewpoints'
import { Joystick } from './Joystick'

export function Hud({ goTo }: { goTo: (v: Viewpoint) => void }) {
  const { street, menu, stats: showStats, set } = useGame()
  const [touch] = useState(() => matchMedia('(pointer: coarse)').matches)
  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4">
        {street
          ? <p className="rounded-md border-2 border-white bg-[#0b5d3b] px-4 py-1.5 text-lg font-bold text-white shadow-md" aria-live="polite">{street}</p>
          : <span />}
        <button className="pointer-events-auto h-12 rounded-full bg-white px-5 font-bold shadow-md" onClick={() => set({ menu: true })}>Menu</button>
      </div>
      {showStats && <Speed />}
      {touch && <Joystick />}
      {menu && <Menu goTo={goTo} />}
    </>
  )
}

function Speed() {
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [])
  return (
    <p className="pointer-events-none absolute top-20 left-4 rounded-md bg-ink/80 px-3 py-2 text-sm text-white tabular-nums">
      {stats.fps} frames a second<br />{stats.calls} draw calls<br />{stats.triangles.toLocaleString('en-ZA')} triangles
    </p>
  )
}

function Menu({ goTo }: { goTo: (v: Viewpoint) => void }) {
  const { quality, stats: showStats, set, setQuality } = useGame()
  const close = () => set({ menu: false })
  const option = 'h-12 flex-1 rounded-lg px-4 font-semibold'
  return (
    <div className="absolute inset-0 flex justify-end bg-ink/40" onClick={close}>
      <section role="dialog" aria-label="Menu" className="h-full w-full max-w-sm overflow-y-auto bg-white p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-extrabold">Menu</h2>
          <button className="h-12 rounded-full bg-ink px-5 font-bold text-white" onClick={close} autoFocus>Close</button>
        </div>

        <h3 className="mt-6 font-bold">Graphics</h3>
        <div className="mt-2 flex gap-2">
          {(['low', 'high'] as const).map((q) => (
            <button key={q} aria-pressed={quality === q} className={`${option} ${quality === q ? 'bg-sea text-white' : 'bg-slate-200'}`} onClick={() => setQuality(q)}>
              {q === 'low' ? 'Fast' : 'Detailed'}
            </button>
          ))}
        </div>
        <label className="mt-3 flex h-12 items-center gap-3">
          <input type="checkbox" className="size-5 accent-sea" checked={showStats} onChange={(e) => set({ stats: e.target.checked })} />
          Show frame rate
        </label>

        <h3 className="mt-5 font-bold">Go to a viewpoint</h3>
        <ul className="mt-1">
          {VIEWPOINTS.map((v) => (
            <li key={v.name}>
              <button className="min-h-12 w-full border-b border-slate-200 py-2 text-left" onClick={() => { goTo(v); close() }}>{v.name}</button>
            </li>
          ))}
        </ul>
        <button className={`${option} mt-4 w-full bg-slate-200`} onClick={() => set({ menu: false, bare: true })}>Hide controls for a screenshot</button>
        <p className="mt-1 text-sm text-slate-600">Tap the screen to bring them back.</p>

        <h3 className="mt-7 font-bold">Map credits</h3>
        <div className="mt-2 space-y-2 text-sm leading-relaxed text-slate-700">
          <p>Streets, building outlines, trees and place names © <a className="underline" href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, under the Open Database Licence, via the <a className="underline" href="https://overturemaps.org">Overture Maps Foundation</a>.</p>
          <p>Some building outlines from Google Open Buildings and Microsoft. Most building heights are estimates from <a className="underline" href="https://sites.research.google/gr/open-buildings/temporal">Google Open Buildings 2.5D Temporal</a>, under CC BY 4.0, adjusted to local floor counts.</p>
          <p>Mountain and ground: produced using Copernicus WorldDEM-30 © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA; all rights reserved.</p>
          <p>Shop names are invented. Landmarks are simplified and not endorsed by their owners.</p>
        </div>
      </section>
    </div>
  )
}
