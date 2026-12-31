import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium, type Browser, type BrowserContextOptions, type Page } from 'playwright'
import { across, previews, render, serve, type Preview } from './previews.ts'
import { crowdedTargets, edge, focusChanges, focusWalk, hiddenFocus, openedRules, rules, sideways, textContrast, type Finding } from './measure.ts'
import * as known from './known.ts'

/**
 * The evidence of the accessibility report (site/content/guide/accessibility): every preview of the documentation,
 * measured in Chromium. Each test holds what it finds to `known.ts` both ways, so a new shortcoming fails here, and
 * so does a known one that is gone, until the list and the report say so.
 *
 * Run it with `bun run test:accessibility`, about eight minutes; MASTER_UI_AUDIT names the sections of the site to
 * measure (`components,charts`) while a component is worked on, and then a known one that is gone is not reported.
 */
const only = process.env.MASTER_UI_AUDIT?.split(',')
const all = previews().filter(({ section }) => !only || only.includes(section))
const inComponents = all.filter(({ section }) => ['components', 'charts', 'guide'].includes(section))
const desktop: BrowserContextOptions = { viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' }

let browser: Browser
before(async () => { browser = await chromium.launch() })
after(async () => { await browser?.close() })

/** Measure each preview once it has settled, and gather the findings by what they are on. */
async function measure(items: Preview[], options: BrowserContextOptions, work: (page: Page, preview: Preview) => Promise<Finding[]>, prepare?: (page: Page) => Promise<void>) {
  const found = new Map<string, string[]>()
  await across(items, 8, () => browser.newContext({ ...desktop, ...options }), async (page, preview, show) => {
    const errors: string[] = []
    const listen = (error: Error) => errors.push(error.message)
    page.on('pageerror', listen)
    await prepare?.(page)
    await show(page, render(preview))
    await page.waitForTimeout(100)
    const findings = await work(page, preview).catch((error: Error) => { throw new Error(`${preview.id}: ${error.message}`) })
    page.off('pageerror', listen)
    assert.deepEqual(errors, [], preview.id)
    for (const { what, detail } of findings) found.set(what, [...found.get(what) ?? [], `${preview.id}: ${detail}`])
  })
  return found
}

function hold(found: Map<string, string[]>, list: Record<string, known.Known>, criterion: string) {
  const fresh = [...found].filter(([what]) => !list[what]).map(([what, where]) => `${what} (${where.length})\n      ${where.slice(0, 4).join('\n      ')}`)
  assert.equal(fresh.length, 0, `${criterion}: found and not in known.ts\n    ${fresh.join('\n    ')}`)
  if (!only) assert.deepEqual(Object.keys(list).filter(what => !found.has(what)), [], `${criterion}: in known.ts and no longer found: take it out, and out of the report`)
}

const both = (light: Map<string, string[]>, dark: Map<string, string[]>) => new Map([...light, ...[...dark].map(([what, where]) => [what, [...light.get(what) ?? [], ...where]] as const)])

test('the rules of WCAG 2.2 A and AA that axe-core has, on every preview in light and dark', async () => {
  hold(both(await measure(all, { colorScheme: 'light' }, rules), await measure(all, { colorScheme: 'dark' }, rules)), known.rules, 'axe-core')
})

test('the same rules on every menu, popover, dialog and disclosure a preview opens', async t => {
  let count = 0
  const found = await measure(all.filter(({ html }) => /popovertarget|commandfor|aria-expanded="false"|<details/.test(html)), { viewport: { width: 1200, height: 800 } }, async page => {
    const { opened, found } = await openedRules(page)
    count += opened
    return found
  })
  t.diagnostic(`${count} opened`)
  const fresh = new Map([...found].filter(([what]) => !known.opened[what]))
  hold(fresh, {}, 'axe-core, opened')
})

test('1.4.3: words read at 4.5:1, or 3:1 when large, against the pixels behind them, in light and dark', async t => {
  let words = 0, unread = 0
  const read = async (page: Page) => {
    const { count, found, unread: missed } = await textContrast(page)
    words += count
    unread += missed
    return found
  }
  hold(both(await measure(all, { colorScheme: 'light' }, read), await measure(all, { colorScheme: 'dark' }, read)), known.text, '1.4.3')
  t.diagnostic(`${words} runs of words, ${unread} of them out of the picture`)
})

test('1.4.4, 1.4.10 and 1.4.12: no page scrolls sideways at 320px, with text at 200% or with the spacing of the criterion', async t => {
  await t.test('320px wide', async () => { hold(await measure(all, { viewport: { width: 320, height: 900 } }, sideways), {}, '1.4.10') })
  await t.test('text at 200%', async () => {
    hold(await measure(all, {}, sideways, async page => {
      const session = await page.context().newCDPSession(page)
      await session.send('Page.enable')
      await session.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } })
      await session.detach()
    }), {}, '1.4.4')
  })
  await t.test('text spacing', async () => {
    hold(await measure(all, {}, async page => {
      await page.addStyleTag({ content: '* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important } p { margin-block-end: 2em !important }' })
      return sideways(page)
    }), {}, '1.4.12')
  })
})

test('2.5.8: a target is 24px or stands clear of its neighbors', async t => {
  let targets = 0
  hold(await measure(all, {}, async page => {
    const { count, found } = await crowdedTargets(page)
    targets += count
    return found
  }), known.targets, '2.5.8')
  t.diagnostic(`${targets} targets`)
})

test('2.1.2 and 2.4.7: Tab reaches and leaves every stop of the components, and each shows its focus', async t => {
  let stops = 0
  hold(await measure(inComponents, {}, async page => {
    const walk = await focusWalk(page)
    stops += walk.stops
    return walk.found
  }), known.focus, '2.4.7')
  t.diagnostic(`${stops} stops`)
})

test('3.2.1: focus on a stop opens nothing, goes nowhere and stays', async t => {
  let stops = 0
  hold(await measure(all, {}, async page => {
    const read = await focusChanges(page)
    stops += read.stops
    return read.found
  }), {}, '3.2.1')
  t.diagnostic(`${stops} stops`)
})

test('2.4.11: no sticky bar, heading or panel covers what the keys reach, in a low window and on a phone', async () => {
  const walk = (width: number) => measure(all, { viewport: { width, height: 600 } }, hiddenFocus)
  hold(both(await walk(1280), await walk(390)), known.hidden, '2.4.11')
})

test('2.2.1: a timed toast leaves by itself, and stays in a region that keeps its toasts', async () => {
  // The document a preview is shown in rests every animation for a reader who asks for less motion; the library runs its clocks for them too.
  const page = await browser.newPage({ ...desktop, reducedMotion: 'no-preference' })
  const show = await serve(page.context())
  const { html, ...preview } = previews().find(preview => preview.id === 'components/toast#timed')!
  for (const [markup, stays] of [[html, false], [html.replace('toast-region"', 'toast-region toast-region-keep"'), true]] as const) {
    await show(page, render({ ...preview, html: markup.replace('toast-timed"', 'toast-timed" style="--toast-duration: .4s"') }))
    await page.waitForTimeout(1200)
    assert.equal(await page.locator('.toast').isVisible(), stays)
  }
  await page.close()
})

test('2.2.2: the pulse of a live badge and of a running trace comes to rest within five seconds', async () => {
  const page = await browser.newPage({ ...desktop, reducedMotion: 'no-preference' })
  const show = await serve(page.context())
  const pulses = (part: string) => page.evaluate(part => document.getAnimations().filter(each => (each.effect as KeyframeEffect).target?.matches(part)).map(each => Number(each.effect!.getComputedTiming().endTime)), part)
  for (const [html, part] of [
    ['<span class="badge badge-dot badge-live">Live</span>', '.badge'],
    [previews().find(({ html }) => /class="trace[ "][\s\S]*aria-busy="true"/.test(html))!.html, '.trace, .trace *'],
  ] as const) {
    await show(page, render({ id: 'pulse', section: '', slug: '', name: '', html, bodyClass: '', behaviors: false }))
    const ends = await pulses(part)
    assert.ok(ends.length, `${part} pulses`)
    for (const end of ends) assert.ok(end <= 5000, `${part} pulses for ${end}ms`)
  }
  await page.close()
})

test('1.4.11: a control that is on or wrong stands 3:1 from the surface, and every one does where more contrast is asked for', async t => {
  const controls = `<div style="display: grid; justify-items: start; gap: 2rem; padding: 2rem">
    <input class="input" id="field" aria-label="Field"><input class="input" id="wrong" aria-label="Wrong" aria-invalid="true">
    <input type="checkbox" class="checkbox" id="check" aria-label="Check"><input type="checkbox" class="checkbox" id="checked" aria-label="Checked" checked>
    <input type="radio" class="radio" id="radio" aria-label="Radio"><input type="radio" class="radio" id="chosen" aria-label="Chosen" checked>
    <input type="checkbox" role="switch" class="switch" id="switch" aria-label="Switch"><input type="checkbox" role="switch" class="switch" id="on" aria-label="On" checked>
  </div>`
  const readings: string[] = []
  for (const theme of ['', 'paper', 'porcelain']) for (const colorScheme of ['light', 'dark'] as const) for (const contrast of ['no-preference', 'more'] as const) {
    const context = await browser.newContext({ ...desktop, colorScheme, contrast, deviceScaleFactor: 2 })
    const show = await serve(context)
    const page = await context.newPage()
    await show(page, render({ id: 'controls', section: '', slug: '', name: '', html: controls, bodyClass: '', behaviors: false }, { theme }))
    const read: Record<string, number> = {}
    for (const id of ['field', 'wrong', 'check', 'checked', 'radio', 'chosen', 'switch', 'on']) read[id] = await edge(page, `#${id}`)
    const where = `${theme || 'moonstone and obsidian'}, ${colorScheme}${contrast === 'more' ? ', more contrast' : ''}`
    readings.push(`${where}: ${Object.entries(read).map(([id, ratio]) => `${id} ${ratio.toFixed(2)}`).join(', ')}`)
    for (const id of contrast === 'more' ? Object.keys(read) : ['wrong', 'checked', 'chosen', 'on']) assert.ok(read[id]! >= 3, `${where}: ${id} ${read[id]!.toFixed(2)}`)
    await context.close()
  }
  readings.forEach(reading => t.diagnostic(reading))
})

test('1.4.11: the tokens the report gives a project draw every control at rest at 3:1, on each surface', async () => {
  const report = readFileSync(new URL('../../../../site/content/guide/accessibility/content.mdx', import.meta.url), 'utf8')
  const tokens = /```css name=app\.css\n@theme \{\n([\s\S]*?)\n\}\n```/.exec(report)?.[1]
  assert.ok(tokens, 'the report has its block of tokens')
  for (const colorScheme of ['light', 'dark'] as const) for (const surface of ['base', 'raised', 'tray']) {
    const context = await browser.newContext({ ...desktop, colorScheme, deviceScaleFactor: 2 })
    const show = await serve(context)
    const page = await context.newPage()
    const html = `<div style="display: grid; justify-items: start; gap: 2rem; padding: 2rem; background: var(--color-surface-${surface}); --surface-color: var(--color-surface-${surface})">
      <input class="input" id="field" aria-label="Field"><select class="select" id="select" aria-label="Select"><option>One</option></select>
      <input type="checkbox" class="checkbox" id="check" aria-label="Check"><input type="radio" class="radio" id="radio" aria-label="Radio">
      <input type="checkbox" role="switch" class="switch" id="switch" aria-label="Switch">
    </div>`
    await show(page, render({ id: 'retuned', section: '', slug: '', name: '', html, bodyClass: '', behaviors: false }).replace('</head>', `<style>@layer theme { :root { ${tokens} } }</style></head>`))
    for (const id of ['field', 'select', 'check', 'radio', 'switch']) {
      const ratio = await edge(page, `#${id}`)
      assert.ok(ratio >= 3, `${colorScheme}, ${surface}: ${id} ${ratio.toFixed(2)}`)
    }
    await context.close()
  }
})

test('1.4.13: what hover shows stays under the pointer and closes with Escape; the readout of a chart closes with it too', async () => {
  const page = await browser.newPage(desktop)
  const show = await serve(page.context())
  const shown = (selector: string) => page.evaluate(selector => [...document.querySelectorAll(selector)].some(each => each.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && each.getBoundingClientRect().height > 2), selector)
  const onto = async (from: string, to: string) => {
    const [start, end] = [await page.locator(from).first().boundingBox(), await page.locator(to).filter({ visible: true }).first().boundingBox()]
    await page.mouse.move(start!.x + start!.width / 2, start!.y + start!.height / 2)
    await page.mouse.move(end!.x + end!.width / 2, end!.y + end!.height / 2, { steps: 12 })
    await page.waitForTimeout(900)
  }
  for (const [id, trigger, content] of [
    ['components/tooltip#default', '[interestfor]', '.tooltip'],
    ['components/form#help', '.field-help', '.tooltip'],
    ['components/dock#default', '.dock-item', '.dock-label'],
  ] as const) {
    await show(page, render(previews().find(preview => preview.id === id)!))
    await page.waitForTimeout(200)
    assert.equal(await shown(content), false, `${id}: at rest`)
    await page.locator(trigger).first().hover()
    await page.waitForTimeout(1200)
    assert.equal(await shown(content), true, `${id}: under the pointer`)
    await onto(trigger, content)
    assert.equal(await shown(content), true, `${id}: with the pointer on it`)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(500)
    assert.equal(await shown(content), false, `${id}: after Escape`)
    await page.mouse.move(2, 2)
    await page.waitForTimeout(500)
    await page.locator(trigger).first().hover()
    await page.waitForTimeout(1200)
    assert.equal(await shown(content), true, `${id}: on the next visit`)
  }
  // The pointer cannot rest on a chart's readout, which the report says: it reads the point it is over instead.
  await show(page, render(previews().find(preview => preview.id === 'components/chart#default')!))
  await page.waitForTimeout(400)
  await page.locator('.chart-point').nth(2).hover()
  await page.waitForTimeout(300)
  assert.equal(await shown('.chart-tip'), true, 'the readout under the pointer')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  assert.equal(await shown('.chart-tip'), false, 'the readout after Escape')
  await page.locator('.chart-point').nth(3).hover()
  await page.waitForTimeout(300)
  assert.equal(await shown('.chart-tip'), true, 'the readout of the next point')
  await page.close()
})
