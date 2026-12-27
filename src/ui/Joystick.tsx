import { useEffect, useRef, useState } from 'react'
import { jump } from '../player/jump'
import { input } from '../store'

const REACH = 52

/** Behind the wheel, up is the accelerator and down the brake. */
export function Joystick({ driving = false }: { driving?: boolean }) {
  const [knob, setKnob] = useState<[number, number]>([0, 0])
  const [run, setRun] = useState(false)
  useEffect(() => { input.run = run; return () => { input.run = false } }, [run])
  // It can vanish under a thumb, when a panel opens.
  useEffect(() => () => { input.x = input.y = 0 }, [])
  const id = useRef(-1)
  const base = useRef<HTMLDivElement>(null)

  const move = (e: React.PointerEvent) => {
    if (e.pointerId !== id.current || !base.current) return
    const box = base.current.getBoundingClientRect()
    let x = e.clientX - box.left - box.width / 2, y = e.clientY - box.top - box.height / 2
    const len = Math.hypot(x, y)
    if (len > REACH) { x *= REACH / len; y *= REACH / len }
    input.x = x / REACH
    input.y = -y / REACH
    setKnob([x, y])
  }
  const stop = (e: React.PointerEvent) => {
    if (e.pointerId !== id.current) return
    id.current = -1
    input.x = input.y = 0
    setKnob([0, 0])
  }
  return (
    <>
    {!driving && <><button
      aria-pressed={run} onClick={() => setRun(!run)}
      className={`absolute bottom-[calc(max(2rem,env(safe-area-inset-bottom))+10rem)] left-6 h-12 w-[4.375rem] touch-none text-sm short:bottom-[max(2rem,env(safe-area-inset-bottom))] short:left-44 short:w-28 rounded-full border-2 font-bold ${run ? 'border-sun bg-sun text-ink' : 'border-white/60 bg-ink/45 text-white'}`}
    >
      {run ? 'Running' : 'Run'}
    </button>
    <button
      onPointerDown={() => { jump.asked = true }} onClick={(e) => { if (!e.detail) jump.asked = true }}
      className="absolute bottom-[calc(max(2rem,env(safe-area-inset-bottom))+10rem)] left-[6.125rem] h-12 w-[4.375rem] touch-none text-sm short:bottom-[calc(max(2rem,env(safe-area-inset-bottom))+3.5rem)] short:left-44 short:w-28 rounded-full border-2 border-white/60 bg-ink/45 font-bold text-white active:bg-sun active:text-ink"
    >
      Jump
    </button></>}
    <div
      ref={base} aria-label={driving ? 'Steer, go and brake' : 'Walk'}
      className="absolute bottom-[max(2rem,env(safe-area-inset-bottom))] left-6 size-36 touch-none rounded-full border-2 border-white/60 bg-ink/25"
      onPointerDown={(e) => { if (id.current !== -1) return; id.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e) }}
      onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}
    >
      <div className="absolute top-1/2 left-1/2 -mt-8 -ml-8 size-16 rounded-full bg-white/90 shadow-lg" style={{ transform: `translate(${knob[0]}px, ${knob[1]}px)` }} />
    </div>
    </>
  )
}
