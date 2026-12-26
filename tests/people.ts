/** Loads the real bodies and movements, the way the game does before it starts. */
import { readFileSync } from 'node:fs'
import { readPeople } from '../src/city/people'
import { readMotion } from '../src/city/skeleton'

readPeople(JSON.parse(readFileSync('public/people/people.json', 'utf8')))
readMotion(JSON.parse(readFileSync('public/people/motion.json', 'utf8')))
