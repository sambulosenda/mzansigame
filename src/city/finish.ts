/**
 * Where the high-quality look for computers plugs in. `src/fine` fills this before the first frame is drawn.
 * Phones never load that, so `parts` stays null for them. They get the cheaper `phone` from `src/phone` instead.
 */
import type { ComponentType } from 'react'
import type { BufferGeometry, IUniform, Texture, WebGLProgramParametersWithUniforms } from 'three'
import type { City } from './data'
import type { Assets } from './assets'
import type { NearTile } from './buildings'
import type { CarShape, PersonKind } from './loft'
import type { Face } from './kit'
import type { Walk } from './walks'
import type { Bystander } from './Bystanders'

export type FineParts = {
  uniforms: Record<string, IUniform>
  /** Shader code. All of it sits behind `#if FINE`, so switching the look off gives back the ordinary one. */
  vertex: { head: string; main: string }
  fragment: { head: string; surface: string; ambient: string; mirror: string; /** What is behind glass, seen along `toward`. */ room: string; end: string }
  /** What people gain on top: a shape of their own, and skin, eyes, hair and beards up close. */
  person: { shape: string; vertexHead: string; vertex: string; head: string; surface: string; normal: string; /** Marks where a man's beard grows. */ manly: (g: BufferGeometry, grey: boolean) => void }
  /** Bounced light for railings and leaves. */
  plain: (shader: WebGLProgramParametersWithUniforms) => void
  /** The beach, and the sea and pools. */
  shore: (shader: WebGLProgramParametersWithUniforms) => void
  water: (shader: WebGLProgramParametersWithUniforms) => void
  /** Table Mountain. `rock` is the scan its cliffs are made of. */
  mountain: (shader: WebGLProgramParametersWithUniforms, rock: number) => void
  /** Rounder cars. */
  car: (shape: CarShape, moving: boolean) => BufferGeometry
  /** The same cars drawn simply, for far away. */
  farCar: (shape: CarShape, moving: boolean) => BufferGeometry
  /** Things on walls without a window, and rainwater pipes at the ends of street fronts. */
  blankWall: (f: Face, s0: number, s1: number, y0: number, y1: number, storeys: number) => void
  drainpipe: (f: Face, s: number, y0: number, y1: number, colour: [number, number, number]) => void
  /** More people of each kind along Long Street, on other streets, and standing about. */
  along: number
  /** Kinds of people only computers show. */
  kinds: readonly PersonKind[]
  walks: (city: City) => Walk[]
  talkers: (city: City) => Bystander[]
  /** Turns true once finer trees stand where the plain ones do. */
  trees: { here: boolean }
  /** What the scene gains: bounced light, finer shadows and the finishing passes. */
  Look: ComponentType<{ city: City; assets: Assets; near: NearTile[]; ground: BufferGeometry[]; fixtures: { solid: BufferGeometry; leaves: BufferGeometry | null }[]; street: { value: Texture | null } }>
}
/** What phones have too. Their shader code isn't behind `#if FINE`: it is always on. */
export type PhoneParts = Pick<FineParts, 'uniforms' | 'vertex' | 'fragment' | 'person' | 'plain' | 'mountain' | 'car' | 'farCar'>
export const finish: { parts: FineParts | null; phone: PhoneParts | null } = { parts: null, phone: null }
/** Whichever of the two is in use. */
export const extra = (): PhoneParts | null => finish.parts ?? finish.phone
/** Darkness of the soft patch under people. Real shadows need less help from it. */
export const PATCH = { value: 0.62 }
