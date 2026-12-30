/**
 * What each minor release holds, counted from its tag, for the drawings in the blog's articles:
 *
 *   node site/scripts/release-figures.mjs
 *
 * It writes `site/utils/release-figures.json`, which is committed: a build has no tags to read, and a published
 * release does not change. Run it after a new minor is tagged. The drawings read the file, and
 * `packages/ui/tests/release-figures.test.ts` holds the numbers written in the articles to it.
 */
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))
const git = (args, input) => execFileSync('git', args, { cwd: root, encoding: 'utf8', input, maxBuffer: 1e9 })

/** The contracts of a tag, by path; one process reads them all. */
function contractsAt(tag, files) {
  const output = Buffer.from(execFileSync('git', ['cat-file', '--batch'], { cwd: root, input: files.map(file => `${tag}:${file}\n`).join(''), maxBuffer: 1e9 }))
  const contracts = []
  for (let at = 0; at < output.length;) {
    const end = output.indexOf('\n', at)
    const size = Number(output.toString('utf8', at, end).split(' ')[2])
    contracts.push(JSON.parse(output.toString('utf8', end + 1, end + 1 + size)))
    at = end + 1 + size + 1
  }
  return contracts
}

const releases = git(['tag', '-l', 'v2.*.0']).trim().split('\n')
  .filter(tag => /^v\d+\.\d+\.0$/.test(tag))
  .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  .map(tag => {
    const files = git(['ls-tree', '-r', '--name-only', tag, 'site/content', 'packages/ui/components']).split('\n')
    const pages = section => files.filter(file => new RegExp(`^site/content/${section}/[^/]+/content\\.mdx$`).test(file)).length
    const contracts = contractsAt(tag, files.filter(file => /^packages\/ui\/components\/[^/]+\.json$/.test(file)))
    const script = need => contracts.filter(contract => contract.script === need).length
    return {
      version: tag.slice(1, -2),
      tag,
      components: contracts.length,
      script: { none: script('none'), optional: script('optional'), required: script('required') },
      blocks: pages('blocks'),
      pages: pages('pages'),
      charts: pages('charts')
    }
  })

for (const { tag, components, script } of releases) {
  if (script.none + script.optional + script.required !== components) throw new Error(`A contract of ${tag} does not say what script it needs`)
}
writeFileSync(new URL('../utils/release-figures.json', import.meta.url), JSON.stringify(releases, null, 2) + '\n')
console.table(releases.map(({ script, ...release }) => ({ ...release, ...script })))
