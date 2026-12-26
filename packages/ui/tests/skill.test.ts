import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { contracts, imports, utilities } from './support.ts'
import { suggest } from '../check/utilities.js'
import { chartForms } from '../behaviors/chart.js'
import { library } from '../../../site/components/catalog.ts'
import { namesOf } from '../../../site/utils/names.ts'

/**
 * The public skill tells an agent which component to use and which commands to run. Both must exist: a
 * component it names is a contract or a class of one, and a command it names is one the CLI has.
 */
const skill = new URL('../../../skills/master-ui/', import.meta.url)
const all = contracts()
const known = new Set([...all.map(contract => contract.name), ...all.flatMap(contract => contract.classes.map(entry => entry.name))])

test('charts.md names only forms the chart draws and components that exist', () => {
  const text = readFileSync(new URL('references/charts.md', skill), 'utf8')
  const types = new Set(chartForms())
  for (const match of text.matchAll(/type: '([a-z]+)'/g)) assert.ok(types.has(match[1]), `"${match[1]}" is not a form the chart draws`)
  const rows = text.split('\n').filter(line => line.startsWith('|') && !line.startsWith('| ---') && line.includes('`chart`') === false && /^\| (One figure|Which way|One reading|A pattern|Exact numbers)/.test(line))
  assert.equal(rows.length, 5)
  for (const row of rows) for (const match of (row.split('|').at(-2) ?? '').matchAll(/`([a-z][a-z0-9-]*)`/g)) assert.ok(known.has(match[1]), `"${match[1]}" is not a contract: ${row}`)
  for (const name of ['blue', 'orange', 'teal', 'violet', 'amber', 'pink', 'green', 'sky']) assert.ok(known.has(`category-${name}`), `category-${name}`)
  assert.match(text, /blue, orange, teal, violet, amber, pink, green, sky/, 'the order of categories is the one the layout gives')
  assert.match(readFileSync(new URL('../behaviors/chart-core.js', import.meta.url), 'utf8'), /const palette = \['blue', 'orange', 'teal', 'violet', 'amber', 'pink', 'green', 'sky'\]/)
})

test('choosing.md names only components and classes that exist', () => {
  const rows = readFileSync(new URL('references/choosing.md', skill), 'utf8').split('\n').filter(line => line.startsWith('|') && !line.startsWith('| ---') && !line.startsWith('| The job'))
  assert.ok(rows.length > 40)
  for (const row of rows) {
    const cell = row.split('|').at(-2) ?? ''
    const named = [...cell.matchAll(/`([a-z][a-z0-9-]*)`/g)].map(match => match[1]).filter(name => !name.startsWith('aria-'))
    assert.ok(named.length, `no component in: ${row}`)
    for (const name of named) assert.ok(known.has(name), `"${name}" is not a contract or a class of one: ${row}`)
  }
})

test('the skill lists every block, every page and every framework component, and no other', () => {
  const text = readFileSync(new URL('SKILL.md', skill), 'utf8')
  const listed = (label: RegExp) => label.exec(text)![1].split(', ')
  assert.deepEqual(listed(/- Blocks: ([^.]+)\./), library.blocks.map(item => item.slug).sort())
  assert.deepEqual(listed(/- Pages: ([^.]+)\./), library.pages.map(item => item.slug).sort())
  const components = Object.keys(JSON.parse(readFileSync(new URL('../frameworks/manifest.json', import.meta.url), 'utf8')).components).sort()
  assert.deepEqual(listed(/have a component to copy: ([^.]+)\./), components)
  assert.deepEqual([...readFileSync(new URL('references/frameworks.md', skill), 'utf8').matchAll(/^\| `([a-z-]+)` \| [a-z-]+/gm)].map(match => match[1]).filter(name => components.includes(name)).sort(), components)
})

test('every page of the library has other names in every language: at most four, and never its own', () => {
  for (const locale of ['en', 'tw', 'ja', 'ko', 'cn']) {
    for (const [kind, items] of Object.entries(library)) for (const { slug, name } of items) {
      const names = namesOf(`/${kind}/${slug}`, locale)
      const said = names.map(item => item.toLowerCase())
      assert.ok(names.length > 0 && names.length <= 4, `${locale} /${kind}/${slug} has ${names.length} names`)
      assert.equal(new Set(said).size, said.length, `${locale} /${kind}/${slug} repeats a name`)
      // In English its own name is the catalog's; in another language it is the title of its page.
      const page = new URL(`../../../site/content/${kind}/${slug}/content.${locale}.mdx`, import.meta.url)
      const own = locale === 'en' ? name : /^title: *(['"]?)(.+)\1$/m.exec(readFileSync(page, 'utf8'))?.[2]
      assert.ok(own, `${locale} /${kind}/${slug} has no title`)
      assert.ok(!said.includes(own.toLowerCase()), `${locale} /${kind}/${slug} is called "${own}" already`)
    }
  }
})

test('the utilities the skill teaches are ones, and the misspellings it warns of are not and are corrected', () => {
  const text = readFileSync(new URL('SKILL.md', skill), 'utf8')
  const rows = [...text.matchAll(/^\| (.+) \| (.+) \|$/gm)].slice(text.slice(0, text.indexOf('| Write | Not |')).match(/^\| .+ \| .+ \|$/gm)!.length).map(match => [match[1], match[2]]).slice(1)
  const taught = rows.slice(0, rows.findIndex(([cell]) => cell.startsWith('A state, then'))+ 1).filter(([cell]) => !cell.startsWith('---'))
  assert.equal(taught.length, 5)
  const preset = utilities('library')
  try {
    const classes = (cell: string) => [...cell.matchAll(/`([^`]+)`/g)].flatMap(match => match[1].split(' ')).filter(name => !/^(?:_|\w+-)$/.test(name))
    for (const [write, not] of taught) {
      for (const name of classes(write)) assert.ok(preset.has(name), `"${name}" is taught and is no utility`)
      for (const name of classes(not)) {
        assert.ok(!preset.has(name) || name === 'flex:col', `"${name}" is a utility after all`)
        if (!/\d\.\d|3xl$/.test(name)) assert.ok(suggest(name, className => preset.has(className)), `the checker has no correction for "${name}"`)
      }
    }
    // The scales it lists are the ones there are, and the class it says is none is none.
    const line = (start: string) => text.split('\n').find(line => line.startsWith(start))!
    for (const [, name] of line('- Container sizes').matchAll(/`--((?:max-)?\w+)`/g)) assert.ok(preset.has(`flex@container(--${name})`), `no container is --${name}`)
    for (const [, name] of line('- Type:').replace(/there is no .*?\./, '').matchAll(/`([^`]+)`/g)) assert.ok(preset.has(name), `"${name}" is taught and is no utility`)
    assert.ok(!preset.has('text-base'))
    for (const name of ['grid:popover-open', 'hidden[hidden]', 'flex@container(width>=45rem)', 'whitespace-nowrap', 'items-start']) assert.ok(preset.has(name), name)
  } finally { preset.dispose() }
})

test('the skill names only commands the CLI has', () => {
  const cli = readFileSync(new URL('../bin/master-ui.js', import.meta.url), 'utf8')
  const commands = new Set([...cli.matchAll(/^  (?:async )?([a-z]+)\(\) \{/gm)].map(match => match[1]))
  for (const file of ['SKILL.md', 'references/customizing.md', 'references/choosing.md', 'references/charts.md', 'references/frameworks.md', 'references/loading.md', 'references/material.md']) {
    const text = readFileSync(new URL(file, skill), 'utf8')
    for (const match of text.matchAll(/master-ui ([a-z]+)\b/g)) assert.ok(commands.has(match[1]), `${file}: "master-ui ${match[1]}" is not a command`)
  }
})

test('the skill names only behaviors and stylesheets the package has', () => {
  const text = ['SKILL.md', 'references/charts.md'].map(file => readFileSync(new URL(file, skill), 'utf8')).join('\n')
  for (const match of text.matchAll(/@master\/ui\/behaviors\/([a-z-]+)\.js/g)) assert.ok(existsSync(new URL(`../behaviors/${match[1]}.js`, import.meta.url)), `behaviors/${match[1]}.js`)
  assert.ok(imports.length > 80)
})
