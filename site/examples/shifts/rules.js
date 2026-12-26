/**
 * A week of shifts, and what is wrong with it. A shift is `{ id, day, from, to, place, who }`: a day as `YYYY-MM-DD`,
 * two times as `HH:MM`, and the id of the person who works it, or nothing while nobody does. A shift that ends at or
 * before the time it begins ends on the next day. This module has no part in the page, so a server can ask the same.
 */

/** The hours a person has to have between the shifts of two days. */
export const REST = 11

const DAY = 1440
const clock = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
const at = (day) => Date.parse(`${day}T00:00Z`) / 60000

/** The minute a shift begins and the one it ends. */
export function span({ day, from, to }) {
  const start = at(day) + clock(from)
  const end = at(day) + clock(to)
  return [start, end > start ? end : end + DAY]
}

/** The hours of a shift. */
export const length = (shift) => (span(shift)[1] - span(shift)[0]) / 60
/** The hours of several. */
export const total = (shifts) => shifts.reduce((sum, shift) => sum + length(shift), 0)
/** Whether somebody is away on a day. */
export const away = (person, day) => person.away.some(([from, to]) => from <= day && day <= to)

const time = (minute) => `${String(Math.floor((minute % DAY) / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`

/**
 * What is wrong between the shifts of one person, in the order of the week: two at once, or too little rest between
 * two days. Each is said once, on the later shift. Hand over the last day of the week before as well.
 */
export function clashes(shifts) {
  const own = [...shifts].sort((one, other) => span(one)[0] - span(other)[0])
  return own.slice(1).flatMap((shift, index) => {
    const before = own[index]
    const [start, end] = span(shift)
    const last = span(before)[1]
    if (start < last) return { kind: 'overlap', shift, before, from: time(start), to: time(Math.min(end, last)) }
    const rest = (start - last) / 60
    return before.day !== shift.day && rest < REST ? { kind: 'rest', shift, before, rest } : []
  })
}

/** What would come of giving a shift to somebody: `away`, a clash, or nothing, and the hours of their week with it. */
export function fit(person, shift, shifts) {
  const own = shifts.filter(({ id, who }) => who === person.id && id !== shift.id)
  const clash = clashes([...own, shift]).find((each) => each.shift === shift || each.before === shift)
  return { away: away(person, shift.day), clash, hours: total([...own, shift]) }
}

const written = (options) => {
  const format = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options })
  return (day) => format.format(at(day) * 60000).replace(',', '').replace(/(\d) /, '$1\u00a0')
}
export const long = written({ weekday: 'long', day: 'numeric', month: 'long' })
export const weekday = written({ weekday: 'long' })
export const short = written({ weekday: 'short' })
export const number = written({ day: 'numeric' })
/** 10:30–16:00 */
export const times = ({ from, to }) => `${from}–${to}`
export const list = (words) => new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(words)
