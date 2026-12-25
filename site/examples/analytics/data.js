/**
 * Sign-ups over three periods, each with the one before it. The middle one is four weeks and not thirty days, so a
 * weekend is always read against a weekend. A period holds what its report says: the numbers and
 * the sentences read from them. Totals, shares and changes are not written here, they are counted from these.
 */
const days = (month, from, length, last) => Array.from({ length }, (_, index) => (from + index > last ? `${from + index - last} Dec` : `${from + index} ${month}`))

export const periods = {
  week: {
    span: '18 to 24 December 2026',
    name: 'The last 7 days',
    before: 'The 7 days before',
    than: 'in the 7 days before',
    answer: 'Not this week, and the holidays explain most of it. From Monday on, each day fell further behind the same day of the week before.',
    labels: days('Dec', 18, 7, 31),
    now: [151, 76, 68, 140, 133, 108, 55],
    then: [147, 84, 71, 163, 172, 159, 153],
    sourcesTitle: 'Every source fell, search the most',
    sources: { now: [274, 207, 151, 99], then: [381, 249, 191, 128] },
    ratesTitle: 'Fewer visitors, at the same rate',
    visitors: [20300, 26230],
    deployed: [61, 62],
  },
  month: {
    span: '27 November to 24 December 2026',
    name: 'The last 4 weeks',
    before: 'The 4 weeks before',
    than: 'in the 4 weeks before',
    answer: 'Yes. Three weeks of growth were enough to make up for the last one, which the holidays cut short.',
    labels: days('Nov', 27, 28, 30),
    now: [143, 80, 67, 156, 163, 162, 159, 147, 83, 70, 159, 168, 165, 160, 147, 84, 71, 163, 172, 159, 153, 151, 76, 68, 140, 133, 108, 55],
    then: [128, 66, 57, 135, 143, 140, 141, 127, 68, 60, 138, 147, 144, 143, 131, 70, 58, 141, 146, 150, 144, 134, 71, 63, 144, 149, 157, 154],
    sourcesTitle: 'Links from other sites brought most of the growth',
    sources: { now: [1392, 1055, 685, 430], then: [1366, 882, 679, 422] },
    ratesTitle: 'More visitors, and more of them sign up',
    visitors: [95740, 93070],
    deployed: [63, 60],
  },
  year: {
    span: 'December 2025 to November 2026',
    name: 'The last 12 months',
    before: 'The 12 months before',
    than: 'in the 12 months before',
    answer: 'Yes. Every month brought more people than the same month a year earlier: 627 more last December, 1,118 more this November.',
    labels: ['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'],
    now: [2389, 2636, 2731, 2928, 3001, 3124, 3088, 3292, 3270, 3510, 3569, 3601],
    then: [1762, 1879, 1945, 2068, 2127, 2229, 2207, 2316, 2287, 2418, 2462, 2483],
    sourcesTitle: 'Links grew the fastest, search still brings the most',
    sources: { now: [14806, 10397, 7402, 4534], then: [11085, 6089, 5688, 3321] },
    ratesTitle: 'Over a third more visitors, and more of them sign up',
    visitors: [1023820, 745760],
    deployed: [60, 54],
  },
}
