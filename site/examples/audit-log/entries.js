/**
 * The entries this example shows, newest first. `changes` is what was so before and after; a value that is a secret
 * is never among them. `fresh` marks the first time a person acted from a place. Times are those of the workspace,
 * whose zone is said under the table and written out in the file.
 */
const taipei = { place: 'Taipei', address: '203.0.113.24', device: 'Safari on macOS' }
const office = { place: 'Taipei', address: '203.0.113.24', device: 'Chrome on macOS' }
const lisbon = { place: 'Lisbon', address: '198.51.100.7', device: 'Firefox on Windows', fresh: true }

export const entries = [
  { id: 'log_5f81', at: '2026-12-25T15:31', who: 'yiching-lin', kind: 'Secrets', did: 'Showed the value of API_KEY', where: 'Marketing site, production', from: taipei, changes: [], note: 'Nothing was changed. The value was in the open for 14 seconds.' },
  { id: 'log_5f6c', at: '2026-12-25T14:58', who: 'misaki-sato', kind: 'Access', did: 'Changed the role of Ji-hoon Park', where: 'Atlas Labs', from: office, changes: [['Role', 'Member', 'Release manager']] },
  { id: 'log_5f13', at: '2026-12-25T10:12', who: 'misaki-sato', kind: 'Flags', did: 'Turned on region-pricing', where: 'Marketing site, production', from: office, changes: [['Flag', 'Off', 'On'], ['Share of visitors', 'None', '25%']] },
  { id: 'log_5ea2', at: '2026-12-25T03:19', who: 'haruto-takahashi', kind: 'Access', did: 'Created the API key “Backup”', where: 'Atlas Labs', from: lisbon, changes: [['Key', 'None', 'atl_live_…e07c'], ['Scopes', 'None', 'read, deploy'], ['Expires', 'None', 'Never']] },
  { id: 'log_5ea0', at: '2026-12-25T03:17', who: 'haruto-takahashi', kind: 'Access', did: 'Signed in with a password', where: 'Atlas Labs', from: lisbon, changes: [['Place', 'Taipei, on 24 Dec', 'Lisbon'], ['Device', 'Chrome on macOS', 'Firefox on Windows']] },
  { id: 'log_5d47', at: '2026-12-24T16:05', who: 'yiching-lin', kind: 'Billing', did: 'Changed the card', where: 'Atlas Labs', from: office, changes: [['Card', 'Ending 4242', 'Ending 1881'], ['Expires', '12 / 2026', '08 / 2030']] },
  { id: 'log_5c90', at: '2026-12-23T09:41', who: 'yiching-lin', kind: 'Access', did: 'Asked everyone for two-step sign-in', where: 'Atlas Labs', from: taipei, changes: [['Two-step sign-in', 'Optional', 'Required from 1 Jan 2027']] },
  { id: 'log_58e3', at: '2026-12-18T09:20', who: 'jihoon-park', kind: 'Flags', did: 'Turned on passkey-signup', where: 'Marketing site, production', from: office, changes: [['Flag', 'Off', 'On'], ['Share of visitors', 'None', '5%']] },
]

export const people = { 'yiching-lin': 'Yi-ching Lin', 'misaki-sato': 'Misaki Sato', 'haruto-takahashi': 'Haruto Takahashi', 'jihoon-park': 'Ji-hoon Park' }
export const kinds = ['Access', 'Secrets', 'Flags', 'Billing']

/** The day in words and the minute, as a list of the last week needs them. */
export function when({ at }) {
  const [day, minute] = at.split('T')
  return `${{ '2026-12-25': 'Today', '2026-12-24': 'Yesterday' }[day] ?? `${Number(day.slice(8))} Dec`} ${minute}`
}

/** What is left of the log, said as a sentence: the question that was asked of it. */
export function question(count, { who, kind, fresh }) {
  const parts = [`${count} ${count === 1 ? 'entry' : 'entries'}`, kind && `about ${kind.toLowerCase()}`, who && `by ${people[who]}`, fresh && 'from a new place'].filter(Boolean)
  return `${parts.join(' ')} since 18 Dec 2026`
}

/** A spreadsheet runs a cell that begins with one of these as a formula, and part of an entry is what someone typed. */
const cell = (value) => `"${String(value).replace(/^[=+\-@\t\r]/, "'$&").replaceAll('"', '""')}"`
export const table = (list) => [
  ['id', 'time', 'person', 'kind', 'action', 'on', 'place', 'address', 'device', 'before', 'after'],
  ...list.map((entry) => [entry.id, `${entry.at}+08:00`, people[entry.who], entry.kind, entry.did, entry.where, entry.from.place, entry.from.address, entry.from.device, entry.changes.map(([name, before]) => `${name}: ${before}`).join('; '), entry.changes.map(([name, , after]) => `${name}: ${after}`).join('; ')]),
].map((line) => line.map(cell).join(',')).join('\r\n')
