/** Clothes and furniture you can buy. Only names, prices and choices in here, so a server can check a purchase with the same list. */

import { GALLERIES, PRINT } from './nights'
import { HOMES } from './path'

export type ClothesSlot = 'top' | 'legs' | 'shoes' | 'hat'
export type RoomSlot = 'bed' | 'walls' | 'rug' | 'print' | 'plant' | 'lamp' | 'chair' | 'cooker' | 'lights' | 'music' | 'sofa' | 'dining' | 'shelf' | 'jungle' | 'scope'

/** How a piece of clothing is cut and coloured. Colours are 0xrrggbb; `print` holds the extra ones. */
export type Cut = { style: 'tee' | 'shirt' | 'jersey' | 'hoodie' | 'jacket' | 'long' | 'shorts' | 'skirt' | 'shoe' | 'none' | 'beanie' | 'bucket' | 'cap' | 'doek'; colour: number; print?: number[]; /** Without the pattern this cut usually has. */ plain?: boolean }
export type Garment = { id: string; kind: 'clothes'; slot: ClothesSlot; name: string; price: number; cut: Cut; /** Can't be bought: it comes with a finished page of the city book. */ prize?: boolean }
export type Piece = { id: string; kind: 'room'; slot: RoomSlot; name: string; price: number; /** Mood each morning you wake up to it. */ cosy: number; colour: number; /** What else it does. */ extra?: string; /** Only sold by a gallery on a First Thursday. */ gallery?: number; prize?: boolean; /** Only fits from this home up: 1 is the flat, 2 the top floor. */ floor?: number }
export type Thing = Garment | Piece

const wear = (id: string, slot: ClothesSlot, name: string, price: number, style: Cut['style'], colour: number, print?: number[]): Garment => ({ id, kind: 'clothes', slot, name, price, cut: { style, colour, print } })
const plain = (g: Garment): Garment => ({ ...g, cut: { ...g.cut, plain: true } })
const won = <T extends Thing>(t: T): T => ({ ...t, prize: true })
const piece = (id: string, slot: RoomSlot, name: string, price: number, cosy: number, colour: number, extra?: string): Piece => ({ id, kind: 'room', slot, name, price, cosy, colour, extra })

/** Prices are guesses until a Capetonian checks them. A price of 0 is what you arrive with. */
export const THINGS: Thing[] = [
  wear('tee', 'top', 'Mustard T-shirt', 0, 'tee', 0xd8a02c),
  wear('teeSea', 'top', 'Sea-green T-shirt', 0, 'tee', 0x3f8f86),
  wear('teePlum', 'top', 'Plum T-shirt', 0, 'tee', 0x7b3554),
  plain(wear('shirtBlue', 'top', 'Light blue shirt', 0, 'shirt', 0x9fb9d3)),
  wear('teeWhite', 'top', 'White T-shirt', 70, 'tee', 0xf0ede4),
  wear('jersey', 'top', 'Green and gold rugby jersey', 220, 'jersey', 0x14573a, [0xe0ab2e]),
  wear('wax', 'top', 'Wax-print shirt', 260, 'shirt', 0xc2521f, [0x1f3f73, 0xe9b53a]),
  wear('hoodie', 'top', 'Grey hoodie', 280, 'hoodie', 0x7f8388),
  wear('denim', 'top', 'Denim jacket', 340, 'jacket', 0x52657c, [0xf0ede4]),
  wear('jeans', 'legs', 'Blue jeans', 0, 'long', 0x2b3a55),
  wear('shortsSand', 'legs', 'Sand shorts', 0, 'shorts', 0xb9a27c),
  plain(wear('charcoal', 'legs', 'Charcoal trousers', 0, 'long', 0x3a3c42)),
  plain(wear('skirtBlack', 'legs', 'Black skirt', 0, 'skirt', 0x25262b)),
  wear('black', 'legs', 'Black jeans', 180, 'long', 0x1b1c20),
  wear('chinos', 'legs', 'Khaki chinos', 190, 'long', 0xa58a61),
  wear('shorts', 'legs', 'Navy shorts', 120, 'shorts', 0x25324f),
  wear('shwe', 'legs', 'Shweshwe skirt', 240, 'skirt', 0x223c7c, [0xe8ebf2]),
  wear('sneakers', 'shoes', 'White sneakers', 0, 'shoe', 0xe9e6de),
  wear('brown', 'shoes', 'Brown shoes', 0, 'shoe', 0x5b3a26),
  wear('red', 'shoes', 'Red canvas shoes', 130, 'shoe', 0xa8231f),
  wear('vellies', 'shoes', 'Vellies', 320, 'shoe', 0x9c6b3f),
  wear('none', 'hat', 'No hat', 0, 'none', 0),
  wear('beanie', 'hat', 'Orange beanie', 80, 'beanie', 0xd9642a),
  wear('cap', 'hat', 'Black cap', 110, 'cap', 0x1d1e22),
  wear('bucket', 'hat', 'Bucket hat', 120, 'bucket', 0xcfc3a4),
  wear('doek', 'hat', 'Red doek', 60, 'doek', 0xb5472e),

  piece('bedBlue', 'bed', 'Old mattress, blue blanket', 0, 0, 0x2f5f7a),
  piece('bedOchre', 'bed', 'Good mattress, ochre duvet', 650, 4, 0xc98a2e, 'A two-hour rest gives 40 energy, not 25'),
  piece('bedGreen', 'bed', 'Good mattress, green duvet', 650, 4, 0x4f6f56, 'A two-hour rest gives 40 energy, not 25'),
  piece('wallCream', 'walls', 'Landlord’s cream walls', 0, 0, 0xc9bfa8),
  piece('wallPink', 'walls', 'Bo-Kaap pink paint', 160, 2, 0xf2b3ad),
  piece('wallSea', 'walls', 'Sea green paint', 160, 2, 0x9fd0bf),
  piece('wallSun', 'walls', 'Sunny yellow paint', 160, 2, 0xf2d27a),
  piece('rugOld', 'rug', 'Worn red rug', 0, 0, 0x7a2e2b),
  piece('rugWoven', 'rug', 'Handwoven rug', 240, 2, 0xe3d9c3),
  piece('printOld', 'print', 'Postcard of the mountain', 0, 0, 0x8fb4c8),
  piece('printProtea', 'print', 'Protea painting', 180, 2, 0xe9dfc9),
  piece('plant', 'plant', 'Spekboom in a pot', 90, 1, 0x5d8a45),
  piece('lights', 'lights', 'Fairy lights', 110, 1, 0xffd58a),
  piece('lamp', 'lamp', 'Reading lamp', 190, 1, 0xf0dcb0),
  piece('chair', 'chair', 'Second-hand armchair', 420, 3, 0xb0673a),
  piece('music', 'music', 'Record player', 480, 3, 0x7a4a2c),
  piece('cooker', 'cooker', 'Two-plate cooker', 350, 1, 0xe6e4de, 'Cook cheap meals at home'),
  // These need more space than the first room has.
  { ...piece('sofa', 'sofa', 'Three-seater sofa, mustard', 1400, 3, 0xc9962f), floor: 1 },
  { ...piece('sofaTeal', 'sofa', 'Three-seater sofa, teal', 1400, 3, 0x2f7f7a), floor: 1 },
  { ...piece('dining', 'dining', 'Yellowwood table, four chairs', 1250, 3, 0xc08a4a), floor: 1 },
  { ...piece('shelf', 'shelf', 'Tall bookshelf, full', 760, 2, 0x6d4a30), floor: 1 },
  { ...piece('jungle', 'jungle', 'Delicious monster, very large', 380, 2, 0x2f6b3f), floor: 1 },
  { ...piece('scope', 'scope', 'Brass telescope', 2600, 4, 0xb08d4a), floor: 2 },
  // A page of the city book each.
  won(wear('jacketRust', 'top', 'Rust denim jacket', 0, 'jacket', 0xa85a34, [0xf0ede4])),
  won(wear('shirtNight', 'top', 'Midnight wax-print shirt', 0, 'shirt', 0x1a2450, [0xe9b53a, 0xc2521f])),
  won(wear('bucketSea', 'hat', 'Sea-blue bucket hat', 0, 'bucket', 0x2f7fa8)),
  won(piece('rugSea', 'rug', 'Handwoven rug, Atlantic blue', 0, 3, 0x9fc4d3)),
  ...GALLERIES.flatMap((g, gallery) => g.pictures.map((p): Piece => ({ ...piece(p.id, 'print', `“${p.name}”, a print`, PRINT, 3, 0xefe9dc), gallery }))),
]

const BY_ID = new Map(THINGS.map((t) => [t.id, t]))
export const thing = (id: string) => BY_ID.get(id)

export const TONES = [0x54361f, 0x744e36, 0x956f55, 0xbc957c]
export type Outfit = Record<ClothesSlot, string>
export type Shape = 'man' | 'woman'
/** Haircuts there are for each body, by the name of their shape in `people.json`. `none` is a shaved head. */
export const HAIR: Record<Shape, { id: string; name: string }[]> = {
  man: [{ id: 'fade', name: 'Short' }, { id: 'coils', name: 'Round' }, { id: 'locs', name: 'Locs' }, { id: 'short02', name: 'Straight' }, { id: 'none', name: 'Shaved' }],
  woman: [{ id: 'braids', name: 'Braids' }, { id: 'cornrows', name: 'Cornrows' }, { id: 'afro', name: 'Afro' }, { id: 'long01', name: 'Long' }, { id: 'fade', name: 'Short' }, { id: 'none', name: 'Shaved' }],
}
/** What each skin tone wore before hair could be chosen, so nobody's saved person changes. */
const USUAL: Record<Shape, string[]> = { man: ['fade', 'locs', 'coils', 'short02'], woman: ['cornrows', 'braids', 'afro', 'long01'] }
export type Self = { shape: Shape; skin: number; hair: string }
export const FIRST_OUTFIT: Outfit = { top: 'tee', legs: 'jeans', shoes: 'sneakers', hat: 'none' }
export const FIRST_SELF: Self = { shape: 'man', skin: 1, hair: 'locs' }
/** A person's whole look: their body and what they have on. */
export type Look = { self: Self; outfit: Outfit }
/** Outfits to begin in. Every piece is free, so the rest wait in the wardrobe. */
export const STARTERS: { name: string; outfit: Outfit }[] = [
  { name: 'Mustard T-shirt and jeans', outfit: FIRST_OUTFIT },
  { name: 'Sea-green T-shirt and shorts', outfit: { top: 'teeSea', legs: 'shortsSand', shoes: 'sneakers', hat: 'none' } },
  { name: 'Blue shirt and charcoal trousers', outfit: { top: 'shirtBlue', legs: 'charcoal', shoes: 'brown', hat: 'none' } },
  { name: 'Plum T-shirt and black skirt', outfit: { top: 'teePlum', legs: 'skirtBlack', shoes: 'sneakers', hat: 'none' } },
]
export const sameOutfit = (a: Outfit, b: Outfit) => (Object.keys(FIRST_OUTFIT) as ClothesSlot[]).every((slot) => a[slot] === b[slot])
/** Someone to start from, so no two new players look alike. */
export function anyLook(random = Math.random): Look {
  const any = <T>(list: T[]) => list[Math.floor(random() * list.length)], shape = any<Shape>(['man', 'woman'])
  // Skirts are there for everyone, but only suggested to women.
  return { self: { shape, skin: any([...TONES.keys()]), hair: any(HAIR[shape]).id }, outfit: any(shape === 'man' ? STARTERS.slice(0, 3) : STARTERS).outfit }
}
/** The same person with something changed. Each body has its own haircuts, so a cut the new one lacks becomes the usual one. */
export function changed(self: Self, to: Partial<Self>): Self {
  const next = { ...self, ...to }
  return HAIR[next.shape].some((h) => h.id === next.hair) ? next : { ...next, hair: USUAL[next.shape][next.skin] }
}
/** What stands in the room, by where it goes. A missing slot is empty. */
export type Decor = Partial<Record<RoomSlot, string>>
export const FIRST_DECOR: Decor = { bed: 'bedBlue', walls: 'wallCream', rug: 'rugOld', print: 'printOld' }

/** Everything the person's body is drawn from. */
export type Dressed = Record<ClothesSlot, Cut> & Self
export function dressed(outfit: Outfit, self: Self, trying?: string | null): Dressed {
  const cut = (slot: ClothesSlot) => { const t = thing(trying ?? ''), on = t?.slot === slot ? t : thing(outfit[slot]); return (on as Garment).cut }
  return { top: cut('top'), legs: cut('legs'), shoes: cut('shoes'), hat: cut('hat'), ...self }
}
export function furnished(decor: Decor, trying?: string | null): Decor {
  const t = thing(trying ?? '')
  return t?.kind === 'room' ? { ...decor, [t.slot]: t.id } : decor
}

/** Slots that can stand empty. The rest always have something in them. */
const OPTIONAL: RoomSlot[] = ['rug', 'print', 'plant', 'lamp', 'chair', 'cooker', 'lights', 'music', 'sofa', 'dining', 'shelf', 'jungle', 'scope']
export const canPutAway = (t: Thing) => t.kind === 'room' && OPTIONAL.includes(t.slot)

/** Mood a room gives you each morning, enough to notice but never needed. */
export const cosiness = (decor: Decor, home = 0) => HOMES[home].cosy + Math.min(14 + home * 5, Object.values(decor).reduce((sum, id) => { const p = thing(id) as Piece | undefined; return sum + (p && (p.floor ?? 0) <= home ? p.cosy : 0) }, 0))
/** New clothes cheer you up once, on the day you buy them. */
export const lift = (t: Thing) => (t.kind === 'clothes' ? Math.min(10, 3 + Math.round(t.price / 50)) : 4)

/** Drops anything a save names that this list doesn't, or that was never bought. */
export function tidy(owned: unknown, outfit: unknown, self: unknown, decor: unknown): { owned: string[]; outfit: Outfit; self: Self; decor: Decor } {
  const bag = [...new Set(Array.isArray(owned) ? owned.filter((id): id is string => typeof id === 'string' && !!(thing(id)?.price || thing(id)?.prize)) : [])]
  const has = (id: unknown, slot: string) => { const t = typeof id === 'string' ? thing(id) : undefined; return !!t && t.slot === slot && ((!t.price && !t.prize) || bag.includes(t.id)) }
  const o = (outfit && typeof outfit === 'object' ? outfit : {}) as Outfit, d = (decor && typeof decor === 'object' ? decor : FIRST_DECOR) as Decor, s = (self && typeof self === 'object' ? self : {}) as Self
  const wearing = { ...FIRST_OUTFIT }, room: Decor = { bed: FIRST_DECOR.bed, walls: FIRST_DECOR.walls }
  for (const slot of Object.keys(wearing) as ClothesSlot[]) if (has(o[slot], slot)) wearing[slot] = o[slot]
  for (const slot of ['bed', 'walls', ...OPTIONAL] as RoomSlot[]) if (has(d[slot], slot)) room[slot] = d[slot]
  const body = { shape: s.shape === 'woman' ? 'woman' : 'man', skin: Number.isInteger(s.skin) && TONES[s.skin] ? s.skin : FIRST_SELF.skin } as const
  return { owned: bag, outfit: wearing, decor: room, self: changed({ ...body, hair: s.hair }, {}) }
}
