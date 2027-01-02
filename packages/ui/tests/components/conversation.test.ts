import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium, firefox, webkit, type Browser, type Page } from 'playwright'

/**
 * What only a browser can say of a conversation and of the markup a model writes into it: that prose draws an element
 * as the component that does the same work draws it, stops at the first class and keeps an even rhythm; that an
 * answer, its files and its actions stand on the edges they should; that quiet actions, and the small controls over
 * a picture, are there when they are looked for and large enough to press; and that a sum ends on one edge. Run it after a build, with MASTER_UI_BROWSER as in
 * tests/frameworks/browser.test.ts.
 */
const engine = process.env.MASTER_UI_BROWSER ?? 'chromium'
const browsers = { chromium, firefox, webkit }
if (!(engine in browsers)) throw new Error(`Unknown MASTER_UI_BROWSER: ${engine}`)

let browser: Browser
let css: string

before(async () => {
  css = await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8')
  browser = await browsers[engine as keyof typeof browsers].launch({ channel: process.env.MASTER_UI_BROWSER_CHANNEL })
})

after(async () => { await browser?.close() })

interface Options { width?: number, dark?: boolean, touch?: boolean, forced?: boolean }

async function show(html: string, { width = 720, dark = false, touch = false, forced = false }: Options = {}) {
  const page = await browser.newPage({ viewport: { width: width + 32, height: 900 }, hasTouch: touch, isMobile: touch && engine !== 'firefox', colorScheme: dark ? 'dark' : 'light', forcedColors: forced ? 'active' : 'none', reducedMotion: 'reduce' })
  await page.setContent(`<!doctype html><html style="color-scheme:${dark ? 'dark' : 'light'}"><head><meta name="viewport" content="width=device-width"><style>${css}</style></head><body style="margin:0;padding:16px;color:var(--color-text-body);font-size:14px"><main style="width:${width}px">${html}</main></body></html>`)
  // tsx names the functions inside a callback with a helper the page does not have.
  await page.evaluate('globalThis.__name = value => value')
  return page
}

/** Computed values of the first element a selector finds, or of one of its pseudo-elements. */
const styles = (page: Page, selector: string, properties: string[], side?: string) =>
  page.evaluate(({ selector, properties, side }) => {
    const style = getComputedStyle(document.querySelector(selector)!, side)
    return Object.fromEntries(properties.map(property => [property, style.getPropertyValue(property)]))
  }, { selector, properties, side })

/** A fade is over, so what is read is where it ends. */
const settled = (page: Page) => page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {}))).then(() => {}))

interface Box { left: number, right: number, top: number, bottom: number, width: number, height: number }
const box = (page: Page, selector: string) => page.evaluate(selector => document.querySelector(selector)!.getBoundingClientRect().toJSON(), selector) as Promise<Box>
const near = (actual: number, expected: number, message: string) => assert.ok(Math.abs(actual - expected) <= .6, `${message}: ${actual}, not ${expected}`)

const corner = 'border-top-left-radius'
/** An element, the same markup in the classes that do its work, and what the two have to agree on. */
const pairs: { element: string, plain: string, classed: string, properties: string[], side?: string }[] = [
  { element: 'a', plain: '<p><a href="#">Words</a></p>', classed: '<p><a class="link" href="#">Words</a></p>', properties: ['color', 'text-decoration-line', 'text-decoration-thickness', 'text-underline-offset', corner] },
  { element: 'code', plain: '<p><code>Words</code></p>', classed: '<p><code class="code">Words</code></p>', properties: ['color', 'background-color', 'box-shadow', 'font-size', 'font-family', 'padding-left', 'padding-top', corner] },
  { element: 'mark', plain: '<p><mark>Words</mark></p>', classed: '<p><mark class="mark">Words</mark></p>', properties: ['color', 'background-color', 'padding-left', 'margin-left', corner] },
  { element: 'pre', plain: '<pre><code>Words</code></pre>', classed: '<pre class="code-block"><code>Words</code></pre>', properties: ['color', 'background-color', 'box-shadow', 'font-size', 'line-height', 'font-family', 'padding-left', 'padding-top', 'overflow-x', 'tab-size', corner] },
  { element: 'blockquote', plain: '<blockquote>Words</blockquote>', classed: '<blockquote class="quote">Words</blockquote>', properties: ['color', 'padding-top'] },
  { element: 'blockquote', side: '::before', plain: '<blockquote>Words</blockquote>', classed: '<blockquote class="quote">Words</blockquote>', properties: ['width', 'left', 'border-top-left-radius'] },
  { element: 'li', plain: '<ul><li>Words</li></ul>', classed: '<ul class="bullets"><li class="bullets-item">Words</li></ul>', properties: ['padding-left', 'margin-top', 'list-style-type'] },
  { element: 'li', side: '::before', plain: '<ul><li>Words</li></ul>', classed: '<ul class="bullets"><li class="bullets-item">Words</li></ul>', properties: ['content', 'left', 'width', 'height', 'background-color'] },
  { element: 'ol', plain: '<ol><li>Words</li></ol>', classed: '<ol class="bullets bullets-numbered"><li class="bullets-item">Words</li></ol>', properties: ['padding-left', 'list-style-type'] },
  { element: 'ol li', plain: '<ol><li>Words</li></ol>', classed: '<ol class="bullets bullets-numbered"><li class="bullets-item">Words</li></ol>', properties: ['padding-left', 'list-style-type'] },
  { element: 'img', plain: '<figure><img alt="" width="40" height="20"></figure>', classed: '<figure class="figure"><img class="figure-media" alt="" width="40" height="20"></figure>', properties: ['display', 'width', 'outline-width', 'outline-color', 'outline-offset', corner] },
  { element: 'figcaption', plain: '<figure><figcaption>Words</figcaption></figure>', classed: '<figure class="figure"><figcaption class="figure-caption">Words</figcaption></figure>', properties: ['font-size', 'line-height'] },
]

test('prose draws an element as the component that does the same work', async () => {
  for (const dark of [false, true]) {
    const page = await show('', { dark })
    for (const { element, side, plain, classed, properties } of pairs) {
      await page.evaluate(({ plain, classed }) => { document.querySelector('main')!.innerHTML = `<div class="prose" style="font-size:16px">${plain}</div><section style="font-size:16px;line-height:1.6">${classed}</section>` }, { plain, classed })
      assert.deepEqual(await styles(page, `.prose ${element}`, properties, side), await styles(page, `section ${element}`, properties, side), `${element}${side ?? ''} ${dark ? 'in the dark' : ''}`)
    }
    await page.close()
  }
})

test('prose stops at the first class, lets a renderer’s own names through, and begins again where it is asked to', async () => {
  const page = await show(`<div class="prose" id="prose">
    <p id="first">Words</p>
    <div class="alert" id="alert"><div class="alert-body"><p class="alert-title">Title</p><p id="inside">Words</p><a id="link" href="#">Link</a></div></div>
    <p class="lead" id="lead">Words</p>
    <pre><code class="language-json" id="code">{}</code></pre>
    <ul class="contains-task-list"><li class="task-list-item" id="task"><input type="checkbox" disabled checked id="box"> Words</li></ul>
    <div class="scroll-area scroll-area-inline prose" id="area"><table id="table"><tr><td>Words</td></tr></table></div>
  </div><section><a id="outside" href="#">Link</a></section>`)
  // In the alert nothing of the prose is left: the link there is the same as one on the page.
  assert.deepEqual(await styles(page, '#link', ['text-decoration-thickness', 'text-underline-offset', corner]), await styles(page, '#outside', ['text-decoration-thickness', 'text-underline-offset', corner]))
  assert.equal((await styles(page, '#code', ['background-color']))['background-color'], 'rgba(0, 0, 0, 0)')
  assert.equal((await styles(page, '#box', ['width'])).width, '16px')
  const task = await box(page, '#task')
  near((await box(page, '#box')).left, task.left, 'the box of a task stands where its marker would')
  near((await box(page, '#table')).width, (await box(page, '#area')).width, 'a table in a scroll area is drawn, over its width')
  // A component stands one gap under what is before it, as a paragraph does.
  const gap = 16 * .875
  near((await box(page, '#alert')).top - (await box(page, '#first')).bottom, gap, 'over a component')
  near((await box(page, '#lead')).top - (await box(page, '#alert')).bottom, gap, 'over an element with a class')
  await page.close()
})

test('prose has one rhythm, touches its edges, and a rule of the project wins without weight', async () => {
  const blocks = ['<h2>Title</h2>', '<p>Words</p>', '<ul><li>One</li><li>Two<ul><li>In it</li></ul></li></ul>', '<pre><code>x</code></pre>', '<table><tr><td>x</td></tr></table>', '<blockquote><p>x</p></blockquote>', '<p>Last</p>']
  const page = await show(`<div class="prose prose-sm" id="prose">${blocks.join('')}</div>`)
  const gaps = await page.evaluate(() => {
    const children = [...document.querySelectorAll('#prose > *')].map(element => element.getBoundingClientRect())
    const prose = document.querySelector('#prose')!.getBoundingClientRect()
    return { between: children.slice(1).map((rect, index) => rect.top - children[index].bottom), first: children[0].top - prose.top, last: prose.bottom - children.at(-1)!.bottom }
  })
  for (const gap of gaps.between) near(gap, 10.5, 'between two blocks')
  near(gaps.first, 0, 'over the first'); near(gaps.last, 0, 'under the last')
  // The least weight there is, in the layer a project writes in.
  await page.addStyleTag({ content: '@layer components { p { margin-block-start: 3px } }' })
  assert.equal((await styles(page, '#prose > p', ['margin-block-start']))['margin-block-start'], '3px')
  await page.close()
})

const answer = (name = '') => `<li class="message message-plain"><div class="message-body" ${name && `id="${name}"`}><p class="m(0)">Words of an answer</p></div>
  <div class="message-actions message-actions-quiet" ${name && `id="${name}-actions"`}><button type="button" class="btn btn-quiet btn-square btn-sm" aria-label="Copy"><svg class="icon" viewBox="0 0 16 16"></svg></button></div></li>`
const question = (name = '') => `<li class="message message-sent"><div class="message-bubble" ${name && `id="${name}"`}>A question</div>
  <div class="message-actions message-actions-quiet" ${name && `id="${name}-actions"`}><button type="button" class="btn btn-quiet btn-square btn-sm" aria-label="Edit"><svg class="icon" viewBox="0 0 16 16"></svg></button></div></li>`

test('a plain turn stands on the page’s edges, with its files and its actions', async () => {
  const page = await show(`<ol id="log" style="margin:0;padding:0">${question('asked')}<li class="message message-plain"><div class="message-body" id="body">
      <div style="display:grid;grid-template-columns:1fr 1fr" id="files"><button type="button" class="file file-interactive" id="file"><span class="file-page"></span><span class="file-body"><span class="file-name">A</span></span></button></div>
      <pre class="code-block" id="wide">${'x'.repeat(400)}</pre></div>
      <div class="message-actions" id="actions"><button type="button" class="btn btn-quiet btn-square btn-sm" aria-label="Copy"><svg class="icon" viewBox="0 0 16 16"></svg></button></div></li></ol>`, { width: 360 })
  const log = await box(page, '#log'), body = await box(page, '#body')
  near(body.left, log.left, 'the words start on the page’s edge'); near(body.right, log.right, 'and reach the other one')
  near((await box(page, '#file')).left, log.left, 'a file in an answer starts where the words do')
  near((await box(page, '#wide')).width, log.width, 'a long line of code scrolls in its own block')
  near((await box(page, '#actions .icon')).left, log.left, 'the first drawing, not its button, stands on the edge')
  near((await box(page, '#asked-actions .btn')).right, (await box(page, '#asked')).right, 'under a question the row ends where the bubble does')
  await page.close()
})

test('quiet actions wait for the pointer or the focus, and keep their room', async () => {
  const turns = `<ol style="margin:0;padding:0">${question('q1')}${answer('a1')}${question('q2')}${answer('a2')}</ol>`
  const page = await show(turns)
  const seen = async (id: string) => {
    await settled(page)
    return (await styles(page, `#${id}-actions`, ['opacity'])).opacity === '1'
  }
  assert.deepEqual([await seen('q1'), await seen('a1'), await seen('q2'), await seen('a2')], [false, false, false, true], 'only the newest at rest')
  const before = await box(page, '#a2')
  await page.hover('#a1')
  assert.deepEqual([await seen('q1'), await seen('a1')], [false, true], 'the turn under the pointer')
  assert.deepEqual(await box(page, '#a2'), before, 'and nothing moves')
  await page.hover('#a2')
  await page.focus('#q1-actions .btn')
  assert.equal(await seen('q1'), true, 'the turn with the focus')
  await page.evaluate(() => { (document.activeElement as HTMLElement).blur(); document.querySelector('#a1-actions .btn')!.setAttribute('aria-pressed', 'true') })
  assert.deepEqual([await seen('q1'), await seen('a1')], [false, true], 'a row with a button that is on')
  // Half an answer is not copied: its row keeps its place and is out of reach.
  await page.evaluate(() => document.querySelector('#a2')!.parentElement!.setAttribute('aria-busy', 'true'))
  assert.equal((await styles(page, '#a2-actions', ['visibility'])).visibility, 'hidden')
  assert.deepEqual(await box(page, '#a2'), before)
  await page.close()

  const phone = await show(turns, { width: 343, touch: true })
  if (await phone.evaluate(() => !matchMedia('(hover: hover)').matches)) {
    for (const id of ['q1', 'a1', 'q2', 'a2']) assert.equal((await styles(phone, `#${id}-actions`, ['opacity'])).opacity, '1', `${id} on a touch screen`)
  }
  await phone.close()
})

const cross = (label: string, classes: string) => `<button type="button" class="btn btn-quiet btn-square ${classes}" aria-label="${label}"><svg class="icon" viewBox="0 0 16 16"></svg></button>`
const tile = (id: string, classes = '', more = '') => `<div class="file file-tile ${classes}" id="${id}"><span class="file-thumb" style="background:#456"></span><span class="file-body"><span class="file-name">${id}.png</span></span><span class="file-end">${cross(`Remove ${id}`, 'btn-2xs')}</span>${more}</div>`

/** How far from its middle a control still answers, across and down, by asking the page what is under the point. */
const reach = (page: Page, selector: string) => page.evaluate(selector => {
  const element = document.querySelector(selector)!, rect = element.getBoundingClientRect()
  const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2
  const answers = (dx: number, dy: number) => element.contains(document.elementFromPoint(x + dx, y + dy))
  let left = 0, right = 0, up = 0, down = 0
  while (left < 40 && answers(-left - .5, 0)) left += .5
  while (right < 40 && answers(right + .5, 0)) right += .5
  while (up < 40 && answers(0, -up - .5)) up += .5
  while (down < 40 && answers(0, down + .5)) down += .5
  return { width: left + right, height: up + down }
}, selector)

test('the smallest button is 24px, and its drawing keeps the weight of the words', async () => {
  const page = await show(`${cross('Remove', 'btn-2xs')}<button type="button" class="btn btn-2xs" id="words">Undo</button>`)
  const square = await box(page, '.btn-square')
  near(square.width, 24, 'its width'); near(square.height, 24, 'its height')
  near((await box(page, '#words')).height, 24, 'one with words')
  assert.deepEqual(await styles(page, '.btn-square .icon', ['width', 'height', 'stroke-width']), { width: '12px', height: '12px', 'stroke-width': '1.25px' })
  await page.close()

  const phone = await show(`<div class="file" id="failed"><span class="file-page"></span><span class="file-body"><span class="file-name">A</span></span><span class="file-end">${cross('Retry', 'btn-2xs')}${cross('Remove', 'btn-2xs')}</span></div>`, { width: 343, touch: true })
  if (await phone.evaluate(() => matchMedia('(pointer: coarse)').matches)) {
    for (const label of ['Retry', 'Remove']) {
      const { width } = await reach(phone, `[aria-label="${label}"]`)
      assert.ok(width >= 43, `${label} is a finger’s width beside another one, not ${width}`)
    }
  }
  await phone.close()
})

test('the cross on a picture waits for the pointer or the focus, and stays while there is something to stop', async () => {
  const bar = '<span class="file-progress" role="progressbar" aria-valuenow="40" style="--value:40%"></span>'
  const tiles = `<div style="display:flex;gap:16px">${tile('one')}${tile('two')}${tile('sending', '', bar)}${tile('failed', 'file-failed')}</div>`
  const page = await show(tiles)
  const seen = async (id: string) => {
    await settled(page)
    return (await styles(page, `#${id} .file-end`, ['opacity'])).opacity === '1'
  }
  assert.deepEqual([await seen('one'), await seen('two'), await seen('sending'), await seen('failed')], [false, false, true, true], 'at rest')
  await page.hover('#one')
  assert.deepEqual([await seen('one'), await seen('two')], [true, false], 'the tile under the pointer')
  const plate = await box(page, '#one .btn')
  near(plate.width, 18, 'its plate is 18px'); near(plate.height, 18, 'both ways')
  const target = await reach(page, '#one .btn')
  assert.ok(target.width >= 23.5 && target.height >= 23.5, `and its target 24px, not ${target.width} by ${target.height}`)
  await page.hover('#failed')
  await page.keyboard.press('Tab')
  await page.focus('#two .btn')
  assert.deepEqual([await seen('one'), await seen('two')], [false, true], 'the tile with the focus')
  await page.close()

  const phone = await show(tiles, { width: 343, touch: true })
  if (await phone.evaluate(() => !matchMedia('(hover: hover)').matches)) {
    for (const id of ['one', 'two', 'sending', 'failed']) assert.equal((await styles(phone, `#${id} .file-end`, ['opacity'])).opacity, '1', `${id} on a touch screen`)
  }
  await phone.close()
})

test('a quiet control on a card waits for its card, and stays where it is in use', async () => {
  const card = (id: string, more = '') => `<article class="card" id="${id}" style="width:180px"><div class="card-media"><div class="card-image" style="height:100px;background:#456"></div>
    <input class="checkbox card-select card-overlay card-overlay-quiet" type="checkbox" aria-label="Select ${id}">
    ${cross(`More about ${id}`, 'btn-xs card-overlay card-overlay-end card-overlay-quiet').replace('<button', `<button id="${id}-more"`)}${more}</div><header class="card-header"><h3 class="card-title"><a class="card-link" href="#">${id}</a></h3></header></article>`
  const grid = `<div id="grid" style="display:flex;gap:16px">${card('a')}${card('b', '<div class="menu" popover id="menu"><button type="button" class="menu-item">Rename</button></div>')}</div>`
  const page = await show(grid)
  const seen = async (id: string) => {
    await settled(page)
    const read = [(await styles(page, `#${id} .card-select`, ['opacity'])).opacity, (await styles(page, `#${id}-more`, ['opacity'])).opacity]
    assert.equal(read[0], read[1], `both controls of ${id} are seen or neither`)
    return read[0] === '1'
  }
  assert.deepEqual([await seen('a'), await seen('b')], [false, false], 'at rest')
  // The glyph, not the box, is level with the checkbox in the other corner.
  const mark = await box(page, '#a .card-select'), glyph = await box(page, '#a-more .icon')
  assert.ok(Math.abs((mark.top + mark.bottom) / 2 - (glyph.top + glyph.bottom) / 2) <= 1.1, 'the two are level')
  await page.hover('#a .card-title')
  assert.deepEqual([await seen('a'), await seen('b')], [true, false], 'the card under the pointer')
  await page.mouse.move(0, 880)
  await page.keyboard.press('Tab')
  await page.focus('#b .card-link')
  assert.deepEqual([await seen('a'), await seen('b')], [false, true], 'the card with the focus')
  await page.evaluate(() => { (document.activeElement as HTMLElement).blur(); (document.querySelector('#menu') as HTMLElement).showPopover() })
  await settled(page)
  assert.equal((await styles(page, '#b-more', ['opacity'])).opacity, '1', 'the button whose menu is open')
  await page.evaluate(() => { (document.querySelector('#menu') as HTMLElement).hidePopover(); (document.activeElement as HTMLElement)?.blur(); (document.querySelector('#a .card-select') as HTMLInputElement).checked = true })
  assert.deepEqual([await seen('a'), await seen('b')], [true, false], 'a card that is selected')
  await page.evaluate(() => (document.querySelector('#grid') as HTMLElement).style.setProperty('--card-overlay-rest', '1'))
  assert.deepEqual([await seen('a'), await seen('b')], [true, true], 'a grid that asks for them all')
  await page.close()

  const phone = await show(grid, { width: 400, touch: true })
  if (await phone.evaluate(() => !matchMedia('(hover: hover)').matches)) {
    for (const id of ['a', 'b']) assert.equal((await styles(phone, `#${id}-more`, ['opacity'])).opacity, '1', `${id} on a touch screen`)
  }
  await phone.close()
})

test('a composer’s notice fills its head, and its button lines up with send', async () => {
  const page = await show(`<form class="composer" id="composer"><div class="composer-notice" id="notice"><span>Editing your question</span><div class="composer-end"><button type="button" class="btn btn-quiet btn-square btn-sm" aria-label="Close" id="close"><svg class="icon" viewBox="0 0 16 16"></svg></button></div></div>
    <textarea class="composer-field" aria-label="Message" id="field"></textarea><div class="composer-toolbar"><div class="composer-end"><button class="btn btn-primary btn-square btn-sm" aria-label="Send" id="send"><svg class="icon" viewBox="0 0 16 16"></svg></button></div></div></form>`, { width: 360 })
  const composer = await box(page, '#composer'), notice = await box(page, '#notice')
  near(notice.top, composer.top, 'from its top'); near(notice.left, composer.left, 'from one side'); near(notice.right, composer.right, 'to the other')
  near((await box(page, '#close')).right, (await box(page, '#send')).right, 'the two buttons end on one line')
  await page.evaluate(() => { document.querySelector<HTMLElement>('#notice')!.hidden = true })
  assert.equal((await box(page, '#notice')).height, 0)
  await page.close()
})

test('a sum ends on one edge, and the total is the larger', async () => {
  const page = await show(`<dl class="data-list data-list-amounts" id="sum"><div class="data-list-item"><dt class="data-list-term">Subtotal</dt><dd class="data-list-value">$184.00</dd></div>
    <div class="data-list-item" hidden><dt class="data-list-term">Discount</dt><dd class="data-list-value">−$18.40</dd></div>
    <div class="data-list-item data-list-total"><dt class="data-list-term">Total</dt><dd class="data-list-value">$1,186.48</dd></div></dl>`, { width: 260 })
  const ends = await page.evaluate(() => [...document.querySelectorAll('.data-list-item:not([hidden]) .data-list-value')].map(value => {
    const range = document.createRange(); range.selectNodeContents(value); return range.getBoundingClientRect().right
  }))
  const sum = await box(page, '#sum')
  for (const end of ends) near(end, sum.right, 'a figure ends on the list’s edge')
  const size = async (selector: string) => parseFloat((await styles(page, selector, ['font-size']))['font-size'])
  assert.ok(await size('.data-list-total .data-list-value') > await size('.data-list-item:first-child .data-list-value'))
  await page.close()

  // In forced colors the rules are borders, and there is one: over the total, and none under it.
  const forced = await show(`<dl class="data-list data-list-amounts">${['', ' data-list-total', ''].map(part => `<div class="data-list-item${part}"><dt class="data-list-term">Line</dt><dd class="data-list-value">$1</dd></div>`).join('')}</dl>`, { forced: true })
  assert.deepEqual(await forced.evaluate(() => [...document.querySelectorAll('.data-list-item')].map(item => { const style = getComputedStyle(item); return [style.borderTopWidth, style.borderBottomWidth].join(' ') })), ['0px 0px', '1px 0px', '0px 0px'])
  await forced.close()
})

test('a row that names a group does not answer the pointer', async () => {
  const page = await show(`<table class="table table-interactive"><tbody>
    <tr class="table-row" id="group"><th class="table-heading" scope="rowgroup" colspan="2">January</th></tr>
    <tr class="table-row" id="full"><td class="table-cell table-full" colspan="2">January</td></tr>
    <tr class="table-row" id="row"><td class="table-cell">INV-118</td><td class="table-cell">$184.00</td></tr></tbody></table>`)
  const paint = (id: string) => page.evaluate(id => ['', '::before', '::after'].flatMap(side => [document.querySelector(`#${id}`)!, ...document.querySelectorAll(`#${id} > *`)].map(element => { const style = getComputedStyle(element, side || undefined); return [style.backgroundColor, style.boxShadow, style.opacity, style.content].join() })).join('|'), id)
  for (const id of ['group', 'full', 'row']) {
    await page.mouse.move(0, 0)
    const rest = await paint(id)
    await page.hover(`#${id}`)
    const hovered = await paint(id)
    if (id === 'row') assert.notEqual(hovered, rest, 'a row does')
    else assert.equal(hovered, rest, `#${id}`)
  }
  await page.close()
})
