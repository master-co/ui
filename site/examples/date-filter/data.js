/**
 * What a server would answer: the deployments of one day, for any day asked for.
 *
 * The numbers are made up from the date alone, so a range shows the same figures on every visit and "today"
 * can be whatever day the page is opened on. A working day has thirty deployments at first and more as the
 * months go by, a weekend day a handful; a few in every hundred fail; a build takes a minute and a half or so.
 * Before the workspace's first deployment there is nothing, which is how a range ends up empty.
 */

/** The day Atlas Labs deployed for the first time, as `YYYY-MM-DD`. Nothing is recorded before it. */
export const first = '2025-03-03'

/** A number from 0 to 1 that depends on the two numbers given and on nothing else. */
function noise(day, salt) {
  let value = Math.imul(day ^ (salt * 0x9e3779b1), 0x85ebca6b)
  value ^= value >>> 15
  value = Math.imul(value, 0xc2b2ae35)
  value ^= value >>> 13
  return ((value >>> 0) % 10000) / 10000
}

/**
 * One day's deployments: how many, how many of them failed, and the seconds their builds took in all.
 * Null for a day before the first deployment.
 * @param {string} day `YYYY-MM-DD`
 * @returns {{ deployments: number, failed: number, seconds: number } | null}
 */
export function reading(day) {
  if (day < first) return null
  const [year, month, date] = day.split('-').map(Number)
  const number = Math.round(Date.UTC(year, month - 1, date) / 864e5)
  const weekday = new Date(Date.UTC(year, month - 1, date)).getUTCDay()
  const since = number - Math.round(Date.parse(first) / 864e5)
  // The team ships more as the months go by, less on a Friday and little on a weekend.
  const pace = weekday === 0 || weekday === 6 ? 4 : weekday === 5 ? 22 : 30
  const deployments = Math.round(pace * (1 + since / 700) * (0.78 + noise(number, 1) * 0.44))
  const failed = Math.round(deployments * (0.015 + noise(number, 2) * 0.05))
  const seconds = Math.round(deployments * (88 + noise(number, 3) * 26))
  return { deployments, failed, seconds }
}
