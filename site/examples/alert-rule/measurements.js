/**
 * What was measured in the last fourteen days, one figure every five minutes. An application asks its server for the
 * same list; here it is made up, and comes out alike each time. A rule is tried on it by `rule.js`.
 */

/** Friday 11 December 2026 at midnight in Taipei. The last figure is of Thursday 24 December, just before midnight. */
export const START = Date.UTC(2026, 11, 10, 16)
export const STEP = 5 * 60 * 1000
const DAY = 24 * 12
const COUNT = 14 * DAY

/**
 * What a quiet day looks like: the lowest figure, how much a day adds to it, how much is chance, and how many short
 * peaks there are up to which height.
 */
const QUIET = {
  failed: { low: .12, day: .12, chance: .16, peaks: 34, peak: 1.85, busy: 1 },
  slow: { low: 118, day: 46, chance: 24, peaks: 26, peak: 330, busy: 1 },
  wait: { low: .2, day: .5, chance: .3, peaks: 22, peak: 2.4, busy: 1 }
}
const REGIONS = { frankfurt: 1, tokyo: .8, washington: .9, singapore: .7 }

/** What went wrong: from when, and one figure every five minutes. The day is that of December, in Taipei. */
const TROUBLE = {
  'failed frankfurt': [
    [12, '15:40', [2.6, 2.3]],
    [13, '03:10', [2.4, 3.1]],
    [17, '09:10', [1.7, 7.9, 8.4, 8.3, 7.6, 6.8, 5.2, 4.1, 3.4, 2.9, 2.4, 2.2, 1.6, 1.2, .9, 3.3, 4.6, 3.9, 2.7, 1.4, .8]],
    [21, '11:05', [2.8]],
    [23, '04:40', [3.4, 2.2]]
  ],
  'slow frankfurt': [
    [14, '20:15', [430, 465]],
    [17, '09:10', [240, 620, 880, 910, 860, 790, 740, 690, 610, 560, 520, 480, 430, 390, 350, 420, 510, 460, 380, 260]],
    [20, '02:30', [450]]
  ],
  'wait tokyo': [
    [14, '13:20', [2.8, 4.4, 5.7, 6, 5.6, 4.2, 3.1, 1.9]],
    [18, '10:30', [3.2]],
    [22, '10:15', [3.6, 3.1]]
  ],
  'failed singapore': [[19, '16:25', [2.1]]],
  'slow washington': [[16, '23:10', [520, 480, 440]]]
}

/** Chance that repeats itself: the same seed gives the same days. */
function chance(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const kept = new Map()

/** The figures of a measure in a region, oldest first. */
export function measured(measure, region) {
  const key = `${measure} ${region}`
  if (kept.has(key)) return kept.get(key)
  const next = chance([...key].reduce((sum, letter) => sum * 31 + letter.charCodeAt(0) | 0, 7))
  const { low, day, chance: noise, peaks, peak } = QUIET[measure]
  const share = REGIONS[region]
  // The day is busiest in the afternoon and quietest before the morning.
  const figures = Array.from({ length: COUNT }, (_, i) => (low + day * (1 - Math.cos(((i % DAY) / DAY - .13) * 2 * Math.PI)) / 2 + noise * next() ** 2) * share)
  for (let i = 0; i < Math.round(peaks * share); i++) figures[Math.floor(next() * COUNT)] = peak * share * (.35 + .65 * next() ** 1.4)
  for (const [date, time, values] of TROUBLE[key] ?? []) {
    const [hour, minute] = time.split(':').map(Number)
    values.forEach((value, i) => { figures[(date - 11) * DAY + hour * 12 + minute / 5 + i] = value })
  }
  kept.set(key, figures)
  return figures
}

/** What people reported in these days, and which measure should have shown it. */
export const REPORTED = {
  frankfurt: { name: 'the outage in Frankfurt', day: '17\u00a0December', began: Date.UTC(2026, 11, 17, 1, 12), measures: ['failed', 'slow'] },
  tokyo: { name: 'the trouble with builds in Tokyo', day: '14\u00a0December', began: Date.UTC(2026, 11, 14, 5, 20), measures: ['wait'] }
}
