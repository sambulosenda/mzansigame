/** The pictures shown on First Thursdays, painted by code so they can't belong to anyone else. All are four wide by three high. */
type C = CanvasRenderingContext2D
type P = [number, number]

/** A repeatable random number, so a picture is the same every time. */
function dice(seed: number) {
  let s = seed
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
}
const fill = (c: C, colour: string, points: P[]) => { c.fillStyle = colour; c.beginPath(); points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill() }
const dot = (c: C, colour: string, x: number, y: number, rx: number, ry = rx, turn = 0) => { c.fillStyle = colour; c.beginPath(); c.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2); c.fill() }
const line = (c: C, colour: string, wide: number, points: P[]) => { c.strokeStyle = colour; c.lineWidth = wide; c.lineCap = c.lineJoin = 'round'; c.beginPath(); points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke() }
/** Fills an area with loose strokes, each a little off the colour before. */
function strokes(c: C, r: () => number, x: number, y: number, w: number, h: number, colours: string[], n: number, long: number, wide: number, slope = 0) {
  colours.forEach((p, i) => { c.fillStyle = p; c.fillRect(x, y + (i * h) / colours.length, w, h / colours.length + 1) })
  for (let i = 0; i < n; i++) {
    // Colours run from top to bottom, with some mixing.
    const v = i / n, k = Math.min(colours.length - 1, Math.max(0, Math.floor((v + (r() - 0.5) * 0.22) * colours.length))), px = x + r() * w, py = y + v * h, l = long * (0.5 + r())
    c.globalAlpha = 0.55 + r() * 0.4
    line(c, colours[k], wide * (0.5 + r()), [[px - l / 2, py - slope * l / 2], [px + l / 2, py + slope * l / 2 + (r() - 0.5) * wide]])
  }
  c.globalAlpha = 1
}

/** Each is drawn on a sheet 400 wide and 300 high. */
const PICTURES: Record<string, (c: C, r: () => number) => void> = {
  artMountain(c, r) {
    strokes(c, r, 0, 0, 400, 190, ['#e8a04c', '#ef8a4a', '#e76f51', '#d95f69', '#f2b880'], 420, 90, 9, 0.04)
    const top: P[] = [[0, 168], [36, 150], [62, 96], [84, 104], [104, 84], [118, 82], [296, 80], [304, 92], [322, 104], [338, 150], [356, 128], [372, 150], [400, 170], [400, 230], [0, 230]]
    c.save(); c.beginPath(); top.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.clip()
    c.fillStyle = '#43365c'; c.fillRect(0, 60, 400, 180)
    for (let i = 0; i < 150; i++) { const x = r() * 400, y = 84 + r() * 60; c.globalAlpha = 0.5; line(c, ['#5b4672', '#7a4f74', '#322a4c', '#a75f6c'][Math.floor(r() * 4)], 3 + r() * 4, [[x, y], [x + (r() - 0.5) * 16, y + 24 + r() * 40]]) }
    c.globalAlpha = 1; c.restore()
    // The cloth spills over the edge.
    for (let i = 0; i < 130; i++) { const x = 100 + r() * 206; c.globalAlpha = 0.6; dot(c, r() > 0.4 ? '#fbe9d8' : '#f3bfa4', x, 78 + r() * 10 + (r() > 0.75 ? r() * 24 : 0), 8 + r() * 12, 4 + r() * 5) }
    c.globalAlpha = 1
    fill(c, '#221f38', [[0, 222], [60, 200], [150, 214], [260, 198], [400, 220], [400, 300], [0, 300]])
    for (let i = 0; i < 210; i++) { const x = r() * 400, y = 218 + r() * 78, s = 2 + (y - 210) * 0.05; c.fillStyle = r() > 0.72 ? '#ffd27a' : ['#39345a', '#4b3f66', '#2c2a4a'][Math.floor(r() * 3)]; c.fillRect(x, y, s * 2, s * 1.4) }
  },
  artHouses(c, r) {
    strokes(c, r, 0, 0, 400, 130, ['#5aa9c9', '#7bbdd4', '#a5d3dc'], 160, 110, 12)
    const paint = ['#e4572e', '#f3a712', '#2e9f8f', '#d64a86', '#6fb544', '#3f6fc4']
    paint.forEach((p, i) => {
      const x = i * 68 - 4, y = 78 + (i % 2) * 12 + i * 5
      fill(c, p, [[x, y], [x + 68, y + 4], [x + 68, 262], [x, 262]])
      c.fillStyle = '#fdf6e8'; c.fillRect(x, y - 3, 68, 9)
      c.fillStyle = '#fdf6e8'; c.fillRect(x + 7, y + 40, 22, 34); c.fillStyle = '#234'; c.fillRect(x + 10, y + 43, 16, 28); c.fillStyle = '#fdf6e8'; c.fillRect(x + 17, y + 43, 2, 28)
      c.fillStyle = '#fdf6e8'; c.fillRect(x + 38, y + 62, 22, 262 - y - 62); c.fillStyle = paint[(i + 3) % 6]; c.fillRect(x + 41, y + 65, 16, 262 - y - 65)
    })
    c.globalAlpha = 0.25; for (let i = 0; i < 160; i++) line(c, r() > 0.5 ? '#fff' : '#523', 2, [[r() * 400, 90 + r() * 170], [r() * 400, 90 + r() * 170]].map(([x, y], k, a) => (k ? [a[0][0] + 14, a[0][1] + 3] : [x, y]) as P)); c.globalAlpha = 1
    strokes(c, r, 0, 258, 400, 44, ['#8d7f78', '#6f6460', '#a3958a'], 110, 46, 7, 0.05)
    // Washing across the street.
    line(c, '#2b2b33', 1.6, [[0, 128], [100, 146], [200, 151], [300, 145], [400, 124]])
    ;[['#fff', 24], ['#f6d04d', 18], ['#fff', 30], ['#e85d75', 17], ['#dff1f5', 32], ['#2f5fa8', 20], ['#fff', 23], ['#f08a3c', 18], ['#fff', 28]].reduce((x, [p, w], i) => {
      const y = 151 - Math.abs(x - 200) ** 2 / 1750, wide = w as number, l = 34 + (i % 3) * 11
      fill(c, p as string, [[x, y], [x + wide, y + 1], [x + wide + 5, y + l], [x + 5, y + l - 3]])
      c.globalAlpha = 0.15; fill(c, '#235', [[x + wide * 0.6, y], [x + wide, y + 1], [x + wide + 5, y + l], [x + wide * 0.7 + 5, y + l]]); c.globalAlpha = 1
      return x + wide + 17
    }, 26 as number)
  },
  artDoek(c, r) {
    strokes(c, r, 0, 0, 400, 300, ['#d9a441', '#e0b04e', '#cf9234'], 330, 60, 14, 0.5)
    // Shoulders, neck, face, then the cloth wound over it.
    fill(c, '#7b2d3b', [[60, 300], [86, 262], [150, 240], [250, 240], [316, 262], [342, 300]])
    fill(c, '#5a3422', [[170, 192], [232, 192], [240, 248], [201, 266], [162, 248]])
    dot(c, '#6f432c', 201, 158, 49, 62)
    c.save(); c.beginPath(); c.ellipse(201, 158, 49, 62, 0, 0, Math.PI * 2); c.clip()
    c.globalAlpha = 0.5; dot(c, '#4a2a1b', 246, 172, 34, 70); dot(c, '#94603f', 176, 152, 16, 30); c.globalAlpha = 1; c.restore()
    for (const k of [-1, 1]) { line(c, '#2a1710', 3.4, [[201 + k * 32, 146], [201 + k * 20, 141], [201 + k * 9, 146]]); line(c, '#2a1710', 3, [[201 + k * 30, 158], [201 + k * 20, 161], [201 + k * 11, 158]]) }
    line(c, '#4a2a1b', 3, [[203, 158], [196, 181], [207, 183]]); line(c, '#8c2f35', 6, [[184, 199], [201, 202], [218, 198]]); line(c, '#4c1a1e', 1.8, [[182, 198], [201, 200], [221, 196]])
    for (const k of [-1, 1]) dot(c, '#f3d9a0', 201 + k * 51, 184, 4, 8)
    c.save(); c.beginPath(); c.moveTo(146, 138); c.bezierCurveTo(120, 60, 160, 18, 214, 24); c.bezierCurveTo(286, 26, 282, 96, 256, 138); c.bezierCurveTo(236, 108, 170, 108, 146, 138); c.clip()
    c.fillStyle = '#1f4e79'; c.fillRect(100, 0, 220, 160)
    for (let i = 0; i < 34; i++) { const x = 124 + (i % 7) * 25 + (Math.floor(i / 7) % 2) * 12, y = 26 + Math.floor(i / 7) * 25; for (let p = 0; p < 5; p++) dot(c, i % 3 ? '#f7efe0' : '#f4a63a', x + Math.cos(p * 1.257) * 5.4, y + Math.sin(p * 1.257) * 5.4, 4); dot(c, '#c8402f', x, y, 3) }
    c.globalAlpha = 0.35; for (const x of [160, 188, 222, 250]) line(c, '#0d2740', 5, [[x, 130], [x + 8, 70], [214, 26]]); c.globalAlpha = 1; c.restore()
    dot(c, '#1f4e79', 258, 46, 25, 17, 0.6); dot(c, '#183d60', 280, 66, 12, 24, -0.5); dot(c, '#f4a63a', 262, 44, 4)
  },
  artShwe(c) {
    c.fillStyle = '#1c2f6b'; c.fillRect(0, 0, 400, 300)
    for (let y = 0; y < 4; y++) for (let x = 0; x < 5; x++) {
      const cx = 20 + x * 90, cy = 15 + y * 90
      for (let ring = 1; ring < 7; ring++) { const n = ring * 8; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + ring * 0.2; dot(c, ring === 4 ? '#8fb1e8' : '#eef2fb', cx + Math.cos(a) * ring * 7, cy + Math.sin(a) * ring * 7, ring % 2 ? 1.9 : 1.25) } }
      dot(c, '#eef2fb', cx, cy, 4.5); dot(c, '#1c2f6b', cx, cy, 2.2)
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; dot(c, '#eef2fb', cx + 45 + Math.cos(a) * 9, cy + 45 + Math.sin(a) * 9, 5.5, 2.2, a) }
      dot(c, '#f0b43c', cx + 45, cy + 45, 3.4)
    }
    // One road runs through it.
    line(c, '#1c2f6b', 17, [[-10, 250], [90, 210], [150, 130], [270, 105], [330, 40], [410, 20]]); line(c, '#f0b43c', 4, [[-10, 250], [90, 210], [150, 130], [270, 105], [330, 40], [410, 20]])
  },
  artTaxi(c, r) {
    strokes(c, r, 0, 0, 400, 190, ['#2b3350', '#3a4467', '#5b5a78', '#94707a', '#d08d6a'], 330, 80, 10)
    strokes(c, r, 0, 186, 400, 116, ['#3b3a4c', '#2a2a3a', '#46435a'], 210, 70, 10)
    // Long wet reflections of everyone's lights.
    for (let i = 0; i < 16; i++) { const x = r() * 400, y = 160 + r() * 14, p = ['#ff6a4d', '#ffd789', '#ffb347'][i % 3]; dot(c, p, x, y, 4 + r() * 4); c.globalAlpha = 0.35; line(c, p, 5, [[x, y + 30], [x + (r() - 0.5) * 8, y + 90 + r() * 40]]); c.globalAlpha = 1 }
    c.globalAlpha = 0.6; dot(c, '#14141f', 200, 266, 122, 15); c.globalAlpha = 1
    fill(c, '#eceae4', [[104, 176], [122, 98], [140, 82], [260, 82], [278, 98], [296, 176], [298, 246], [102, 246]])
    fill(c, '#26384a', [[124, 160], [138, 104], [262, 104], [276, 160]]); fill(c, '#5f7f95', [[134, 154], [146, 110], [186, 110], [164, 154]])
    dot(c, '#2a1a14', 238, 142, 11, 14); fill(c, '#a3452e', [[222, 160], [228, 152], [250, 152], [257, 160]])
    line(c, '#111', 3, [[150, 162], [206, 124]])
    fill(c, '#f2b01e', [[103, 186], [297, 186], [297, 194], [103, 194]]); fill(c, '#1f7a4c', [[103, 196], [297, 196], [297, 201], [103, 201]])
    c.fillStyle = '#26282e'; c.fillRect(152, 206, 96, 20); c.fillRect(104, 232, 192, 12)
    for (const k of [-1, 1]) { c.globalAlpha = 0.28; dot(c, '#ffe6a6', 200 + k * 74, 215, 38, 32); c.globalAlpha = 1; dot(c, '#fff6d8', 200 + k * 74, 215, 14, 11); c.fillStyle = '#17181d'; c.fillRect(200 + k * 74 - 15, 246, 30, 18); c.globalAlpha = 0.4; line(c, '#ffe6a6', 16, [[200 + k * 74, 268], [200 + k * 80, 298]]); c.globalAlpha = 1 }
    c.fillStyle = '#d43c2c'; c.fillRect(164, 68, 72, 15); c.fillStyle = '#fff'; c.font = '700 12px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('KAAP TOE', 200, 76)
    c.globalAlpha = 0.4; for (let i = 0; i < 150; i++) { const x = r() * 420, y = r() * 300; line(c, '#cfdbe8', 0.9, [[x, y], [x - 5, y + 15]]) } c.globalAlpha = 1
  },
  artCranes(c, r) {
    strokes(c, r, 0, 0, 400, 210, ['#0f1c3a', '#16284f', '#20396a', '#3d4f7d'], 330, 90, 12)
    for (let i = 0; i < 45; i++) dot(c, '#e9eefb', r() * 400, r() * 120, 0.6 + r() * 0.9)
    strokes(c, r, 0, 212, 400, 90, ['#142444', '#0d1a34', '#0a142a'], 160, 60, 8)
    for (const [x, s] of [[78, 0.8], [196, 1], [322, 0.88]]) {
      const y = 214, p = (a: number, b: number): P => [x + a * s, y - b * s], C = s === 1 ? '#e9622f' : '#b84a2b'
      for (const k of [-24, 24]) line(c, C, 7 * s, [p(k, 0), p(k * 0.8, 92)])
      line(c, C, 5 * s, [p(-22, 44), p(22, 44)]); line(c, C, 8 * s, [p(-62, 94), p(70, 94)]); line(c, C, 6 * s, [p(0, 94), p(4, 146)]); line(c, C, 2.4 * s, [p(-60, 96), p(4, 146), p(68, 96)])
      line(c, '#cfd6e6', 1.3, [p(-44, 92), p(-44, 48)]); c.fillStyle = '#2f9d8a'; c.fillRect(x - 58 * s, y - 48 * s, 28 * s, 13 * s)
      for (const [a, b] of [[4, 146], [-60, 96], [68, 96], [0, 86]]) { const [px, py] = p(a, b); c.globalAlpha = 0.25; dot(c, '#ffd98a', px, py, 10); c.globalAlpha = 1; dot(c, '#fff0c4', px, py, 2.6); c.globalAlpha = 0.3; line(c, '#ffd98a', 3, [[px, 226 + (214 - py) * 0.1], [px + 2, 240 + (214 - py) * 0.36]]); c.globalAlpha = 1 }
    }
    const boxes = ['#c8402f', '#e0a42e', '#2f6fb0', '#3f8f63', '#d9d4c7']
    for (let i = 0; i < 30; i++) { c.fillStyle = boxes[Math.floor(r() * 5)]; c.fillRect(i * 14 - 6, 214 - (i % 3 === 1 ? 20 : 11), 13, 10); c.fillRect(i * 14 - 6, 204, 13, 10) }
  },
  artHuts(c, r) {
    strokes(c, r, 0, 0, 400, 120, ['#a9d8e6', '#c4e4e8', '#e7efe4'], 150, 120, 12)
    fill(c, '#8fa7b8', [[210, 118], [262, 88], [318, 98], [400, 76], [400, 124], [210, 124]])
    strokes(c, r, 0, 118, 400, 60, ['#2a8fa3', '#3ba7b0', '#62c0bd'], 150, 60, 6)
    for (let i = 0; i < 7; i++) { c.globalAlpha = 0.8; line(c, '#fff', 3.4, Array.from({ length: 9 }, (_, k): P => [k * 50, 150 + i * 5 + Math.sin(k * 1.4 + i * 2) * 3])) } c.globalAlpha = 1
    strokes(c, r, 0, 182, 400, 120, ['#efd9ab', '#e8cd98', '#dcbc82'], 220, 70, 10, 0.03)
    ;['#e2453a', '#f6c12e', '#2f74c0', '#3fa66a', '#ef7d2d'].forEach((p, i) => {
      const x = 22 + i * 76, y = 142 + i * 6
      c.globalAlpha = 0.25; fill(c, '#5a4630', [[x + 6, y + 98], [x + 58, y + 98], [x + 92, y + 118], [x + 30, y + 118]]); c.globalAlpha = 1
      for (const k of [4, 48]) { c.fillStyle = '#6b5440'; c.fillRect(x + k, y + 84, 6, 16) }
      c.fillStyle = p; c.fillRect(x, y + 28, 58, 58); fill(c, '#fff8ea', [[x - 6, y + 30], [x + 29, y - 2], [x + 64, y + 30]]); fill(c, p, [[x + 5, y + 27], [x + 29, y + 5], [x + 53, y + 27]])
      c.fillStyle = '#fff8ea'; c.fillRect(x + 19, y + 42, 21, 44); c.fillStyle = '#31404d'; c.fillRect(x + 22, y + 45, 15, 41)
      c.globalAlpha = 0.2; for (let k = 0; k < 5; k++) line(c, '#222', 1, [[x, y + 38 + k * 10], [x + 58, y + 38 + k * 10]]); c.globalAlpha = 1
    })
    for (const [x, y, p] of [[120, 262, '#e2453a'], [146, 270, '#f6c12e'], [262, 284, '#2f74c0'], [286, 280, '#ef7d2d']] as [number, number, string][]) { dot(c, '#5b3826', x, y - 14, 4); line(c, p, 6, [[x, y - 8], [x + 1, y]]); line(c, '#5b3826', 2.4, [[x - 7, y - 14], [x, y - 7], [x + 8, y - 15]]); line(c, '#5b3826', 2.6, [[x - 1, y + 2], [x - 4, y + 11]]); line(c, '#5b3826', 2.6, [[x + 2, y + 2], [x + 6, y + 9]]) }
  },
  artProtea(c, r) {
    strokes(c, r, 0, 0, 400, 300, ['#2a2320', '#3a2c26', '#1f1b1a'], 260, 80, 16, 0.3)
    for (let i = 0; i < 70; i++) { c.globalAlpha = 0.7; dot(c, r() > 0.5 ? '#e8662c' : '#f0a23a', r() * 400, 180 + r() * 120, 0.8 + r() * 1.6) } c.globalAlpha = 1
    for (const x of [44, 82, 330, 368]) line(c, '#0f0d0c', 5, [[x, 300], [x + 8, 210], [x - 6, 150], [x + 10, 96]])
    line(c, '#5e7a4a', 9, [[202, 300], [200, 214]])
    for (const [a, l] of [[-1.1, 92], [-0.7, 78], [0.75, 82], [1.15, 90]]) { const x = 200 + Math.sin(a) * l * 0.55, y = 262 - Math.cos(a) * l * 0.5; dot(c, '#7f9a63', x, y, 13, l * 0.5, a); line(c, '#a8bd86', 1.6, [[200, 262], [200 + Math.sin(a) * l, 262 - Math.cos(a) * l]]) }
    // Three rings of petals, dark to light.
    for (const [n, long, wide, paint] of [[15, 112, 13, '#b83a56'], [13, 92, 12, '#dd6f82'], [11, 72, 11, '#f3aeb4']] as [number, number, number, string][]) for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * 3.1, x = 200 + Math.sin(a) * long * 0.55, y = 196 - Math.cos(a) * long * 0.62
      dot(c, paint, x, y, wide, long * 0.5, a); c.globalAlpha = 0.45; line(c, '#fff1ec', 1.5, [[200 + Math.sin(a) * long * 0.4, 196 - Math.cos(a) * long * 0.45], [200 + Math.sin(a) * long * 0.98, 196 - Math.cos(a) * long * 1.08]]); c.globalAlpha = 1
    }
    dot(c, '#fbeee2', 200, 176, 36, 33)
    for (let i = 0; i < 120; i++) { const a = r() * 6.3, d = Math.sqrt(r()) * 33; line(c, ['#f8dfd2', '#e9b8ac', '#c98a86'][i % 3], 1.6, [[200 + Math.cos(a) * d, 178 + Math.sin(a) * d], [200 + Math.cos(a) * d * 0.95, 172 + Math.sin(a) * d]]) }
  },
}

/** Paints one picture into a rectangle of the canvas. */
export function paintPicture(c: C, id: string, x: number, y: number, w: number, h: number) {
  c.save()
  c.beginPath(); c.rect(x, y, w, h); c.clip()
  c.translate(x, y); c.scale(w / 400, h / 300)
  const r = dice(7 + id.length * 131 + id.charCodeAt(3) * 17)
  PICTURES[id]?.(c, r)
  // The weave of the canvas shows through a little.
  c.globalAlpha = 0.05
  for (let i = 0; i < 400; i += 3) line(c, i % 2 ? '#fff' : '#000', 0.8, [[i, 0], [i, 300]])
  for (let i = 0; i < 300; i += 3) line(c, i % 2 ? '#fff' : '#000', 0.8, [[0, i], [400, i]])
  c.restore()
}
export const isPicture = (id: string | undefined): id is string => !!id && id in PICTURES
