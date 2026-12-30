import { defineSite } from '@master/internal-site/config'
import i18n from '@master/internal-site/common/i18n.config.js'
import { locales, nameOfLocale } from '@master/internal-site/common/locales.js'
import translations from './i18n/translations'
import { documentSections } from './i18n/sections'

const section = (name: string) => new URL(import.meta.resolve(`@master/internal-site/sections/${name}.astro`))
const library = new URL('./sections/library.astro', import.meta.url)
/** A section's own sidebar and pager order, written by `scripts/prepare.ts`. */
const categories = (name: string) => new URL(`./.categories/${name}.json`, import.meta.url)
const document = (name: string) => ({
  layout: new URL('./layouts/Doc.astro', import.meta.url),
  dictionaries: new URL('./dictionaries.ts', import.meta.url),
  categories: categories(name)
})

export default defineSite({
  id: 'ui',
  name: 'Master UI',
  origin: process.env.PUBLIC_URL || 'https://ui.master.co',
  feeds: locales.map(locale => ({ title: `Master UI Blog · ${nameOfLocale[locale]}`, type: 'application/rss+xml', href: `${locale === 'en' ? '' : `/${locale}`}/blog/rss.xml` })),
  content: new URL('./content/', import.meta.url),
  app: new URL('./app-config.ts', import.meta.url),
  highlighter: new URL(import.meta.resolve('@master/internal-site/css/highlight.ts')),
  // English is the source. A translated edition is a sibling `content.<locale>.mdx` with an independent review in
  // `i18n/reviews.json`; `i18n/resources.ts` lists everything the production gate holds to those reviews.
  i18n: {
    ...i18n,
    localizablePathnameRoots: documentSections,
    translations,
    validation: { reviews: new URL('./i18n/reviews.json', import.meta.url), resources: new URL('./i18n/resources.ts', import.meta.url) }
  },
  // The guide and the four sections of the library share one documentation shell, and each has a sidebar of its own.
  // The blog has the shell's article page instead: a post reads alone, beside its own contents.
  // A section's overview leaves the sidebar out, and so does every block and every page, which are shown at full width.
  sections: { home: section('home'), page: section('page'), guide: section('guide'), components: library, charts: library, blocks: library, pages: library, blog: section('blog') },
  navigation: { guide: categories('guide'), components: categories('components'), charts: categories('charts'), blocks: categories('blocks'), pages: categories('pages'), blog: categories('blog') },
  documents: { guide: document('guide'), components: document('components'), charts: document('charts'), blocks: document('blocks'), pages: document('pages'), blog: { ...document('blog'), layout: new URL('./layouts/BlogArticle.astro', import.meta.url) } },
  styles: { site: new URL('./styles/site.ts', import.meta.url) }
})
