/**
 * The sums of an expense claim, without the page. Amounts are whole numbers in the smallest unit that is paid in:
 * cents for dollars, won for won. What is paid back is always in cents of a dollar.
 */

/** How many decimals an amount has in each currency, and what stands before it. */
export const currencies = {
  KRW: { digits: 0, sign: '₩', name: 'whole won', like: '174,000' },
  TWD: { digits: 0, sign: 'NT$', name: 'whole New Taiwan dollars', like: '1,250' },
  JPY: { digits: 0, sign: '¥', name: 'whole yen', like: '3,200' },
  USD: { digits: 2, sign: '$', name: 'dollars and cents', like: '112.00' },
}

/** What a claim may hold before somebody has to say why: a meal for each person, and anything without a receipt. */
export const limits = { meal: 3500, bare: 2500 }

/** An amount in figures: 174,000 or 112.00. */
export const figures = (amount, currency) => {
  const { digits } = currencies[currency]
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount / 10 ** digits)
}
export const money = (amount, currency = 'USD') => currencies[currency].sign + figures(amount, currency)

/** The amount somebody typed, or null when it is none: "174,000", "174 000" and "₩174000" are the same. */
export function read(text, currency) {
  const { digits } = currencies[currency]
  const plain = text.replace(/[\s,]|NT\$|[₩¥$]/g, '')
  if (!(digits ? /^\d{1,9}(\.\d{1,2})?$/ : /^\d{1,9}$/).test(plain) || !Number(plain)) return null
  const [whole, part = ''] = plain.split('.')
  return Number(whole + part.padEnd(digits, '0'))
}

/** The last rate that was set on or before a day. A Sunday has the rate of the Friday before it. */
export function rateOf(rates, currency, day) {
  const list = rates[currency]
  return list && (list.filter(([from]) => from <= day).at(-1) ?? list[0])
}

/** A receipt in cents of a dollar, rounded once. */
export function dollars({ amount, currency, day }, rates) {
  if (currency === 'USD') return amount
  return Math.round(amount * 100 / rateOf(rates, currency, day)[1] / 10 ** currencies[currency].digits)
}

/** The limit a receipt is over, with what it is over by, or null. */
export function over(receipt, rates) {
  if (receipt.amount === null) return null
  const cents = dollars(receipt, rates)
  const bare = !receipt.picture && cents > limits.bare
  const limit = bare ? limits.bare : receipt.kind === 'meal' ? limits.meal * receipt.people : Infinity
  return cents > limit ? { bare, limit, by: cents - limit } : null
}

/** An earlier receipt with the same amount in the same currency, at most three days apart, unless they were said to be two. */
export const twin = (receipt, all) => receipt.apart || receipt.amount === null ? null
  : all.slice(0, all.indexOf(receipt)).find((other) => !other.out && other.amount === receipt.amount && other.currency === receipt.currency && Math.abs(new Date(other.day) - new Date(receipt.day)) <= 3 * 864e5) ?? null

/** What is paid back for a receipt: all of it, or the limit where the person asked for no more. */
export const back = (receipt, rates) => receipt.amount === null ? 0 : receipt.capped && over(receipt, rates) ? over(receipt, rates).limit : dollars(receipt, rates)

/** Whether a receipt is in the sum: somebody looked at it, and it leaves nothing to ask. */
export const counted = (receipt, all, rates) => receipt.checked && !receipt.out && receipt.amount !== null && !twin(receipt, all) && (!over(receipt, rates) || receipt.capped || Boolean(receipt.why))
