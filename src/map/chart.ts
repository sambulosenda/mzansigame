/** Draws the city from above: streets, buildings, squares, grass and sea. The small map and the big one share it. */
import type { City } from '../city/data'
import { unpackRing } from '../shared/format'
import type { Pt } from '../shared/geometry'

export const INK = '#13212b', SUN = '#f6b51e', ROUTE = '#1f6fb2'
const LAND = '#dcd7cb', SEA = '#8fc0dd', SAND = '#f0dfb0', GRASS = '#aecb95', SQUARE = '#efe2c8', ROAD = '#ffffff', LANE = '#f4f1ea', FOOT = '#efe2c8', BLOCK = '#b7ae9f'

type Box = readonly [number, number, number, number]
type Shape = { line: Pt[]; box: Box }
type Way = Shape & { width: number; colour: string }
/** What part of the city to draw: the middle in metres, and dots to the metre. */
export type Look = { x: number; z: number; scale: number; wide: number; high: number }

const shape = (line: Pt[]): Shape => {
  let [a, b, c, d] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, z] of line) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z) }
  return { line, box: [a, b, c, d] }
}
/** Street names the way people here write them. */
export const named = (name: string) => name.replace('Saint ', 'St ')

export function createChart(city: City) {
  const rings = (list: number[][]) => list.map((r) => shape(unpackRing(r) as Pt[]))
  const blocks = [...[...city.near, ...city.far].map((b) => b.ring as Pt[]), ...(city.away?.outlines ?? [])].map(shape), greens = rings(city.props.greens), squares = rings(city.props.squares), sands = (city.away?.sands.beaches ?? []).map(shape)
  // Lanes and paths go under the roads they meet.
  const ways = (['foot', 'service', 'road'] as const).flatMap((kind) => city.streets.filter((s) => s.kind === kind).map((s): Way => ({ ...shape(s.line), width: s.width, colour: kind === 'road' ? ROAD : kind === 'foot' ? FOOT : LANE })))
  const signs = city.streets.filter((s) => s.name).map((s) => {
    const a = s.line[0], b = s.line[s.line.length - 1], turn = Math.atan2(b[1] - a[1], b[0] - a[0])
    // Never upside down.
    return { name: named(s.name!), at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Pt, long: Math.hypot(b[0] - a[0], b[1] - a[1]), turn: turn > Math.PI / 2 ? turn - Math.PI : turn <= -Math.PI / 2 ? turn + Math.PI : turn }
  }).sort((a, b) => b.long - a.long)

  /** Everything that stays put. */
  function paint(ctx: CanvasRenderingContext2D, { x, z, scale, wide, high }: Look) {
    const left = x - wide / 2 / scale, top = z - high / 2 / scale, right = x + wide / 2 / scale, bottom = z + high / 2 / scale
    const seen = ({ box }: Shape) => box[2] > left - 12 && box[0] < right + 12 && box[3] > top - 12 && box[1] < bottom + 12
    const fill = (shapes: Shape[], colour: string) => {
      ctx.beginPath()
      for (const s of shapes) if (seen(s)) { s.line.forEach(([px, pz], i) => (i ? ctx.lineTo(px, pz) : ctx.moveTo(px, pz))); ctx.closePath() }
      ctx.fillStyle = colour
      ctx.fill()
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = city.away && !city.away.wide ? SEA : LAND
    ctx.fillRect(0, 0, wide, high)
    ctx.setTransform(scale, 0, 0, scale, wide / 2 - x * scale, high / 2 - z * scale)
    if (city.away) { fill(sands, SAND); fill([shape(city.away.coast)], LAND) }
    fill(greens, GRASS)
    fill(squares, SQUARE)
    ctx.lineCap = ctx.lineJoin = 'round'
    for (const w of ways) {
      if (!seen(w)) continue
      ctx.beginPath()
      w.line.forEach(([px, pz], i) => (i ? ctx.lineTo(px, pz) : ctx.moveTo(px, pz)))
      ctx.strokeStyle = w.colour
      ctx.lineWidth = Math.max(w.width, 2.2 / scale)
      ctx.stroke()
    }
    fill(blocks, BLOCK)
  }

  /** Street names, the longest streets first, wherever they fit. `size` is the height of the letters in dots. */
  function name(ctx: CanvasRenderingContext2D, { x, z, scale, wide, high }: Look, size: number) {
    const put: { x: number; y: number; r: number; name: string }[] = []
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.font = `600 ${size}px "Avenir Next", "Segoe UI", Roboto, system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    for (const s of signs) {
      const px = (s.at[0] - x) * scale + wide / 2, py = (s.at[1] - z) * scale + high / 2, room = s.long * scale
      if (room < size * 3) break
      if (px < 0 || py < 0 || px > wide || py > high) continue
      const r = ctx.measureText(s.name).width / 2
      // It may run on a little into the next block of the same street.
      if (r * 2 > room * 1.5 || put.some((o) => Math.hypot(o.x - px, o.y - py) < (o.name === s.name ? size * 26 : (o.r + r) * 0.75))) continue
      put.push({ x: px, y: py, r, name: s.name })
      ctx.setTransform(Math.cos(s.turn), Math.sin(s.turn), -Math.sin(s.turn), Math.cos(s.turn), px, py)
      ctx.strokeStyle = '#ffffffdd'
      ctx.lineWidth = size * 0.3
      ctx.strokeText(s.name, 0, 0)
      ctx.fillStyle = '#4b5563'
      ctx.fillText(s.name, 0, 0)
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
  }
  return { paint, name }
}
export type Chart = ReturnType<typeof createChart>

const charts = new WeakMap<City, Chart>()
/** One for each part of the city, made when a map first shows it. */
export function chartOf(city: City) {
  const had = charts.get(city) ?? createChart(city)
  charts.set(city, had)
  return had
}

/** The way to walk, in the canvas's own dots. */
export function drawRoute(ctx: CanvasRenderingContext2D, line: Pt[], wide: number) {
  if (line.length < 2) return
  ctx.beginPath()
  line.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = wide * 1.7
  ctx.stroke()
  ctx.strokeStyle = ROUTE
  ctx.lineWidth = wide
  ctx.stroke()
}
export function drawDot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string, edge = '#ffffff') {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = colour
  ctx.fill()
  ctx.strokeStyle = edge
  ctx.lineWidth = r * 0.36
  ctx.stroke()
}
/** The player, as an arrow that points where they face. */
export function drawMe(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(turn)
  ctx.beginPath()
  ctx.moveTo(0, -r)
  ctx.lineTo(r * 0.74, r * 0.8)
  ctx.lineTo(0, r * 0.4)
  ctx.lineTo(-r * 0.74, r * 0.8)
  ctx.closePath()
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = r * 0.5
  ctx.stroke()
  ctx.fillStyle = INK
  ctx.fill()
  ctx.restore()
}
