/**
 * What the search finds. Projects and people are in the page already, as an application has them after its
 * first load; docs are the server's to search, and `docs()` answers after a wait as a request would.
 */

/** @typedef {{ name: string, detail: string, end: string }} Row */

/** @type {Row[]} */
export const projects = [
  { name: 'Atlas Web', detail: 'Production · deployed 2 hours ago', end: 'Live' },
  { name: 'Atlas Docs', detail: 'Production · deployed yesterday', end: 'Live' },
  { name: 'Billing service', detail: 'Staging · build failed on 14 Oct', end: 'Failing' },
  { name: 'Deploy previews', detail: 'Preview · 6 branches', end: 'Live' },
  { name: 'Status page', detail: 'Production · deployed 3 Oct', end: 'Paused' }
]

/** @type {(Row & { portrait: string })[]} */
export const people = [
  { name: 'Po-han Chen', detail: 'Platform engineering', end: 'Owner', portrait: 'pohan-chen' },
  { name: 'Misaki Sato', detail: 'Product design', end: 'Member', portrait: 'misaki-sato' },
  { name: 'Kenta Nakamura', detail: 'Billing and payments', end: 'Member', portrait: 'kenta-nakamura' },
  { name: 'Seo-yeon Kim', detail: 'Developer relations', end: 'Member', portrait: 'seoyeon-kim' },
  { name: 'Ji-hoon Park', detail: 'Site reliability', end: 'Admin', portrait: 'jihoon-park' },
  { name: 'Mei-ling Wang', detail: 'Support', end: 'Guest', portrait: 'meiling-wang' }
]

/** @type {{ name: string, path: string[], text: string, end: string }[]} */
const pages = [
  { name: 'Deploy checklist', path: ['Engineering', 'Runbooks'], text: 'Before a deploy to production: the preview is approved, the migration has run on staging and the on-call engineer knows.', end: '14 Oct' },
  { name: 'Rolling back a deploy', path: ['Engineering', 'Runbooks'], text: 'A deploy is rolled back from its row in the project. The one before it serves again in under a minute.', end: '2 Oct' },
  { name: 'Launch runbook', path: ['Engineering', 'Runbooks'], text: 'Turn off the preview password before the announcement goes out, then deploy and watch the status page for ten minutes.', end: '15 Oct' },
  { name: 'Billing FAQ', path: ['Support', 'Answers'], text: 'What we tell a customer about invoices, seats added in the middle of a month and a card that was declined.', end: '29 Sep' },
  { name: 'Incident review, 12 October', path: ['Engineering', 'Incidents'], text: 'The billing service answered slowly for 41 minutes after a deploy changed its connection pool.', end: '13 Oct' },
  { name: 'Welcome to Atlas Labs', path: ['People', 'Onboarding'], text: 'Your first week: accounts, the people to meet, and Seo-yeon Kim’s tour of how we write docs.', end: '8 Sep' }
]

/**
 * The docs that hold a query, in a title or in their text, after the wait of a request.
 * @param {string} query
 * @param {AbortSignal} signal Aborted when the query changes before the answer: the promise then never settles.
 * @returns {Promise<typeof pages>}
 */
export function docs(query, signal) {
  const text = query.toLowerCase()
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(pages.filter((page) => `${page.name} ${page.text}`.toLowerCase().includes(text))), 480)
    signal.addEventListener('abort', () => clearTimeout(timer))
  })
}
