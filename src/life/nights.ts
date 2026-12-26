/**
 * First Thursdays: on the first Thursday of the month the galleries stay open late and town fills up.
 * Four weeks make a month here. It depends only on the week and the day, so everyone gets the same night.
 */
export const THURSDAY = 4, MONTH = 4
export const NIGHT = { opens: 17 * 60, closes: 21 * 60 }
/** People start to gather a little before, and take their time leaving. */
export const GATHER = { from: NIGHT.opens - 40, to: NIGHT.closes + 40 }

export const isFirstThursday = (week: number, day: number) => day === THURSDAY && (week - 1) % MONTH === 0
export const nightOpen = (week: number, day: number, time: number) => isFirstThursday(week, day) && time >= NIGHT.opens && time < NIGHT.closes

/** An evening on Church Street: a First Thursday, or a street party of the player's own. */
type Evening = { week: number; day: number; time: number; path?: { party: number } }
export const isParty = (l: Evening) => !!l.path?.party && l.path.party === (l.week - 1) * 7 + l.day
export const isNightOut = (l: Evening) => isParty(l) || isFirstThursday(l.week, l.day)
export const openNow = (l: Evening) => isNightOut(l) && l.time >= NIGHT.opens && l.time < NIGHT.closes

/** How full the street is, from 0 to 1. */
export function gathering(l: Evening) {
  if (!isNightOut(l)) return 0
  const { time } = l
  return Math.max(0, Math.min(1, (time - GATHER.from) / 60, (GATHER.to - time) / 60))
}

export type Picture = { id: string; name: string; artist: string; about: string }
export type Gallery = { name: string; pictures: [Picture, Picture] }

/** Invented galleries, artists and pictures. Each picture is drawn by `src/life/art.ts` under the same id. */
export const GALLERIES: Gallery[] = [
  { name: 'Stoepkamer', pictures: [
    { id: 'artMountain', name: 'Tablecloth, six o’clock', artist: 'Riyaad Petersen', about: '“I paint it from my mother’s roof. It has never looked the same twice.”' },
    { id: 'artHouses', name: 'Washing day', artist: 'Riyaad Petersen', about: '“Everyone paints the houses. I wanted the washing.”' },
  ] },
  { name: 'Umbala Room', pictures: [
    { id: 'artDoek', name: 'uMama, Sunday', artist: 'Thandeka Jonas', about: '“She wore the same doek to church for thirty years. I know every flower on it.”' },
    { id: 'artShwe', name: 'Isishweshwe, study 9', artist: 'Thandeka Jonas', about: '“The pattern is a street map, if you look long enough.”' },
  ] },
  { name: 'Lantern Prints', pictures: [
    { id: 'artTaxi', name: 'Kaap toe', artist: 'Keenan Fortuin', about: '“Rain on Koeberg Road, quarter to six. You can hear the hooter, can’t you?”' },
    { id: 'artCranes', name: 'Night shift', artist: 'Keenan Fortuin', about: '“My dad drove one of those cranes. From up there, he said, the city is all lights.”' },
  ] },
  { name: 'Soutwater', pictures: [
    { id: 'artHuts', name: 'Low tide', artist: 'Anele Maseko', about: '“The water is freezing. Every child in it is laughing.”' },
    { id: 'artProtea', name: 'After the fire', artist: 'Anele Maseko', about: '“Fynbos needs the fire to grow. So do some of us.”' },
  ] },
]
/** What a print costs to take home. */
export const PRINT = 140
/** Looking at a gallery's pictures takes a while and does you good. */
export const VISIT = { minutes: 15, mood: 8 }
/** A note in the band's hat. */
export const TIP = { price: 10, minutes: 10, mood: 6 }
