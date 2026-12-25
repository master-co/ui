/**
 * The customers of Atlas, 1,268 of them, made the same way each time: the example writes a real file, so it needs
 * real rows to write. An application asks its server for the file and never builds one in the page.
 */
const FIRST = ['Emma', 'Daniel', 'Aiko', 'Lena', 'Marco', 'Priya', 'Jonas', 'Chloe', 'Minho', 'Sofia', 'Yusuf', 'Hana', 'Peter', 'Ines', 'Omar', 'Greta', 'Tomas']
const LAST = ['Fischer', 'Ortiz', 'Mori', 'Berg', 'Rossi', 'Nair', 'Weber', 'Martin', 'Seo', 'Lindgren', 'Demir', 'Ito', 'Novak', 'Duarte', 'Haddad', 'Keller', 'Silva', 'Brandt', 'Okafor']
const COMPANIES = [['Northwind', 'northwind.io', 'Germany'], ['Lumen', 'lumen.example', 'Spain'], ['Fieldnote', 'fieldnote.example', 'Japan'], ['Harbor', 'harbor.example', 'Norway'], ['Juniper Lane', 'juniperlane.example', 'Italy']]

export const CUSTOMERS = Array.from({ length: 1268 }, (_, index) => {
  const [first, last] = [FIRST[index % FIRST.length], LAST[index % LAST.length]]
  const [company, domain, country] = COMPANIES[index % COMPANIES.length]
  // One day earlier for each customer, from 18 December 2026.
  const since = new Date(Date.UTC(2026, 11, 18 - index)).toISOString().slice(0, 10)
  // Every sixth is on Pro and a few are on Enterprise; the rest are on Hobby.
  const plan = index % 33 === 5 ? 'Enterprise' : index % 6 === 0 ? 'Pro' : 'Hobby'
  return { name: `${first} ${last}`, email: `${first}.${last}${index < 323 ? '' : Math.floor(index / 323) + 1}@${domain}`.toLowerCase(), company, plan, since, country }
})

/**
 * The rows as the text of a file. In a CSV a value with a comma, a quote or a line break is quoted, as RFC 4180 has
 * it, and one that a spreadsheet would run as a formula begins with an apostrophe instead: a customer types their
 * own name, and somebody else opens the file.
 */
export function write(rows, columns, format) {
  const picked = rows.map((row) => Object.fromEntries(columns.map((column) => [column, row[column]])))
  if (format === 'json') return JSON.stringify(picked, null, 2)
  const cell = (value) => {
    const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
  }
  // The mark in front tells a spreadsheet that the text is UTF-8; without it, every accent breaks.
  return `\uFEFF${[columns, ...picked.map((row) => columns.map((column) => cell(row[column])))].map((line) => line.join(',')).join('\r\n')}`
}
