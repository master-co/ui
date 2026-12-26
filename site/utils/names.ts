import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pageOfContract } from '../components/catalog.ts'

/**
 * The other names of a page of the library: what other libraries, designers and searchers call it. They stand under
 * the page's title, so a reader who came for a "modal" knows the dialog is it, and go with the page to the site's
 * search, its Markdown edition and its data for search engines.
 *
 * Each language has a list of its own in `i18n/names/<locale>.json`: what its readers call the thing, which is seldom
 * a translation of the English one. A name is one a person would type to find this page and be glad they did; four are
 * a line, and more are a list nobody reads.
 */
const directory = fileURLToPath(new URL('../i18n/names/', import.meta.url))
const ui = dirname(fileURLToPath(import.meta.resolve('@master/ui/master.css')))
const json = (file: string) => JSON.parse(readFileSync(file, 'utf8'))

const editions = new Map<string, Record<string, string[]>>()
const edition = (locale: string) => {
  if (!editions.has(locale)) editions.set(locale, json(join(directory, `${locale}.json`)))
  return editions.get(locale)!
}

/** What a page is also called in one language. */
export const namesOf = (pathname: string, locale: string): string[] => edition(locale)[pathname] ?? []

/** Several names as one line, with the mark their language writes between them. */
export const listed = (names: string[], locale: string) => names.join(/^(?:tw|cn|ja)$/.test(locale) ? '、' : ', ')

let keywords: Map<string, string[]> | undefined

/** A contract's `keywords`, by the page that documents it: the names and the jobs `master-ui find` knows it by. */
const keywordsOf = (pathname: string) => (keywords ??= new Map<string, string[]>(['components', 'layouts'].flatMap(tier =>
  readdirSync(join(ui, tier)).filter(file => file.endsWith('.json')).map(file => {
    const contract = json(join(ui, tier, file))
    return [`/${pageOfContract(contract.name)}`, contract.keywords ?? []] as const
  })))).get(pathname) ?? []

/** What the site's search finds a page by, beside its words: its names in this language and in English, which is typed in every one, and its contract's keywords. */
export const searchTerms = (pathname: string, locale: string) =>
  [...new Map([...namesOf(pathname, locale), ...namesOf(pathname, 'en'), ...keywordsOf(pathname)].map(term => [term.toLowerCase(), term])).values()]
