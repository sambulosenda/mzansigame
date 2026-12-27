/** Street name plates and small road signs, painted side by side on one texture. */

/** Every street with a plate. Real names: they are public places, not brands. */
export const STREET_NAMES = [
  'Long Street', 'Lower Long Street', 'Loop Street', 'Lower Loop Street', 'Bree Street', 'Burg Street', 'Lower Burg Street', 'Buitengracht Street',
  'Strand Street', 'Castle Street', 'Hout Street', 'Shortmarket Street', 'Longmarket Street', 'Church Street', 'Wale Street', 'Dorp Street',
  'Leeuwen Street', 'Pepper Street', 'Bloem Street', 'Green Street', 'Buiten Street', 'Vredenburg Lane', 'Orphan Street', 'Orphan Lane',
  'Orange Street', 'Kloof Street', 'Buiten Crescent', 'New Church Street', 'Keerom Street', 'Queen Victoria Street', 'Waterkant Street', 'Riebeek Street',
  'Prestwich Street', 'Hans Strijdom Avenue', 'Jetty Street', 'Rose Street', 'Chiappini Street', 'Adderley Street', 'Darling Street', 'Parliament Street',
  'Plein Street', 'Saint George\'s Mall', 'Pentz Street', 'Watson Street', 'Jordaan Street', 'Spin Street', 'Bureau Street', 'Upper Bloem Street',
]
export const STOP_NAMES = [
  'Upper Long', 'Upper Loop', 'Leeuwen', 'Dorp', 'Church', 'Longmarket', 'Mid Long', 'Mid Loop', 'Groote Kerk', 'Strand', 'Riebeek', 'Lower Long',
  'Lower Loop', 'St George\'s',
]
const SYMBOLS = ['oneway', 'parking'] as const
/** Lettering on public places, invented names for the kiosks, and the number of the car for hire. Real numbers never start with a nought, so it belongs to nobody. */
const PLACES = ['TRAFALGAR PLACE', 'KAAPSE KIOSK', 'GATSBY & SLAP CHIPS', 'BANK', 'CA 026·514'] as const

const COLS = 4, ROWS = 18
const cell = (i: number): [number, number, number, number] => {
  const x = i % COLS, y = Math.floor(i / COLS)
  return [(x + 0.01) / COLS, 1 - (y + 0.96) / ROWS, (x + 0.99) / COLS, 1 - (y + 0.04) / ROWS]
}
type Area = ReturnType<typeof cell>
const named = (list: string[], from: number) => (name = ''): Area | undefined => (list.includes(name) ? cell(from + list.indexOf(name)) : undefined)
export const streetPlate = named(STREET_NAMES, 0)
export const stopPlate = named(STOP_NAMES, STREET_NAMES.length)
/** Square signs fill the left quarter of their cell. `flip` mirrors the arrow. */
export function symbolPlate(which: (typeof SYMBOLS)[number], flip = false): Area {
  const [l, b, r, t] = cell(STREET_NAMES.length + STOP_NAMES.length + SYMBOLS.indexOf(which)), end = which === 'parking' ? l + (r - l) / 4 : r
  return flip ? [end, b, l, t] : [l, b, end, t]
}

export const placePlate = (name: (typeof PLACES)[number]): Area => cell(STREET_NAMES.length + STOP_NAMES.length + SYMBOLS.length + PLACES.indexOf(name))

const short = (name: string) => name.replace('Saint ', 'St ').replace(/ Street$/, ' St').replace(/ Lane$/, ' Ln').replace(/ Avenue$/, ' Ave').replace(/ Crescent$/, ' Cr').toUpperCase()

export function paintPlates(c: CanvasRenderingContext2D, size: number) {
  const w = size / COLS, h = size / ROWS
  const write = (text: string, i: number, board: string, ink: string) => {
    const x = (i % COLS) * w, y = Math.floor(i / COLS) * h
    c.fillStyle = board
    c.fillRect(x, y, w, h)
    c.strokeStyle = c.fillStyle = ink
    c.lineWidth = h * 0.05
    c.strokeRect(x + h * 0.08, y + h * 0.1, w - h * 0.16, h * 0.8)
    let px = h * 0.62
    do c.font = `700 ${px--}px "Arial Narrow", Arial, sans-serif`
    while (c.measureText(text).width > w * 0.88)
    c.fillText(text, x + w / 2, y + h * 0.54)
  }
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  STREET_NAMES.forEach((n, i) => write(short(n), i, '#f4f3ee', '#16181a'))
  STOP_NAMES.forEach((n, i) => write(n, STREET_NAMES.length + i, '#1c4a86', '#ffffff'))
  const boards = [['#16191b', '#e9e4d6'], ['#1b1d1f', '#f2c230'], ['#1f5a3a', '#ffffff'], ['#d8c698', '#4a3d28'], ['#f6f5f0', '#16181a']]
  PLACES.forEach((n, i) => write(n, STREET_NAMES.length + STOP_NAMES.length + SYMBOLS.length + i, boards[i][0], boards[i][1]))
  const at = (k: number) => STREET_NAMES.length + STOP_NAMES.length + k, corner = (i: number) => [(i % COLS) * w, Math.floor(i / COLS) * h]
  // One way: white arrow pointing right on red.
  const [x, y] = corner(at(0)), path = [[0.12, 0.38], [0.66, 0.38], [0.66, 0.16], [0.9, 0.5], [0.66, 0.84], [0.66, 0.62], [0.12, 0.62]]
  c.fillStyle = '#b3202a'
  c.fillRect(x, y, w, h)
  c.fillStyle = '#ffffff'
  c.beginPath()
  path.forEach(([u, v]) => c.lineTo(x + u * w, y + v * h))
  c.fill()
  const [px, py] = corner(at(1))
  c.fillStyle = '#1f5fae'
  c.fillRect(px, py, w, h)
  c.fillStyle = '#ffffff'
  c.font = `700 ${h * 0.82}px Arial, sans-serif`
  c.fillText('P', px + w / 8, py + h * 0.55)
}
