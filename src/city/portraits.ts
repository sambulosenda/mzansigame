/**
 * Well-known Long Street fronts, dressed from what photographs show instead of from the rules for the street.
 * Footprints and heights still come from the map. Shop signs stay invented: real names need a signed deal.
 */
import type { Kind } from '../shared/format'
import { inside } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import type { Building } from './data'
import { Face, edgeOf, windowBay } from './kit'
import type { Edge, Skin, WindowStyle } from './kit'
import { hex, shade } from './mesher'
import type { Mesher, Rgb, V3 } from './mesher'
import { LAYER } from './surfaces'
import type { Look } from './buildings'
import type { Arcade } from './blocks'

const WHITE = hex(0xf6f3ea), SLATE: Rgb = [0.3, 0.32, 0.36]

export type Portrait = {
  /** Any point inside the footprint, in world metres. */
  at: Pt
  look: Partial<Look>
  /** Metres from pavement to eaves, where photographs show the measured height is wrong for the street front. */
  height?: number
  /** Floors above the street floor. */
  storeys?: number
  /** Veranda carries on round the corner into the side street. */
  wraps?: boolean
  /** Painted band at each floor line. */
  band?: Rgb
  /** Raised strips between the windows, in the trim colour. */
  pilasters?: boolean
  /** Paint of the wall above the eaves, where it differs. */
  crest?: Rgb
  /** Stone balusters above the eaves in place of a wall. */
  balustrade?: boolean
  /** How many gables stand along the Long Street front. */
  gables?: number
  /** Steep roof in this colour, with gabled windows. */
  dormers?: Rgb
  /** Tiled eaves standing out over the street. */
  eaves?: Rgb
  /** What rises over the middle of the street front nearest `at`. */
  crown?: 'clock' | 'dome'
  /** What stands on the cut-off corner. */
  corner?: 'spire' | 'dome' | 'mansard' | 'lantern' | 'bow'
  /** Built by the rules for this kind of building, where the street alone would pick another. */
  kind?: Kind
  /** A round-headed tower on the corner where the two street fronts meet, though the footprint has no cut there. The colour is its dome's. */
  turret?: Rgb
  /** Slant-sided bay windows on the longest street front: where along it (0 to 1), how wide, from which upper floor, and over how many. */
  oriels?: { at: number[]; wide: number; from: number; storeys: number }
  /** Windows in a row along the longest street front, where the rules would pick another number. */
  bays?: number
  /** Louvred shutters in this colour beside the upper windows. */
  shutters?: Rgb
  /** Painted bands in this colour across the top floor. */
  stripes?: Rgb
  /** Tall arches, each through two floors, fill the longest street front in place of rows of windows. */
  arches?: boolean
  /** The front on Long Street is the main one, though the one in the side street is longer. */
  onLong?: boolean
  /** Where a single gable stands, 0 to 1 along the front. */
  gableAt?: number
  /** Wide fanlights fill the first upper floor. */
  fanlights?: boolean
  /** Two windows to a bay above that. */
  paired?: boolean
  /** Small railed balconies on the longest front: which upper floor, and which of its windows from the left. */
  juliets?: { storey: number; at: number[] }[]
  /** Windows opening onto a veranda, where they aren't glazed doors. */
  onto?: WindowStyle
  /** Paint of the moulding under the eaves, where it differs from the trim. */
  cornice?: Rgb
  /** Deep upright fins on an office block, painted in this order from the left, starting after so many bays of open balconies. */
  fins?: { colours: Rgb[]; after: number; panels: Rgb }
  /** Colour of the first upper floor of an office block. */
  mezzanine?: Rgb
  /** Half the width of the raised strips, in metres. */
  broad?: number
  /** Pillars along the kerb of Long Street, carrying what the shops stand under. */
  arcade?: Arcade
  /** Canopy with a scalloped edge, and ribbed walls with a panel of this colour under each window. */
  ribbed?: Rgb
  /** Deep frame round every window, with blinds in this colour. */
  crate?: { colour: Rgb; blinds?: Rgb }
  /** White steel tubes standing in front of concrete ribs. */
  lattice?: Rgb
  /** Dark slats over the windows. */
  louvres?: Rgb
  /** Windows with a dark slanting hood on one side, out of line from floor to floor. */
  hoods?: Rgb
  /** Windows in concrete boxes standing out between brick panels. */
  boxes?: Rgb
  /** Corners built of short walls carry the bands of windows round: glass, and what is between. */
  turning?: [Rgb, Rgb]
  /** Drawn by its own code: the old bank's upper floor and the granite block (midlong.ts), or the parking decks under a tower (blocks.ts). */
  own?: 'bank' | 'granite' | 'parking'
  /** Glass pyramid standing on the roof. */
  pyramid?: Rgb
}

/** Fresh paint looks like plastic in this light: pull it towards grey. */
const weathered = (c: Rgb): Rgb => {
  const grey = c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1
  return c.map((v) => (v * 0.72 + grey * 0.28) * 0.92) as Rgb
}
const skin = (colour: number, frame: number, trim: Rgb = WHITE, layer: number = LAYER.stucco): Skin => ({ colour: weathered(hex(colour)), layer, trim, frame: hex(frame) })
const BLACK = hex(0x24211e), YELLOW = weathered(hex(0xffc200)), ORANGE = weathered(hex(0xd4502a))
const PLAIN: Partial<Look> = { upper: 'sash', gable: 'none', grand: false, balconies: 1, iron: WHITE, awning: 0, canopy: false }

/** Long Street from the sea end up towards the mountain, then Greenmarket Square, Adderley Street and St George's Mall. docs/reference-photos.md says which photographs each one follows. */
const PORTRAITS: Portrait[] = [
  // The foot of the street up to Hout Street, from the same photographs.
  { // Shops and grey parking decks under a cream tower, across the end of the street.
    at: [390, -480], own: 'parking', look: {},
  },
  { // Dark brown tower with rounded corners.
    at: [440, -429], turning: [hex(0x2e3438), hex(0x5f554b)],
    look: { skin: skin(0x5f554b, 0x24262a, hex(0x6d6257), LAYER.concrete), upper: 'strip', shop: 'lobby', grand: false, canopy: false },
  },
  { // Red-brown stone, low along the street, on square pillars.
    at: [344, -437], height: 17, storeys: 3, kind: 'office', onLong: true, mezzanine: weathered(hex(0x9a6455)),
    look: { skin: skin(0xb08068, 0x2f3336, hex(0xc09880), LAYER.concrete), upper: 'casement', shop: 'lobby', shopFrame: BLACK, grand: true, canopy: false, street: { colour: weathered(hex(0x8f5548)) } },
  },
  { // Pink stone with red-brown bands, seven rows of square windows over deep openings.
    at: [404, -375], height: 31, storeys: 7, kind: 'office', band: weathered(hex(0x9a6a5e)),
    arcade: { every: 5.4, thick: 1.3, colour: weathered(hex(0xc9ab97)), slab: 0.9, bands: weathered(hex(0x9a6a5e)) },
    look: { skin: skin(0xc9ab97, 0x2f3336, hex(0xd6bda9), LAYER.concrete), upper: 'casement', shop: 'lobby', shopFrame: BLACK, grand: false, canopy: false, street: { colour: weathered(hex(0x9a5f52)) } },
  },
  { // Grey-brown slab with white bands of windows, on a row of wide round arches.
    at: [297, -347], height: 30, storeys: 7, kind: 'office', arcade: { every: 9.2, thick: 0.9, colour: weathered(hex(0x9c9284)), slab: 2.6, round: true },
    look: { skin: skin(0x9c9284, 0xdfe0dc, hex(0xb3aa9c), LAYER.concrete), upper: 'strip', shop: 'modern', shopFrame: BLACK, grand: false, canopy: false },
  },
  { // 9 Long Street: dark glass behind dark slats.
    at: [340, -323], height: 28, storeys: 7, kind: 'office', louvres: hex(0x4a4e52), turning: [hex(0x14181b), hex(0x33373a)],
    look: { skin: skin(0x4d5053, 0x1f2224, hex(0x6a6d70), LAYER.concrete), upper: 'strip', shop: 'modern', shopFrame: BLACK, grand: false, canopy: true, street: { colour: hex(0x8a8a86) } },
  },
  { // Beige concrete with upright ribs, over black shopfronts under a white band.
    at: [258, -312], height: 28, storeys: 7, kind: 'office', mezzanine: weathered(hex(0xa89c86)),
    look: { skin: skin(0xb8ac96, 0x2f3336, hex(0xc9bea8), LAYER.concrete), upper: 'strip', shop: 'modern', shopFrame: BLACK, fascia: WHITE, grand: true, canopy: false, street: { colour: hex(0x2a2826), layer: LAYER.stucco } },
  },
  { // Long pale block with small square windows above a row of tall ones.
    at: [289, -279], height: 30, storeys: 7, kind: 'office', mezzanine: weathered(hex(0xc9bfa8)),
    look: { skin: skin(0xc9b896, 0x8a7a5e, hex(0xd6cab0), LAYER.concrete), upper: 'casement', shop: 'modern', shopFrame: hex(0x2a2826), grand: false, canopy: true, street: { colour: hex(0x5a554c) } },
  },
  { // 36 Long Street, Castle Street corner: cream piers with dark windows between.
    at: [178, -220], height: 24, storeys: 6, kind: 'office', mezzanine: weathered(hex(0xd6ccb8)),
    look: { skin: skin(0xddd5c6, 0x2f3336), upper: 'strip', shop: 'modern', shopFrame: hex(0x2f2b28), grand: true, canopy: true },
  },
  { // Dark red brick panels, with every window in a grey concrete box.
    at: [226, -214], height: 23.5, storeys: 6, kind: 'office', boxes: weathered(hex(0x9a9894)),
    look: { skin: skin(0x9a4248, 0x2f3336, hex(0x9a9894), LAYER.brick), upper: 'strip', shop: 'modern', shopFrame: BLACK, grand: false, canopy: true, fascia: hex(0x4a4c4e), street: { colour: hex(0x46403c), plinth: hex(0x46403c) } },
  },
  { // Terracotta front of 1896: one wide arched window under a curling gable.
    at: [186, -231], height: 11.4, storeys: 1, bays: 1, fanlights: true, gables: 1,
    look: { ...PLAIN, sign: 2, skin: skin(0xc07a56, 0x4a3a30, hex(0xb8704c)), gable: 'curved', balconies: 0, shopFrame: hex(0x4a2f24), street: { colour: weathered(hex(0xb06c4a)) } },
  },
  { // Narrow teal front with a white-railed deck.
    at: [219, -200], height: 11.4, storeys: 1, bays: 2, onto: 'sash',
    look: { ...PLAIN, sign: 2, skin: skin(0x6f9b98, 0xf3efe6, hex(0x9fc0bc)), upper: 'sash', iron: weathered(hex(0x9fc4c2)), porch: { open: true, rail: 'bars', columns: true, board: weathered(hex(0x9cbcb8)) } },
  },
  { // Narrow cream front with rich plasterwork and a pediment, beside it.
    at: [210, -200], height: 13.4, storeys: 2, gables: 1, pilasters: true,
    look: { ...PLAIN, sign: 5, skin: skin(0xd9cfba, 0xf3efe6), upper: 'arched', gable: 'pediment', grand: true, porch: { open: true, rail: 'bars', columns: true, board: hex(0xe0d8c6) } },
  },
  { // Plain grey-white corner of Castle Street.
    at: [204, -192], height: 12.6, storeys: 2, bays: 3,
    look: { ...PLAIN, sign: 1, skin: skin(0xc9c7c4, 0x3a3f42, hex(0xd6d4d1)), upper: 'sash', balconies: 0, canopy: true, shopFrame: BLACK },
  },
  { // Beige front with white windows and a small pediment, beside the mission church.
    at: [132, -184], height: 8.6, storeys: 1, bays: 2, gables: 1,
    look: { ...PLAIN, sign: 6, skin: skin(0xd6bf92, 0xf3efe6), upper: 'sash', gable: 'pediment', balconies: 0, shop: 'modern', shopFrame: hex(0x9aa09e), fascia: weathered(hex(0xb43a30)), street: { colour: hex(0xb5b2aa) } },
  },
  { // Pale blue corner of Castle Street, with white plasterwork and a railed deck.
    at: [195, -174], height: 12.4, storeys: 2, wraps: true, bays: 2,
    look: { ...PLAIN, sign: 7, skin: skin(0xa9c6cc, 0xf3efe6), grand: true, porch: { open: true, rail: 'bars', columns: true, board: WHITE } },
  },
  { // Navy, with a white-framed row of windows and an iron veranda.
    at: [185, -170], height: 10.6, storeys: 1, pilasters: true, cornice: WHITE,
    look: { ...PLAIN, sign: 2, skin: skin(0x3f4a80, 0xf3efe6), upper: 'casement', shopFrame: hex(0x252b4f), ironRoof: hex(0x7a4238), porch: { rail: 'bars', brackets: true, board: hex(0x3a4576) } },
  },
  { // 50 Long Street, Hout Street corner: tall white pilasters over a dark brown street floor.
    at: [104, -151], height: 27, storeys: 6, kind: 'deco', pilasters: true, broad: 0.55, mezzanine: weathered(hex(0xb8a094)),
    look: { ...PLAIN, sign: 0, skin: skin(0xd6cfc6, 0x3a3f42, hex(0xefebe4)), upper: 'steel', shop: 'modern', shopFrame: BLACK, canopy: true, balconies: 0, fascia: hex(0x6a5434), street: { colour: weathered(hex(0x6a3020)) } },
  },
  { // Blue-grey, with white piers and a heavy cornice, beside it.
    at: [100, -133], height: 23, storeys: 5, kind: 'deco', pilasters: true, broad: 0.22, eaves: hex(0xe6e4de),
    look: { ...PLAIN, sign: 1, skin: skin(0x93a6ad, 0xf3efe6), upper: 'casement', shop: 'modern', shopFrame: hex(0x5a5c5c), canopy: true, balconies: 0, street: { colour: hex(0xd6cfbe) } },
  },
  { // White, with dark-edged piers and a dark blue canopy hung on struts.
    at: [91, -123], height: 20, storeys: 4, kind: 'deco', pilasters: true, broad: 0.3,
    look: { ...PLAIN, sign: 3, skin: skin(0xd3cdbf, 0x3a3f58, hex(0xf0ede6)), upper: 'steel', shop: 'modern', shopFrame: hex(0x5a3f30), canopy: true, balconies: 0, street: { colour: weathered(hex(0xb58f70)) } },
  },
  { // White frame of deep window boxes with grey-green blinds.
    at: [133, -101], height: 31, storeys: 8, kind: 'office', bays: 5, crate: { colour: hex(0xe6e2d6), blinds: weathered(hex(0x5f7f80)) },
    look: { skin: skin(0xd9d4c6, 0x3a3f42, WHITE), upper: 'strip', shop: 'modern', shopFrame: BLACK, grand: false, canopy: true },
  },
  { // Grey block with the dark canopy, above Strand Street.
    at: [197, -238],
    look: { skin: skin(0x9a9c9e, 0x2a2622), upper: 'strip', shop: 'modern', shopFrame: BLACK, canopy: true, grand: true },
  },
  { // Narrow red-brick front with one curved gable, beside it.
    at: [192, -225], height: 11.6, storeys: 1, gables: 1,
    look: { ...PLAIN, skin: skin(0xa85a3c, 0x2f4a3c, hex(0xc07a55)), upper: 'arched', gable: 'curved', grand: true, balconies: 0, shopFrame: hex(0x5a2f22) },
  },
  { // Brick and white slab across the road.
    at: [226, -214],
    look: { skin: { ...skin(0xffffff, 0x3a3a3a, WHITE, LAYER.brick), colour: [1, 1, 1] }, upper: 'strip', shop: 'modern', canopy: true, grand: true },
  },
  { // Old YMCA, 44 Long Street, in the dark paint of 2018.
    at: [133, -164], height: 16.4, storeys: 3, pilasters: true, band: WHITE,
    look: { ...PLAIN, sign: 0, skin: skin(0x474b50, 0xf3efe6), grand: true, ironRoof: hex(0x9aa09e), shopFrame: hex(0x4a2018), porch: { board: hex(0x3d4145) } },
  },
  { // 38 Long Street: charcoal hotel with white balconies, and a glazed deck on dark pillars with white caps.
    at: [156, -200], height: 17.6, storeys: 4, wraps: true, onto: 'sash', juliets: [1, 2].map((storey) => ({ storey, at: [0, 1, 2, 3, 4, 5] })), pilasters: true,
    look: { ...PLAIN, sign: 7, skin: skin(0x4a4b52, 0xf3efe6), grand: true, iron: hex(0x45434a), ironRoof: hex(0x9a9c9c), shopFrame: hex(0x2f2827), porch: { rail: 'solid', pillars: WHITE, glazed: WHITE, board: hex(0x5b5c62) } },
  },
  { // 55 Long Street: blue-grey, with three arches through two floors.
    at: [176, -160], height: 15, storeys: 2, bays: 3, arches: true,
    look: { ...PLAIN, sign: 2, skin: skin(0x9fb0b4, 0xf0eee6), iron: hex(0xa9b4b6), porch: { open: true, rail: 'bars', pillars: weathered(hex(0xb9c3c4)), board: weathered(hex(0xb9c3c4)) } },
  },
  { // Pale blue front with dark blue bands, beside it.
    at: [164.4, -153], height: 15.6, storeys: 3, bays: 5, band: hex(0x35689c),
    look: { ...PLAIN, sign: 4, skin: skin(0xb4dbe6, 0x2f3a40, hex(0xc3e2ea)), iron: hex(0xa7cdd8), porch: { open: true, rail: 'none', columns: true, board: hex(0xb4d4dc) } },
  },
  { // Hout Street corner: shutters, a striped top floor and a red-roofed balcony.
    at: [154.8, -142.3], height: 17, storeys: 4, bays: 3, shutters: hex(0x4a2d26), stripes: hex(0xb08f7c),
    look: { ...PLAIN, sign: 0, skin: skin(0xecd2be, 0x3a2a24, hex(0xf0e2d4)), iron: hex(0xeee6da), ironRoof: weathered(hex(0x9c3a34)), shopFrame: hex(0x5a2a24), porch: { rail: 'solid', columns: true, board: weathered(hex(0x9a3530)) } },
  },
  { // Tall grey block of flats across Hout Street.
    at: [138, -120], height: 31, storeys: 8,
    look: { ...PLAIN, skin: skin(0xcfcbbf, 0x33383a, hex(0xddd9cd)), upper: 'casement', shop: 'modern', balconies: 0, canopy: true },
  },
  { // Cameraland corner, 68 Long Street.
    at: [84, -108], height: 13, storeys: 2, wraps: true, gables: 3, corner: 'lantern',
    look: { ...PLAIN, sign: 5, skin: skin(0x5f5953, 0x2a2622), grand: true, gable: 'pediment', iron: BLACK, porch: { open: true, board: hex(0x4a443d) } },
  },
  { // Winchester House, 72-74 Long Street.
    at: [65, -88], height: 13.4, storeys: 3, wraps: true, band: WHITE, dormers: hex(0x6d6258), corner: 'mansard',
    look: { ...PLAIN, sign: 1, skin: skin(0xa08c78, 0x3a2a20), grand: true, porch: { open: true, rail: 'bars' } },
  },
  { // Old YWCA, 78 Long Street: yellow, with bay windows and grey-green iron.
    at: [47, -80], height: 14.8, storeys: 3, pilasters: true, oriels: { at: [0.16, 0.84], wide: 3.4, from: 0, storeys: 2 },
    look: { ...PLAIN, sign: 6, skin: skin(0xffc23a, 0x4a2a20, hex(0xe8cf9c)), grand: true, balconies: 2, iron: hex(0x5f7f78), shopFrame: hex(0x4a241c), porch: { open: true, board: hex(0xd99a74) } },
  },
  { // Low red and grey front squeezed in beside it.
    at: [46, -66], height: 7.6, storeys: 1, crest: hex(0x8a8d90),
    look: { ...PLAIN, sign: 3, skin: skin(0x8f9296, 0x2a2622, hex(0xb9bbbd)), upper: 'casement', shop: 'modern', shopFrame: weathered(hex(0xc4262c)), balconies: 0 },
  },
  { // 56 Shortmarket Street, down to the corner: red brick with white-framed windows over a pale first floor.
    at: [116, -90], height: 32, storeys: 9, kind: 'office', bays: 10, mezzanine: hex(0xd8d2c4), eaves: hex(0x5a4a44),
    look: { skin: { ...skin(0xffffff, 0x2f3438, hex(0xe2dccd), LAYER.brick), colour: [1, 0.86, 0.84] }, upper: 'casement', shop: 'modern', shopFrame: weathered(hex(0xa82c2c)), canopy: true, grand: false, street: { colour: weathered(hex(0xa82c2c)), layer: LAYER.stucco } },
  },
  { // Long terracotta block from the old Imperial Hotel to Longmarket Street.
    at: [71, -44], height: 21.5, storeys: 5, kind: 'deco', bays: 10, pilasters: true, broad: 0.3, mezzanine: weathered(hex(0xd9c3a4)), eaves: hex(0x7a5a50),
    look: { ...PLAIN, sign: 0, skin: skin(0xc98a6c, 0x3a3f42, hex(0xd6a27f)), upper: 'steel', shop: 'modern', shopFrame: hex(0x5a3226), balconies: 0, street: { colour: weathered(hex(0xd2b795)), plinth: weathered(hex(0x8a4a3a)) } },
  },
  // Longmarket to Wale Street, from Mapillary photographs of 2018 and 2019. First the north-west side.
  { // White 1930s block before the Longmarket Street corner, with a railed canopy.
    at: [41, -59], height: 12.6, storeys: 2, bays: 3, onto: 'casement',
    look: { ...PLAIN, sign: 3, skin: skin(0xd9dad8, 0xf3efe6, hex(0xe6e6e2)), upper: 'casement', shopFrame: hex(0x6a3f28), iron: hex(0x6f7274), porch: { open: true, hung: true, rail: 'bars', board: hex(0xcfd0cd) } },
  },
  { // Longmarket Street corner: peach and white plasterwork with a tower of bay windows.
    at: [21, -42], height: 12.6, storeys: 2, wraps: true, pilasters: true, band: WHITE, gables: 1, gableAt: 0.14, corner: 'dome',
    look: { ...PLAIN, sign: 6, skin: skin(0xf0b98c, 0x5a4a40), grand: true, gable: 'pediment', balconies: 0, shopFrame: hex(0x3f2a20), fascia: WHITE, street: { colour: weathered(hex(0xb09a78)), layer: LAYER.sandstone, trim: weathered(hex(0xb09a78)) } },
  },
  { // Dark grey front with a planted terrace under a black hood.
    at: [8, -32], height: 7.9, storeys: 1, onto: 'strip',
    look: { ...PLAIN, sign: 0, skin: skin(0x55565a, 0x2a2622, hex(0x55565a)), upper: 'strip', shop: 'modern', shopFrame: hex(0xc9b98f), iron: hex(0x8f9294), ironRoof: hex(0x2b2b2e), porch: { hung: true, rail: 'solid', board: hex(0x5d5e62) } },
  },
  { // 98 Long Street: turquoise, with black sashes and a yellow foot.
    at: [-4, -25], height: 8.2, storeys: 1, bays: 5, cornice: BLACK,
    look: { ...PLAIN, sign: 2, skin: skin(0x5fc3cf, 0x24211e, hex(0x5fc3cf)), balconies: 0, shopFrame: BLACK, street: { plinth: weathered(hex(0xe8a81c)) } },
  },
  { // Old bank, 102 Long Street: stone, with two columns and tiled eaves.
    at: [-15, -12], height: 9.4, storeys: 1, own: 'bank', onLong: true, eaves: hex(0x8a4a34), balustrade: true,
    look: { ...PLAIN, sign: 0, skin: skin(0xcbb999, 0x2f2a26, hex(0xd8ccb4)), closed: true, balconies: 0, iron: hex(0xc9c6bc), shopFrame: BLACK, fascia: weathered(hex(0xcbb999)), street: { colour: weathered(hex(0xb9a585)), plinth: weathered(hex(0x9a8a72)) } },
  },
  { // Red corner of Church Street, with white windows.
    at: [-27, 11], height: 11.6, storeys: 2, bays: 5, onLong: true, band: WHITE, juliets: [{ storey: 0, at: [0, 1, 2, 3, 4] }],
    look: { ...PLAIN, sign: 3, skin: skin(0xa8464a, 0xf3efe6), balconies: 0, iron: WHITE, shopFrame: WHITE, fascia: weathered(hex(0xa8464a)), street: { trim: weathered(hex(0xa8464a)), plinth: weathered(hex(0xa8464a)) } },
  },
  { // 110 Long Street: slim and white, four floors.
    at: [-33, 18], height: 14.7, storeys: 3, bays: 3, pilasters: true, juliets: [0, 1, 2].map((storey) => ({ storey, at: [1] })),
    look: { ...PLAIN, sign: 5, skin: skin(0xe9dfd0, 0xf6f3ea), upper: 'casement', grand: true, balconies: 0, iron: hex(0xc9c3b8), shopFrame: WHITE },
  },
  { // Tall charcoal warehouse with three fanlights.
    at: [-57, 10], height: 24.5, storeys: 5, kind: 'victorian', bays: 3, onLong: true, fanlights: true, paired: true, pilasters: true,
    look: { ...PLAIN, sign: 7, skin: skin(0x4b4f55, 0x9a9c9c, hex(0x5a5e64)), upper: 'steel', iron: hex(0xaeb1b0), shopFrame: BLACK, porch: { open: true, rail: 'none', columns: true, board: hex(0xb4b6b4) } },
  },
  { // Granite block at the Wale Street corner.
    at: [-61, 37], own: 'granite', look: {},
  },
  // The south-east side, seen only at a slant.
  { // Long cream office block over the Longmarket Street corner.
    at: [43, -13], height: 20.8, storeys: 5, kind: 'office',
    look: { skin: skin(0xd8c9a8, 0xc9c6bc, WHITE, LAYER.concrete), upper: 'strip', shop: 'modern', shopFrame: hex(0x1f6a70), canopy: true, grand: false },
  },
  { // Bright green, with white iron lace.
    at: [34, 7], height: 10, storeys: 1, gables: 1,
    look: { ...PLAIN, sign: 4, skin: skin(0x55b84e, 0x2f4a3c), gable: 'pediment', grand: true, iron: hex(0xeceee4), shopFrame: hex(0x2a3a2c), porch: { open: true, brackets: true, board: hex(0x4f7a4a) } },
  },
  { // White, with a glazed timber balcony on round columns.
    at: [15, 13], height: 11, storeys: 2, onto: 'sash',
    look: { ...PLAIN, sign: 1, skin: skin(0xe4e4e2, 0x5a3a28), grand: true, iron: WHITE, ironRoof: hex(0x7a4238), shopFrame: BLACK, porch: { rail: 'solid', columns: true, glazed: hex(0x7a3a22), board: hex(0xe9e8e3) } },
  },
  { // Church Street corner: sage and white, gabled, with a bowed window on the corner.
    at: [-3, 31], height: 9.4, storeys: 1, wraps: true, bays: 3, pilasters: true, gables: 1, corner: 'bow',
    look: { ...PLAIN, sign: 3, skin: skin(0x9a9c84, 0xf3efe6), gable: 'curved', grand: true, balconies: 0, canopy: false, shopFrame: BLACK, street: { colour: hex(0x2f2c2a), trim: hex(0x3a3634) } },
  },
  { // Slate blue, with two gabled windows behind white balusters.
    at: [-6, 39], height: 8.6, storeys: 1, bays: 2, onto: 'sash', balustrade: true, dormers: SLATE,
    look: { ...PLAIN, sign: 6, skin: skin(0x5d6877, 0xf3efe6), grand: true, shopFrame: BLACK, porch: { open: true, rail: 'none', brackets: true, board: WHITE } },
  },
  { // Long office block with painted fins, down to Wale Street.
    at: [-20, 59], height: 27, storeys: 8, kind: 'office', bays: 18, mezzanine: weathered(hex(0x8a6a58)), fins: { after: 3, panels: weathered(hex(0xe02a4e)), colours: [0x55585a, 0x55585a, 0x55585a, 0xe02a4e, 0xc9cfc2, 0xc9cfc2, 0xc9cfc2, 0x8f9492, 0x55585a, 0x55585a, 0xe02a4e, 0x8f9492, 0xc9cfc2, 0xc9cfc2, 0xc9cfc2, 0xc9cfc2].map((c) => weathered(hex(c))) },
    look: { skin: skin(0xb4b7b6, 0x3a3f42, hex(0x9a9d9c), LAYER.concrete), upper: 'strip', shop: 'modern', shopFrame: hex(0x33261f), canopy: true, grand: true },
  },
  // Wale Street to the top, first the north-west side.
  { // Wale Street corner: charcoal, with a white slatted canopy over its deck and thick white columns.
    at: [-89, 83], height: 8.4, storeys: 1, wraps: true, onto: 'strip', cornice: WHITE,
    look: { ...PLAIN, sign: 2, skin: skin(0x4a4c52, 0x2a2c30, hex(0x5a5c62)), upper: 'strip', shop: 'modern', shopFrame: BLACK, iron: WHITE, ironRoof: WHITE, porch: { rail: 'bars', columns: true, board: hex(0x54565c) } },
  },
  { // Peach and white 1930s front with stepped piers.
    at: [-99, 91], height: 13, storeys: 2, bays: 5, kind: 'deco', pilasters: true, broad: 0.26, gables: 1,
    look: { ...PLAIN, sign: 4, skin: skin(0xe4b598, 0x3a3a3a, hex(0xe9d9cc)), upper: 'steel', shop: 'modern', shopFrame: BLACK, canopy: true, balconies: 0, gable: 'stepped' },
  },
  { // Leeuwen Street corner: brick offices over a concrete foot.
    at: [-191, 190], height: 24.5, storeys: 6, kind: 'office', bays: 5, mezzanine: weathered(hex(0xb5a88e)), onLong: true,
    look: { skin: { ...skin(0xffffff, 0x2f3336, hex(0xc4b89e), LAYER.brick), colour: [1, 1, 1] }, upper: 'strip', shop: 'modern', shopFrame: hex(0x3a3733), grand: false, canopy: true, street: { colour: weathered(hex(0xb5a88e)), layer: LAYER.concrete } },
  },
  { // Charcoal, with three floors of open balconies.
    at: [-203, 201], height: 15.4, storeys: 3, onto: 'strip',
    look: { ...PLAIN, sign: 6, skin: skin(0x46484c, 0x24262a, hex(0x54565a)), upper: 'strip', shop: 'modern', shopFrame: BLACK, balconies: 3, iron: hex(0x3c3e42), ironRoof: hex(0x4a4c50), porch: { rail: 'bars', board: hex(0x4a4c50) } },
  },
  { // Its darker neighbour, with bands of windows and a red-roofed deck.
    at: [-220, 208], height: 13.6, storeys: 3, onto: 'strip',
    look: { ...PLAIN, sign: 3, skin: skin(0x5a5c60, 0x2a2c30, hex(0x6a6c70)), upper: 'strip', shop: 'modern', shopFrame: BLACK, iron: hex(0x3c3e42), ironRoof: weathered(hex(0xa02c2c)), porch: { rail: 'solid', board: hex(0x3f4145) } },
  },
  { // White balcony on bright red posts.
    at: [-261, 270], height: 8.6, storeys: 1,
    look: { ...PLAIN, sign: 5, skin: skin(0xc4c4c0, 0x2a2622), iron: weathered(hex(0xb81f28)), ironRoof: hex(0x8a8d90), shopFrame: BLACK, porch: { rail: 'bars', brackets: true, board: WHITE } },
  },
  { // Grey balconies on round pillars down to Bloem Street, with a glass-walled block standing behind.
    at: [-282, 232], height: 8.8, storeys: 1, kind: 'victorian', onLong: true, onto: 'strip', wraps: true,
    look: { ...PLAIN, sign: 1, skin: skin(0x8f8d85, 0x2f3336, hex(0xa3a198)), upper: 'strip', shop: 'modern', shopFrame: BLACK, iron: hex(0xa39f92), ironRoof: hex(0x7a7a76), porch: { rail: 'solid', columns: true, board: hex(0x9a978c) } },
  },
  { // Olive and white, with tall piers.
    at: [-321, 314], height: 14.4, storeys: 3, kind: 'deco', pilasters: true, broad: 0.3,
    look: { ...PLAIN, sign: 6, skin: skin(0x9c946c, 0x3a3a34, hex(0xe6e4da)), upper: 'casement', shop: 'modern', shopFrame: hex(0x3a3430), canopy: true, balconies: 0 },
  },
  { // Narrow and white, over an old carved shopfront.
    at: [-315, 331], height: 14.2, storeys: 3, bays: 3,
    look: { ...PLAIN, sign: 7, skin: skin(0xdad8d2, 0x3a3f42, hex(0xe6e4de)), upper: 'casement', shopFrame: hex(0x5a2a30), fascia: weathered(hex(0x9a8478)), balconies: 0, street: { trim: weathered(hex(0xb09a8c)), colour: weathered(hex(0x8a7468)) } },
  },
  { // Plain grey, with a thin white canopy.
    at: [-324, 343], height: 9.4, storeys: 1, bays: 6, cornice: hex(0x9a988f), kind: 'deco',
    look: { ...PLAIN, sign: 3, skin: skin(0x918e84, 0x3a3a38, hex(0x9f9c92)), upper: 'casement', shop: 'modern', shopFrame: hex(0x5a2420), canopy: true, fascia: WHITE, balconies: 0 },
  },
  { // Buiten Street corner: charcoal, with two decks on white columns.
    at: [-336, 353], height: 11.4, storeys: 2, wraps: true,
    look: { ...PLAIN, sign: 0, skin: skin(0x4c4e56, 0x24262a, hex(0x5e6068)), balconies: 1, iron: WHITE, ironRoof: hex(0x4a4c54), shopFrame: BLACK, porch: { rail: 'solid', columns: true, board: hex(0x50525a) } },
  },
  { // Charcoal hotel on the other corner, with stone balusters and a cream top floor set in its roof.
    at: [-352, 370], height: 11.6, storeys: 2, wraps: true, balustrade: true,
    look: { ...PLAIN, sign: 7, skin: skin(0xd6c9b0, 0xf3efe6, hex(0xe0d6c2)), iron: hex(0xcfc4ae), ironRoof: hex(0x8a8d90), shopFrame: hex(0x5a2018), porch: { rail: 'bars', columns: true, board: hex(0x5b5d62) }, street: { colour: weathered(hex(0x55575c)) } },
  },
  { // Low bar with a deep lean-to roof and a round gable, before Orphan Lane.
    at: [-362, 385], height: 5.4, storeys: 1, gables: 1,
    look: { ...PLAIN, sign: 4, skin: skin(0xc4806a, 0x2a2622), upper: 'casement', gable: 'curved', balconies: 0, canopy: true, shopFrame: hex(0x3a1c18), street: { colour: hex(0x3a2622) } },
  },
  { // Cream wall with small barred windows, behind the trees.
    at: [-399, 385], height: 8.4, storeys: 1, kind: 'civic',
    look: { ...PLAIN, skin: skin(0xd9c69c, 0x3a3f42, hex(0xe3d6b6)), upper: 'casement', closed: true, balconies: 0 },
  },
  // The south-east side.
  { // Concrete offices on slim pillars, with white steel tubes leaning across the front.
    at: [-41, 153], height: 32, storeys: 8, kind: 'office', onLong: true, lattice: WHITE, arcade: { every: 5.7, thick: 0.6, colour: weathered(hex(0xa8a396)), slab: 1.5 },
    look: { skin: skin(0xa8a396, 0x2f3336, hex(0xb8b3a6), LAYER.concrete), upper: 'strip', shop: 'modern', shopFrame: BLACK, grand: false, canopy: false },
  },
  { // Dorp Street corner: pale panels, with a dark slanted hood beside every window.
    at: [-105, 179], height: 22.4, storeys: 5, kind: 'office', hoods: hex(0x4a4d50), onLong: true,
    look: { skin: skin(0xc6c6c4, 0x2f3336, hex(0xb0b0ae), LAYER.stucco), upper: 'strip', shop: 'modern', shopFrame: BLACK, grand: false, canopy: true, street: { colour: hex(0x46484a) } },
  },
  { // Long white lace veranda, with a pair of gables over its far end.
    at: [-140, 182], height: 9.4, storeys: 1, gables: 4,
    look: { ...PLAIN, sign: 2, skin: skin(0xa8aab0, 0x3a2a24), gable: 'pediment', grand: true, ironRoof: hex(0x9a9c9c), shopFrame: hex(0x4a1c18), porch: { board: WHITE } },
  },
  { // Brown brick corner of Leeuwen Street, three plain floors under a tiled roof.
    at: [-156, 221], height: 11.2, storeys: 2, kind: 'deco', bays: 3, eaves: hex(0x7a4a38),
    look: { ...PLAIN, sign: 0, skin: { ...skin(0xffffff, 0xe6e0d2, hex(0x8a6a5a), LAYER.brick), colour: [0.62, 0.5, 0.48] }, upper: 'casement', shop: 'modern', shopFrame: BLACK, balconies: 0 },
  },
  { // Plain white front with two wide windows, over a dark green iron awning.
    at: [-222, 270], height: 9.2, storeys: 1, bays: 3,
    look: { ...PLAIN, sign: 6, skin: skin(0xdcdcda, 0x35503f, hex(0xe4e4e2)), upper: 'steel', shop: 'modern', shopFrame: BLACK, iron: hex(0x2f4a3c), ironRoof: hex(0x2f4a3c), balconies: 0, canopy: true, fascia: hex(0x2f4a3c) },
  },
  { // Cream block of five floors with stone corners, over a balustraded deck.
    at: [-210, 296], height: 20, storeys: 5, bays: 4, gables: 1, onto: 'arched',
    look: { ...PLAIN, sign: 0, skin: skin(0xd6cdb4, 0x4a4e50, hex(0xc4baa0)), upper: 'casement', gable: 'pediment', grand: true, iron: hex(0xb8b09a), shopFrame: BLACK, porch: { open: true, rail: 'solid', pillars: hex(0xb8b09a), board: hex(0xcfc6ae) } },
  },
  { // Bloem Street to Green Street: eight ribbed floors with brown panels and round heads, over a scalloped canopy.
    at: [-281, 339], height: 29, storeys: 7, kind: 'office', ribbed: weathered(hex(0x5a3f38)), bays: 14,
    look: { skin: skin(0xc9bea4, 0xe6e4da, hex(0xd6ccb4), LAYER.concrete), upper: 'strip', shop: 'modern', shopFrame: hex(0x3a2f2a), grand: false, canopy: false, street: { colour: hex(0x4a3f3a) } },
  },
  { // Green Street corner: black and white, with a glazed deck on brick pillars.
    at: [-306, 361], height: 8.4, storeys: 1, wraps: true, onto: 'sash', balustrade: true,
    look: { ...PLAIN, sign: 5, skin: skin(0x3a3a3c, 0xf3efe6), grand: true, iron: weathered(hex(0x8a4a38)), ironRoof: hex(0x55585c), shopFrame: BLACK, porch: { rail: 'solid', pillars: WHITE, glazed: WHITE, board: hex(0x35373a) } },
  },
  { // Charcoal, with white window hoods, white corner stones and a double pediment.
    at: [-336, 397], height: 8.4, storeys: 1, bays: 7, gables: 2, juliets: [{ storey: 0, at: [0, 2, 4, 6] }],
    look: { ...PLAIN, sign: 3, skin: skin(0x4c4e58, 0x4a2a20), gable: 'pediment', grand: true, balconies: 0, iron: BLACK, shopFrame: hex(0x3a2420) },
  },
  { // 134-136 Long Street, 1903.
    at: [-107, 101], height: 11, storeys: 2, gables: 1, dormers: SLATE,
    look: { ...PLAIN, sign: 6, skin: skin(0xe6d9b4, 0xf3efe6), gable: 'curved', iron: hex(0xe9e2cc), porch: { open: true, rail: 'bars', board: hex(0xe6dcc0) } },
  },
  { // 138 Long Street, next to the mosque: stone colour, with a solid balcony on round columns.
    at: [-122, 98], height: 10.2, storeys: 1,
    look: { ...PLAIN, sign: 0, skin: skin(0xc9bda9, 0x9a4f24, hex(0xd9d0c0)), upper: 'casement', shopFrame: BLACK, iron: hex(0xd3c9b8), porch: { open: true, rail: 'solid', columns: true, board: hex(0xcfc4b2) } },
  },
  { // Tyne Buildings, 140 Long Street.
    at: [-145, 142], height: 9.6, storeys: 1, wraps: true, gables: 1,
    look: { ...PLAIN, sign: 5, skin: skin(0x5a635f, 0x4a2a20), grand: true, gable: 'board', iron: hex(0x66706b), porch: { open: true, rail: 'solid', columns: true } },
  },
  { // 142 Long Street, 1898.
    at: [-154, 154], height: 12.2, storeys: 2, band: WHITE, gables: 1,
    look: { ...PLAIN, sign: 1, skin: skin(0xa9b0b8, 0xf3efe6), gable: 'stepped', iron: hex(0xdedfdd), porch: { open: true, rail: 'bars', columns: true, board: WHITE } },
  },
  { // Wiener Building, corner of Leeuwen Street.
    at: [-166, 170], height: 12.2, storeys: 2, wraps: true, pilasters: true, band: WHITE, dormers: hex(0xa8382a), corner: 'dome',
    look: { ...PLAIN, sign: 4, skin: skin(0x8a544f, 0xf3efe6), iron: hex(0x7a4a45), porch: { open: true, rail: 'none', columns: true, board: hex(0x7a4a45) } },
  },
  { // Flat-fronted blue and white block beside 197.
    at: [-184, 228], height: 13, storeys: 3,
    look: { ...PLAIN, sign: 3, skin: skin(0x5f8fb4, 0xf3efe6), upper: 'strip', shop: 'modern', balconies: 0, canopy: true },
  },
  { // 197 Long Street, 1895.
    at: [-193, 236], height: 8.6, storeys: 1, balustrade: true,
    look: { ...PLAIN, sign: 2, skin: skin(0x7a2a26, 0xf3efe6), gable: 'pediment', porch: { columns: true, board: hex(0x8a2f2a) }, ironRoof: hex(0x9aa09e) },
  },
  { // 199 Long Street: blue-grey, with a double veranda of white lace. Clarke's Bookshop has its small tiles and wide windows downstairs.
    at: [-205, 251], height: 9.4, storeys: 1, gables: 1,
    look: { ...PLAIN, sign: 1, skin: skin(0x7d8a9b, 0x3a3f45), upper: 'arched', shop: 'modern', shopFrame: hex(0x4a4d4c), tiled: true, gable: 'curved', grand: true, ironRoof: hex(0x8f9aa6), porch: { columns: true, board: WHITE, brackets: true } },
  },
  { // Tall cream block above the Pepper Street corner, with a deep white canopy.
    at: [-223, 227], height: 20, storeys: 5, kind: 'deco',
    look: { ...PLAIN, sign: 0, skin: skin(0xe4dcc8, 0x3a3f42), upper: 'casement', shop: 'modern', shopFrame: BLACK, canopy: true, balconies: 0, street: { colour: weathered(hex(0xcfb894)), layer: LAYER.sandstone, plinth: hex(0x7d8083) } },
  },
  { // Corner of Pepper Street, 178 Long Street: white over a rust-brown shopfront, under a red cornice. Its murals are left out.
    at: [-247, 252], height: 9, storeys: 1, wraps: true, cornice: weathered(hex(0xa8442e)), crest: weathered(hex(0xa8442e)), band: weathered(hex(0xb4402c)),
    look: { ...PLAIN, sign: 0, skin: skin(0xeee6dc, 0x6d3a22, weathered(hex(0xd9705e))), upper: 'arched', shopFrame: hex(0x5a2418), fascia: weathered(hex(0xb4623a)), balconies: 0, street: { colour: weathered(hex(0xb4623a)), trim: weathered(hex(0xb4623a)), plinth: weathered(hex(0x7a3020)) } },
  },
  { // Long Street Backpackers, 209 Long Street.
    at: [-207, 262], height: 12, storeys: 2,
    look: { ...PLAIN, skin: { ...skin(0xffffff, 0x2a2622, hex(0xc9b9a4), LAYER.brick), colour: [1, 1, 1] }, balconies: 2, sign: 7, iron: BLACK, porch: { rail: 'solid', board: ORANGE }, ironRoof: hex(0x6a5038) },
  },
  { // The long yellow bar at 223 Long Street.
    at: [-242, 292], gables: 1, crest: YELLOW,
    look: { ...PLAIN, skin: skin(0x4a4642, 0x2a2622, hex(0xf7d560)), gable: 'board', sign: 3, iron: YELLOW, porch: { rail: 'bars', board: YELLOW }, ironRoof: hex(0x8a9090) },
  },
  { // Black and white corner next to it.
    at: [-262, 312], height: 8.4, storeys: 1, dormers: SLATE,
    look: { ...PLAIN, sign: 5, skin: skin(0x5e5c57, 0xf3efe6), ironRoof: hex(0x5b5f60) },
  },
  { // Blue Lodge, 206-208 Long Street: placed by its photographs' map tags and the hostel's address at the Bloem Street corner.
    at: [-296, 310], wraps: true, band: hex(0xd9a441), dormers: SLATE, corner: 'spire',
    look: { ...PLAIN, skin: skin(0x5b8fb8, 0xf3efe6), shopFrame: hex(0xd9692a), balconies: 2, sign: 2, ironRoof: hex(0x9fb4bf) },
  },
  { // Carnival Court, 259 Long Street.
    at: [-315, 375], height: 12.4, storeys: 2, gables: 3,
    look: { ...PLAIN, sign: 4, skin: skin(0xefe3c4, 0x3a2a20), gable: 'curved', grand: true, balconies: 2, iron: BLACK, shopFrame: BLACK, porch: { open: true }, ironRoof: hex(0x5b5f60) },
  },
  { // Three bars in a row by Orphan Lane: blue posts, then orange, then white.
    at: [-350, 402], height: 7.6, storeys: 1,
    look: { ...PLAIN, sign: 4, skin: skin(0xe8e2d2, 0x3a2a20), iron: hex(0x3f5f8c), porch: { rail: 'bars', board: hex(0xd9a441) }, ironRoof: hex(0xdedfdd) },
  },
  {
    at: [-357, 410], height: 7.6, storeys: 1,
    look: { ...PLAIN, sign: 0, skin: skin(0xe07a26, 0x3a2a20), iron: hex(0xd98a35), porch: { rail: 'bars' }, ironRoof: hex(0x6b7378) },
  },
  { // Dark grey deck on white columns, with a white window box at its near end.
    at: [-364, 417], height: 7.8, storeys: 1,
    look: { ...PLAIN, sign: 4, skin: skin(0xb9b4a8, 0x3a2a20), iron: WHITE, ironRoof: hex(0x55585c), porch: { rail: 'solid', columns: true, board: hex(0x5a5c60) } },
  },
  { // White balcony front with thin red posts.
    at: [-363, 433], height: 7.8, storeys: 1,
    look: { ...PLAIN, sign: 2, skin: skin(0x8a8f92, 0xf3efe6), iron: weathered(hex(0xa84a40)), ironRoof: hex(0x9aa09e), porch: { rail: 'solid', columns: false, board: WHITE } },
  },
  { // Grey and white, with one wide curly gable over square columns.
    at: [-376, 435], height: 7.2, storeys: 1, gables: 1,
    look: { ...PLAIN, sign: 5, skin: skin(0xc4c6cc, 0x3a3f45), upper: 'casement', gable: 'curved', grand: true, balconies: 1, iron: hex(0xdcdde0), shopFrame: hex(0x2f3338), porch: { open: true, rail: 'solid', pillars: WHITE, board: hex(0xd6d8dc) } },
  },
  { // Cream villas round a courtyard, with tiled eaves and round-headed openings.
    at: [-379, 474], height: 12.6, storeys: 3, eaves: hex(0x5a4438), juliets: [{ storey: 1, at: [0, 1] }],
    look: { ...PLAIN, skin: skin(0xe3d6b4, 0xf3efe6), upper: 'casement', closed: true, balconies: 0, iron: WHITE },
  },
  { // Hotel with the clock, once Shell House, along the north-west side of Greenmarket Square.
    at: [96, -42], height: 31, storeys: 8, band: hex(0x9db3b5), crown: 'clock',
    look: { ...PLAIN, skin: skin(0xe6e6e1, 0x55636a, hex(0x9db3b5)), shop: 'modern', balconies: 0 },
  },
  { // Grey balconied block on Shortmarket Street.
    at: [128, -73], height: 28, storeys: 7, band: WHITE,
    look: { ...PLAIN, skin: skin(0xb9bab4, 0x3a3f42), upper: 'casement', shop: 'modern', balconies: 0 },
  },
  { // Namaqua House, in salmon pink.
    at: [148, -60], height: 33, storeys: 9, pilasters: true,
    look: { ...PLAIN, skin: skin(0xeab79c, 0x4a4a4a, weathered(hex(0xf2d0b8))), upper: 'casement', shop: 'modern', balconies: 0 },
  },
  { // Low yellow corner across Burg Street from it.
    at: [172, -32],
    look: { ...PLAIN, skin: skin(0xf0d66e, 0x3a2a20), shop: 'modern', balconies: 0 },
  },
  { // Market House: stone fins and balconies, 1930s.
    at: [178, 20], height: 30, storeys: 8, pilasters: true,
    look: { ...PLAIN, skin: skin(0xd2bf94, 0x3a3a34, hex(0xdccba3), LAYER.sandstone), upper: 'steel', shop: 'modern', grand: true, balconies: 0 },
  },
  { // White block with the small dome, next to Market House.
    at: [151, 29], height: 29, storeys: 7, crown: 'dome',
    look: { ...PLAIN, skin: skin(0xf2f2ee, 0x5a6468, WHITE), shop: 'modern', balconies: 0 },
  },
  { // White and brown block with wide tiled eaves, behind the Old Town House.
    at: [122, 46], height: 20, storeys: 5, eaves: hex(0x7a4a38), pilasters: true,
    look: { ...PLAIN, skin: skin(0xe9e4d8, 0x2a2622, hex(0x6a5348)), shop: 'modern', balconies: 0 },
  },
  {
    at: [115, 78], height: 21, storeys: 5, eaves: hex(0x7a4a38), pilasters: true,
    look: { ...PLAIN, shopFrame: hex(0x3a2420), skin: skin(0xe9e4d8, 0x2a2622, hex(0x6a5348)), shop: 'modern', balconies: 0, grand: true },
  },
  // Adderley Street's row of narrow old fronts, from the sea end up.
  { // The Adderley, 1897: ochre and white plasterwork, with a dome on the corner.
    at: [239.5, 147.2], height: 21.5, storeys: 5, kind: 'victorian', pilasters: true, band: WHITE, turret: hex(0x8d9396), gables: 1,
    look: { ...PLAIN, skin: skin(0xe2a94c, 0x6a3a28), grand: true, gable: 'curved', shop: 'modern', canopy: true, balconies: 0 },
  },
  { // Slim green-glass front in a white frame.
    at: [232.6, 154.9], storeys: 4, kind: 'office',
    look: { skin: skin(0xf1f1ee, 0x1f3a3c), upper: 'strip', shop: 'modern', canopy: true, grand: false },
  },
  { // 25 Adderley Street, 1903: glazed sandstone tiles and a tall curved gable.
    at: [227.6, 160.5], height: 14.6, storeys: 3, kind: 'victorian', gables: 1, pilasters: true,
    look: { ...PLAIN, sign: 3, skin: skin(0xd9a860, 0x2f2a26, hex(0xc4934e), LAYER.sandstone), upper: 'arched', gable: 'curved', grand: true, iron: hex(0x5a4438), balconies: 2, porch: { rail: 'bars', open: true, columns: true, board: hex(0xc09255) } },
  },
  { // Dark glass bands with a pyramid roof.
    at: [222.4, 166.3], storeys: 4, kind: 'office', pyramid: hex(0x35505f),
    look: { skin: skin(0x4a5258, 0x202428), upper: 'strip', shop: 'modern', canopy: true, grand: false },
  },
  { // White gabled front with red umbrellas on its balcony.
    at: [217.3, 172], height: 14.8, storeys: 3, kind: 'victorian', gables: 1, pilasters: true,
    look: { ...PLAIN, sign: 1, skin: skin(0xf4f3ee, 0x3a3a3a), upper: 'arched', gable: 'curved', grand: true, balconies: 1, porch: { rail: 'bars', open: true, columns: true, board: WHITE } },
  },
  { // Grey 1930s hotel block with a deep pink board across its front.
    at: [209.9, 180.2], storeys: 7, kind: 'deco',
    look: { ...PLAIN, sign: 7, skin: skin(0xaeaca6, 0x3a3f42, hex(0xb9b7b1), LAYER.concrete), upper: 'casement', shop: 'modern', shopFrame: hex(0x8c1f4a), canopy: true, balconies: 0 },
  },
  { // Brick and render, with a tiled balcony wall.
    at: [203.1, 187.9], storeys: 6, kind: 'deco',
    look: { ...PLAIN, skin: { ...skin(0xffffff, 0x6a3a28, WHITE, LAYER.brick), colour: [1, 1, 1] }, upper: 'casement', shop: 'modern', canopy: true, balconies: 0 },
  },
  { // The hotel tower behind them.
    at: [262, 190],
    look: { skin: skin(0xcac4b6, 0x4a5258, WHITE, LAYER.concrete), upper: 'strip', shop: 'lobby', grand: true, canopy: true },
  },
  { // Pale stone-clad slab beside Trafalgar Place, its windows in tall slots.
    at: [360, 40],
    look: { skin: skin(0xdcd7cb, 0x3a3f42), upper: 'strip', shop: 'lobby', grand: true, canopy: true },
  },
  { // Golden Acre: ribbed brown concrete.
    at: [440, -10],
    look: { skin: skin(0xa08c74, 0x3a2f28, WHITE, LAYER.concrete), upper: 'strip', shop: 'modern', grand: true, canopy: true },
  },
  { // Cape Town Station: long and low, in pale concrete.
    at: [607, -142],
    look: { skin: skin(0xd5cfc2, 0x3a3f42, WHITE, LAYER.concrete), upper: 'strip', shop: 'modern', canopy: true, grand: true },
  },
  { // Shopping arcade in polished brown granite, between the Mall and Burg Street. Placed by its street number.
    at: [215, -10], storeys: 6,
    look: { skin: skin(0xa06a58, 0xe9e6dd, WHITE, LAYER.concrete), upper: 'strip', shop: 'modern', grand: true, canopy: true },
  },
  { // 107 St George's Mall: pale granite with a carved door. Placed by its street number.
    at: [165, 100], storeys: 7, kind: 'deco', pilasters: true,
    look: { ...PLAIN, skin: skin(0xd6c7a6, 0x2f2a26, hex(0xcbbd9d), LAYER.sandstone), upper: 'steel', shop: 'modern', grand: true, balconies: 0 },
  },
  { // Grey granite with round-arched windows and an iron balcony, by the piece of the Berlin Wall.
    at: [97, 180], storeys: 3, kind: 'victorian',
    look: { ...PLAIN, sign: 6, skin: skin(0xa7a49b, 0x3a241c, hex(0xb8b5ac), LAYER.sandstone), upper: 'arched', grand: true, iron: BLACK, balconies: 1, porch: { rail: 'bars', open: true } },
  },
]

export const portraitOf = (b: Pick<Building, 'ring'>) => PORTRAITS.find((p) => inside(p.at, b.ring))

const setBack = (e: Edge, by: number): Edge =>
  ({ ...e, a: [e.a[0] - e.out[0] * by, e.a[1] - e.out[1] * by], b: [e.b[0] - e.out[0] * by, e.b[1] - e.out[1] * by] })

/** Slate slope above one street front, with a white gabled window every few metres. */
export function dormerRoof(m: Mesher, e: Edge, y: number, look: Skin, slate: Rgb, detail: boolean, windows?: number) {
  const f = new Face(m, e), L = e.len, high = 3, deep = 2.4
  m.quad(f.at(0, y, -0.3), f.at(L, y, -0.3), f.at(L, y + high, -deep), f.at(0, y + high, -deep), slate, LAYER.slates)
  m.quad(f.at(L, y, -deep), f.at(0, y, -deep), f.at(0, y + high, -deep), f.at(L, y + high, -deep), slate, LAYER.slates)
  m.face(f.at(0, y, -deep), f.at(0, y, -0.3), f.at(0, y + high, -deep), look.colour, look.layer)
  m.face(f.at(L, y, -0.3), f.at(L, y, -deep), f.at(L, y + high, -deep), look.colour, look.layer)
  const n = windows ?? Math.max(1, Math.round(L / 3.6)), wide = 0.85, wall = 1.9, ridge = wall + 0.85
  const front = new Face(m, setBack(e, 0.55)), white: Skin = { ...look, colour: WHITE }
  for (let i = 0; i < n; i++) {
    const s = ((i + 0.5) * L) / n, l = s - wide, r = s + wide, back = -deep
    if (detail) windowBay(front, l, r, y + 0.1, y + wall, 'sash', white, i * 17, false)
    else front.panel(l, r, y + 0.1, y + wall, 0, WHITE, LAYER.sashRow, [0, 0, 1, 1])
    front.block(l, r, y + 0.1, y + wall, back, 0, WHITE, 'lr', LAYER.stucco)
    m.face(front.at(l - 0.12, y + wall, 0.02), front.at(r + 0.12, y + wall, 0.02), front.at(s, y + ridge, 0.02), WHITE, LAYER.stucco)
    const [L0, R0] = [l - 0.2, r + 0.2], eave = y + wall - 0.08, top = y + ridge + 0.03
    m.quad(front.at(L0, eave, back), front.at(L0, eave, 0.18), front.at(s, top, 0.18), front.at(s, top, back), slate, LAYER.slates)
    m.quad(front.at(R0, eave, 0.18), front.at(R0, eave, back), front.at(s, top, back), front.at(s, top, 0.18), slate, LAYER.slates)
  }
}

/** What crowns a cut-off corner: a tower with windows, a slate-clad peak, or an open lantern. */
export function cornerTower(m: Mesher, e: Edge, from: number, top: number, p: Portrait, look: Skin, detail: boolean) {
  const { storeys = 2, corner } = p, band = p.band ?? look.trim
  const radius = Math.min(2.3, e.len * 0.55), c: Pt = [(e.a[0] + e.b[0]) / 2 - e.out[0] * radius * 0.78, (e.a[1] + e.b[1]) / 2 - e.out[1] * radius * 0.78]
  // One flat side faces the corner. Clockwise from above, like every footprint.
  const turn = Math.atan2(e.out[1], e.out[0]) + Math.PI / 8
  const ring = Array.from({ length: 8 }, (_, i): Pt => [c[0] + Math.cos(turn + (i * Math.PI) / 4) * radius, c[1] + Math.sin(turn + (i * Math.PI) / 4) * radius])
  const roof = p.dormers ?? SLATE
  if (corner === 'mansard' || corner === 'lantern') {
    const at = (y: number): V3 => [c[0], y, c[1]]
    if (corner === 'mansard') {
      m.column(at(top), 2.5, 1.15, 6, roof, 8, true, LAYER.slates)
      m.column(at(top + 6), 0.04, 0.02, 1.6, shade(look.trim, 0.5), 6, false, LAYER.metal)
      return
    }
    const y = top + 0.75
    m.column(at(y), 1.15, 1.15, 0.9, look.trim, 8, true, LAYER.stucco)
    for (let i = 0; i < 8; i++) m.column([c[0] + Math.cos(turn + (i * Math.PI) / 4) * 0.85, y + 0.9, c[1] + Math.sin(turn + (i * Math.PI) / 4) * 0.85], 0.13, 0.11, 1.7, look.trim, 6, false, LAYER.stucco)
    m.column(at(y + 2.6), 1.25, 1.25, 0.35, look.trim, 8, true, LAYER.stucco)
    m.column(at(y + 2.95), 1, 0, 2.3, hex(0x8a7a66), 8, false, LAYER.slates)
    m.column(at(y + 5.2), 0.04, 0.02, 1.8, BLACK, 6, false, LAYER.metal)
    return
  }
  const high = (top - from) / storeys, crown = corner === 'bow' ? top + 0.9 : top + 3
  ring.forEach((_, i) => {
    const f = new Face(m, edgeOf(ring, i)), L = f.len
    const seen = f.e.out[0] * e.out[0] + f.e.out[1] * e.out[1] > 0.3
    for (let s = 0; s <= storeys; s++) {
      const y0 = from + s * high, y1 = s === storeys ? crown : y0 + high
      if (detail && (corner === 'bow' ? seen && s < storeys : seen || s === storeys)) windowBay(f, 0, L, y0, y1, 'sash', look, i * 7 + s * 11, false)
      else f.panel(0, L, y0, y1, 0, look.colour, look.layer)
      f.block(-0.03, L + 0.03, y0 - 0.12, y0 + 0.12, 0, 0.08, band, 'ftu', LAYER.stucco)
    }
    f.block(-0.08, L + 0.08, crown - 0.15, crown + 0.15, 0, 0.28, look.trim, 'ftu', LAYER.stucco)
  })
  const at = (y: number): V3 => [c[0], y, c[1]]
  if (corner === 'bow') return m.column(at(crown), radius, 0, 0.35, roof, 8, false, LAYER.slates)
  if (corner === 'dome') {
    // Quarter circle, in four rings.
    for (let k = 0; k < 4; k++) {
      const [a, b] = [(k * Math.PI) / 8, ((k + 1) * Math.PI) / 8], wide = radius + 0.2
      m.column(at(crown + 0.12 + Math.sin(a) * 1.5), Math.cos(a) * wide, Math.cos(b) * wide, (Math.sin(b) - Math.sin(a)) * 1.5, roof, 12, false, LAYER.slates)
    }
    m.column(at(crown + 1.6), 0.12, 0.03, 0.8, look.trim, 6, false, LAYER.stucco)
    return
  }
  m.column(at(crown + 0.12), radius + 0.35, 0, 4.2, SLATE, 8, false, LAYER.slates)
  m.column(at(crown + 4), 0.14, 0.14, 0.3, look.trim, 8, true, LAYER.gloss)
  m.column(at(crown + 4.3), 0.05, 0.02, 1.3, shade(look.trim, 0.6), 6, false, LAYER.metal)
}

/** A clock tower or a small dome over the middle of a front. */
export function crownOn(m: Mesher, e: Edge, top: number, crown: NonNullable<Portrait['crown']>, look: Skin) {
  const f = new Face(m, e), c = e.len / 2
  if (crown === 'dome') {
    f.block(c - 4, c + 4, top, top + 3.2, -5, 0.15, look.colour, 'fblrt', look.layer)
    const p = f.at(c, top + 3.2, -2.4)
    m.column(p, 2.3, 2.3, 0.7, look.trim, 12, true, LAYER.stucco)
    for (let k = 0; k < 4; k++) {
      const [a, b] = [(k * Math.PI) / 8, ((k + 1) * Math.PI) / 8]
      m.column([p[0], p[1] + 0.7 + Math.sin(a) * 2, p[2]], Math.cos(a) * 2.1, Math.cos(b) * 2.1, (Math.sin(b) - Math.sin(a)) * 2, look.trim, 14, false, LAYER.stucco)
    }
    m.column([p[0], p[1] + 2.6, p[2]], 0.09, 0.03, 3, look.trim, 6, false, LAYER.stucco)
    return
  }
  f.block(c - 4.2, c + 4.2, top, top + 6.4, -6, 0.5, look.colour, 'fblrt', look.layer)
  f.block(c - 3.5, c + 3.5, top + 6.4, top + 7.2, -5.4, 0.2, look.colour, 'fblrt', look.layer)
  // Twelve marks and two hands, straight on the wall, at ten past ten.
  const y = top + 3.7, bar = (turn: number, r0: number, r1: number, w: number) => {
    const [s, t] = [Math.sin(turn), Math.cos(turn)], at = (r: number, k: number) => f.at(c + s * r + t * k, y + t * r - s * k, 0.54)
    m.quad(at(r0, w), at(r0, -w), at(r1, -w), at(r1, w), BLACK, LAYER.metal)
    m.quad(at(r0, -w), at(r0, w), at(r1, w), at(r1, -w), BLACK, LAYER.metal)
  }
  for (let i = 0; i < 12; i++) bar((i * Math.PI) / 6, 1.7, 2.35, i % 3 ? 0.07 : 0.12)
  bar((305 * Math.PI) / 180, 0, 1.2, 0.1)
  bar((60 * Math.PI) / 180, 0, 1.75, 0.07)
}
