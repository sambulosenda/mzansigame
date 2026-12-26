/** The small round map in the corner. It turns with the view, so up is always straight ahead. A tap opens the big one. */
import { useEffect, useRef } from 'react'
import type { City } from '../city/data'
import type { Pt } from '../shared/geometry'
import { input, player, useGame } from '../store'
import { way } from './atlas'
import { INK, SUN, chartOf, drawDot, drawMe, drawRoute } from './chart'
import { MATE, matesNow } from './mates'

/** Metres from the middle to the rim, and how far the player walks before the streets are drawn again. */
const REACH = { phone: 75, computer: 95 }, SPARE = 45
/** Milliseconds between pictures. The map needs fewer than the street does. */
const EVERY = 33

export function MiniMap({ city, touch }: { city: City; touch: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null), size = touch ? 92 : 168
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    const chart = chartOf(city), dots = Math.min(2, devicePixelRatio || 1), wide = Math.round(size * dots), half = wide / 2, reach = touch ? REACH.phone : REACH.computer, scale = half / reach
    // The streets round the player are drawn once, and that picture is turned and slid until they near its edge.
    const patch = document.createElement('canvas'), under = patch.getContext('2d')!, span = Math.ceil((reach + SPARE) * 2 * scale), middle: Pt = [Infinity, Infinity]
    patch.width = patch.height = span
    canvas.current!.width = canvas.current!.height = wide
    let frame = 0, last = 0, drawn = ''
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw)
      if (now - last < EVERY) return
      last = now
      const { x, z, facing } = player, { yaw } = input, mates = matesNow(), { line, goal } = way
      const key = [x, z, ...mates.flatMap((m) => [m.x, m.z]), ...(goal ?? []), ...(line[1] ?? [])].map((v) => v.toFixed(1)).join() + yaw.toFixed(2) + facing.toFixed(2)
      if (key === drawn) return
      drawn = key
      if (Math.hypot(x - middle[0], z - middle[1]) > SPARE) { middle[0] = x; middle[1] = z; chart.paint(under, { x, z, scale, wide: span, high: span }) }
      const cos = Math.cos(-yaw), sin = Math.sin(-yaw)
      const at = (px: number, pz: number): Pt => { const u = (px - x) * scale, v = (pz - z) * scale; return [half + u * cos - v * sin, half + u * sin + v * cos] }
      /** The same, but kept inside the rim. */
      const near = (px: number, pz: number, edge: number): Pt => { const [u, v] = at(px, pz), d = Math.hypot(u - half, v - half), k = Math.min(1, (half - edge) / (d || 1)); return [half + (u - half) * k, half + (v - half) * k] }
      ctx.setTransform(cos, sin, -sin, cos, half, half)
      ctx.drawImage(patch, (middle[0] - x) * scale - span / 2, (middle[1] - z) * scale - span / 2)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      if (line.length) drawRoute(ctx, [at(x, z), ...line.slice(1).map(([px, pz]) => at(px, pz))], 4 * dots)
      for (const m of mates) drawDot(ctx, ...near(m.x, m.z, 9 * dots), 4.5 * dots, MATE)
      if (goal) drawDot(ctx, ...near(...goal, 9 * dots), 5.5 * dots, SUN, INK)
      const north = half - 9 * dots, nx = half + Math.sin(-yaw) * north, ny = half - Math.cos(-yaw) * north
      drawDot(ctx, nx, ny, 6.5 * dots, INK, INK)
      ctx.fillStyle = '#ffffff'
      ctx.font = `800 ${9 * dots}px system-ui, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('N', nx, ny + 0.5 * dots)
      drawMe(ctx, half, half, 8 * dots, facing - yaw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [city, size, touch])
  return (
    <button className="pointer-events-auto shrink-0 overflow-hidden rounded-full border-[3px] border-white bg-white shadow-md" style={{ width: size, height: size }} aria-label="Open the map" title={touch ? 'Open the map' : 'Open the map (M)'} onClick={(e) => { e.currentTarget.blur(); useGame.getState().set({ map: true }) }}>
      <canvas ref={canvas} className="block size-full" />
    </button>
  )
}
