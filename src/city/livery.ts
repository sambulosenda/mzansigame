/**
 * What is stuck to and painted on the taxis: yellow tape, the ribbon in the flag's colours, number plates and signs, on one picture.
 * Which stickers go where follows photographs of Cape Town taxis and the national rules for minibus taxis. Every name, plate and slogan is made up.
 */

/** Left, bottom, right and top of a sticker, as parts of the picture. */
type Area = readonly [number, number, number, number]
/** The same on every taxi. */
export const STICKERS = {
  ribbon: [0, 0.925, 1, 1], braid: [0, 0.85, 0.62, 0.92],
  exit: [0.64, 0.888, 0.99, 0.92], uitgang: [0.64, 0.85, 0.99, 0.882],
  hundred: [0.004, 0.77, 0.08, 0.846], union: [0.094, 0.77, 0.17, 0.846], permit: [0.184, 0.77, 0.324, 0.846], tape: [0.34, 0.77, 0.99, 0.846],
} satisfies Record<string, Area>

const ROW = 0.095, TOP = 0.76
/** One row of the picture for each taxi's own stickers. This is the first row; the shader moves down to the others. */
export const OWN = { slogan: [0, TOP - ROW, 0.34, TOP], owner: [0.34, TOP - ROW, 0.62, TOP], plate: [0.625, TOP - ROW * 0.72, 0.805, TOP], card: [0.81, TOP - ROW, 1, TOP] } satisfies Record<string, Area>
/** For the shader: stickers below this height are a taxi's own, and rows are this far apart. */
export const OWN_BELOW = TOP + 0.004, OWN_STEP = ROW

/** Plates here all start with a nought, which real ones never do, so none belongs to anybody. */
export const LIVERIES = [
  { owner: 'NOMSA’S TOURS', ink: '#2f86c9', slogan: 'SLOWLY BUT SURELY', plate: 'CA 041·736', card: 'CAPE TOWN' },
  { owner: 'NOMSA’S TOURS', ink: '#2f86c9', slogan: 'SLOWLY BUT SURELY', plate: 'CA 041·736', card: 'SEA POINT' },
  { owner: 'ABRAHAMS & SONS', ink: '#1f6b45', slogan: 'LEKKER BY DIE SEE', plate: 'CA 093·118', card: 'WYNBERG' },
  { owner: 'KHAYA SHUTTLE', ink: '#23262b', slogan: 'SHARP SHARP', plate: 'CA 067·402', card: 'MOWBRAY' },
  { owner: 'MAMA THANDI', ink: '#8a3aa0', slogan: 'THANK YOU MAMA', plate: 'CY 015·290', card: 'KHAYELITSHA' },
  { owner: 'Z.K. TOURS', ink: '#2f86c9', slogan: 'BLESSED & BUSY', plate: 'CA 058·871', card: 'HANOVER PARK' },
  { owner: 'OOM DAVEY', ink: '#c26a12', slogan: 'NO STRESS', plate: 'CF 032·047', card: 'SALT RIVER' },
  { owner: 'SIYA & FAMILY', ink: '#23262b', slogan: 'EK SÊ', plate: 'CA 074·569', card: 'KLOOF NEK' },
]
/** The taxi over Kloof Nek to the cable car, the one to the seaside, the same one at the other end, and the rows for all the others. */
export const TO_MOUNTAIN = 7, TO_SEA_POINT = 1, TO_TOWN = 0, ROUNDS = [2, 3, 4, 5, 6]

const RED = '#d8232f', GREEN = '#0b7a4b', BLUE = '#1d3a94', YELLOW = '#f2b01e', BLACK = '#17181a', WHITE = '#ffffff', GLASS = '#0b0f12', TAPE = '#f2a400'

type C = CanvasRenderingContext2D
/** Strands in the flag's colours, winding round each other. `tail` says how thin they are along the way, from 0 to 1. */
function strands(c: C, w: number, h: number, x0: number, x1: number, turns: number, tail: (k: number) => number) {
  const colours = [YELLOW, BLACK, BLUE, GREEN, RED], n = 90
  // Drawn in short pieces, so that each strand goes over some and under others.
  for (let i = 0; i < n; i++) for (const [s, colour] of colours.entries()) {
    const at = (k: number): [number, number] => { const t = tail(k); return [(x0 + (x1 - x0) * k) * w, h * (0.5 + Math.sin(k * turns * Math.PI * 2 + s * 1.257) * (0.1 + 0.24 * t) + (1 - t) * (s - 2) * 0.05)] }
    const [a, b] = [at(i / n), at((i + 1.35) / n)]
    c.strokeStyle = colour
    c.lineWidth = h * (0.02 + (s < 2 ? 0.055 : 0.13) * tail(i / n))
    c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke()
  }
}

/** Lettering that shrinks to fit, about the middle of a box. */
function words(c: C, text: string, x: number, y: number, wide: number, high: number, face = '"Arial Narrow", Arial, sans-serif', weight = 700) {
  let px = high
  do c.font = `${weight} ${px}px ${face}`
  while (c.measureText(text).width > wide && (px *= 0.94) > 4)
  c.fillText(text, x, y)
}

export function paintStickers(c: C, size: number) {
  const on = ([l, b, r, t]: Area, board: string, draw: (w: number, h: number) => void) => {
    // Whole dots only, so no pale line is left between neighbours.
    const x = Math.floor(l * size), y = Math.floor((1 - t) * size), w = Math.ceil(r * size) - x, h = Math.ceil((1 - b) * size) - y
    c.save()
    c.translate(x, y)
    c.beginPath(); c.rect(0, 0, w, h); c.clip()
    c.fillStyle = board; c.fillRect(0, 0, w, h)
    draw(w, h)
    c.restore()
  }
  c.fillStyle = WHITE
  c.fillRect(0, 0, size, size)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineCap = 'round'
  on(STICKERS.ribbon, WHITE, (w, h) => {
    // The flag leads, pole side first, and its colours run out behind it.
    const f = h * 1.15, y = h * 0.1, v = h * 0.8
    strands(c, w, h, (f * 0.96) / w, 0.99, 1.7, (k) => Math.min(1, (1 - k) * 1.5))
    c.fillStyle = RED; c.fillRect(0, y, f, v * 0.34)
    c.fillStyle = BLUE; c.fillRect(0, y + v * 0.66, f, v * 0.34)
    c.fillStyle = WHITE; c.fillRect(0, y + v * 0.3, f, v * 0.4)
    const arm = (colour: string, wide: number) => {
      c.strokeStyle = colour; c.lineWidth = wide; c.lineCap = 'butt'
      c.beginPath(); c.moveTo(-v * 0.1, y - v * 0.1); c.lineTo(f * 0.42, h / 2); c.lineTo(-v * 0.1, y + v * 1.1); c.moveTo(f * 0.4, h / 2); c.lineTo(f, h / 2); c.stroke()
    }
    c.save(); c.beginPath(); c.rect(0, y, f, v); c.clip()
    arm(WHITE, v * 0.34); arm(GREEN, v * 0.21)
    for (const [colour, k] of [[YELLOW, 1], [BLACK, 0.74]] as const) { c.fillStyle = colour; c.beginPath(); c.moveTo(0, h / 2 - v * 0.33 * k); c.lineTo(f * 0.25 * k, h / 2); c.lineTo(0, h / 2 + v * 0.33 * k); c.fill() }
    c.restore()
  })
  on(STICKERS.braid, WHITE, (w, h) => strands(c, w, h, 0.02, 0.98, 2.5, (k) => Math.min(1, Math.sin(k * Math.PI) * 1.9)))
  for (const [area, text] of [[STICKERS.exit, 'EMERGENCY EXIT'], [STICKERS.uitgang, 'NOODUITGANG']] as const) on(area, GLASS, (w, h) => { c.fillStyle = '#f2f2ee'; words(c, text, w / 2, h * 0.54, w * 0.94, h * 0.9) })
  on(STICKERS.hundred, WHITE, (w, h) => {
    c.fillStyle = '#f39a17'; c.beginPath(); c.arc(w / 2, h / 2, h * 0.48, 0, 7); c.fill()
    c.strokeStyle = '#fbd08a'; c.lineWidth = h * 0.03; c.beginPath(); c.arc(w / 2, h / 2, h * 0.4, 0, 7); c.stroke()
    c.fillStyle = BLACK; words(c, '100', w / 2, h * 0.54, w * 0.62, h * 0.44)
  })
  on(STICKERS.union, WHITE, (w, h) => {
    c.fillStyle = '#c63f86'; c.beginPath(); c.arc(w / 2, h / 2, h * 0.47, 0, 7); c.fill()
    c.fillStyle = WHITE; c.beginPath(); c.arc(w / 2, h / 2, h * 0.32, 0, 7); c.fill()
    // The mountain.
    c.fillStyle = '#2b4c8c'; c.beginPath(); c.moveTo(w * 0.24, h * 0.62); c.lineTo(w * 0.36, h * 0.42); c.lineTo(w * 0.64, h * 0.42); c.lineTo(w * 0.76, h * 0.62); c.fill()
  })
  on(STICKERS.permit, WHITE, (w, h) => { c.fillStyle = '#3a3d42'; ['TAXI SERVICE', 'CAPE TOWN', '15 PASSENGERS', 'SITTAANDE 15'].forEach((t, i) => words(c, t, w / 2, h * (0.16 + i * 0.23), w * 0.86, h * 0.2)) })
  on(STICKERS.tape, TAPE, (w, h) => {
    // Reflecting tape is pressed into a fine pattern, and each length ends in a thin edge.
    c.fillStyle = 'rgba(255, 206, 84, 0.4)'
    for (let x = 0; x < w; x += h * 0.5) for (let y = 0; y < 3; y++) c.fillRect(x + (y % 2) * h * 0.25, y * h * 0.34 + h * 0.06, h * 0.22, h * 0.2)
  })
  LIVERIES.forEach((v, i) => {
    const down = ([l, b, r, t]: Area): Area => [l, b - i * ROW, r, t - i * ROW]
    on(down(OWN.slogan), GLASS, (w, h) => { c.fillStyle = i % 3 === 1 ? '#f4c84a' : '#f4f3ee'; words(c, v.slogan, w / 2, h * 0.54, w * 0.94, h * 0.66, i % 2 ? 'Georgia, "Times New Roman", serif' : '"Arial Black", Impact, Arial, sans-serif', 900) })
    on(down(OWN.owner), WHITE, (w, h) => { c.fillStyle = v.ink; words(c, v.owner, w / 2, h * 0.52, w * 0.94, h * 0.52, 'Verdana, Arial, sans-serif') })
    on(down(OWN.plate), WHITE, (w, h) => {
      c.strokeStyle = c.fillStyle = BLACK; c.lineWidth = h * 0.05; c.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h * 0.9)
      words(c, v.plate, w / 2, h * 0.55, w * 0.88, h * 0.72)
    })
    // The driver writes where they are going on a piece of cardboard.
    on(down(OWN.card), '#c9a878', (w, h) => { c.fillStyle = '#1b1a19'; c.translate(w / 2, h * 0.52); c.rotate(((i % 3) - 1) * 0.03); words(c, v.card, 0, 0, w * 0.9, h * 0.6, '"Comic Sans MS", "Marker Felt", "Bradley Hand", cursive') })
  })
}
