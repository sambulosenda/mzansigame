import { useEffect, useRef, useState } from 'react'
import { begin, leave, move, say, useLife } from '../life/store'
import { input, player, trial, useGame } from '../store'
import { LONG } from '../player/Trial'
import { BUTTON } from './LifeHud'
import { whatsapp } from './picture'
import { browserOf, judge, message, seconds } from './verdict'
import type { Answers, Device, Result } from './verdict'

/** Whether to carry on with a week afterwards. */
let week = false
/** Which way the player was looking before. */
const before = { yaw: 0, pitch: 0, facing: 0 }
/** Puts any week away safely, then goes to Long Street. */
export function startTest() {
  week = !!useLife.getState().life
  Object.assign(before, { yaw: input.yaw, pitch: input.pitch, facing: player.facing })
  if (week) leave()
  const { set } = useGame.getState()
  set({ started: true, menu: false })
  move('town', 'Long Street', () => set({ testing: true }), () => say('Long Street didn’t load. Try again.'))
}
function finish() {
  useGame.getState().set({ testing: false })
  if (!week || !useLife.getState().saved) return
  begin(false)
  Object.assign(input, { yaw: before.yaw, pitch: before.pitch })
  player.facing = before.facing
}

type Stage = 'running' | 'left' | { result: Result; device: Device }

export function PhoneTest() {
  const [stage, setStage] = useState<Stage>('running')
  if (stage === 'running') return <Running end={setStage} />
  const again = () => { useGame.getState().set({ testing: false }); requestAnimationFrame(() => useGame.getState().set({ testing: true })) }
  if (stage === 'left') return (
    <Sheet label="The test stopped">
      <h2 className="text-2xl font-extrabold">The test stopped</h2>
      <p className="mt-2">You left the game for a moment. Keep it open for the whole half minute.</p>
      <button className={`${BUTTON} mt-5 w-full`} autoFocus onClick={again}>Test again</button>
      <button className={`${OTHER} mt-3 w-full`} onClick={finish}>Back to the game</button>
    </Sheet>
  )
  return <Report {...stage} again={again} />
}

function Running({ end }: { end: (s: Stage) => void }) {
  const [left, setLeft] = useState(LONG)
  useEffect(() => {
    let over = false
    const stop = (s: Stage) => { if (!over) { over = true; end(s) } }
    Object.assign(trial, { frames: [], left: LONG, done: () => stop({
      result: judge(trial.frames),
      device: { wide: innerWidth, high: innerHeight, dots: devicePixelRatio, drawn: trial.drawn, browser: browserOf(navigator.userAgent, navigator.maxTouchPoints > 1) },
    }) })
    const clock = setInterval(() => setLeft(Math.max(0, Math.ceil(trial.left))), 250)
    const hide = () => { if (document.hidden) stop('left') }, key = (e: KeyboardEvent) => { if (e.code === 'Escape') finish() }
    document.addEventListener('visibilitychange', hide)
    addEventListener('keydown', key)
    return () => { trial.done = () => {}; clearInterval(clock); document.removeEventListener('visibilitychange', hide); removeEventListener('keydown', key) }
  }, [end])
  return (
    <div className="absolute inset-x-4 top-4 z-20 mx-auto max-w-sm rounded-xl bg-ink/85 p-4 text-white shadow-md">
      <div className="flex items-center justify-between gap-3">
        <p className="text-lg font-bold tabular-nums">Testing your phone: {left} s</p>
        <button className="h-12 rounded-full bg-white px-5 font-bold text-ink" onClick={finish}>Stop</button>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/25"><div className="h-full rounded-full bg-sun transition-[width] duration-300" style={{ width: `${((LONG - left) / LONG) * 100}%` }} /></div>
      <p className="mt-2 text-sm">Just watch. The game runs up Long Street by itself.</p>
    </div>
  )
}

const OTHER = 'min-h-12 rounded-full bg-slate-200 px-5 font-bold text-ink'

function Sheet({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 z-30 overflow-y-auto bg-ink/70 p-4">
      <div className="flex min-h-full items-center justify-center">
        <section role="dialog" aria-label={label} className="w-full max-w-md rounded-2xl bg-white p-5">{children}</section>
      </div>
    </div>
  )
}

const MEANING = { Smooth: 'The game runs well here.', Okay: 'Playable here, but not perfectly smooth.', Stutters: 'The game struggles here. That is useful for us to know.' }

function Report({ result, device, again }: { result: Result; device: Device; again: () => void }) {
  const [a, setA] = useState<Answers>({ feels: '', broke: '', what: '', again: '' }), [told, setTold] = useState('')
  const text = message(result, device, a), box = useRef<HTMLTextAreaElement>(null)
  const copy = () => {
    // Some pages around the game forbid copying. Then the message is at least picked out, ready to copy by hand.
    const byHand = () => { box.current?.focus(); box.current?.select(); setTold('Your browser wouldn’t copy it. The message is selected, so copy it from there.') }
    if (!navigator.clipboard?.writeText) return byHand()
    void navigator.clipboard.writeText(text).then(() => setTold('Copied. Paste it into your chat.')).catch(byHand)
  }
  return (
    <Sheet label="Your phone’s result">
      <h2 className="text-3xl font-extrabold">{result.verdict}</h2>
      <p className="mt-1">{MEANING[result.verdict]}</p>
      <p className="mt-2 text-sm text-slate-600">{result.fps} frames a second. The longest pause was {seconds(result.longest)}.</p>

      <Choice ask="Does it feel like Cape Town?" options={['Yes', 'A bit', 'No']} value={a.feels} pick={(feels) => setA({ ...a, feels })} />
      <Choice ask="Did anything break or look wrong?" options={['Yes', 'No']} value={a.broke} pick={(broke) => setA({ ...a, broke, what: broke === 'No' ? '' : a.what })} />
      {a.broke === 'Yes' && <label className="mt-2 block text-sm font-semibold">What happened?
        <textarea className="mt-1 block w-full rounded-lg border border-slate-400 p-2 text-base font-normal" rows={2} maxLength={400} value={a.what} onChange={(e) => setA({ ...a, what: e.target.value })} />
      </label>}
      <Choice ask="Would you play again tomorrow?" options={['Yes', 'Maybe', 'No']} value={a.again} pick={(v) => setA({ ...a, again: v })} />

      <label className="mt-5 block font-bold">Your message
        <textarea ref={box} readOnly rows={text.split('\n').length + 1} value={text} className="mt-1 block w-full resize-none rounded-lg bg-slate-100 p-3 text-sm font-normal" />
      </label>
      <p className="mt-1 text-sm text-slate-600">Nothing leaves your phone unless you send it. Send it to whoever asked you to test.</p>
      <a className="mt-3 flex min-h-12 items-center justify-center rounded-full bg-[#1f7a45] px-6 font-bold text-white shadow-md" href={whatsapp(text)} target="_blank" rel="noopener noreferrer">Send on WhatsApp</a>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <button className={OTHER} onClick={copy}>Copy</button>
        <button className={OTHER} onClick={again}>Test again</button>
      </div>
      <p role="status" className="mt-2 min-h-6 text-center text-sm font-semibold">{told}</p>
      <button className={`${BUTTON} w-full`} onClick={finish}>{week ? 'Back to your week' : 'Back to the street'}</button>
    </Sheet>
  )
}

function Choice({ ask, options, value, pick }: { ask: string; options: string[]; value: string; pick: (v: string) => void }) {
  return (
    <fieldset className="mt-4">
      <legend className="font-bold">{ask}</legend>
      <div className="mt-2 flex gap-2">
        {options.map((o) => <button key={o} aria-pressed={value === o} className={`h-12 flex-1 rounded-lg font-semibold ${value === o ? 'bg-ink text-white' : 'bg-slate-200'}`} onClick={() => pick(value === o ? '' : o)}>{o}</button>)}
      </div>
    </fieldset>
  )
}
