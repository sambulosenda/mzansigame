/**
 * The shared street's server. `npm run friends:server` starts it.
 * PORT (2567), STREETS (how many may be open at once, 20) and SITES (web addresses allowed to connect, separated by commas) come from the environment.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Server, matchMaker } from '@colyseus/core'
import { WebSocketTransport } from '@colyseus/ws-transport'
import { readCity } from '../src/city/data'
import { ROOM } from '../src/friends/protocol'
import { findPlaces } from '../src/life/places'
import { StreetRoom, host } from './room'
import { createStreet } from './street'

const read = (name: string) => JSON.parse(readFileSync(fileURLToPath(new URL(`../public/city/${name}.json`, import.meta.url)), 'utf8'))
const city = readCity({ ground: read('ground'), mountain: read('mountain'), buildings: read('buildings'), streets: read('streets'), props: read('props') })
const places = findPlaces(city), { ground: g } = city
// The same edge the player's own browser keeps to, and a little slack for rounding.
host.street = () => createStreet(places, { x0: g.x0 + 44, x1: g.x1 - 44, z0: g.z0 + 44, z1: g.z1 - 44 })
host.most = Number(process.env.STREETS) || 20

const sites = (process.env.SITES ?? '').split(',').map((s) => s.trim()).filter(Boolean)
const welcome = (origin: string | null) => !sites.length || (!!origin && sites.includes(origin))
matchMaker.controller.getCorsHeaders = (headers) => ({ 'Access-Control-Allow-Origin': welcome(headers.get('origin')) ? headers.get('origin') ?? '*' : sites[0], Vary: 'Origin' })
matchMaker.controller.exposedMethods = ['joinOrCreate', 'reconnect']

const server = new Server({
  greet: false,
  transport: new WebSocketTransport({
    // Nothing a player sends is bigger than their clothes.
    maxPayload: 4096, pingInterval: 5000, pingMaxRetries: 2,
    beforeUpgrade: (request) => (welcome(request.headers.get('origin')) ? undefined : new Response(null, { status: 403 })),
  }),
})
server.define(ROOM, StreetRoom).filterBy(['code'])
const port = Number(process.env.PORT) || 2567
await server.listen(port)
console.log(`The street is open on port ${port}`)
