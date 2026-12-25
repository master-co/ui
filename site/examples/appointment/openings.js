/**
 * When Po-han can be booked. An application asks its server for this; here it is worked out from the week he
 * keeps, so the example always has a next free day. Every opening is an instant, written with Taipei's offset,
 * and never a clock time alone: the clock it is shown on is the visitor's.
 */
export const MINUTES = 30

/** The starts of a day, Monday to Friday, in Taipei. */
const STARTS = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30']

/** What is already taken, by the day of the week from Sunday. */
const TAKEN = [
  STARTS,
  ['09:00', '09:30', '14:30'],
  ['10:00', '11:30', '15:00', '15:30'],
  ['09:00', '14:00'],
  ['09:30', '10:00', '10:30', '11:00', '11:30', '16:00'],
  ['14:00', '14:30', '15:00', '15:30', '16:00', '16:30'],
  STARTS,
]

/** Days without calls whatever the week says, by month and day. */
const CLOSED = ['01-01']

/** The free starts from tomorrow on, for as many days as asked, as instants. */
export function openings(now, days) {
  // A day in Taipei as YYYY-MM-DD: the instant moved by the offset and read as UTC.
  const first = now.getTime() + 8 * 3600000 + 86400000
  return Array.from({ length: days }, (_, index) => new Date(first + index * 86400000)).flatMap((day) => STARTS
    .filter((start) => !TAKEN[day.getUTCDay()].includes(start) && !CLOSED.includes(day.toISOString().slice(5, 10)))
    .map((start) => new Date(`${day.toISOString().slice(0, 10)}T${start}:00+08:00`)))
}

/** The start somebody else takes while the visitor reads, so the answer to it can be seen: the last one of the visitor's first day. */
export const takenMeanwhile = (free, dayOf) => free.findLast((start) => dayOf(start) === dayOf(free[0]))
