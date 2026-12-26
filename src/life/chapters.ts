/** The long way round: six chapters from a rented room to a home of your own. Each has four things to do, in any order. */
import { BOOK, HOMES, RANKS, STORY, filled, rankOf } from './path'
import type { Path, PersonId } from './path'
import type { SpotId } from './places'
import type { Life } from './rules'
import { thing } from './things'

export type Step = { text: string; hint: string; /** How far along, out of how many. */ got: (l: Life) => number; need: number; /** Where to go for it. */ spot?: (l: Life) => SpotId | undefined }
export type Chapter = { name: string; /** Said when it begins. */ opens: string; steps: Step[]; /** What people call you when it is done. */ title: string; closes: string; pay: number }

const page = (id: string) => BOOK.find((p) => p.id === id)!
const inBook = (id: string) => (l: Life) => filled(page(id), l.path.seen)
/** The first page entry not found yet that has a place to walk to. */
const nextIn = (id: string) => (l: Life) => page(id).entries.find((e) => e.spot && !l.path.seen.includes(e.id))?.spot
const best = (p: Path) => Math.max(p.work.stall, p.work.taxi, p.work.cart)
const jobSpot = (p: Path): SpotId => (p.work.taxi === best(p) && p.work.taxi ? 'crew' : p.work.cart === best(p) && p.work.cart ? 'cart' : 'stall')
const friends = (p: Path, told: number) => Object.values(p.people).filter((b) => b.told >= told).length
/** Where each of them is to be found. */
export const SPOTS: Record<PersonId, SpotId> = { joy: 'stall', faiez: 'crew', lindiwe: 'cart', nomvula: 'fruit', adams: 'furniture' }
/** Whoever is closest to telling you more. */
const nearly = (told: number) => ({ path }: Life) => {
  const left = (Object.keys(SPOTS) as PersonId[]).filter((id) => (path.people[id]?.told ?? 0) < told).sort((a, b) => (path.people[b]?.heart ?? 0) - (path.people[a]?.heart ?? 0))
  return left.length ? SPOTS[left[0]] : undefined
}
const flag = (v: boolean) => (v ? 1 : 0)

export const CHAPTERS: Chapter[] = [
  {
    name: 'Find your feet', opens: 'You have a bag, a room and a week. Find out how this street works.', title: 'New in town', pay: 150,
    closes: 'A week ago you couldn’t have found Greenmarket Square. This morning a stranger asked you the way, and you knew.',
    steps: [
      { text: 'Try all three jobs', hint: 'The stall, the taxi and the coffee cart', need: 3, got: ({ path: { work: w } }) => flag(!!w.stall) + flag(!!w.taxi) + flag(!!w.cart), spot: ({ path: { work: w } }) => (!w.cart ? 'cart' : !w.taxi ? 'crew' : 'stall') },
      { text: 'Eat at three different places', hint: 'There are 21 to choose from', need: 3, got: inBook('eat'), spot: nextIn('eat') },
      { text: 'Finish all three daily tasks in one day', hint: 'Tap Today to see them', need: 1, got: (l) => l.stamps },
      { text: 'Pay your first week’s rent', hint: 'In your room, by Sunday night', need: 1, got: (l) => l.path.rents, spot: () => 'home' },
    ],
  },
  {
    name: 'Become a regular', opens: 'People have started to nod at you. Let them get to know you.', title: 'A regular', pay: 250,
    closes: 'Your coffee is ready before you order it. That’s how you know.',
    steps: [
      { text: 'Get promoted in any job', hint: `Shifts at the same one, for ${RANKS[1].raise * 100}% more pay`, need: RANKS[1].from, got: (l) => best(l.path), spot: (l) => jobSpot(l.path) },
      { text: 'Hear the start of two people’s stories', hint: 'Stop and talk to whoever you work for', need: 2, got: (l) => friends(l.path, 1), spot: nearly(1) },
      { text: 'Buy something for your room', hint: 'Second Time Around, or a gallery', need: 1, got: (l) => l.owned.filter((id) => thing(id)?.kind === 'room').length, spot: () => 'furniture' },
      { text: 'See six of the city’s sights', hint: 'Your city book lists them', need: 6, got: inBook('see') },
    ],
  },
  {
    name: 'Something of your own', opens: 'You could sell other people’s giraffes for ever. Or you could take the empty pitch on the square.', title: 'Trader', pay: 400,
    closes: 'Somebody asked who owns the stall with the queue. You said it out loud for the first time: “I do.”',
    steps: [
      { text: 'Open your own stall', hint: 'The pitch to let on Greenmarket Square, R3000', need: 1, got: (l) => flag(!!l.path.shop), spot: () => 'mine' },
      { text: 'Sell 25 pieces', hint: 'At your own stall', need: 25, got: (l) => l.path.shop?.sold ?? 0, spot: () => 'mine' },
      { text: 'Reach a goal of the week', hint: 'A new one every Monday', need: 1, got: (l) => l.path.goals },
      { text: 'Get Trusted in any job', hint: `Shifts at the same one, for ${RANKS[2].raise * 100}% more pay`, need: RANKS[2].from, got: (l) => best(l.path), spot: (l) => jobSpot(l.path) },
    ],
  },
  {
    name: 'Move up', opens: 'The flat upstairs is standing empty, and you can hear how big it is.', title: 'Local', pay: 600,
    closes: 'You had people over. There were enough chairs.',
    steps: [
      { text: `Move into ${HOMES[1].name.toLowerCase()}`, hint: 'Ask about it in your room', need: 1, got: (l) => Math.min(1, l.path.home), spot: () => 'home' },
      { text: 'Hire someone for your stall', hint: 'They sell while you do other things', need: 1, got: (l) => flag(!!l.path.shop?.helper), spot: () => 'mine' },
      { text: 'Eat at ten different places', hint: 'Your city book keeps the stamps', need: 10, got: inBook('eat'), spot: nextIn('eat') },
      { text: 'Hear three parts of two people’s stories', hint: 'Chat every day, and bring a gift now and then', need: 2, got: (l) => friends(l.path, 3), spot: nearly(3) },
    ],
  },
  {
    name: 'Known on Long Street', opens: 'There’s a shop to let on Long Street. A real one, with a door.', title: 'Known on Long Street', pay: 1000,
    closes: 'You locked up last night, looked back at the board over the door, and stood there a bit longer than you needed to.',
    steps: [
      { text: 'Open your shop on Long Street', hint: 'R18 000, once your stall is going', need: 1, got: (l) => flag(!!l.path.shop?.shop), spot: () => 'shop' },
      { text: 'Become someone’s right hand', hint: `Shifts at the same job, for ${RANKS[3].raise * 100}% more pay`, need: RANKS[3].from, got: (l) => best(l.path), spot: (l) => jobSpot(l.path) },
      { text: 'Hear two people’s whole stories', hint: 'All five parts', need: 2, got: (l) => friends(l.path, STORY), spot: nearly(STORY) },
      { text: 'See every sight in your city book', hint: 'All ten of them', need: page('see').entries.length, got: inBook('see') },
    ],
  },
  {
    name: 'This is home', opens: 'The top floor. You’ve looked up at that window since your first week.', title: 'Long Street legend', pay: 2500,
    closes: 'You came with a bag. Now they’re closing Church Street for you: the band, the braai, the lights, and everyone you know.',
    steps: [
      { text: `Live on ${HOMES[2].name.toLowerCase()}`, hint: 'Ask about it in your flat', need: 1, got: (l) => flag(l.path.home === 2), spot: () => 'home' },
      { text: 'Buy it, and never pay rent again', hint: 'R45 000', need: 1, got: (l) => flag(l.path.owned), spot: () => 'home' },
      { text: 'Eat at all 21 places', hint: 'Every door on the street', need: page('eat').entries.length, got: inBook('eat'), spot: nextIn('eat') },
      { text: 'Hear everyone’s whole story', hint: 'All five of them', need: 5, got: (l) => friends(l.path, STORY), spot: nearly(STORY) },
    ],
  },
]
export const FINALE = CHAPTERS.length - 1

export const stepDone = (l: Life, s: Step) => s.got(l) >= s.need
/** The chapter being lived, or null once the story is told. */
export const chapterOf = (l: Life): Chapter | null => CHAPTERS[l.path.chapter] ?? null
export const titleOf = (l: Life) => (l.path.chapter ? CHAPTERS[l.path.chapter - 1].title : 'Just arrived')
/** The closest thing left to do that has somewhere to walk to. */
export function nextStep(l: Life): { step: Step; spot: SpotId } | null {
  const left = (chapterOf(l)?.steps ?? []).filter((s) => !stepDone(l, s)).map((step) => ({ step, spot: step.spot?.(l) })).filter((s): s is { step: Step; spot: SpotId } => !!s.spot)
  return left.sort((a, b) => b.step.got(l) / b.step.need - a.step.got(l) / a.step.need)[0] ?? null
}
export const rankName = (shifts: number) => RANKS[rankOf(shifts)].name
