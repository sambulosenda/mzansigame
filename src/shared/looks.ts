/** Photo-scanned surfaces, in the order they are stacked in the texture array. */
export type Look = {
  /** Poly Haven asset (CC0). */
  asset: string
  /** Width of the scan in metres. */
  metres: number
  /** Stored as neutral grey so walls can be painted any colour. */
  tint?: true
}

export const LOOKS = {
  stucco: { asset: 'white_stucco', metres: 2, tint: true },
  plaster: { asset: 'painted_plaster_wall', metres: 2.6, tint: true },
  brick: { asset: 'red_brick', metres: 1.4 },
  sandstone: { asset: 'large_sandstone_blocks_01', metres: 3, tint: true },
  concrete: { asset: 'brushed_concrete', metres: 2.5, tint: true },
  iron: { asset: 'corrugated_iron', metres: 1.12, tint: true },
  bitumen: { asset: 'bitumen', metres: 6, tint: true },
  clayTiles: { asset: 'clay_roof_tiles_02', metres: 2.5 },
  slates: { asset: 'roof_slates_02', metres: 3, tint: true },
  asphalt: { asset: 'asphalt_04', metres: 4, tint: true },
  brickPaving: { asset: 'brick_pavement', metres: 2, tint: true },
  slabs: { asset: 'concrete_pavement', metres: 1.8, tint: true },
  cobble: { asset: 'cobblestone_square', metres: 1.6 },
  granite: { asset: 'granite_tile', metres: 2.3, tint: true },
  grass: { asset: 'grass_ground', metres: 2.5 },
  planks: { asset: 'weathered_planks', metres: 2, tint: true },
  rock: { asset: 'rock_face_03', metres: 60, tint: true },
} satisfies Record<string, Look>

/** Average brightness (linear) that tinted scans are stored at; the shader divides by it. */
export const TINT_LEVEL = 0.5

export type LookName = keyof typeof LOOKS
export const LOOK_NAMES = Object.keys(LOOKS) as LookName[]
