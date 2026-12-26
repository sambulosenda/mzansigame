/**
 * What people say to each other as you pass, and in the taxi. It follows the hour, the weather and the week, so the
 * street talks about the day you are having. A Capetonian should read these too (docs/people-you-meet.md).
 */
import { isFirstThursday } from './nights'
import { forecast } from './weather'

type Now = { week: number; day: number; hour: number; windy: boolean; /** Load-shedding still to come, going on, or over for today. */ power: 'soon' | 'off' | 'back' | null }
type Line = { says: string; when?: (n: Now) => boolean }
const line = (says: string, when?: Line['when']): Line => ({ says, when })
const from = (a: number, b: number) => (n: Now) => n.hour >= a && n.hour < b
const both = (a: (n: Now) => boolean, b: (n: Now) => boolean) => (n: Now) => a(n) && b(n)
const MONDAY = 1, FRIDAY = 5, SATURDAY = 6, SUNDAY = 7

const STREET: Line[] = [
  // The wind
  line('This wind! I washed my hair for nothing.', (n) => n.windy), line('Hold onto your hat, hey.', (n) => n.windy), line('At least the Cape Doctor cleans the air.', (n) => n.windy), line('The cable car’s closed. Obviously.', (n) => n.windy), line('My umbrella is in Woodstock by now.', (n) => n.windy),
  // Power cuts
  line('Did you charge your phone?', (n) => n.power === 'soon'), line('We must cook early tonight.', (n) => n.power === 'soon'), line('What stage are we on now?', (n) => n.power === 'soon'),
  line('Robots are out again. Go, go!', (n) => n.power === 'off'), line('No lights, no Wi-Fi, no meeting. Lekker.', (n) => n.power === 'off'), line('Who’s got a gas stove?', (n) => n.power === 'off'), line('It’s back! I heard the fridge.', (n) => n.power === 'back'),
  // The week
  line('Monday. I need two coffees.', both((n) => n.day === MONDAY, from(6, 12))), line('It’s Friday, my friend. It’s Friday!', (n) => n.day === FRIDAY), line('Who’s bringing the wood for the braai?', (n) => n.day === FRIDAY || n.day === SATURDAY),
  line('Did you see that try?', both((n) => n.day === SATURDAY, from(15, 23))), line('My mother’s cooking. I can’t be late.', both((n) => n.day === SUNDAY, from(10, 15))), line('So quiet today. I like it.', (n) => n.day === SUNDAY),
  line('Are you coming to First Thursdays?', both((n) => isFirstThursday(n.week, n.day), from(9, 20))), line('Payday can’t come soon enough.', (n) => n.day === 3 || n.day === 4),
  // The hour
  line('Morning, morning! How’s it?', from(6, 11)), line('The N2 was standing still today.', from(7, 10)), line('I left home at five. Five!', from(6, 9)), line('Is that the time? Did the gun go?', both(from(12, 13), (n) => n.day !== SUNDAY)), line('Shall we split a gatsby?', from(11.5, 14.5)),
  line('Look at the mountain now. Quickly!', both(from(18, 20), (n) => !n.windy)), line('Text me when you’re home, okay?', from(17, 24)), line('Last taxi, come, come!', from(19, 22)), line('Where’s the music coming from?', from(18, 24)),
  // Any time
  line('Shame, man. Is she all right?'), line('I’ll do it just now.'), line('No, but the beach was packed.'), line('Yoh, the rent!'), line('Ask my cousin. He knows everybody.'), line('Is it R20? It was R15!'), line('Haai, never! He said that?'), line('Can you see Robben Island from there?'), line('We’re going to Muizenberg tomorrow.'), line('Sharp, see you now-now.'), line('You must greet, man. It’s free.'),
]
const TAXI: Line[] = [
  line('“Two at the back, pass it forward, please.”'), line('“Sorry, driver, can you make it a bit softer?”'), line('“Sisi, your change. It’s coming from the front.”'), line('“Can you squeeze up? One more, one more.”'), line('“Is that seat broken, or is it just me?”'),
  line('“Close the window, please, my hair!”', (n) => n.windy), line('“Look, the tablecloth’s on.”', (n) => n.windy), line('“No robots again. Now we’ll see who can drive.”', (n) => n.power === 'off'), line('“Morning, everybody.” The whole taxi says morning back.', from(6, 11)), line('“Shame, she’s sleeping. Which stop is hers? Wake her at Bloem.”', from(16, 22)), line('“Happy Friday, driver!” He hoots twice.', (n) => n.day === FRIDAY),
]

const nowOf = (week: number, day: number, time: number): Now => {
  const { windy, outage } = forecast(week, day)
  return { week, day, hour: time / 60, windy, power: !outage ? null : time < outage.from ? (outage.from - time < 180 ? 'soon' : null) : time < outage.to ? 'off' : time < outage.to + 40 ? 'back' : null }
}
const pick = (lines: Line[], week: number, day: number, time: number, heard: string[], random: () => number) => {
  const now = nowOf(week, day, time), fits = lines.filter((l) => (!l.when || l.when(now)) && !heard.includes(l.says)), today = fits.filter((l) => l.when)
  // Mostly about today, and now and then about nothing at all.
  const from = today.length && random() < 0.7 ? today : fits
  return from.length ? from[Math.floor(random() * from.length)].says : null
}
/** Something for a passer-by to say. `heard` is what was said lately. */
export const overheard = (week: number, day: number, time: number, heard: string[], random = Math.random) => pick(STREET, week, day, time, heard, random)
/** Something for a passenger to say. */
export const inTaxi = (week: number, day: number, time: number, heard: string[], random = Math.random) => pick(TAXI, week, day, time, heard, random)
export const ALL_LINES = [...STREET, ...TAXI].map((l) => l.says)
