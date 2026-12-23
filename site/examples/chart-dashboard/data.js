/**
 * A site's traffic over three periods. Each period holds everything the dashboard shows, so choosing one
 * changes the figures and the charts together and they always agree. A series names its category, and the
 * category, not its place in the list, decides its color.
 */
const days = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']
const months = ['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov']

export const periods = {
  week: {
    name: 'The last 7 days',
    visitors: ['12,480', '8.2%', true],
    signups: ['642', '3.1%', true],
    bounce: ['38.4%', '1.6 pts lower'],
    labels: days,
    fresh: [890, 760, 980, 1240, 1130, 1420, 1510],
    returning: [470, 380, 620, 710, 690, 820, 860],
    sources: [5240, 3870, 2120, 1250],
    pages: [4820, 3112, 2240, 1360, 948],
  },
  month: {
    name: 'The last 30 days',
    visitors: ['51,930', '12.4%', true],
    signups: ['2,718', '6.8%', true],
    bounce: ['39.1%', '0.4 pts higher'],
    labels: Array.from({ length: 30 }, (_, index) => (index < 17 ? `Oct ${index + 15}` : `Nov ${index - 16}`)),
    fresh: [990, 1040, 760, 680, 1090, 1160, 1200, 1270, 1230, 840, 730, 1130, 1210, 1270, 1320, 1250, 880, 770, 1180, 1300, 1350, 1420, 1330, 890, 760, 980, 1240, 1130, 1420, 1510],
    returning: [560, 600, 400, 350, 590, 630, 660, 700, 670, 430, 360, 640, 690, 720, 750, 710, 450, 390, 670, 740, 770, 810, 760, 470, 380, 620, 710, 690, 820, 860],
    sources: [21400, 16900, 8530, 5100],
    pages: [19840, 12760, 9310, 5620, 3980],
  },
  year: {
    name: 'The last 12 months',
    visitors: ['584,200', '31.0%', true],
    signups: ['28,940', '24.6%', true],
    bounce: ['41.7%', '2.9 pts lower'],
    labels: months,
    fresh: [29100, 29600, 30200, 30900, 31500, 31100, 31900, 32600, 32400, 33200, 33600, 33700],
    returning: [15600, 16000, 16300, 16600, 16900, 16800, 17200, 17600, 17400, 17800, 18100, 18100],
    sources: [238000, 196400, 97300, 52500],
    pages: [221500, 148200, 104700, 63900, 45100],
  },
}

export const sources = [
  { name: 'Search', category: 'blue' },
  { name: 'Direct', category: 'teal' },
  { name: 'Social', category: 'violet' },
  { name: 'Referral', category: 'amber' },
]

export const pages = ['Installation', 'Button', 'Dialog', 'Default theme', 'Command']
