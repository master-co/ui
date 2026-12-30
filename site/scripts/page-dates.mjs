import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

/**
 * When a page was published and when it last changed, read from the history of the files that hold its words.
 *
 * Search engines use a sitemap's `lastmod` only while it is true, so nothing here is the date of a build. A page
 * whose dates cannot be read (a copy without its history, a shallow clone, a file not committed yet) has none, and
 * whoever asks leaves the date out.
 */

const repository = fileURLToPath(new URL('../../', import.meta.url))
const git = (...args) => execFileSync('git', args, { cwd: repository, encoding: 'utf8', maxBuffer: 2 ** 28, stdio: ['ignore', 'pipe', 'ignore'] })

/** `git log --name-only` output, newest first, as the first and last day of every file it names. */
export function readHistory(log) {
  const files = new Map()
  let day
  for (const line of log.split('\n')) {
    if (line.startsWith('@')) day = line.slice(1)
    else if (line) files.set(line, { published: day, modified: files.get(line)?.modified ?? day })
  }
  return files
}

let history
/** The history of every file a page is written in. Empty when the checkout has no complete history. */
export function fileHistory() {
  if (history) return history
  try {
    history = git('rev-parse', '--is-shallow-repository').trim() === 'false'
      ? readHistory(git('log', '--format=@%cs', '--name-only', '--', 'site/content', 'site/components/home', 'packages/ui/components', 'packages/ui/layouts'))
      : new Map()
  } catch {
    history = new Map()
  }
  return history
}

/** The contract a component's page or a frame's page is written from. */
const contractsOf = slug => [`packages/ui/components/${slug}.json`, `packages/ui/layouts/${slug === 'app-shell' ? 'shell' : slug}.json`]

/**
 * The dates of the page at `identity`, its pathname without a language, in one edition. An edition is dated by its
 * own text: a page translated later was published later. A component's page changes with its contract too, and a
 * section's overview, which lists the section, changes when a page joins it.
 */
export function datesOf(identity, locale, files = fileHistory()) {
  const [, section, slug] = identity.split('/')
  const found = paths => paths.flatMap(path => files.get(path) ?? [])
  const own = !section
    ? found(['site/content/page.astro'])
    : slug
      ? found([`site/content/${section}/${slug}/content${locale === 'en' ? '' : '.' + locale}.mdx`])
      : found([`site/content/${section}/page.astro`])
  if (!own.length) return
  const related = !section
    ? [...files].filter(([path]) => path.startsWith('site/components/home/')).map(([, dates]) => dates.modified)
    : slug
      ? found([...locale === 'en' ? [`site/content/${section}/${slug}/metadata.ts`] : [], ...section === 'components' || section === 'pages' ? contractsOf(slug) : []]).map(dates => dates.modified)
      : [...files].filter(([path]) => path.startsWith(`site/content/${section}/`) && path.endsWith('/content.mdx')).map(([, dates]) => dates.published)
  return { published: own[0].published, modified: [own[0].modified, ...related].sort().at(-1) }
}

/** The dates of a blog post. It is published on the day it shows; the history says when its text last changed. */
export function postDatesOf(published, identity, locale, files = fileHistory()) {
  return { published, modified: [published, datesOf(identity, locale, files)?.modified ?? ''].sort().at(-1) }
}
