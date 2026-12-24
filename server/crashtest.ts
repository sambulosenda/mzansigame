/**
 * Checks that no rand is lost or paid twice when the server is killed while people are being paid and spend it.
 * `DATABASE_URL=postgres://… npx tsx server/crashtest.ts [how many] [kills]`, with an empty database, never the real one: it starts and kills the server itself.
 * Half the players sell at the stall three times and then buy snacks until they are broke. The others start with the snacks. Each remembers what they were told was saved, and at the end the database must agree.
 */
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Client } from '@colyseus/sdk'
import pg from 'pg'
import { readCity } from '../src/city/data'
import { ROOM, VERSION, newCode, packMe } from '../src/friends/protocol'
import type { Mine, Sold, Welcome } from '../src/friends/protocol'
import { findPlaces } from '../src/life/places'
import { SHIFTS } from '../src/life/together'
import { FIRST_OUTFIT, FIRST_SELF } from '../src/life/things'

const many = Number(process.argv[2] ?? 16), kills = Number(process.argv[3] ?? 6), url = process.env.DATABASE_URL
if (!url || !/@(localhost|127\.0\.0\.1)[:/]/.test(url)) throw new Error('Set DATABASE_URL to an empty database on this machine')
const PORT = '2599', HOME = `http://localhost:${PORT}`, wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const read = (name: string) => JSON.parse(readFileSync(fileURLToPath(new URL(`../public/city/${name}.json`, import.meta.url)), 'utf8'))
const places = findPlaces(readCity({ ground: read('ground'), mountain: read('mountain'), buildings: read('buildings'), streets: read('streets'), props: read('props') }))

let server: ChildProcess, over = false
async function start() {
  server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, PORT, SITES: '' }, stdio: ['ignore', 'ignore', 'inherit'] })
  while (!(await fetch(`${HOME}/health`).then((r) => r.ok, () => false))) await wait(100)
}
const stop = (how: NodeJS.Signals) => new Promise<void>((done) => { server.once('exit', () => done()); server.kill(how) })

const code = Array.from({ length: Math.ceil(many / 8) }, newCode)
type Seen = { cookie: string; /** What they were told is safely saved, each time it changed. */ saved: number[]; /** Shifts and snacks, for the summary. */ shifts: number; snacks: number }
async function live(i: number, seen: Seen) {
  const look = { nick: [i % 12, 0] as [number, number], outfit: FIRST_OUTFIT, self: FIRST_SELF }
  while (!over) {
    try {
      if (!seen.cookie) {
        const r = await fetch(`${HOME}/life`, { method: 'POST', headers: { origin: HOME, 'content-type': 'application/json' }, body: JSON.stringify(look) })
        seen.cookie = r.headers.get('set-cookie')!.split(';')[0]
      }
      const client = new Client(HOME, { headers: { cookie: seen.cookie } }), room = await client.joinOrCreate(ROOM, { version: VERSION, code: code[i % code.length], ...look })
      room.reconnection.enabled = false
      let at: [number, number] | null = null, busy = false, here = true, me: Mine | null = null, ate = 0
      const note = (m: Mine) => { me = m; if (!m.saving && seen.saved.at(-1) !== m.cash) seen.saved.push(m.cash) }
      room.onMessage('*', () => {})
      room.onMessage('welcome', (w: Welcome) => { at = w.at; if (w.mine.kept) note(w.mine); else void room.leave() })
      room.onMessage('mine', note)
      room.onMessage('back', (to: [number, number]) => { at = to })
      room.onMessage('sold', (s: Sold) => {
        if (s.pay !== undefined) { seen.shifts++; busy = false }
        else setTimeout(() => { if (here) room.send('stall', s.sold ? 'stop' : { say: 'take' }) }, 420)
      })
      room.onLeave(() => { here = false })
      room.send('ready')
      while (here && !over) {
        await wait(100)
        if (!at || !here || !me) continue
        const { cash, shiftsToday } = me as Mine, work = busy || (shiftsToday < SHIFTS && (i % 2 === 0 || cash < 15)), [sx, sz] = places.spot(work ? 'stall' : 'fruit').at
        const gap = Math.hypot(sx - at[0], sz - at[1]), step = Math.min(gap, 0.6)
        if (gap > 2) at = [at[0] + ((sx - at[0]) / gap) * step, at[1] + ((sz - at[1]) / gap) * step]
        else if (work) { if (!busy) { busy = true; room.send('stall', 'start') } }
        else if (cash >= 15 && Date.now() - ate > 700) { ate = Date.now(); seen.snacks++; room.send('live', { eat: 'fruit', meal: 0 }) }
        room.sendBytes('me', packMe(0, at[0], at[1], 0, 5))
      }
      if (here) await room.leave()
    } catch { await wait(300) }
  }
}

await start()
const all: Seen[] = Array.from({ length: many }, () => ({ cookie: '', saved: [], shifts: 0, snacks: 0 })), lives = all.map((s, i) => live(i, s))
for (let i = 0; i < kills; i++) {
  await wait(20_000 + Math.random() * 3000)
  // Every other time it is asked to stop, as when a new version goes live. Otherwise it dies on the spot.
  const how = i % 2 ? 'SIGTERM' : 'SIGKILL'
  await stop(how)
  console.log(`${how} ${i + 1} of ${kills}`)
  await start()
}
await wait(20_000)
over = true
await Promise.all(lives)
await wait(1000)
await stop('SIGTERM')

const db = new pg.Client(url)
await db.connect()
const { rows } = await db.query(`select l.cash, sum(p.amount)::int as paid, count(*)::int as n, bool_and(p.right) as right from game.lives l
  join (select life, amount, cash = sum(amount) over (partition by life order by at) as right from game.payments) p on p.life = l.id group by l.id order by l.id`)
const { createHash } = await import('node:crypto')
let wrong = 0
for (const r of rows) if (r.cash !== r.paid || !r.right) { wrong++; console.log('Balance and record disagree', r) }
for (const s of all) {
  const { rows: [r] } = await db.query('select array(select p.cash from game.payments p where p.life = k.life order by p.at) as record from game.keys k where k.hash = $1', [createHash('sha256').update(s.cookie.split('=')[1]).digest('hex')])
  // Everything they were told is saved has to be in the record, in that order.
  let i = 0
  for (const p of r.record) if (p === s.saved[i]) i++
  if (i < s.saved.length) { wrong++; console.log(`Told ${s.saved[i]} was saved, but the record goes ${r.record}`) }
}
await db.end()
console.log(JSON.stringify({ lives: rows.length, payments: rows.reduce((a, r) => a + r.n - 1, 0), shifts: all.reduce((a, s) => a + s.shifts, 0), snacks: all.reduce((a, s) => a + s.snacks, 0), wrong }))
process.exit(wrong ? 1 : 0)
