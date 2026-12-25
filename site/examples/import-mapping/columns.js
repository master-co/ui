/**
 * What the server read from customers.csv: the names in the first line, the first values under each, the field
 * each was recognized as, and how many of its rows are empty.
 */
export const ROWS = 1284

export const COLUMNS = [
  { name: 'full_name', values: ['Emma Fischer', 'Daniel Ortiz', 'Aiko Mori'], field: 'Name', empty: 0 },
  { name: 'contact', values: ['emma@northwind.io', 'daniel@lumen.example', 'aiko@northwind.io'], field: '', looks: 'Email', kind: 'email', empty: 16 },
  { name: 'org', values: ['Northwind', 'Lumen', 'Northwind'], field: 'Company', empty: 41 },
  { name: 'tier', values: ['pro', 'hobby', 'pro'], field: 'Plan', kind: 'plan', empty: 0 },
  { name: 'signup', values: ['03/04/2026', '17/04/2026', '29/05/2026'], field: 'Customer since', kind: 'date', empty: 0, note: 'Read as day, month, year: 3 April 2026.' },
  { name: 'internal_note', values: ['call back in May', 'met in Berlin'], field: '', empty: 1102 },
]

/** The fields a row cannot go without, and the kind of value a field asks for. */
export const REQUIRED = ['Name', 'Email']
export const KINDS = { Email: ['email', 'email addresses'], Plan: ['plan', 'names of plans'], 'Customer since': ['date', 'dates'] }
