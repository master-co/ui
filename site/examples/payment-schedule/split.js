/**
 * A total in whole cents, parted so that the parts are always the total. Shares are hundredths of a percent. A
 * server that writes the invoices can use the same module, so what was agreed is what is asked for.
 */

const dollars = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const percent = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const NUMBER = /^\$?\s*(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*%?$/

export const figures = (cents) => dollars.format(cents / 100)
export const money = (cents) => `$${figures(cents)}`
export const share = (hundredths) => percent.format(hundredths / 100)
export const sum = (numbers) => numbers.reduce((all, each) => all + each, 0)

/** What was typed, in hundredths: of a percent for a share, of a dollar for an amount. Nothing for anything else. */
export function read(text) {
  const [, number] = text.trim().match(NUMBER) ?? []
  const hundredths = number && Math.round(Number(number.replaceAll(',', '')) * 100)
  return hundredths || undefined
}

export const portion = (total, hundredths) => Math.round(total * hundredths / 10000)

/** A total parted by weights, such as 30, 40 and 30. What does not divide is on the last part. */
export function split(total, weights) {
  const parts = weights.map((weight) => Math.floor(total * weight / sum(weights)))
  parts[parts.length - 1] += total - sum(parts)
  return parts
}

/** The share of each part. Once the parts are the whole, the shares are 100% too: the last one takes what rounding left. */
export function shares(total, parts) {
  const each = parts.map((cents) => Math.round(cents / total * 10000))
  if (sum(parts) === total) each[each.length - 1] += 10000 - sum(each)
  return each
}

/** The cents that rounding the shares has left over or taken twice: fewer than there are parts, on shares that make 100%. */
export function rest(total, parts) {
  const left = total - sum(parts)
  return Math.abs(left) < parts.length && sum(parts.map((cents) => Math.round(cents / total * 10000))) === 10000 ? left : 0
}
