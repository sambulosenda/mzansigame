/** Loads the real bodies, the way the game does before it starts. */
import { readFileSync } from 'node:fs'
import { readPeople } from '../src/city/people'

readPeople(JSON.parse(readFileSync('public/people/people.json', 'utf8')))
