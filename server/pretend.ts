/**
 * Pretend players, for testing a shared street without real people: `npx tsx server/pretend.ts <street code> [how many] [seconds]`.
 * They stroll up and down the pavement near the start, wave, talk, and one in four loses its connection now and then.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Client } from '@colyseus/sdk'
import { readCity } from '../src/city/data'
import { PHRASES, ROOM, VERSION, WAVE, newCode, packMe, unpack } from '../src/friends/protocol'
import type { Put, Welcome } from '../src/friends/protocol'
import { findPlaces } from '../src/life/places'
import { THINGS } from '../src/life/things'

const [code = newCode(), many = '7', seconds = '60'] = process.argv.slice(2)
const read = (name: string) => JSON.parse(readFileSync(fileURLToPath(new URL(`../public/city/${name}.json`, import.meta.url)), 'utf8'))
const city = readCity({ ground: read('ground'), mountain: read('mountain'), buildings: read('buildings'), streets: read('streets'), props: read('props') })
const { loop } = findPlaces(city), lengths: [number, number] = [loop.path.length, loop.cars.path.length]
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)]
const wear = (slot: string) => pick(THINGS.filter((t) => t.slot === slot)).id
const tally = { frames: 0, bytes: 0, sentBack: 0, said: 0, dropped: 0, returned: 0, ended: 0, driven: 0, latest: 0 }

async function pretend(i: number) {
  const ask = { version: VERSION, code, nick: [(i * 5) % 12, (i * 7 + 2) % 12], outfit: { top: wear('top'), legs: wear('legs'), shoes: wear('shoes'), hat: wear('hat') }, self: { shape: pick(['man', 'woman']), skin: i % 4 } }
  const room = await new Client(process.env.SERVER ?? 'http://localhost:2567').joinOrCreate(ROOM, ask)
  Object.assign(room.reconnection, { minUptime: 0, maxEnqueuedMessages: 0 })
  let me: { x: number; z: number; facing: number } | null = null, area = 0, d = 0, off = 0, way = i % 2 ? 1 : -1, last = 0
  const pace = i % 4 === 3 ? 4.6 : 1.5
  room.onMessage('welcome', (w: Welcome) => {
    area = w.area
    if (me) return
    me = { x: w.at[0], z: w.at[1], facing: w.facing }
    d = loop.stops[1].d
    const at = loop.path.sample(d)
    off = (me.x - at.x) * -at.dz + (me.z - at.z) * at.dx
    d += (me.x - at.x) * at.dx + (me.z - at.z) * at.dz
  })
  room.onMessage('frame', (b: Uint8Array) => {
    const f = unpack(b, lengths), now = performance.now()
    if (!f) throw new Error('A frame could not be read')
    tally.frames++; tally.bytes += b.length
    if (last) tally.latest = Math.max(tally.latest, now - last)
    last = now
  })
  room.onMessage('back', ([x, z]: [number, number]) => { tally.sentBack++; if (me) { me.x = x; me.z = z } })
  room.onMessage('said', () => { tally.said++ })
  room.onMessage('company', () => {})
  // They only know the way about on Long Street, so by the sea they stand still.
  room.onMessage('put', (p: Put) => { area = p.area; tally.driven++; me = { x: p.at[0], z: p.at[1], facing: p.facing } })
  room.onDrop(() => { tally.dropped++; last = 0 })
  room.onReconnect(() => { tally.returned++; room.send('ready') })
  room.onLeave(() => { tally.ended++ })
  room.send('ready')
  const steps = setInterval(() => {
    if (!me || room.reconnection.isReconnecting) return
    // Stand still a third of the time, as people do.
    const t = Date.now() / 1000 + i * 3, walking = !area && t % 15 > 5
    if (walking) {
      d += pace * 0.1 * way
      if (Math.abs(d - loop.stops[1].d) > 16 + i) way = d > loop.stops[1].d ? -1 : 1
      const at = loop.path.sample(d), x = at.x - at.dz * off, z = at.z + at.dx * off
      me = { x, z, facing: Math.atan2(at.dx * way, -at.dz * way) }
    }
    room.sendBytes('me', packMe(area, me.x, me.z, me.facing, walking ? pace : 0))
  }, 100)
  const talk = setInterval(() => room.send('say', Math.random() < 0.4 ? WAVE : Math.floor(Math.random() * PHRASES.length)), 4000 + i * 700)
  const cut = i % 4 === 1 ? setInterval(() => (room.connection.transport as unknown as { ws: WebSocket }).ws.close(4010), 17000) : undefined
  return () => { for (const t of [steps, talk, cut]) clearInterval(t); return room.leave() }
}

const stop: (() => Promise<unknown>)[] = []
for (let i = 0; i < Number(many); i++) stop.push(await pretend(i))
console.log(`${many} pretend players are on street ${code}`)
await new Promise((done) => setTimeout(done, Number(seconds) * 1000))
const early = tally.ended
await Promise.all(stop.map((s) => s()))
console.log(JSON.stringify({ ...tally, ended: early, latest: Math.round(tally.latest), kilobytesASecondEach: +(tally.bytes / Number(many) / Number(seconds) / 1000).toFixed(2) }))
process.exit(0)
