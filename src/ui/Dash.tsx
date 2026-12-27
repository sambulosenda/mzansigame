/** The dashboard on the screen: the speed, a way to turn round, and how to drive for the first few seconds. */
import { useEffect, useRef, useState } from 'react'
import { wheel } from '../coast/wheel'
import { TIP } from './Coach'

/** Once a visit is enough. */
let taught = false
/** Says how to drive until the car has got going. */
export function DriveTip({ touch }: { touch: boolean }) {
  const [on, setOn] = useState(!taught)
  useEffect(() => {
    if (!on) return
    let going = 0
    const check = setInterval(() => { if (Math.abs(wheel.speed) > 5 && ++going > 16) { taught = true; setOn(false) } }, 250)
    return () => clearInterval(check)
  }, [on])
  if (!on) return null
  return <p role="status" className={touch ? TIP : 'pointer-events-none absolute inset-x-4 bottom-28 z-10 mx-auto w-fit rounded-xl bg-white px-4 py-3 text-lg leading-snug font-bold shadow-lg'}>{touch ? 'Push the circle up to go, down to brake, and sideways to steer. Hold Handbrake to slide.' : 'W or the up arrow to go, S to brake, A and D to steer. Space is the handbrake. Drag to look around.'}</p>
}

export function Dash({ touch, playing }: { touch: boolean; playing: boolean }) {
  const speed = useRef<HTMLSpanElement>(null), far = useRef<HTMLSpanElement>(null), [slow, setSlow] = useState(true)
  useEffect(() => {
    const look = setInterval(() => {
      if (speed.current) speed.current.textContent = `${Math.round(Math.abs(wheel.speed) * 3.6)}`
      if (far.current) { const gap = Math.abs(wheel.lookout); far.current.textContent = gap < 60 ? 'At the lookout' : `Lookout ${gap < 950 ? `${Math.round(gap / 50) * 50} m` : `${(gap / 1000).toFixed(1)} km`} ${wheel.lookout > 0 ? 'ahead' : 'behind you'}` }
      setSlow(Math.abs(wheel.speed) < 1)
    }, 100)
    return () => clearInterval(look)
  }, [])
  // The button goes when the car stops, perhaps from under a thumb.
  useEffect(() => { if (slow && touch) wheel.hand = false }, [slow, touch])
  useEffect(() => {
    const brake = (e: KeyboardEvent) => { if (e.code === 'Space') wheel.hand = e.type === 'keydown' && !(e.target as HTMLElement).matches?.('input, select, textarea, :focus-visible') }, let_go = () => { wheel.hand = false }
    const press = (e: KeyboardEvent) => { if (e.code === 'KeyR' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && Math.abs(wheel.speed) < 1) wheel.turn() }
    addEventListener('keydown', press); addEventListener('keydown', brake); addEventListener('keyup', brake); addEventListener('blur', let_go)
    return () => { let_go(); removeEventListener('keydown', press); removeEventListener('keydown', brake); removeEventListener('keyup', brake); removeEventListener('blur', let_go) }
  }, [])
  return (
    <>
      {!playing && (touch ? <div className="pointer-events-none absolute top-20 left-3 z-10"><DriveTip touch /></div> : <DriveTip touch={false} />)}
      <div className={`pointer-events-none absolute flex flex-col gap-2 ${touch ? 'right-4 bottom-[calc(max(2rem,env(safe-area-inset-bottom))+var(--acts,0px)+0.75rem)] items-end' : 'bottom-6 left-6 items-start'}`}>
        <p className="rounded-xl bg-ink/80 px-4 py-2 font-semibold text-white"><span ref={speed} className="text-3xl font-extrabold tabular-nums">0</span> km/h{!playing && <span ref={far} className="block text-sm font-normal" />}</p>
        {slow && <button className="pointer-events-auto min-h-11 rounded-full bg-white px-4 font-bold text-ink shadow-md" onClick={(e) => { e.currentTarget.blur(); wheel.turn() }}>Turn round{!touch && <kbd className="ml-3 rounded border border-ink/40 px-1.5 font-sans text-sm">R</kbd>}</button>}
        {touch && !slow && <button className="pointer-events-auto min-h-14 touch-none rounded-full bg-white px-5 font-bold text-ink shadow-md select-none active:bg-sun" onContextMenu={(e) => e.preventDefault()} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); wheel.hand = true }} onPointerUp={() => { wheel.hand = false }} onPointerCancel={() => { wheel.hand = false }} onLostPointerCapture={() => { wheel.hand = false }}>Handbrake</button>}
      </div>
    </>
  )
}
