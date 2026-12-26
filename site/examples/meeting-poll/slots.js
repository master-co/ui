/**
 * What can be said about the times of a poll, without the page. An answer is 'yes', 'maybe' (if need be), 'no' or ''.
 * A time is a moment, and everybody reads it on their own clock.
 */

const words = ['nobody', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
export const word = (count) => words[count] ?? String(count)

/** Names in a sentence: "Kenta", "Kenta and Misaki", "You, Kenta and Misaki". */
export const names = (list) => new Intl.ListFormat('en-GB').format(list)

const parts = (moment, zone) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(moment)).map(({ type, value }) => [type, value]))
export const clock = (moment, zone) => { const { hour, minute } = parts(moment, zone); return `${hour}:${minute}` }
export const day = (moment, zone) => { const { weekday, day, month } = parts(moment, zone); return `${weekday} ${day}\u00a0${month}` }

/** The people who gave one answer for a time. */
export const who = (slot, people, answer) => people.filter((person) => (slot.answers[person.id] ?? '') === answer)

/**
 * The time to propose: the most yes, then the most who could come if need be, then the earliest. A time that somebody
 * cannot come to who is needed comes after all the others, and one that is taken is not in the running.
 */
export function best(slots, people) {
  const score = (slot) => [who(slot, people, 'no').some((person) => person.needed) ? 0 : 1, who(slot, people, 'yes').length, who(slot, people, 'maybe').length]
  return slots.filter((slot) => !slot.taken).sort((a, b) => {
    const one = score(a), two = score(b)
    return two[0] - one[0] || two[1] - one[1] || two[2] - one[2] || new Date(a.start) - new Date(b.start)
  })[0]
}

/** How a time suits everybody, in one sentence, and who is missing from it, in one or two more. */
export function verdict(slot, people, zone) {
  const yes = who(slot, people, 'yes').length
  const list = (answer, needed) => who(slot, people, answer).filter((person) => Boolean(person.needed) === needed).map((person) => person.name)
  const rest = []
  const say = (list, words) => { if (list.length) rest.push(`${names(list)} ${words}.`) }
  say([...list('maybe', true), ...list('maybe', false)], 'could come if need be')
  for (const name of list('no', true)) say([name], `${name === 'You' ? 'are' : 'is'} needed and cannot come`)
  say(list('no', false), 'cannot come')
  for (const name of list('', true)) say([name], `${name === 'You' ? 'are needed and have' : 'is needed and has'} not answered`)
  const open = list('', false)
  say(open, `${open.length > 1 || open[0] === 'You' ? 'have' : 'has'} not answered`)
  return {
    title: `${day(slot.start, zone)} at ${clock(slot.start, zone)} suits ${yes === people.length ? `all ${word(yes)}` : yes ? `${word(yes)} of ${word(people.length)}` : 'nobody'}.`,
    rest: rest.join(' ') || 'Everybody said yes.',
  }
}
