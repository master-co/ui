/**
 * Generate the documentation sidebars and the search index from content metadata.
 * Each section of the site (the guide, components, charts, blocks, pages) has a sidebar of its own, so a reader
 * of one section is not handed the list of another. Runs before `astro dev`, `astro build` and type checks.
 */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { generateSearchPages } from '@master/internal-site/utils/search-pages'
import type { DefinedMetadata } from '@master/internal-site/types/Metadata'
import { defaultLocale, locales } from '@master/internal-site/common/locales.js'
import { verifySiteUIInstance } from '../../scripts/verify-package-source.mjs'
import { readLocalizedDocument } from '@master/internal-site/build/localization.ts'
import { searchTerms } from '../utils/names.ts'

/** Sidebar category order; unknown categories follow alphabetically. */
const categoryOrder = [
  'Getting started', 'Customizing', 'Building', 'What to build', 'Reference', 'Overview',
  // Components: parts with a material, a state or a platform behavior, and the layouts that arrange them in a room.
  'Materials', 'Layouts', 'Structure', 'Actions', 'Inputs', 'Choices', 'Navigation', 'Overlays', 'Feedback', 'Data display', 'Media', 'Content', 'Typography',
  // Charts: the forms of the chart, by what a reader has to see.
  'Change over time', 'Comparison', 'Parts of a whole', 'Distribution', 'Relationship',
  // Blocks: one stretch of a page with a purpose.
  'Marketing blocks', 'Content blocks', 'Commerce blocks', 'Application blocks', 'Data blocks', 'Scheduling blocks', 'Dashboard blocks',
  'Developer blocks', 'Account blocks', 'Billing blocks', 'Conversation blocks', 'AI blocks',
  // Pages: a whole screen, where its regions go and what scrolls.
  'Site pages', 'Application pages'
]

const site = fileURLToPath(new URL('../', import.meta.url))
const content = join(site, 'content')
verifySiteUIInstance(join(site, 'package.json'), join(site, '../packages/ui'))

async function writeIfChanged(file: string, data: string) {
  if (await readFile(file, 'utf8').catch(() => undefined) === data) return
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, data)
}

const metadataFiles = (await readdir(content, { recursive: true }))
  .filter(file => file.endsWith('metadata.ts'))
  .map(file => join(content, file))
  .filter(file => existsSync(join(dirname(file), 'content.mdx')) || existsSync(join(dirname(file), 'page.astro')))
  .sort()

type Page = DefinedMetadata & { order?: number }
/** Pages by section: the first folder under `content`. */
const sections = new Map<string, Page[]>()
for (const file of metadataFiles) {
  const { default: metadata } = await import(pathToFileURL(file).href)
  if (metadata.draft || !metadata.category) continue
  const section = relative(content, file).split(sep)[0]
  sections.set(section, [...sections.get(section) ?? [], metadata])
}

const titleOf = (page: DefinedMetadata) => {
  const title = page.title as string | { absolute?: string, default?: string } | undefined
  return (page.other?.subject ?? (typeof title === 'string' ? title : title?.absolute ?? title?.default ?? '')).toLowerCase()
}
const rank = (name: string) => {
  const index = categoryOrder.indexOf(name)
  return index === -1 ? categoryOrder.length : index
}

const categoriesOf = (pages: Page[]) => [...new Set(pages.map(page => page.category!))]
  .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
  .map(name => ({
    name,
    pages: pages
      .filter(page => page.category === name)
      .sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || titleOf(a).localeCompare(titleOf(b)))
  }))

/**
 * The blog's posts in every language, newest first: the index, the pager under a post and the feeds read this list.
 * It is kept a folder below the sidebars, which are read together as every `.categories/*.json`.
 */
const posts = (sections.get('blog') ?? []).toSorted((a, b) => b.date!.localeCompare(a.date!))
const localizedPosts = Object.fromEntries(await Promise.all(locales.map(async locale => [locale, (await Promise.all(posts.map(async post => {
  const sourceFile = join(site, 'content', post.pathname!, 'content.mdx')
  if (!existsSync(sourceFile.replace(/\.mdx$/, locale === defaultLocale ? '.mdx' : `.${locale}.mdx`))) return []
  const { metadata } = await readLocalizedDocument({ sourceFile, locale, metadata: post })
  const { title, description, date, category, authors, cover, pathname, sourcePath } = metadata as Page
  return [{ title, description, date, category, authors, cover, pathname, sourcePath }]
}))).flat()])))
await writeIfChanged(join(site, '.categories/localized/blog.json'), JSON.stringify(localizedPosts, null, 2) + '\n')

for (const [section, pages] of sections) {
  // A post is new from its date: the header reads it for the dot on Blog.
  const categories = categoriesOf(section === 'blog' ? pages.map(page => ({ ...page, added: page.date })) : pages)
  await writeIfChanged(join(site, `.categories/${section}.json`), JSON.stringify(categories, null, 2) + '\n')
  console.log(`Generated .categories/${section}.json (${categories.length} categories, ${pages.length} pages)`)
}

// One index per language; a translated index holds only the pages that have that edition.
const searchPages = await generateSearchPages({ cwd: site, defaultLocale, locales, dictionariesDir: join(site, 'i18n'), write: false })
for (const locale of locales) {
  const pages = searchPages[locale].map(page => {
    const terms = searchTerms(locale === defaultLocale ? page.url : page.url.slice(locale.length + 1), locale)
    return terms.length ? { ...page, terms } : page
  })
  await writeIfChanged(join(site, `public/search/${locale}.json`), JSON.stringify(pages))
  console.log(`Generated public/search/${locale}.json (${pages.length} pages)`)
}

// What a program reads: llms.txt, each page as Markdown, the contracts, the compiled CSS and the registry.
await import('./exports.ts')
