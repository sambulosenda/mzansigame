/** Loads the real bodies, the way the game does before it starts. */
import { readFileSync } from 'node:fs'
import { readPeople } from '../src/city/people'

readPeople(new Uint8Array(readFileSync('public/people/people.bin')).buffer)
