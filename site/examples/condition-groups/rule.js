import { daysAgo } from './customers.js'

/**
 * The rule: conditions, and groups of conditions, that a customer meets or does not. This module has no part in the
 * page, so a server can keep, say and answer the same rule.
 *
 * A rule is `{ all, items }`. `all` says whether every item has to hold or any one of them. An item is a condition,
 * `{ field, test, value }`, or a group, `{ items }`, which always asks the other way round: inside a rule that wants
 * all of its items, a group wants any of its own. A group that asked the same as the rule around it would change
 * nothing, and what a group inside a group would say can be written with two levels.
 */

const number = (more) => ({ kind: 'number', inputmode: 'numeric', min: '0', ...more })
const days = number({ unit: 'days', min: '1' })
const count = (value, one, many = `${one}s`) => `${value} ${Number(value) === 1 ? one : many}`
/** A date on one line: the spaces in it do not break. */
const day = (value) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`)).replaceAll(' ', '\u00a0')

/**
 * What can be asked about a customer. `tests` are the comparisons the field allows: the words of the control, what kind
 * of value it needs, if any, what a customer is held to, and how it is said after “Customers who”.
 */
export const FIELDS = {
  plan: {
    label: 'Plan',
    choices: ['Hobby', 'Pro', 'Enterprise'],
    tests: {
      is: { label: 'is', needs: { kind: 'choice' }, holds: (have, want) => have === want, say: (value) => `are on ${value}` },
      not: { label: 'is not', needs: { kind: 'choice' }, holds: (have, want) => have !== want, say: (value) => `are not on ${value}` },
    },
  },
  deployed: {
    label: 'Last deployment',
    tests: {
      within: { label: 'in the last', needs: days, holds: (have, want) => have > daysAgo(want), say: (value) => `have deployed in the last ${count(value, 'day')}` },
      beyond: { label: 'not in the last', needs: days, holds: (have, want) => have <= daysAgo(want), say: (value) => `have not deployed in the last ${count(value, 'day')}` },
      after: { label: 'after', needs: { kind: 'date' }, holds: (have, want) => have > want, say: (value) => `last deployed after ${day(value)}` },
      before: { label: 'before', needs: { kind: 'date' }, holds: (have, want) => have < want, say: (value) => `last deployed before ${day(value)}` },
    },
  },
  minutes: {
    label: 'Build minutes',
    tests: {
      least: { label: 'at least', needs: number({ unit: '%' }), holds: (have, want) => have >= want, say: (value) => `have used at least ${value}% of their build minutes` },
      under: { label: 'less than', needs: number({ unit: '%', min: '1' }), holds: (have, want) => have < want, say: (value) => `have used less than ${value}% of their build minutes` },
    },
  },
  viewers: {
    label: 'Viewers',
    tests: {
      least: { label: 'at least', needs: number(), holds: (have, want) => have >= want, say: (value) => `have at least ${count(value, 'viewer')}` },
      under: { label: 'less than', needs: number({ min: '1' }), holds: (have, want) => have < want, say: (value) => `have fewer than ${count(value, 'viewer')}` },
      is: { label: 'exactly', needs: number(), holds: (have, want) => have === want, say: (value) => `have exactly ${count(value, 'viewer')}` },
    },
  },
  country: {
    label: 'Country',
    choices: ['Germany', 'Italy', 'Japan', 'Norway', 'Spain'],
    tests: {
      is: { label: 'is', needs: { kind: 'choice' }, holds: (have, want) => have === want, say: (value) => `are in ${value}` },
      not: { label: 'is not', needs: { kind: 'choice' }, holds: (have, want) => have !== want, say: (value) => `are not in ${value}` },
    },
  },
  newsletter: {
    label: 'Newsletter',
    tests: {
      yes: { label: 'is on', holds: (have) => have, say: () => 'get the newsletter' },
      no: { label: 'is off', holds: (have) => !have, say: () => 'do not get the newsletter' },
    },
  },
}

export const testOf = ({ field, test }) => FIELDS[field]?.tests[test]

/** Whether a condition is written to its end. One that is not has no part in the rule yet. */
export function whole(condition) {
  const { needs } = testOf(condition) ?? {}
  if (!testOf(condition)) return false
  if (!needs) return true
  const value = String(condition.value ?? '')
  if (needs.kind === 'choice') return FIELDS[condition.field].choices.includes(value)
  if (needs.kind === 'date') return /^\d{4}-\d{2}-\d{2}$/.test(value)
  return /^\d+$/.test(value) && Number(value) >= Number(needs.min)
}

/** The rule without what asks for nothing: the conditions half written and the groups that hold none. */
export function trim({ all, items }) {
  return {
    all,
    items: items.flatMap((item) => {
      if (!item.items) return whole(item) ? [item] : []
      const kept = item.items.filter(whole)
      return kept.length ? [{ ...item, items: kept }] : []
    }),
  }
}

const holds = (customer, condition) => testOf(condition).holds(customer[condition.field], testOf(condition).needs?.kind === 'number' ? Number(condition.value) : condition.value)
const joined = (all, items, meets) => (all ? items.every(meets) : items.some(meets))

/** Whether a customer meets a rule that `trim` has been over. A rule that asks for nothing is met by everybody. */
export function meets(customer, { all, items }) {
  return !items.length || joined(all, items, (item) => (item.items ? joined(!all, item.items, (each) => holds(customer, each)) : holds(customer, item)))
}

const listed = (parts, last) => parts.flatMap((part, i) => (i === 0 ? [part] : [i === parts.length - 1 ? ` ${last} ` : ', ', part]))

/**
 * The rule in one sentence, in pieces: words that join, as text, and conditions, as `{ words, item }`. Each item of a
 * rule with groups begins with “who” again, so what belongs together is heard: “Customers who are on Hobby, and who
 * either have at least 2 viewers or get the newsletter.”
 */
export function sentence({ all, items }) {
  if (!items.length) return ['Every customer.']
  const words = (item) => ({ words: testOf(item).say(item.value), item })
  const group = ({ items: held }) => {
    const lead = held.length < 2 ? '' : all ? 'either ' : held.length === 2 ? 'both ' : ''
    return [lead, ...listed(held.map(words), all ? 'or' : 'and')].filter(Boolean)
  }
  const parts = items.map((item) => (item.items ? group(item) : [words(item)]))
  const word = all ? 'and' : 'or'
  // Without a group of two or more there is only one kind of joining, and a plain list says it.
  if (items.length === 1 || parts.every((part) => part.length === 1)) return ['Customers who ', ...listed(parts, word).flat(), '.']
  return ['Customers who ', ...parts.flatMap((part, i) => [i === 0 ? '' : i === parts.length - 1 ? `, ${word} who ` : ', who ', ...part]).filter(Boolean), '.']
}

/** The same sentence as one text. */
export const said = (rule) => sentence(rule).map((piece) => piece.words ?? piece).join('')

/** One condition as its controls say it, “Plan is Hobby”, for the name of its row and of its buttons. */
export function named(condition) {
  const { needs, label } = testOf(condition) ?? {}
  if (!label) return 'A new condition'
  const value = () => (needs.kind === 'date' ? day(condition.value) : [condition.value, needs.unit].filter(Boolean).join(needs.unit === '%' ? '' : ' '))
  return [FIELDS[condition.field].label, label, needs && whole(condition) && value()].filter(Boolean).join(' ')
}
