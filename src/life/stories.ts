/**
 * The five people you get to know, and what they tell you. All of them are invented.
 * A Capetonian should read every line before release: how people speak, what they would and wouldn't say, and to whom.
 */
import type { PersonId } from './path'

/** Something they ask of you between two parts of the story. `mark` is something to do that same day, `price` what it costs to bring. */
export type Favour = { text: string; mark?: string; price?: number; button: string; thanks: string }
export type Part = { text: string[]; favour?: Favour }
export type Person = { name: string; who: string; /** What a chat with them gives you, once they have told you everything. */ perk: string; gift: string; giftThanks: string; /** For days with nothing new. */ small: string[]; parts: Part[] }

export const PEOPLE: Record<PersonId, Person> = {
  joy: {
    name: 'Auntie Joy', who: 'Sells crafts on Greenmarket Square', gift: 'A box of good tea', giftThanks: '“For me? You see, this is why I tell people about you.”',
    perk: 'Her makers sell to you too: every piece at your own stall brings in R12 more.',
    small: ['“Stand where they can see your hands. People buy from hands.”', '“Slow day. A slow day is just a day for dusting.”', '“That one there picked up the same giraffe three times. She’ll be back at four.”', '“Never drop your price before they’ve picked it up.”'],
    parts: [
      { text: ['“You know how long I’ve had this pitch? Twenty-six years. I started with one blanket and eleven beaded geckos.”', '“I sold two that day. I went home and told everybody I was in business.”'] },
      { text: ['“My daughter Carmen did her homework under this table. Maths, right there by the crates.”', '“She’s an accountant now. She phones me on Fridays to ask how the books are, and I tell her the books are lovely.”'] },
      { text: ['“Everybody says the malva pudding at the big restaurant is better than mine. I can’t go and check. They know my face.”'],
        favour: { text: 'Have the malva pudding at Mama Africa, then come and tell her the truth.', mark: 'eat:Malva pudding and custard', button: 'Tell her about the pudding', thanks: '“Too sweet? I knew it. I KNEW it. You’re a good child.”' } },
      { text: ['“Carmen wants me to stop. She has a room ready, with a garden. She showed me a photo of the chair.”', '“It’s a nice chair. But who’s going to argue with me in a garden?”'] },
      { text: ['“I told Carmen no. Then I told her about you, and she went quiet, and she said: so somebody’s there.”', '“So I’ll do four days and sit in the chair for three. And I’m giving you my makers’ numbers. All of them. Don’t you dare pay them late.”'] },
    ],
  },
  faiez: {
    name: 'Uncle Faiez', who: 'Drives the taxi up Long and down Loop', gift: 'Koesisters for the road', giftThanks: '“Still warm! Get in, get in, you can stay.”',
    perk: 'You never pay for a taxi again.',
    small: ['“This robot has been red since 1994.”', '“You hear that sound? That’s not my engine. That’s his engine.”', '“A good gaatjie counts with his ears.”', '“If the wind’s up, keep the door hand on the door.”'],
    parts: [
      { text: ['“My father drove this route before me. Not this taxi, hey. This one only looks that old.”', '“He used to say: you’re not driving a car, you’re driving fifteen people’s mornings.”'] },
      { text: ['“There’s a lady who gets in at Bloem Street every day at ten past six. Fourteen years. I don’t know her name.”', '“Last winter she was sick for a week. I waited at that stop two minutes every morning. The whole taxi waited. Nobody said a word.”'] },
      { text: ['“It’s our anniversary today. Thirty-one years. And I’m on the road until six, and the flower sellers pack up at five.”', '“You’re going that way, aren’t you? Say you’re going that way.”'],
        favour: { text: 'Walk to the flower sellers at Trafalgar Place, then bring him a bunch for R80.', mark: 'see:flowers', price: 80, button: 'Give him the flowers', thanks: '“Proteas! She’ll ask who helped me. I’ll say I did it myself, and she won’t believe me.”' } },
      { text: ['“My son wants to put the route in an app. You press a button, the taxi comes, no shouting.”', '“I said, no shouting? Then how will people know it’s morning?”'] },
      { text: ['“The lady at Bloem Street. Yesterday I asked her name. Fourteen years, and I just asked.”', '“It’s Beauty. She laughed so much she missed her stop. We had to go round again.” He taps the roof. “You ride for free now. Family rides for free.”'] },
    ],
  },
  lindiwe: {
    name: 'Lindiwe', who: 'Owns the coffee cart on Church Street', gift: 'A bag of beans from a new roaster', giftThanks: '“Smell that. No, really, put your whole face in it.”',
    perk: 'A flat white on the house whenever you chat: energy +15.',
    small: ['“If they say ‘surprise me’, it’s a cappuccino.”', '“I can tell what someone orders by how they walk.”', '“The machine’s in a mood today. Be nice to it.”', '“Load-shedding again. I’m a tea lady until half past two.”'],
    parts: [
      { text: ['“I used to work up there.” She points at a tower with a cup. “Nineteenth floor. Insurance. I had a plant.”', '“One morning I worked out I’d spent more hours in that lift than with my friends. So I bought a cart.”'] },
      { text: ['“My mother didn’t speak to me for a month. You have a degree, she said, and you’re going to push a trolley?”', '“Then she came past one day in her church hat, and stood in the queue like a stranger, and paid. She left a R5 tip. It’s in that jar. I’ll never spend it.”'] },
      { text: ['“I’m thinking about a second cart. Sea Point, by the wall, where the runners stop. But is it busy? Really busy, or just pretty?”'],
        favour: { text: 'Take the taxi to Sea Point, see how busy it is, then come back and tell her.', mark: 'see:sea', button: 'Tell her what you saw', thanks: '“Prams, runners and three people asking where the coffee is? Say that again. Slowly.”' } },
      { text: ['“The bank said no. Very politely, with a pen as a gift.”', '“So I’m doing it the other way. R20 in the tin for every flat white. It’ll take eleven months. I’ve written it on the inside of the lid.”'] },
      { text: ['“Look.” It’s a photo of a cart, half painted, in somebody’s garage. “My mother’s garage. She chose the green.”', '“She’s going to run it on Saturdays. In the hat. Coffee’s on me from now on, for you. For always.”'] },
    ],
  },
  nomvula: {
    name: 'Sis Nomvula', who: 'Runs the fruit stall on the square', gift: 'A new pair of gardening gloves', giftThanks: '“Now how did you know? The old ones have more hole than glove.”',
    perk: 'A naartjie in your hand whenever you chat: food +15.',
    small: ['“Not that one. That one’s for tomorrow. Take this one.”', '“You look thin. Do you eat? What do you eat?”', '“A mealie tells you when it’s ready. You just have to listen.”', '“When the south-easter comes I tie everything down, even my opinions.”'],
    parts: [
      { text: ['“I’m here at four in the morning, when the trucks come. The square is empty then. Just me, the pigeons and the cabbages.”', '“It’s the best part of the day, and I’m not telling anybody else about it.”'] },
      { text: ['“My grandmother grew mealies in the Eastern Cape. When I left she gave me a tin with seeds in it, and said, plant them where you stay.”', '“I stayed on the ninth floor. So I planted them on the ninth floor.”'] },
      { text: ['“My grandson Lwazi says the noon gun is just a recording. He’s seven. He’s very sure.”', '“I’m stuck here with the scale. You go and stand outside at twelve, and then you tell him.”'],
        favour: { text: 'Be out in the street when the noon gun goes, any day but Sunday, then tell Lwazi.', mark: 'gun', button: 'Tell Lwazi about the gun', thanks: 'Lwazi thinks about it. “Did you see the ball come out?” “There’s no ball.” “Then how do you KNOW?” Sis Nomvula laughs until she has to sit down.' } },
      { text: ['“There’s an open piece of ground behind the school. Broken bottles and a mattress. I asked the principal if I could have it.”', '“He said, have it for what? I said, sir, you’ll smell it before you see it.”'] },
      { text: ['“They came up. The mealies. My grandmother’s, from the tin.” She holds her hand at the height of her hip. “Lwazi’s whole class measures them every Friday.”', '“They want to put my name on a sign. I said put hers. But you, you never pay for a naartjie here again.”'] },
    ],
  },
  adams: {
    name: 'Mr Adams', who: 'Second Time Around, second-hand furniture', gift: 'A tin of beeswax polish', giftThanks: '“The proper stuff. My goodness. Do you know what they charge for this?”',
    perk: 'A fifth off everything at Second Time Around.',
    small: ['“Sit in it. A chair is not a painting.”', '“Every scratch on that table is somebody’s supper.”', '“They don’t make drawers like this. They don’t even make trees like this.”', '“I had a buyer for that lamp. But he said ‘retro’, so I said it was sold.”'],
    parts: [
      { text: ['“People think I sell furniture. I sell whatever was in the room when something happened.”', '“That armchair? A man proposed from it. Not on one knee, his knees were finished. From the chair.”'] },
      { text: ['“My family had a house once, on the other side of town. We were moved when I was nine. You’ve read about it, I expect.”', '“My mother could take one thing on the lorry with the beds. She took the kitchen table.” He is quiet for a while. “It didn’t fit in the new kitchen.”'] },
      { text: ['“I’m told there’s a green gate still standing at the top of the street, up by the last stop. My legs won’t do that hill now.”', '“If you’re ever up there, would you look at the mountain for me? From there you see all of it.”'],
        favour: { text: 'Walk to the top of Long Street, look at the mountain, then come and tell him about it.', mark: 'see:top', button: 'Tell him what you saw', thanks: '“No gate? No. Well. And the mountain?” You tell him. He closes his eyes, and nods at every part of it.' } },
      { text: ['“We lost the table in ’81. Sold, to pay for something. I’ve looked for it ever since. That’s how I got into this, if you want the truth.”', '“Forty years of other people’s tables. I turn every one of them over. We carved our names underneath, my sister and I.”'] },
      { text: ['He doesn’t say hello. He takes your sleeve and walks you to the back, where a table is lying on its top.', 'Two names, cut with a penknife, crooked. ISMAIL. RUWAYDA. “A deceased estate in Paarl,” he says. “It came with a box of forks.”', '“Take a fifth off anything you like. For good. I’ve found what I was looking for.”'] },
    ],
  },
}
export const PERSON_IDS = Object.keys(PEOPLE) as PersonId[]
