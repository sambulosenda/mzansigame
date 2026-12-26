/** What each kind of place to eat on Long Street sells. The first few of `MENUS.cafe` are what the buffet dishes up. */
import type { Kitchen } from '../city/listing'
import { MENUS } from './rules'
import type { Meal } from './rules'

/** Cooked food needs the power on, so every menu has something cold too. */
const hot = true
const COFFEE: Meal = { ...MENUS.cafe.find((m) => m.name === 'Coffee')!, dish: 'cup' }
const COOLDRINK: Meal = { name: 'Cooldrink', price: 22, food: 2, energy: 7, mood: 4, dish: 'glass' }
const dishes = { 'Half a steak gatsby': 'gatsby', 'Vetkoek and mince': 'vetkoek', 'Three samoosas': 'samoosas', Coffee: 'cup' } as const
/** One of the café's meals, with something to put on the plate. */
const known = (name: keyof typeof dishes): Meal => ({ ...MENUS.cafe.find((m) => m.name === name)!, dish: dishes[name] })

export const EATS: Record<Kitchen, Meal[]> = {
  buffet: [
    { name: 'Plate by weight', price: 70, food: 58, energy: 3, mood: 9, hot, dish: 'plate' },
    known('Vetkoek and mince'),
    { name: 'Salad bowl', price: 48, food: 30, energy: 5, mood: 5, dish: 'salad' },
    COFFEE,
  ],
  coffee: [
    COFFEE,
    { name: 'Rooibos cappuccino', price: 38, food: 5, energy: 12, mood: 8, hot, dish: 'cup' },
    { name: 'Chicken mayo sandwich', price: 52, food: 34, energy: 3, mood: 5, dish: 'sandwich' },
    { name: 'Milk tart', price: 35, food: 16, energy: 4, mood: 10, dish: 'cake' },
  ],
  brunch: [
    { name: 'Eggs, beef sausage and toast', price: 78, food: 50, energy: 6, mood: 11, hot, dish: 'breakfast' },
    { name: 'Fruit, yoghurt and muesli', price: 58, food: 32, energy: 8, mood: 8, dish: 'salad' },
    { name: 'Toasted cheese and tomato', price: 45, food: 32, energy: 2, mood: 6, hot, dish: 'sandwich' },
    COFFEE,
  ],
  summit: [
    { name: 'Cape Malay chicken curry and rice', price: 115, food: 60, energy: 5, mood: 15, hot, dish: 'curry' },
    { name: 'Roast vegetable sandwich', price: 72, food: 36, energy: 4, mood: 7, dish: 'sandwich' },
    { name: 'Milk tart', price: 45, food: 16, energy: 4, mood: 11, dish: 'cake' },
    { name: 'Hot chocolate', price: 42, food: 9, energy: 8, mood: 10, hot, dish: 'cup' },
  ],
  burgers: [
    { name: 'Beef burger and chips', price: 85, food: 58, energy: 3, mood: 13, hot, dish: 'burger' },
    { name: 'Veggie burger and chips', price: 78, food: 52, energy: 4, mood: 12, hot, dish: 'burger' },
    { name: 'Milkshake', price: 42, food: 14, energy: 6, mood: 11, dish: 'glass' },
    COOLDRINK,
  ],
  chicken: [
    { name: 'Two pieces and chips', price: 65, food: 54, energy: 2, mood: 10, hot, dish: 'chicken' },
    { name: 'Quarter chicken and a roll', price: 72, food: 56, energy: 4, mood: 11, hot, dish: 'chicken' },
    { name: 'Coleslaw', price: 22, food: 12, energy: 3, mood: 2, dish: 'salad' },
    COOLDRINK,
  ],
  grill: [
    { name: 'Rump steak and chips', price: 140, food: 68, energy: 5, mood: 18, minutes: 20, hot, dish: 'steak' },
    { name: 'Margherita pizza', price: 95, food: 58, energy: 3, mood: 14, minutes: 15, hot, dish: 'pizza' },
    { name: 'Greek salad', price: 68, food: 30, energy: 6, mood: 7, dish: 'salad' },
    COOLDRINK,
  ],
  lemon: [
    { name: 'Lamb and hummus plate', price: 98, food: 60, energy: 4, mood: 15, minutes: 15, hot, dish: 'plate' },
    { name: 'Falafel pita', price: 65, food: 46, energy: 4, mood: 10, hot, dish: 'wrap' },
    { name: 'Hummus, olives and bread', price: 48, food: 30, energy: 3, mood: 8, dish: 'mezze' },
    COOLDRINK,
  ],
  injera: [
    { name: 'Doro wat on injera', price: 105, food: 64, energy: 4, mood: 18, minutes: 25, hot, dish: 'injera' },
    { name: 'Vegetable platter on injera', price: 88, food: 56, energy: 6, mood: 16, minutes: 25, hot, dish: 'injera' },
    { name: 'Coffee from the clay pot', price: 38, food: 2, energy: 18, mood: 12, minutes: 20, dish: 'cup' },
    COOLDRINK,
  ],
  sushi: [
    { name: 'Eight salmon roses', price: 95, food: 44, energy: 6, mood: 17, dish: 'sushi' },
    { name: 'California rolls', price: 72, food: 40, energy: 5, mood: 13, dish: 'sushi' },
    { name: 'Chicken noodles', price: 78, food: 54, energy: 3, mood: 10, hot, dish: 'bowl' },
    COOLDRINK,
  ],
  curry: [
    { name: 'Butter chicken and rice', price: 88, food: 62, energy: 3, mood: 14, minutes: 15, hot, dish: 'curry' },
    { name: 'Bean bunny chow', price: 55, food: 52, energy: 3, mood: 10, hot, dish: 'bunny' },
    known('Three samoosas'),
    COOLDRINK,
  ],
  shawarma: [
    { name: 'Chicken shawarma', price: 70, food: 52, energy: 3, mood: 12, hot, dish: 'wrap' },
    { name: 'Beef shawarma', price: 78, food: 56, energy: 3, mood: 12, hot, dish: 'wrap' },
    { name: 'Hummus and bread', price: 40, food: 26, energy: 3, mood: 6, dish: 'mezze' },
    COOLDRINK,
  ],
  // The freezers keep cold for as long as the power is off.
  gelato: [
    { name: 'Two scoops in a cone', price: 58, food: 14, energy: 6, mood: 19, dish: 'cone' },
    { name: 'One scoop in a cone', price: 38, food: 8, energy: 4, mood: 13, dish: 'cone' },
    COFFEE,
  ],
  fish: [
    { name: 'Hake and slap chips', price: 75, food: 58, energy: 3, mood: 12, hot, dish: 'hake' },
    known('Half a steak gatsby'),
    { name: 'Pickled fish and bread', price: 48, food: 36, energy: 3, mood: 7, dish: 'mezze' },
    COOLDRINK,
  ],
}
