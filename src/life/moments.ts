/**
 * People who stop you in the street: a greeting, a question, something shared, something in the wind.
 * Up to three a day, one in each part of it. Some of them remember what you did and look for you again.
 * Everyone here is invented. A Capetonian should read every line before release (docs/people-you-meet.md).
 */
import type { PersonKind } from '../city/loft'
import { isNightOut } from './nights'
import { dayNumber } from './path'
import type { Path } from './path'
import { forecast } from './weather'
import type { Pt } from '../shared/geometry'

/** Where they stand. `src/life/StreetMoments.tsx` puts each on the map. */
export const CORNERS = {
  hout: 'Long and Hout', shortmarket: 'Long and Shortmarket', longmarket: 'Long and Longmarket', square: 'Greenmarket Square', market: 'Greenmarket Square', mall: 'Church Street', wale: 'Long and Wale', dorp: 'Long and Dorp', pepper: 'Long and Pepper', bloem: 'Long and Bloem', green: 'Long and Green',
} as const
export type Corner = keyof typeof CORNERS
/** On the cobbles rather than a pavement. */
export const onCobbles = (at: Corner) => at === 'square' || at === 'market'

export type Reply = {
  /** What you say or do. */
  text: string
  /** What happens then. */
  then: string[]
  minutes: number; mood: number; food?: number; energy?: number
  /** What it costs. */
  cost?: number
}
type Now = { day: number; time: number; windy: boolean; /** Load-shedding right now. */ dark: boolean }
export type Moment = {
  id: string; who: string; kind: PersonKind; colour: string; pose: string; at: Corner
  /** Parts of the day it can happen in. */
  part: Part[]
  /** What they call out as you come past. */
  call: string
  lines: string[]
  replies: Reply[]
  /** Only on days like this, and then before anyone else. */
  when?: (now: Now) => boolean
  /** Not when this is so. */
  unless?: (now: Now) => boolean
  /** Who stands with them. */
  company?: PersonKind[]
  /** Comes back at least two days after this one was met, if you answered with one of these. */
  after?: { id: string; replies: number[] }
}

export const PARTS_OF_DAY = [{ from: 7 * 60, to: 11.5 * 60 }, { from: 11.5 * 60, to: 16.5 * 60 }, { from: 16.5 * 60, to: 20.5 * 60 }] as const
export type Part = 0 | 1 | 2
/** Days before someone met before turns up again, and before someone you helped comes looking for you. */
export const REST = 28, SOON = 2

const FRIDAY = 5, SATURDAY = 6, SUNDAY = 7
const any: Part[] = [0, 1, 2]

export const MOMENTS: Moment[] = [
  {
    id: 'greet', who: 'Mama Nosipho', kind: 'skirt', colour: '#2f8f83', pose: 'wait2', at: 'market', part: [0], call: 'Molo!',
    lines: ['“Molo, my child. Unjani?”', 'She has all the time in the world. In this city you greet first, and then you talk.'],
    replies: [
      { text: '“Ndiphilile, enkosi, mama. Unjani wena?”', then: ['Her whole face changes. “Hayi! Listen to this one!” She tells the next person to walk past, and the one after that.', '“I’m well too. Now the day can start.”'], minutes: 5, mood: 9 },
      { text: '“I’m well, thank you. How do I say that?”', then: ['“Ndiphilile. Say it slowly. Ndi-phi-li-le.” You say it. She makes you say it again.', '“And then you ask me back: unjani wena? If you don’t ask back, you haven’t greeted.”'], minutes: 8, mood: 8 },
      { text: 'Nod and keep walking', then: ['“Hm,” she says, to nobody, and to you.'], minutes: 1, mood: -2 },
    ],
  },
  {
    id: 'greet2', who: 'Mama Nosipho', kind: 'skirt', colour: '#2f8f83', pose: 'wait2', at: 'market', part: [0], call: 'You again! Molo!', after: { id: 'greet', replies: [0, 1] },
    lines: ['“Good, you’re here. Lesson two.”', '“I’m staying on this corner, and you are walking away. So which one do you say to me? Hamba kakuhle, or sala kakuhle?”'],
    replies: [
      { text: '“Sala kakuhle, mama”', then: ['“Stay well. Yes! Because I’m the one who stays.” She presses a naartjie into your hand. “And I say to you: hamba kakuhle. Go well.”'], minutes: 5, mood: 10, food: 10 },
      { text: '“Hamba kakuhle, mama”', then: ['“Go well? But where must I go?” She laughs and pats your arm. “I’m staying, so it’s sala. You’re going, so it’s hamba. Take a naartjie, it helps you think.”'], minutes: 5, mood: 8, food: 10 },
    ],
  },
  {
    id: 'lost', who: 'A visitor with a map', kind: 'long', colour: '#4a6fb5', pose: 'wait0', at: 'longmarket', part: [0, 1], call: 'Sorry, do you live here?',
    lines: ['“I’m trying to find Bo-Kaap. My phone says I’m in the sea.”', 'Nobody has asked you the way before.'],
    replies: [
      { text: '“Up Wale Street, towards Signal Hill”', then: ['“Towards the hill. Got it.” They fold the map the wrong way and set off, and for a second you feel like you’ve always lived here.'], minutes: 5, mood: 8 },
      { text: '“Down that way, by the station”', then: ['“Thank you so much!” They hurry off downhill. It takes you a whole block to remember that Bo-Kaap is up the hill.'], minutes: 3, mood: 1 },
      { text: '“Come, I’ll walk you to the corner”', then: ['You walk up to Wale Street together and point at the hill. “People live there,” you say, “so ask before you take a photo of someone’s stoep.”', '“That’s the best thing anyone’s told me all week.”'], minutes: 25, mood: 11, energy: -3 },
    ],
  },
  {
    id: 'lost2', who: 'The visitor from before', kind: 'long', colour: '#4a6fb5', pose: 'talk0', at: 'shortmarket', part: [1, 2], call: 'It’s you!', after: { id: 'lost', replies: [0, 2] },
    lines: ['“I found it! I stayed the whole day. A lady on Chiappini Street was watering her plants, and we talked until her tea was ready.”', '“She gave me too many koesisters. Please. You have to help me.”'],
    replies: [
      { text: 'Help with the koesisters', then: ['Soft, spicy, rolled in coconut. “Not the plaited ones,” they tell you, very seriously. “Those are koeksisters. With a K. She explained it twice.”'], minutes: 10, mood: 10, food: 18 },
      { text: '“You sound like a local already”', then: ['They stand up a little straighter. “She said I must come back on Sunday.”'], minutes: 5, mood: 8 },
    ],
  },
  {
    id: 'lost3', who: 'The visitor from before', kind: 'long', colour: '#4a6fb5', pose: 'wait2', at: 'shortmarket', part: [1, 2], call: 'You!', after: { id: 'lost', replies: [1] },
    lines: ['“The station,” they say, “is very nice.”', '“I saw all of it.”'],
    replies: [
      { text: '“I’m so sorry. Up Wale Street, I promise”', then: ['They look at you, then up at the hill, then laugh. “A man at the station told me that too. He walked me halfway.”'], minutes: 5, mood: 6 },
      { text: 'Buy them a cold drink to say sorry, R18', then: ['You drink it on the step together and watch the taxis. “All right,” they say. “Now tell me what else you’ve got wrong about this place.”'], minutes: 15, mood: 10, energy: 4, cost: 18 },
    ],
  },
  {
    id: 'papers', who: 'Siya, chasing paper', kind: 'man', colour: '#f3efe6', pose: 'talk1', at: 'hout', part: [0, 1], call: 'My CV! Grab it!', when: (n) => n.windy,
    lines: ['The south-easter has taken a whole folder. Pages are going up Long Street faster than the traffic.', '“I’ve got an interview in twenty minutes! There’s one under your shoe!”'],
    replies: [
      { text: 'Run after the pages', then: ['You get four. A taxi driver leans out and catches one. A woman at the crossing hands you the last, without a word, like this happens every day.', '“Page two’s got a tyre mark,” says Siya. “I’ll say I have experience on the road.”'], minutes: 15, mood: 11, energy: -7 },
      { text: 'Stand on the one you have', then: ['“That’s the cover letter! That’s the good one!” He takes it and is gone.'], minutes: 3, mood: 4 },
    ],
  },
  {
    id: 'papers2', who: 'Siya', kind: 'man', colour: '#f3efe6', pose: 'wait0', at: 'hout', part: [0, 1, 2], call: 'Page two! Hey, page two!', after: { id: 'papers', replies: [0, 1] },
    lines: ['“I got it! I start on Monday. The lady asked about the tyre mark, and I told her everything, and she laughed so much she forgot the next question.”', '“My gran wants to know who you are. Can I get you a coffee?”'],
    replies: [
      { text: '“Congratulations! Yes, please”', then: ['He counts it out in coins and won’t take one of yours. “When I’m the boss, you’re getting a job,” he says. “I don’t know what in.”'], minutes: 10, mood: 13, energy: 12 },
      { text: '“Keep your money for Monday’s taxi”', then: ['He puts the coins away slowly. “That’s what my gran said you’d say.”'], minutes: 5, mood: 13 },
    ],
  },
  {
    id: 'cloth', who: 'A man looking up', kind: 'elder', colour: '#8a9aa3', pose: 'wait3', at: 'green', part: any, call: 'Look at him go!', when: (n) => n.windy,
    lines: ['Cloud is pouring over the edge of Table Mountain and disappearing before it lands.', '“They’re at it again,” he says. “You know who’s up there?”'],
    replies: [
      { text: '“Van Hunks and the devil, smoking”', then: ['“Van Hunks and the devil! And who’s winning?” You both look for a while. “Still Van Hunks,” he decides. “Look at that puff.”'], minutes: 8, mood: 10 },
      { text: '“Isn’t that just the tablecloth?”', then: ['“Just!” He tells you: an old pirate, Van Hunks, who smoked on Devil’s Peak all day. A stranger said he could smoke more. They puffed until the whole mountain was covered, and only then did he see who the stranger was.'], minutes: 12, mood: 9 },
      { text: '“Who? I’m just trying to stay upright”', then: ['“Hold the pole, then,” he says kindly, and makes room for you at his.'], minutes: 3, mood: 5 },
    ],
  },
  {
    id: 'melting', who: 'Yusra from the shop', kind: 'bob', colour: '#e07a9b', pose: 'talk2', at: 'pepper', part: [1, 2], call: 'Quick, before it melts!', when: (n) => n.dark,
    lines: ['The power’s off, and she’s standing outside with an open box of ice lollies.', '“Two hours, they say. This freezer has got one. Granadilla or cola?”'],
    replies: [
      { text: '“Granadilla”', then: ['Within five minutes the whole pavement has one: two students, a policeman, a man in a suit with cola on his tie. Nobody can see to work anyway.'], minutes: 10, mood: 10, food: 5 },
      { text: 'Help her hand them out', then: ['You do the bus queue. You do the taxi. A driver takes three, “for the engine”. “Same time tomorrow,” says Yusra, and then, “No. Please, no.”'], minutes: 20, mood: 12, food: 5, energy: -3 },
    ],
  },
  {
    id: 'robots', who: 'Mr Februarie', kind: 'jacket', colour: '#f0b429', pose: 'talk1', at: 'wale', part: [1, 2], call: 'Wait. Wait… now!', when: (n) => n.dark,
    lines: ['The robots are out, so he has put himself in charge of the corner. Nobody asked him to. Every car is obeying him.', '“You! Hold this side. When I drop my arm, they walk.”'],
    replies: [
      { text: 'Hold the other side', then: ['An old lady crosses on your signal like a queen. A bus waits for you. It’s ten minutes of the most power you’ve ever had.', '“You’ve got the arms for it,” says Mr Februarie.'], minutes: 20, mood: 12, energy: -5 },
      { text: '“Thank you for doing this”', then: ['“My wife says I direct traffic at home also,” he says, without taking his eyes off a white bakkie.'], minutes: 3, mood: 6 },
    ],
  },
  {
    id: 'gatsby', who: 'Three friends and one gatsby', kind: 'runner', colour: '#d9483b', pose: 'talk0', at: 'bloem', part: [1, 2], call: 'We need a fourth!', company: ['man', 'bob'],
    lines: ['“It’s a full house steak, and it’s cut in four, and we’re three. It’s maths.” The gatsby is as long as his arm.', '“R25 and you’re in. We’re eating it right here.”'],
    replies: [
      { text: 'Be the fourth, R25', then: ['Chips, steak, sauce down to your elbow. Nobody talks for five minutes. Then everybody talks, about where the real best one is, and nobody agrees, and nobody will ever agree.'], minutes: 20, mood: 12, food: 38, cost: 25 },
      { text: '“Give the last piece to the guard”', then: ['They look at the piece, then at the guard outside the bank, who has been looking at the piece for some time. “Big man! You hungry?” He is.'], minutes: 5, mood: 9 },
      { text: '“Not today, enjoy it”', then: ['“Your loss!” They’re already working out how to cut one quarter into three.'], minutes: 1, mood: 1 },
    ],
  },
  {
    id: 'banjo', who: 'Boeta Rashaad', kind: 'jacket', colour: '#7a4fa3', pose: 'talk0', at: 'shortmarket', part: [1, 2], call: 'Listen here. Is this right?', unless: (n) => n.day === FRIDAY,
    lines: ['He has a banjo, and he plays you eight bars, twice.', '“It’s for Tweede Nuwe Jaar. My oupa marched, my father marched. Second of January was the slaves’ own day, so we make it loud. But this bit here. Fast or slow?”'],
    replies: [
      { text: '“Faster. Make them run to keep up”', then: ['He plays it faster. A girl waiting for a taxi starts to dance with only her shoulders. “There,” says Boeta Rashaad. “That’s the one that matters. If the shoulders go.”'], minutes: 10, mood: 11 },
      { text: '“Slower, so they can hear the words”', then: ['He tries it, and stops halfway. “That’s how my father played it.” He plays the rest of it like that, right to the end.'], minutes: 12, mood: 11 },
      { text: '“What are your colours this year?”', then: ['He looks up and down the street and leans in. “You want to get me thrown out? Nobody sees the satin before the day. Not even my wife. And she’s sewing it.”'], minutes: 6, mood: 9 },
    ],
  },
  {
    id: 'banjo2', who: 'Boeta Rashaad', kind: 'jacket', colour: '#7a4fa3', pose: 'talk0', at: 'shortmarket', part: [1, 2], call: 'I finished it!', after: { id: 'banjo', replies: [0, 1, 2] }, unless: (n) => n.day === FRIDAY,
    lines: ['“I played it for the whole klops last night. Sixty people. The drums came in by themselves.”', '“Sit. You heard it first, so you must hear it done.”'],
    replies: [
      { text: 'Sit down and listen to all of it', then: ['It’s three minutes long. By the second verse there are nine people, and somebody’s granny is keeping time on a bin.', '“Stand on Wale Street on the day,” he says. “When we pass, I’ll nod.”'], minutes: 15, mood: 15 },
    ],
  },
  {
    id: 'koesisters', who: 'Aunty Gadija', kind: 'skirt', colour: '#e07a9b', pose: 'serve', at: 'dorp', part: [0], call: 'Still warm!', when: (n) => n.day === SUNDAY,
    lines: ['It’s Sunday morning and the street is half asleep, except for the smell: cinnamon, aniseed, naartjie peel.', '“Koesisters, my darling. I was up at four. How many?”'],
    replies: [
      { text: 'Six, R36, and share them', then: ['You get as far as the corner. A car guard, a jogger, a man opening his shop: one each, and one for you, and somehow you’ve said good morning to the whole of Long Street.'], minutes: 15, mood: 14, food: 14, cost: 36 },
      { text: 'Two, R12', then: ['The coconut goes all down your front. “Now everybody knows where you’ve been,” says Aunty Gadija. “That’s my advertising.”'], minutes: 5, mood: 8, food: 14, cost: 12 },
      { text: '“They smell wonderful. Next Sunday”', then: ['“Next Sunday they’ll be finished by nine,” she says, and gives you the broken one.'], minutes: 3, mood: 5, food: 6 },
    ],
  },
  {
    id: 'water', who: 'Mrs Hendricks', kind: 'skirt', colour: '#4a6fb5', pose: 'carry', at: 'dorp', part: [0, 2], call: 'Mind the bucket!',
    lines: ['She’s carrying grey water out to a pot plant by her door, careful as if it were soup.', '“It’s from the shower. The dams are fine now, I know. But you weren’t here in 2018. Fifty litres a day, for everything.”'],
    replies: [
      { text: '“What was it like?”', then: ['“Two-minute showers. We queued at the spring and talked to people we’d lived next to for years. And every morning, the dam levels on the radio, like the cricket.”', '“Then it rained, and people stood outside in it. In their work clothes.”'], minutes: 12, mood: 9 },
      { text: 'Carry the bucket for her', then: ['It’s heavier than it looks. The plant is enormous. “Fourteen years old,” she says. “It never missed a drink, not even then.”'], minutes: 6, mood: 9, energy: -3 },
    ],
  },
  {
    id: 'snoek', who: 'Two men and a cooler box', kind: 'elder', colour: '#d8842b', pose: 'talk2', at: 'hout', part: [0, 1], call: 'You! You decide!', company: ['jacket'],
    lines: ['There’s a whole snoek in the box, and they’ve been arguing since Kalk Bay.', '“On the braai. Apricot jam, or just butter and lemon? Think before you answer. I have to drive home with this man.”'],
    replies: [
      { text: '“Apricot jam”', then: ['“THANK you.” “With jam it’s a pudding!” “Your mother used jam!” “Leave my mother!” They’re very happy. You leave them to it.'], minutes: 6, mood: 9 },
      { text: '“Butter and lemon”', then: ['“You see? Somebody who respects the fish!” The other one shakes his head at you as if you’ve told him bad news. “And garlic?” he asks, after a bit. “Garlic,” you all agree.'], minutes: 6, mood: 9 },
      { text: '“Both. Half and half”', then: ['Silence. They look at each other. “Thirty years,” says one. “Thirty years, and we never thought of half.”'], minutes: 6, mood: 11 },
    ],
  },
  {
    id: 'nownow', who: 'Thandi, waiting', kind: 'woman', colour: '#f0b429', pose: 'wait2', at: 'longmarket', part: any, call: 'Tell me honestly.',
    lines: ['“He said he’s coming now-now. That was at ten past.” She shows you the message.', '“Before that he said just now. Is now-now sooner than just now? Or is he still in the shower?”'],
    replies: [
      { text: '“Now-now is sooner. He’s got his shoes on”', then: ['She nods slowly. “So: now is now. Now-now is soon. Just now is maybe never.” Her phone buzzes. It says: Sorry, leaving now. You both know what that means.'], minutes: 5, mood: 9 },
      { text: '“He’s in the shower”', then: ['“I KNEW it.” She phones. You can hear the water from here.'], minutes: 5, mood: 9 },
      { text: 'Wait with her for a bit', then: ['You do twenty minutes on taxis, landlords and her sister’s wedding. When he comes round the corner with wet hair, neither of you says a thing.'], minutes: 20, mood: 11 },
    ],
  },
  {
    id: 'match', who: 'A crowd round one phone', kind: 'runner', colour: '#2f8f83', pose: 'wait1', at: 'pepper', part: [1, 2], call: 'Shh! Penalty!', company: ['woman', 'jacket', 'man'], when: (n) => n.day === SATURDAY,
    lines: ['Everyone round one cracked screen, with one bar of signal. A waiter has come out with a tray and forgotten why.', '“Two points down. Last minute. Don’t breathe.”'],
    replies: [
      { text: 'Don’t breathe', then: ['The picture freezes with the ball in the air. Somebody whispers a prayer. Then, from the bar down the road, which has better signal, a roar.', 'You’re hugged by a man you’ve never met. He smells of vinegar. It’s wonderful.'], minutes: 10, mood: 14 },
      { text: '“Who’s playing?”', then: ['They all turn round and look at you. “Who’s PLAYING?” They move up, and make a space for you right at the front. You clearly need it.'], minutes: 10, mood: 11 },
    ],
  },
  {
    id: 'stop', who: 'A first-timer at the taxi sign', kind: 'long', colour: '#7a4fa3', pose: 'wait0', at: 'bloem', part: [0, 1], call: 'Um, can I ask you something?',
    lines: ['“I’ve never been in a taxi by myself. There’s no button. How does the driver know when I want to get out?”'],
    replies: [
      { text: '“Loud and early: short left, driver!”', then: ['“Short left, driver,” she says, to her shoes. “Louder.” “SHORT LEFT, DRIVER!” Across the road, a taxi actually pulls over.'], minutes: 8, mood: 12 },
      { text: '“Tell the gaatjie. He’ll shout for you”', then: ['“And I give him the money?” Yes, and pass on what comes from the back, and pass back the change. “So everyone just… trusts everyone?” You’d never thought of it like that.'], minutes: 8, mood: 10 },
      { text: '“Come, I’ll ride one stop with you”, R24', then: ['You pay for both. She shouts it herself in the end, and gets it perfect, and three people clap. You walk back smiling.'], minutes: 30, mood: 14, cost: 24, energy: -3 },
    ],
  },
  {
    id: 'braider', who: 'Aminata, on her break', kind: 'bob', colour: '#d9483b', pose: 'wait4', at: 'green', part: [1, 2], call: 'Your feet look tired. Sit.',
    lines: ['Her hands hurt from braiding, so she’s holding them round a cold can.', '“Eleven years I’m in this street. Eleven! And still every customer asks me when I’m going home.” She points up at a window with a red curtain. “I tell them: at six. It’s that one.”'],
    replies: [
      { text: '“What will your own salon be called?”', then: ['“Who told you I want one?” Then she tells you: the name, the chairs, the colour of the door. Yellow. “People must see it from the taxi.”'], minutes: 12, mood: 11, energy: 4 },
      { text: 'Sit with her and say nothing', then: ['You watch the street go past. She waves at so many people that you start waving too.'], minutes: 12, mood: 9, energy: 6 },
    ],
  },
  {
    id: 'writer', who: 'Mr Daniels, street poet', kind: 'elder', colour: '#5d6b4a', pose: 'wait3', at: 'mall', part: any, call: 'A poem for your day?',
    lines: ['He sleeps at the shelter and writes in the mall, one page at a time, in beautiful handwriting.', '“You give me a word. I give you a poem. You pay what it’s worth, and if it’s rubbish, you give it back.”'],
    replies: [
      { text: '“Wind”, and give him R20', then: ['He thinks, and writes, and tears it off: “It takes the hat, the washing and the news, / and leaves the mountain. So we know whose shoes / are ours.”', 'You read it twice. “Is it rubbish?” he asks. You keep it.'], minutes: 12, mood: 13, cost: 20 },
      { text: '“Home”, and give him R20', then: ['He takes longer over this one. “A door. A light. Somebody asks: is that you? / And it is. It is. It’s you.”', '“That one I’ve had ready for a while,” he says.'], minutes: 12, mood: 13, cost: 20 },
      { text: 'Ask how his day has been', then: ['“Now that,” says Mr Daniels, “is worth more than twenty rand.” It’s been long, and a pigeon has been involved. You laugh so much that people look.'], minutes: 12, mood: 10 },
    ],
  },
  {
    id: 'choir', who: 'A choir, one voice short', kind: 'woman', colour: '#4a6fb5', pose: 'talk2', at: 'mall', part: [2], call: 'Can you hold a note?', company: ['skirt', 'man', 'bob'],
    lines: ['They’re practising under the balcony, because the echo is free. The bass is stuck in traffic.', '“Just the one note. Like a fridge. We’ll do the rest.”'],
    replies: [
      { text: 'Be the fridge', then: ['You hum. Then the others come in over you, in isiXhosa, in four parts, and the hair stands up on your arms. Windows open upstairs. You were part of that. You were the fridge.'], minutes: 15, mood: 15 },
      { text: 'Sit on the step and listen', then: ['They sing it three times. The third time, a man sweeping the mall comes in on the bass without looking up, and it’s perfect.'], minutes: 12, mood: 12 },
    ],
  },
  {
    id: 'guard', who: 'Patrice, night shift', kind: 'jacket', colour: '#f0b429', pose: 'wait1', at: 'pepper', part: [2], call: 'Evening! All good?',
    lines: ['He watches the cars on this block from six until the bars close.', '“I know every one of them. That blue one, the lady cries in it on Thursdays. Then she goes in and does karaoke. You I know also. You walk fast.”'],
    replies: [
      { text: 'Bring him a hot coffee, R25', then: ['He holds it in both hands before he drinks. “I was a teacher,” he says. “Physics. In Lubumbashi. Now I study the movement of Toyotas.”', '“When you walk home late, walk on my side.”'], minutes: 12, mood: 13, cost: 25 },
      { text: '“Where do you see me walking to?”', then: ['“In the morning: to work, worried. In the evening: home, less worried.” He thinks. “This week, less worried in the morning also.”'], minutes: 6, mood: 11 },
    ],
  },
  {
    id: 'evening', who: 'A woman who has stopped', kind: 'woman', colour: '#c65a34', pose: 'wait0', at: 'green', part: [2], call: 'No, look. Look up!', unless: (n) => n.windy || n.dark || n.time < 18 * 60,
    lines: ['She’s in the middle of the pavement with her work bag, and people are walking round her.', 'At the top of the street the whole front of Table Mountain has gone orange. “I’ve worked here nine years,” she says, “and I still miss my taxi for this.”'],
    replies: [
      { text: 'Stop and look, until it’s gone', then: ['It goes orange, then pink, then a blue you don’t have a word for. A man with a trolley has stopped too. When the last bit goes, all three of you breathe out.'], minutes: 15, mood: 15, energy: 4 },
      { text: 'Take a picture for home', then: ['It doesn’t come out. It never comes out. You send it anyway, and your mother writes back: Is that where you LIVE?'], minutes: 5, mood: 10 },
    ],
  },
  {
    id: 'skate', who: 'Zee and a skateboard', kind: 'runner', colour: '#3b3f46', pose: 'talk1', at: 'square', part: [1], call: 'Can you film me? One try!',
    lines: ['“Down those three steps. My cousin says I can’t. I just need one clean one.”', 'He hands you his phone. It has a sticker on the back that says THIS IS MY MOM’S.'],
    replies: [
      { text: 'Film it', then: ['One try is eleven tries. On the last one he lands it and doesn’t believe it, and rolls all the way into Auntie Joy’s giraffes.', '“Did you get it? Tell me you got it.” You got it. You also got the giraffes.'], minutes: 20, mood: 13 },
      { text: '“You try. I’ll catch the board”', then: ['You catch it twice, and once with your shin. He lands the fifth. “Say it! Say you saw it!” You saw it.'], minutes: 12, mood: 11, energy: -4 },
    ],
  },
  {
    id: 'friday', who: 'Bongi, off early', kind: 'woman', colour: '#e07a9b', pose: 'talk0', at: 'longmarket', part: [2], call: 'It’s Friday!', when: (n) => n.day === FRIDAY,
    lines: ['She works upstairs and you’ve never spoken, but today she stops in front of you with both arms in the air.', '“We made it! Another one! What are you doing with yours?”'],
    replies: [
      { text: '“Sleeping”', then: ['“Beautiful,” she says, with real respect. “Do it properly. Phone off.”'], minutes: 4, mood: 9 },
      { text: '“No plans. You?”', then: ['“My aunt’s place in Langa. Everybody brings a chair, and there’s one pot, and it goes until the pot’s finished.” She takes out some biltong. “Here. You can’t have a Friday without something.”'], minutes: 8, mood: 11, food: 8 },
    ],
  },
]

/** What a met person leaves behind: the day it was, and which answer you gave. */
export type Met = Record<string, [number, number]>
type Walker = { week: number; day: number; time: number; did: string[]; path: Pick<Path, 'met' | 'party'> }

export const partOf = (time: number) => PARTS_OF_DAY.findIndex(({ from, to }) => time >= from && time < to) as Part | -1
export const stopMark = (part: Part) => `stop:${part}`

/** Who is waiting for you somewhere in the street now, or null. The same person stays until you have met or the part of the day is over. */
export function momentAt(l: Walker): { moment: Moment; part: Part } | null {
  const part = partOf(l.time)
  if (part < 0 || l.did.includes(stopMark(part as Part))) return null
  // A First Thursday or a party has enough going on.
  if (part === 2 && isNightOut(l)) return null
  const { windy, outage } = forecast(l.week, l.day), today = dayNumber(l), { met } = l.path
  const now: Now = { day: l.day, time: l.time, windy, dark: !!outage && l.time >= outage.from && l.time < outage.to }
  const fits = MOMENTS.filter((m) => {
    if (!m.part.includes(part as Part) || (m.when && !m.when(now)) || m.unless?.(now) || (met[m.id] && today - met[m.id][0] < REST)) return false
    if (!m.after) return true
    const first = met[m.after.id]
    // Each reunion belongs to the last time you met.
    return !!first && today - first[0] >= SOON && m.after.replies.includes(first[1]) && !(met[m.id] && met[m.id][0] > first[0])
  })
  // Nobody starts over while their next part is still to come.
  const open = fits.filter((m) => { const last = met[m.id]; return !last || MOMENTS.every((x) => x.after?.id !== m.id || !x.after.replies.includes(last[1]) || (met[x.id] && met[x.id][0] > last[0])) })
  if (!open.length) return null
  // The first person anyone meets teaches them to greet.
  if (today === 1 && part === 0) return { moment: MOMENTS[0], part: 0 }
  // Someone who came back for you goes first, then whatever only happens on a day like this, then everyone else in turn.
  const best = open.filter((m) => m.after), rare = open.filter((m) => m.when), from = best.length ? best : rare.length ? rare : open
  return { moment: from[(today * 5 + part) % from.length], part: part as Part }
}

/** Money it takes. */
export const affords = (cash: number, r: Reply) => cash >= (r.cost ?? 0)

/** Reads what a save says about people met, dropping anyone no longer in the game. */
export function readMet(raw: unknown): Met {
  if (!raw || typeof raw !== 'object') return {}
  return Object.fromEntries(Object.entries(raw as Met).filter(([id, v]) => { const m = MOMENTS.find((x) => x.id === id); return m && Array.isArray(v) && Number.isInteger(v[0]) && v[0] >= 0 && !!m.replies[v[1]] }).map(([id, [d, r]]) => [id, [d, r]]))
}

type Corners = Record<Corner, { at: Pt; face: Pt }>
/** Where someone stands, and those who are with them, spread out on both sides. */
export function standing(corners: Corners, { at: corner, company = [] }: Moment) {
  const { at, face } = corners[corner], out: Pt = [-face[0], -face[1]]
  return {
    at, out,
    company: company.map((kind, i) => {
      const s = (i % 2 ? -1 : 1) * (0.85 + Math.floor(i / 2) * 0.8), o = 0.25 + Math.floor(i / 2) * 0.2
      const p: Pt = [at[0] - face[1] * s + out[0] * o, at[1] + face[0] * s + out[1] * o]
      // Half towards the others, half towards the street.
      const way: Pt = [out[0] + face[1] * Math.sign(s) * 0.8, out[1] - face[0] * Math.sign(s) * 0.8], long = Math.hypot(...way)
      return { kind, at: p, way: [way[0] / long, way[1] / long] as Pt }
    }),
  }
}

/** Where the player stops to talk to them, a step in front. */
export const inFront = (corners: Corners, moment: Moment): Pt => { const { at, out } = standing(corners, moment); return [at[0] + out[0] * 1.35, at[1] + out[1] * 1.35] }
