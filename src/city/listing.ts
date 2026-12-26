/**
 * The places to eat on Long Street, each where a real one of the same kind is: docs/places-to-eat.md says which and how sure
 * that is. Names are invented until the owners agree. Changing one here changes its sign, its menu and the map.
 */
import type { Pt } from '../shared/geometry'

/** What is cooked, which decides the menu and what stands in the room. */
export type Kitchen = 'buffet' | 'coffee' | 'brunch' | 'burgers' | 'chicken' | 'grill' | 'lemon' | 'injera' | 'sushi' | 'curry' | 'shawarma' | 'gelato' | 'fish'
export type Eatery = { name: string; kitchen: Kitchen; /** On the street front, at the door. */ door: Pt; /** Shopfront bays it takes up. */ bays: number; opens: number; closes: number }

const place = (name: string, kitchen: Kitchen, door: Pt, bays: number, opens: number, closes: number): Eatery => ({ name, kitchen, door, bays, opens: opens * 60, closes: closes * 60 })
/** From Strand Street up towards the mountain. */
export const EATERIES: Eatery[] = [
  place('Cluck Corner', 'chicken', [211, -237], 2, 9, 22),
  place('Flame & Bun', 'burgers', [189, -213], 3, 9, 22),
  place('Castle Street Deli', 'brunch', [168, -189], 3, 7, 17),
  place('Mission Grill', 'grill', [140, -159], 4, 11, 23),
  place('Olive & Thyme', 'lemon', [162, -155], 3, 10, 22),
  place('Hout Street Coffee', 'coffee', [153, -144], 2, 7, 16),
  place('Addis Table', 'injera', [107, -95], 3, 11, 22),
  place('Purple Corner Coffee', 'coffee', [104.9, -77.2], 2, 7, 18),
  place('Little Wave Sushi', 'sushi', [51, -62], 2, 11, 21),
  place('Plate & Scale', 'buffet', [-1, -4], 3, 7, 21),
  place('Masala Lane', 'curry', [-181, 190], 3, 10, 23),
  place('Shawarma Stop', 'shawarma', [-189, 200], 2, 10, 23),
  place('Gelato Bella Vista', 'gelato', [-140, 170], 2, 11, 23),
  place('Harbour Fish & Chips', 'fish', [-213.6, 249.6], 2, 9, 21),
  place('Peri-Peri Yard', 'chicken', [-236, 274], 3, 9, 23),
  place('Cedar & Lemon', 'lemon', [-244, 282], 3, 10, 22),
  place('Golden Crunch', 'chicken', [-302, 328], 2, 9, 22),
  place('Buiten Street Eatery', 'brunch', [-329, 358], 3, 6, 23),
  place('Long Street Burgers', 'burgers', [-343, 394], 3, 9, 22),
  place('The Burger Parlour', 'burgers', [-352, 400], 3, 11.5, 22),
]
/** Names on the painted boards: the places above, then the restaurant, then the coffee cart. */
export const BOARDS = [...EATERIES.map((e) => e.name), 'Mama Zola’s', 'KAAP KOFFIE']
