import assert from 'node:assert/strict'
import { test } from 'node:test'
import { datesOf, postDatesOf, readHistory } from '../scripts/page-dates.mjs'
import { describe, openingOf, widthOf } from '../scripts/page-description.mjs'
import { filmsOf, bylineOf, completeGraph, descriptionsOf, editionOf, headTitleOf, listOf, namesIn, pageOf, pngSize, renderSitemap, withDescription, withHeadTitle } from '../scripts/seo.mjs'
import { structuredData } from '../scripts/structured-data.mjs'

const origin = 'https://ui.master.co'
const page = (head, body = '') => `<!doctype html><html><head>${head}</head><body>${body}</body></html>`

test('an edition shares its pathname with the other editions of the page', () => {
  assert.deepEqual(editionOf('/components/button'), { locale: 'en', identity: '/components/button' })
  assert.deepEqual(editionOf('/tw/components/button'), { locale: 'tw', identity: '/components/button' })
  assert.deepEqual(editionOf('/ja'), { locale: 'ja', identity: '/' })
  assert.deepEqual(editionOf('/'), { locale: 'en', identity: '/' })
})

test('only an indexable page with a canonical URL on the origin is listed', () => {
  assert.equal(pageOf(page('<title>x</title>'), origin), undefined)
  assert.equal(pageOf(page('<meta name="robots" content="noindex"><link rel="canonical" href="https://ui.master.co/404">'), origin), undefined)
  assert.equal(pageOf(page('<link rel="canonical" href="https://elsewhere.dev/a">'), origin), undefined)
  // A tag written inside an inline script is not the page's.
  assert.equal(pageOf(page('<script>"<link rel=\\"canonical\\" href=\\"https://ui.master.co/a\\">"</script>'), origin), undefined)
  assert.equal(pageOf(page('<link rel="canonical" href="https://ui.master.co/ko/guide/theme">'), origin).url, 'https://ui.master.co/ko/guide/theme')
})

test('the Open Graph identity is completed once, from the canonical URL', () => {
  const html = page('<link rel="canonical" href="https://ui.master.co/tw/guide/theme"><meta property="og:title" content="主題">')
  const completed = completeGraph(html, pageOf(html, origin))
  assert.match(completed, /<meta property="og:url" content="https:\/\/ui\.master\.co\/tw\/guide\/theme">/)
  assert.match(completed, /<meta property="og:type" content="article">/)
  assert.match(completed, /<meta property="og:locale" content="zh_TW"><\/head>/)
  assert.match(completed, /<meta name="robots" content="max-image-preview:large">/)
  assert.equal(completeGraph(completed, pageOf(completed, origin)), completed)
  const component = page('<link rel="canonical" href="https://ui.master.co/components/button">')
  assert.match(completeGraph(component, pageOf(component, origin)), /og:type" content="website"/)
  const post = page('<link rel="canonical" href="https://ui.master.co/ja/blog/master-ui-v2">')
  assert.match(completeGraph(post, pageOf(post, origin)), /og:type" content="article"/)
  const posts = page('<link rel="canonical" href="https://ui.master.co/blog">')
  assert.match(completeGraph(posts, pageOf(posts, origin)), /og:type" content="website"/)
})

test('a post says who signed it and the day it shows', () => {
  const masthead = '<header class="blog-article-masthead">'
    + '<p><span>Release</span><time datetime="2026-12-26">December 26, 2026</time></p>'
    + '<div><a class="blog-article-author" href="https://example.com/ada"><img src="/ada.jpg" alt=""><span>Ada &amp; co</span></a>'
    + '<span class="blog-article-author"><img src="/alan.jpg" alt=""><span>Alan</span></span></div></header>'
  assert.deepEqual(bylineOf(page('', masthead)), {
    authors: [{ name: 'Ada & co', url: 'https://example.com/ada' }, { name: 'Alan' }], published: '2026-12-26'
  })
  assert.equal(bylineOf(page('', '<header class="doc-header"><h1>Button</h1></header>')), undefined)

  const { '@graph': graph } = structuredData({
    origin, kind: 'post', url: origin + '/blog/master-ui-v2-6', title: 'Master UI 2.6', description: 'Flows.', locale: 'en',
    dates: { published: '2026-12-26', modified: '2026-12-30' }, crumbs: [], authors: [{ name: 'Ada', url: 'https://example.com/ada' }]
  })
  const post = graph.find(node => node['@type'] === 'BlogPosting')
  assert.equal(post.headline, 'Master UI 2.6')
  assert.equal(post.datePublished.slice(0, 10), '2026-12-26')
  assert.equal(post.dateModified.slice(0, 10), '2026-12-30')
  assert.deepEqual(post.author, [{ '@type': 'Person', name: 'Ada', url: 'https://example.com/ada' }])
})

test('a film in a post is described as a video, and the post names it', () => {
  const video = '<video class="film-video" src="/film/eight-details.mp4" poster="/film/eight-details.webp" width="864" height="1080" controls playsinline preload="none"'
    + ' aria-label="Eight &amp; more" data-film="eight-details" data-duration="PT36S" data-uploaded="2026-12-30" data-description="36 seconds."></video>'
  const films = filmsOf(page('', video), origin)
  assert.deepEqual(films, [{
    name: 'Eight & more', description: '36 seconds.', uploadDate: '2026-12-30', duration: 'PT36S',
    contentUrl: 'https://ui.master.co/film/eight-details.mp4', thumbnailUrl: 'https://ui.master.co/film/eight-details.webp'
  }])
  assert.deepEqual(filmsOf(page('', '<video src="/demo/moonrise.mp4"></video>'), origin), [])
  assert.throws(() => filmsOf('<video data-film="x" src="/film/x.mp4">', origin), /no name/)
  const url = origin + '/tw/blog/master-ui-v2-5'
  const { '@graph': graph } = structuredData({ origin, kind: 'post', url, title: 'Master UI 2.5', description: 'Porcelain.', locale: 'tw', crumbs: [], films })
  const film = graph.find(node => node['@type'] === 'VideoObject')
  assert.equal(film.inLanguage, 'zh-TW')
  assert.deepEqual(graph.find(node => node['@type'] === 'BlogPosting').video, [{ '@id': film['@id'] }])
  const plain = structuredData({ origin, kind: 'post', url, title: 'Master UI 2.5', description: 'Porcelain.', locale: 'tw', crumbs: [] })['@graph']
  assert.ok(!plain.some(node => node['@type'] === 'VideoObject' || node.video))
})

test('a PNG card the site serves gets its size and its text alternative', () => {
  const sizeOf = url => url.startsWith('https://ui.master.co/') && url.endsWith('.png') ? { width: 1200, height: 630 } : undefined
  const html = page('<link rel="canonical" href="https://ui.master.co/components/button"><meta property="og:title" content="Button &amp; more">'
    + '<meta property="og:image" content="https://ui.master.co/og/0123abcd.png"><meta name="twitter:image" content="https://ui.master.co/og/0123abcd.png">')
  const completed = completeGraph(html, pageOf(html, origin), sizeOf)
  for (const tag of ['<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">', '<meta property="og:image:type" content="image/png">',
    '<meta property="og:image:alt" content="Button &amp; more">', '<meta name="twitter:image:alt" content="Button &amp; more">']) assert.ok(completed.includes(tag), tag)
  // A cover keeps the text alternative it was given.
  const cover = page('<link rel="canonical" href="https://ui.master.co/"><meta property="og:title" content="Master UI">'
    + '<meta property="og:image" content="https://ui.master.co/brand/cover.png"><meta property="og:image:alt" content="The hero">')
  const covered = completeGraph(cover, pageOf(cover, origin), sizeOf)
  assert.ok(covered.includes('<meta name="twitter:image:alt" content="The hero">'))
  assert.equal(covered.match(/og:image:alt/g).length, 1)
  const elsewhere = page('<link rel="canonical" href="https://ui.master.co/"><meta property="og:image" content="https://cdn.example/card.png">')
  assert.doesNotMatch(completeGraph(elsewhere, pageOf(elsewhere, origin), sizeOf), /og:image:width/)
})

test('a PNG is measured from its header', () => {
  const header = Buffer.alloc(24)
  header.write('\x89PNG\r\n\x1a\n', 0, 'latin1'); header.write('IHDR', 12, 'latin1'); header.writeUInt32BE(2400, 16); header.writeUInt32BE(1260, 20)
  assert.deepEqual(pngSize(header), { width: 2400, height: 1260 })
  assert.throws(() => pngSize(Buffer.alloc(24)), /PNG/)
})

test('sitemap bytes do not depend on the order in which pages and locales were found', () => {
  const groups = new Map([
    ['/z', new Map([['ja', 'https://ui.master.co/ja/z'], ['en', 'https://ui.master.co/z']])],
    ['/a', new Map([['tw', 'https://ui.master.co/tw/a?x=1&y=2']])]
  ])
  const reversed = new Map([...groups].reverse().map(([key, editions]) => [key, new Map([...editions].reverse())]))
  const xml = renderSitemap(groups)
  assert.equal(renderSitemap(reversed), xml)
  assert.deepEqual([...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1]), [
    'https://ui.master.co/tw/a?x=1&amp;y=2', 'https://ui.master.co/z', 'https://ui.master.co/ja/z'
  ])
  assert.equal(xml.match(/hreflang="x-default" href="https:\/\/ui\.master\.co\/z"/g)?.length, 2)
  assert.equal(xml.match(/hreflang="ja"/g)?.length, 2)
})

test('the sitemap dates a URL whose history is known and leaves the others undated', () => {
  const groups = new Map([['/a', new Map([['en', 'https://ui.master.co/a'], ['tw', 'https://ui.master.co/tw/a']])]])
  const xml = renderSitemap(groups, new Map([['https://ui.master.co/tw/a', '2026-12-01']]))
  assert.match(xml, /<loc>https:\/\/ui\.master\.co\/tw\/a<\/loc>\n {4}<lastmod>2026-12-01<\/lastmod>/)
  assert.equal(xml.match(/<lastmod>/g).length, 1)
})

test('a page is dated by the files that hold its words, not by the build', () => {
  const files = readHistory(['@2026-12-20', '', 'site/content/components/button/content.mdx', 'packages/ui/components/button.json',
    '@2026-12-10', '', 'site/content/components/button/content.tw.mdx', 'site/content/components/chip/content.mdx',
    '@2026-11-01', '', 'site/content/components/button/content.mdx', 'site/content/components/page.astro', 'site/content/page.astro', ''].join('\n'))
  assert.deepEqual(files.get('site/content/components/button/content.mdx'), { published: '2026-11-01', modified: '2026-12-20' })
  assert.deepEqual(datesOf('/components/button', 'en', files), { published: '2026-11-01', modified: '2026-12-20' })
  // A translation is published with its own file; the contract it is written from still changes it.
  assert.deepEqual(datesOf('/components/button', 'tw', files), { published: '2026-12-10', modified: '2026-12-20' })
  assert.equal(datesOf('/components/button', 'ja', files), undefined)
  // An overview changes when a page joins its section, not when one of its pages is edited.
  assert.deepEqual(datesOf('/components', 'en', files), { published: '2026-11-01', modified: '2026-12-10' })
  assert.deepEqual(datesOf('/', 'ko', files), { published: '2026-11-01', modified: '2026-11-01' })
  assert.equal(datesOf('/components/button', 'en', new Map()), undefined)
})

test('a post is published on the day it shows and changes when its text does', () => {
  const files = readHistory(['@2026-12-30', '', 'site/content/blog/release/content.mdx', ''].join('\n'))
  assert.deepEqual(postDatesOf('2026-11-18', '/blog/release', 'en', files), { published: '2026-11-18', modified: '2026-12-30' })
  // Written ahead of its day, or not committed yet: it cannot have changed before it was published.
  assert.deepEqual(postDatesOf('2027-01-05', '/blog/release', 'en', files), { published: '2027-01-05', modified: '2027-01-05' })
  assert.deepEqual(postDatesOf('2026-11-18', '/blog/release', 'tw', files), { published: '2026-11-18', modified: '2026-11-18' })
})

test('a short description is completed with whole sentences from the page, never cut or invented', () => {
  const markdown = (opening, label = '') => `---\ntitle: "Switch"\n---\n\n# Switch\n\nA native checkbox drawn as a switch.\n\n${label}${opening}\n`
  const use = 'A setting that takes effect at once, such as [notifications](/a). Use a `checkbox` for a choice that is submitted.'
  const component = markdown(use, '**Use it for**\n\n')
  assert.deepEqual(openingOf(component), { text: 'A setting that takes effect at once, such as notifications. Use a checkbox for a choice that is submitted.', labelled: true })
  assert.equal(describe('A native checkbox drawn as a switch.', component, 'en'),
    'A native checkbox drawn as a switch. A setting that takes effect at once, such as notifications. Use a checkbox for a choice that is submitted.')
  // An opening paragraph says the subject itself, so it replaces a shorter description instead of following it.
  assert.equal(describe('Short.', markdown('A pricing table sets plans side by side. Each has one button.'), 'en'), 'A pricing table sets plans side by side. Each has one button.')
  // A sentence that does not fit is left out whole, and full-width sentences are joined without a space.
  assert.equal(describe('Short.', markdown(`First sentence. A second ${'very '.repeat(40)}long one.`), 'en'), 'First sentence.')
  // The first sentence may pass the width a result shows, up to 200 columns; a sentence after it may not.
  const first = `First ${'very '.repeat(33)}long.`, second = `Then ${'very '.repeat(26)}long.`
  assert.equal(describe('Short.', markdown(first), 'en'), first)
  assert.equal(describe('Short.', markdown(`First. ${second} ${second}`), 'en'), `First. ${second}`)
  assert.equal(describe('Short.', markdown(`First ${'very '.repeat(50)}long.`), 'en'), 'Short.')
  assert.equal(widthOf('開關 on'), 7)
  assert.equal(describe('以開關呈現的核取方塊。', markdown('立即生效的設定。', '**適用情境**\n\n'), 'tw'), '以開關呈現的核取方塊。立即生效的設定。')
  const long = 'A description that already fills the two lines a search result gives it is left exactly as its author wrote it, whatever follows.'
  assert.equal(describe(long, component, 'en'), long)
  for (const opening of ['## Heading', '| a | b |', '- item', '<div>']) assert.equal(describe('Short.', markdown(opening), 'en'), 'Short.')
})

test('only a library article has its description completed, and only for the search result', () => {
  const head = path => `<title>FAQ - Master UI</title><meta name="description" content="Say &quot;why&quot;."><link rel="canonical" href="https://ui.master.co${path}"><meta property="og:description" content="Say &quot;why&quot;.">`
  const markdown = '# FAQ\n\nSay "why".\n\nQuestions & answers a visitor opens one at a time, "in place".'
  const pagesOf = paths => new Map(paths.map(path => [path, pageOf(page(head(path)), origin)]))
  const pages = pagesOf(['/blocks/faq', '/guide/faq', '/blocks', '/'])
  const descriptions = descriptionsOf(pages, () => markdown)
  const completed = withDescription(page(head('/blocks/faq')), pages.get('/blocks/faq'), descriptions.get('/blocks/faq'))
  assert.match(completed, /<meta name="description" content="Questions &amp; answers a visitor opens one at a time, &quot;in place&quot;\.">/)
  assert.match(completed, /<meta property="og:description" content="Say &quot;why&quot;\.">/)
  for (const path of ['/guide/faq', '/blocks', '/']) {
    const other = page(head(path))
    assert.equal(withDescription(other, pages.get(path), descriptions.get(path)), other)
  }
  // Two pages that open with the same paragraph would read the same in a list of results, so each keeps its own line;
  // the same words in another language are another list.
  const shared = descriptionsOf(pagesOf(['/charts/pie', '/charts/donut', '/tw/charts/pie']), () => markdown)
  assert.deepEqual([...shared.values()], ['Say "why".', 'Say "why".', 'Questions & answers a visitor opens one at a time, "in place".'])
  assert.deepEqual([...descriptionsOf(pagesOf(['/charts/pie']), () => undefined).values()], ['Say "why".'])
})

test('structured data names one page, one site, one package and one publisher, joined by their identifiers', () => {
  const url = origin + '/tw/components/button'
  const graph = structuredData({ origin, kind: 'article', url, title: '按鈕', description: '說明', image: origin + '/og/a.png', locale: 'tw',
    dates: { published: '2026-11-01', modified: '2026-12-20' }, crumbs: [{ name: 'Master UI', url: origin + '/tw' }, { name: '按鈕', url }] })['@graph']
  const of = type => graph.filter(node => node['@type'] === type)
  for (const type of ['TechArticle', 'BreadcrumbList', 'WebSite', 'SoftwareSourceCode', 'Organization']) assert.equal(of(type).length, 1, type)
  const [article] = of('TechArticle'), [site] = of('WebSite'), [software] = of('SoftwareSourceCode'), [publisher] = of('Organization')
  assert.equal(article.inLanguage, 'zh-TW')
  assert.deepEqual([article.datePublished, article.dateModified], ['2026-11-01', '2026-12-20'])
  assert.equal(article.isPartOf['@id'], site['@id'])
  assert.equal(article.about['@id'], software['@id'])
  assert.equal(article.publisher['@id'], publisher['@id'])
  // Other products share the name, so the package and the repository identify this one.
  assert.equal(software.alternateName, '@master/ui')
  assert.equal(software.codeRepository, 'https://github.com/master-co/ui')
  assert.ok(software.sameAs.includes('https://www.npmjs.com/package/@master/ui'))
  const home = structuredData({ origin, kind: 'home', url: origin + '/', title: 'Master UI', description: 'x', locale: 'en' })['@graph']
  assert.equal(home[0]['@type'], 'WebPage')
  assert.ok(!('dateModified' in home[0]) && !home.some(node => node['@type'] === 'BreadcrumbList'))
  assert.equal(structuredData({ origin, kind: 'overview', url: origin + '/blocks', title: 'Blocks', description: 'x', locale: 'en', crumbs: [] })['@graph'][0]['@type'], 'CollectionPage')
})

test('a page says its other names, and an overview lists its pages in the order of its index', () => {
  const markdown = '---\ntitle: "Dialog"\ndescription: "A modal."\nkeywords: ["modal","side \\"sheet\\""]\nurl: https://ui.master.co/components/dialog\n---\n\n# Dialog\n\nkeywords: ["not these"]\n'
  assert.deepEqual(namesIn(markdown), ['modal', 'side "sheet"'])
  assert.deepEqual(namesIn(markdown.replace(/keywords.*\n/, '')), [])
  const article = structuredData({ origin, kind: 'article', url: origin + '/components/dialog', title: 'Dialog', description: 'x', locale: 'en', keywords: ['modal'] })['@graph'][0]
  assert.deepEqual(article.keywords, ['modal'])
  assert.ok(!('keywords' in structuredData({ origin, kind: 'article', url: origin + '/guide/ai', title: 'AI', description: 'x', locale: 'en', keywords: [] })['@graph'][0]))
  const index = `- [Hero](${origin}/tw/blocks/hero.md): …\n- [Cart](${origin}/tw/blocks/cart.md): …\n- [Docs](${origin}/tw/pages/docs.md): …`
  const pages = new Map([['/tw/blocks/cart', { title: '購物車' }], ['/tw/blocks/hero', { title: '主視覺' }], ['/tw/pages/docs', { title: '文件' }]])
  const list = listOf(index, origin + '/tw/blocks', pages)
  assert.deepEqual(list, [{ url: origin + '/tw/blocks/hero', name: '主視覺' }, { url: origin + '/tw/blocks/cart', name: '購物車' }])
  const overview = structuredData({ origin, kind: 'overview', url: origin + '/tw/blocks', title: '區塊', description: 'x', locale: 'tw', crumbs: [], list })['@graph'][0]
  assert.equal(overview.mainEntity.numberOfItems, 2)
  assert.deepEqual(overview.mainEntity.itemListElement[1], { '@type': 'ListItem', position: 2, name: '購物車', url: origin + '/tw/blocks/cart' })
})

test('a section article names what it is in its document title, not in its heading', () => {
  assert.equal(headTitleOf('Coachmark', '{name} UI component'), 'Coachmark UI component')
  assert.equal(headTitleOf('棒グラフ', '{name}コンポーネント'), '棒グラフコンポーネント')
  // A name that already ends with the phrase's noun gives it up, so every title reads in the phrase's order.
  assert.equal(headTitleOf('빈 상태 블록', '{name} UI 블록'), '빈 상태 UI 블록')
  assert.equal(headTitleOf('空狀態區塊', '{name} UI 區塊'), '空狀態 UI 區塊')
  assert.equal(headTitleOf('空の状態ブロック', '{name} UI ブロック'), '空の状態 UI ブロック')
  const html = page('<title>코치마크 - Master UI</title><link rel="canonical" href="https://ui.master.co/ko/components/coachmark"><meta property="og:title" content="코치마크">', '<h1>코치마크</h1>')
  const titled = withHeadTitle(html, pageOf(html, origin), { '{name} UI component': '{name} UI 컴포넌트' })
  assert.match(titled, /<title>코치마크 UI 컴포넌트 - Master UI<\/title>/)
  assert.match(titled, /<meta property="og:title" content="코치마크"><\/head><body><h1>코치마크<\/h1>/)
  assert.throws(() => withHeadTitle(html, pageOf(html, origin), {}), /Missing ko translation/)
  const escaped = page('<title>Q &amp; A - Master UI</title><link rel="canonical" href="https://ui.master.co/blocks/faq"><meta property="og:title" content="Q &amp; A">')
  assert.match(withHeadTitle(escaped, pageOf(escaped, origin), {}), /<title>Q &amp; A UI block - Master UI<\/title>/)
  // Overviews, guides and titles written by hand keep theirs.
  for (const [path, title] of [['/components', 'Components'], ['/guide/theme', 'Theme'], ['/charts/bar', 'Bars']]) {
    const other = page(`<title>${title} - Master UI</title><link rel="canonical" href="https://ui.master.co${path}"><meta property="og:title" content="${path === '/charts/bar' ? 'Bar chart' : title}">`)
    assert.equal(withHeadTitle(other, pageOf(other, origin), {}), other)
  }
})
