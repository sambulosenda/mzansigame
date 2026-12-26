/**
 * People to talk to at the top. Each has something to say once a day, and every answer is fair.
 * All of them are invented. A Capetonian should read every line before release (docs/people-you-meet.md).
 */
import type { Moment } from '../life/moments'
import type { Pt } from '../shared/geometry'

export type Local = Pick<Moment, 'id' | 'who' | 'kind' | 'colour' | 'pose' | 'call' | 'lines' | 'replies' | 'company'> & { /** Roughly where they stand. */ at: Pt; /** Minutes of the day. */ from: number; to: number }
/** The mark for having talked to someone today. */
export const talkedTo = (id: string) => `peak:${id}`

export const LOCALS: Local[] = [
  {
    id: 'gate', who: 'Siyabonga', kind: 'jacket', colour: '#1f5a86', pose: 'wait2', at: [-1446.5, 3857], from: 7 * 60, to: 21 * 60, call: 'Welcome to the top!',
    lines: ['He works the doors of the cable car, and he keeps looking past you at the sky.', '“First time? Go left for the city, go right for the sea. And if the cloud comes over the edge, you come back to me.”'],
    replies: [
      { text: 'Ask about the cloud', then: ['“The tablecloth. The south-easter pushes it up from the other side and it pours over the front here, like milk.”', '“They say it’s old Van Hunks, still smoking his pipe against the Devil. I say it’s time to call the last car.”'], minutes: 6, mood: 6 },
      { text: 'Ask if he ever gets tired of the view', then: ['“I’ve been up here more than two thousand times. Ask me again after two thousand more.”', 'Then he points with his chin. “But that corner, just before the sun goes. That one still gets me.”'], minutes: 5, mood: 7 },
    ],
  },
  {
    id: 'guide', who: 'Thandeka', kind: 'woman', colour: '#5d6b4a', pose: 'talk1', at: [-1446, 3898], from: 8 * 60, to: 18 * 60, call: 'Want to see something small?',
    lines: ['She guides walks up here, and she’s the only person on the mountain looking at the ground.', '“Everybody photographs the city. Nobody photographs this.” It’s a grey little bush, no higher than your knee.'],
    replies: [
      { text: 'Look closer', then: ['“Touch it. Smell your fingers.” Honey, and something like pepper.', '“Fynbos. There are about as many kinds of plants on this one mountain as in the whole of the United Kingdom. Most people walk past a thousand of them to get to the café.”'], minutes: 12, mood: 10 },
      { text: 'Ask about the island in the bay', then: ['She stands up for this one. “Robben Island. Mandela was held there for eighteen years. From the island they could see this mountain, every day.”', 'You both look at it for a while without saying anything.'], minutes: 8, mood: 6 },
      { text: 'Ask what the mountain was called first', then: ['“Hoerikwaggo. That’s the Khoi name. The mountain in the sea.”', '“Say it a few times on the way down. It should be said more.”'], minutes: 5, mood: 7 },
    ],
  },
  {
    id: 'window', who: 'Mrs Davids', kind: 'elder', colour: '#7a4d74', pose: 'wait3', at: [-1428, 3868], from: 9 * 60, to: 19 * 60, call: 'Come look at this!',
    lines: ['“Sixty-eight years I’ve looked at this mountain from my kitchen window. My grandson bought me the ticket. First time I’m looking back at my kitchen.”'],
    replies: [
      { text: '“Which one is your house?”', then: ['She takes your arm and points it for you. “Past the harbour. Then the white church. Then you count three streets.”', 'You can’t possibly see it. “I see it,” you say. “I know you do,” she says.'], minutes: 8, mood: 12 },
      { text: 'Offer to take her picture', then: ['She fixes her hair, then her smile, then her hair again. “Make sure the city’s in it. My sister in Mitchells Plain won’t believe me.”', 'In the picture she looks about nineteen.'], minutes: 6, mood: 11 },
    ],
  },
  {
    id: 'hiker', who: 'Riedewaan', kind: 'runner', colour: '#c8553d', pose: 'wait1', at: [-1437.5, 3900.5], from: 9 * 60, to: 17.5 * 60, call: 'You took the cable car, hey?',
    lines: ['He came up Platteklip Gorge on foot. His legs are shaking, and he’s very proud of them.', '“Two and a half hours! My daughter did it in one and a half, and she’s already finished my sandwich.”'],
    replies: [
      { text: '“How bad is it really?”', then: ['“It’s only steps, my bru. But somebody made each step for a giant. And there’s no shade.”', '“Go early, take two litres of water, tell someone where you’re going. And then you’ll walk around up here like you own the place.”'], minutes: 7, mood: 8 },
      { text: 'Share your water', then: ['He drinks like a man who has been thinking about it since ten o’clock. “You’re a good person. If you ever walk up, I’ll be the one at the bottom telling you it’s easy.”'], minutes: 4, mood: 9 },
      { text: '“And how are you getting down?”', then: ['He looks at the path. He looks at the cable car. He looks at his legs.', '“Don’t tell my daughter,” he says.'], minutes: 3, mood: 8 },
    ],
  },
  {
    id: 'photo', who: 'Emeka and Ngozi', kind: 'man', colour: '#2f6f8f', pose: 'talk0', at: [-1452.5, 3870.5], from: 8 * 60, to: 20.5 * 60, call: 'Excuse me! One photo?', company: ['long'],
    lines: ['They’re from Lagos, married nine days, and they’ve been trying to fit both of themselves and all of Lion’s Head into one arm’s length.', '“Please, just one. My wife says I have been cutting off the mountain.”'],
    replies: [
      { text: 'Take a good one', then: ['You make them move left, then back, then not that far back. The light comes round the side of Lion’s Head at exactly the right moment.', '“Ah! See photographer!” says Ngozi. It’s going to be on a wall for fifty years.'], minutes: 6, mood: 11 },
      { text: 'Ask what they think of Cape Town', then: ['“It is beautiful, and everybody walks slowly,” says Emeka. “In Lagos this queue would have had music, food and three arguments.”', '“And jollof,” says Ngozi. “Nobody here has said the word jollof to me in nine days.”'], minutes: 7, mood: 9 },
    ],
  },
  {
    id: 'flask', who: 'Zubeida and her sister', kind: 'skirt', colour: '#b5472e', pose: 'talk2', at: [-1455.5, 3899], from: 17.5 * 60, to: 21 * 60, call: 'You’re just in time for tea!', company: ['woman'],
    lines: ['They’ve brought a flask, three cups and a lunch box, and the best rock on the mountain.', '“Every summer we come up for one sunset. Always three cups. There’s always somebody. Tonight it’s you.”'],
    replies: [
      { text: 'Have a cup of tea with them', then: ['Cardamom, cinnamon, a lot of condensed milk. In the box there are samoosas from their mother’s recipe. You’re not allowed to have only one.', '“Now don’t talk,” says Zubeida. “Watch.”'], minutes: 12, mood: 13, food: 12, energy: 3 },
      { text: 'Tell them about your week', then: ['They listen properly, both of them, without once looking at a phone.', '“You’ll be all right,” says the sister, as if she’s read it somewhere. You find that you believe her.'], minutes: 10, mood: 12 },
    ],
  },
]
export const isUp = (l: Local, time: number) => time >= l.from && time < l.to

/** What walkers say to each other as they pass. */
export const PEAK_TALK = [
  'Is that Robben Island?', 'I can see our hotel!', 'No, that’s Lion’s Head. That one is Signal Hill.', 'Look how small the taxis are.', 'My ears popped. Did yours pop?', 'Don’t stand so close to the edge, please.', 'Imagine running a race up here.',
  'We should do this every year.', 'It’s always colder up here. I told you.', 'Can you see the stadium?', 'Shh. There’s a dassie.', 'One more picture, then coffee.', 'I live down there. I’ve never been up here.', 'So this is what the seagulls see.',
]
