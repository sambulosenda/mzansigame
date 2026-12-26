/** The whole area on one map: drag and pinch to look around it, tap a place to be led there. North is up. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { City } from '../city/data'
import { compass } from '../life/compass'
import { labelOf } from '../life/label'
import type { Spot } from '../life/places'
import { aboard, useLife } from '../life/store'
import { distance } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { player, useGame } from '../store'
import { THERE, onMap, pick, sortOf, useAtlas, way } from './atlas'
import type { Sort } from './atlas'
import { INK, SUN, chartOf, drawDot, drawRoute } from './chart'
import { MATE, matesNow } from './mates'

const PICTURES: Record<Sort, string> = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', work: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16', food: 'M7 3v7M4.5 3v4.5a2.5 2.5 0 005 0V3M7 10v11M17 21V3q-4 2-4 9h4',
  shop: 'M5 8h14l1 12H4zM9 8V6a3 3 0 016 0v2', taxi: 'M3 16V7h12l5 5v4zM3 12h17M10 7v5', person: 'M12 4a3.5 3.5 0 110 7 3.5 3.5 0 010-7zM5 21c0-9 14-9 14 0', night: 'M12 4l2.4 5.3 5.6.6-4.2 3.9 1.2 5.7-5-2.9-5 2.9 1.2-5.7L4 9.9l5.6-.6z',
}
const COLOURS: Record<Sort, string> = { home: '#2e7d4f', work: '#13212b', food: '#c2541b', shop: '#6d4aa3', taxi: '#1f4f8f', night: '#8c1f5c', person: '#0b6e78' }
/** Points to the metre: the furthest out, the closest in, and the closest it opens at. */
const FAR = 0.12, CLOSE = 5, OPENS = 1.2
/** Points of screen between two pins below which only the more useful one shows. */
const PIN = 30
/** Points taken up by the buttons on the right. */
const STRIP = 56
const RANKS: Sort[] = ['home', 'work', 'food', 'night', 'person', 'shop', 'taxi']
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

type View = { x: number; z: number; scale: number }

export function BigMap({ city }: { city: City }) {
  const canvas = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), me = useRef<SVGSVGElement>(null), sheet = useRef<HTMLElement>(null)
  const all = useAtlas((s) => s.spots), to = useAtlas((s) => s.to), life = useLife((s) => s.life), riding = useLife((s) => aboard(s)), aim = useLife((s) => s.aim)
  const spots = useMemo(() => all.filter((s) => onMap(s, life)).map((s) => ({ ...s, label: labelOf(s, life) })).sort((a, b) => RANKS.indexOf(sortOf(a.id)) - RANKS.indexOf(sortOf(b.id))), [all, life])
  const [size, setSize] = useState({ wide: 0, high: 0 }), [view, setView] = useState<View | null>(null), chart = useMemo(() => chartOf(city), [city])
  /** The place that was tapped while standing at it. */
  const [here, setHere] = useState('')
  const close = () => useGame.getState().set({ map: false })
  const { ground } = city

  const settle = (v: View): View => ({ scale: clamp(v.scale, FAR, CLOSE), x: clamp(v.x, ground.x0, ground.x1), z: clamp(v.z, ground.z0, ground.z1) })
  /** Zooms so that the same bit of street stays under a point of the screen. */
  const zoom = (by: number, u = size.wide / 2, v = size.high / 2) => setView((w) => {
    if (!w) return w
    const scale = clamp(w.scale * by, FAR, CLOSE), k = 1 / w.scale - 1 / scale
    return settle({ scale, x: w.x + (u - size.wide / 2) * k, z: w.z + (v - size.high / 2) * k })
  })

  useLayoutEffect(() => {
    const el = box.current!, watch = new ResizeObserver(() => setSize({ wide: el.clientWidth, high: el.clientHeight }))
    watch.observe(el)
    sheet.current?.focus()
    return () => watch.disconnect()
  }, [])
  // Opens on the player and every place.
  useEffect(() => {
    if (view || !size.wide) return
    const points: Pt[] = [[player.x, player.z], ...spots.map((s) => s.at)], xs = points.map((p) => p[0]), zs = points.map((p) => p[1])
    const [a, b, c, d] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
    // The buttons on the right cover a strip, so everything sits a little to the left.
    const scale = Math.min(OPENS, (size.wide - 60 - STRIP) / (b - a || 1), (size.high - 90) / (d - c || 1))
    setView(settle({ x: (a + b + STRIP / scale) / 2, z: (c + d) / 2, scale }))
  })
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (useGame.getState().menu || (e.code !== 'Escape' && e.code !== 'KeyM') || e.repeat) return
      e.preventDefault()
      e.stopPropagation()
      close()
    }
    addEventListener('keydown', press, true)
    return () => removeEventListener('keydown', press, true)
  }, [])

  // The streets are drawn when the view changes, and what moves is drawn over a copy of them.
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx || !view || !size.wide) return
    const dots = Math.min(2, devicePixelRatio || 1), wide = Math.round(size.wide * dots), high = Math.round(size.high * dots), look = { x: view.x, z: view.z, scale: view.scale * dots, wide, high }
    const still = document.createElement('canvas'), under = still.getContext('2d')!
    still.width = wide; still.height = high
    chart.paint(under, look)
    chart.name(under, look, 11.5 * dots)
    Object.assign(canvas.current!, { width: wide, height: high })
    const at = ([x, z]: Pt): Pt => [(x - look.x) * look.scale + wide / 2, (z - look.z) * look.scale + high / 2]
    let frame = 0, drawn = ''
    const draw = () => {
      frame = requestAnimationFrame(draw)
      const mates = matesNow(), key = [player.x, player.z, player.facing, ...(way.line[1] ?? []), ...(way.goal ?? []), ...mates.flatMap((m) => [m.x, m.z])].map((v) => v.toFixed(1)).join()
      if (key === drawn) return
      drawn = key
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.drawImage(still, 0, 0)
      drawRoute(ctx, way.line.map(at), 5 * dots)
      if (way.goal) drawDot(ctx, ...at(way.goal), 9 * dots, SUN, INK)
      const told: Pt[] = []
      for (const m of mates) {
        const [x, y] = at([m.x, m.z])
        drawDot(ctx, x, y, 6 * dots, MATE)
        // Names of friends who stand together would only cover each other.
        if (told.some(([u, v]) => Math.abs(u - x) < 110 * dots && Math.abs(v - y) < 15 * dots)) continue
        told.push([x, y])
        ctx.font = `700 ${12 * dots}px system-ui, sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'alphabetic'
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = 3 * dots
        ctx.strokeText(m.name, x, y - 11 * dots)
        ctx.fillStyle = MATE
        ctx.fillText(m.name, x, y - 11 * dots)
      }
      // The player is over the pins, so they can always find themselves.
      const [x, y] = at([player.x, player.z])
      if (me.current) me.current.style.transform = `translate(${x / dots - 13}px, ${y / dots - 13}px) rotate(${player.facing}rad)`
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [view, size, chart])

  // One finger drags, two pinch.
  const fingers = useRef(new Map<number, Pt>())
  const down = (e: React.PointerEvent) => { fingers.current.set(e.pointerId, [e.clientX, e.clientY]); e.currentTarget.setPointerCapture(e.pointerId) }
  const move = (e: React.PointerEvent) => {
    const all = fingers.current, was = all.get(e.pointerId)
    if (!was || !box.current) return
    const now: Pt = [e.clientX, e.clientY], other = [...all].find(([id]) => id !== e.pointerId)?.[1], edge = box.current.getBoundingClientRect()
    all.set(e.pointerId, now)
    if (other) zoom(Math.hypot(now[0] - other[0], now[1] - other[1]) / (Math.hypot(was[0] - other[0], was[1] - other[1]) || 1), (now[0] + other[0]) / 2 - edge.left, (now[1] + other[1]) / 2 - edge.top)
    const share = other ? 0.5 : 1
    setView((v) => v && settle({ ...v, x: v.x - ((now[0] - was[0]) * share) / v.scale, z: v.z - ((now[1] - was[1]) * share) / v.scale }))
  }
  const up = (e: React.PointerEvent) => { fingers.current.delete(e.pointerId) }

  const chosen = spots.find((s) => s.id === to) ?? null, goal = life ? spots.find((s) => s.id === aim) ?? null : null
  const choose = (s: Spot) => {
    const there = distance(s.at, [player.x, player.z]) < THERE
    setHere(there ? s.label : '')
    pick(there ? null : s.id)
    // Bring it into the picture if it is outside.
    setView((v) => { if (!v) return v; const u = Math.abs(s.at[0] - v.x) * v.scale, w = Math.abs(s.at[1] - v.z) * v.scale; return u > size.wide / 2 - 30 || w > size.high / 2 - 40 ? settle({ ...v, x: s.at[0], z: s.at[1] }) : v })
  }
  // The picked place always shows, then the more useful ones, as long as they don't cover each other.
  const pins: { s: Spot; x: number; y: number }[] = []
  if (view) for (const s of [...(chosen ? [chosen] : []), ...(goal && goal !== chosen ? [goal] : []), ...spots.filter((o) => o !== chosen && o !== goal)]) {
    const x = (s.at[0] - view.x) * view.scale + size.wide / 2, y = (s.at[1] - view.z) * view.scale + size.high / 2
    if (x > -20 && y > -20 && x < size.wide + 20 && y < size.high + 20 && !pins.some((p) => Math.hypot(p.x - x, p.y - y) < PIN)) pins.push({ s, x, y })
  }
  const round = 'grid size-11 place-items-center rounded-full bg-white text-2xl leading-none font-bold shadow-md'
  return (
    <section ref={sheet} role="dialog" aria-label="Map" tabIndex={-1} className="absolute inset-0 z-30 flex flex-col bg-white outline-none">
      <div className="flex items-center justify-between gap-3 px-4 py-2.5">
        <h2 className="text-xl font-extrabold">Map</h2>
        <button className="h-11 rounded-full bg-ink px-5 font-bold text-white" onClick={close}>Close</button>
      </div>
      <div ref={box} className="relative min-h-0 flex-1 overflow-hidden bg-[#dcd7cb]">
        <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 size-full cursor-grab touch-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={(e) => { const r = e.currentTarget.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * 0.0016), e.clientX - r.left, e.clientY - r.top) }} />
        {pins.map(({ s, x, y }) => (
          <button key={s.id} aria-label={s.label} title={s.label} aria-pressed={s === chosen} onClick={() => choose(s)} style={{ left: x, top: y, background: s === chosen ? SUN : COLOURS[sortOf(s.id)], color: s === chosen ? INK : '#fff' }} className={`absolute -mt-3.5 -ml-3.5 grid size-7 place-items-center rounded-full border-2 shadow ${s === goal && s !== chosen ? 'border-sun ring-2 ring-sun' : 'border-white'} ${s === chosen ? 'z-10 scale-125' : ''}`}><Picture sort={sortOf(s.id)} /></button>
        ))}
        <svg ref={me} viewBox="0 0 24 24" className="pointer-events-none absolute top-0 left-0 z-20 size-6.5 overflow-visible" aria-hidden="true"><path d="M12 1l8 20-8-4.5L4 21z" fill={INK} stroke="#fff" strokeWidth="2.6" strokeLinejoin="round" paintOrder="stroke" /></svg>
        <div className="absolute top-3 right-3 z-30 flex flex-col gap-2">
          <button className={round} aria-label="Zoom in" onClick={() => zoom(1.5)}>+</button>
          <button className={round} aria-label="Zoom out" onClick={() => zoom(1 / 1.5)}>−</button>
          <button className={round} aria-label="Show where I am" onClick={() => setView((v) => v && settle({ x: player.x, z: player.z, scale: Math.max(v.scale, OPENS) }))}><svg viewBox="0 0 24 24" className="size-5" aria-hidden="true"><path d="M12 2l7 19-7-4.5L5 21z" fill="currentColor" /></svg></button>
        </div>
        <a className="absolute bottom-0 left-0 bg-white/85 px-1.5 py-0.5 text-xs underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
      </div>
      <div className="px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {chosen
          ? <div className="mb-2.5 flex items-center gap-2"><p className="min-w-0 flex-1 leading-tight font-bold">{chosen.label}{!riding && <Gap key={chosen.id} />}</p>
            <button className="h-11 shrink-0 rounded-full bg-slate-200 px-4 font-bold" onClick={() => pick(null)}>Clear</button>
            <button className="h-11 shrink-0 rounded-full bg-sun px-5 font-bold" onClick={close}>Let’s go</button></div>
          : <p className="mb-2 text-sm font-semibold text-slate-600" role="status">{here ? `You’re at ${here} now.` : 'Tap a place to be led there.'}</p>}
        <ul className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap short:flex-nowrap">
          {spots.map((s) => <li key={s.id} className="shrink-0"><button aria-pressed={s === chosen} onClick={() => choose(s)} className={`flex h-11 items-center gap-2 rounded-full pr-4 pl-2 text-sm font-semibold whitespace-nowrap ${s === chosen ? 'bg-sun' : 'bg-slate-100'}`}><span className="grid size-7 place-items-center rounded-full text-white" style={{ background: COLOURS[sortOf(s.id)] }}><Picture sort={sortOf(s.id)} /></span>{s.label}</button></li>)}
        </ul>
      </div>
    </section>
  )
}

const Picture = ({ sort }: { sort: Sort }) => <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PICTURES[sort]} /></svg>

/** Metres to walk to the picked place. The way is worked out a moment after picking it. */
function Gap() {
  const [text, setText] = useState('')
  useEffect(() => { const t = setInterval(() => setText(way.line.length ? `${Math.round(compass.gap)} m away` : ''), 300); return () => clearInterval(t) }, [])
  return <span className="block text-sm font-normal tabular-nums">{text || ' '}</span>
}
