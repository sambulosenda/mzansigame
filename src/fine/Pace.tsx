/** Steps the high-quality look down on computers that can't keep up with it, and back to the ordinary look if that isn't enough. */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { useGame } from '../store'
import { settle, tier } from './tier'

/** ?frames= is for screenshots on machines with no graphics card, which should show the whole look however long it takes. */
const STILL = new URLSearchParams(location.search).has('frames')

export function Pace() {
  const { setDpr, gl } = useThree(), pace = useRef({ frames: 0, since: performance.now(), slow: 0, ease: 8 })
  // Turning the look on again in the menu gives it another full try.
  useEffect(() => { tier.level = 3 }, [])
  useFrame(() => {
    const p = pace.current, now = performance.now(), gone = now - p.since
    p.frames++
    if (STILL || gone < 1000) return
    const fps = (p.frames * 1000) / gone
    p.frames = 0; p.since = now
    // The first seconds are busy building the street, and a long gap means another tab was in front.
    if (p.ease > 0) { p.ease--; return }
    p.slow = settle(p.slow, fps, gone)
    if (p.slow < 4) return
    p.slow = 0; p.ease = 3
    tier.level--
    if (tier.level === 2) setDpr(Math.min(1, gl.getPixelRatio()))
    if (tier.level < 1) useGame.getState().set({ fine: false })
  })
  return null
}
