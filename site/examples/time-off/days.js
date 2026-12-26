/**
 * The days of a leave, counted. Days are written `YYYY-MM-DD` and counted in UTC, so no reader's clock moves one.
 * This module has no part in the page: a server can count with it and arrive at the same number.
 */

/** The public holidays that fall on a working day, by date. Hand over those of the place each person works in. */
export const HOLIDAYS = {
  '2026-12-25': 'Constitution Day',
  '2027-01-01': 'New Year’s Day',
  '2027-02-04': 'Lunar New Year',
  '2027-02-05': 'Lunar New Year',
  '2027-02-08': 'Lunar New Year',
  '2027-02-09': 'Lunar New Year',
  '2027-02-10': 'Lunar New Year',
  '2027-03-01': 'Peace Memorial Day',
}

const DAY = 86400000
const at = (day) => Date.parse(`${day}T00:00Z`)
const iso = (time) => new Date(time).toISOString().slice(0, 10)

/** The day a number of days later, or earlier. */
export const shift = (day, by) => iso(at(day) + by * DAY)
/** Every day from one to another, both included. */
export const every = (from, to) => Array.from({ length: Math.round((at(to) - at(from)) / DAY) + 1 }, (_, index) => shift(from, index))
/** The day's place in the week, 0 for Monday to 6 for Sunday. */
export const weekday = (day) => (new Date(at(day)).getUTCDay() + 6) % 7
/** Why nobody works on a day: the name of the holiday, or `weekend`. Nothing on a working day. */
export const free = (day, holidays = HOLIDAYS) => holidays[day] ?? (weekday(day) > 4 ? 'weekend' : '')
/** Whether somebody is away on a day. */
export const away = (person, day) => person.away.some(([from, to]) => from <= day && day <= to)

/**
 * What a leave takes: `away`, the days from the first to the last; `weekends` and `holidays`, the ones that are free
 * anyway; `halves`, the ends that are worked for half a day, each with its day; `working`, the days it is about; and `taken`, the sum.
 */
export function count({ from, to, first = 'whole', last = 'whole' }, holidays = HOLIDAYS) {
  const days = every(from, to)
  const working = days.filter((day) => !free(day, holidays))
  const named = new Map()
  for (const day of days) {
    const name = free(day, holidays)
    if (name && name !== 'weekend') named.set(name, [...(named.get(name) ?? []), day])
  }
  // Away in the afternoon is at work until noon, and the other way around.
  const halves = [first !== 'whole' && [first === 'afternoon' ? 'until' : 'from', from], from !== to && last !== 'whole' && ['from', to]].filter(Boolean)
  return {
    away: days.length,
    weekends: days.filter((day) => free(day, holidays) === 'weekend').length,
    holidays: [...named],
    halves,
    working,
    taken: working.length - halves.length / 2,
  }
}

const written = (options) => {
  const format = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options })
  // A date keeps its number and its month on one line.
  return (day) => format.format(at(day)).replace(',', '').replace(/(\d) /, '$1\u00a0')
}
export const long = written({ weekday: 'long', day: 'numeric', month: 'long' })
export const short = written({ weekday: 'short', day: 'numeric', month: 'short' })
export const number = written({ day: 'numeric' })
export const list = (words) => new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(words)
const brief = written({ day: 'numeric', month: 'short' })
/** 28–31 Dec, 31 Dec – 5 Jan: as much as a bar has room for. */
export const range = (from, to) => (from === to ? brief(from) : from.slice(0, 7) === to.slice(0, 7) ? `${number(from)}–${brief(to)}` : `${brief(from)} – ${brief(to)}`)
/** Half a day, 1 day, 3.5 days. */
export const amount = (value) => (value === 0.5 ? 'half a\u00a0day' : `${value}\u00a0${value === 1 ? 'day' : 'days'}`)

/**
 * Who is here, in one sentence, from the working days of a leave: the days with the fewest people are what the one
 * who decides has to know. Returns the sentence, and whether a day is left with nobody.
 */
export function cover(team, working) {
  const here = working.map((day) => ({ day, names: team.filter((person) => !away(person, day)).map((person) => person.name) }))
  const fewest = Math.min(...here.map(({ names }) => names.length))
  const thin = here.filter(({ names }) => names.length === fewest)
  const days = thin.map(({ day }) => day)
  // Days in a row, a weekend between them or not, are said by the first and the last.
  const row = days.length > 2 && working.indexOf(days.at(-1)) - working.indexOf(days[0]) === days.length - 1
  const when = days.length > 1 && days.length === working.length ? 'on all of these days'
    : row ? `from ${long(days[0])} to ${long(days.at(-1))}`
    : days.length > 3 ? `on ${days.length} of these days` : `on ${list(days.map(long))}`
  if (fewest === team.length) return { words: working.length === 1 ? 'Everybody else is here.' : 'Everybody else is here on all of these days.', empty: false }
  if (!fewest) return { words: `Nobody is here ${when}.`, empty: true }
  const same = new Set(thin.map(({ names }) => names.join())).size === 1
  if (fewest === 1) return { words: `Only ${same ? thin[0].names[0] : 'one other person'} is here ${when}.`, empty: false }
  const missing = team.map((person) => person.name).filter((name) => !thin[0].names.includes(name))
  return { words: same ? `${list(missing)} ${missing.length === 1 ? 'is' : 'are'} away ${when}.` : `${fewest} of ${team.length} are here ${when}.`, empty: false }
}

/**
 * Draws who is away as rows of a gantt, over whole weeks from Monday. The scale counts days, and weeks once there are
 * more than three. A person who is not away keeps the row without a bar, so the chart is as tall for every choice.
 */
export function draw(chart, rows, from, to) {
  const start = shift(from, -weekday(from))
  const end = shift(to, 7 - weekday(to))
  const length = every(start, end).length - 1
  const unit = length > 21 ? 7 : 1
  chart.style.setProperty('--gantt-to', String(length / unit))
  const place = (day) => (every(start, day).length - 1) / unit
  const ticks = chart.querySelector('.gantt-ticks')
  ticks.replaceChildren(...Array.from({ length: length / unit }, (_, index) => {
    const tick = document.createElement('li')
    // Two weeks have room for every number; more have room for their Mondays.
    tick.textContent = length <= 14 ? number(shift(start, index)) : unit === 7 || index % 7 === 0 ? brief(shift(start, index * unit)) : ''
    // The narrowest chart keeps two of them.
    if (unit === 1 && index % (length > 14 ? 14 : 7)) tick.className = '(visibility:hidden)@container(--max-3xs)'
    return tick
  }))
  for (const { row, spans } of rows) {
    const span = spans.find(([first, last]) => first < end && last >= start)
    const bar = row.querySelector('.gantt-bar')
    // Hidden and not gone, so a row keeps its height where the name stands over the bar.
    bar.classList.toggle('(visibility:hidden)', !span)
    row.querySelector('[data-here]')?.toggleAttribute('hidden', Boolean(span))
    if (!span) continue
    const [first, last] = [span[0] < start ? start : span[0], span[1] >= end ? shift(end, -1) : span[1]]
    row.style.setProperty('--from', String(place(first)))
    row.style.setProperty('--to', String(place(last) + 1 / unit))
    // A bar too short for its dates keeps them for a screen reader and as its tooltip.
    const words = document.createElement('span')
    words.textContent = bar.title = range(...span)
    words.classList.toggle('sr-only', (place(last) + 1 / unit - place(first)) * unit / length < 0.22)
    bar.replaceChildren(words)
  }
}
