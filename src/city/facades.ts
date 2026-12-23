/**
 * The local kit of windows, shopfronts, roofs and paving, painted at start-up
 * so none of it has to be downloaded. Each layer is one bay wide and one storey
 * high and repeats. Transparent paint means "use the building's own colour".
 */
import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three'

export const LAYER = {
  blank: 0, sash: 1, victorianShop: 2, decoWindow: 3, decoShop: 4, officeWindow: 5, lobby: 6, curtain: 7,
  cottageWindow: 8, cottageDoor: 9, houseWindow: 10, sideWall: 11, stucco: 12, iron: 13, flatRoof: 14,
  paving: 15, asphalt: 16, grass: 17, cobble: 18, signsA: 19, signsB: 20, stripes: 21, lancet: 22, capeDutch: 23,
  balconyDoors: 24, archedSash: 25, paleShop: 26, cafeShop: 27,
} as const
const COUNT = 28

/** Invented names only. Real brands wait for a signed deal. */
export const SIGNS = [
  'KAAP KOFFIE', 'LANGSTRAAT BOOKS', 'Mama Zola’s', 'THE STOEP', 'Boeta’s Gatsby', 'TAFELBERG VINYL', 'Ubuntu Fabrics', 'BACKPACKERS',
]

type Ctx = CanvasRenderingContext2D
const rand = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) & 0xffff) / 0xffff

function glass(c: Ctx, x: number, y: number, w: number, h: number, top = '#5f7f92', bottom = '#22303a') {
  const g = c.createLinearGradient(x, y, x + w * 0.4, y + h)
  g.addColorStop(0, top); g.addColorStop(1, bottom)
  c.fillStyle = g
  c.fillRect(x, y, w, h)
  // Sky caught in the glass, then the shadow of the frame, so windows look set into the wall.
  c.save()
  c.beginPath(); c.rect(x, y, w, h); c.clip()
  c.fillStyle = 'rgba(210,228,240,0.16)'
  c.beginPath(); c.moveTo(x + w * 0.15, y + h); c.lineTo(x + w * 0.55, y); c.lineTo(x + w * 0.8, y); c.lineTo(x + w * 0.4, y + h); c.fill()
  c.fillStyle = 'rgba(8,10,20,0.45)'
  c.fillRect(x, y, w, Math.min(9, h * 0.12)); c.fillRect(x, y, Math.min(5, w * 0.08), h)
  c.restore()
}
/** Weathered plaster: soft blotches and rain streaks under sills. */
function plaster(c: Ctx, r: () => number) {
  for (let i = 0; i < 26; i++) tint(c, 0.012 + r() * 0.03, r() * 230, r() * 230, 14 + r() * 60, 10 + r() * 50)
  for (let i = 0; i < 9; i++) tint(c, 0.03 + r() * 0.04, r() * 250, 120 + r() * 60, 2 + r() * 3, 40 + r() * 60)
}
function rect(c: Ctx, colour: string, x: number, y: number, w: number, h: number) {
  c.fillStyle = colour
  c.fillRect(x, y, w, h)
}
/** Faint shading that still lets the wall colour through. */
const tint = (c: Ctx, alpha: number, x: number, y: number, w: number, h: number) => rect(c, `rgba(20,16,30,${alpha})`, x, y, w, h)

function sash(c: Ctx, x: number, y: number, w: number, h: number, trim = '#f6f1e6') {
  tint(c, 0.3, x - 12, y + h + 14, w + 24, 8)
  rect(c, trim, x - 12, y - 14, w + 24, h + 20)
  glass(c, x, y, w, h)
  rect(c, trim, x, y + h / 2 - 3, w, 6)
  rect(c, trim, x + w / 2 - 3, y, 6, h)
  rect(c, trim, x - 18, y + h + 4, w + 36, 10)
}

function shopWindow(c: Ctx, frame: string, x: number, w: number) {
  rect(c, frame, x - 6, 74, w + 12, 182)
  glass(c, x, 82, w, 132, '#8fa3a0', '#2b2f33')
  // Warm shapes inside read as goods on shelves.
  c.fillStyle = 'rgba(255,214,140,0.35)'
  for (let i = 0; i < 4; i++) c.fillRect(x + 6 + (i * w) / 4, 150 + (i % 2) * 14, w / 6, 50)
}

const paint: Record<number, (c: Ctx, r: () => number) => void> = {
  [LAYER.sash](c, r) {
    plaster(c, r)
    sash(c, 82, 62, 92, 150)
    rect(c, '#f6f1e6', 58, 34, 140, 12)
    tint(c, 0.25, 58, 46, 140, 5)
    rect(c, 'rgba(255,255,255,0.35)', 0, 246, 256, 10)
  },
  [LAYER.victorianShop](c) {
    rect(c, 'rgba(255,255,255,0.4)', 0, 0, 256, 12)
    shopWindow(c, '#23423b', 14, 128)
    rect(c, '#23423b', 160, 74, 82, 182)
    glass(c, 170, 84, 62, 26)
    rect(c, '#3b2518', 170, 116, 62, 140)
    glass(c, 180, 126, 42, 70, '#6b7f80', '#26282b')
  },
  [LAYER.decoWindow](c, r) {
    plaster(c, r)
    rect(c, 'rgba(255,255,255,0.3)', 0, 60, 256, 8)
    rect(c, '#e9e4d8', 28, 72, 200, 128)
    glass(c, 36, 80, 184, 112, '#6d8ea3', '#26343f')
    for (const x of [94, 158]) rect(c, '#e9e4d8', x, 80, 6, 112)
    rect(c, '#e9e4d8', 36, 116, 184, 5)
    tint(c, 0.28, 24, 200, 208, 8)
  },
  [LAYER.decoShop](c) {
    rect(c, '#2b2e33', 8, 66, 240, 190)
    glass(c, 16, 74, 140, 172, '#90a6a8', '#30363a')
    c.fillStyle = 'rgba(255,214,140,0.3)'
    for (let i = 0; i < 5; i++) c.fillRect(24 + i * 26, 170, 16, 60)
    rect(c, '#5b5f63', 168, 74, 72, 182)
    for (let y = 80; y < 256; y += 10) rect(c, '#494d51', 168, y, 72, 3)
  },
  [LAYER.officeWindow](c, r) {
    plaster(c, r)
    tint(c, 0.12, 0, 0, 256, 256)
    glass(c, 14, 66, 228, 126, '#7394ab', '#263845')
    for (const x of [86, 164]) rect(c, '#c9c5bb', x, 66, 7, 126)
    tint(c, 0.35, 14, 192, 228, 10)
    rect(c, 'rgba(255,255,255,0.18)', 0, 0, 14, 256)
  },
  [LAYER.lobby](c) {
    rect(c, '#3a3d42', 0, 40, 256, 216)
    glass(c, 10, 52, 112, 204, '#9db3b8', '#38424a')
    glass(c, 134, 52, 112, 204, '#9db3b8', '#38424a')
  },
  [LAYER.curtain](c) {
    glass(c, 0, 0, 256, 256, '#7fa3bb', '#456477')
    tint(c, 0.3, 0, 200, 256, 56)
    for (const x of [0, 126]) rect(c, '#b9c4ca', x, 0, 5, 256)
    rect(c, '#b9c4ca', 0, 196, 256, 6)
  },
  [LAYER.cottageWindow](c, r) { plaster(c, r); sash(c, 92, 80, 72, 112, '#ffffff') },
  [LAYER.cottageDoor](c, r) {
    plaster(c, r)
    sash(c, 26, 84, 78, 108, '#ffffff')
    rect(c, '#ffffff', 154, 66, 82, 190)
    rect(c, '#4a2f1f', 164, 98, 62, 158)
    glass(c, 164, 74, 62, 20)
    tint(c, 0.3, 192, 98, 4, 158)
  },
  [LAYER.houseWindow](c, r) {
    plaster(c, r)
    rect(c, '#f3efe4', 60, 82, 136, 104)
    glass(c, 68, 90, 120, 88)
    rect(c, '#f3efe4', 125, 90, 6, 88)
  },
  [LAYER.sideWall](c, r) {
    plaster(c, r)
    tint(c, 0.06, 0, 0, 256, 256)
    rect(c, '#d9d4c8', 96, 92, 64, 84)
    glass(c, 102, 98, 52, 72, '#5d7482', '#29343c')
  },
  [LAYER.stucco](c, r) {
    for (let i = 0; i < 60; i++) tint(c, 0.02 + r() * 0.04, r() * 256, r() * 200, 8 + r() * 50, 10 + r() * 90)
  },
  [LAYER.iron](c) {
    for (let x = 0; x < 256; x += 32) { tint(c, 0.28, x, 0, 9, 256); rect(c, 'rgba(255,255,255,0.22)', x + 16, 0, 7, 256) }
  },
  [LAYER.flatRoof](c, r) {
    for (let i = 0; i < 40; i++) tint(c, 0.03 + r() * 0.07, r() * 230, r() * 230, 20 + r() * 60, 20 + r() * 60)
  },
  [LAYER.paving](c, r) {
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) {
        tint(c, r() * 0.09, x * 64, y * 64, 64, 64)
        tint(c, 0.2, x * 64, y * 64, 64, 2)
        tint(c, 0.2, x * 64 + (y % 2) * 32, y * 64, 2, 64)
      }
  },
  [LAYER.asphalt](c, r) {
    for (let i = 0; i < 900; i++) {
      const s = 1 + r() * 2
      if (r() > 0.5) tint(c, 0.1, r() * 256, r() * 256, s, s)
      else rect(c, 'rgba(255,255,255,0.035)', r() * 256, r() * 256, s, s)
    }
  },
  [LAYER.grass](c, r) {
    for (let i = 0; i < 700; i++) tint(c, 0.1, r() * 256, r() * 256, 3, 8)
  },
  [LAYER.cobble](c, r) {
    for (let y = 0; y < 8; y++)
      for (let x = -1; x < 9; x++) {
        const ox = x * 32 + (y % 2) * 16
        tint(c, 0.35, ox, y * 32, 32, 32)
        const v = 175 + Math.round(r() * 60)
        rect(c, `rgba(${v},${v - 6},${v - 14},0.5)`, ox + 2, y * 32 + 2, 28, 28)
      }
  },
  [LAYER.signsA]: (c) => signs(c, 0),
  [LAYER.signsB]: (c) => signs(c, 4),
  [LAYER.stripes](c) { for (let x = 0; x < 256; x += 64) rect(c, '#fbf7ec', x, 0, 32, 256) },
  [LAYER.lancet](c) {
    c.fillStyle = '#e8dfcc'
    c.beginPath(); c.moveTo(74, 236); c.lineTo(74, 100); c.quadraticCurveTo(80, 40, 128, 14); c.quadraticCurveTo(176, 40, 182, 100); c.lineTo(182, 236); c.fill()
    c.fillStyle = '#2c3a4d'
    c.beginPath(); c.moveTo(88, 226); c.lineTo(88, 104); c.quadraticCurveTo(94, 58, 128, 36); c.quadraticCurveTo(162, 58, 168, 104); c.lineTo(168, 226); c.fill()
    rect(c, '#e8dfcc', 124, 40, 8, 190)
  },
  [LAYER.balconyDoors](c, r) {
    plaster(c, r)
    rect(c, '#f6f1e6', 66, 36, 124, 220)
    glass(c, 76, 46, 104, 34)
    for (const x of [76, 131]) {
      rect(c, '#e4dccb', x, 88, 49, 168)
      glass(c, x + 7, 95, 35, 92)
      rect(c, '#e4dccb', x + 7, 139, 35, 4)
      rect(c, '#cfc6b3', x + 7, 200, 35, 46)
    }
    rect(c, '#f6f1e6', 56, 26, 144, 10)
  },
  [LAYER.archedSash](c, r) {
    plaster(c, r)
    c.fillStyle = '#f6f1e6'
    c.beginPath(); c.moveTo(68, 224); c.lineTo(68, 100); c.arc(128, 100, 60, Math.PI, 0); c.lineTo(188, 224); c.fill()
    c.save()
    c.beginPath(); c.moveTo(80, 212); c.lineTo(80, 100); c.arc(128, 100, 48, Math.PI, 0); c.lineTo(176, 212); c.clip()
    glass(c, 80, 52, 96, 160)
    c.restore()
    rect(c, '#f6f1e6', 80, 128, 96, 6)
    rect(c, '#f6f1e6', 125, 54, 6, 158)
    rect(c, '#f6f1e6', 60, 218, 136, 10)
    rect(c, '#e2d8c4', 120, 30, 16, 26)
  },
  [LAYER.paleShop](c, r) {
    plaster(c, r)
    rect(c, 'rgba(255,255,255,0.4)', 0, 0, 256, 12)
    rect(c, '#efe8d8', 10, 60, 236, 196)
    for (const x of [18, 96]) { glass(c, x, 104, 70, 104, '#9db0ad', '#33383b'); glass(c, x, 68, 70, 28) }
    c.fillStyle = 'rgba(255,220,160,0.4)'
    for (let i = 0; i < 5; i++) c.fillRect(24 + i * 29, 160 + (i % 2) * 12, 15, 46)
    rect(c, '#d9cfba', 18, 216, 148, 32)
    rect(c, '#315a63', 176, 68, 62, 188)
    glass(c, 184, 78, 46, 104, '#88999a', '#23282b')
  },
  [LAYER.cafeShop](c, r) {
    plaster(c, r)
    rect(c, '#1b1d20', 12, 72, 232, 184)
    // Open front with light inside, bar stools and a menu board.
    const g = c.createLinearGradient(0, 80, 0, 250)
    g.addColorStop(0, '#8a5a2c'); g.addColorStop(1, '#2a1c14')
    c.fillStyle = g
    c.fillRect(20, 84, 150, 172)
    for (const x of [48, 96, 144]) { rect(c, '#ffdf9a', x - 7, 98, 14, 12); rect(c, '#1b1d20', x - 1, 84, 2, 14) }
    for (const x of [40, 84, 128]) { rect(c, '#15110e', x, 196, 24, 6); rect(c, '#15110e', x + 10, 200, 4, 56) }
    rect(c, '#2e4a3a', 182, 84, 54, 172)
    rect(c, '#14201a', 192, 100, 34, 54)
    for (let y = 108; y < 150; y += 9) rect(c, 'rgba(255,255,255,0.6)', 197, y, 14 + (y % 4) * 4, 2)
  },
  [LAYER.capeDutch](c) {
    sash(c, 86, 64, 84, 132, '#ffffff')
    for (const x of [44, 176]) {
      rect(c, '#1f5a41', x, 56, 36, 148)
      for (let y = 64; y < 200; y += 10) rect(c, '#174632', x + 4, y, 28, 4)
    }
  },
}

function signs(c: Ctx, from: number) {
  const boards = [['#17332b', '#f4e3b2'], ['#8c1f28', '#fff4dc'], ['#f2c230', '#1e1b16'], ['#1d3f72', '#ffffff']]
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (let i = 0; i < 4; i++) {
    const [board, ink] = boards[(i + from / 4) % 4]
    rect(c, board, 0, i * 64, 256, 64)
    c.strokeStyle = ink
    c.lineWidth = 2
    c.strokeRect(6, i * 64 + 6, 244, 52)
    c.fillStyle = ink
    let size = 34
    do c.font = `700 ${size--}px Georgia, "Times New Roman", serif`
    while (c.measureText(SIGNS[from + i]).width > 226)
    c.fillText(SIGNS[from + i], 128, i * 64 + 33)
  }
}

export function createFacades(size: 128 | 256) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  const data = new Uint8Array(size * size * 4 * COUNT)
  for (let layer = 0; layer < COUNT; layer++) {
    c.setTransform(size / 256, 0, 0, size / 256, 0, 0)
    c.clearRect(0, 0, 256, 256)
    paint[layer]?.(c, rand(layer * 7919 + 1))
    const { data: px } = c.getImageData(0, 0, size, size)
    // Canvas rows start at the top, texture rows at the bottom.
    for (let y = 0; y < size; y++)
      data.set(px.subarray(y * size * 4, (y + 1) * size * 4), (layer * size + (size - 1 - y)) * size * 4)
  }
  const texture = new DataArrayTexture(data, size, size, COUNT)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.minFilter = LinearMipmapLinearFilter
  texture.magFilter = LinearFilter
  texture.colorSpace = SRGBColorSpace
  texture.generateMipmaps = true
  texture.anisotropy = size === 256 ? 8 : 2
  texture.needsUpdate = true
  return texture
}
