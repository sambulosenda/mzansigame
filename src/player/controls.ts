import { useEffect } from 'react'
import { browsing, input, useGame } from '../store'
import { useLife } from '../life/store'
import { jump } from './jump'

const KEYS: Record<string, [number, number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
}

/** WASD or arrows to walk, Shift to run, Space to jump. */
export function useKeyboard() {
  useEffect(() => {
    const held = new Set<string>()
    const update = () => {
      let x = 0, y = 0
      for (const k of held) { x += KEYS[k][0]; y += KEYS[k][1] }
      const len = Math.hypot(x, y) || 1
      input.x = x / len
      input.y = y / len
    }
    const down = (e: KeyboardEvent) => {
      // The test drives by itself, and its questions need the letters.
      if (useGame.getState().testing) return
      if (e.code.startsWith('Shift')) input.shift = true
      if (e.code === 'Escape' && !e.defaultPrevented) useGame.getState().set(useGame.getState().bare ? { bare: false } : useGame.getState().photo ? { photo: false } : { menu: !useGame.getState().menu })
      if (!useGame.getState().started) return
      if (e.code === 'Space' && !browsing() && !useLife.getState().panel) {
        // Someone moving from button to button with the keyboard presses them with it. A button last clicked with the mouse doesn't count.
        const on = e.target as HTMLElement
        if (on.matches('input, select, textarea, :focus-visible')) return
        e.preventDefault()
        on.blur()
        if (!e.repeat) jump.asked = true
        return
      }
      if (!KEYS[e.code]) return
      e.preventDefault()
      held.add(e.code)
      update()
    }
    const up = (e: KeyboardEvent) => {
      if (e.code.startsWith('Shift')) input.shift = false
      if (held.delete(e.code)) update()
    }
    const clear = () => { held.clear(); input.shift = false; update() }
    addEventListener('keydown', down)
    addEventListener('keyup', up)
    addEventListener('blur', clear)
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', clear) }
  }, [])
}

/** Drag anywhere on the scene to look around. */
export function useLook(target: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = target.current
    if (!el) return
    let id = -1, px = 0, py = 0
    const down = (e: PointerEvent) => { if (id === -1) { id = e.pointerId; px = e.clientX; py = e.clientY; el.setPointerCapture(id) } }
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      const rate = 3.4 / Math.min(innerWidth, 900)
      input.yaw += (e.clientX - px) * -rate
      input.looked = performance.now()
      input.pitch = Math.min(1, Math.max(-0.75, input.pitch + (e.clientY - py) * rate * 0.7))
      px = e.clientX
      py = e.clientY
    }
    const up = (e: PointerEvent) => { if (e.pointerId === id) id = -1 }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
    }
  }, [target])
}
