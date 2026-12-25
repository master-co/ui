/**
 * A repeat rule: `{ every, unit, days, monthly, from, ends, until, times }`. `days` are weekdays from 0 for
 * Sunday, `monthly` is `date` or `weekday`, and dates are local days at noon, so no clock change moves one.
 */
const DAY = 86400000
const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const PLACES = ['first', 'second', 'third', 'fourth', 'last']
const list = new Intl.ListFormat('en-GB', { type: 'conjunction' })

export const noon = (year, month, day) => new Date(year, month, day, 12)
export const parse = (text) => (/^\d{4}-\d\d-\d\d$/.test(text) ? noon(+text.slice(0, 4), +text.slice(5, 7) - 1, +text.slice(8)) : null)
export const iso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
export const between = (from, to) => Math.round((to - from) / DAY)
const shift = (date, days) => noon(date.getFullYear(), date.getMonth(), date.getDate() + days)
const lastOf = (year, month) => noon(year, month + 1, 0).getDate()

/** Which weekday of its month a day is: the first to the fourth, or the last when no more follow. */
export const place = (date) => (date.getDate() > 28 ? 4 : Math.floor((date.getDate() - 1) / 7))
export const placeWords = (date) => `the ${PLACES[place(date)]} ${NAMES[date.getDay()]}`

const ordinal = (day) => `${day}${day % 10 === 1 && day !== 11 ? 'st' : day % 10 === 2 && day !== 12 ? 'nd' : day % 10 === 3 && day !== 13 ? 'rd' : 'th'}`
/** A day some months do not have falls on their last one, as 29 February does in most years, and the words say so. */
export const dateWords = (date) => `the ${ordinal(date.getDate())}${date.getDate() > 28 ? ', or the last day' : ''}`

function* all(rule) {
  const { every, unit, from } = rule
  if (unit === 'day') for (let date = from; ; date = shift(date, every)) yield date
  if (unit === 'week') {
    // Weeks are counted from the Monday of the first one, so every second week is the same week for all its days.
    const monday = shift(from, -((from.getDay() + 6) % 7))
    const days = rule.days.map((day) => (day + 6) % 7).sort()
    for (let week = monday; ; week = shift(week, 7 * every)) for (const day of days) if (shift(week, day) >= from) yield shift(week, day)
  }
  for (let step = 0; ; step += unit === 'year' ? 12 * every : every) {
    const first = noon(from.getFullYear(), from.getMonth() + step, 1)
    const [year, month] = [first.getFullYear(), first.getMonth()]
    let day = Math.min(from.getDate(), lastOf(year, month))
    if (unit === 'month' && rule.monthly === 'weekday') {
      day = 1 + ((from.getDay() - first.getDay() + 7) % 7) + 7 * place(from)
      while (day > lastOf(year, month)) day -= 7
    }
    yield noon(year, month, day)
  }
}

/** The dates of a rule from a day on, up to a count and never past its end. A rule that ends after ten times counts them from its start. */
export function dates(rule, count, since = rule.from) {
  if (rule.unit === 'week' && !rule.days.length) return []
  const found = []
  let made = 0
  for (const date of all(rule)) {
    if (found.length >= count || (rule.ends === 'after' && made >= rule.times) || (rule.ends === 'on' && date > rule.until)) return found
    made++
    if (date >= since) found.push(date)
  }
  return found
}

/** The rule as a sentence. */
export function words(rule, long) {
  const { every, unit, from, days } = rule
  const how = every === 1 ? `every ${unit}` : every === 2 ? `every second ${unit}` : `every ${every} ${unit}s`
  const names = [1, 2, 3, 4, 5, 6, 0].filter((day) => days.includes(day)).map((day) => NAMES[day])
  const weekdays = names.length === 5 && !days.includes(0) && !days.includes(6)
  const on = unit === 'week' ? (names.length === 7 ? ', on every day' : ` on ${weekdays ? 'weekdays' : list.format(names)}`)
    : unit === 'month' ? ` on ${rule.monthly === 'weekday' ? placeWords(from) : dateWords(from)}`
    : unit === 'year' ? ` on ${from.getDate()} ${from.toLocaleString('en-GB', { month: 'long' })}${from.getMonth() === 1 && from.getDate() === 29 ? ', or the 28th' : ''}` : ''
  const end = rule.ends === 'on' ? `, until ${long(rule.until)}` : rule.ends === 'after' ? (rule.times === 1 ? ', once' : `, ${rule.times} times`) : ''
  return `${how}${on}${end}`
}
