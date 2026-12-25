import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { sharePreviewAssetsIn, sharedSplits, topLevelBoundaries } from '../scripts/preview-assets.mjs'
import { addSpeculationRules, speculationRules } from '../scripts/speculation-rules.mjs'
import { compactCodeMarkup } from '../scripts/code-markup.mjs'
import { deliverCode, deliverCodeIn, loader, plainLines } from '../scripts/code-delivery.mjs'

const site = fileURLToPath(new URL('../', import.meta.url))
const sha256 = value => createHash('sha256').update(value).digest('hex')
const srcdoc = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
const props = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll("'", '&#39;').replaceAll('"', '&quot;')

test('a top-level boundary ignores braces in strings and comments', () => {
    const css = '@layer a,b;.x{content:"}"}/* } */@layer a{.y{color:red}}'
    assert.deepEqual(topLevelBoundaries(css).map(end => css.slice(0, end)), ['@layer a,b;', '@layer a,b;.x{content:"}"}', css])
})

test('each theme splits where its previews stop sharing, at the same place for every preview', () => {
    const library = '@layer theme,base,defaults,components,utilities;' + Array.from({ length: 40 }, (_, index) => `@layer components{.c${index}{color:red}}`).join('')
    const paper = '@layer theme,base,defaults,components,utilities;' + Array.from({ length: 30 }, (_, index) => `@layer components{.p${index}{color:blue}}`).join('')
    const own = name => `@layer theme{:root{--${name}:1}}@layer utilities{.${name}{gap:1px}}`
    const sheets = new Map([['a', library + own('a')], ['b', library + own('b')], ['c', library + own('c')], ['d', paper + own('d')], ['e', paper + own('e')], ['f', own('f')]])
    const splits = sharedSplits(sheets)
    for (const name of ['a', 'b', 'c']) assert.equal(splits.get(name), library.length)
    for (const name of ['d', 'e']) assert.equal(splits.get(name), paper.length)
    assert.equal(splits.has('f'), false)
})

test('previews link the shared stylesheet and their own, and load large scripts as files', async () => {
    const out = await mkdtemp(path.join(tmpdir(), 'master-ui-preview-delivery-'))
    try {
        await mkdir(path.join(out, 'preview-styles'))
        await mkdir(path.join(out, 'components'))
        const library = '@layer theme,base,defaults,components,utilities;' + '@layer components{.btn{color:red}}'.repeat(20)
        const css = { a: library + '@layer utilities{.p-lg{padding:1.5rem}}', b: library + '@layer utilities{.gap-md{gap:1rem}}' }
        for (const value of Object.values(css)) await writeFile(path.join(out, 'preview-styles', `${sha256(value)}.css`), value)
        const bundle = `"use strict";var MasterUI=(()=>{const s='</div>&"';return {attach(){}}})();\n;MasterUI.attach()`.padEnd(20_000, ' ')
        const documentOf = (value, script) => `<!doctype html><html lang="en"><head><style>a{}</style><link rel="stylesheet" href="/preview-styles/${sha256(value)}.css"></head><body><p>'Tom' & "Jerry"</p>${script ? `<script>${bundle}</script>` : ''}<script>small()</script></body></html>`
        const island = document => `<astro-island uid="x" props="${props(JSON.stringify({ title: [0, 'Title'], document: [0, document] }))}"><iframe title="Title" srcdoc="${srcdoc(document)}"></iframe></astro-island>`
        const page = `<!doctype html><html><head></head><body>${island(documentOf(css.a, true))}${island(documentOf(css.b, false))}</body></html>`
        await writeFile(path.join(out, 'components/demo.html'), page)

        await sharePreviewAssetsIn(out)

        const html = await readFile(path.join(out, 'components/demo.html'), 'utf8')
        const decode = value => value.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&')
        const documents = [...html.matchAll(/\ssrcdoc="([^"]*)"/g)].map(([, value]) => decode(value))
        const hydrated = [...html.matchAll(/\sprops="([^"]*)"/g)].map(([, value]) => JSON.parse(decode(value)).document[1])
        assert.deepEqual(hydrated, documents, 'the island hydrates the document its iframe was written with')

        const shared = sha256(library)
        for (const [index, value] of Object.values(css).entries()) {
            const links = [...documents[index].matchAll(/<link rel="stylesheet" href="\/preview-styles\/([0-9a-f]{64})\.css">/g)].map(([, name]) => name)
            assert.equal(links.length, 2)
            assert.equal(links[0], shared)
            const files = await Promise.all(links.map(name => readFile(path.join(out, 'preview-styles', `${name}.css`), 'utf8')))
            assert.equal(files.join(''), value, 'the two stylesheets are the original, in order')
        }
        const remaining = await readdir(path.join(out, 'preview-styles'))
        for (const value of Object.values(css)) assert.ok(!remaining.includes(`${sha256(value)}.css`), 'a split stylesheet is not deployed')

        const scripts = await readdir(path.join(out, 'preview-scripts'))
        assert.equal(scripts.length, 1)
        assert.equal(await readFile(path.join(out, 'preview-scripts', scripts[0]), 'utf8'), bundle)
        assert.match(documents[0], new RegExp(`<script src="/preview-scripts/${scripts[0]}"></script><script>small\\(\\)</script>`))
        assert.match(documents[0], /<p>'Tom' & "Jerry"<\/p>/)
        assert.ok(!html.includes('var MasterUI'), 'the bundle is not inline anywhere')
    } finally {
        await rm(out, { recursive: true, force: true })
    }
})

test('a code block keeps its tokens, colors, hover class and text, and loses the marks no page reads', () => {
    const semantic = color => `<span class="mcss-semantic mcss-semantic-enumMember mcss-semantic-role-utility-semantic" data-semantic-token-type="enumMember" data-semantic-token-modifiers data-highlight-role="utility.semantic" style="color:${color}">`
    const host = active => `<span class="mcss-host mcss-host-role-class-attribute-value${active ? ' mcss-host-active-on-hover' : ''}" data-master-css-host-role="class-attribute-value" style="color:var(--ui-code-string)">`
    const line = inner => `<span class="line code-line ui-code-line"><span class="ha">class</span><span class="hp">=</span>${inner}</span>`
    const code = [
        line(`${host(true)}<span class="hs">sheet </span>${semantic('var(--ui-code-string)')}overflow-hidden</span>${semantic('var(--ui-code-number)')}2</span></span>`),
        line(`${host(false)}${semantic('var(--ui-code-string)')}p-lg</span></span>`)
    ].join('\n')
    const page = `<p class="mcss-host" data-highlight-role="x">prose</p><pre class="shiki master-site code-block" tabindex="0"><code>${code}</code></pre>`
    assert.equal(compactCodeMarkup(page), '<p class="mcss-host" data-highlight-role="x">prose</p><pre class="shiki master-site code-block" tabindex="0"><code>' + [
        line('<span class="mcss-host-active-on-hover" style="color:var(--ui-code-string)"><span class="hs">sheet </span>overflow-hidden<span style="color:var(--ui-code-number)">2</span></span>'),
        line('<span style="color:var(--ui-code-string)">p-lg</span>')
    ].join('\n') + '</code></pre>')
    const spaced = (gap, blank) => `<pre class="shiki"><code>${line(`${gap('  ')}<span class="hp">}</span>${gap(' ')}<span class="hn">2</span>`)}<span class="line code-line ui-code-line">${blank}</span></code></pre>`
    assert.equal(compactCodeMarkup(spaced(gap => `<span class="ht">${gap}</span>`, '  ')), spaced(gap => gap, '  '), 'a token of spaces is its spaces, and a line of spaces is still a line')
    const nested = `<pre class="shiki"><code>${host(true)}${'x'.repeat(50_000)}<span class="hs"><span>deeper</span></span></span></code></pre>`
    const started = performance.now()
    assert.ok(!compactCodeMarkup(nested).includes('data-'))
    assert.ok(performance.now() - started < 1000, 'a span the unwrapping cannot read fails at once')
})

test('every page prefetches the pages its links lead to, once', () => {
    const page = '<!doctype html><html><head><title>x</title></head><body><iframe srcdoc="&lt;head>&lt;/head>"></iframe></body></html>'
    const ruled = addSpeculationRules(page)
    assert.equal(ruled.match(/type="speculationrules"/g).length, 1)
    assert.ok(ruled.indexOf('type="speculationrules"') < ruled.indexOf('</head>'))
    assert.equal(addSpeculationRules(ruled), ruled)
    assert.equal(speculationRules.prefetch[0].eagerness, 'moderate')
})

test('content-named assets are cached for good and the fonts for a month', async () => {
    const headers = await readFile(path.join(site, 'public/_headers'), 'utf8')
    for (const directory of ['_astro', 'preview-styles', 'preview-scripts', 'preview-code']) {
        assert.match(headers, new RegExp(`^/${directory}/\\*\\n  Cache-Control: public, max-age=31536000, immutable$`, 'm'))
    }
    assert.match(headers, /^\/fonts\/\*\n  Cache-Control: public, max-age=2592000, stale-while-revalidate=31536000$/m)
    assert.doesNotMatch(headers, /\/assets\/fonts/)
})

const line = text => `<span class="line code-line ui-code-line">${text}</span>`
const highlighted = (...lines) => lines.map(text => line(text.replace(/[<>=]/g, mark => `<span class="hp">${mark === '<' ? '&#x3C;' : mark}</span>`))).join('')
const panel = (code, head = '') => `<div class="code-panel ui-code" data-lang="tsx">${head}<pre class="shiki master-site code-block" tabindex="0"><code>${code}</code></pre></div>`
const editions = code => ['html', 'react', 'svelte', 'vue'].map(language => `<div data-code-language="${language}">${panel(code(language))}</div>`).join('')
const tray = (source, page = false) => `<figure class="tray ui-tray" data-component-preview="x"${page ? ' data-page-preview' : ''} data-source-mode="replace"><figcaption class="ui-tray-head"><div class="ui-tray-tools"></div></figcaption><div class="ui-demo-preview" data-demo-panel="preview"></div><div class="ui-demo-source" data-demo-panel="source">${source}</div></figure>`
const copied = html => [...html.matchAll(/<span class="line[^"]*"[^>]*>([\s\S]*?)<\/span>(?=<span class="line|<\/code>|$)/g)]
  .map(([, text]) => text.replace(/<[^>]*>/g, '').replaceAll('&#x3C;', '<').replaceAll('&lt;', '<').split('\n').map(text => text.replace(/[\t ]+$/u, '')).join('\n')).join('\n')

test('highlighted lines become their text, copied the same', () => {
    const code = highlighted('<div class="a">  ', '  <b>x</b>', '</div>')
    const plain = plainLines(code)
    assert.equal(plain, line('&lt;div class="a">\n  &lt;b>x&lt;/b>\n&lt;/div>'), 'one line element, each line trimmed at its end')
    assert.equal(copied(plain), copied(code))
    const marked = code.replace('<span class="line code-line ui-code-line">', '<span class="line code-line ui-code-line" data-mark="added">')
    assert.equal(plainLines(marked).match(/class="line/g).length, 3, 'a marked line keeps an element of its own')
    assert.equal(copied(plainLines(marked)), copied(marked))
})

test("a component's framework editions and a page's every source are delivered as text", () => {
    const source = language => highlighted(`<button class="btn">${language}</button>`)
    const example = ['index.html', 'main.js'].map((name, index) => `<div role="tabpanel" id="t-${index}" data-code-tabs-panel-name="${name}" data-lang="js"${index ? ' hidden' : ''}>${panel(highlighted(name))}</div>`).join('')
    const prose = panel(highlighted('<p>prose</p>'))
    const page = `<!doctype html><html><head></head><body>${prose}${tray(editions(source))}${tray(editions(source), true)}${tray(example, true)}${tray(panel(highlighted('<i>only</i>')))}</body></html>`
    const { html, files } = deliverCode(page)
    const delivered = [...html.matchAll(/<code data-code-src="\/preview-code\/([0-9a-f]{32})\.txt">/g)].map(([, name]) => name)
    // Component tray: React, Svelte and Vue (3). Page tray: all four (4). Example: both files (2). The prose and a
    // component's only source stay highlighted.
    assert.equal(delivered.length, 9)
    assert.equal(new Set(delivered).size, files.size, 'one file per distinct highlighted source')
    assert.ok(html.includes(prose), 'code outside a tray is untouched')
    assert.ok(html.includes(panel(highlighted('<i>only</i>'))), "a component's only source keeps its highlighting")
    assert.equal(html.split('data-code-language="html"><div class="code-panel ui-code" data-lang="tsx"><pre class="shiki master-site code-block" tabindex="0"><code><span').length, 2, "only the component's HTML edition is still highlighted")
    for (const [name, code] of files) {
        assert.equal(name, sha256(code).slice(0, 32))
        assert.ok(code.startsWith('<span class="line'))
    }
    assert.equal(html.split(loader).length, 2, 'the loader comes once, before the body ends')
    assert.ok(html.endsWith(`${loader}</body></html>`))
    assert.equal(copied(html.replace(/<code data-code-src="[^"]+">/g, '<code>')), copied(page), 'every source copies the same text')
    assert.deepEqual(deliverCode(html), { html, files: new Map() }, 'a rewritten page stays as it is')
    assert.deepEqual(deliverCode('<!doctype html><html><body><p>no code</p></body></html>').files.size, 0)
})

test('the highlighted code a page loads is written once, by its content', async () => {
    const out = await mkdtemp(path.join(tmpdir(), 'master-ui-code-delivery-'))
    try {
        const page = `<!doctype html><html><head></head><body>${tray(editions(language => highlighted(`<a class="link">${language}</a>`)))}</body></html>`
        await mkdir(path.join(out, 'tw/components'), { recursive: true })
        await writeFile(path.join(out, 'components.html'), page)
        await writeFile(path.join(out, 'tw/components.html'), page)
        await writeFile(path.join(out, 'plain.html'), '<!doctype html><html><body><p>no trays</p></body></html>')
        await deliverCodeIn(out)
        const written = (await readdir(path.join(out, 'preview-code'))).sort()
        assert.equal(written.length, 3, 'two language editions of a page share the files of its three framework editions')
        const html = await readFile(path.join(out, 'tw/components.html'), 'utf8')
        for (const [, name] of html.matchAll(/data-code-src="\/preview-code\/([0-9a-f]{32})\.txt"/g)) assert.ok(written.includes(`${name}.txt`))
        assert.equal(await readFile(path.join(out, 'plain.html'), 'utf8'), '<!doctype html><html><body><p>no trays</p></body></html>')
    } finally {
        await rm(out, { recursive: true, force: true })
    }
})
