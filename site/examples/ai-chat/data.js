/**
 * What the assistant of Atlas, a deployment platform, answers in this example: three prepared answers and one for
 * everything else. A real conversation gets these from a model as a stream; here a timer writes them out.
 *
 * An answer is the work before it (`steps`, then the line they fold into) and the `blocks` it is written in: a
 * paragraph (`p`), a block of code (`code` under a `title`), a list (`list`) or numbered steps (`steps`). A paragraph
 * and an item are runs: words, `{ code }` for literal text and `{ cite }` for a mark that points at one of the
 * `sources`, counted from 1. `error` is what the answer says the first time it is asked, when its last step fails.
 */
export const answers = {
  retention: {
    prompt: 'How long does Atlas keep a preview deployment, and can I change that?',
    steps: [
      { kind: 'search', doing: 'Searching the docs', done: 'Searched the docs for “preview retention”', meta: '8 results' },
      { kind: 'read', doing: 'Reading 3 pages', done: 'Read Retention, the atlas.json reference and Plans and limits', meta: '3 pages' },
    ],
    summary: 'Searched the docs and read 3 pages',
    seconds: 6,
    sources: [
      { title: 'Retention', from: 'Atlas documentation · Deployments' },
      { title: 'atlas.json reference', from: 'Atlas documentation · Configuration' },
      { title: 'Plans and limits', from: 'Atlas documentation · Billing' },
    ],
    blocks: [
      { p: ['A preview deployment is removed 30 days after its branch is merged or deleted. Until then it keeps its own address, so a link in an old pull request still opens. A production deployment is never removed for you: it stays until someone on the team deletes it.', { cite: 1 }] },
      { p: ['You can change the 30 days for one project. Set ', { code: 'retention.preview' }, ' in its ', { code: 'atlas.json' }, ':', { cite: 2 }] },
      { title: 'atlas.json', code: '{\n  "retention": {\n    "preview": "7d"\n  }\n}' },
      { p: ['Before you shorten it:'] },
      { list: [
        ['The value is a number of days, from ', { code: '1d' }, ' to ', { code: '90d' }, '.'],
        ['It counts from the next deployment. Previews that already exist keep the date they were given.'],
        ['On Hobby the 30 days are fixed. Pro and Enterprise can change them.', { cite: 3 }],
      ] },
    ],
  },
  build: {
    prompt: 'Why did the last build of Ember fail?',
    steps: [
      { kind: 'search', doing: 'Finding the last deployment of Ember', done: 'Found the last deployment of Ember', meta: 'dpl_41c7e9' },
      { kind: 'read', doing: 'Reading the build log', done: 'Read the build log', meta: '212 lines' },
    ],
    summary: 'Read the build log of Ember',
    seconds: 4,
    error: {
      step: 'Could not read the build log',
      meta: 'No answer in 10s',
      title: 'The build log could not be read',
      description: 'The build service did not answer within 10 seconds, so there is no answer yet. Nothing was changed.',
    },
    sources: [
      { title: 'Build log of dpl_41c7e9', from: 'Ember · 17 Oct 2026' },
      { title: 'Package managers', from: 'Atlas documentation · Builds' },
    ],
    blocks: [
      { p: ['The last build of Ember failed in the install step, 14 seconds in, before any of your code ran. The lockfile was written by pnpm 10 and the build ran pnpm 9, which refuses a lockfile newer than itself:', { cite: 1 }] },
      { title: 'Build log', code: '$ pnpm install --frozen-lockfile\nERR_PNPM_LOCKFILE_BREAKING_CHANGE  Lockfile pnpm-lock.yaml not compatible with current pnpm\nError: the install step exited with code 1' },
      { p: ['Name the version in ', { code: 'package.json' }, ' and the build installs that one:', { cite: 2 }] },
      { title: 'package.json', code: '{\n  "packageManager": "pnpm@10.4.1"\n}' },
      { p: ['Then deploy again. Nothing else in the log failed.'] },
    ],
  },
  domain: {
    prompt: 'How do I move a domain to Atlas without downtime?',
    steps: [
      { kind: 'search', doing: 'Searching the docs', done: 'Searched the docs for “move a domain”', meta: '5 results' },
      { kind: 'read', doing: 'Reading 1 page', done: 'Read Move a custom domain to Atlas without downtime', meta: '1 page' },
    ],
    summary: 'Searched the docs and read 1 page',
    seconds: 3,
    sources: [
      { title: 'Move a custom domain to Atlas without downtime', from: 'Atlas guides · 15 Oct 2026' },
    ],
    blocks: [
      { p: ['Do it in this order, and no visitor meets an error:'] },
      { steps: [
        ['A day before, lower the lifetime of the domain’s record to 60 seconds at your DNS host, so the old address is forgotten quickly.'],
        ['Add the domain to the project in Atlas and wait for its certificate. Atlas issues it from a ', { code: 'TXT' }, ' record, before the domain points here.'],
        ['Point the domain at Atlas. Once it answers from Atlas, raise the lifetime again.'],
      ] },
      { p: ['The certificate is the step people skip. Without it the first visitors after the switch get a browser warning where the site should be.', { cite: 1 }] },
    ],
  },
}

/** The answer to anything else: what was searched, that nothing was found, and what to try. It cites nothing. */
export const unknown = (prompt) => ({
  prompt,
  steps: [
    { kind: 'search', doing: 'Searching the docs', done: 'Searched the docs', meta: '0 results' },
    { kind: 'search', doing: 'Searching Atlas Labs’ projects', done: 'Searched Atlas Labs’ projects', meta: '0 results' },
  ],
  summary: 'Searched the docs and 12 projects',
  seconds: 2,
  sources: [],
  blocks: [
    { p: [`I found nothing about “${prompt.length > 80 ? `${prompt.slice(0, 80).trimEnd()}…` : prompt}” in the Atlas documentation or in Atlas Labs’ projects, so I will not guess.`] },
    { p: ['Name the project, the domain or the error you saw, and I will look again.'] },
  ],
})
