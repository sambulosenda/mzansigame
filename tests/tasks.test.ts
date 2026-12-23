import { describe, expect, it } from 'vitest'
import { GALLERIES, NIGHT, isFirstThursday, nightOpen } from '../src/life/nights'
import * as r from '../src/life/rules'
import { ALL, BONUS, LIFT, isDone, tasksFor } from '../src/life/tasks'
import { THINGS } from '../src/life/things'

const days = Array.from({ length: 12 * 7 }, (_, i) => ({ week: Math.floor(i / 7) + 1, day: (i % 7) + 1 }))
const meals = Object.values(r.MENUS).flat().map((m) => m.name)

describe('daily tasks', () => {
  it('gives three every day, and only asks for meals somebody sells', () => {
    for (const { week, day } of days) {
      const tasks = tasksFor(week, day)
      expect(tasks).toHaveLength(3)
      expect(new Set(tasks.map((t) => t.text)).size).toBe(3)
      for (const t of tasks) for (const m of t.marks) if (m.startsWith('eat:')) expect(meals).toContain(m.slice(4))
    }
  })
  it('never repeats the day before, and never asks for the noon gun on a Sunday, when it is silent', () => {
    days.forEach(({ week, day }, i) => {
      const texts = tasksFor(week, day).map((t) => t.text), before = i ? tasksFor(days[i - 1].week, days[i - 1].day).map((t) => t.text) : []
      expect(texts.filter((t) => before.includes(t))).toEqual([])
      if (day === 7) expect(tasksFor(week, day).flatMap((t) => t.marks)).not.toContain('gun')
    })
  })
  it('lifts your mood once for each, and pays the bonus once for all three', () => {
    let s = { ...r.newLife(3), mood: 40 }
    const cash = s.cash, marks = tasksFor(s.week, s.day).map((t) => t.marks.slice(0, t.need))
    marks.forEach((m, i) => { s = r.mark(s, ...m); expect(s.mood).toBe(40 + LIFT * (i + 1)) })
    expect(s.cash).toBe(cash + BONUS)
    expect(s.did).toContain(ALL)
    expect(s.stamps).toBe(1)
    expect(r.mark(s, ...marks.flat())).toBe(s)
    expect(r.mark(s, 'something else').cash).toBe(cash + BONUS)
    // A new day starts clean but keeps the stamp.
    expect(r.sleep(s)).toMatchObject({ did: [], stamps: 1 })
  })
  it('counts a meal the player really eats', () => {
    const week = days.find((d) => tasksFor(d.week, d.day)[1].marks[0] === 'eat:Roast mealie')!, s = { ...r.newLife(1), ...week, cash: 500 }
    const fed = r.eat(s, r.MENUS.fruit.find((m) => m.name === 'Roast mealie')!)
    expect(isDone(tasksFor(s.week, s.day)[1], fed.did)).toBe(true)
  })
})

it('turns away a save from a week that cannot be', () => {
  for (const week of [0, -1, 1.5]) expect(r.readLife(JSON.stringify({ ...r.newLife(1), week }))).toBeNull()
  expect(r.readLife(JSON.stringify(r.newLife(1)))).not.toBeNull()
})

describe('First Thursdays', () => {
  const night = { ...r.newLife(2), day: 4, time: NIGHT.opens, cash: 500, mood: 40 }
  it('comes once every four weeks, and is that day’s task', () => {
    expect(days.filter((d) => isFirstThursday(d.week, d.day))).toEqual([{ week: 1, day: 4 }, { week: 5, day: 4 }, { week: 9, day: 4 }])
    const two = r.visit(r.visit(night, 0), 2)
    expect(isDone(tasksFor(1, 4)[2], two.did)).toBe(true)
  })
  it('counts each gallery once, and only while it is open', () => {
    const once = r.visit(night, 0)
    expect(once.mood).toBeGreaterThan(night.mood)
    expect(r.visit(once, 0)).toBe(once)
    for (const s of [{ ...night, time: NIGHT.opens - 1 }, { ...night, time: NIGHT.closes }, { ...night, day: 5 }, { ...night, week: 2 }]) {
      expect(nightOpen(s.week, s.day, s.time)).toBe(false)
      expect(r.visit(s, 1)).toBe(s)
      expect(r.tipBand(s)).toBe(s)
    }
  })
  it('takes a tip for the band once, and never money you don’t have', () => {
    const tipped = r.tipBand(night)
    expect(tipped.cash).toBe(490)
    expect(r.tipBand(tipped)).toBe(tipped)
    const broke = { ...night, cash: 5 }
    expect(r.tipBand(broke)).toBe(broke)
  })
  it('sells a print of every picture on show', () => {
    for (const [g, { pictures }] of GALLERIES.entries()) for (const p of pictures) expect(THINGS.find((t) => t.id === p.id)).toMatchObject({ slot: 'print', gallery: g })
  })
})
