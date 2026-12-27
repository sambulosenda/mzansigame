# Cape Town life game (working title)

Milestones 1 and 2 of the PRD: a walkable Long Street in the browser, built from real map data at true scale, and a week of life on it: a job, food, rent and a taxi ride.

## Run it

```sh
npm install
npm run dev      # http://localhost:5173
npm test
npm run build    # static files in dist/, works from any folder
```

WASD or arrows to walk, Shift to run, Space to jump, drag to look. On a phone, use the thumb joystick and the Run and Jump buttons.
`#view-1` to `#view-10` open the fixed viewpoints with no controls, for screenshots and the recognition test (`src/viewpoints.ts`).

## A week on Long Street

Two real seconds are one game minute while you walk. A week runs Monday to Sunday, and R1100 rent is due on Sunday night.

| Part | Where |
| --- | --- |
| Rules: time, needs, money, rent, sleep | `src/life/rules.ts`, pure functions so a server can run them later |
| Bargaining at the stall | `src/life/haggle.ts` |
| Orders and tips at the coffee cart | `src/life/coffee.ts` |
| Taxi loop up Long Street and down Loop Street, with seven stops | `src/life/route.ts`, `src/life/taxis.ts` |
| The ride seen from inside the taxi: the cabin, the driver, the passengers and the glide forward | `src/city/kombi.ts`, `src/life/Kombi.tsx`, and `src/friends/Mate.tsx` for friends in the seats |
| The taxi's shape, one outline for phones and computers. It is the real van's size: 5.38 m long, 1.88 m wide, 2.285 m high | `src/city/minibus.ts`, with the doorway, floor and lamps in `src/city/cab.ts` |
| The taxi's stickers: tape, flag ribbon, plates, owners' names, slogans and route cards. Every name and plate is made up | `src/city/livery.ts` |
| The Sea Point taxi: where it stands, how it pulls out and in | `src/life/bay.ts`, `src/life/FarTaxi.tsx` |
| Adderley Street: the second loop of traffic, the walks, sellers and customers | `buildPassing` in `src/life/route.ts`, `src/city/walks.ts`, `src/city/Bystanders.tsx` |
| How passers-by go round poles, trees and stalls | `src/city/weave.ts` |
| Crossing the road: the green man, people waiting for him, near misses, falls and the clinic | `src/city/robots.ts`, `src/city/kerbs.ts`, `src/player/road.ts`, `src/life/knocks.ts` |
| Loose things to kick, carry and throw, body falls, wind and waves: see [Physics](#physics) | `src/physics/`, `src/player/me.ts`, `src/player/walking.ts` |
| Drivers looking ahead for people and crates | `lookOut` in `src/life/taxis.ts` |
| People who stop you in the street, and what passers-by say | `src/life/moments.ts`, `src/life/chatter.ts`, `src/life/StreetMoments.tsx` |
| Three small tasks a day, and First Thursdays on Church Street | `src/life/tasks.ts`, `src/life/nights.ts`, `src/life/FirstThursday.tsx` |
| Room, stall, places to eat and stops on the map | `src/life/places.ts` |
| What the 3D scene adds | `src/life/World.tsx`, `src/life/room.ts` |
| Clothes and furniture: what they cost and do; haircuts, skin tones and starting outfits | `src/life/things.ts` |
| Creating a character before the first week or before joining friends | `src/ui/Creator.tsx`, `make` and `made` in `src/life/store.ts` |
| The first lessons on screen, alone and with friends | `src/ui/Coach.tsx` |
| Things to work towards over weeks: see [Long-term goals](#long-term-goals) | `src/life/path.ts`, `src/life/chapters.ts`, `src/life/stories.ts`, `src/life/grow.ts` |
| Screens | `src/ui/LifeHud.tsx`, `src/ui/LifePanel.tsx` |

Getting into a taxi starts you on the back seat, and the view glides forward to just behind the driver. The round button (or V) changes to the seat beside the driver, then to the street outside. Drag to look around. The Sea Point taxi stands at its sign. It drives off with you in it, the screen goes dark while the other place loads, and you drive the last stretch to the sign there. Either part can be skipped. Friends who ride together sit in the same taxi, and your seat is further back so you can see them.

Progress is saved in the browser's local storage under `long-street-life`. `tests/life.test.ts` plays 200 simulated weeks per playing style to keep the week fair: bargaining well once a day or working two shifts makes rent, and losing the room is never a dead end.

Prices, wages, the wording and the taxi route are guesses. The PRD asks for paid Capetonian reviewers before release.

Traffic, engines, hooters, crowds, birds, wind and the sea are real recordings from Wikimedia Commons. `src/sound/recordings.ts` lists each one with its author and licence, and `npm run city:sound` cuts them into `public/sound` (needs ffmpeg). Only public domain, CC0 and CC BY recordings are used, and the game's menu credits them. The tunes, footsteps and other small sounds are worked out in code (`src/sound/synth.ts`), which also stands in for any recording that fails to download. The big loops download when they are first heard, and not at all with the sound off.

Some people speak out loud, in voices made ahead of time with ElevenLabs. `src/sound/voices.ts` lists the lines, and each is said only where the same words are on the screen or by a seller calling out, and only by a man or a woman to match the voice. Everything else is still only read. To change the gaatjie's voice, set `GAATJIE` there to `a`, `b` or `c` and run `npm run city:voices` (needs ffmpeg). To add a line, list it there and in `pipeline/voices.ts`. A new original costs ElevenLabs credits and needs `ELEVENLABS_API_KEY` in the environment, never in a file. The originals are kept in `pipeline/voices`, so cutting them again is free.

There are 21 places to eat that you can walk into, each where the real one is and under its real name ([docs/places-to-eat.md](docs/places-to-eat.md)). `src/city/listing.ts` is the list, `src/city/eateries.ts` fits a room behind each front, `src/life/eatery.ts` and `src/life/dishes.ts` build what is inside, `src/life/eats.ts` holds the menus, and `src/life/Eateries.tsx` the people.

The biggest is Mama Africa, on the corner of Long and Pepper Street (11:00 to 22:00). `src/city/venue.ts` holds its walls and tables, `src/life/diner.ts` its inside, and `src/life/Restaurant.tsx` the people in it.

### People you meet

Up to three times a day, once each in the morning, the afternoon and the evening, someone on Long Street, Greenmarket Square or the Church Street mall calls out to you. Walk up and press Talk (E on a computer), and pick an answer. There are 26 meetings. Some come only with the south-easter, a power cut, a Friday, a Saturday or a Sunday, and some people remember what you said and look for you a few days later. Today shows where someone is waiting, and so does the map. Passers-by and taxi passengers also talk about the wind, the power, the hour and the day of the week.

All of this is for playing alone. The street shared with friends doesn’t have it yet. Everyone is invented, and [docs/people-you-meet.md](docs/people-you-meet.md) lists what a Capetonian should check before release.

### Long-term goals

Only in a week played alone. A shared street doesn't have any of this yet.

- **Six chapters** of four goals each (`chapters.ts`). `nextStep` tells the yellow arrow where to go once today's needs are met.
- **A stall of your own** on Greenmarket Square, then a shop on Long Street. Buy goods, sell them yourself, or hire someone who sells while you do other things. Hired help can't lose you money: wages and rent come out of the day's takings, never out of your pocket (`trade` in `grow.ts`).
- **Three homes** in the same building. If the bigger rent can't be paid, you go back to the first room before the dorm. The top floor can be bought, and then there is no more rent.
- **Five people**, each with a story in five parts (`stories.ts`). One chat a day and one gift a week count. Close friends each give something small, such as free taxi rides.
- **Raises** at each job, a **city book** of places, food and moments with a prize for each page that no shop sells, and **a new goal every week**.
- A **street party** on Church Street at the end, never on an evening with load-shedding.

What is kept is `path` in the saved life. Saves from before this start at chapter one, with their rents counted. `tests/goals.test.ts` plays 120 lives to the end. The middle one takes about 12 weeks when someone plays carefully, and about 23 when they play casually. These are simulated players, not real ones: `SHOW=1 npx vitest run tests/goals.test.ts` prints the week each chapter ends.

The people, their stories, the prices and the wording are invented, and need the same Capetonian review.

## The maps

The small round map in the corner turns with the view, so up is straight ahead. A tap, or M, opens the big one, where picking a place makes the yellow arrow and the blue line lead there instead of to the next goal. Both are drawn from the same street and building files as the 3D city, so there is nothing more to download.

| What | Where |
| --- | --- |
| Drawing streets, buildings and names from above | `src/map/chart.ts` |
| Which places show, the one picked, and the switch for the small map | `src/map/atlas.ts` |
| The way there, a few times a second | `src/map/Wayfinder.tsx`, `trail` in `src/life/guide.ts` |
| The two maps | `src/map/MiniMap.tsx`, `src/map/BigMap.tsx` |

The small map copies a picture of the streets that is only drawn again every 45 metres. With friends, purple dots show where they are.

When the arrow would send someone back because a parked car or a doorway hides the way on, `guide` covers the ground round them in points and looks again. With nothing pressing to do (`free` in `goal`), there is no arrow, and the yellow label opens the day's tasks.

## Sea Point

The Sea Point Promenade is a second place, reached by the Sea Point taxi at Long and Castle (R12, 25 game minutes) or from the menu when just looking around. Nothing of it is in the first download: `App.tsx` fetches `src/seapoint` and `public/seapoint` (about 190 KB) when someone goes there, and one place is drawn at a time.

| What | Where |
| --- | --- |
| Layout: wall, beaches, pools, lawns, flats, sea bed | `pipeline/seapoint.ts`, run with `PLACE=seapoint npx tsx pipeline/seapoint.ts` |
| Ground, steps, where people can walk | `src/seapoint/load.ts` |
| Paving, sea wall, kiosks, pines, barriers | `src/seapoint/build.ts` |
| Sea, sand, rocks, pool water, Robben Island | `src/seapoint/sea.ts` |
| Blocks of flats | `src/city/flats.ts` |
| Traffic, walkers, gulls, the clock while there | `src/seapoint/Promenade.tsx`, `Sound.tsx` |
| Going there and back, saves made there | `move`, `arrived`, `landed`, `rideTo` in `src/life/store.ts` |

`#sea:-2995,-745,15,0.06` stands at a point (x, z, compass bearing, tilt) with no controls, for screenshots.

## Table Mountain

A third place, reached by the Table Mountain taxi at Long and Dorp (R12, 25 game minutes) or from the menu when just looking around. It is two spots in one: the lower cable station on Tafelberg Road and the top, joined by the cable car. `App.tsx` fetches `src/mountain` and `public/mountain` (about 1.4 MB on a phone, 2.3 MB on a computer, as sent) when someone goes there. It isn't open to friends yet: `AREAS` in `src/friends/protocol.ts` leaves it out.

| What | Where |
| --- | --- |
| Land, sea bed, 34,000 homes, trees, lamps, pictures from space, paths and buildings | `pipeline/mountain.ts`, run with `PLACE=mountain npx tsx pipeline/mountain.ts` (add `top`, `ground`, `view` or `pictures` for a part) |
| Everything seen from above | `src/mountain/view.ts`, `Vista.tsx` |
| Ground and where people can walk | `src/mountain/load.ts`, `ground.ts` |
| Paths, walls, lookouts, upper station | `src/mountain/top.ts`, `stone.ts`, `plants.ts`, `signs.ts` |
| The Summit Café: its room, door and windows. The till, tables and guests are the ones Long Street uses (`src/life/Eateries.tsx`) | `src/mountain/cafe.ts` |
| People to talk to, once a day each, and what walkers say | `src/mountain/people.ts`, `standing.ts`, `Locals.tsx` |
| Going on foot, for nothing: from Long Street when the taxi fare is missing, and up or down Platteklip Gorge | `WALK`, `cantClimb` and `ridesDown` in `src/life/peak.ts`, `climb` in `src/life/store.ts` |
| Lower station and ticket cabins | `src/mountain/lower.ts` |
| The cable's line, the two cars and the turning floor | `src/mountain/cable.ts`, `Cableway.tsx` |
| Dassies; the bench, the clock and the sounds | `src/mountain/Dassies.tsx`, `Day.tsx` |
| Ticket, hours, wind and what a visit does for the player | `src/life/peak.ts` |

The rules follow the real cableway in December: first car up 07:30, last up 20:00, last down 21:00, and closed on days when the south-easter blows (`forecast` in `src/life/weather.ts`). The ticket is R265, the 2026 price for South Africans. A ride takes 80 seconds instead of five minutes, and can be skipped.

`#mountain:-1461,3896,255,0` stands at a point there (x, z, compass bearing, tilt) with no controls, for screenshots.

Within 2.5 km of the cable (1.5 km on phones) homes have eaves, chimneys and back rooms, all worked out in the shader from the same boxes: `homesGeometry` in `view.ts`. Dassies wear eight skins of fur, four on phones.

## Chapman's Peak Drive

A fourth place, and the only one with a car to drive. *Open Road Car Hire* on Long Street (invented) hires one out for R580, from 08:00 to 18:45, to someone who also has the R68 for the toll. That is the real toll for a light vehicle from June 2026. When just looking around, the menu goes there for nothing. The car starts at the Hout Bay end and can be given back at either end. It isn't open to friends: `AREAS` in `src/friends/protocol.ts` has no place for it. The car isn't kept in a saved week either, so whoever leaves halfway carries on at the hire office. `App.tsx` fetches `src/coast` and `public/coast` when someone goes there.

| What | Where |
| --- | --- |
| Land, road, hills, 9,000 homes and pictures from space | `pipeline/coast.ts`, run with `PLACE=coast npx tsx pipeline/coast.ts` (add `road`, `land`, `pictures` or `view` for a part) |
| The line of the road, its width, and measuring along it | `src/coast/road.ts` |
| Rock, plants and sea | `src/coast/land.ts`, `bushes.ts`, `water.ts` |
| Tar, lines, wall, canopy, half tunnel, catch fences, toll plaza and signs | `src/coast/built.ts` |
| The car, which is no real make | `src/coast/car.ts` |
| How it drives: grip, slides, the handbrake (Space, or the button on a phone) and crashes. Also the other traffic | `src/coast/steering.ts` |
| Tyre smoke, black marks and sparks | `src/coast/Skids.tsx` |
| The camera, the booms, the clock and the sounds | `src/coast/Drive.tsx` |
| Hire, toll, hours and what a visit does for the player | `src/life/coast.ts` |

The road follows the map for all 9.7 km, 167 m up at its highest, with the half tunnel, the canopy, the toll plaza and the lookout where they really are. Everything is measured as metres along the road and metres towards the sea, so the car can't leave it. Its coordinates have an origin of their own, `COAST` in `src/shared/coast.ts`.

`#coast:5300,3,0,0.1` parks the car 5,300 metres along and 3 metres towards the sea, with the view turned 0 degrees and a tilt, for screenshots. Add `?time=19.7` for the sunset.

## The opening

The start screen floats above Long Street with Table Mountain behind it: `src/player/Opening.tsx` glides the camera (`view.film`), and the player and their controls come in when someone starts. `index.html` shows a picture of the same view at once, before any of the game has loaded, and the game fades in over it. On a tall screen the glide is wide enough for the whole flat top of the mountain, and `tests/guide.test.ts` fails if a building gets in the way (`src/player/glide.ts`). After changing the glide's first position, the kombis or anything else in that view, draw the pictures again with `npm run dev` going: `npx -p playwright node pipeline/opening.mjs`.

A new player then stands on Greenmarket Square (`arrive` in `src/life/places.ts`), the only spot near work that sees most of the mountain. In front of them are Mama Nosipho, who greets them, Sis Nomvula's fruit stall, and a taxi whose gaatjie calls all day (`src/life/Filling.tsx`). That taxi never leaves.

## Photos

The camera button turns the view round to the player. The picture is drawn sharper than the screen, cropped, and given the street's name (`src/ui/Photo.tsx`, `src/ui/picture.ts`). On the game's own website a phone can hand the picture and the play link to WhatsApp together. Inside another page, as on claude.ai, browsers forbid that, so players save or copy the picture and WhatsApp opens with the link written. For such a build, say where people can play:

```sh
VITE_PLAY_LINK=https://your-game.example npx vite build
```

## The high-quality look

Computers get a richer picture on Long Street and the streets around it: light that bounces off walls and road, a sharp shadow round the player, reflections of the street in glass and puddles, wear and dirt, rounder cars, and a film-like finish. It lives in `src/fine`, which phones never download, and plugs into the street through `src/city/finish.ts`. Every shader change sits behind `FINE`, so switching the look off gives back the ordinary picture.

Phones have a lighter look of their own in `src/phone`, which computers never download: the new cars close up, furnished rooms behind windows (half the size, fewer steps), skin, beards and builds that differ, the mountain's cliffs, and warm light off the street guessed from which way a surface faces (`warmth.ts`) instead of followed. It adds about 0.15 MB to the download. `?look=plain` on a phone leaves it out, for comparing.

- **Menu**: "High-quality look" and "Street just after rain" on computers. `?look=plain` starts without it, `?rain` starts wet.
- **Slow computers**: `src/pace.ts` starts with no more than about 2.6 million dots, then lowers the sharpness until pictures take 21 milliseconds, then leaves out the lit air, grass blades and on-screen reflections, and only below about 33 frames a second goes back to the ordinary look. If drawing less changes nothing (a battery saver, say), it gives everything back. What worked is remembered in the browser for a week. Phones use the same steps for sharpness. "Show frame rate" in the menu says what is being drawn.
- **Far things**: moving vehicles are drawn in full within 45 metres and from a simpler shape beyond (`farCar`; on computers `src/fine/far.ts`, because `coarse` tears the detailed cars), parked cars get a third, blockier copy past 130, people and vehicles outside the picture are skipped (`src/city/sight.ts`), and moving shadows are drawn from the light bodies.
- **Work spread over pictures**: detailed tiles take 3 milliseconds a picture to build, and the block that light bounces in takes 2.
- **Behind the windows**: twelve shops and four upstairs rooms, furnished and photographed in Blender by `pipeline/rooms.py`. Each is one picture and how far away every dot in it is, and `src/fine/rooms.ts` follows your line of sight into it. Which room is behind which window goes by where the window is.
- **On the pavement**: plants, bags, boxes, tables, meters and manholes from `pipeline/clutter.py`, placed by `src/fine/dressing.ts` against walls, never by a mosque, a door or a stop. `src/fine/crowds.ts` adds people and `src/fine/walls.ts` drainpipes and air conditioners. Parked cars fill more bays. Friends on phones don't see any of these; everyone else on the street is in the same place for both.
- **People**: `src/fine/people.ts` gives everyone a head and build a little their own, lets light into skin, wets eyes, shines hair and grows beards. Hats and hair go through the same sum as the head under them. Seven more kinds of people (`MORE` in `src/city/loft.ts`) walk and talk among the rest, and their faces, suits and hair are in `public/fine/people-more.json`. `public/fine/people.webp` is the ordinary sheet twice as sharp, with everything in the same place, so make both again whenever `pipeline/people.py` changes.
- **Cars**: `src/fine/cars.ts` bends each shape from a few curves. Glass has its own surface (`LAYER.carGlass`): `src/fine/cabin.ts` follows your line of sight to seats, dashboard and wheel, and a driver on the right if the car is moving.
- **Shop light**: shop windows give off light in the bounced light (`SHOP` in `src/fine/voxels.ts`), faintly by day and strongly at night, and none during load-shedding.
- **Table Mountain**: `src/fine/cliffs.ts` shapes the cliffs, gullies and bush.
- **Where**: all of town and Sea Point. There the lawns grow blades of grass within 15 metres of the player (`src/fine/Grass.tsx`), and `src/fine/shore.ts` adds footprints and grains to the sand, broken foam, and reflections of what is on screen to the water.

## Testing a phone

"Test my phone" in the menu runs up Long Street for 30 seconds and times every frame (`src/player/Trial.tsx`). It shows a plain result and asks three questions (`src/ui/PhoneTest.tsx`), then writes a message the player can send on WhatsApp or copy (`src/ui/verdict.ts`). Nothing is stored or sent by the game. Smooth means 45 frames a second or more with hardly any late ones; okay means 25 or more.

## Playing with friends

Up to eight people on one street with a private link. They see each other walk, run, wave and use ready-made phrases, with the same time, weather, taxis and passers-by. They can take the taxi to Sea Point together: it stands at Long and Castle, waits a minute for others (`WAITS` in `src/friends/protocol.ts`), and leaves sooner if everyone is in or someone taps Go now. They can work at the coffee cart side by side (`src/ui/Cart.tsx`), each with their own customers, and the list of who is here shows what everyone earned that day. They can sell at Auntie Joy's stall the same way (`src/ui/Selling.tsx`), and up to four can work one taxi round together (`src/ui/Fares.tsx`): anyone calls for passengers or tells the driver to go, the fares are shared out between them, and everyone earns the same share, less any extra change they gave out. The driver goes on by himself if a crew stands at a stop too long, so the taxis behind aren't stuck. The server runs all of this (`cart` and `stall` in `server/street.ts`, and `server/rounds.ts`): it makes up the customers and works out the pay. What people earn goes into a life the server keeps, if it has a database (see below). There is no typing, no real money and no sign-in. It is off unless the build is told where its server is, so the one-player game doesn't change.

```sh
npm run friends:server                       # the server, on port 2567
npm run friends:build                        # the game with friends switched on, in dist-friends/
npx vite preview --outDir dist-friends       # open it, choose Play with friends
npx tsx server/pretend.ts <street code> 7    # seven pretend players for that street (WORK=crew or WORK=stall puts them to work)
```

| Part | Where |
| --- | --- |
| What is sent, the phrases and names, the shared clock | `src/friends/protocol.ts` |
| The street the server runs: places, traffic, checks on what players send | `server/street.ts` |
| Rounds in a taxi: who is in the crew, the stops, the fares and the pay | `server/rounds.ts` |
| Connections and reconnecting (Colyseus) | `server/room.ts`, `server/index.ts` |
| Smooth movement from ten updates a second | `src/friends/motion.ts` |
| Falls, busy hands and loose things, and who looks after each thing | `src/friends/pieces.ts`, `src/friends/bodies.ts`, `src/physics/friends.ts`, `server/loose.ts` |
| Friends' bodies and screens | `src/friends/Friends.tsx`, `src/ui/FriendsHud.tsx`, `src/ui/FriendsStart.tsx` |

The server refuses anyone moving faster than a run, and any name, phrase or garment that isn't on the lists. It doesn't yet check walls, the minibuses that drive round Long Street can't be ridden, and the cars on Adderley Street and Beach Road are each player's own.

Raise `VERSION` in `src/friends/protocol.ts` when the messages change, so a page from before is asked to refresh.

### Keeping people's lives

With `DATABASE_URL` set to a Postgres database, the server keeps each player's character and money, and makes its own tables in a schema called `game`. Without it, everything works but nothing is kept.

- **No sign-in.** Joining a street for the first time starts a life with R150, and puts a secret key to it in a cookie the page's scripts can't read. The database holds only the key's fingerprint. The game and the server must share one web address for this.
- **Another phone.** Menu, then "Get a come-back code". The code gives another browser a key of its own. A new code replaces the last one.
- **Every payment is written once.** The amount and the new balance are saved together under a number made when the money was earned, so trying again after a failure never pays twice. The game says "Saved" only once that is done. If the server dies on the spot, a payment it hadn't yet called saved can be lost.
- **One place at a time.** Joining with a life that is already on a street ends it there.
- **The week played alone** stays in the browser, with its own money.

| Part | Where |
| --- | --- |
| The tables, keys, codes and payments | `server/lives.ts` |
| Trying payments again until they are saved | `server/book.ts` |
| The web addresses under `/life` | `server/keeping.ts` |
| The browser's side | `src/friends/life.ts` |

`TEST_DATABASE_URL=postgres://… npm test` includes the tests that need a database, and `DATABASE_URL=postgres://… npx tsx server/crashtest.ts` kills the server ten times while people are being paid, then checks every balance (about two minutes). Use empty databases on your own machine for both.

The connection to a database elsewhere is encrypted, but its certificate is only checked if `DATABASE_CA` holds the certificate it is signed with.

### Putting it online

`npm run online:build` then `npm run online:start` serves the game and its shared streets from one web address, on `PORT`. The game connects back to wherever it was loaded from, so there is no address to set. Only pages from `SITES` (or `RENDER_EXTERNAL_URL`, which Render sets by itself) may open a street.

`render.yaml` sets this up on [Render](https://render.com/deploy?repo=https://github.com/sambulosenda/mzansigame/tree/claude/project-thread-hkreg0): free plan, Frankfurt. It follows the branch named in that file, so pushing there changes what players see and ends any game with friends in progress. `/health` says how many streets and players are on, so push when it says none. Things to know about the free plan:

- It sleeps after 15 minutes with nobody on it, and the next visitor waits about a minute.
- It has 5 GB of traffic a month. A phone downloads about 4.6 MB the first time, and playing with friends uses about 5 MB an hour each.
- Four full streets (32 pretend players) used about 5% of one processor core and 140 MB of memory on a development machine. Render's free processor is a tenth of a core, so `STREETS` is 4.

To keep the game and the server apart instead, build with `VITE_FRIENDS_SERVER=https://your-server.example` and set `SITES` on the server to the game's address.

## How the city is made

| Step | Command | What it does |
| --- | --- | --- |
| Fetch | `npm run city:fetch` | Downloads the area's raw map data to `data/raw` (about 600 MB, not committed) |
| Build | `npm run city:build` | Turns it into the small files in `public/city` (committed) |

The area is set in `pipeline/area.ts`. Behind a proxy, run fetch with `NODE_USE_ENV_PROXY=1`.

`pipeline/buildings.ts` is the only file that knows where building shapes and heights come from. Shapes are OpenStreetMap's. Heights are the City of Cape Town's 2023 laser survey; commercial use of that data is **not confirmed**, so set `USE_CITY_HEIGHTS` to `false` and rebuild to run on open sources only.

`pipeline/looks.ts` packs the scanned surfaces, sky and satellite picture into `public/looks`. `npm run city:phone` makes the smaller copies phones download, in `public/looks/phone`.

`pipeline/people.py` makes the people in `public/people`: bodies, faces, hair and clothes from [MakeHuman](https://static.makehumancommunity.org), posed for the walk in `src/city/gait.ts` and packed into one small file and one picture. It needs MakeHuman's data folder, for example from Ubuntu's `makehuman-data` package (not committed), and Python with numpy, scipy, pillow and fast-simplification: `python3 pipeline/people.py path/to/makehuman/data`. With `fine` after it, it makes the sharper sheet and the extra people for computers in `public/fine`. Hats, braids, locs and natural hair are shaped in that file too. The weave and print of cloth, and curls, are drawn by the shader in `src/city/cloth.ts`, so they cost no download.

### Physics

A small engine of our own, instead of a physics library: it needs no extra download type and runs in well under a millisecond a frame. It works in steps of a sixtieth of a second, each cut into eight, and only on things within 48 metres that aren't lying still.

| Part | Where |
| --- | --- |
| Boxes, balls, cones and limbs, joints, friction, wind and water | `src/physics/solver.ts` |
| What lies about, what it weighs, and where it stands each morning (never by a mosque) | `src/physics/things.ts` |
| What moves things: feet, cars, wind, the sea, friends | `src/physics/street.ts` |
| Drawing, sounds, splashes and skid marks | `src/physics/Loose.tsx` |
| A person who loses their footing: eleven limbs, joints that bend like people's, muscles that brace | `src/physics/ragdoll.ts` |
| A whole fall, up to standing again with recorded motion | `src/physics/fall.ts` |
| Building up speed, hills, the south-easter and wading | `src/player/walking.ts` |
| Jumping, on the spot and from a run | `src/player/jump.ts` |
| Passers-by who are knocked over, and heads that turn | `Crowd` in `src/city/Scene.tsx` |
| People who stand somewhere: they stagger and look round, or go down and walk back to their place | `src/city/standers.ts` |
| What feet can get onto and over | `topAt` and `clear` in `src/city/collider.ts` |
| Parked cars that rock and set off their alarm | `src/city/rocking.ts`, `Parked` in `src/city/Scene.tsx` |
| A view that trails, widens, swings round and shakes | `src/player/Player.tsx`, `jolt` in `src/player/me.ts` |
| Picking up, carrying and throwing, and its buttons | `src/player/me.ts`, `src/ui/Hands.tsx` |
| The height and pull of the sea, matching the water's shader | `src/seapoint/waves.ts` |

A car slower than `TRIPS` in `src/player/road.ts` only shoves; a faster one throws you. Falls are bloodless and everyone gets up. To add a thing, give it a weight, a shape and a `build` in `KINDS`, and place it in `scatter`. Everyone's list has to be the same and shorter than 255, because friends call things by their number in it; raise `VERSION` when it changes.

Running into someone at more than `TOPPLES`, or hitting them with something heavy, puts them on the ground; older people (`isElder` in `src/city/loft.ts`) and anyone near a mosque only stagger. A near miss gives no protection: the next car can still knock you down (`GRACE` in `src/player/road.ts`). The view does not shake or widen for people who asked their device for less movement.

Anyone who stands still is made with `standersIn(city).stand`, which keeps others from walking through them and says where to draw them. Mark them `steady` if they are at work or near a drop: then they only stagger.

A jump reaches anything whose top is up to about 75 cm above the ground: benches, dry-stone walls, rocks. Give a solid a `lid`, its real height, and people can get onto it; without one it is a wall. `footings` does that for everything drawn. Nobody can stand on people, cars or anything narrower than a hand.

With friends, whoever is nearest to a thing works out how it moves and tells the others ten times a second. The server only checks and remembers. Friends see each other jump and fall, but a passer-by who is knocked over and a car alarm are only on the screen of whoever did it.

### How people move

Walking, running, waiting, talking, sitting, eating and working are recordings of real people from Carnegie Mellon University's motion capture library, in [Bruce Hahne's BVH version](https://github.com/meshula/cmu-mocap). `python3 pipeline/motion.py path/to/cmu-mocap/data` cuts the clips listed in that file, fits them to our bodies and writes `public/people/motion.json` (about 0.2 MB to download). The recordings themselves are not committed.

`src/city/skeleton.ts` blends the clips for one person and keeps their feet from sliding, and `src/city/poses.ts` hands everyone's pose to the graphics card. To add a person, dress their shape with `manned`, give them a `Figure`, say what they are doing with `rest`, `stride` or `hands`, and call `draw` each frame. All people share the crowd material, so there is nothing else to set up. `src/city/gait.ts` only holds how long a stride is.

## How accurate it is

- Streets and building outlines are OpenStreetMap's, placed to within a few centimetres of their mapped position.
- **Most building heights are measured, but shared out.** Of the 1,849 buildings in the walkable area, 1,726 use the City's laser survey. The City often gives a whole terrace one height, so neighbours are told apart with satellite data. The other 123 are estimates or mapped values.
- **Most fronts are invented.** Position, footprint and height are real; windows, colours, shops and balconies follow rules for each street. A few well-known Long Street buildings are dressed to match photographs in `src/city/portraits.ts`. Shop names are always invented.
- The ground is a 30 m satellite model with buildings filtered out, so street slopes are approximate.
- Shopfronts, colours and landmark details are designed by rule, not copied from the real buildings.

## Map data licences

Files in `public/city`, `public/seapoint`, `public/mountain` and `public/coast` are data, not code, and carry their sources' terms.

| File | Source | Licence |
| --- | --- | --- |
| `buildings.json`, `streets.json`, `props.json` | OpenStreetMap contributors via Overture Maps; some outlines from Google and Microsoft; heights from the City of Cape Town and Google Open Buildings 2.5D Temporal | ODbL 1.0; City data under the City's open data terms |
| `ground.json`, `mountain.json` | Copernicus GLO-30, © DLR e.V. and Airbus Defence and Space GmbH, provided under COPERNICUS by the EU and ESA | Copernicus DEM licence |
| `public/coast/land.bin`, `road.json` | Ground contours from the City of Cape Town; the road from OpenStreetMap contributors via Overture Maps | City data under the City's open data terms, with the same open question about selling the game as the building heights; ODbL 1.0 |
| `public/coast/view.json`, pictures in `public/coast` | Copernicus GLO-30 and modified Copernicus Sentinel data 2026; homes and shore from Overture Maps | As above |
| `public/looks/aerial.jpg` | Contains modified Copernicus Sentinel data 2026 | Free with attribution |
| `public/fine`, everything else in `public/looks` | [Poly Haven](https://polyhaven.com) | CC0 |
| `trees.json`, `trees.webp`, `bark.webp` in `public/fine` | [Poly Haven](https://polyhaven.com) models `jacaranda_tree`, `tree_small_02` and `island_tree_02`, thinned out by `pipeline/trees.py` | CC0 |
| `cars.json` in `public/fine` | [Mazda 3 Hatchback vector](https://sketchfab.com/3d-models/4a169a5dec9f4407a47aa9b74f6bf5e4) and [Generic Electric sedan vector](https://sketchfab.com/3d-models/95f32d0d23bf4db48b1b28843385685f) by Antonis_zks, by way of [Objaverse](https://huggingface.co/datasets/allenai/objaverse); simplified, resized, badges and wheels left off by `pipeline/cars.py` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), credited in the menu |
| `public/people`, except `motion.json`, and `people*` in `public/fine` | [MakeHuman](https://static.makehumancommunity.org) base mesh, faces, clothes and hair | CC0, by MakeHuman's current licence. The Debian package of version 1.1.1 describes it differently, so this is on the list for the legal check |
| `src/city/listing.ts` | Positions and kinds of places to eat: [Overture Maps Foundation](https://overturemaps.org) places, release 2026-12-16.0 | CDLA-Permissive-2.0 |
| `public/people/motion.json` | [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu), created with funding from NSF EIA-0196217, converted by Bruce Hahne | Free for all uses, including in products that are sold. The recordings may not be resold by themselves |

The credits screen is in the game's menu and must stay reachable.
