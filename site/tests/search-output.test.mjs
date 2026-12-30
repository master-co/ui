import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'parse5'
import sax from 'sax'
import { languageOf, locales } from '@master/internal-site/common/locales.js'
import { editionOf } from '../scripts/seo.mjs'
import { markdownReferences, preserveFences } from '../utils/portable-links.ts'

const directory = resolve(fileURLToPath(new URL('../', import.meta.url)), process.env.MASTER_UI_SITE_OUTPUT || 'out')
const read = file => readFile(resolve(directory, file), 'utf8')
const origin = new URL(process.env.PUBLIC_URL || 'https://ui.master.co').origin
const graphLocale = { en: 'en_US', tw: 'zh_TW', ja: 'ja_JP', ko: 'ko_KR', cn: 'zh_CN' }

function sitemapEntries(xml) {
  const entries = new Map()
  const parser = sax.parser(true, { xmlns: true })
  let entry, field
  parser.onopentag = node => {
    if (node.local === 'url') entry = { url: '', modified: '', languages: new Map() }
    field = { loc: 'url', lastmod: 'modified' }[node.local]
    if (node.local === 'link') {
      assert.equal(node.uri, 'http://www.w3.org/1999/xhtml')
      const { hreflang, href, rel } = node.attributes
      assert.equal(rel.value, 'alternate')
      assert.ok(!entry.languages.has(hreflang.value), href.value)
      entry.languages.set(hreflang.value, href.value)
    }
  }
  parser.ontext = text => { if (field) entry[field] += text }
  parser.onclosetag = name => {
    field = undefined
    if (name === 'url') {
      assert.ok(!entries.has(entry.url), 'Duplicate sitemap URL ' + entry.url)
      entries.set(entry.url, entry)
    }
  }
  parser.write(xml).close()
  return entries
}

function inspectHtml(html) {
  const ids = new Set(), links = new Set(), head = []
  let headings = 0, lang
  function walk(node, inHead = false) {
    const attrs = Object.fromEntries((node.attrs || []).map(attr => [attr.name, attr.value]))
    if (node.tagName === 'html') lang = attrs.lang
    if (node.tagName === 'h1') headings++
    if (attrs.id) ids.add(attrs.id)
    if (node.tagName === 'a' && attrs.href) links.add(attrs.href)
    if (inHead && node.tagName) head.push({ tag: node.tagName, ...attrs, text: node.childNodes?.[0]?.value })
    // A code sample, script or inert template cannot contain article navigation.
    if (['pre', 'script', 'style', 'template'].includes(node.tagName)) return
    for (const child of node.childNodes || []) walk(child, node.tagName === 'head')
  }
  walk(parse(html))
  return { ids, links, head, lang, headings }
}

test('published HTML, sitemap, language indexes and portable documents agree', async () => {
  const files = new Set(await readdir(directory, { recursive: true }))
  const sitemap = sitemapEntries(await read('sitemap.xml'))
  assert.ok((await read('robots.txt')).split('\n').includes('Sitemap: ' + origin + '/sitemap.xml'))
  const pages = new Map(), anchors = new Map(), outbound = new Map(), groups = new Map(), names = new Map(), lists = new Map()
  const titles = new Set(), descriptions = new Set(), dates = new Map()
  const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10)
  const articlePath = /^\/(?:tw\/|ja\/|ko\/|cn\/)?(?:guide|components|charts|blocks|pages|blog)\/[^/]+$/
  for (const file of files) {
    if (!file.endsWith('.html') || file.startsWith('demo/')) continue
    const pathname = file === 'index.html' ? '/' : '/' + file.slice(0, -5)
    const html = await read(file)
    const { ids, links, head, lang, headings } = inspectHtml(html)
    if (/(?:^|\/)404$/.test(pathname)) {
      assert.ok(head.some(tag => tag.name === 'robots' && tag.content.includes('noindex')), pathname)
      continue
    }
    const url = origin + pathname
    const { locale, identity } = editionOf(pathname)
    const llms = (locale === 'en' ? '' : '/' + locale) + '/llms.txt'
    const only = predicate => {
      const tags = head.filter(predicate)
      assert.equal(tags.length, 1, pathname + ' ' + predicate)
      return tags[0]
    }
    assert.ok(Buffer.byteLength(html) < 2_000_000, pathname + ' exceeds the HTML crawl budget')
    assert.equal(only(tag => tag.rel === 'canonical').href, url)
    assert.ok(!head.some(tag => tag.name === 'robots' && /none|noindex/i.test(tag.content)), pathname)
    assert.equal(headings, 1, pathname)
    assert.equal(lang, languageOf(locale), pathname)
    for (const [value, seen] of [[only(tag => tag.tag === 'title').text, titles], [only(tag => tag.name === 'description').content, descriptions]]) {
      assert.ok(value?.trim() && !seen.has(lang + ':' + value), pathname + ' missing or duplicate: ' + value)
      seen.add(lang + ':' + value)
    }
    assert.equal(only(tag => tag.property === 'og:url').content, url)
    assert.equal(only(tag => tag.property === 'og:locale').content, graphLocale[locale], pathname)
    const image = new URL(only(tag => tag.property === 'og:image').content)
    assert.ok(image.origin === origin && files.has(image.pathname.slice(1)), image.href)
    assert.equal(only(tag => tag.rel === 'describedby').href, origin + llms)
    const markdown = head.filter(tag => tag.rel === 'alternate' && tag.type === 'text/markdown')
    assert.deepEqual(markdown.map(tag => tag.href), articlePath.test(pathname) ? [url + '.md'] : [], pathname)
    const alternateTags = head.filter(tag => tag.hreflang)
    const alternates = new Map(alternateTags.map(tag => [tag.hreflang, tag.href]))
    assert.equal(alternates.size, alternateTags.length, pathname)
    assert.deepEqual(alternates, sitemap.get(url)?.languages, pathname)
    if (!groups.has(identity)) groups.set(identity, new Map())
    groups.get(identity).set(lang, url)
    // One graph to a page, in which each thing is described once and every reference resolves.
    const graph = JSON.parse(only(tag => tag.type === 'application/ld+json').text)['@graph']
    const node = type => {
      const nodes = graph.filter(item => item['@type'] === type)
      assert.equal(nodes.length, 1, pathname + ' ' + type)
      return nodes[0]
    }
    const described = node(identity === '/' ? 'WebPage' : identity.startsWith('/blog/') ? 'BlogPosting' : articlePath.test(pathname) ? 'TechArticle' : 'CollectionPage')
    assert.equal(described.url, url)
    assert.equal(described.inLanguage, lang, pathname)
    assert.deepEqual([node('WebSite').name, node('WebSite').url], ['Master UI', origin + '/'])
    assert.equal(node('SoftwareSourceCode').alternateName, '@master/ui')
    const identifiers = new Set(graph.map(item => item['@id']))
    for (const key of ['isPartOf', 'about', 'publisher']) if (described[key]) assert.ok(identifiers.has(described[key]['@id']), pathname + ' ' + key)
    // The page and the sitemap give the same day, read from the history; a page not committed yet has none.
    assert.equal(described.dateModified ?? '', sitemap.get(url).modified, pathname)
    if (described.keywords) {
      names.set(pathname, described.keywords)
      for (const name of described.keywords) assert.ok(html.includes(name.replaceAll('&', '&amp;')), pathname + ' does not show ' + name)
    }
    if (described.mainEntity) lists.set(pathname, described.mainEntity.itemListElement.map(item => new URL(item.url).pathname))
    if (described.dateModified) {
      assert.ok(described.datePublished <= described.dateModified && described.dateModified <= tomorrow, pathname + ' ' + described.dateModified)
      dates.set(url, described.dateModified)
    }
    if (identity !== '/') {
      const trail = node('BreadcrumbList').itemListElement
      assert.ok(trail?.length >= 2, pathname)
      assert.equal(trail.at(-1).item, url)
      trail.forEach((item, i) => assert.ok(item.name && item.position === i + 1 && sitemap.has(item.item), item.item))
    }
    pages.set(pathname, locale)
    anchors.set(pathname, ids)
    outbound.set(pathname, links)
  }
  assert.equal(pages.size, sitemap.size)
  // Dates that are all one day are the day of a build, which search engines learn to ignore.
  if (dates.size) assert.ok(new Set(dates.values()).size > 1, 'Every page has the same date')
  for (const editions of groups.values()) {
    const expected = new Map(editions)
    if (expected.has('en')) expected.set('x-default', expected.get('en'))
    for (const url of editions.values()) assert.deepEqual(sitemap.get(url).languages, editions.size === 1 ? new Map() : expected, url)
  }

  for (const locale of locales) {
    const prefix = locale === 'en' ? '' : '/' + locale
    const indexPath = prefix + '/llms.txt'
    const index = markdownReferences(await read(indexPath.slice(1))).links.map(link => new URL(link.url, origin)).filter(url => url.origin === origin).map(url => url.pathname)
    const search = JSON.parse(await read('search/' + locale + '.json'))
    const searchable = [...pages].filter(([path, lang]) => lang === locale && editionOf(path).identity !== '/').map(([path]) => path)
    assert.deepEqual(search.map(entry => entry.url).sort(), searchable.sort(), 'Search routes for ' + locale)
    const articles = [...pages].filter(([pathname, lang]) => lang === locale && articlePath.test(pathname)).map(([pathname]) => pathname + '.md')
    assert.deepEqual(index.filter(path => path.endsWith('.md')).sort(), articles.sort(), indexPath)
    if (locale === 'en') assert.deepEqual(index.filter(path => path.endsWith('/llms.txt')).sort(), locales.filter(lang => lang !== 'en').map(lang => '/' + lang + '/llms.txt').sort())
    outbound.set(indexPath, index)
    // An overview's data lists every page of its section, in the order the index gives them.
    for (const section of ['components', 'charts', 'blocks', 'pages', 'blog']) {
      const overview = prefix + '/' + section
      assert.deepEqual(lists.get(overview), index.filter(path => path.startsWith(overview + '/') && path.endsWith('.md')).map(path => path.slice(0, -3)), overview)
    }
  }
  for (const file of files) {
    if (!file.endsWith('.md') || !articlePath.test('/' + file.slice(0, -3))) continue
    const pathname = '/' + file
    assert.ok(pages.has(pathname.slice(0, -3)), 'Orphan Markdown ' + pathname)
    const markdown = await read(file)
    // A document read on its own says which page it is, when that page changed and where the others are listed.
    const page = origin + pathname.slice(0, -3)
    const { locale } = editionOf(pathname)
    const about = /^---\ntitle: (".+")\ndescription: (".+")\n(?:keywords: (\[".+"\])\n)?url: (.+)\n(?:updated: (.+)\n)?index: (.+)\n---\n\n# (.+)\n/.exec(markdown)
    assert.ok(about, 'Front matter of ' + pathname)
    assert.deepEqual([about[4], about[5] ?? '', about[6]], [page, sitemap.get(page).modified, origin + (locale === 'en' ? '' : '/' + locale) + '/llms.txt'], pathname)
    assert.ok(JSON.parse(about[1]) && JSON.parse(about[2]), pathname)
    // The other names of a page are the same ones on the page, in its data and in its Markdown edition.
    assert.deepEqual(names.get(pathname.slice(0, -3)) ?? [], JSON.parse(about[3] ?? '[]'), pathname)
    preserveFences(markdown, prose => { assert.doesNotMatch(prose, /^<ComponentLinks\b/m, file); return prose })
    const refs = markdownReferences(markdown)
    anchors.set(pathname, refs.anchors)
    outbound.set(pathname, refs.links.map(link => link.url))
  }
  for (const [page, links] of outbound) for (const href of links) {
    const url = new URL(href, origin + page)
    if (url.origin !== origin) continue
    const path = decodeURIComponent(url.pathname)
    assert.ok(anchors.has(path) || files.has(path.slice(1)), page + ' links to missing ' + href)
    if (url.hash && anchors.has(path)) assert.ok(anchors.get(path).has(decodeURIComponent(url.hash.slice(1))), page + ' links to missing ' + href)
  }
})
