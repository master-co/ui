import assert from 'node:assert/strict'
import { test } from 'node:test'
import { completeGraph, editionOf, headTitleOf, pageOf, pngSize, renderSitemap, withHeadTitle } from '../scripts/seo.mjs'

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
  assert.equal(completeGraph(completed, pageOf(completed, origin)), completed)
  const component = page('<link rel="canonical" href="https://ui.master.co/components/button">')
  assert.match(completeGraph(component, pageOf(component, origin)), /og:type" content="website"/)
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
