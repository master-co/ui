/* What a server would say about its backups, made up for the preview: a shop's database, backed up every night. */

const DAY = 864e5

/** The present of the preview: Friday 25 December 2026, 11:22 in Taipei. */
export const NOW = Date.parse('2026-12-25T11:22:00+08:00')
/** The oldest night that is kept. It is thrown away once it is 35 days old. */
export const FIRST = Date.parse('2026-11-21T03:00:00+08:00')
export const NIGHTS = 35

/** What each table holds at this moment. */
export const LIVE = { orders: 18412, customers: 6207, products: 148 }

/** The orders that came in after each night's backup and before the next one, by the day of the week, from Sunday. */
const BUSY = [131, 142, 150, 147, 156, 163, 138]

/**
 * The restore points, from the oldest to last night's. Each says when it was made, how large it is and what has come
 * since: orders and customers that are not in it, products that have changed. Last night's failed and holds nothing.
 */
export const points = Array.from({ length: NIGHTS }, (_, night) => {
  const at = FIRST + night * DAY
  if (night === NIGHTS - 1) return { at, failed: 'The storage in Tokyo did not answer.' }
  let orders = 58
  for (let later = NIGHTS - 2; later >= night; later--) orders += BUSY[new Date(FIRST + later * DAY + 288e5).getUTCDay()]
  return {
    at,
    size: (2.14 - (NIGHTS - 2 - night) * 0.011).toFixed(1),
    since: { orders, customers: Math.round(orders * 0.145), products: Math.min(61, Math.round((NIGHTS - 1 - night) * 1.6 + 4)) },
  }
})

/** The last point that was restored to see whether it can be: the one of Monday 21 December. */
export const TESTED = 30
