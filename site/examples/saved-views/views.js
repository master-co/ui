/**
 * What a view is, apart from any page: a few filters, an order and the columns that are left out. A change is not
 * recorded as it happens. It is the difference between a view as it was saved and as it is now, so putting a filter
 * back by hand leaves no trace, and a view that somebody else saved meanwhile is compared with what it says today.
 */

/** Everything a view can say, in the order it is read, with the words for each value. A value without words says nothing. */
const SAYS = {
  status: { problem: 'with a problem', good: 'with everything in order' },
  owner: { yiching: 'looked after by you', kenta: 'looked after by Kenta Nakamura', pohan: 'looked after by Po-han Chen' },
  plan: { Pro: 'on Pro', Enterprise: 'on Enterprise' },
  sort: { name: 'by name', seats: 'most seats first', silence: 'longest silence first' },
}
const COLUMNS = { status: 'Status', owner: 'Owner', plan: 'Plan', seats: 'Seats', last: 'Last contact' }

/** @returns {[string, string][]} each thing a view says, with a key that stays the same when its words change */
const phrases = (view) => [
  ...Object.keys(SAYS).map((key) => [key, SAYS[key][view[key]] ?? '']),
  ...Object.keys(COLUMNS).map((key) => [`without ${key}`, view.without.includes(key) ? `${COLUMNS[key]} hidden` : '']),
]

/** A view in words, with what was struck and what was added: `[{ was, is }]`, where the two are equal if nothing changed. */
export function describe(saved, now = saved) {
  const before = phrases(saved)
  return phrases(now).map(([, is], index) => ({ was: before[index][1], is })).filter(({ was, is }) => was || is)
}

export const changed = (saved, now) => describe(saved, now).some(({ was, is }) => was !== is)

/** The rows a view shows, in its order. */
export function rows(all, view) {
  const by = {
    name: (a, b) => a.name.localeCompare(b.name),
    seats: (a, b) => b.seats - a.seats,
    silence: (a, b) => a.last.localeCompare(b.last),
  }[view.sort]
  return all
    .filter((row) => !view.status || (view.status === 'good') === (row.status === 'good'))
    .filter((row) => !view.owner || row.owner === view.owner)
    .filter((row) => !view.plan || row.plan === view.plan)
    .sort(by)
}
