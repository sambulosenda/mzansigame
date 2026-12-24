/** Turns what the camera saw into a picture worth sending: cropped, with the street's name on it. */

/** The part of the screen that ends up in the picture: no taller than 9:16 and no wider than 4:3. */
export function cropOf(w: number, h: number) {
  const wide = Math.min(w, (h * 4) / 3), high = Math.min(h, (w * 16) / 9)
  return { x: (w - wide) / 2, y: (h - high) / 2, w: wide, h: high }
}

export function finish(shot: HTMLCanvasElement, street: string, when: string) {
  const c = cropOf(shot.width, shot.height), out = document.createElement('canvas')
  out.width = Math.round(c.w)
  out.height = Math.round(c.h)
  const g = out.getContext('2d')!, { width: w, height: h } = out, u = Math.min(w, h) / 100
  g.drawImage(shot, c.x, c.y, c.w, c.h, 0, 0, w, h)
  const shade = g.createLinearGradient(0, h - 26 * u, 0, h)
  shade.addColorStop(0, 'rgba(12,20,28,0)')
  shade.addColorStop(1, 'rgba(12,20,28,0.72)')
  g.fillStyle = shade
  g.fillRect(0, h - 26 * u, w, 26 * u)
  const font = (size: number, weight: number) => { g.font = `${weight} ${size * u}px "Avenir Next", "Segoe UI", Roboto, "Noto Sans", system-ui, sans-serif` }
  g.textBaseline = 'middle'
  // A green street sign, like the ones on the corners.
  const name = street || 'Cape Town', left = 4 * u, top = h - 17.5 * u, high = 7.6 * u
  font(4.6, 800)
  const wide = g.measureText(name).width + 5.6 * u
  g.fillStyle = '#ffffff'
  g.beginPath(); g.roundRect(left, top, wide, high, 1.1 * u); g.fill()
  g.fillStyle = '#0b5d3b'
  g.beginPath(); g.roundRect(left + 0.45 * u, top + 0.45 * u, wide - 0.9 * u, high - 0.9 * u, 0.8 * u); g.fill()
  g.fillStyle = '#ffffff'
  g.fillText(name, left + 2.8 * u, top + high / 2 + 0.2 * u)
  font(3.4, 600)
  g.fillText(street ? `Cape Town${when && `, ${when}`}` : when, left, h - 5.6 * u)
  font(2, 500)
  g.textAlign = 'right'
  g.fillStyle = 'rgba(255,255,255,0.8)'
  g.fillText('Map data © OpenStreetMap contributors', w - 3 * u, h - 2.6 * u)
  return out
}

export const toFile = (c: HTMLCanvasElement, type: 'image/jpeg' | 'image/png') => new Promise<Blob>((done, fail) => c.toBlob((b) => (b ? done(b) : fail(new Error('No picture'))), type, 0.92))

/** Where people can play. Set for a build that runs inside another page, whose own address nobody could open. */
export const playLink = () => { if (import.meta.env.VITE_PLAY_LINK) return import.meta.env.VITE_PLAY_LINK as string; const u = new URL(location.href); u.search = u.hash = ''; return u.href }
export const words = (street: string) => `This is me ${street ? `on ${street} ` : ''}in Cape Town. Come and play: ${playLink()}`
export const whatsapp = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`

type Saver = { save: (file: { filename: string; data: Blob }) => Promise<unknown> }
/** Inside claude.ai a page may only save files through the page around it. */
export async function findSaver(): Promise<Saver | null> {
  const host = (window as { claude?: { use?: (name: string) => Promise<Saver | null> } }).claude
  if (host?.use) return host.use('downloads').catch(() => null)
  if (window.self !== window.top) return null
  return {
    save: async ({ filename, data }) => {
      const a = document.createElement('a'), url = URL.createObjectURL(data)
      a.href = url
      a.download = filename
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
    },
  }
}
