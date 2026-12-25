/**
 * Where the high-quality look for computers plugs in. `src/fine` fills this before the first frame is drawn.
 * Phones never load that folder, so `parts` stays null for them and they draw exactly what they always did.
 */
import type { ComponentType } from 'react'
import type { BufferGeometry, IUniform, Texture, WebGLProgramParametersWithUniforms } from 'three'
import type { City } from './data'
import type { Assets } from './assets'
import type { NearTile } from './buildings'
import type { CarShape } from './loft'

export type FineParts = {
  uniforms: Record<string, IUniform>
  /** Shader code. All of it sits behind `#if FINE`, so switching the look off gives back the ordinary one. */
  vertex: { head: string; main: string }
  fragment: { head: string; surface: string; ambient: string; mirror: string; end: string }
  /** Bounced light for railings and leaves. */
  plain: (shader: WebGLProgramParametersWithUniforms) => void
  /** The beach, and the sea and pools. */
  shore: (shader: WebGLProgramParametersWithUniforms) => void
  water: (shader: WebGLProgramParametersWithUniforms) => void
  /** Rounder cars and taxis. */
  car: (shape: CarShape, moving: boolean) => BufferGeometry
  /** The same cars drawn simply, for far away. */
  farCar: (shape: CarShape, moving: boolean) => BufferGeometry
  taxi: (empty: boolean) => BufferGeometry
  taxiDoor: () => BufferGeometry
  /** How far back a rounded corner is, `z` out from the middle of a car of half width `wide`. */
  corner: (z: number, wide: number) => number
  /** What the scene gains: bounced light, finer shadows and the finishing passes. */
  Look: ComponentType<{ city: City; assets: Assets; near: NearTile[]; ground: BufferGeometry[]; fixtures: { solid: BufferGeometry; leaves: BufferGeometry | null }[]; street: { value: Texture | null } }>
}
export const finish: { parts: FineParts | null } = { parts: null }
/** Darkness of the soft patch under people. Real shadows need less help from it. */
export const PATCH = { value: 0.62 }
