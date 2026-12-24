import { useEffect, useRef } from 'react'
import { compass } from '../life/compass'
import { input } from '../store'

/** Keeps an arrow pointing at the next goal, and the metres to it beside it. */
export function useCompass(way = compass) {
  const arrow = useRef<SVGSVGElement>(null), gap = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let frame = 0
    const turn = () => {
      if (arrow.current) arrow.current.style.transform = `rotate(${way.bearing - input.yaw}rad)`
      if (gap.current) gap.current.textContent = `${Math.round(way.gap)} m`
      frame = requestAnimationFrame(turn)
    }
    turn()
    return () => cancelAnimationFrame(frame)
  }, [way])
  return { arrow, gap }
}
