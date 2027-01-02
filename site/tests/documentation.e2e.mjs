import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { readFile, readdir, stat, mkdir, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, extname, resolve, sep } from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const { chromium, firefox, webkit } = createRequire(resolve(root, 'packages/ui/package.json'))('playwright')
const engine = process.env.MASTER_UI_BROWSER ?? 'chromium'
assert.ok({ chromium, firefox, webkit }[engine], `Unknown browser: ${engine}`)
const output = resolve(process.env.MASTER_UI_SITE_OUTPUT ?? resolve(root, 'site/out'))
const evidence = resolve(process.env.MASTER_UI_SITE_EVIDENCE ?? resolve(root, 'site/.cache/documentation-tests', engine))
const measurements = []
const noScripts = new WeakSet()
const endOfField = process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End'
let browser, server, origin

async function serve(directory) {
  assert.ok(existsSync(resolve(directory, 'components/poll.html')), `Build the documentation before testing: ${directory}`)
  const http = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
      let file = resolve(directory, `.${pathname}`)
      if (file !== directory && !file.startsWith(directory + sep)) throw new Error('Outside output')
      if (!extname(file)) file += existsSync(file + '.html') ? '.html' : '/index.html'
      if (!(await stat(file)).isFile()) throw new Error('Not a file')
      const type = { '.html': 'text/html', '.md': 'text/markdown', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }[extname(file)] ?? 'application/octet-stream'
      response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' })
      response.end(await readFile(file))
    } catch { response.writeHead(404); response.end('Not found') }
  })
  await new Promise(resolve => http.listen(0, '127.0.0.1', resolve))
  return { server: http, origin: `http://127.0.0.1:${http.address().port}` }
}

before(async () => {
  await mkdir(evidence, { recursive: true })
  ;({ server, origin } = await serve(output))
  browser = await { chromium, firefox, webkit }[engine].launch({ channel: process.env.MASTER_UI_BROWSER_CHANNEL })
})
after(async () => {
  await browser?.close()
  await new Promise(resolve => server ? server.close(resolve) : resolve())
  await mkdir(evidence, { recursive: true })
  await writeFile(resolve(evidence, 'measurements.json'), JSON.stringify({ engine, output, measurements }, null, 2))
})

const near = (actual, expected, message, tolerance = .5) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: ${actual} vs ${expected}`)
async function settle(page) {
  if (noScripts.has(page)) return // Native CSS layout still runs; script callbacks do not.
  await page.evaluate(async () => { await document.fonts.ready; await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))) })
}
/**
 * Opens a page and waits until it has arrived: it has loaded, and for half a second nothing it asked for has been on
 * its way. The requests are counted here, since Playwright's `networkidle` sometimes never comes in WebKit on Linux
 * to a page that holds lazy previews, with every request ended and every document complete.
 */
async function arrive(page, url) {
  const open = new Set()
  let changed = Date.now()
  const started = request => { open.add(request); changed = Date.now() }
  const ended = request => { open.delete(request); changed = Date.now() }
  page.on('request', started); page.on('requestfinished', ended); page.on('requestfailed', ended)
  try {
    const response = await page.goto(url)
    const loaded = Date.now()
    while (open.size || Date.now() - changed < 500) {
      assert.ok(Date.now() - loaded < 30000, `${url} still waits for ${[...open].map(request => request.url()).join(', ')}`)
      await new Promise(resolve => setTimeout(resolve, 50))
    }
    return response
  } finally {
    page.off('request', started); page.off('requestfinished', ended); page.off('requestfailed', ended)
  }
}
async function visit(page, route, textScale = 1) {
  const response = await arrive(page, origin + route)
  assert.equal(response.status(), 200)
  if (textScale !== 1) await page.addStyleTag({ content: `html { font-size: ${textScale * 100}% }` })
  await settle(page)
}
async function noOuterOverflow(page) {
  const size = await page.evaluate(() => ({ content: document.documentElement.scrollWidth, viewport: innerWidth }))
  assert.ok(size.content <= size.viewport + 1, `Outer document overflows: ${JSON.stringify(size)}`)
}
async function box(locator) { const value = await locator.boundingBox(); assert.ok(value); return value }

async function capture(locator, name) {
  await locator.screenshot({ path: resolve(evidence, `${name}.png`) })
}

async function tableGeometry(page, stress = false) {
  if (stress) await page.locator('.contract-table td').first().evaluate(element => { element.textContent = '以鍵盤調整滑桿數值，保留清楚的狀態與說明。'.repeat(8) })
  const frame = page.locator('.contract-table').last()
  const table = await box(frame)
  const preview = await box(page.locator('[data-component-preview]').first())
  near(table.x, preview.x, 'Contract frame start follows the preview frame')
  near(table.width, preview.width, 'Contract frame width follows the preview frame')
  const material = await frame.evaluate(element => {
    const style = getComputedStyle(element)
    return { radius: parseFloat(style.borderTopLeftRadius), shadow: style.boxShadow, background: style.backgroundColor, width: element.clientWidth, scrollWidth: element.scrollWidth, overflow: style.overflowX }
  })
  assert.ok(material.radius > 0, 'The contract table has a real surface contour')
  assert.notEqual(material.background, 'rgba(0, 0, 0, 0)', 'The contract table surface is painted')
  assert.equal(await frame.getAttribute('role'), 'region')
  assert.equal(await frame.getAttribute('tabindex'), '0')
  assert.ok(await frame.getAttribute('aria-label'))
  assert.ok(['auto', 'scroll'].includes(material.overflow), 'Wide contract content scrolls in its frame')
  await noOuterOverflow(page)
  await frame.focus()
  const focus = await frame.evaluate(element => document.activeElement === element)
  assert.ok(focus, 'Keyboard can reach the overflow region')
  const focusPaint = await frame.evaluate(element => { const style = getComputedStyle(element); return { outline: style.outlineStyle, width: parseFloat(style.outlineWidth) } })
  assert.ok(focusPaint.outline !== 'none' && focusPaint.width > 0, 'The focused overflow region has a visible keyboard boundary')
  const reading = await frame.evaluate(element => {
    const table = element.querySelector('table')
    const defaults = [...element.querySelectorAll('td code')].map(code => {
      const range = document.createRange(), lines = new Map()
      const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) for (let offset = 0; offset < node.textContent.length; offset++) {
        range.setStart(node, offset); range.setEnd(node, offset + 1)
        const rect = range.getBoundingClientRect()
        const top = Math.round(rect.top)
        if (rect.width && rect.height) lines.set(top, (lines.get(top) ?? '') + node.textContent[offset])
      }
      return { text: code.textContent.trim(), fragments: [...lines.values()] }
    })
    return { tableWidth: table.getBoundingClientRect().width, minimum: parseFloat(getComputedStyle(table).minWidth), rootFont: parseFloat(getComputedStyle(document.documentElement).fontSize), defaults }
  })
  assert.ok(reading.minimum >= reading.rootFont * 32 - .5, 'Contract tables retain a readable minimum width')
  assert.ok(reading.tableWidth >= reading.minimum - .5)
  for (const value of reading.defaults) {
    if (value.text.startsWith('var(')) assert.ok(value.fragments.length <= 2 && value.fragments.every(fragment => fragment.trim().length >= 5), `A long default wraps into readable fragments: ${JSON.stringify(value)}`)
    else assert.equal(value.fragments.length, 1, `Numeric default remains complete: ${JSON.stringify(value)}`)
  }
  assert.ok(reading.defaults.some(value => value.text === '.375rem'))
  let keyboardScroll = 0
  if (material.scrollWidth > material.width + 1) {
    await frame.press('ArrowRight')
    const handle = await frame.elementHandle()
    await page.waitForFunction(element => element.scrollLeft > 0, handle)
    await frame.evaluate(element => new Promise(resolve => {
      let previous = element.scrollLeft, stable = 0
      const tick = () => {
        const current = element.scrollLeft
        stable = Math.abs(current - previous) < .01 ? stable + 1 : 0
        previous = current
        if (stable >= 4) resolve(); else requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    }))
    keyboardScroll = await frame.evaluate(element => element.scrollLeft)
    await frame.evaluate(element => element.scrollTo({ left: 0, behavior: 'instant' }))
    await page.waitForFunction(element => element.scrollLeft === 0, handle)
    await handle.dispose()
  }
  return { table, preview, material, reading, keyboardScroll, focusPaint }
}

async function copyGeometry(panel) {
  const overlay = panel.locator(':scope > .ui-copy')
  const outer = await box(panel), inner = await box(overlay)
  const gaps = { top: inner.y - outer.y, right: outer.x + outer.width - inner.x - inner.width, left: inner.x - outer.x, bottom: outer.y + outer.height - inner.y - inner.height }
  for (const [edge, gap] of Object.entries(gaps)) assert.ok(gap >= 3.5, `Copy background stays at least 4px inside the code contour (${edge}: ${gap}px)`)
  const radii = await panel.evaluate(element => {
    const owner = getComputedStyle(element), overlay = getComputedStyle(element.querySelector(':scope > .ui-copy'))
    return { outer: parseFloat(owner.borderStartEndRadius), inner: parseFloat(overlay.borderStartEndRadius), lower: parseFloat(overlay.borderEndEndRadius) }
  })
  near(radii.outer - radii.inner, gaps.right, 'Copy background shares the inset top corner')
  assert.equal(radii.lower, 0, 'The short copy overlay does not clamp its top corner with a second rounded end')
  return { outer, inner, gaps, radii }
}

async function pollGeometry(page, { state = true, forcedColors = false, reducedMotion = false, stress = false } = {}) {
  const tray = page.locator('[data-component-preview="several"]')
  if (stress) {
    await tray.locator('.ui-tray-title').evaluate(element => { element.textContent = '選擇多個答案，保留目前的值' })
    await tray.locator('[data-switch="view"] .segmented-item span').evaluateAll(elements => elements.forEach((element, index) => { element.textContent = index ? '程式碼' : '預覽' }))
  }
  await tray.scrollIntoViewIfNeeded()
  const frame = tray.locator('iframe')
  const preview = tray.locator('[data-demo-panel="preview"]')
  const source = tray.locator('[data-demo-panel="source"]')
  const viewport = tray.locator('[data-demo-viewport]')
  const header = tray.locator(':scope > .ui-tray-head')
  const before = { header: await box(header), panel: await box(preview), viewport: await box(viewport), iframe: await box(frame) }
  near(before.panel.y, before.header.y + before.header.height, 'Preview starts at the header bottom')
  const radii = await tray.evaluate(element => ({ outer: parseFloat(getComputedStyle(element).borderTopLeftRadius), inner: parseFloat(getComputedStyle(element.querySelector('[data-demo-viewport]')).borderTopLeftRadius), inset: parseFloat(getComputedStyle(element).paddingTop) }))
  near(radii.outer - radii.inner, radii.inset, 'Held window and tray are concentric')
  const iframeNode = await frame.elementHandle()
  if (state) {
    const choice = tray.frameLocator('iframe').getByLabel('Vue', { exact: false })
    await choice.focus()
    await choice.press('Space')
    assert.equal(await choice.isChecked(), true)
  }
  // Native keyboard radio navigation drives the CSS switch, without a bespoke click handler.
  await tray.locator('[data-view="preview"]').focus()
  await page.keyboard.press('ArrowRight')
  assert.equal(await tray.locator('[data-view="code"]').isChecked(), true)
  const code = await box(source)
  const copy = noScripts.has(page) ? undefined : await copyGeometry(source.locator('.code-panel:visible'))
  const currentHeader = await box(header)
  near(code.y, currentHeader.y + currentHeader.height, 'Code starts at the same header edge')
  assert.equal(await preview.evaluate(element => getComputedStyle(element).visibility), 'hidden')
  assert.equal(await preview.evaluate(element => element.getBoundingClientRect().height), 0)
  const hiddenWidth = await frame.evaluate(element => element.getBoundingClientRect().width)
  near(hiddenWidth, before.iframe.width, 'Hidden iframe keeps its width')
  assert.equal(await iframeNode.evaluate(element => element === element.closest('[data-component-preview]').querySelector('iframe')), true)
  if (forcedColors) {
    const selected = tray.locator('.segmented-item:has([data-view="code"])')
    const indicator = await selected.evaluate(element => ({ style: getComputedStyle(element).outlineStyle, width: parseFloat(getComputedStyle(element).outlineWidth) }))
    assert.notEqual(indicator.style, 'none', 'Forced colors retains the selected/focused switch boundary')
    assert.ok(indicator.width > 0)
  }
  if (reducedMotion) {
    const transition = await tray.locator('[data-switch="view"]').evaluate(element => { const style = getComputedStyle(element, '::before'); return { property: style.transitionProperty, duration: style.transitionDuration, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches } })
    assert.ok(transition.reduced)
    assert.ok(transition.property === 'none' || transition.duration.split(',').every(value => parseFloat(value) <= .001), `Reduced motion removes segmented-thumb travel: ${JSON.stringify(transition)}`)
  }
  await page.keyboard.press('ArrowLeft')
  assert.equal(await tray.locator('[data-view="preview"]').isChecked(), true)
  near((await box(frame)).height, before.iframe.height, 'Returning to Preview preserves authored height')
  if (state) assert.equal(await tray.frameLocator('iframe').getByLabel('Vue', { exact: false }).isChecked(), true, 'The reader selection survives both switches')
  await iframeNode.dispose()
  await noOuterOverflow(page)
  return { before, code, radii, hiddenWidth, copy }
}

async function guideGeometry(page, stress = false) {
  const figure = page.locator('[data-guide-figure="introduction"]')
  const title = figure.locator(':scope > .ui-tray-head .ui-tray-title')
  assert.equal(await title.textContent(), 'Markup, contract and implementation')
  assert.equal(await figure.locator(':scope > .ui-stage.sheet.sheet-flat').count(), 1)
  const caption = figure.locator(':scope > .ui-tray-caption')
  assert.match(await caption.textContent(), /The contract joins markup to its implementation/)
  assert.equal(await figure.locator('.guide-figure-art').getAttribute('aria-hidden'), 'true')
  if (stress) await caption.locator('p').evaluate(element => { element.textContent += ' 合約把標記、狀態與實作連接起來；文字放大後仍能完整閱讀。'.repeat(5) })
  const typography = await caption.evaluate(element => {
    const outer = getComputedStyle(element), inner = getComputedStyle(element.querySelector('.guide-figure-caption'))
    return { outer: [outer.fontSize, outer.lineHeight, outer.color], inner: [inner.fontSize, inner.lineHeight, inner.color] }
  })
  assert.deepEqual(typography.inner, typography.outer, 'Guide captions inherit the shared tray typography')
  const bounds = await box(figure)
  for (const part of [title, figure.locator(':scope > .ui-stage'), caption]) {
    const child = await box(part)
    assert.ok(child.x >= bounds.x && child.x + child.width <= bounds.x + bounds.width + 1, 'Figure parts remain inside their holder')
  }
  await noOuterOverflow(page)
  return { figure: bounds, title: await box(title), caption: await box(caption) }
}

const cases = []
for (const width of [390, 768, 1280]) for (const colorScheme of ['light', 'dark']) for (const deviceScaleFactor of [1, 2]) cases.push({ width, colorScheme, deviceScaleFactor })
cases.push({ width: 320, colorScheme: 'light', deviceScaleFactor: 1, textScale: 2, stress: true, reducedMotion: true })
cases.push({ width: 320, colorScheme: 'dark', deviceScaleFactor: 2, textScale: 2, stress: true, forcedColors: true })
for (const scenario of cases) {
  const name = `${scenario.width}-${scenario.colorScheme}-dpr${scenario.deviceScaleFactor}${scenario.textScale ? '-text200-cjk' : ''}${scenario.forcedColors ? '-forced' : ''}${scenario.reducedMotion ? '-reduced' : ''}`
  test(`${engine}: document surfaces ${name}`, { timeout: 90000 }, async () => {
    const page = await browser.newPage({ viewport: { width: scenario.width, height: 1000 }, colorScheme: scenario.colorScheme, deviceScaleFactor: scenario.deviceScaleFactor, hasTouch: scenario.width < 768, locale: scenario.stress ? 'zh-TW' : 'en-US', reducedMotion: scenario.reducedMotion ? 'reduce' : 'no-preference', forcedColors: scenario.forcedColors ? 'active' : 'none' })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (['warning', 'error'].includes(message.type()) && /hydration|mismatch/i.test(message.text())) errors.push(message.text()) })
    try {
      await visit(page, '/components/slider', scenario.textScale)
      const environment = await page.evaluate(() => ({ dark: document.documentElement.classList.contains('dark'), dpr: devicePixelRatio, forcedColors: matchMedia('(forced-colors: active)').matches, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches }))
      assert.equal(environment.dark, scenario.colorScheme === 'dark', 'The actual document follows the requested scheme')
      assert.equal(environment.dpr, scenario.deviceScaleFactor)
      if (scenario.forcedColors) assert.equal(environment.forcedColors, true, 'Forced colors emulation is actually active')
      if (scenario.reducedMotion) assert.equal(environment.reducedMotion, true)
      const table = await tableGeometry(page, scenario.stress)
      if (scenario.deviceScaleFactor === 1 && !scenario.stress) await capture(page.locator('.contract-table').last(), `after-${name}-table`)
      await visit(page, '/components/poll#several-answers', scenario.textScale)
      const poll = await pollGeometry(page, scenario)
      if (scenario.deviceScaleFactor === 1 && !scenario.stress) await capture(page.locator('[data-component-preview="several"]'), `after-${name}-poll`)
      await visit(page, '/guide/introduction', scenario.textScale)
      const guide = await guideGeometry(page, scenario.stress)
      if (scenario.deviceScaleFactor === 1 && !scenario.stress) await capture(page.locator('[data-guide-figure="introduction"]'), `after-${name}-figure`)
      assert.deepEqual(errors, [], 'No hydration/runtime errors')
      measurements.push({ name, scenario, environment, table, poll, guide })
    } catch (error) { await page.screenshot({ path: resolve(evidence, `${name}-failure.png`), fullPage: true }); throw error }
    finally { await page.close() }
  })
}

test(`${engine}: static HTML, native switching and portable Design anchors work without site JavaScript`, { timeout: 45000 }, async () => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 390, height: 1000 } })
  noScripts.add(page)
  try {
    await visit(page, '/components/poll#several-answers')
    assert.equal(await page.locator('[data-component-preview="several"] iframe').getAttribute('data-ready'), 'false')
    await pollGeometry(page, { state: false })
    await visit(page, '/guide/introduction')
    await guideGeometry(page)
    await visit(page, '/guide/design')
    const ids = ['ownership', 'native-behavior-and-explicit-contracts', 'moonstone-and-obsidian', 'choose-a-role-on-the-material-ladder', 'concentric-geometry-and-continuous-corners', 'state-feedback-on-a-stable-control', 'paper-demonstrates-a-different-material', 'customization-boundaries', 'components-layouts-and-blocks', 'guideline-to-implementation', 'review-a-change-together']
    const markdown = await (await fetch(origin + '/guide/design.md')).text()
    for (const id of ids) {
      assert.equal(await page.locator(`[id="${id}"]`).count(), 1)
      assert.ok(markdown.includes(`<a id="${id}"></a>`), `Portable anchor #${id}`)
    }
    await noOuterOverflow(page)
  } finally { await page.close() }
})

test(`${engine}: delayed preview hydration preserves SSR dimensions and native state`, { timeout: 45000 }, async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 1000 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (['warning', 'error'].includes(message.type()) && /hydration|mismatch/i.test(message.text())) errors.push(message.text()) })
  let requested
  const requestSeen = new Promise(resolve => { requested = resolve })
  let release
  const held = new Promise(resolve => { release = resolve })
  await page.route('**/PreviewViewport*.js', async route => { requested(); await held; await route.continue() })
  try {
    await page.goto(origin + '/components/poll#several-answers', { waitUntil: 'domcontentloaded' })
    const tray = page.locator('[data-component-preview="several"]')
    await tray.scrollIntoViewIfNeeded()
    await requestSeen
    // Not settle(): WebKit's fonts are ready once the page has loaded, and on a slow machine the held script keeps it
    // from loading, so each would wait for the other.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    const frame = tray.locator('iframe')
    assert.equal(await frame.getAttribute('data-ready'), 'false', 'The measured frame has not hydrated')
    const initial = await box(frame)
    const choice = tray.frameLocator('iframe').getByLabel('Vue', { exact: false })
    await choice.focus()
    await choice.press('Space')
    release()
    await page.waitForFunction(() => document.querySelector('[data-component-preview="several"] iframe')?.getAttribute('data-ready') === 'true')
    await settle(page)
    near((await box(frame)).height, initial.height, 'Hydration keeps SSR height')
    near((await box(frame)).width, initial.width, 'Hydration keeps SSR width')
    assert.equal(await tray.frameLocator('iframe').getByLabel('Vue', { exact: false }).isChecked(), true)
    assert.deepEqual(errors, [], 'Delayed hydration has no mismatch or runtime error')
  } finally { release(); await page.close() }
})

// Optional evidence from a preserved build; old geometry is recorded, never treated as the new contract.
test(`${engine}: matched original artifact evidence`, { skip: !process.env.MASTER_UI_SITE_BASELINE, timeout: 180000 }, async () => {
  const baseline = await serve(resolve(process.env.MASTER_UI_SITE_BASELINE))
  try {
    for (const width of [390, 768, 1280]) for (const colorScheme of ['light', 'dark']) {
      const page = await browser.newPage({ viewport: { width, height: 1000 }, colorScheme, deviceScaleFactor: 1, hasTouch: width < 768 })
      const name = `${width}-${colorScheme}-dpr1`
      try {
        await arrive(page, baseline.origin + '/components/slider')
        await settle(page)
        const table = page.locator('.contract-table').last()
        await table.focus()
        const tableBox = await box(table)
        const previewBox = await box(page.locator('[data-component-preview]').first())
        await capture(table, `before-${name}-table`)
        await arrive(page, baseline.origin + '/components/poll#several-answers')
        const tray = page.locator('[data-component-preview="several"]')
        await tray.scrollIntoViewIfNeeded()
        const checkbox = tray.frameLocator('iframe').getByLabel('Vue', { exact: false })
        await checkbox.focus(); await checkbox.press('Space')
        const header = await box(tray.locator(':scope > .ui-tray-head'))
        const viewport = await box(tray.locator('.preview-window'))
        await tray.locator('[data-view="preview"]').focus(); await page.keyboard.press('ArrowRight')
        const code = await box(tray.locator('.code-panel:visible'))
        const codeHeader = await box(tray.locator(':scope > .ui-tray-head'))
        await page.keyboard.press('ArrowLeft')
        await capture(tray, `before-${name}-poll`)
        await arrive(page, baseline.origin + '/guide/introduction')
        const figure = page.locator('[data-guide-figure="introduction"]')
        await capture(figure, `before-${name}-figure`)
        measurements.push({ baseline: true, name, table: tableBox, preview: previewBox, previewGap: viewport.y - header.y - header.height, sourceGap: code.y - codeHeader.y - codeHeader.height, figure: await box(figure) })
      } finally { await page.close() }
    }
  } finally { await new Promise(resolve => baseline.server.close(resolve)) }
})


test(`${engine}: narrow desktop keyboard reaches overflowing contract columns`, async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 1000 }, hasTouch: false })
  try {
    await visit(page, '/components/slider')
    const result = await tableGeometry(page)
    assert.ok(result.keyboardScroll > 0)
    measurements.push({ name: 'narrow-desktop-keyboard', ...result })
  } finally { await page.close() }
})

test(`${engine}: focused source code scrolls horizontally with the keyboard`, async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 1000 } })
  try {
    await visit(page, '/components/poll#several-answers')
    const tray = page.locator('[data-component-preview="several"]')
    await tray.locator('[data-view="preview"]').focus()
    await page.keyboard.press('ArrowRight')
    const pre = tray.locator('.ui-code:visible pre')
    assert.equal(await pre.getAttribute('tabindex'), '0')
    const dimensions = await pre.evaluate(element => ({ client: element.clientWidth, content: element.scrollWidth }))
    assert.ok(dimensions.content > dimensions.client, 'The real source listing needs horizontal scrolling')
    await pre.focus()
    await pre.press('ArrowRight')
    const handle = await pre.elementHandle()
    await page.waitForFunction(element => element.scrollLeft > 0, handle, { timeout: 3000 })
    measurements.push({ name: 'source-keyboard', dimensions, scrollLeft: await pre.evaluate(element => element.scrollLeft) })
    await handle.dispose()
  } finally { await page.close() }
})


test(`${engine}: code copy background preserves the contour at rest and keyboard focus`, { timeout: 45000 }, async () => {
  for (const width of [390, 1280]) for (const colorScheme of ['light', 'dark']) {
    const page = await browser.newPage({ viewport: { width, height: 1000 }, colorScheme })
    const name = `copy-${width}-${colorScheme}`
    try {
      await visit(page, '/components/poll#several-answers')
      const tray = page.locator('[data-component-preview="several"]')
      await tray.locator('[data-view="preview"]').focus(); await page.keyboard.press('ArrowRight')
      const panel = tray.locator('.code-panel:visible')
      const geometry = await copyGeometry(panel)
      const crop = async state => {
        await panel.scrollIntoViewIfNeeded()
        const bounds = await box(panel)
        const x = Math.max(0, bounds.x - 2), y = Math.max(0, bounds.y - 2)
        await page.screenshot({ path: resolve(evidence, `${name}-${state}.png`), clip: { x, y, width: Math.min(width - x, bounds.width + 4), height: Math.min(132, bounds.height + 4) } })
      }
      await crop('rest')
      const button = panel.locator(':scope > .ui-copy button')
      await button.focus()
      const focus = await button.evaluate(element => ({ focused: document.activeElement === element, outline: getComputedStyle(element).outlineStyle, width: parseFloat(getComputedStyle(element).outlineWidth) }))
      assert.ok(focus.focused && focus.outline !== 'none' && focus.width > 0)
      await copyGeometry(panel)
      await crop('focus')
      measurements.push({ name, geometry, focus })
    } finally { await page.close() }
  }
})


test(`${engine}: page previews retain each new layout's geometry at all authored widths`, { timeout: 120000 }, async () => {
  for (const colorScheme of ['light', 'dark']) for (const layout of ['bento', 'masonry', 'breakout', 'sticky-stack']) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 }, colorScheme })
    try {
      await visit(page, `/components/${layout}`)
      const tray = page.locator('[data-page-preview][data-component-preview="default"]')
      await tray.scrollIntoViewIfNeeded()
      const iframe = tray.locator('iframe'), handle = await iframe.elementHandle(), frame = await handle.contentFrame()
      await frame.locator(`.${layout}`).first().waitFor()
      for (const [size, width] of [['desktop', 1280], ['tablet', 768], ['phone', 390]]) {
        await tray.locator(`[data-size="${size}"]`).focus(); await page.keyboard.press('Space')
        await settle(page)
        const frameMetrics = await iframe.evaluate(element => ({ width: element.clientWidth, height: element.clientHeight, innerWidth: element.contentWindow.innerWidth, computedWidth: getComputedStyle(element).width, transform: getComputedStyle(element).transform, zoom: getComputedStyle(element).zoom, scale: getComputedStyle(element).getPropertyValue('--page-preview-scale'), target: getComputedStyle(element).getPropertyValue('--page-preview-width') }))
        near(frameMetrics.innerWidth, width, JSON.stringify(frameMetrics))
        const geometry = await frame.evaluate(name => {
          const root = document.querySelector(`.${name}`), style = getComputedStyle(root)
          const rect = element => { const box = element.getBoundingClientRect(); return { x: box.x, y: box.y, width: box.width, height: box.height, right: box.right } }
          const children = [...root.children].map(rect)
          return { width: innerWidth, root: rect(root), children, document: { content: document.documentElement.scrollWidth, width: document.documentElement.clientWidth }, containerWidth: root.clientWidth, computedWidth: style.width, bodyWidth: document.body.clientWidth, columns: style.gridTemplateColumns.split(' ').length, lanes: new Set(children.map(child => Math.round(child.x))).size, gridLanes: CSS.supports('display', 'grid-lanes'), wide: root.querySelector('.breakout-wide') ? rect(root.querySelector('.breakout-wide')) : null, full: root.querySelector('.breakout-full') ? rect(root.querySelector('.breakout-full')) : null }
        }, layout)
        assert.ok(geometry.document.content <= geometry.document.width + 1, `${layout}/${size} keeps overflow inside intended regions`)
        assert.ok(geometry.document.width >= width - 20, 'Scaling must not shrink the iframe layout viewport')
        assert.ok(geometry.children.every(child => child.width > 0 && child.height > 0))
        await capture(tray, `layout-${layout}-${colorScheme}-${size}`)
        measurements.push({ name: `layout-${layout}-${colorScheme}-${size}`, geometry })
        if (layout === 'bento') assert.equal(geometry.columns, { desktop: 4, tablet: 2, phone: 1 }[size], JSON.stringify(geometry))
        if (layout === 'masonry') assert.equal(geometry.lanes, { desktop: 6, tablet: 4, phone: 2 }[size])
        if (layout === 'breakout') {
          near(geometry.full.width, geometry.root.width, 'The full breakout band reaches the room edges', 1)
          assert.ok(geometry.wide.width >= geometry.children[0].width - 1)
          assert.ok(geometry.wide.x >= geometry.root.x - 1 && geometry.wide.right <= geometry.root.right + 1)
        }
        if (layout === 'sticky-stack') {
          const sticky = await frame.evaluate(() => {
            const first = document.querySelector('.sticky-stack-item')
            const initial = first.getBoundingClientRect().top
            window.scrollTo({ top: first.offsetTop + 150, behavior: 'instant' })
            return { initial }
          })
          await frame.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
          const after = await frame.evaluate(() => ({ scroll: scrollY, top: document.querySelector('.sticky-stack-item').getBoundingClientRect().top, position: getComputedStyle(document.querySelector('.sticky-stack-item')).position }))
          assert.ok(after.scroll > 0)
          assert.equal(after.position, 'sticky')
          assert.ok(after.top >= 0 && after.top < sticky.initial, 'The first panel stops in view while its document scrolls')
          geometry.sticky = after
          await frame.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
        }
        const before = await box(iframe)
        near((await box(tray.locator('.preview-viewport'))).height, before.height, 'The stage reserves exactly the scaled iframe height')
        await tray.locator('[data-view="preview"]').focus(); await page.keyboard.press('ArrowRight')
        const source = await box(tray.locator('[data-demo-panel="source"]')), header = await box(tray.locator(':scope > .ui-tray-head'))
        near(source.y, header.y + header.height, 'Page source starts at the shared header bottom')
        await page.keyboard.press('ArrowLeft')
        near((await box(iframe)).width, before.width, 'Switching page source retains the selected viewport')
        near((await box(iframe)).height, before.height, 'Switching page source retains the authored viewport height')
        assert.equal(await handle.evaluate(element => element.isConnected), true)
        await noOuterOverflow(page)
      }
      await handle.dispose()
    } finally { await page.close() }
  }
})

test(`${engine}: framework source replacement preserves the running application's value`, async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 1000 } })
  try {
    await visit(page, '/guide/frameworks')
    const tray = page.locator('[data-component-preview="Region"]')
    await tray.scrollIntoViewIfNeeded()
    const input = tray.frameLocator('iframe').getByRole('combobox', { name: 'Region' })
    await input.fill('Tokyo'); await input.press('ArrowDown'); await input.press('Enter')
    assert.equal(await input.inputValue(), 'Tokyo')
    const application = tray.frameLocator('iframe').getByText('The application holds')
    assert.match(await application.textContent(), /hnd/)
    await tray.locator('[data-view="preview"]').focus(); await page.keyboard.press('ArrowRight')
    const source = await box(tray.locator('[data-demo-panel="source"]')), header = await box(tray.locator(':scope > .ui-tray-head'))
    near(source.y, header.y + header.height, 'Framework source starts at the shared header bottom')
    await page.keyboard.press('ArrowLeft')
    assert.equal(await input.inputValue(), 'Tokyo')
    assert.match(await application.textContent(), /hnd/)
    await noOuterOverflow(page)
  } finally { await page.close() }
})


test(`${engine}: scaled page guard activates once and permits real pointer scrolling`, { timeout: 30000 }, async () => {
  for (const width of [390, 768, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 } })
    try {
      await visit(page, '/components/sticky-stack')
      const tray = page.locator('[data-page-preview][data-component-preview="default"]')
      await tray.scrollIntoViewIfNeeded()
      await page.waitForFunction(() => document.querySelector('[data-page-preview]').dataset.previewGuard === 'idle')
      const viewport = tray.locator('.preview-viewport'), frame = await (await tray.locator('iframe').elementHandle()).contentFrame()
      await viewport.click()
      assert.equal(await tray.getAttribute('data-preview-guard'), 'active')
      const parentScroll = await page.evaluate(() => scrollY)
      await viewport.hover(); await page.mouse.wheel(0, 250)
      await frame.waitForFunction(() => scrollY > 0)
      near(await page.evaluate(() => scrollY), parentScroll, 'An active frame receives its own wheel')
      await frame.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await frame.getByRole('link', { name: 'Choose another' }).click()
      assert.equal(await frame.evaluate(() => location.hash), '#repositories')
      await tray.locator('[data-view="preview"]').focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowLeft')
      assert.equal(await tray.getAttribute('data-preview-guard'), 'active', 'Source switching keeps the authored lifetime activation')
      await noOuterOverflow(page)
    } finally { await page.close() }
  }
})

test(`${engine}: scaled page viewport and native size controls work without JavaScript`, async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 1000 }, javaScriptEnabled: false })
  noScripts.add(page)
  try {
    await visit(page, '/components/bento')
    const tray = page.locator('[data-page-preview][data-component-preview="default"]')
    await tray.scrollIntoViewIfNeeded()
    const frame = tray.frameLocator('iframe')
    for (const [size, width, columns] of [['desktop', 1280, 4], ['tablet', 768, 2], ['phone', 390, 1]]) {
      await tray.locator(`[data-size="${size}"]`).focus(); await page.keyboard.press('Space')
      const actual = await frame.locator('.bento').evaluate(element => ({ width: document.documentElement.clientWidth, columns: getComputedStyle(element).gridTemplateColumns.split(' ').length }))
      assert.ok(actual.width >= width - 20 && actual.width <= width, JSON.stringify({ size, width, actual }))
      assert.equal(actual.columns, columns)
    }
    await noOuterOverflow(page)
  } finally { await page.close() }
})


/**
 * The working blocks. Each test operates one preview as a reader would and holds it to what its page says: errors
 * only after a try, focus that follows what changed, one state behind every count, and nothing sent, stored or
 * left running. Everything is done with the keys: a preview is drawn scaled, and the keyboard reaches a control
 * the same way at every scale.
 */
async function workingBlock(route, name = 'default') {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } })
  const requests = [], errors = [], logs = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => logs.push(message.text()))
  await visit(page, route)
  const tray = page.locator(`[data-page-preview][data-component-preview="${name}"]`)
  await tray.scrollIntoViewIfNeeded()
  await page.waitForFunction(name => document.querySelector(`[data-component-preview="${name}"] iframe`)?.getAttribute('data-ready') === 'true', name)
  const frame = await (await tray.locator('iframe').elementHandle()).contentFrame()
  await frame.waitForLoadState('load')
  // Its module has mounted once the control it turns on can be pressed.
  await frame.waitForFunction(() => { const control = document.querySelector('[data-example] :is(.btn-primary, [name="inbox-filter"])'); return control && !control.disabled })
  // Scrolling a sibling preview into view can load its built styles even after this form is ready.
  const styles = new Set((await readdir(resolve(output, 'preview-styles'))).map(file => origin + '/preview-styles/' + file))
  page.on('request', request => {
    if (request.method() === 'GET' && request.resourceType() === 'stylesheet' && styles.has(request.url()) && request.frame() !== frame) return
    requests.push(request.url())
  })
  const focused = () => frame.evaluate(() => { const element = document.activeElement; return element.getAttribute('aria-label') ?? element.id ?? element.tagName })
  return { page, frame, requests, errors, logs, focused }
}
const shownErrors = form => form.locator('.field-error').evaluateAll(errors => errors.filter(error => error.getClientRects().length).map(error => error.textContent))

/** A second instance of an example, mounted on a copy of its markup beside the first, from the source a reader copies. */
async function mountAgain(frame, id) {
  const [html, script] = await Promise.all(['index.html', 'main.js'].map(file => readFile(resolve(root, 'site/examples', id, file), 'utf8')))
  await frame.evaluate(async ({ html, script }) => {
    const holder = document.createElement('div')
    // The copy's ids are its own, so the two instances are told apart as two blocks on one page would be.
    holder.innerHTML = html.replace(/\b(id|for|aria-labelledby|aria-describedby|data-error)="/g, '$1="again-').replaceAll('href="#', 'href="#again-')
    document.body.append(holder)
    const module = await import(URL.createObjectURL(new Blob([script], { type: 'text/javascript' })))
    const again = { root: holder.firstElementChild, mount: module.mount }
    again.unmount = again.mount(again.root)
    window.again = again
  }, { html, script })
  return frame.locator('[data-example]').nth(1)
}

test(`${engine}: the contact block reports errors after a try, shows what was written and gives the form back`, { timeout: 60000 }, async () => {
  const { page, frame, requests, errors, focused } = await workingBlock('/blocks/contact')
  try {
    const form = frame.locator('[data-contact-ask] form'), result = frame.locator('[data-contact-result]')
    const name = form.getByLabel('Name'), email = form.getByLabel('Email'), message = form.getByLabel('Message')
    const send = form.getByRole('button', { name: 'Send message' })
    assert.deepEqual(await shownErrors(form), [], 'Nothing is marked before the reader has tried')
    assert.equal(await message.getAttribute('aria-describedby'), 'contact-message-hint')

    await send.press('Enter')
    assert.equal(await result.isHidden(), true, 'An empty form is not sent')
    assert.equal(await focused(), 'contact-name', 'The browser focuses the first field that is wrong')
    assert.deepEqual(await shownErrors(form), ['Enter your name.', 'Enter an email address, such as you@company.com.', 'Write a message, even a short one.'])
    assert.equal(await name.getAttribute('aria-describedby'), 'contact-name-error')
    assert.equal(await message.getAttribute('aria-describedby'), 'contact-message-hint contact-message-error', 'An error is read after the hint')

    await name.pressSequentially('Yi-ching <b>Lin</b>')
    assert.equal(await name.getAttribute('aria-describedby'), null, 'A corrected field drops its error at once')
    await email.pressSequentially('yiching@')
    await email.press('Tab')
    assert.deepEqual(await shownErrors(form), ['Enter an email address, such as you@company.com.', 'Write a message, even a short one.'])
    assert.equal(await email.getAttribute('aria-describedby'), 'contact-email-error')
    await email.focus()
    await email.press(endOfField)
    await email.pressSequentially('example.com')
    assert.equal(await email.getAttribute('aria-describedby'), null)
    await form.getByLabel('Topic').selectOption('Sales')
    await message.pressSequentially('Moving forty services this quarter.')
    assert.deepEqual(await shownErrors(form), [])

    await send.press('Enter')
    assert.equal(await result.isVisible(), true)
    assert.equal(await form.isHidden(), true)
    assert.equal(await frame.evaluate(() => document.activeElement.hasAttribute('data-contact-result-title')), true, 'Focus moves to the result title')
    assert.deepEqual(await result.locator('[data-contact-value]').allTextContents(), ['Yi-ching <b>Lin</b>', 'yiching@example.com', 'Sales', 'Moving forty services this quarter.'])
    assert.equal(await result.locator('[data-contact-value] b').count(), 0, 'What was typed is text, never markup')

    await result.getByRole('button', { name: 'Edit message' }).press('Enter')
    assert.equal(await form.isVisible(), true)
    assert.equal(await result.isHidden(), true)
    assert.equal(await focused(), 'contact-message')
    assert.deepEqual([await name.inputValue(), await email.inputValue(), await message.inputValue()], ['Yi-ching <b>Lin</b>', 'yiching@example.com', 'Moving forty services this quarter.'], 'The form comes back as it was left')
    assert.deepEqual(requests, [], 'Nothing leaves the page')
    assert.deepEqual(errors, [])
  } finally { await page.close() }
})

test(`${engine}: the password reset blocks hold two passwords to each other and keep neither`, { timeout: 60000 }, async () => {
  const asked = await workingBlock('/blocks/password-reset')
  try {
    const { frame, focused } = asked
    const form = frame.locator('[data-reset-ask] form'), result = frame.locator('[data-reset-result]'), email = form.getByLabel('Email')
    assert.deepEqual(await shownErrors(form), [])
    await email.pressSequentially('nobody')
    await form.getByRole('button', { name: 'Send reset link' }).press('Enter')
    assert.equal(await result.isHidden(), true)
    assert.deepEqual(await shownErrors(form), ['Enter an email address, such as you@example.com.'])
    assert.equal(await email.getAttribute('aria-describedby'), 'reset-email-error')
    await email.pressSequentially('@example.com')
    assert.equal(await email.getAttribute('aria-describedby'), null)
    await email.press('Enter')
    assert.equal(await result.isVisible(), true)
    assert.equal(await frame.evaluate(() => document.activeElement.hasAttribute('data-reset-result-title')), true)
    assert.match(await result.locator('header p').textContent(), /^If an Atlas account uses nobody@example\.com, /, 'The result says the same for an address with no account')
    await result.getByRole('button', { name: 'Use another email' }).press('Enter')
    assert.equal(await form.isVisible(), true)
    assert.equal(await focused(), 'reset-email')
    assert.deepEqual(asked.requests, [], 'No email is asked for')
    assert.deepEqual(asked.errors, [])
  } finally { await asked.page.close() }

  const chosen = await workingBlock('/blocks/password-reset', 'new-password')
  try {
    const { page, frame } = chosen
    const secret = 'correct horse battery staple'
    const form = frame.locator('[data-reset-ask] form'), result = frame.locator('[data-reset-result]')
    const password = form.getByLabel('New password'), confirm = form.getByLabel('Confirm password')
    assert.deepEqual(await shownErrors(form), [])
    assert.equal(await password.getAttribute('aria-describedby'), 'reset-password-hint')

    await password.pressSequentially('too short')
    await password.press('Tab')
    assert.deepEqual(await shownErrors(form), ['Use at least 12 characters.'], 'A short password is reported once the field is left')
    assert.equal(await password.getAttribute('aria-describedby'), 'reset-password-hint reset-password-error')
    await password.fill('')
    await password.pressSequentially(secret)
    assert.deepEqual(await shownErrors(form), [])
    assert.equal(await password.getAttribute('aria-describedby'), 'reset-password-hint')

    await confirm.pressSequentially('correct horse battery')
    await confirm.press('Tab')
    assert.deepEqual(await shownErrors(form), ['Enter the same password again.'], 'A mismatch is the second field\'s error')
    assert.equal(await confirm.getAttribute('aria-describedby'), 'reset-confirm-error')
    assert.equal(await confirm.evaluate(input => input.validationMessage), 'Enter the same password again.')
    await form.getByRole('button', { name: 'Update password' }).press('Enter')
    assert.equal(await result.isHidden(), true, 'Two passwords that differ are not sent')

    // The first field can end the mismatch too: an error that no longer holds leaves at once.
    await password.fill('')
    await password.pressSequentially('correct horse battery')
    assert.deepEqual(await shownErrors(form), [])
    assert.equal(await confirm.getAttribute('aria-describedby'), null)
    await password.press(endOfField)
    await password.pressSequentially(' staple')
    assert.deepEqual([await password.inputValue(), await confirm.inputValue()], [secret, 'correct horse battery'])
    assert.deepEqual(await shownErrors(form), ['Enter the same password again.'])
    await confirm.press(endOfField)
    await confirm.pressSequentially(' staple')
    assert.deepEqual(await shownErrors(form), [])

    await form.getByRole('button', { name: 'Update password' }).press('Enter')
    assert.equal(await result.isVisible(), true)
    assert.equal(await frame.evaluate(() => document.activeElement.hasAttribute('data-reset-result-title')), true, 'Focus moves to the result title')
    assert.deepEqual([await password.inputValue(), await confirm.inputValue()], ['', ''], 'Both passwords are cleared')
    const kept = await frame.evaluate(() => JSON.stringify([location.href, document.cookie, { ...localStorage }, { ...sessionStorage }, document.documentElement.outerHTML]))
    assert.ok(!kept.includes(secret) && !(await page.evaluate(() => location.href + JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))).includes(secret), 'The password is in no URL, cookie, storage or markup')
    assert.ok(!chosen.logs.join('\n').includes(secret), 'The password is not logged')
    assert.deepEqual(chosen.requests, [], 'No account is changed')
    assert.deepEqual(chosen.errors, [])
  } finally { await chosen.page.close() }
})

test(`${engine}: the file upload block follows each file through a timed upload and stops with its page`, { timeout: 90000 }, async () => {
  const { page, frame, requests, errors, focused } = await workingBlock('/blocks/file-upload')
  try {
    const block = frame.locator('[data-example="file-upload"]').first()
    const files = () => block.locator('.file').evaluateAll(rows => rows.map(row => [row.querySelector('.file-name').textContent, row.querySelector('.file-meta').textContent, [...row.querySelectorAll('.btn')].map(button => button.getAttribute('aria-label')).join(', ')].join(' | ')))
    const start = block.getByRole('button', { name: 'Start upload' }), input = block.locator('.dropzone-input'), status = block.locator('[data-upload-status]')
    // Every timer the block starts, so that none is left running.
    await frame.evaluate(() => {
      const running = new Set(), set = window.setInterval, clear = window.clearInterval
      window.setInterval = (...given) => { const id = set(...given); running.add(id); return id }
      window.clearInterval = (id) => { running.delete(id); clear(id) }
      window.running = running
    })
    const running = () => frame.evaluate(() => window.running.size)
    assert.deepEqual(await files(), [
      'atlas-logo.png | 184 KB · Ready | Remove atlas-logo.png',
      'brand-guidelines.pdf | 2.4 MB · Uploaded | Remove brand-guidelines.pdf',
      'launch-hero.jpg | 6.8 MB · Connection lost | Retry launch-hero.jpg, Remove launch-hero.jpg',
    ])
    assert.equal(await block.locator('[data-upload-summary]').textContent(), '1 of 3 files uploaded')

    await start.press('Enter')
    assert.match((await files())[0], /^atlas-logo\.png \| 184 KB · Uploading \d+% \| Cancel upload of atlas-logo\.png$/)
    assert.equal(await block.locator('.file').first().locator('progress').getAttribute('aria-label'), 'Upload of atlas-logo.png')
    assert.equal(await start.isDisabled(), true, 'Nothing waits, so nothing can be started')
    assert.equal(await focused(), 'Cancel upload of atlas-logo.png', 'Focus leaves the disabled button for the upload it started')
    assert.equal(await running(), 1)
    await page.keyboard.press('Enter')
    assert.equal((await files())[0], 'atlas-logo.png | 184 KB · Canceled | Retry atlas-logo.png, Remove atlas-logo.png')
    assert.equal(await focused(), 'Retry atlas-logo.png', 'Focus stays in the row whose button changed')
    assert.equal(await status.textContent(), 'Upload of atlas-logo.png canceled.')
    assert.equal(await running(), 0, 'The clock stops when nothing uploads')

    // A failure that can be tried again completes: the example never fails by chance.
    await block.getByRole('button', { name: 'Retry launch-hero.jpg' }).press('Enter')
    await frame.waitForFunction(() => document.querySelectorAll('.file-meta')[2].textContent === '6.8 MB · Uploaded', null, { timeout: 5000 })
    assert.equal(await status.textContent(), 'launch-hero.jpg uploaded.')
    assert.equal(await block.locator('[data-upload-summary]').textContent(), '2 of 3 files uploaded')
    assert.equal(await block.locator('.file-failed').count(), 0)
    assert.equal(await running(), 0)

    await input.setInputFiles([
      { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('x') },
      { name: 'report.pdf', mimeType: 'application/pdf', buffer: Buffer.from('1') },
      { name: 'report.pdf', mimeType: 'application/pdf', buffer: Buffer.from('22') },
      { name: 'poster.png', mimeType: 'image/png', buffer: Buffer.alloc(11 * 1024 * 1024) },
    ])
    assert.deepEqual((await files()).slice(3), [
      'notes.txt | Not a PNG, JPEG or PDF | Remove notes.txt',
      'report.pdf | 1 B · Ready | Remove report.pdf',
      'report.pdf | 2 B · Ready | Remove report.pdf',
      'poster.png | 11.0 MB · Over 10 MB | Remove poster.png',
    ], 'A file that breaks the limits stays in the list with its reason, and can only be removed')
    assert.equal(await block.locator('.file-failed').count(), 2)
    assert.equal(await block.locator('[data-upload-refused]').isVisible(), true)
    assert.equal(await block.locator('[data-upload-refused-title]').textContent(), '2 files cannot be uploaded')
    assert.equal(await status.textContent(), '4 files added, 2 cannot be uploaded.')
    assert.equal(await input.evaluate(element => element.files.length), 0, 'The input is emptied, so the same file can be chosen again')

    // Two files of one name are two rows: removing the first leaves the second.
    await block.getByRole('button', { name: 'Remove report.pdf' }).first().press('Enter')
    assert.deepEqual((await files()).filter(row => row.startsWith('report.pdf')), ['report.pdf | 2 B · Ready | Remove report.pdf'])
    assert.equal(await focused(), 'Remove report.pdf', 'Focus goes to the file that takes the removed one\'s place')

    // Emptying the list from its end: focus steps back a file at a time, then to where files are chosen.
    while (await block.locator('.file').count() > 1) {
      await block.locator('.file').last().locator('[data-action="remove"]').press('Enter')
      assert.equal(await block.locator('.file').last().evaluate(row => row.contains(document.activeElement)), true)
    }
    assert.equal(await block.locator('[data-upload-refused]').isHidden(), true, 'The notice leaves with the files it counted')
    await block.locator('.file [data-action="remove"]').press('Enter')
    assert.equal(await block.locator('[data-upload-queue]').isHidden(), true, 'An empty list is the choosing state again')
    assert.equal(await frame.evaluate(() => document.activeElement.classList.contains('dropzone-input')), true)

    // A second instance keeps its own list, and mounting again does not answer an event twice.
    const again = await mountAgain(frame, 'file-upload')
    assert.equal(await again.locator('.file').count(), 3)
    assert.equal(await block.locator('.file').count(), 0, 'The first instance is not touched by the second')
    await frame.evaluate(() => { window.again.unmount(); window.again.unmount = window.again.mount(window.again.root) })
    await again.locator('.dropzone-input').setInputFiles([{ name: 'icon.png', mimeType: 'image/png', buffer: Buffer.from('x') }])
    assert.equal(await again.locator('.file').count(), 4, 'One change adds one row after a second mount')
    assert.equal(await block.locator('.file').count(), 0)

    // An upload under way ends with the page: the timer is cleared and the list emptied.
    await input.setInputFiles([{ name: 'icon.png', mimeType: 'image/png', buffer: Buffer.from('x') }])
    await start.press('Enter')
    assert.equal(await running(), 1)
    await frame.evaluate(() => { window.again.unmount(); window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false })) })
    assert.equal(await running(), 0, 'No timer outlives the block')
    assert.equal(await block.locator('.file').count(), 0)
    assert.deepEqual(requests.filter(url => !url.startsWith('blob:')), [], 'Nothing is uploaded')
    assert.deepEqual(errors, [])
  } finally { await page.close() }
})

test(`${engine}: the notification inbox draws its rows, its count and its empty result from one state`, { timeout: 60000 }, async () => {
  const { page, frame, requests, errors, focused } = await workingBlock('/blocks/notification-inbox')
  try {
    const block = frame.locator('[data-example="notification-inbox"]').first()
    const rows = block.locator('.list-row'), count = block.locator('[data-inbox-count]'), status = block.locator('[role="status"]')
    const readAll = block.getByRole('button', { name: 'Mark all as read' }), empty = block.locator('[data-inbox-empty]')
    const state = async () => ({ rows: await rows.count(), unread: await block.locator('[data-inbox-unread]').count(), buttons: await block.locator('[data-inbox-read]').count(), count: await count.textContent() })
    assert.deepEqual(await state(), { rows: 6, unread: 4, buttons: 4, count: '4 unread' })
    assert.equal(await empty.isHidden(), true)
    assert.equal(await block.locator('[aria-selected], [aria-current]').count(), 0, 'Unread is a word, not a borrowed state')

    // The filter is a native radio group: the arrow keys move the choice.
    await block.getByRole('radio', { name: 'All' }).focus()
    await page.keyboard.press('ArrowRight')
    assert.equal(await block.getByRole('radio', { name: 'Unread' }).isChecked(), true)
    assert.deepEqual(await state(), { rows: 4, unread: 4, buttons: 4, count: '4 unread' })
    assert.equal(await status.textContent(), '4 unread.')

    await block.getByRole('button', { name: 'Mark “Deployment failed on atlas.dev” as read' }).press('Enter')
    assert.deepEqual(await state(), { rows: 3, unread: 3, buttons: 3, count: '3 unread' })
    assert.equal(await status.textContent(), '“Deployment failed on atlas.dev” marked as read. 3 unread.')
    assert.equal(await focused(), 'Mark “Misaki Sato left a comment” as read', 'Focus goes to the next unread notification')
    await block.getByRole('button', { name: 'Mark “Build minutes are at 62%” as read' }).press('Enter')
    assert.equal(await focused(), 'Mark “Misaki Sato left a comment” as read', 'After the last row, focus goes to the one before')
    assert.deepEqual(await state(), { rows: 2, unread: 2, buttons: 2, count: '2 unread' })

    await readAll.press('Enter')
    assert.deepEqual(await state(), { rows: 0, unread: 0, buttons: 0, count: 'All read' })
    assert.equal(await empty.isVisible(), true)
    assert.equal(await empty.locator('.empty-title').textContent(), 'You have read everything')
    assert.equal(await readAll.isDisabled(), true)
    assert.equal(await frame.evaluate(() => document.activeElement.value), 'unread', 'Focus goes to the filter when no row is left')
    assert.equal(await status.textContent(), 'All notifications marked as read.')

    await empty.getByRole('button', { name: 'Show all notifications' }).press('Enter')
    assert.deepEqual(await state(), { rows: 6, unread: 0, buttons: 0, count: 'All read' })
    assert.equal(await empty.isHidden(), true)
    assert.equal(await block.getByRole('radio', { name: 'All' }).isChecked(), true)

    // A second instance has its own state; unmounting puts its rows back, and a second mount answers once.
    const again = await mountAgain(frame, 'notification-inbox')
    assert.equal(await again.locator('[data-inbox-unread]').count(), 4, 'A second instance starts from its own markup')
    await again.getByRole('button', { name: 'Mark all as read' }).press('Enter')
    assert.equal(await again.locator('[data-inbox-unread]').count(), 0)
    await frame.evaluate(() => window.again.unmount())
    assert.equal(await again.locator('[data-inbox-unread]').count(), 4, 'Unmounting gives the rows back as they arrived')
    assert.equal(await again.locator('[data-inbox-read]:disabled').count(), 4)
    await frame.evaluate(() => {
      window.again.said = 0
      new MutationObserver(records => { window.again.said += records.length }).observe(window.again.root.querySelector('[role="status"]'), { childList: true })
      window.again.unmount = window.again.mount(window.again.root)
    })
    await again.locator('[data-inbox-read]').first().press('Enter')
    assert.equal(await again.locator('[data-inbox-unread]').count(), 3)
    assert.equal(await frame.evaluate(() => window.again.said), 1, 'One press is answered once after a second mount')
    assert.deepEqual(await state(), { rows: 6, unread: 0, buttons: 0, count: 'All read' }, 'The first instance kept its own state')
    assert.deepEqual(requests.filter(url => !url.startsWith('blob:')), [], 'What is read stays on the page')
    assert.deepEqual(errors, [])
  } finally { await page.close() }
})

/**
 * The file manager in its preview, a `srcdoc` document whose relative links resolve against the documentation page:
 * a folder's link that the page let the browser follow loaded that page inside the preview.
 */
test(`${engine}: the file manager opens a folder pressed in its list or its grid in place, and a file in its details or the lightbox`, { timeout: 60000 }, async () => {
  const { page, frame, errors, focused } = await workingBlock('/pages/files')
  try {
    const away = []
    page.on('framenavigated', each => { if (each === frame && each.url() !== 'about:srcdoc') away.push(each.url()) })
    const example = frame.locator('[data-example="files"]')
    const rows = example.locator('[data-files="rows"]'), tiles = example.locator('[data-files="tiles"]')
    await frame.waitForFunction(() => document.querySelector('[data-files="rows"] [data-id]'))
    /** Where the example is: still mounted in its own document, the folder its heading, its path and its tree name. */
    async function at(name) {
      const arrived = await frame.waitForFunction(name => document.querySelector('[data-files="title"]')?.textContent === name && document.querySelector('[data-files="region"]')?.getAttribute('aria-busy') === 'false', name, { timeout: 5000 }).then(() => true, () => false)
      assert.deepEqual(away, [], 'The preview never leaves its document')
      assert.ok(arrived, `${name} opens and its list arrives`)
      assert.equal(frame.url(), 'about:srcdoc')
      assert.equal(await example.locator('[data-files="path"] [aria-current="page"]').textContent(), name)
      assert.equal(await example.locator('[data-files="tree"] [role="treeitem"][aria-selected="true"] .tree-label').textContent(), name, 'The tree selects the folder the list shows')
      assert.ok(await example.locator('[data-files="rows"] [data-id], [data-files="tiles"] [data-id]').count() > 0, 'The folder is listed')
    }
    await at('Launch 2.0')

    // A folder's name in the list is a link: a press opens it here, as the tree does, and focus goes to its heading.
    const pressKit = rows.getByRole('link', { name: 'Press kit', exact: true })
    assert.match(await pressKit.getAttribute('href'), /^\?path=/, 'The link keeps the folder’s address for a new tab')
    await pressKit.press('Enter')
    await at('Press kit')
    assert.equal(await focused(), 'files-title')
    /** A file's name is drawn in two parts, so it is found by its item. */
    const nameOf = (holder, id) => holder.locator(`[data-id="${id}"] [data-part="button"]`)
    assert.equal(await nameOf(rows, 'fact-sheet').textContent(), 'fact-sheet.pdf', 'The list is the folder that opened')
    await example.locator('[data-files="path"]').getByRole('link', { name: 'Launch 2.0', exact: true }).press('Enter')
    await at('Launch 2.0')

    // The grid holds the same items as tiles. A file's name is a button: a picture opens the lightbox, any other file its details.
    await example.getByRole('radio', { name: 'List' }).focus()
    await page.keyboard.press('ArrowRight')
    assert.equal(await example.getByRole('radio', { name: 'Grid' }).isChecked(), true)
    await tiles.locator('[data-id]').first().waitFor()
    const plan = nameOf(tiles, 'launch-plan')
    await plan.press('Enter')
    assert.equal(await plan.getAttribute('aria-current'), 'true', 'The file whose details are open is the current one')
    assert.equal(await example.locator('[data-files="aside"]').isVisible(), true, 'A desktop shows the details beside the list')
    const lightbox = example.locator('[data-files="lightbox"]')
    await nameOf(tiles, 'hero-desk').press('Enter')
    await frame.waitForFunction(() => document.querySelector('[data-files="lightbox"]').matches(':modal'))
    await page.keyboard.press('Escape')
    await frame.waitForFunction(() => !document.querySelector('[data-files="lightbox"]').open)
    assert.deepEqual(away, [], 'A file opens in the example')

    await tiles.getByRole('link', { name: 'Recordings', exact: true }).press('Enter')
    await at('Recordings')
    assert.equal(await tiles.isVisible(), true, 'The folder opens in the grid it was pressed in')
    assert.equal(await example.locator('[data-files="aside"]').isHidden(), true, 'Opening a folder closes the details of a file')
    assert.equal(await lightbox.evaluate(dialog => dialog.open), false)
    assert.deepEqual(errors, [])
  } finally { await page.close() }
})


test(`${engine}: a working form cannot be sent before its script runs, and says where to write instead`, { timeout: 60000 }, async () => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 1280, height: 1000 } })
  noScripts.add(page)
  try {
    for (const [route, name] of [['/blocks/contact', 'default'], ['/blocks/password-reset', 'default'], ['/blocks/password-reset', 'new-password']]) {
      await visit(page, route)
      const tray = page.locator(`[data-page-preview][data-component-preview="${name}"]`)
      await tray.scrollIntoViewIfNeeded()
      const form = tray.frameLocator('iframe').locator('form')
      await form.waitFor()
      const state = await form.evaluate(form => ({
        send: [...form.querySelectorAll('button:not([type="button"])')].map(button => button.disabled),
        unlabelled: [...form.querySelectorAll('input:not([aria-hidden="true"]), select, textarea')].filter(control => !control.labels.length).map(control => control.name),
        hints: [...form.querySelectorAll('.field-hint')].filter(hint => hint.getClientRects().length).length === form.querySelectorAll('.field-hint').length,
        errors: [...form.querySelectorAll('.field-error')].filter(error => error.getClientRects().length).length,
        note: form.querySelector('noscript')?.textContent ?? '',
        result: [...document.querySelectorAll('[data-contact-result], [data-reset-result]')].every(result => result.hidden),
      }))
      assert.deepEqual(state.send, [true], `${route} ${name}: the one button that sends is disabled in the markup`)
      assert.deepEqual(state.unlabelled, [], 'Every field keeps its label')
      assert.equal(state.hints, true, 'Every hint is there to read')
      assert.equal(state.errors, 0)
      assert.match(state.note, /needs JavaScript to send\. Write to \S+@atlas\.dev instead\./)
      assert.equal(state.result, true)
    }
  } finally { await page.close() }
})


// The previous registry published these ten layout items. A moved item must resolve to real JSON;
// the contractless arrangements page was removed from the registry in the 0.x taxonomy change.
test('retired registry names redirect only to generated registry items', async () => {
  const redirects = (await readFile(resolve(output, '_redirects'), 'utf8')).split('\n')
    .map(line => line.trim()).filter(line => line && !line.startsWith('#'))
    .map(line => { const [from, to, status] = line.split(/\s+/); return { from, to, status } })
  const match = pathname => {
    for (const rule of redirects) {
      const [prefix, suffix] = rule.from.split('*')
      const matches = suffix === undefined ? pathname === prefix : pathname.startsWith(prefix) && pathname.endsWith(suffix)
      if (matches) return { ...rule, target: rule.to.replace(':splat', suffix === undefined ? '' : pathname.slice(prefix.length, pathname.length - suffix.length)) }
    }
  }
  const registry = JSON.parse(await readFile(resolve(output, 'r/registry.json'), 'utf8'))
  const available = new Set(registry.items.map(item => item.name))
  for (const name of ['app-shell', 'auto-grid', 'centered', 'dashboard', 'docs', 'holy-grail', 'master-detail', 'page', 'settings']) {
    const pathname = `/r/layout-${name}.json`, rule = match(pathname)
    assert.ok(rule, `${pathname} lost its moved item`)
    assert.equal(rule.status, '301')
    const destination = JSON.parse(await readFile(resolve(output, '.' + rule.target), 'utf8'))
    assert.ok(available.has(destination.name), `${rule.target} must remain a listed registry item`)
    assert.ok(destination.files.length > 0, `${rule.target} must contain usable source`)
    assert.equal(rule.target, `/r/${destination.name}.json`)
  }
  assert.equal(match('/r/layout-arrangements.json'), undefined, 'Removed arrangements must not be redirected to nonexistent page JSON')
  assert.equal(existsSync(resolve(output, 'r/layout-arrangements.json')), false)
  assert.equal(match('/r/layout-does-not-exist.json'), undefined, 'Unknown names must not acquire speculative registry redirects')
})

test('localized catalogs, articles and portable exports agree', async () => {
  const editions = [
    { locale: 'tw', lang: 'zh-TW', button: '按鈕', preview: '預覽' },
    { locale: 'ja', lang: 'ja', button: 'ボタン', preview: 'プレビュー' },
    { locale: 'ko', lang: 'ko', button: '버튼', preview: '미리보기' },
    { locale: 'cn', lang: 'zh-CN', button: '按钮', preview: '预览' }
  ]
  const english = JSON.parse(await readFile(resolve(output, 'search/en.json'), 'utf8'))
  const page = await browser.newPage({ viewport: { width: 390, height: 1000 } })
  try {
    for (const { locale, lang, button, preview } of editions) {
      const prefix = `/${locale}`
      const localized = JSON.parse(await readFile(resolve(output, `search/${locale}.json`), 'utf8'))
      assert.deepEqual(localized.map(entry => entry.url.slice(prefix.length)), english.map(entry => entry.url))
      for (const { url } of localized) assert.ok(existsSync(resolve(output, `.${url}.html`)), url)
      const index = await readFile(resolve(output, locale, 'llms.txt'), 'utf8')
      assert.match(index, new RegExp(`/${locale}/components/button\\.md`))
      const markdown = await readFile(resolve(output, locale, 'components/button.md'), 'utf8')
      assert.match(markdown, new RegExp(`^---\\ntitle: "${button}"\\n[\\s\\S]*?\\n---\\n\\n# ${button}\\n`))
      await visit(page, prefix + '/components')
      const tile = page.locator(`.component-index a[href="${prefix}/components/button"]`)
      assert.ok((await tile.textContent())?.includes(button))
      await visit(page, prefix + '/components/button')
      assert.equal(await page.locator('html').getAttribute('lang'), lang)
      assert.equal(await page.locator('h1').textContent(), button)
      assert.ok(await page.locator('#sidebar').count())
      assert.equal(await page.locator('[data-switch="view"] label span').first().textContent(), preview)
    }
  } finally { await page.close() }
})

test('every block is published in five editions, in search, as Markdown and as a registry item that carries what it runs on', async () => {
  const registry = JSON.parse(await readFile(resolve(output, 'r/registry.json'), 'utf8'))
  const { examples } = JSON.parse(await readFile(resolve(root, 'site/examples/manifest.json'), 'utf8'))
  const blocks = registry.items.filter(item => item.meta?.tier === 'block')
  assert.ok(blocks.length >= 30, `The registry lists the blocks: ${blocks.length}`)
  const search = Object.fromEntries(await Promise.all(['en', 'tw', 'ja', 'ko', 'cn'].map(async locale => [locale, new Set(JSON.parse(await readFile(resolve(output, `search/${locale}.json`), 'utf8')).map(entry => entry.url))])))
  for (const { name } of blocks) {
    const slug = name.slice('block-'.length)
    for (const locale of ['en', 'tw', 'ja', 'ko', 'cn']) {
      const prefix = locale === 'en' ? '' : `/${locale}`
      assert.ok(existsSync(resolve(output, `.${prefix}/blocks/${slug}.html`)), `${prefix}/blocks/${slug} is a page`)
      assert.ok(existsSync(resolve(output, `.${prefix}/blocks/${slug}.md`)), `${prefix}/blocks/${slug}.md is exported`)
      assert.ok(search[locale].has(`${prefix}/blocks/${slug}`), `${prefix}/blocks/${slug} is in the ${locale} search index`)
    }
    const item = JSON.parse(await readFile(resolve(output, `r/${name}.json`), 'utf8'))
    const paths = new Set(item.files.map(file => file.path))
    assert.ok(paths.has(`ui/blocks/${slug}.html`), `${name} carries its markup`)
    // Every preview that works is exported as its files, and every module one of them imports comes with it.
    const source = await readFile(resolve(root, 'site/content/blocks', slug, 'content.mdx'), 'utf8')
    const previews = [...source.matchAll(/<PagePreview\b([^>]*)>/g)]
    const exampleIds = previews.map(([, props]) => /\bexample="([^"]+)"/.exec(props)?.[1])
    const markdown = await readFile(resolve(output, `blocks/${slug}.md`), 'utf8')
    for (const id of exampleIds.filter(Boolean)) {
      const example = examples[id]
      assert.ok(example, `Unknown example ${id} in ${slug}`)
      for (const path of [example.html, example.script, ...(example.files ?? [])].filter(Boolean)) {
        const content = await readFile(resolve(root, 'site/examples', path), 'utf8')
        assert.ok(markdown.includes(content.trimEnd()), `${slug}.md includes ${path}`)
      }
    }
    assert.equal([...markdown.matchAll(/^```js name=start\.js$/gm)].length, exampleIds.filter(id => examples[id]?.script).length, `${slug}.md starts exactly the previews with a module`)
    const script = examples[exampleIds[0]]?.script
    assert.equal(item.meta.script === 'required', Boolean(script), `${name} says whether its first preview needs its script`)
    if (script) assert.ok(paths.has(`ui/blocks/${slug}/${script.slice(exampleIds[0].length + 1)}`), `${name} includes its entry module`)
    for (const file of item.files.filter(file => file.path.endsWith('.js'))) {
      for (const [, imported] of file.content.matchAll(/\bfrom\s+'(\.{1,2}\/[^']+)'/g)) {
        const target = new URL(imported, `file:///${file.path}`).pathname.slice(1)
        assert.ok(paths.has(target), `${name}: ${file.path} imports ${imported}, which is copied with it`)
      }
    }
  }
})

test(`${engine}: a page's code is text until it is shown, then highlighted from a file fetched ahead`, async () => {
  for (const javaScriptEnabled of [true, false]) {
    const page = await browser.newPage({ javaScriptEnabled })
    try {
      if (!javaScriptEnabled) noScripts.add(page)
      const fetched = []
      page.on('request', request => { if (request.url().includes('/preview-code/')) fetched.push(request.url()) })
      await visit(page, '/blocks/stats')
      const tray = page.locator('[data-page-preview][data-component-preview="default"]')
      const code = tray.locator('[data-code-language="html"] pre code')
      // What the copy button reads: each line, trimmed at its end, joined by line breaks.
      const lines = element => [...element.querySelectorAll('.line')].map(line => line.textContent.replace(/[\t ]+$/u, '')).join('\n')
      const text = await code.evaluate(lines)
      assert.ok(text.includes('<section'), 'the HTML edition is in the page as text')
      assert.equal(await code.locator('.hp').count(), 0, 'and not highlighted before it is shown')
      assert.equal(fetched.length, 0, 'nothing is fetched while the preview shows')
      if (!javaScriptEnabled) {
        await tray.locator('label:has([data-view="code"])').click()
        assert.ok(await code.isVisible())
        continue
      }
      await tray.locator('.ui-tray-tools').hover()
      await page.waitForFunction(() => performance.getEntriesByType('resource').some(entry => entry.name.includes('/preview-code/')))
      assert.equal(fetched.length, 1, 'a pointer on the controls fetches the edition Code would show, only that one')
      await tray.locator('label:has([data-view="code"])').click()
      await code.locator('.hp').first().waitFor()
      assert.equal(await code.evaluate(lines), text, 'the highlighting is the same text')
      assert.equal(await code.getAttribute('data-code-src'), null)
      assert.equal(fetched.length, 1, 'the fetch ahead is the one the view used')
    } finally {
      await page.close()
    }
  }
})

test(`${engine}: compact highlighted examples keep their palette and copy all four sources`, async () => {
  for (const [colorScheme, javaScriptEnabled] of [['light', true], ['dark', true], ['light', false]]) {
    const page = await browser.newPage({ colorScheme, javaScriptEnabled })
    try {
      if (!javaScriptEnabled) noScripts.add(page)
      await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: {
        writeText: async text => { window.lastCopiedSource = text }
      } }))
      await visit(page, '/components/button')
      const tray = page.locator('[data-component-preview]:has([data-code-languages])').first()
      await tray.locator('[data-view="preview"]').focus()
      await page.keyboard.press('ArrowRight')
      for (const language of ['html', 'react', 'svelte', 'vue']) {
        await tray.locator('[data-code-languages]').selectOption(language)
        const panel = tray.locator(`[data-code-language="${language}"]`)
        assert.ok(await panel.isVisible(), language)
        // A framework edition is in the page as its text; its highlighting loads once it is shown (code-delivery.mjs).
        if (language !== 'html' && !javaScriptEnabled) {
          assert.ok((await panel.locator('pre .line').allTextContents()).join('\n').includes('<button'), language + ' text without a script')
          continue
        }
        const token = panel.locator('.hp').first()
        assert.ok(await token.evaluate(element => {
          const reference = document.createElement('span')
          reference.style.color = 'var(--ui-code-punctuation)'
          element.after(reference)
          const matches = getComputedStyle(element).color === getComputedStyle(reference).color
          reference.remove()
          return matches
        }), language + ' punctuation color in ' + colorScheme)
        const source = await panel.locator('pre .line').allTextContents()
        const expected = source.map(line => line.trimEnd()).join('\n')
        assert.ok(expected.includes('<button'), language)
        if (javaScriptEnabled) {
          await panel.locator('[data-code-copy]').click()
          await page.waitForFunction(text => window.lastCopiedSource === text, expected)
        }
      }
    } finally {
      await page.close()
    }
  }
})
