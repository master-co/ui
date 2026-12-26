/**
 * What the assistant may read, as the server hands it over. `count` is what was read and `of` what there is; when the
 * two differ, `problem` says why in one sentence and `fix` is the one way to put it right. `reading` is how far a
 * reading that goes on has come.
 */
export const sources = [
  {
    id: 'docs', name: 'Atlas documentation', at: 'of docs.atlas.dev', unit: ['page', 'pages'], count: 214, of: 214, read: 'today at 06:00',
    within: 'Guides, reference and limits', without: 'The changelog, and every version before the current one', who: 'Everybody in Atlas Labs. The pages are public.',
  },
  {
    id: 'help', name: 'Help center', at: 'of help.atlas.dev', unit: ['page', 'pages'], count: 86, of: 98, read: 'today at 06:10',
    state: '12 refused', problem: '12 pages are for customers only and ask for a sign-in, so they were not read.', fix: 'Sign the assistant in',
    within: 'All articles, in English', without: 'The translations', who: 'Everybody in Atlas Labs.',
  },
  {
    id: 'handbook', name: 'Handbook', at: 'in a folder of the shared drive', unit: ['document', 'documents'], count: 42, of: 42, read: 'on 18 December',
    state: 'Signed out', problem: 'The sign-in to the shared drive ended on Friday 18 December. The reading of that day is still used, and what was written since is missing.', fix: 'Sign in again',
    within: 'Its subfolders as well', without: 'Drafts, and what is in the trash', who: 'Each person, from the documents they can open in the drive. 2 of the 42 are open to some people only.',
  },
  {
    id: 'storefront', name: 'atlas-labs/storefront', at: 'of the repository', unit: ['file', 'files'], count: 412, of: 412, read: 'yesterday at 18:20', reading: 268,
    within: 'The code and the readme of the main branch', without: 'Secrets, pictures, and what a build writes', who: 'The 4 people who can open the repository.',
  },
  {
    id: 'uploads', name: 'Uploaded files', at: 'added by hand', unit: ['file', 'files'], count: 6, of: 6, read: 'on 2 December',
    within: 'Two contracts and four price lists', without: 'Nothing', who: 'Everybody in Atlas Labs. A file for a few people belongs in the drive.',
  },
]

/**
 * What can be found. `words` are what a question has to hold, `refused` marks a page that was not read, and `some`
 * says who can open a document that is not for everybody.
 */
export const documents = [
  { source: 'help', title: 'Change the owner of a workspace', words: ['owner', 'workspace', 'hand over'], refused: true, answer: 'The owner opens Members in the settings and makes somebody else the owner. The old owner stays as an admin.' },
  { source: 'docs', title: 'Retention', words: ['preview', 'previews', 'kept', 'retention'], answer: 'A preview deployment is removed 30 days after its branch is merged or deleted.' },
  { source: 'handbook', title: 'Time off', words: ['days off', 'holiday', 'vacation', 'time off'], answer: '14 days a year, to be taken by 30 June.' },
  { source: 'handbook', title: 'Salary bands 2027', words: ['salary', 'salaries', 'bands'], some: 'You and Po-han Chen can open this document. To the other 3 people the assistant says that it does not find anything.' },
  { source: 'storefront', title: 'src/checkout/tax.ts', words: ['checkout', 'tax', 'rounding'], answer: 'Tax is 5%, rounded once for the whole order.' },
  { source: 'uploads', title: 'price-list-2026.pdf', words: ['price', 'prices'], answer: 'The list has the prices of 2026. The one for 2027 is not among the files.' },
]
