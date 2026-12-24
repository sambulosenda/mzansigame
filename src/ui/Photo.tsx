import { useEffect, useRef, useState } from 'react'
import { DAYS, clock } from '../life/rules'
import { useLife } from '../life/store'
import { input, lens, player, useGame } from '../store'
import { cropOf, findSaver, finish, toFile, whatsapp, words } from './picture'
import { BUTTON } from './LifeHud'

const before = { yaw: 0, pitch: 0 }
/** Turns the camera round to the player's face. */
export function startPhoto() {
  Object.assign(before, { yaw: input.yaw, pitch: input.pitch })
  input.yaw = player.facing + Math.PI + 0.35
  input.pitch = 0.02
  Object.assign(lens, { away: 2.6, wave: false, take: null })
  useGame.getState().set({ photo: true, menu: false })
}

const ROUND = 'pointer-events-auto grid size-12 place-items-center rounded-full bg-white text-2xl leading-none font-bold shadow-md disabled:opacity-50'
const NEAREST = 1.2, FURTHEST = 7

type Shot = { picture: HTMLCanvasElement; file: File; url: string; street: string }

export function Photo({ friends }: { friends: boolean }) {
  const [shot, setShot] = useState<Shot | null>(null), [wave, setWave] = useState(false), [away, setAway] = useState(lens.away), [busy, setBusy] = useState(false)
  const [size, setSize] = useState([innerWidth, innerHeight])
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    const resize = () => setSize([innerWidth, innerHeight])
    addEventListener('resize', resize)
    return () => { alive.current = false; lens.take = null; lens.wave = false; Object.assign(input, before); removeEventListener('resize', resize) }
  }, [])
  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url) }, [shot])
  const close = () => useGame.getState().set({ photo: false })
  const zoom = (by: number) => { lens.away = Math.min(FURTHEST, Math.max(NEAREST, lens.away * by)); setAway(lens.away) }
  const take = () => {
    if (busy) return
    setBusy(true)
    lens.take = (frame) => {
      const { life } = useLife.getState(), { street } = useGame.getState(), picture = finish(frame, street, life ? `${DAYS[life.day - 1]} ${clock(life.time)}` : '')
      void toFile(picture, 'image/jpeg').then((b) => {
        if (alive.current) setShot({ picture, street, file: new File([b], 'cape-town.jpg', { type: 'image/jpeg' }), url: URL.createObjectURL(b) })
      }).finally(() => { if (alive.current) setBusy(false) })
    }
  }
  if (shot) return <Ready shot={shot} again={() => setShot(null)} close={close} />
  const c = cropOf(size[0], size[1])
  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      <div className="absolute shadow-[0_0_0_100vmax_rgb(19_33_43/0.55)]" style={{ left: c.x, top: c.y, width: c.w, height: c.h }} />
      <p className="absolute inset-x-20 top-4 mx-auto w-fit rounded-lg bg-ink/80 px-3 py-1.5 text-center text-sm font-semibold text-white">Drag to move the camera</p>
      <button className={`${ROUND} absolute top-4 right-4`} aria-label="Close the camera" onClick={close}>×</button>
      <div className="absolute inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] flex items-center justify-center gap-4">
        <button className={ROUND} aria-label="Further away" disabled={away >= FURTHEST} onClick={() => zoom(1.35)}>−</button>
        <button className={ROUND} aria-label="Closer" disabled={away <= NEAREST} onClick={() => zoom(1 / 1.35)}>+</button>
        <button className="pointer-events-auto size-18 rounded-full border-4 border-white bg-sun shadow-lg outline-offset-4 active:scale-95 disabled:opacity-60" aria-label="Take the photo" autoFocus disabled={busy} onClick={take} />
        {friends ? <span className="w-28" /> : <button className={`pointer-events-auto h-12 w-28 rounded-full px-5 font-bold shadow-md ${wave ? 'bg-sun' : 'bg-white'}`} aria-pressed={wave} onClick={() => { lens.wave = !wave; setWave(!wave) }}>Wave</button>}
      </div>
    </div>
  )
}

const OTHER = 'min-h-12 rounded-full bg-slate-200 px-5 font-bold text-ink'

/** The finished picture, and every way of sending it that works here. */
function Ready({ shot, again, close }: { shot: Shot; again: () => void; close: () => void }) {
  const { file, url, picture, street } = shot, text = words(street)
  const [saver, setSaver] = useState<Awaited<ReturnType<typeof findSaver>>>(null), [told, setTold] = useState('')
  // A phone can hand the picture and the link to WhatsApp together, unless the page around the game forbids it.
  const [direct, setDirect] = useState(() => { try { return !!navigator.canShare?.({ files: [file] }) } catch { return false } })
  const [copies] = useState(() => typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write && !matchMedia('(pointer: coarse)').matches)
  useEffect(() => { let on = true; void findSaver().then((s) => { if (on) setSaver(() => s) }); return () => { on = false } }, [])
  const share = () => navigator.share({ files: [file], text }).catch((e: Error) => { if (e.name !== 'AbortError') setDirect(false) })
  const save = () => {
    setTold('')
    void saver?.save({ filename: file.name, data: file }).then(() => setTold('Saved.')).catch((e: { code?: string }) => {
      if (e.code === 'declined') return
      if (e.code === 'rate_limited') return setTold('Wait a moment, then try again.')
      setSaver(null)
    })
  }
  const copy = () => {
    // The picture is handed over as a promise, or Safari forgets that this was a click.
    void navigator.clipboard.write([new ClipboardItem({ 'image/png': toFile(picture, 'image/png') })]).then(() => setTold('Copied. Paste it into your chat.')).catch(() => setTold('This browser wouldn’t copy the picture. Right-click it instead.'))
  }
  const copyLink = () => { void navigator.clipboard.writeText(text).then(() => setTold('Link copied.')).catch(() => setTold('This browser wouldn’t copy the link.')) }
  return (
    <div className="absolute inset-0 z-30 overflow-y-auto bg-ink/85">
      <section role="dialog" aria-label="Your photo" className="mx-auto flex min-h-full w-full max-w-6xl flex-col items-center justify-center gap-5 p-4 text-white landscape:flex-row landscape:gap-8">
        <img src={url} alt={`You ${street ? `on ${street}` : 'in Cape Town'}`} className="max-h-[56vh] max-w-full min-w-0 rounded-lg shadow-2xl select-auto [-webkit-touch-callout:default] landscape:max-h-[86vh] landscape:max-w-[58%]" />
        <div className="flex w-full max-w-xs flex-col gap-3 text-center">
          {direct ? <button className={BUTTON} autoFocus onClick={share}>Share to WhatsApp and more</button> : <>
            {saver ? <button className={BUTTON} onClick={save}>Save the picture</button> : <p className="font-semibold">{matchMedia('(pointer: coarse)').matches ? 'Hold your finger on the picture to save it.' : 'Right-click the picture to save it.'}</p>}
            {copies && <button className={OTHER} onClick={copy}>Copy the picture</button>}
            <a className="flex min-h-12 items-center justify-center rounded-full bg-[#1f7a45] px-6 font-bold text-white shadow-md" href={whatsapp(text)} target="_blank" rel="noopener noreferrer">Send the link on WhatsApp</a>
            <p className="text-sm text-white/85">WhatsApp opens with your play link written. {copies ? 'Paste or attach' : 'Attach'} your picture there.</p>
          </>}
          <div className="grid grid-cols-2 gap-3">
            {direct && saver ? <button className={OTHER} onClick={save}>Save</button> : <button className={OTHER} onClick={copyLink}>Copy link</button>}
            <button className={OTHER} onClick={again}>Take another</button>
          </div>
          <button className={OTHER} onClick={close}>Back to the street</button>
          <p role="status" className="min-h-6 font-semibold">{told}</p>
        </div>
      </section>
    </div>
  )
}
