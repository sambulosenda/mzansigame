/** Teaches walking, looking and one more thing, one at a time, each until it has been done. */
import { useEffect, useRef, useState } from 'react'
import { input, player } from '../store'

export const TIP = 'max-w-[calc(100%-6.5rem)] rounded-lg bg-white px-3 py-1.5 text-sm leading-snug font-bold shadow'
/** How far the lesson has come. Kept here because panels take it off the screen. */
let lesson = 0

export function Coach({ touch, last, tip = TIP }: { touch: boolean; /** What to say once they can walk and look. */ last: string; tip?: string }) {
  const [step, setStep] = useState(lesson), from = useRef({ x: player.x, z: player.z, yaw: input.yaw })
  useEffect(() => {
    from.current = { x: player.x, z: player.z, yaw: input.yaw }
    const since = performance.now(), check = setInterval(() => {
      const { x, z, yaw } = from.current
      const done = step === 0 ? Math.hypot(player.x - x, player.z - z) > 3 : step === 1 ? input.looked > since && Math.abs(input.yaw - yaw) > 0.25 : performance.now() - since > 12000 || ((input.run || input.shift) && performance.now() - since > 4000)
      if (done) setStep((lesson = step + 1))
    }, 250)
    return () => clearInterval(check)
  }, [step])
  const text = (touch ? ['Push the white circle to walk.', 'Drag the street to look around.', last] : ['Hold W or the up arrow to walk.', 'Drag with the mouse to look around.', last])[step]
  if (!text) return null
  return <p key={step} role="status" className={touch ? tip : 'pointer-events-none absolute inset-x-4 bottom-28 z-10 mx-auto w-fit rounded-xl bg-white px-4 py-3 text-lg leading-snug font-bold shadow-lg'}>{text}</p>
}
