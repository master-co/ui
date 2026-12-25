import { count } from './diff.js'

/** The versions this example shows, newest first. An application asks for a text when its version is opened. */
const first = 'You can ask for a refund within 14 days of a payment. Contact support and tell them why.\nWe answer within three working days.'
const address = 'You can ask for a refund within 14 days of a payment. Write to billing@atlas.dev from the address on the invoice, and say which invoice it is.\nWe answer within three working days. The money is back on your card in 5 to 10 days, depending on your bank.'
const yearly = `${address}\nA yearly plan is refunded for the months you have not used.`
const longer = yearly.replace('14 days', '30 days')
const sooner = longer.replace('three working days', 'one working day')

export const versions = [
  { id: 'v5', day: 'Today', time: '14:20', at: '2026-12-25T14:20', who: 'Yi-ching Lin', face: 'yiching-lin', text: sooner },
  { id: 'v4', day: 'Today', time: '11:05', at: '2026-12-25T11:05', who: 'Misaki Sato', face: 'misaki-sato', text: longer },
  { id: 'v3', day: 'Yesterday', time: '17:48', at: '2026-12-24T17:48', who: 'Misaki Sato', face: 'misaki-sato', text: yearly },
  { id: 'v2', day: 'Yesterday', time: '10:20', at: '2026-12-24T10:20', who: 'Mei-ling Wang', face: 'meiling-wang', text: address },
  { id: 'v1', day: 'Friday 18 December', time: '16:02', at: '2026-12-18T16:02', who: 'Mei-ling Wang', face: 'meiling-wang', text: first },
]

const days = { Today: 'today', Yesterday: 'yesterday', 'Friday 18 December': '18 December' }
export const when = (version) => version.now ? 'a moment ago' : `${days[version.day]} at ${version.time}`

/** How much a version changed, as the list says it: what it added and what it struck. */
export const size = (runs) => [['+', 'new'], ['−', 'gone']].map(([sign, kind]) => [sign, count(runs, kind)]).filter(([, number]) => number).map((part) => part.join('')).join(' ')

/** The same in words: “3 words added” and “1 struck”, or the one of the two there is. */
export function said(runs) {
  const some = [['added', 'new'], ['struck', 'gone']].map(([word, kind]) => [count(runs, kind), word]).filter(([number]) => number)
  return some.map(([number, word], i) => i ? `${number} ${word}` : `${number} ${number === 1 ? 'word' : 'words'} ${word}`)
}
