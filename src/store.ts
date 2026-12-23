import { create } from 'zustand'

type State = {
  started: boolean
  menu: boolean
  stats: boolean
  /** Hides every control, for screenshots and the recognition test. */
  bare: boolean
  street: string
  set: (patch: Partial<Omit<State, 'set'>>) => void
}

export const useGame = create<State>((set) => ({
  started: false, menu: false, stats: false, bare: false, street: '',
  set,
}))

/** Controls and player position change every frame, so they live outside React. */
export const input = { x: 0, y: 0, run: false, yaw: 0, pitch: 0.12 }
export const player = { x: 0, y: 0, z: 0, facing: 0, moved: false, step: 0 }
/** Leg swing of the player's body, read by its shader. */
export const STRIDE = { phase: { value: 0 }, swing: { value: 0 } }
export const stats = { fps: 0, calls: 0, triangles: 0 }
