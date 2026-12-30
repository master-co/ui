import { readFileSync } from 'node:fs'
import { languageOf } from '@master/internal-site/common/locales.js'

/**
 * What a page says about itself as schema.org data: who publishes it, what it documents, when it changed and where
 * it stands. Every value is also on the page, in the package's manifest or in the repository's history.
 *
 * Several unrelated products are called Master UI, so each page ties the name to this package, its repository and
 * its publisher by the same identifiers.
 */
const manifest = JSON.parse(readFileSync(new URL('../../packages/ui/package.json', import.meta.url), 'utf8'))
const repository = manifest.repository.url.replace(/\.git$/, '')

const publisher = {
  '@type': 'Organization',
  '@id': 'https://master.co/#organization',
  name: 'Master',
  url: 'https://master.co/',
  sameAs: ['https://github.com/master-co', 'https://x.com/mastercorg']
}
const identifiers = origin => ({ website: origin + '/#website', software: origin + '/#software' })

const software = origin => ({
  '@type': 'SoftwareSourceCode',
  '@id': identifiers(origin).software,
  name: 'Master UI',
  alternateName: manifest.name,
  url: origin + '/',
  codeRepository: repository,
  sameAs: [repository, 'https://www.npmjs.com/package/' + manifest.name],
  programmingLanguage: ['HTML', 'CSS', 'JavaScript'],
  license: origin + '/license.txt',
  author: { '@id': publisher['@id'] }
})

const website = origin => ({
  '@type': 'WebSite',
  '@id': identifiers(origin).website,
  name: 'Master UI',
  url: origin + '/',
  publisher: { '@id': publisher['@id'] },
  about: { '@id': identifiers(origin).software }
})

const breadcrumbs = crumbs => ({
  '@type': 'BreadcrumbList',
  itemListElement: crumbs.map(({ name, url }, index) => ({ '@type': 'ListItem', position: index + 1, name, item: url }))
})

const itemList = items => ({
  '@type': 'ItemList',
  numberOfItems: items.length,
  itemListElement: items.map(({ name, url }, index) => ({ '@type': 'ListItem', position: index + 1, name, url }))
})

/**
 * The graph of one page. `kind` is `home`, `overview` (a section's list), `article` or `post` (an article of the blog,
 * which people sign: `authors`); `crumbs` leads from the home page to this one. `keywords` are the other names an
 * article says it has, and `list` is what an overview shows, in its order. A date that is not known is left out.
 */
export function structuredData({ origin, kind, url, title, description, image, locale, dates, crumbs, keywords, list, authors, films = [] }) {
  const filmId = index => `${url}#film-${index + 1}`
  const common = {
    '@id': url + '#page',
    url,
    description,
    inLanguage: languageOf(locale),
    ...image && { image },
    ...dates && { datePublished: dates.published, dateModified: dates.modified },
    isPartOf: { '@id': identifiers(origin).website },
    about: { '@id': identifiers(origin).software }
  }
  const page = kind === 'article' || kind === 'post'
    ? { '@type': kind === 'post' ? 'BlogPosting' : 'TechArticle', headline: title, ...common, mainEntityOfPage: url, ...keywords?.length && { keywords }, author: authors?.length ? authors.map(author => ({ '@type': 'Person', ...author })) : { '@id': publisher['@id'] }, publisher: { '@id': publisher['@id'] }, ...films.length && { video: films.map((_, index) => ({ '@id': filmId(index) })) } }
    : { '@type': kind === 'overview' ? 'CollectionPage' : 'WebPage', name: title, ...common, ...list?.length && { mainEntity: itemList(list) } }
  return {
    '@context': 'https://schema.org',
    '@graph': [page, ...films.map((film, index) => ({ '@type': 'VideoObject', '@id': filmId(index), ...film, inLanguage: languageOf(locale), publisher: { '@id': publisher['@id'] } })), ...crumbs ? [breadcrumbs(crumbs)] : [], website(origin), software(origin), publisher]
  }
}
