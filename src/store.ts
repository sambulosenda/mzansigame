import { create } from 'zustand'

export type Quality = 'low' | 'high'

const remembered = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }
const remember = (key: string, value: string) => { try { localStorage.setItem(key, value) } catch { /* private browsing */ } }

/** Phones and small-memory machines start on the light settings. */
function firstQuality(): Quality {
  const saved = remembered('quality')
  if (saved === 'low' || saved === 'high') return saved
  const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8
  return memory <= 4 || matchMedia('(pointer: coarse)').matches ? 'low' : 'high'
}

type State = {
  started: boolean
  menu: boolean
  stats: boolean
  /** Hides every control, for screenshots and the recognition test. */
  bare: boolean
  quality: Quality
  street: string
  set: (patch: Partial<Omit<State, 'set'>>) => void
  setQuality: (quality: Quality) => void
}

export const useGame = create<State>((set) => ({
  started: false, menu: false, stats: false, bare: false, quality: firstQuality(), street: '',
  set,
  setQuality: (quality) => { remember('quality', quality); set({ quality }) },
}))

/** Controls and player position change every frame, so they live outside React. */
export const input = { x: 0, y: 0, run: false, yaw: 0, pitch: 0.12 }
export const player = { x: 0, y: 0, z: 0, facing: 0, moved: false }
export const stats = { fps: 0, calls: 0, triangles: 0 }
