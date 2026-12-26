/** The customers of a small team, as a list would get them from its server. `last` is the day somebody last talked with them. */
export const PEOPLE = { yiching: 'Yi-ching Lin', kenta: 'Kenta Nakamura', pohan: 'Po-han Chen', misaki: 'Misaki Sato' }

/** Each state a customer can be in: its words, and the tone of its badge when somebody has to act. */
export const STATES = {
  failing: ['Builds failing', 'badge-danger'],
  late: ['Payment late', 'badge-warning'],
  ending: ['Trial ends soon', 'badge-info'],
  good: ['All good', ''],
}

export const CUSTOMERS = [
  { name: 'Northwind Trading', status: 'failing', owner: 'yiching', plan: 'Pro', seats: 12, last: '2026-12-25' },
  { name: 'Harbor Supply', status: 'late', owner: 'yiching', plan: 'Pro', seats: 18, last: '2026-12-02' },
  { name: 'Juniper Lane', status: 'failing', owner: 'yiching', plan: 'Pro', seats: 6, last: '2026-11-27' },
  { name: 'Orrin Press', status: 'ending', owner: 'yiching', plan: 'Pro', seats: 3, last: '2026-12-09' },
  { name: 'Vesper Radio', status: 'good', owner: 'yiching', plan: 'Enterprise', seats: 48, last: '2026-12-21' },
  { name: 'Fathom', status: 'failing', owner: 'pohan', plan: 'Enterprise', seats: 40, last: '2026-12-22' },
  { name: 'Meridian', status: 'good', owner: 'pohan', plan: 'Enterprise', seats: 85, last: '2026-12-10' },
  { name: 'Tidemark Tours', status: 'good', owner: 'pohan', plan: 'Pro', seats: 9, last: '2026-12-14' },
  { name: 'Fieldnote', status: 'late', owner: 'kenta', plan: 'Pro', seats: 7, last: '2026-12-16' },
  { name: 'Lumen', status: 'good', owner: 'kenta', plan: 'Enterprise', seats: 64, last: '2026-12-18' },
  { name: 'Linden Clinic', status: 'good', owner: 'kenta', plan: 'Pro', seats: 22, last: '2026-11-19' },
  { name: 'Palegrove Farm', status: 'good', owner: 'kenta', plan: 'Pro', seats: 4, last: '2026-12-08' },
]
