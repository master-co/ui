/**
 * Hours as people write them, and what a week of them comes to. Everything is counted in whole minutes, so nothing is
 * lost between 1:20 and 1.33. No part of it knows the page: a server can ask the same.
 */

const DAY = 24 * 60
const NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** Minutes from `1.5`, `1,5`, `1:30`, `90m`, `1h 30m` or `2h`. Nothing is 0, and what is no time of a day is null. */
export function read(text) {
  const typed = text.toLowerCase().replace(/\s+/g, '').replace(',', '.')
  if (!typed) return 0
  let minutes = null
  let match
  if ((match = /^(\d+):([0-5]\d)$/.exec(typed))) minutes = Number(match[1]) * 60 + Number(match[2])
  else if ((match = /^(\d+\.?\d*|\.\d+)(h|hrs?|hours?)?$/.exec(typed))) minutes = Math.round(Number(match[1]) * 60)
  else if ((match = /^(\d+)(m|mins?|minutes?)$/.exec(typed))) minutes = Number(match[1])
  else if ((match = /^(\d+)h([0-5]?\d)m?$/.exec(typed))) minutes = Number(match[1]) * 60 + Number(match[2])
  return minutes === null || minutes > DAY ? null : minutes
}

/** Why it could not be read. A number that is too large was most likely meant in minutes. */
export function reason(text) {
  const typed = text.trim()
  const large = /^\d+$/.test(typed) && Number(typed) > 24
  return large ? `A day has 24 hours. For minutes, write ${typed}m.` : 'Write hours as 1.5, 1:30 or 90m.'
}

/** Hours with a point where two decimals say it exactly, and hours and minutes where they do not. */
export const write = (minutes) => (minutes % 3 === 0
  ? String(Math.round(minutes / 0.6) / 100)
  : `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`)

export const words = (minutes) => `${write(minutes)} ${minutes === 60 ? 'hour' : 'hours'}`
export const add = (numbers) => numbers.reduce((sum, each) => sum + each, 0)
export const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`)

const date = (iso) => new Date(`${iso}T00:00Z`)
/** Monday is 0. */
export const weekday = (iso) => NAMES[(date(iso).getUTCDay() + 6) % 7]
export const long = (iso) => date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })

/** The week in a headline and a sentence: what is missing, and on which days. */
export function summary(days, totals, expected, today) {
  const [sum, whole] = [add(totals), add(expected)]
  const short = days.map((day, index) => ({ day, has: totals[index], of: expected[index] })).filter(({ has, of }) => has < of)
  if (sum > whole) return { title: `${words(sum - whole)} over`, line: `${words(sum)} in a week of ${write(whole)}.` }
  if (sum === whole) {
    return {
      title: `All ${words(whole)} are in`,
      line: short.length ? 'Some days have more and some less, and the week adds up.' : 'Every day has its hours.',
    }
  }
  const title = `${words(whole - sum)} missing`
  if (!sum) return { title, line: 'Nothing is written yet.' }
  const none = short.filter(({ has }) => !has)
  const some = short.filter(({ has }) => has)
  const parts = some.length > 2
    ? [`${list(some.map(({ day }) => weekday(day)))} are not full`]
    : some.map(({ day, has, of }, index) => `${weekday(day)} has ${index && some[0].of === of ? write(has) : `${write(has)} of ${words(of)}`}`)
  if (none.length) parts.push(`${list(none.map(({ day }) => weekday(day)))} ${none.length > 1 ? 'have' : 'has'} none${none.every(({ day }) => day >= today) ? ' yet' : ''}`)
  return { title, line: `${[parts.slice(0, -1).join(', '), parts.at(-1)].filter(Boolean).join(', and ')}.` }
}
