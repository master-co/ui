/**
 * Requests to Atlas in its three busiest regions. The 30 days are given once: the week is their last seven,
 * the week before it the seven before those, and December so far the sum of its own days, so whichever period
 * is chosen the figures agree.
 */
const thousand = (values) => values.map((value) => value * 1000)

const days = {
  Tokyo: thousand([660, 644, 633, 514, 501, 641, 648, 663, 642, 629, 514, 495, 642, 662, 656, 645, 633, 526, 502, 642, 665, 655, 656, 627, 515, 495, 640, 662, 657, 651]),
  Frankfurt: thousand([447, 438, 433, 356, 347, 456, 480, 489, 485, 483, 404, 393, 522, 541, 548, 552, 544, 461, 450, 572, 591, 594, 598, 596, 478, 455, 604, 688, 716, 722]),
  Virginia: thousand([516, 494, 487, 400, 385, 492, 510, 517, 497, 486, 391, 387, 496, 513, 515, 494, 481, 401, 376, 492, 496, 500, 489, 488, 392, 380, 491, 510, 499, 497]),
}

const months = {
  Tokyo: thousand([17400, 15900, 17800, 17500, 18100, 17700, 18300, 18200, 17900, 18500, 18050]),
  Frankfurt: thousand([3900, 3850, 4600, 5000, 5700, 6200, 7100, 7900, 8700, 10100, 11700]),
  Virginia: thousand([12900, 11800, 13300, 13000, 13600, 13400, 13900, 13800, 13600, 14100, 13900]),
}

/** The three busiest of the 14 regions in the order of the legend, each with the color it has everywhere in the product. */
export const regions = [
  { name: 'Tokyo', category: 'blue' },
  { name: 'Frankfurt', category: 'orange' },
  { name: 'Virginia', category: 'teal' },
]

export const sum = (values) => values.reduce((total, value) => total + value, 0)
const each = (read) => Object.fromEntries(regions.map(({ name }) => [name, read(name)]))
/** The 30 days run from 25 November to 24 December. */
const dates = Array.from({ length: 30 }, (_, index) => new Date(Date.UTC(2026, 10, 25 + index)))
const written = (options) => (date) => date.toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' })

export const periods = {
  week: {
    title: 'Frankfurt passed Tokyo on Tuesday',
    range: '18 to 24 Dec',
    against: 'the 7 days before',
    file: '2026-12-18-to-2026-12-24',
    step: 'Day',
    labels: dates.slice(-7).map(written({ weekday: 'short', day: 'numeric' })),
    values: each((name) => days[name].slice(-7)),
    before: each((name) => sum(days[name].slice(-14, -7))),
    // A line may start its scale above zero: the reader follows its slope, not its height from the foot.
    min: 300_000,
    marks: [{ at: 'Tue 22', label: 'Frankfurt passes Tokyo' }],
    // What the title and its mark speak of: with one of these hidden, neither is said.
    needs: ['Tokyo', 'Frankfurt'],
  },
  month: {
    title: 'Frankfurt caught up with Tokyo in 30 days',
    range: '25 Nov to 24 Dec',
    against: 'the 30 days before',
    file: '2026-11-25-to-2026-12-24',
    step: 'Day',
    labels: dates.map(written({ day: 'numeric', month: 'short' })),
    values: days,
    before: { Tokyo: 18_060_000, Frankfurt: 11_480_000, Virginia: 14_010_000 },
    min: 300_000,
    marks: [{ at: '22 Dec', label: 'Frankfurt passes Tokyo' }],
    needs: ['Tokyo', 'Frankfurt'],
  },
  year: {
    title: 'Frankfurt has tripled since January',
    range: '1 Jan to 24 Dec',
    against: 'the same days last year',
    file: '2026-01-01-to-2026-12-24',
    step: 'Month',
    labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    // December is not over: the chart dashes the line into it.
    partial: 11,
    marks: [{ at: 'Mar', label: 'Frankfurt expands' }],
    needs: ['Frankfurt'],
    values: each((name) => [...months[name], sum(days[name].slice(6))]),
    before: { Tokyo: 201_300_000, Frankfurt: 32_600_000, Virginia: 149_800_000 },
  },
}
