/**
 * The places to eat on Long Street, under their real names: docs/places-to-eat.md says where each is and how sure that is.
 * Plain lettering only: a logo needs its owner's yes. Menus, prices and insides are ours. Changing a name here changes its sign, its menu and the map.
 */
import type { Pt } from '../shared/geometry'

/** What is cooked, which decides the menu and what stands in the room. */
export type Kitchen = 'buffet' | 'coffee' | 'brunch' | 'burgers' | 'chicken' | 'grill' | 'lemon' | 'injera' | 'sushi' | 'curry' | 'shawarma' | 'gelato' | 'fish' | 'summit'
export type Eatery = { name: string; kitchen: Kitchen; /** On the street front, at the door. */ door: Pt; /** Shopfront bays it takes up. */ bays: number; opens: number; closes: number }

const place = (name: string, kitchen: Kitchen, door: Pt, bays: number, opens: number, closes: number): Eatery => ({ name, kitchen, door, bays, opens: opens * 60, closes: closes * 60 })
/** From Strand Street up towards the mountain. */
export const EATERIES: Eatery[] = [
  place('KFC', 'chicken', [211, -237], 2, 9, 22),
  place('Burger King', 'burgers', [189, -213], 3, 9, 22),
  place('Grand Deli Café', 'brunch', [168, -189], 3, 7, 17),
  place('Tiger’s Milk', 'grill', [140, -159], 4, 11, 23),
  place('InFusion', 'lemon', [162, -155], 3, 10, 22),
  place('Langham House Coffees', 'coffee', [153, -144], 2, 7, 16),
  place('Madam Taitou', 'injera', [107, -95], 3, 11, 22),
  place('Kamili', 'coffee', [104.9, -77.2], 2, 7, 18),
  place('Ben Wei', 'sushi', [51, -62], 2, 11, 21),
  place('Village Buffet', 'buffet', [-1, -4], 3, 7, 21),
  place('Food Inn India', 'curry', [-181, 190], 3, 10, 23),
  place('Shawarma House', 'shawarma', [-189, 200], 2, 10, 23),
  place('Moro Gelato', 'gelato', [-140, 170], 2, 11, 23),
  place('Revelas', 'fish', [-213.6, 249.6], 2, 9, 21),
  place('Pedros', 'chicken', [-236, 274], 3, 9, 23),
  place('GreenOlive', 'lemon', [-244, 282], 3, 10, 22),
  place('Krispy King', 'chicken', [-302, 328], 2, 9, 22),
  place('Lola’s', 'brunch', [-329, 358], 3, 6, 23),
  place('Steers', 'burgers', [-343, 394], 3, 9, 22),
  place('Royale Eatery', 'burgers', [-352, 400], 3, 11.5, 22),
]
/** The café at the top of Table Mountain. Its real neighbours up there have other names. */
export const TOP_CAFE: Eatery = place('The Summit Café', 'summit', [-1428, 3901], 4, 8.5, 20.5)
/** Every place with a till, by the number its spots carry: the ones on Long Street, then the one on the mountain. */
export const PLACES_TO_EAT = [...EATERIES, TOP_CAFE]
/** The restaurant in venue.ts. */
export const RESTAURANT = 'Mama Africa'
/** Names on the painted boards: the places above, then the restaurant, then the coffee cart. */
export const BOARDS = [...EATERIES.map((e) => e.name), RESTAURANT, 'KAAP KOFFIE']
