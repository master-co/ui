/**
 * What the lines of a quote come to. Every amount is a whole number of cents and every quantity a whole number of
 * hundredths, so nothing is added up in binary fractions. A server that prints the document can use the same module.
 */

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const NUMBER = String.raw`(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)`
const QUANTITY = new RegExp(`^${NUMBER}(?:\\s*([^\\d\\s.,].*))?$`)
const PRICE = new RegExp(`^\\$?\\s*${NUMBER}$`)
const SHARE = new RegExp(`^${NUMBER}\\s*%?$`)

const hundredths = (number) => Math.round(Number(number.replaceAll(',', '')) * 100)
const plain = (value) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value / 100)

export const money = (cents) => dollars.format(cents / 100).replace('-', '−')

/**
 * Each value as it is typed, and as it is written once it is saved. `read` gives nothing for words it cannot use,
 * and `ask` says what would do.
 */
export const VALUES = {
  name: {
    read: (text) => ({ text: text.trim() }),
    write: ({ text }) => text,
    ask: 'Say what this line is for.',
  },
  // “16 hours” is one value: how many, and of what.
  quantity: {
    read(text) {
      const [, count, unit = ''] = (text.trim() || '1').match(QUANTITY) ?? []
      return count && { count: hundredths(count), unit }
    },
    write: ({ count, unit }) => [plain(count), unit].filter(Boolean).join(' '),
    ask: 'Begin the quantity with a number, such as 16 hours.',
  },
  price: {
    read(text) {
      const [, cents] = (text.trim() || '0').match(PRICE) ?? []
      return cents && { cents: hundredths(cents) }
    },
    write: ({ cents }) => cents ? money(cents) : '',
    ask: 'Write the price in dollars and cents, such as 125.00.',
  },
  // “20%”, or “$300” off the line.
  discount: {
    read(text) {
      const [, share] = (text.trim() || '0').match(SHARE) ?? []
      if (share) return hundredths(share) <= 10000 ? { share: hundredths(share) } : undefined
      const [, cents] = text.trim().match(PRICE) ?? []
      return cents && { cents: hundredths(cents) }
    },
    write: ({ share, cents }) => cents ? money(cents) : share ? `${plain(share)}%` : '',
    ask: 'Write the discount as a share up to 100%, or as an amount such as $300.',
  },
}

/** What one line comes to: before its discount, and after it. A discount never takes more than the line. */
export function amount({ quantity, price, discount }) {
  const gross = Math.round(quantity.count * price.cents / 100)
  const off = discount.cents ?? Math.round(gross * discount.share / 10000)
  return { gross, net: gross - Math.min(off, gross) }
}

/** The sums under the lines. Tax is worked out once for each rate, on all it applies to, and not line by line. */
export function sums(lines) {
  const rates = new Map()
  for (const { net, rate } of lines) rates.set(rate, (rates.get(rate) ?? 0) + net)
  const taxes = [...rates].sort(([a], [b]) => b - a).map(([rate, of]) => ({ rate, of, tax: Math.round(of * rate / 100) }))
  const subtotal = lines.reduce((sum, { net }) => sum + net, 0)
  return { subtotal, taxes, total: taxes.reduce((sum, { tax }) => sum + tax, subtotal) }
}
