import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
import { chromium, firefox, webkit, type Browser, type Locator, type Page } from 'playwright'
import { createServer, type ViteDevServer } from 'vite'
import { verifyComponentGeometry } from '../components/geometry.ts'
import { verifyChartGeometry } from '../components/chart-geometry.ts'
import { chartMarkup, type ChartConfig } from '../../behaviors/chart.js'
import { compile, contracts } from '../support.ts'
import { demoDocument } from '@master/internal-site/demo/reference/document.ts'
import { uiSource } from '../../../../site/utils/ui-source.ts'

/**
 * The framework components in a real browser. The scenarios run in happy-dom, which has no layout, no top
 * layer, no scrolling and no frames; this file is for what only a browser does: a dialog its trigger opens,
 * a popover placed against its button, a tooltip that shows, a wheel that turns, a toast that leaves.
 *
 * It serves the playground, which mounts every fixture of one framework on the compiled stylesheet, and
 * works each example as a reader would, with a real pointer and real keys. Run it with
 * `bun run test:browser`; set MASTER_UI_BROWSER to chromium (default), firefox or webkit.
 * Install the selected engine with `bun x playwright install <engine>` first.
 */
const engine = process.env.MASTER_UI_BROWSER ?? 'chromium'
const browsers = { chromium, firefox, webkit }
if (!(engine in browsers)) throw new Error(`Unknown MASTER_UI_BROWSER: ${engine}`)

let server: ViteDevServer
let browser: Browser
let origin: string

before(async () => {
  server = await createServer({
    configFile: fileURLToPath(new URL('./playground/vite.config.ts', import.meta.url)),
    // Its own port and cache, so it runs beside a playground someone has open.
    cacheDir: fileURLToPath(new URL('../../node_modules/.vite-browser-test', import.meta.url)),
    server: { port: 4329, strictPort: false },
    logLevel: 'error',
  })
  await server.listen()
  origin = server.resolvedUrls!.local[0]
  browser = await browsers[engine as keyof typeof browsers].launch({ channel: process.env.MASTER_UI_BROWSER_CHANNEL })
})

after(async () => {
  await browser?.close()
  await server?.close()
})

/** Wait for something a browser does in its own time: a frame, a transition, a scroll that settles. */
async function until<T>(read: () => Promise<T>, wanted: (value: T) => boolean, message: string, timeout = 4000) {
  const start = Date.now()
  let value = await read()
  while (!wanted(value) && Date.now() - start < timeout) {
    await new Promise(resolve => setTimeout(resolve, 50))
    value = await read()
  }
  assert.ok(wanted(value), `${message}: ${JSON.stringify(value)}`)
  return value
}

const open = (popover: Locator) => popover.evaluate(element => element.matches(':popover-open'))
const box = async (locator: Locator) => (await locator.boundingBox())!
const focused = (page: Page) => page.evaluate(() => (document.activeElement?.textContent ?? '').replace(/\s+/g, ' ').trim())

test(`${engine}: native defaults and composed surface geometry`, async (t) => {
  for (const theme of ['default', 'paper', 'round'] as const) for (const scheme of ['light', 'dark'] as const) {
    await t.test(`${theme}/${scheme}`, async () => {
      await verifyComponentGeometry(browser, { theme, scheme, direction: scheme === 'dark' ? 'rtl' : 'ltr' })
    })
  }
  await t.test('coarse pointer', async () => {
    await verifyComponentGeometry(browser, { theme: 'default', scheme: 'light', touch: true })
  })
  await t.test('forced colors', async () => {
    await verifyComponentGeometry(browser, { theme: 'default', scheme: 'light', forcedColors: true })
  })
})

test(`${engine}: a chart's names never meet or leave the plot, a chart on its way holds its room, and a heatmap's scale is its cells' tones`, async (t) => {
  const css = await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8')
  await t.test('light', () => verifyChartGeometry(browser, css))
  await t.test('dark, from the right', () => verifyChartGeometry(browser, css, { scheme: 'dark', direction: 'rtl' }))
  await t.test('forced colors', () => verifyChartGeometry(browser, css, { forcedColors: true }))
})

test(`${engine}: on a phone set to large text a chart keeps a plot beside its words, and at the usual size its words are whole`, async () => {
  const css = await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8')
  const share = (value: number) => `${value}%`
  const charts: ChartConfig[] = [
    { type: 'bar', horizontal: true, values: true, labels: ['Installation', 'Default theme', 'Command'], series: [{ name: 'Visitors', values: [4820, 1360, 412] }] },
    { type: 'funnel', labels: ['Visits', 'Sign-ups', 'Activated'], series: [{ name: 'People', values: [12480, 4210, 2380] }] },
    { type: 'slope', change: true, format: share, labels: ['2024', '2025'], series: [{ name: 'Tokyo', values: [71, 84] }, { name: 'Frankfurt', values: [64, 79] }] },
    { type: 'waterfall', horizontal: true, labels: ['Revenue', 'Cost of sales', 'Operating profit'], series: [{ name: 'Profit', values: [840, -310, 530] }] },
  ]
  const figures = charts.map(config => `<figure class="chart">${chartMarkup({ label: 'Chart', ...config })}</figure>`).join('')
  for (const [text, least] of [[16, 96], [24, 60], [32, 16]] as const) {
    const page = await browser.newPage({ viewport: { width: 342, height: 900 } })
    try {
      await page.setContent(`<!doctype html><html style="font-size: ${text}px"><head><style>${css}</style></head><body style="margin: 0">${figures}</body></html>`)
      const read = await page.evaluate(() => [...document.querySelectorAll('.chart')].map(chart => ({
        plot: chart.querySelector('.chart-plot')!.getBoundingClientRect().width,
        words: parseFloat(getComputedStyle(chart.querySelector('.chart-body')!).fontSize),
        chart: parseFloat(getComputedStyle(chart).fontSize),
      })))
      for (const [index, { plot, words, chart }] of read.entries()) {
        const where = `${charts[index]!.type} at ${text}px text`
        assert.ok(plot >= least, `${where}: the plot is ${plot}px wide`)
        assert.ok(words >= 12 || words === chart, `${where}: the words are ${words}px`)
        if (text === 16) assert.equal(words, chart, `${where}: the words keep their size`)
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `nothing leaves the page at ${text}px text`)
    } finally { await page.close() }
  }
})

test(`${engine}: a linked card owns its hover and focus inside a linked card`, async () => {
  const page = await browser.newPage()
  try {
    await page.setContent(`<article class="card" id="outer">
      <h2 class="card-title"><a class="card-link" id="outer-link" href="#outer">Outer</a></h2>
      <div class="card-body">
        <article class="card" id="inner">
          <h3 class="card-title"><a class="card-link" id="inner-link" href="#inner">Inner</a></h3>
        </article>
      </div>
    </article>`)
    await page.addStyleTag({ content: await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8') + '\n.card { transition: none; }' })
    const outline = (link: string) => page.locator(link).evaluate(element => getComputedStyle(element, '::after').outlineStyle)
    const shadow = (card: string) => page.locator(card).evaluate(element => getComputedStyle(element).boxShadow)
    const [outer, inner] = await Promise.all([shadow('#outer'), shadow('#inner')])

    await page.locator('#outer-link').focus()
    assert.equal(await outline('#outer-link'), 'solid')
    assert.equal(await outline('#inner-link'), 'none')
    await page.locator('#inner-link').focus()
    assert.equal(await outline('#outer-link'), 'none')
    assert.equal(await outline('#inner-link'), 'solid')

    await page.locator('#inner-link').hover()
    await until(() => shadow('#inner'), value => value !== inner, 'the inner card lifts')
    assert.equal(await shadow('#outer'), outer, 'the inner link leaves the enclosing card at rest')
    await page.locator('#outer-link').hover()
    await until(() => shadow('#inner'), value => value === inner, 'the inner card returns to rest')
    await until(() => shadow('#outer'), value => value !== outer, 'the outer card lifts for its own link')
  } finally { await page.close() }
})

test(`${engine}: Composer sends with Enter and leaves the IME and Shift+Enter to the textarea`, async () => {
  const source = await readFile(new URL('../../../../site/content/components/composer/content.mdx', import.meta.url), 'utf8')
  const listener = source.match(/```js\n([\s\S]*?)\n```/)?.[1]
  assert.ok(listener)
  const page = await browser.newPage()
  try {
    await page.setContent('<form><textarea name="message"></textarea><output>0</output></form>')
    await page.addScriptTag({ content: `const field = document.querySelector('textarea');
      ${listener}
      field.form.addEventListener('submit', event => {
        event.preventDefault();
        const output = field.form.querySelector('output');
        output.value = Number(output.value) + 1;
      });` })
    const field = page.locator('textarea')
    assert.deepEqual(await field.evaluate(element => [
      { key: 'Enter', isComposing: true }, { key: 'Enter', keyCode: 229 },
    ].map(given => {
      const event = new KeyboardEvent('keydown', { ...given, bubbles: true, cancelable: true })
      element.dispatchEvent(event)
      if (given.keyCode === 229 && event.keyCode !== 229) throw new Error('The fixture did not produce keyCode 229')
      return event.defaultPrevented
    })), [false, false])
    assert.equal(await page.locator('output').textContent(), '0')
    await field.press('Shift+Enter')
    assert.equal(await field.inputValue(), '\n')
    await field.press('Enter')
    assert.equal(await page.locator('output').textContent(), '1')
  } finally { await page.close() }
})

test(`${engine}: the rich Select example mirrors its text and submits the native value`, async () => {
  const source = await readFile(new URL('../../../../site/content/components/select/content.mdx', import.meta.url), 'utf8')
  const markup = source.match(/name="icons"[^\n]*html=\{`([\s\S]*?)`\}/)?.[1]
  assert.ok(markup)
  const css = await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8')
  for (const custom of [true, false]) {
    const page = await browser.newPage()
    try {
      await page.setContent(markup)
      await page.addStyleTag({ content: css + (custom ? '' : '\n.select, .select::picker(select) { appearance: auto; }') })
      const select = page.locator('select')
      assert.deepEqual(await select.evaluate((element: HTMLSelectElement) => [...element.options].map(option => option.label)), ['Email', 'Text message'])
      await select.selectOption({ label: 'Text message' })
      if (custom && await page.evaluate(() => CSS.supports('appearance', 'base-select'))) {
        assert.equal((await select.locator('selectedcontent').textContent())?.trim(), 'Text message')
        assert.equal(await select.locator('selectedcontent svg[aria-hidden="true"]').count(), 1)
      }
      await page.getByRole('button', { name: 'Save' }).click()
      assert.equal(await page.locator('output').textContent(), 'sms')
    } finally { await page.close() }
  }
})

test(`${engine}: searchable tabs honor an initial fragment after the behavior attaches`, async () => {
  const markup = `<div class="tabs" role="tablist" aria-label="Account">
    <button type="button" role="tab" aria-controls="profile" aria-selected="true">Profile</button>
    <button type="button" role="tab" aria-controls="billing" aria-selected="false">Billing</button>
  </div>
  <section id="profile" role="tabpanel">Profile settings</section>
  <section id="billing" role="tabpanel" hidden><p id="invoice">Invoice details</p></section>`
  const page = await browser.newPage()
  try {
    const url = new URL('searchable-tabs-test', origin).href
    await page.route(url, route => route.fulfill({ body: markup, contentType: 'text/html' }))
    await page.goto(`${url}#invoice`)
    const supported = await page.evaluate(() => 'onbeforematch' in document.documentElement)
    const source = await readFile(new URL('../../behaviors/tabs.js', import.meta.url), 'utf8')
    await page.addScriptTag({ content: `${source.replace('export function tabs', 'function tabs')}
      tabs(document.querySelector('.tabs'), { searchable: true });` })
    assert.equal(await page.getByRole('tab', { name: 'Billing' }).getAttribute('aria-selected'), String(supported))
    assert.equal(await page.locator('#invoice').isVisible(), supported)
    assert.equal(await page.getByRole('tabpanel').count(), 1)
  } finally { await page.close() }
})

test(`${engine}: Editable keeps a restored draft and follows native submission and reset`, async () => {
  const page = await browser.newPage()
  try {
    const contract = JSON.parse(await readFile(new URL('../../components/editable.json', import.meta.url), 'utf8'))
    const url = new URL('editable-form-test', origin).href
    await page.route(url, route => route.fulfill({
      contentType: 'text/html',
      body: `<form>${contract.example}<button>Submit</button><button type="reset">Reset</button></form><output></output>`,
    }))
    await page.goto(url)
    await page.addStyleTag({ content: await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8') })
    const field = page.locator('.editable-field')
    const preview = page.locator('.editable-preview')
    const behavior = fileURLToPath(new URL('../../behaviors/editable.js', import.meta.url))
    const handle = await page.evaluateHandle(async path => {
      const { editable } = await import(path)
      const form = document.querySelector('form')!
      form.addEventListener('submit', event => {
        event.preventDefault()
        document.querySelector('output')!.value = String(new FormData(form).get('title'))
      })
      form.querySelector('input')!.value = 'Restored draft'
      return editable(form.querySelector('.editable'))
    }, `/@fs${behavior}`)
    assert.equal(await preview.textContent(), 'Restored draft')
    await preview.click()
    assert.equal(await field.inputValue(), 'Restored draft')
    await field.fill('Renamed')
    await field.press('Enter')
    const reset = page.getByRole('button', { name: 'Reset' })
    await page.locator('form').evaluate(form => form.addEventListener('reset', event => event.preventDefault(), { once: true }))
    await reset.click()
    await page.getByRole('button', { name: 'Submit' }).click()
    assert.equal(await page.locator('output').textContent(), 'Renamed')
    await reset.click()
    await until(() => preview.textContent(), value => value === 'Quarterly report', 'the preview follows the native reset')
    assert.equal(await handle.evaluate(controller => controller.value), 'Quarterly report')
    await page.getByRole('button', { name: 'Submit' }).click()
    assert.equal(await page.locator('output').textContent(), 'Quarterly report')
    await handle.evaluate(controller => { controller.value = '' })
    await page.getByRole('button', { name: 'Submit' }).click()
    assert.equal(await field.evaluate(element => document.activeElement === element), true)
    await field.fill('Corrected')
    await field.press('Enter')
    await page.getByRole('button', { name: 'Submit' }).click()
    assert.equal(await page.locator('output').textContent(), 'Corrected')
  } finally { await page.close() }
})

test(`${engine}: vertical tabs in a shadow root own their panels and recover focus on removal`, async () => {
  const page = await browser.newPage()
  try {
    await page.setContent('<button id="outside">Outside</button><div id="two" hidden>Outside panel</div><div id="host"></div>')
    const css = await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8')
    await page.evaluate(styles => {
      const shadow = document.querySelector('#host')!.attachShadow({ mode: 'open' })
      shadow.innerHTML = `<style>${styles}</style><div class="tabs" role="tablist" aria-orientation="vertical">
        <button role="tab" class="tabs-item" aria-controls="one">One</button>
        <button role="tab" class="tabs-item" aria-controls="two">Two</button>
        <button role="tab" class="tabs-item" aria-controls="three">Three</button>
      </div><div role="tabpanel" id="one">First panel</div><div role="tabpanel" id="two" hidden>Second panel</div><div role="tabpanel" id="three" hidden>Third panel</div>`
    }, css)
    const source = await readFile(new URL('../../behaviors/tabs.js', import.meta.url), 'utf8')
    await page.addScriptTag({ content: `${source.replace('export function tabs', 'function tabs')}
      tabs(document.querySelector('#host').shadowRoot.querySelector('.tabs'))` })
    const list = page.getByRole('tablist')
    const tabs = list.getByRole('tab')
    assert.ok((await box(tabs.nth(1))).y >= (await box(tabs.first())).y + (await box(tabs.first())).height)
    await tabs.first().focus()
    await page.keyboard.press('ArrowDown')
    assert.equal(await page.getByRole('tabpanel').textContent(), 'Second panel')
    assert.equal(await page.locator('body > #two').isVisible(), false)
    await tabs.nth(1).evaluate(tab => {
      const tree = tab.getRootNode() as ShadowRoot
      tab.remove()
      tree.getElementById('two')!.remove()
    })
    assert.equal(await tabs.last().getAttribute('aria-selected'), 'true')
    assert.equal(await tabs.last().evaluate(tab => (tab.getRootNode() as ShadowRoot).activeElement === tab), true)
    await page.locator('#outside').focus()
    await tabs.last().evaluate(tab => {
      const tree = tab.getRootNode() as ShadowRoot
      tab.remove()
      tree.getElementById('three')!.remove()
    })
    assert.equal(await page.getByRole('tabpanel').textContent(), 'First panel')
    assert.equal(await page.locator('#outside').evaluate(el => el === document.activeElement), true)
  } finally { await page.close() }
})

test(`${engine}: toolbar arrows respect a disabled fieldset and its first legend`, async () => {
  const page = await browser.newPage()
  try {
    await page.setContent(`<div class="toolbar" role="toolbar" aria-label="Settings">
      <button>Start</button><fieldset disabled><legend><button>Enable</button></legend>
      <button>Unavailable</button></fieldset><div inert><button>Inactive</button></div><button>End</button>
    </div>`)
    const source = await readFile(new URL('../../behaviors/toolbar.js', import.meta.url), 'utf8')
    await page.addScriptTag({ content: `${source.replace('export function toolbar', 'function toolbar')}
      toolbar(document.querySelector('.toolbar'))` })
    await page.getByRole('button', { name: 'Start' }).focus()
    await page.keyboard.press('ArrowRight')
    assert.equal(await focused(page), 'Enable')
    await page.keyboard.press('ArrowRight')
    assert.equal(await focused(page), 'End')
    await page.locator('fieldset').evaluate(fieldset => { fieldset.disabled = false })
    await page.keyboard.press('ArrowLeft')
    assert.equal(await focused(page), 'Unavailable')
  } finally { await page.close() }
})

test(`${engine}: external form submission and cancelable resets preserve tags, signatures and colors`, async () => {
  const page = await browser.newPage()
  try {
    const examples = await Promise.all(['tags', 'signature', 'color-picker'].map(async name =>
      JSON.parse(await readFile(new URL(`../../components/${name}.json`, import.meta.url), 'utf8')).example))
    const url = new URL('form-control-test', origin).href
    await page.route(url, route => route.fulfill({ contentType: 'text/html', body: `<form id="owner"></form>${examples.join('')}` }))
    await page.goto(url)
    await page.addStyleTag({ content: await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8') })
    const baseline = await page.evaluate(async path => {
      const { tags, signature, colorPicker } = await import(path)
      const form = document.querySelector('form')!
      for (const part of document.querySelectorAll('input, select')) part.setAttribute('form', form.id)
      form.addEventListener('reset', event => event.preventDefault(), { once: true })
      const labels = tags(document.querySelector('.tags'), { name: 'recipients' })
      const drawing = signature(document.querySelector('.signature'))
      const picker = colorPicker(document.querySelector('.color-picker'))
      const initial = picker.value
      picker.value = '#00ff00'
      drawing.value = [[[10, 20], [30, 40]]]
      labels.value = ['Ada', 'Alan']
      const resets = []
      for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt === 1) form.addEventListener('reset', event => event.preventDefault(), { once: true })
        form.reset()
        await new Promise(resolve => setTimeout(resolve))
        resets.push([new FormData(form).getAll('recipients'), drawing.value.length, picker.value])
      }
      const [beforeAttachment, afterAttachment, restored] = resets
      return { initial, beforeAttachment, afterAttachment, restored, field: document.querySelector<HTMLInputElement>('.color-picker-text')!.value }
    }, `/@fs${fileURLToPath(new URL('../../behaviors/index.js', import.meta.url))}`)
    for (const canceled of [baseline.beforeAttachment, baseline.afterAttachment]) {
      assert.deepEqual(canceled, [['Ada', 'Alan'], 1, '#00ff00'])
    }
    assert.deepEqual(baseline.restored, [['design', 'research'], 0, baseline.initial])
    assert.equal(baseline.field, baseline.initial)
  } finally { await page.close() }
})

test(`${engine}: a color field follows the disabled fieldset and first legend`, async () => {
  const page = await browser.newPage()
  try {
    const contract = JSON.parse(await readFile(new URL('../../components/color-picker.json', import.meta.url), 'utf8'))
    const url = new URL('disabled-color-test', origin).href
    await page.route(url, route => route.fulfill({
      contentType: 'text/html',
      body: `<fieldset disabled><legend>Enabled settings ${contract.example}</legend>${contract.example}</fieldset>`,
    }))
    await page.goto(url)
    await page.addStyleTag({ content: await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8') })
    await page.evaluate(async path => {
      const { colorPicker } = await import(path)
      document.querySelectorAll('.color-picker').forEach(root => colorPicker(root))
    }, `/@fs${fileURLToPath(new URL('../../behaviors/color-picker.js', import.meta.url))}`)
    const handles = page.locator('.color-picker-thumb')
    const enabled = handles.first(), disabled = handles.last()
    await enabled.focus()
    await page.keyboard.press('ArrowUp')
    assert.equal(await enabled.getAttribute('aria-valuenow'), '63')
    await disabled.focus()
    assert.equal(await disabled.evaluate(el => el === document.activeElement), false)
    assert.equal(await disabled.getAttribute('tabindex'), '-1')
    await page.locator('.color-picker-area').last().click({ force: true })
    assert.equal(await disabled.getAttribute('aria-valuenow'), '62')
    await page.locator('fieldset').evaluate(el => { el.disabled = false })
    await until(() => disabled.getAttribute('tabindex'), value => value === '0', 'the enabled field returns to the tab order')
    await disabled.focus()
    await page.keyboard.press('ArrowUp')
    assert.equal(await disabled.getAttribute('aria-valuenow'), '63')
  } finally { await page.close() }
})

test(`${engine}: a Wheel starts on the authored selection before the behavior attaches`, async () => {
  const page = await browser.newPage()
  try {
    await page.setContent(`<div class="wheel"><div class="wheel-column" role="listbox" tabindex="0">
      <div class="wheel-option" role="option">First</div><div class="wheel-option" role="option">Second</div>
      <div class="wheel-option" role="option" aria-selected="true">Third</div>
      <div class="wheel-option" role="option">Fourth</div><div class="wheel-option" role="option">Fifth</div>
    </div></div>`)
    await page.addStyleTag({ content: await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8') })
    const column = page.locator('.wheel-column')
    if (await page.evaluate(() => CSS.supports('scroll-initial-target', 'nearest'))) {
      await until(() => column.evaluate(element => {
        const chosen = element.querySelector('[aria-selected="true"]')!.getBoundingClientRect()
        return chosen.top + chosen.height / 2 - element.getBoundingClientRect().top - element.clientHeight / 2
      }), distance => Math.abs(distance) < 1, 'the initial scroll centers the selected option')
    } else {
      assert.equal(await column.evaluate(element => element.scrollTop), 0)
    }
  } finally { await page.close() }
})

test(`${engine}: hidden parts leave the layout and focus order`, async () => {
  const page = await browser.newPage()
  try {
    const examples = contracts().map(contract => `<section>${contract.example}</section>`)
    await page.setContent(examples.join(''))
    await page.addStyleTag({ content: await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8') })
    const leaks = await page.evaluate(() => {
      const failures = new Set<string>()
      for (const part of document.querySelectorAll<HTMLElement>('[class]')) {
        if (!(part instanceof HTMLElement) || part.hasAttribute('hidden') || !part.getClientRects().length) continue
        part.hidden = true
        const style = getComputedStyle(part)
        // The editable preview keeps the size of the text while its field is showing, and a hold button the room of the label it does not say.
        if (part.matches('.editable-preview, .hold-label') ? style.visibility !== 'hidden' : style.display !== 'none') {
          failures.add(part.className)
        }
        if (part.matches('button, input, select, textarea, summary, a[href], [tabindex]')) {
          part.focus()
          if (document.activeElement === part) failures.add(`focus: ${part.className}`)
        }
        part.hidden = false
      }
      return [...failures].sort()
    })
    assert.deepEqual(leaks, [])

    // An app that owns just the buttons gets the same behavior without importing the bundle.
    await page.setContent(`<button class="btn" hidden>Cancel upload</button>
      <input aria-label="Reference"><a href="#arrival">Find arrival</a><div hidden="until-found" class="btn-group"><span id="arrival">Arrival</span></div>`)
    await page.addStyleTag({ content: compile(['theme.css', 'components/button.css']).css })
    const cancel = page.getByText('Cancel upload')
    assert.equal(await cancel.isVisible(), false)
    await page.keyboard.press('Tab')
    assert.equal(await page.getByRole('textbox').evaluate(field => field === document.activeElement), true)
    if (await page.evaluate(() => 'onbeforematch' in document.documentElement)) {
      await page.locator('a').click()
      await until(() => page.locator('.btn-group').getAttribute('hidden'), mark => mark === null, 'the fragment reveals the group')
    }
    await cancel.evaluate(button => { button.removeAttribute('hidden'); button.focus() })
    assert.equal(await cancel.evaluate(button => document.activeElement === button), true)
  } finally { await page.close() }
})

test(`${engine}: lists paint native ordinals and keep each nested list's markers`, async () => {
  const page = await browser.newPage()
  try {
    await page.setContent(`<ol class="bullets bullets-numbered" start="5">
      <li class="bullets-item" id="fifth">Prepare<ul class="bullets"><li class="bullets-item" id="plain">Read the brief</li></ul></li>
      <li class="bullets-item" id="ninth" value="9">Deliver</li></ol>
      <ul class="bullets bullets-check"><li class="bullets-item" id="checked">Included
        <ol class="bullets bullets-numbered" reversed><li class="bullets-item" id="second">Draft</li>
        <li class="bullets-item" id="first">Final</li></ol></li></ul>`)
    await page.addStyleTag({ content: await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8') })
    const mark = (id: string) => page.locator(id).evaluate(el => {
      const style = getComputedStyle(el, '::before')
      return { text: style.content, mask: style.maskImage }
    })
    assert.deepEqual(await mark('#plain'), { text: '""', mask: 'none' })
    assert.notEqual((await mark('#checked')).mask, 'none')
    assert.equal((await mark('#second')).mask, 'none')
    // Capture the list, including its outside markers, before making any change that might
    // recalculate counters. Compare its first paint with the literal expected ordinals.
    const lists = page.locator('body')
    const painted = await lists.screenshot()
    await page.addStyleTag({ content: `
      #fifth::marker { content: "5. " } #ninth::marker { content: "9. " }
      #second::marker { content: "2. " } #first::marker { content: "1. " }
    ` })
    assert.ok(painted.equals(await lists.screenshot()), 'the painted ordinals are 5, 9 and 2, 1')
  } finally { await page.close() }
})

test(`${engine}: step markers and connectors stay centered on the title above wrapped notes`, async () => {
  const page = await browser.newPage({ viewport: { width: 800, height: 640 } })
  try {
    await page.setContent(`<ol class="steps" style="width:640px">
      <li class="steps-item"><span class="steps-title">Collect</span></li>
      <li class="steps-item" aria-current="step"><span class="steps-body"><span class="steps-title">Review</span>
        <span class="steps-description">Review the audio recordings submitted by every participating station.</span></span></li>
      <li class="steps-item"><span class="steps-body"><span class="steps-title">Publish</span>
        <span class="steps-description">Publish a complete copy of the recordings and their credits to the shared research directory.</span></span></li>
    </ol>`)
    await page.addStyleTag({ content: await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8') })
    // Paint each pseudo-element a known color so we measure its actual position.
    await page.addStyleTag({ content: '.steps-item::before {background:red;color:transparent;box-shadow:none;mask:none} .steps-item:not(:last-child)::after {background:blue}' })
    const list = page.locator('.steps')
    for (const dir of ['ltr', 'rtl']) for (const size of [16, 24, 36]) {
      await list.evaluate((el, { dir, size }) => { el.dir = dir; el.style.setProperty('--steps-marker', size + 'px') }, { dir, size })
      const pixels = (await list.screenshot()).toString('base64')
      const offsets = await list.evaluate(async (el, pixels) => {
        const picture = new Image()
        picture.src = 'data:image/png;base64,' + pixels
        await picture.decode()
        const canvas = document.createElement('canvas')
        canvas.width = picture.width
        canvas.height = picture.height
        const context = canvas.getContext('2d')!
        context.drawImage(picture, 0, 0)
        const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
        const bounds = el.getBoundingClientRect()
        return Array.from(el.querySelectorAll('.steps-item'), (step, index) => {
          const box = step.getBoundingClientRect()
          const title = step.querySelector('.steps-title')!.getBoundingClientRect()
          const mid = title.top + title.height / 2 - bounds.top
          const rows = [new Set<number>(), new Set<number>()]
          for (let y = 0; y < canvas.height; y++) for (let x = Math.ceil(box.left - bounds.left); x < box.right - bounds.left; x++) {
            const at = (y * canvas.width + x) * 4
            if (data[at] > 190 && data[at + 1] < 90 && data[at + 2] < 90) rows[0].add(y)
            if (data[at + 2] > 190 && data[at] < 90 && data[at + 1] < 90) rows[1].add(y)
          }
          if (index === el.children.length - 1) rows.pop()
          return { titleWidth: title.width, distances: rows.map(ys => (Math.min(...ys) + Math.max(...ys) + 1) / 2 - mid) }
        })
      }, pixels)
      for (const step of offsets) {
        assert.ok(step.titleWidth > 27, 'the long last description leaves space for every preceding title')
        assert.ok(step.distances.every(value => Math.abs(value) <= 1), JSON.stringify({ dir, size, step }))
      }
    }
    await list.evaluate(el => {
      el.style.width = '320px'
      el.innerHTML = '<li class="steps-item"><span class="steps-title">One step with room for its whole title</span></li>'
    })
    assert.equal((await box(list.locator('li'))).width, 320, 'a solitary step can use the entire list')
  } finally { await page.close() }
})

test(`${engine}: scales and ticket stubs fit their container`, async () => {
  const css = await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8')
  for (const direction of ['ltr', 'rtl']) {
    const page = await browser.newPage()
    try {
      await page.setContent(`<main dir="${direction}" style="width:320px">
        <div class="scale" role="radiogroup" aria-label="Likelihood">
          ${Array.from({ length: 11 }, (_, i) => `<label class="scale-option"><input class="scale-input" name="answer" type="radio">${i}</label>`).join('')}
          <p class="scale-ends"><span>0 · Never</span><span>10 · Always</span></p>
        </div><article class="ticket ticket-row"><div class="ticket-body">Taipei to Tokyo</div>
        <div class="ticket-stub">BK20261124QXZ9345ASDF04267</div></article></main>`)
      await page.addStyleTag({ content: css })
      for (const width of [220, 240, 320, 347, 348, 349, 480]) {
        await page.locator('main').evaluate((el, width) => { el.style.width = `${width}px` }, width)
        const cells = await page.locator('.scale-option').evaluateAll(cells => cells.map(el => {
          const { width, top } = el.getBoundingClientRect()
          return { width, top }
        }))
        assert.equal(cells.filter(cell => cell.top === cells[0].top).length, width < 348 ? 6 : 11)
        assert.ok(cells.every(cell => Math.abs(cell.width - cells[0].width) < 1))
        const stub = await box(page.locator('.ticket-stub'))
        assert.ok(stub.width <= width * .58 + 1, `ticket stub occupies ${stub.width}px at ${width}px ${direction}`)
        assert.equal(await page.locator('main').evaluate(el => el.scrollWidth), width)
      }
    } finally { await page.close() }
  }
})

for (const framework of ['react', 'svelte', 'vue']) {
  test(`${engine}/${framework}: every component, in a browser`, async (t) => {
    const page = await browser.newPage({ viewport: { width: 900, height: 800 } })
    const problems: string[] = []
    page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) problems.push(`${message.type()}: ${message.text()}`) })
    page.on('pageerror', error => problems.push(`thrown: ${error.message}`))
    await page.goto(`${origin}?only=${framework}`)
    await page.waitForSelector(`[data-framework="${framework}"] [data-example="toast"]`)
    const anchored = await page.evaluate(() => CSS.supports('position-area: block-end'))
    const scopedAnchor = await page.evaluate(() => CSS.supports('anchor-scope: --combobox') && CSS.supports('min-inline-size: anchor-size(--combobox inline)'))

    const example = (name: string) => page.locator(`[data-framework="${framework}"] [data-example="${name}"]`)
    const said = (name: string, text: string) => until(() => example(name).locator('output').innerText(), value => value === text, `${name} said`)

    await t.test('a fragment link selects a searchable tab and keeps its panel and application value in step', async () => {
      const view = example('tabs')
      const billing = view.getByRole('tab', { name: 'Billing' })
      const id = (await billing.getAttribute('aria-controls'))!
      const panel = view.locator('[role="tabpanel"]').filter({ hasText: 'Billing settings' })
      const supported = await page.evaluate(() => 'onbeforematch' in document.documentElement)
      assert.equal(await panel.getAttribute('hidden'), supported ? 'until-found' : '')
      if (supported) {
        await page.evaluate(id => {
          const link = document.createElement('a')
          link.href = `#${encodeURIComponent(id)}`
          link.click()
        }, id)
      } else await billing.click()
      await said('tabs', 'onValueChange: "billing"')
      assert.equal(await billing.getAttribute('aria-selected'), 'true')
      assert.equal(await billing.getAttribute('tabindex'), '0')
      assert.equal(await panel.getAttribute('hidden'), null)
      assert.equal(await view.getByRole('tabpanel').count(), 1)
    })

    await t.test('a dialog is opened by the browser from its trigger, and says so', async () => {
      const dialog = example('dialog').locator('dialog')
      const trigger = example('dialog').locator('button[command="show-modal"]')
      await trigger.click()
      await until(() => dialog.evaluate((element: HTMLDialogElement) => element.open && element.matches(':modal')), Boolean, 'the dialog is open and modal')
      await said('dialog', 'onOpenChange: true')
      await dialog.getByRole('button', { name: 'Cancel' }).click()
      await until(() => dialog.evaluate((element: HTMLDialogElement) => element.open), value => !value, 'a button with command="close" closes it')
      await said('dialog', 'onOpenChange: false')
      await trigger.focus()
      await trigger.press('Enter')
      await page.keyboard.press('Escape')
      await until(() => dialog.evaluate((element: HTMLDialogElement) => element.open), value => !value, 'Escape closes it')
      assert.equal(await trigger.evaluate(element => element === document.activeElement), true, 'focus returns to the trigger')
    })

    await t.test('a popover opens against its trigger and is dismissed by a press outside', async () => {
      const popover = example('popover').locator('.popover')
      const trigger = example('popover').locator('button[popovertarget]')
      await trigger.click()
      await until(() => open(popover), Boolean, 'the popover is open')
      const gap = (await box(popover)).y - ((await box(trigger)).y + (await box(trigger)).height)
      if (anchored) assert.ok(gap > 2 && gap < 10, `it sits under its trigger, ${gap}px away`)
      else {
        const bounds = await box(popover)
        assert.ok(Math.abs(bounds.x + bounds.width / 2 - 450) < 2, 'without anchors the popover remains centered and usable')
      }
      await said('popover', 'onOpenChange: true')
      await page.mouse.click(880, 10)
      await until(() => open(popover), value => !value, 'a press outside dismisses it')
      await said('popover', 'onOpenChange: false')
    })

    // Safari's engine laid the page out without end once a closed coachmark still held its anchor's name.
    await t.test('a tour goes from step to step and leaves the page answering', async () => {
      const step = example('tour').locator('.coachmark:popover-open')
      await example('tour').getByRole('button', { name: 'Take the tour' }).click()
      await until(() => step.count(), count => count === 1, 'the tour opens its first step')
      for (const title of ['Filter the list', 'Share a deployment']) {
        await step.getByRole('button', { name: 'Next' }).click()
        await until(async () => await step.count() === 1 && step.locator('.coachmark-title').innerText(), shown => shown === title, 'Next opens the step after it')
      }
      await step.getByRole('button', { name: 'Done' }).click()
      await until(() => step.count(), count => count === 0, 'Done closes it')
    })

    await t.test('a controlled popover opens from its declarative trigger', async () => {
      const controlled = await browser.newPage({ viewport: { width: 900, height: 800 } })
      try {
        await controlled.goto(`${origin}?only=${framework}&open-popover`)
        const popover = controlled.locator('[data-example="popover"] .popover')
        const trigger = controlled.locator('[data-example="popover"] button[popovertarget]')
        await until(() => open(popover), Boolean, 'the owner opens the popover')
        const hasSource = await controlled.evaluate(() => {
          const node = document.createElement('div')
          node.popover = 'manual'
          document.body.append(node)
          let read = false
          node.showPopover({ get source() { read = true; return undefined } })
          node.remove()
          return read
        })
        if (anchored && hasSource) {
          await until(async () => {
            const anchor = await box(trigger)
            const panel = await box(popover)
            return panel.y - anchor.y - anchor.height
          }, gap => gap > 2 && gap < 10, 'it sits under its source')
        }
      } finally { await controlled.close() }
    })

    await t.test('a tooltip shows for the control that names it', async (t) => {
      const tooltip = example('tooltip').locator('.tooltip')
      const trigger = example('tooltip').locator('button[interestfor]')
      if (!await page.evaluate(() => 'interestForElement' in HTMLButtonElement.prototype)) {
        await trigger.hover()
        assert.equal(await open(tooltip), false, 'without interest invokers the optional hint stays closed')
        assert.equal(await trigger.innerText(), 'Deploy', 'the control keeps its visible accessible name')
        await trigger.focus()
        assert.equal(await trigger.evaluate(element => element === document.activeElement), true)
        return
      }
      await trigger.hover()
      await until(() => open(tooltip), Boolean, 'interest in the control shows the tooltip')
      const above = (await box(trigger)).y - ((await box(tooltip)).y + (await box(tooltip)).height)
      assert.ok(above > 0 && above < 16, `it sits above its control, ${above}px away`)
      await page.mouse.move(880, 10)
      await until(() => open(tooltip), value => !value, 'it leaves with the pointer')
    })

    await t.test('a menu opens from its trigger, takes focus and the keys, and gives focus back', async () => {
      const menu = example('menu').locator('.menu')
      const trigger = example('menu').locator('button[popovertarget].btn')
      await trigger.focus()
      await trigger.press('Enter')
      await until(() => open(menu), Boolean, 'the menu is open')
      await until(() => focused(page), value => value.startsWith('Rename'), 'focus is on the first item')
      await page.keyboard.press('ArrowDown')
      assert.equal(await focused(page), 'Duplicate')
      await page.keyboard.press('End')
      assert.equal(await focused(page), 'Delete')
      await page.keyboard.press('Escape')
      await until(() => open(menu), value => !value, 'Escape closes it')
      assert.equal(await trigger.evaluate(element => element === document.activeElement), true, 'focus returns to the trigger')
    })

    await t.test('a context menu opens at the pointer', async () => {
      const menu = example('context-menu').locator('.menu')
      const target = example('context-menu').locator('.sheet')
      await target.click({ button: 'right', position: { x: 40, y: 12 } })
      await until(() => open(menu), Boolean, 'a right click opens it')
      const at = (await box(target)).x + 40
      assert.ok(Math.abs((await box(menu)).x - at) < 4, 'its corner is where the pointer was')
      await page.keyboard.press('Escape')
      await until(() => open(menu), value => !value, 'Escape closes it')
    })

    await t.test('a combobox filters as it is typed in, under its field, and gives the value of what is chosen', async () => {
      const field = example('combobox').locator('[role="combobox"]')
      const list = example('combobox').locator('[role="listbox"]')
      assert.equal(await field.inputValue(), 'Singapore', 'the first value is in the field')
      await field.fill('')
      await field.pressSequentially('fra')
      await until(() => open(list), Boolean, 'typing opens the list')
      assert.deepEqual(await list.locator('[role="option"]:visible').allInnerTexts().then(texts => texts.map(text => text.split('\n')[0])), ['Frankfurt'])
      const group = example('combobox').locator('.input-group')
      // The list grows into place as it enters.
      if (scopedAnchor) await until(async () => (await box(list)).width - (await box(group)).width, difference => Math.abs(difference) < 2, 'the list is as wide as the field')
      else assert.ok((await box(list)).width > 0, 'without scoped anchors the list retains its own usable width')
      const gap = (await box(list)).y - ((await box(group)).y + (await box(group)).height)
      assert.ok(gap > 2 && gap < 10, `the list sits under the whole field, ${gap}px away`)
      await page.keyboard.press('Enter')
      assert.equal(await field.inputValue(), 'Frankfurt')
      await said('combobox', 'onValueChange: "fra"')
      await until(() => open(list), value => !value, 'choosing closes the list')
    })

    await t.test('a listbox is walked with the keys', async () => {
      await example('listbox').locator('[role="listbox"]').focus()
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('Enter')
      await said('listbox', 'onValueChange: "sin"')
      // With the chosen option out of view, a press must not scroll it back under the pointer: the click
      // would land on another option, or on none.
      const list = example('listbox').locator('[role="listbox"]')
      await list.evaluate((element: HTMLElement) => element.blur())
      const third = await box(list.locator('[role="option"]').nth(2))
      await page.evaluate(by => window.scrollBy(0, by), third.y - 2)
      await list.getByText('London').click()
      await said('listbox', 'onValueChange: "lhr"')
    })

    await t.test('a calendar chooses a day, turns its month and keeps focus on the day', async () => {
      const calendar = example('calendar')
      await calendar.locator('button[value="2026-11-20"]').click()
      await said('calendar', 'onValueChange: "2026-11-20"')
      await page.keyboard.press('PageDown')
      await until(() => calendar.locator('.calendar-title').innerText(), value => value === 'December 2026', 'PageDown shows the next month')
      await until(() => page.evaluate(() => (document.activeElement as HTMLButtonElement)?.value), value => value === '2026-12-20', 'focus is on the same day of it')
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('Enter')
      await said('calendar', 'onValueChange: "2026-12-21"')
      assert.equal(await calendar.locator('[aria-selected="true"]').count(), 1)
    })

    await t.test('a calendar\'s title jumps to the months and back with real keys, and focus goes with it', async () => {
      const calendar = example('calendar')
      const title = () => calendar.locator('.calendar-title').innerText()
      const focused = () => page.evaluate(() => (document.activeElement as HTMLButtonElement)?.value)
      await calendar.locator('.calendar-title-button').press('Enter')
      await until(title, value => value === '2026', 'the title shows the months of the year')
      await page.keyboard.press('Tab')
      // macOS can skip ordinary buttons in its tab order. The active grid cell
      // has an explicit tabindex in either configuration.
      const next = calendar.locator('.calendar-header button').last()
      if (await next.evaluate(button => button === document.activeElement)) await page.keyboard.press('Tab')
      await until(focused, value => value === '2026-12', 'Tab enters the months at the month shown')
      await page.keyboard.press('ArrowDown')
      await until(focused, value => value === '2027-03', 'ArrowDown goes three months on, into the next year')
      await page.keyboard.press('Enter')
      await until(title, value => value === 'March 2027', 'Enter on a month shows its days')
      await until(focused, value => value === '2027-03-21', 'with focus on the same day')
      await calendar.locator('.calendar-title-button').press('Enter')
      await calendar.locator('.calendar-title-button').press('Enter')
      await until(focused, value => value === '2027', 'in the years focus leaves the title for the grid')
      await page.keyboard.press('Escape')
      await until(title, value => value === 'March 2027', 'Escape goes back to the days')
      await until(focused, value => value === '2027-03-21')
    })

    await t.test('a one-time code fills slot by slot and says when it is complete', async () => {
      const slots = example('otp').locator('.otp-slot')
      assert.deepEqual(await slots.evaluateAll((all: HTMLInputElement[]) => all.map(slot => slot.value)), ['4', '8', '', '', '', ''])
      await slots.nth(2).click()
      await page.keyboard.type('7391')
      assert.deepEqual(await slots.evaluateAll((all: HTMLInputElement[]) => all.map(slot => slot.value)), ['4', '8', '7', '3', '9', '1'])
      await said('otp', 'onComplete: "487391"')
    })

    await t.test('a splitter is dragged and moved with the keys', async () => {
      const root = example('splitter').locator('.splitter')
      const handle = example('splitter').locator('.splitter-handle')
      const size = () => root.evaluate((element: HTMLElement) => parseFloat(element.style.getPropertyValue('--splitter-size')))
      assert.equal(await size(), 36)
      await root.scrollIntoViewIfNeeded()
      const at = await box(handle)
      await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2)
      await page.mouse.down()
      await page.mouse.move(at.x + at.width / 2 + 90, at.y + at.height / 2, { steps: 5 })
      await page.mouse.up()
      const dragged = await until(size, value => value > 40, 'a drag makes the first pane larger')
      await said('splitter', `onValueCommit: ${dragged}`)
      const pane = (await box(root.locator('.splitter-pane').first())).width / (await box(root)).width * 100
      assert.ok(Math.abs(pane - dragged) < 2, `the first pane is ${Math.round(pane)}% wide, as the size says`)
      await handle.focus()
      await page.keyboard.press('End')
      assert.equal(await size(), 80, 'End moves it to its greatest size')
    })

    await t.test('a stepper steps its number', async () => {
      await example('stepper').getByRole('button', { name: 'More seats' }).click()
      assert.equal(await example('stepper').locator('input').inputValue(), '5')
      await said('stepper', 'onValueChange: 5')
    })

    await t.test('a comparison moves with its range input', async () => {
      await example('compare').locator('.compare-range').focus()
      await page.keyboard.press('ArrowRight')
      await said('compare', 'onValueChange: 51')
    })

    await t.test('a view fits its content, goes nearer about the pointer and is dragged', async () => {
      const root = example('pan-zoom')
      const content = root.locator('.pan-zoom-content')
      await root.scrollIntoViewIfNeeded()
      const view = await box(root.locator('.pan-zoom-view'))
      const whole = await box(content)
      assert.ok(whole.width < view.width && whole.height < view.height, 'the content starts whole')
      const at = { x: whole.x + whole.width * .25, y: whole.y + whole.height * .25 }
      await page.mouse.move(at.x, at.y)
      await page.keyboard.down('Control')
      for (let count = 0; count < 8; count++) await page.mouse.wheel(0, -20)
      await page.keyboard.up('Control')
      const near = await until(() => box(content), size => size.width > whole.width * 4, 'the wheel goes nearer')
      assert.ok(Math.abs((at.x - near.x) / near.width - .25) < .01 && Math.abs((at.y - near.y) / near.height - .25) < .01, 'what was under the pointer is under it')
      await page.mouse.down()
      await page.mouse.move(at.x - 40, at.y - 24, { steps: 4 })
      await page.mouse.up()
      const moved = await box(content)
      assert.deepEqual([Math.round(moved.x - near.x), Math.round(moved.y - near.y)], [-40, -24], 'the content goes with the pointer')
      // A zoom is told once it has come to rest, so a view made whole before that has nothing to tell.
      await until(() => root.locator('output').innerText(), text => /^onValueChange: [\d.]+$/.test(text), 'the wheel tells its zoom')
      await root.getByRole('button', { name: 'Show it whole' }).click()
      await said('pan-zoom', 'onValueChange: null')
    })

    await t.test('a tree selects a row and folds with the keys', async () => {
      const tree = example('tree')
      await tree.getByText('README.md').click()
      await said('tree', 'onValueChange: "README.md"')
      await page.keyboard.press('ArrowUp')
      assert.equal(await focused(page), 'themes')
      await page.keyboard.press('ArrowRight')
      assert.equal(await tree.getByRole('treeitem', { name: 'themes', exact: true }).getAttribute('aria-expanded'), 'true')
    })

    await t.test('a wheel turns to the next option and gives its value once it rests', async () => {
      const column = example('wheel').locator('.wheel-column').first()
      assert.ok(await column.evaluate(element => element.scrollTop) > 0, 'the first value is under the mark')
      const geometry = () => example('wheel').locator('.wheel-column').evaluateAll(columns => columns.map(column => ({
        top: column.scrollTop,
        height: column.clientHeight,
        scrollHeight: column.scrollHeight,
        padding: getComputedStyle(column).paddingBlock,
        options: [...column.querySelectorAll<HTMLElement>('.wheel-option')].map(option => ({
          value: option.dataset.value ?? option.textContent,
          selected: option.getAttribute('aria-selected'),
          offset: option.offsetTop,
          height: option.offsetHeight,
          center: option.getBoundingClientRect().top + option.getBoundingClientRect().height / 2 - column.getBoundingClientRect().top,
        })),
      })))
      const before = await geometry()
      await column.focus()
      await page.keyboard.press('ArrowDown')
      try {
        await said('wheel', 'onValueChange: ["11","30","pm"]')
        for (const [index, bounds] of [['08', '12'], ['00', '45'], ['am', 'pm']].entries()) {
          const current = example('wheel').locator('.wheel-column').nth(index)
          await current.focus()
          for (const [key, wanted] of [['Home', bounds[0]], ['End', bounds[1]]]) {
            await current.press(key)
            await until(() => current.locator('[aria-selected="true"]').getAttribute('data-value'), value => value === wanted, `${key} selects ${wanted}`)
            await until(async () => {
              const state = (await geometry())[index]
              const selected = state.options.find(option => option.selected === 'true')!
              return selected.center - state.height / 2
            }, distance => Math.abs(distance) < 1, `${key} centers ${wanted} under the mark`)
          }
        }
      } catch (error) {
        assert.fail(`${error}\nWheel geometry: ${JSON.stringify({ before, after: await geometry() })}`)
      }
    })

    await t.test('an avatar whose photo fails shows its initials, never a broken image', async () => {
      const avatar = example('avatar')
      await until(() => avatar.locator('.avatar-image').evaluate((image: HTMLImageElement) => image.hidden), Boolean, 'the failed photo is hidden')
      assert.equal(await avatar.locator('.avatar-fallback').isVisible(), true)
      assert.equal(await avatar.locator('.avatar').getAttribute('aria-label'), 'Alan Turing')
    })

    await t.test('a carousel scrolls a slide into view from its buttons and names the slide a scroll rests on', async () => {
      const view = example('carousel')
      const track = view.locator('.carousel')
      const current = () => view.locator('.carousel-dot[aria-current="true"]').getAttribute('aria-controls')
      const slides = await view.locator('.carousel-slide').evaluateAll((all: HTMLElement[]) => all.map(slide => slide.id))
      await view.scrollIntoViewIfNeeded()
      await view.locator('.carousel-next').click()
      await said('carousel', 'onValueChange: "borealis"')
      await until(current, value => value === slides[1], 'the second dot is current')
      await until(() => track.evaluate((element: HTMLElement) => element.scrollLeft), value => value > 0, 'the track has scrolled')
      await track.evaluate((element: HTMLElement) => element.scrollTo({ left: element.scrollWidth, behavior: 'instant' }))
      await said('carousel', 'onValueChange: "cirrus"')
      assert.equal(await view.locator('.carousel-next').isDisabled(), true, 'at the end next has nowhere to go')
    })

    await t.test('a schedule lists a day past its lanes in a popover, and moves by the month', async () => {
      const view = example('schedule')
      await view.scrollIntoViewIfNeeded()
      const more = view.locator('.schedule-more')
      assert.equal(await more.innerText(), '+1 more')
      await more.click()
      const list = view.locator('.popover:popover-open')
      await until(() => list.count(), value => value === 1, 'the day\'s list is open')
      assert.equal(await list.locator('.schedule-event').count(), 4)
      await page.keyboard.press('Escape')
      await view.locator('.schedule-view-next').click()
      await said('schedule', 'onValueChange: {"date":"2026-12-13","view":"month"}')
      assert.equal(await view.locator('.schedule-view-title').innerText(), 'December 2026')
    })

    await t.test('a chart shows the readout of the point under the pointer, and its legend hides a series', async () => {
      const view = example('chart')
      // The pointer is left where the test before let it go, and a scroll can bring the chart under it.
      await page.mouse.move(0, 0)
      await view.scrollIntoViewIfNeeded()
      const readout = view.locator('.chart-tip')
      assert.equal(await readout.isVisible(), false, 'the readout waits for a point')
      await view.locator('.chart-point').nth(1).hover()
      await until(() => readout.isVisible(), Boolean, 'the readout shows for the point under the pointer')
      assert.equal(await readout.locator('.chart-tip-title').innerText(), 'Tue')
      assert.deepEqual(await readout.locator('.chart-tip-row').evaluateAll(rows => rows.map(row => `${row.querySelector('.chart-tip-name')?.textContent} ${row.querySelector('.chart-tip-value')?.textContent}`)), ['Production 58', 'Preview 31', 'Staging 9'])
      const plot = await box(view.locator('.chart-plot'))
      const tip = await box(readout)
      assert.ok(tip.x + tip.width > plot.x && tip.x < plot.x + plot.width && tip.y + tip.height > plot.y && tip.y < plot.y + plot.height, 'it stands by its point, over the plot')
      await view.locator('.chart-key', { hasText: 'Preview' }).click()
      await said('chart', 'onValueChange: ["Preview"]')
      await until(() => view.locator('.chart-line').count(), value => value === 2, 'the series leaves the plot')
      assert.equal(await view.getByRole('checkbox', { name: 'Preview' }).isChecked(), false)
      await until(() => readout.isVisible(), value => !value, 'the readout goes when the pointer leaves the plot')
    })

    await t.test('a gradient\'s stop is dragged along its bar and moved with the keys', async () => {
      const editor = example('gradient')
      await editor.scrollIntoViewIfNeeded()
      const stop = editor.locator('.gradient-stop[data-id="dawn"]')
      const bar = await box(editor.locator('.gradient-bar'))
      const at = await box(stop)
      await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2)
      await page.mouse.down()
      await page.mouse.move(bar.x + bar.width * .4, at.y + at.height / 2, { steps: 6 })
      await page.mouse.up()
      const moved = await until(() => stop.getAttribute('aria-valuenow'), value => Number(value) > 30 && Number(value) < 50, 'the stop follows the pointer')
      await stop.focus()
      await page.keyboard.press('ArrowRight')
      assert.equal(Number(await stop.getAttribute('aria-valuenow')), Number(moved) + 1)
      await until(() => editor.locator('output').innerText(), value => value.includes(`"offset":${Number(moved) + 1}`), 'the value comes out')
      assert.match(await editor.locator('.gradient-css').innerText(), new RegExp(`#ff6a00 ${Number(moved) + 1}%`))
    })

    await t.test('tabs switch their panels', async () => {
      const tabs = example('tabs')
      await tabs.getByRole('tab', { name: 'Billing' }).click()
      await said('tabs', 'onValueChange: "billing"')
      assert.deepEqual(await tabs.locator('[role="tabpanel"]:visible').allInnerTexts(), ['Billing settings'])
      await page.keyboard.press('ArrowLeft')
      await said('tabs', 'onValueChange: "profile"')
    })

    await t.test('a field joins its label to its control', async () => {
      await example('field').getByText('Work email').click()
      assert.equal(await example('field').locator('.input').evaluate(element => element === document.activeElement), true)
    })

    await t.test('a command palette opens with its shortcut, filters and runs a command', async () => {
      const dialog = example('command').locator('dialog')
      await page.keyboard.press('Control+k')
      await until(() => dialog.evaluate((element: HTMLDialogElement) => element.open), Boolean, 'the shortcut opens it')
      await said('command', 'onOpenChange: true')
      await page.keyboard.type('depl')
      assert.equal(await dialog.locator('[role="option"]:visible').count(), 1)
      await page.keyboard.press('Enter')
      await until(() => dialog.evaluate((element: HTMLDialogElement) => element.open), value => !value, 'running a command closes it')
      await said('command', 'onOpenChange: false')
    })

    await t.test('a toast is shown, leaves when it is dismissed, and leaves by itself when its time is up', async () => {
      const toasts = page.locator(`[data-framework="${framework}"] dialog.toast`)
      await example('toast').getByRole('button', { name: 'Show toasts' }).click()
      await until(() => toasts.count(), count => count === 2, 'two toasts are shown')
      assert.ok((await box(toasts.first())).height > 20, 'in the region, with a size')
      await toasts.nth(1).getByRole('button', { name: 'Dismiss' }).click()
      // A toast under the pointer waits: its clock stops while it is hovered.
      await page.mouse.move(10, 10)
      await until(() => toasts.count(), count => count === 1, 'a dismissed toast is removed once it has left')
      await until(() => toasts.count(), count => count === 0, 'a timed toast is removed when its time is up', 6000)
    })

    await t.test('a toast is updated in place, settles a promise, and holds while its action has focus', async () => {
      const toasts = page.locator(`[data-framework="${framework}"] dialog.toast`)
      // The same module the playground mounted, so the same queue.
      const call = (script: string) => page.evaluate(`import('/mount-${framework === 'react' ? 'react.tsx' : `${framework}.ts`}').then(({ toast }) => { ${script} })`)

      // An update starts the clock again: a toast updated near its end gets its whole time for the new words.
      await call(`window.updated = toast({ description: 'Uploading…', duration: 1200 })`)
      await until(() => toasts.count(), count => count === 1, 'the toast is shown')
      await toasts.first().evaluate(element => { (element as any).marked = true })
      await page.waitForTimeout(800)
      await page.evaluate(() => (window as any).updated.update({ description: 'Uploaded.', status: 'success', duration: 1200 }))
      await page.waitForTimeout(800)
      assert.equal(await toasts.count(), 1, 'still there after its first time ran out')
      assert.equal(await toasts.first().evaluate(element => (element as any).marked), true, 'the same element')
      // What the toast says is its body: the dismiss button beside it is an icon, which WebKit's innerText counts as a block of line breaks.
      assert.equal(await toasts.first().locator('.toast-body').innerText(), 'Uploaded.')
      await until(() => toasts.count(), count => count === 0, 'it leaves when the new time is up')

      // A promise: pending with a turning spinner and no clock, then the same toast says how it ended.
      await call(`window.finish = null; window.settled = toast.promise(new Promise(resolve => { window.finish = resolve }), { loading: 'Deploying…', success: value => ({ description: value + ' is live.', duration: 800 }), error: 'Failed.' })`)
      await until(() => toasts.count(), count => count === 1, 'a pending toast is shown')
      const pending = toasts.first()
      assert.equal(await pending.getAttribute('aria-busy'), 'true')
      assert.deepEqual(await pending.evaluate(element => element.getAnimations({ subtree: true }).flatMap(animation => 'animationName' in animation ? [animation.animationName] : [])), ['spinner-rotate'], 'the spinner turns and no clock runs')
      await page.waitForTimeout(700)
      await page.evaluate(() => (window as any).finish('atlas.dev'))
      await until(() => pending.getAttribute('aria-busy'), value => value === null, 'it settles')
      assert.equal(await pending.locator('.toast-body').innerText(), 'atlas.dev is live.')
      assert.match((await pending.getAttribute('class'))!, /toast-success/)
      await until(() => toasts.count(), count => count === 0, 'and leaves when its time is up')

      // The action is a real button: with focus on it the clock waits, and Enter runs it and dismisses the toast.
      await call(`window.undone = 0; toast({ title: 'Project archived', duration: 600, action: { label: 'Undo', onClick: () => { window.undone++ } } })`)
      await until(() => toasts.count(), count => count === 1, 'the toast with an action is shown')
      await page.mouse.move(10, 10)
      await toasts.first().getByRole('button', { name: 'Undo' }).focus()
      await page.waitForTimeout(1000)
      assert.equal(await toasts.count(), 1, 'it waits while its action holds focus')
      await page.keyboard.press('Enter')
      await until(() => toasts.count(), count => count === 0, 'the action dismisses it')
      assert.equal(await page.evaluate(() => (window as any).undone), 1, 'the action ran once')
    })

    await t.test('a toast shown over a modal dialog hands Escape on to the dialog', async () => {
      const toasts = page.locator(`[data-framework="${framework}"] dialog.toast`)
      const call = (script: string) => page.evaluate(`import('/mount-${framework === 'react' ? 'react.tsx' : `${framework}.ts`}').then(({ toast }) => { ${script} })`)
      const dialog = example('dialog').locator('dialog')
      // A real press opens the dialog, so its close request is a group of its own, and the toast comes after it
      // with no press: the order in which the browser gives the next request to the toast, where it would end.
      await example('dialog').locator('button[command="show-modal"]').click()
      await until(() => dialog.evaluate((element: HTMLDialogElement) => element.open && element.matches(':modal')), Boolean, 'the dialog is open and modal')
      await page.waitForTimeout(300)
      await call(`toast({ description: 'Saved.', duration: 1500 })`)
      await until(() => toasts.count(), count => count === 1, 'the toast is shown while the dialog is open')
      assert.equal(await toasts.first().evaluate((element: HTMLDialogElement) => element.open), true)
      await page.keyboard.press('Escape')
      await until(() => dialog.evaluate((element: HTMLDialogElement) => element.open), value => !value, 'one Escape closes the dialog under the toast')
      // Whether the toast stays is the browser's to say. Either way it leaves by itself before the next test: with
      // the request, or when its time is up, which the pointer over it would hold.
      await page.mouse.move(10, 10)
      await until(() => toasts.count(), count => count === 0, 'the toast has left', 6000)
    })

    await t.test('a kanban card is dragged across columns, moved with the keys and with the mover, and a drag near an end scrolls the board', async () => {
      const root = example('kanban').locator('.kanban')
      const sheet = root.locator('.kanban-preview')
      const item = (value: string) => root.locator(`.kanban-item[data-value="${value}"]`)
      const handle = (value: string) => item(value).locator('.kanban-handle')
      const board = () => root.locator('.kanban-column').evaluateAll(columns => columns.map(column => [...column.querySelectorAll('.kanban-item')].map(each => each.getAttribute('data-value')).join(',')))
      const marks = () => root.locator('.kanban-item-target, .kanban-items-target').count()
      const pressed = () => root.locator('.kanban-handle[aria-pressed="true"]').count()
      const active = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label'))
      const middle = async (locator: Locator) => {
        const at = await box(locator)
        return { x: at.x + at.width / 2, y: at.y + at.height / 2 }
      }
      // A view transition holds the board under its pictures until it is over: its animations end, and the
      // browser takes the pictures away in a later frame. A press before then reaches the pictures, not a handle.
      const glided = async () => {
        await page.waitForFunction(() => {
          if (document.getAnimations().some(animation => (animation.effect as KeyframeEffect | null)?.pseudoElement?.startsWith('::view-transition'))) return false
          try { return !document.querySelector(':active-view-transition') } catch { return true }
        })
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      }
      await root.scrollIntoViewIfNeeded()
      assert.deepEqual(await board(), ['brief,copy', 'site', '', 'name'])
      assert.equal(await root.evaluate(element => element.scrollWidth > element.clientWidth), true, 'four columns are wider than the board, which scrolls across')
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, 'and the page does not')
      assert.equal(await root.locator('.kanban-column[data-value="review"] .kanban-empty').isVisible(), true, 'an empty column says so')

      // The pointer: nothing moves until the release; the sheet follows in the top layer.
      const from = await middle(handle('brief'))
      const site = await box(item('site'))
      await page.mouse.move(from.x, from.y)
      await page.mouse.down()
      await page.mouse.move(from.x + 2, from.y + 1)
      assert.equal(await pressed(), 0, 'a few pixels is still a press')
      await page.mouse.move(site.x + 40, site.y + site.height + 12, { steps: 8 })
      assert.equal(await pressed(), 1)
      await until(() => open(sheet), Boolean, 'the carried sheet is shown')
      assert.equal(await sheet.innerText(), 'Brief')
      const carried = await box(sheet)
      assert.ok(Math.abs(carried.width - site.width) < 1, 'the sheet is as wide as the item')
      assert.ok(carried.x < site.x + 40 && carried.x + carried.width > site.x + 40, 'and stands under the pointer')
      assert.equal(await root.locator('.kanban-column[data-value="doing"] .kanban-items-target').count(), 1, 'the end of the column under the pointer is marked')
      assert.deepEqual(await board(), ['brief,copy', 'site', '', 'name'], 'and no node has moved')
      // The board answers the pointer in its next frame, so what a move shows is waited for, not read at once.
      await until(() => item('brief').evaluate(element => Number(getComputedStyle(element).opacity)), value => value < 1, 'the carried item fades in its place')
      await page.mouse.up()
      await until(board, value => value[1] === 'site,brief', 'the release moves it')
      assert.deepEqual(await board(), ['copy', 'site,brief', '', 'name'])
      await until(() => example('kanban').locator('output').innerText(), value => value.startsWith('onValueChange: [{"value":"todo","items":["copy"]},{"value":"doing","items":["site","brief"]}'), 'the arrangement comes out')
      await until(() => open(sheet), value => !value, 'the sheet leaves')
      await until(pressed, value => value === 0, 'and the handle lets go')
      assert.equal(await marks(), 0)
      assert.equal(await active(), 'Drag Brief', 'focus is on the handle of the item that moved')

      // Escape during a drag leaves the board as it was. The handle lets go on the release, while the item still glides
      // to its place, and the board takes no press until it is there.
      await glided()
      const again = await middle(handle('brief'))
      await page.mouse.move(again.x, again.y)
      await page.mouse.down()
      await page.mouse.move(again.x - 300, again.y + 10, { steps: 6 })
      await until(marks, value => value > 0, 'the place under the pointer is marked')
      await page.keyboard.press('Escape')
      await page.mouse.up()
      await until(pressed, value => value === 0, 'Escape ends the drag')
      assert.deepEqual(await board(), ['copy', 'site,brief', '', 'name'])
      assert.equal(await marks(), 0)

      // The keys: a place is chosen, then committed; Tab commits and goes on.
      await handle('brief').focus()
      await page.keyboard.press('Enter')
      assert.equal(await pressed(), 1)
      await page.keyboard.press('ArrowLeft')
      await page.keyboard.press('Home')
      assert.deepEqual(await board(), ['copy', 'site,brief', '', 'name'], 'choosing a place moves nothing')
      await page.keyboard.press('Space')
      await until(board, value => value[0] === 'brief,copy', 'Space commits the place')
      await until(active, value => value === 'Drag Brief', 'and the handle has focus again')
      await page.keyboard.press('Enter')
      await page.keyboard.press('End')
      await page.keyboard.press('Tab')
      await until(board, value => value[0] === 'copy,brief', 'Tab commits too')
      await until(pressed, value => value === 0)
      assert.notEqual(await active(), 'Drag Brief', 'and leaves the handle as Tab does')

      // The mover, opened and closed by the browser.
      const mover = root.locator('.kanban-mover')
      const popover = root.locator('.popover')
      await item('name').getByRole('button', { name: 'Move Name' }).click()
      await until(() => open(popover), Boolean, 'the move button opens the popover')
      assert.equal(await mover.locator('[name="column"]').inputValue(), 'done')
      await mover.locator('[name="column"]').selectOption('review')
      assert.deepEqual(await mover.locator('[name="position"] option').allInnerTexts(), ['1'])
      await mover.getByRole('button', { name: 'Move', exact: true }).click()
      await until(board, value => value[2] === 'name', 'submitting it moves the item into the empty column')
      await until(() => open(popover), value => !value, 'and closes the popover')
      await until(active, value => value === 'Drag Name', 'focus goes to the handle')
      assert.equal(await root.locator('.kanban-column[data-value="done"] .kanban-empty').isVisible(), true, 'the column it left is empty now')

      // Near the end of the board the drag scrolls it, and the place under the still pointer follows.
      // The popover's button may have scrolled the page: bring the whole board back into the window first.
      await root.evaluate((element) => { element.scrollLeft = 0; element.scrollIntoView({ block: 'center', behavior: 'instant' }) })
      // Its list may have scrolled to show the item the keys moved under it.
      await handle('copy').evaluate(element => element.closest('.kanban-items')!.scrollTo(0, 0))
      // The board takes no press while the items of the last move glide to their places: the glide is quick, and over first.
      await glided()
      const grip = await middle(handle('copy'))
      const edge = await box(root)
      await page.mouse.move(grip.x, grip.y)
      await page.mouse.down()
      await page.mouse.move(edge.x + edge.width - 8, grip.y + 30, { steps: 10 })
      await until(() => root.evaluate(element => element.scrollLeft), value => value > 60, 'the board scrolls across under the held pointer')
      await until(() => root.locator('.kanban-column[data-value="done"] .kanban-items-target').count(), value => value === 1, 'until the last column is the place')
      await page.mouse.up()
      await until(board, value => value[3] === 'copy', 'and the release lands there')
      await until(pressed, value => value === 0)
      const scrolled = await root.evaluate(element => element.scrollLeft)
      await page.waitForTimeout(120)
      assert.equal(await root.evaluate(element => element.scrollLeft), scrolled, 'nothing scrolls once the drag is over')
    })

    await t.test('the application invoker fallback opens and closes the native dialog', async () => {
      await page.goto(`${origin}?only=${framework}&invokers=fallback`)
      const dialog = example('dialog').locator('dialog')
      await example('dialog').getByRole('button', { name: 'Delete project', exact: true }).click()
      await until(() => dialog.evaluate((element: HTMLDialogElement) => element.open && element.matches(':modal')), Boolean, 'the application handler opens a modal')
      await said('dialog', 'onOpenChange: true')
      await dialog.getByRole('button', { name: 'Cancel' }).click()
      await until(() => dialog.evaluate((element: HTMLDialogElement) => element.open), value => !value, 'the application handler closes it')
      await said('dialog', 'onOpenChange: false')
    })

    await page.close()
    assert.deepEqual(problems, [], 'the page complained')
  })
}


test(`${engine}: a kanban card is dragged by touch from its handle, the only part that refuses to scroll`, async (t) => {
  if (engine !== 'chromium') return t.skip('touch is sent through the Chromium protocol')
  const context = await browser.newContext({ viewport: { width: 390, height: 760 }, hasTouch: true })
  const page = await context.newPage()
  const problems: string[] = []
  page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) problems.push(`${message.type()}: ${message.text()}`) })
  page.on('pageerror', error => problems.push(`thrown: ${error.message}`))
  try {
    await page.goto(`${origin}?only=react`)
    const root = page.locator('[data-example="kanban"] .kanban')
    await root.waitFor()
    // The playground is a desktop page: give the board the room a phone would.
    // And less height than its first column needs, so that column's list has somewhere to scroll: the list once
    // scrolled here only because the line of a place made it 2px longer.
    await root.evaluate((element: HTMLElement) => { element.style.width = '340px'; element.style.height = '8rem' })
    await root.evaluate(element => element.scrollIntoView({ block: 'center', inline: 'start', behavior: 'instant' }))
    const session = await context.newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number, y: number, id?: number }[]) => session.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(point => ({ x: Math.round(point.x), y: Math.round(point.y), id: point.id ?? 1 })) })
    const board = () => root.locator('.kanban-column').evaluateAll(columns => columns.map(column => [...column.querySelectorAll('.kanban-item')].map(each => each.getAttribute('data-value')).join(',')))
    const pressed = () => root.locator('.kanban-handle[aria-pressed="true"]').count()
    const column = await box(root.locator('.kanban-column').first())
    assert.ok(column.width >= 240 && column.width <= 340 - 32, `a column keeps a working width on a phone and leaves a peek of the next: ${column.width}px`)
    assert.equal(await root.evaluate(element => element.scrollWidth > element.clientWidth), true, 'the board scrolls across inside the room it is given')
    const handle = root.locator('.kanban-item[data-value="brief"] .kanban-handle')
    const target = await handle.evaluate((element) => {
      const reach = getComputedStyle(element, '::after')
      const move = element.parentElement!.querySelector('.kanban-move')
      const gap = move ? element.getBoundingClientRect().left - move.getBoundingClientRect().right : 0
      return { height: parseFloat(reach.height), width: parseFloat(reach.width), overlap: move ? -parseFloat(reach.left) - parseFloat(getComputedStyle(move, '::after').right) - gap : 0 }
    })
    assert.ok(target.height >= 44, `the grip's target is 44px tall on a touch screen: ${target.height}px`)
    assert.ok(target.width >= 34, `and reaches past the grip on its free side: ${target.width}px`)
    assert.ok(target.overlap <= 0, `the grip's target and the move button's do not lie over each other: ${target.overlap}px`)
    assert.equal(await handle.evaluate(element => getComputedStyle(element).touchAction), 'none')
    assert.notEqual(await root.locator('.kanban-item[data-value="brief"]').evaluate(element => getComputedStyle(element).touchAction), 'none', 'only the grip refuses to scroll')

    // A touch that starts on the grip carries the item; a second finger changes nothing.
    const grip = await box(handle)
    const from = { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 }
    // The column is taller than the board: held near its foot, the finger scrolls the list until its end is the place.
    const list = root.locator('.kanban-column[data-value="todo"] .kanban-items')
    assert.ok(await list.evaluate(element => element.scrollHeight > element.clientHeight), 'the list has somewhere to scroll before anything is carried')
    const foot = (await box(root)).y + (await box(root)).height - 12
    await touch('touchStart', [from])
    for (let step = 1; step <= 6; step++) await touch('touchMove', [{ x: from.x + step * 2, y: from.y + step * (foot - from.y) / 6 }])
    await until(pressed, value => value === 1, 'the grip picks the item up')
    assert.equal(await root.evaluate(element => element.scrollLeft), 0, 'and the board does not scroll under it')
    await until(() => list.evaluate(element => element.scrollTop), value => value > 0, 'near the foot of the list, it scrolls')
    await until(() => root.locator('.kanban-column[data-value="todo"] .kanban-items-target').count(), value => value === 1, 'until the end of the column is the place')
    const held = { x: from.x + 12, y: foot }
    await touch('touchStart', [held, { x: 300, y: 500, id: 2 }])
    await touch('touchMove', [held, { x: 320, y: 420, id: 2 }])
    assert.equal(await pressed(), 1, 'a second finger does not end the drag')
    assert.equal(await root.locator('.kanban-column[data-value="todo"] .kanban-items-target').count(), 1, 'or move the place')
    // The second finger rests before it lifts, as a hand's does. Lifted while moving, it leaves a fling, and on
    // Linux the next tap only stops the fling and makes no click.
    await page.waitForTimeout(250)
    await touch('touchMove', [held, { x: 320, y: 420, id: 2 }])
    await touch('touchMove', [held])
    assert.equal(await pressed(), 1, 'nor does lifting it')
    await touch('touchEnd', [])
    await until(board, value => value[0] === 'copy,brief', 'lifting the finger moves it')
    await until(pressed, value => value === 0)

    // The button beside the grip does the same without a drag.
    await root.locator('.kanban-item[data-value="brief"]').getByRole('button', { name: 'Move Brief' }).tap()
    const mover = root.locator('.kanban-mover')
    await until(() => root.locator('.popover').evaluate(element => element.matches(':popover-open')), Boolean, 'a tap opens the mover')
    await mover.locator('[name="column"]').selectOption('review')
    await mover.getByRole('button', { name: 'Move', exact: true }).tap()
    await until(board, value => value[2] === 'brief', 'and the item is moved without a drag')
    assert.deepEqual(problems, [], 'the page complained')
  } finally { await context.close() }
})

test(`${engine}: a kanban keeps its marks in forced colors and holds still with reduced motion`, async () => {
  const context = await browser.newContext({ viewport: { width: 900, height: 700 }, forcedColors: 'active', reducedMotion: 'reduce' })
  const page = await context.newPage()
  try {
    await page.goto(`${origin}?only=vue`)
    const root = page.locator('[data-example="kanban"] .kanban')
    await root.waitFor()
    await root.scrollIntoViewIfNeeded()
    const pressed = () => root.locator('.kanban-handle[aria-pressed="true"]').count()
    const outline = (locator: Locator) => locator.evaluate(element => getComputedStyle(element).outlineStyle)
    assert.equal(await outline(root.locator('.kanban-column').first()), 'solid', 'a column is outlined where its tone is gone')
    const handle = root.locator('.kanban-item[data-value="brief"] .kanban-handle')
    await handle.focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    const well = root.locator('.kanban-column[data-value="review"] .kanban-empty')
    assert.equal(await outline(well), 'solid', 'the empty column that is the place is outlined')
    await page.keyboard.press('ArrowLeft')
    const line = await root.locator('.kanban-item-target').evaluate(element => [element.getAttribute('data-value'), getComputedStyle(element, '::before').height])
    assert.deepEqual(line, ['site', '2px'], 'the line of a place is drawn over the item it is before')
    await page.keyboard.press('Escape')
    assert.equal(await pressed(), 0)

    // With reduced motion nothing glides: the release ends everything at once.
    const at = await box(handle)
    const site = await box(root.locator('.kanban-item[data-value="site"]'))
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2)
    await page.mouse.down()
    await page.mouse.move(site.x + 30, site.y + site.height + 10, { steps: 6 })
    assert.equal(await root.locator('.kanban-preview').evaluate(element => element.matches(':popover-open')), true)
    assert.equal(await outline(root.locator('.kanban-preview')), 'solid', 'the carried sheet is outlined')
    await page.mouse.up()
    await until(() => root.locator('.kanban-column[data-value="doing"] .kanban-item').count(), value => value === 2, 'the item is moved')
    assert.equal(await root.locator('.kanban-preview').evaluate(element => element.matches(':popover-open')), false, 'the sheet has left')
    await until(pressed, value => value === 0, 'and the handle lets go at once')
  } finally { await context.close() }
})

test(`${engine}: a kanban's release leaves one picture of the item: the sheet leaves where it is, and the item moves`, async () => {
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } })
  try {
    await page.goto(`${origin}?only=svelte`)
    const root = page.locator('[data-example="kanban"] .kanban')
    await root.waitFor()
    await root.scrollIntoViewIfNeeded()
    const item = root.locator('.kanban-item[data-value="brief"]')
    const sheet = root.locator('.kanban-preview')
    const at = await box(item.locator('.kanban-handle'))
    const site = await box(root.locator('.kanban-item[data-value="site"]'))
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2)
    await page.mouse.down()
    await page.mouse.move(site.x + 30, site.y + site.height + 10, { steps: 6 })
    assert.equal(await sheet.evaluate(element => element.matches(':popover-open')), true)
    const held = await sheet.evaluate(element => getComputedStyle(element).translate)
    // Every frame after the release: where the sheet is, whether it is still shown, and how the item is drawn.
    // A string, not a function: the compiler would wrap a named helper in one the page does not have.
    await page.evaluate(`(() => {
      const frames = (window.recorded = [])
      const sheet = document.querySelector('[data-example="kanban"] .kanban-preview')
      const record = () => {
        const item = document.querySelector('[data-example="kanban"] .kanban-item[data-value="brief"]')
        frames.push({ open: sheet.matches(':popover-open'), translate: getComputedStyle(sheet).translate, pressed: item?.querySelector('.kanban-handle')?.getAttribute('aria-pressed') ?? null })
        if (frames.length < 30) requestAnimationFrame(record)
      }
      document.addEventListener('pointerup', () => requestAnimationFrame(record), { once: true, capture: true })
    })()`)
    await page.mouse.up()
    await until(() => page.evaluate(() => (window as any).recorded.length), value => value >= 30, 'thirty frames after the release')
    const frames = await page.evaluate(() => (window as any).recorded as { open: boolean, translate: string, pressed: string | null }[])
    assert.ok(frames.every(frame => !frame.open), 'the sheet is gone from the first frame after the release')
    assert.ok(frames.every(frame => frame.translate === held), `and never travels toward the item: ${[...new Set(frames.map(frame => frame.translate))].join(' | ')}`)
    assert.ok(frames.every(frame => frame.pressed === 'false'), 'the handle lets go on the release, so the item is drawn whole while it moves')
    await until(() => item.evaluate(element => getComputedStyle(element).opacity), value => value === '1', 'the item is whole in its new place')
    assert.equal(await root.locator('.kanban-column[data-value="doing"] .kanban-item[data-value="brief"]').count(), 1, 'and it is there')
  } finally { await page.close() }
})

/** The rows of a sortable table: a grip in a cell of its own, then the item and its figures. */
const sortableRows = (names: string[]) => names.map((name, index) => `<tr class="table-row sortable-item" data-value="${name.toLowerCase()}">
  <td class="table-cell"><button type="button" class="sortable-handle" aria-pressed="false" aria-label="Move ${name}"><svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="6" cy="4" r="1" fill="currentColor"/><circle cx="10" cy="12" r="1" fill="currentColor"/></svg></button></td>
  <td class="table-cell table-primary">${name}</td><td class="table-cell table-numeric">${index + 1}</td><td class="table-cell"></td>
</tr>`).join('')

test(`${engine}: a sortable table's row is carried as it is drawn, and no cell of the table moves`, async (t) => {
  const css = await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8')
  const behavior = `/@fs${fileURLToPath(new URL('../../behaviors/sortable.js', import.meta.url))}`
  for (const layout of ['fixed', 'auto']) for (const columns of [true, false]) {
    await t.test(`table-layout: ${layout}${columns ? ', with a colgroup' : ''}`, async () => {
      const page = await browser.newPage({ viewport: { width: 800, height: 600 } })
      try {
        const url = new URL(`sortable-table-${layout}-${columns}`, origin).href
        await page.route(url, route => route.fulfill({ contentType: 'text/html', body: `<!doctype html><html><head><style>${css}</style></head><body style="margin:40px">
          <table class="table table-interactive" style="table-layout:${layout};width:640px">
            ${columns ? '<colgroup><col style="width:40px"><col><col style="width:80px"><col style="width:44px"></colgroup>' : ''}
            <thead><tr class="table-row"><th class="table-heading"><span class="sr-only">Order</span></th><th class="table-heading">Item</th><th class="table-heading table-numeric">Qty</th><th class="table-heading"></th></tr></thead>
            <tbody class="sortable">${sortableRows(['Alpha', 'Bravo', 'Charlie', 'Delta'])}</tbody>
          </table>
          <p class="sortable-status" role="status"></p></body></html>` }))
        await page.goto(url)
        const order = await page.evaluateHandle(async path => {
          const { sortable } = await import(path)
          return sortable(document.querySelector('.sortable'))
        }, behavior)
        const cells = () => page.evaluate(() => [...document.querySelectorAll('.table-heading, .table-cell')].map((cell) => {
          const { left, width } = cell.getBoundingClientRect()
          return [Math.round(left * 2) / 2, Math.round(width * 2) / 2]
        }))
        const resting = await cells()
        const bravo = page.locator('[data-value="bravo"]')
        const size = await bravo.evaluate(row => [row.getBoundingClientRect().width, row.getBoundingClientRect().height])

        // Picked up by the keys: every cell, the headings' too, stays where it was, and the row keeps its size.
        await bravo.locator('.sortable-handle').focus()
        await page.keyboard.press('Space')
        assert.equal(await bravo.locator('.sortable-handle').getAttribute('aria-pressed'), 'true')
        assert.deepEqual(await cells(), resting, 'no cell moves when a row is picked up')
        assert.deepEqual(await bravo.evaluate(row => [row.getBoundingClientRect().width, row.getBoundingClientRect().height]), size, 'the carried row keeps its size')
        assert.equal(await bravo.evaluate(row => (row as HTMLTableRowElement).cells.length), 4)
        const sheet = await bravo.locator('.table-cell').first().evaluate((cell) => {
          const style = getComputedStyle(cell, '::before')
          return { content: style.content, position: style.position, inset: [style.top, style.left].join(' '), rule: getComputedStyle(cell).borderBlockEndColor }
        })
        assert.notEqual(sheet.content, 'none', 'the cell that holds the handle draws the sheet')
        assert.equal(sheet.position, 'absolute')
        assert.equal(sheet.inset, '0px 0px', 'the sheet is the row: it reaches no further')
        assert.match(sheet.rule, /rgba\(0, 0, 0, 0\)|transparent/, 'the rule under the carried row stays out of the sheet')
        assert.equal(await bravo.evaluate(row => getComputedStyle(row, '::before').content), 'none', 'the row generates no box of its own')
        await page.keyboard.press('ArrowDown')
        await until(() => order.evaluate(controller => controller.value.join()), value => value === 'alpha,charlie,bravo,delta', 'the arrow moves the row')
        await until(() => page.locator('.sortable-status').textContent(), value => value === 'Bravo, position 3 of 4.', 'the status after the table says so')
        await page.keyboard.press('Escape')
        await until(() => order.evaluate(controller => controller.value.join()), value => value === 'alpha,bravo,charlie,delta', 'Escape puts it back')
        await until(() => page.locator('.sortable-handle[aria-pressed="true"]').count(), value => value === 0, 'and lets go')

        // Dragged: the row follows the pointer down past the next, and every column stays where it is.
        // Each view transition the drop starts is recorded: one a table's body held was aborted for its layout.
        const transitions = await page.evaluate(() => {
          const outcomes: string[] = ((window as any).transitions = [])
          for (const owner of [Document.prototype, Element.prototype] as any[]) {
            const start = owner.startViewTransition
            if (start) owner.startViewTransition = function (this: unknown, ...args: unknown[]) {
              const running = start.apply(this, args)
              running.ready.then(() => outcomes.push('ready'), (error: Error) => outcomes.push(error.message))
              return running
            }
          }
          return CSS.supports('view-transition-name', 'match-element') && 'startViewTransition' in document
        })
        const grip = (await box(bravo.locator('.sortable-handle')))
        const height = size[1]
        await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2)
        await page.mouse.down()
        await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2 + height * 1.3, { steps: 8 })
        assert.deepEqual(await cells(), resting, 'no column moves while a row is dragged')
        assert.deepEqual(await bravo.evaluate(row => [getComputedStyle(row).backgroundImage, getComputedStyle(row).backgroundColor]), ['none', 'rgba(0, 0, 0, 0)'], 'the tone of the row the pointer holds, square at its corners, gives way to the sheet')
        assert.equal(await page.locator('.sortable-item-back').count(), 1, 'the row it passes makes room')
        await page.mouse.up()
        await until(() => order.evaluate(controller => controller.value.join()), value => value === 'alpha,charlie,bravo,delta', 'the release moves the row')
        await until(() => page.locator('.sortable[aria-busy="true"]').count(), value => value === 0, 'the move ends')
        if (transitions) assert.deepEqual(await page.evaluate(() => (window as any).transitions), ['ready'], 'the drop glides in a view transition the browser runs')
        assert.deepEqual(await cells(), resting, 'and the table is as it was')
      } finally { await page.close() }
    })
  }
})

test(`${engine}: a sortable item is carried at its own size, and the box a table stands in scrolls near its end`, async () => {
  const css = await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8')
  const contract = JSON.parse(await readFile(new URL('../../components/sortable.json', import.meta.url), 'utf8'))
  const page = await browser.newPage({ viewport: { width: 800, height: 700 } })
  try {
    const url = new URL('sortable-scroll', origin).href
    await page.route(url, route => route.fulfill({ contentType: 'text/html', body: `<!doctype html><html><head><style>${css}</style></head><body style="margin:40px">
      <div style="width:420px">${contract.example}</div>
      <div id="area" style="height:180px;overflow:auto;width:520px;margin-top:24px">
        <table class="table"><tbody class="sortable">${sortableRows(['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'])}</tbody></table>
      </div>
      <p class="sortable-status" role="status"></p></body></html>` }))
    await page.goto(url)
    const [list, rows] = await page.evaluateHandle(async path => {
      const { sortable } = await import(path)
      return [...document.querySelectorAll<HTMLElement>('.sortable')].map(root => sortable(root))
    }, `/@fs${fileURLToPath(new URL('../../behaviors/sortable.js', import.meta.url))}`).then(async handle => [await handle.evaluateHandle(all => all[0]), await handle.evaluateHandle(all => all[1])])

    // A list's row: picked up, it keeps the size it has at rest, and so do its words.
    const item = page.locator('.list .sortable-item').first()
    const measure = () => item.evaluate(row => {
      const own = row.getBoundingClientRect()
      const title = row.querySelector('.list-title')!.getBoundingClientRect()
      return [own.width, own.height, title.left, title.width]
    })
    const resting = await measure()
    await item.locator('.sortable-handle').focus()
    await page.keyboard.press('Space')
    await page.waitForTimeout(400)
    assert.deepEqual(await measure(), resting, 'the carried item is drawn 1:1')
    await page.keyboard.press('Escape')
    assert.equal(await list.evaluate(controller => controller.value.join()), 'onboarding,billing')
    // Where a view transition is the document's, the page takes no pointer until it is over; the handle lets go after it.
    await until(() => item.locator('.sortable-handle').getAttribute('aria-pressed'), value => value === 'false', 'the item is put back')

    // A table's body never scrolls: the box it stands in does, while the pointer is near its foot.
    const area = page.locator('#area')
    assert.ok(await area.evaluate(element => element.scrollHeight > element.clientHeight), 'the box has somewhere to scroll')
    const grip = await box(page.locator('[data-value="one"] .sortable-handle'))
    const foot = (await box(area)).y + (await box(area)).height - 6
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2)
    await page.mouse.down()
    await page.mouse.move(grip.x + grip.width / 2, foot, { steps: 8 })
    await until(() => area.evaluate(element => element.scrollTop), value => value > 60, 'held near the foot, the box scrolls')
    // The grip stands in the middle of its row: the row's middle stays with the pointer while the box scrolls under it.
    const drawn = await box(page.locator('[data-value="one"]'))
    assert.ok(Math.abs(drawn.y + drawn.height / 2 - foot) < 4, `the row stays under the pointer as the box scrolls: its middle at ${drawn.y + drawn.height / 2}, the pointer at ${foot}`)
    await page.mouse.up()
    await until(() => rows.evaluate(controller => controller.value.indexOf('one')), value => value >= 3, 'it lands past the rows the box first showed')
  } finally { await page.close() }
})

test(`${engine}: a sortable item let go before its move has finished gliding keeps its picture to the end`, async (t) => {
  const css = await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8')
  const names = ['Alpha', 'Bravo', 'Charlie', 'Delta']
  const grip = (name: string) => `<button type="button" class="sortable-handle" aria-pressed="false" aria-label="Move ${name}"><svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="6" cy="4" r="1" fill="currentColor"/><circle cx="10" cy="12" r="1" fill="currentColor"/></svg></button>`
  const status = '<p class="sortable-status" role="status"></p>'
  // Each item holds a part with a z-index of its own, over a link that covers the item. Chromium crashed the page when
  // that part left its item for the list's stacking context in the middle of a transition scoped to the list.
  const lists = {
    'linked cards': `<div class="sortable" style="display:grid;gap:16px;width:360px;--sortable-inset:0px">${names.map(name => `<article class="card sortable-item" data-value="${name}"><div class="card-header"><h2 class="card-title"><a class="card-link" href="#${name}">${name}</a></h2><div class="card-action">${grip(name)}</div></div></article>`).join('')}</div>${status}`,
    'linked rows in a popover': `<div class="popover" popover><ul class="list sortable" style="width:320px">${names.map(name => `<li class="list-row sortable-item" data-value="${name}"><span class="list-body"><a class="list-link list-title" href="#${name}">${name}</a></span><span class="list-end">${grip(name)}</span></li>`).join('')}</ul>${status}</div>`,
  }
  for (const [title, markup] of Object.entries(lists)) await t.test(title, async () => {
    const page = await browser.newPage({ viewport: { width: 800, height: 700 } })
    let crashed = false
    page.on('crash', () => { crashed = true })
    try {
      const url = new URL(`sortable-let-go-${title.replaceAll(' ', '-')}`, origin).href
      // The glide is long enough for every key below to land inside it, however slow the machine is.
      await page.route(url, route => route.fulfill({ contentType: 'text/html', body: `<!doctype html><html><head><style>${css}
        ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation-duration: 1.5s }</style></head><body style="margin:40px">${markup}</body></html>` }))
      await page.goto(url)
      const order = await page.evaluateHandle(async path => {
        document.querySelector<HTMLElement>('[popover]')?.showPopover()
        const { sortable } = await import(path)
        return sortable(document.querySelector('.sortable'))
      }, `/@fs${fileURLToPath(new URL('../../behaviors/sortable.js', import.meta.url))}`)
      const glides = await page.evaluate(() => CSS.supports('view-transition-name', 'match-element') && 'startViewTransition' in document)
      const now = (value: string, message: string) => until(() => order.evaluate(controller => controller.value.map(each => each[0]).join('')), each => each === value, message)
      const drawn = () => page.evaluate(async () => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        return {
          busy: document.querySelector('.sortable')!.getAttribute('aria-busy') === 'true',
          pressed: document.querySelectorAll('.sortable-handle[aria-pressed="true"]').length,
          named: [...document.querySelectorAll('.sortable-item')].filter(item => getComputedStyle(item).getPropertyValue('view-transition-name') === 'match-element').length,
        }
      })
      const bravo = page.locator('[data-value="Bravo"] .sortable-handle')
      const said = (value: string) => until(() => page.locator('.sortable-status').textContent(), each => each === value, 'the status says so')

      await bravo.focus()
      await page.keyboard.press('Space')
      await page.keyboard.press('ArrowDown')
      await now('ACBD', 'the arrow moves the item')
      await page.keyboard.press('Space')
      assert.deepEqual(await drawn(), { busy: glides, pressed: 0, named: glides ? 4 : 0 }, 'let go mid-glide, every item keeps its name')
      assert.equal(await bravo.evaluate(handle => handle === document.activeElement), true, 'the handle keeps focus')
      await said('Bravo, dropped at position 3 of 4.')

      // The next move cuts the first one's glide short, and is let go inside its own.
      await page.keyboard.press('Space')
      await page.keyboard.press('ArrowUp')
      await now('ABCD', 'the next move does not wait for the glide')
      await page.keyboard.press('ArrowUp')
      await now('BACD', 'nor does the one after it')
      await page.keyboard.press('Space')
      assert.deepEqual(await drawn(), { busy: glides, pressed: 0, named: glides ? 4 : 0 }, 'the move that was cut short does not end the one that runs')
      assert.equal(await bravo.evaluate(handle => handle === document.activeElement), true, 'the handle still has focus')
      await said('Bravo, dropped at position 1 of 4.')
      await until(drawn, value => !value.busy && value.named === 0, 'the glide ends and the names go with it')
      assert.equal(crashed, false)
    } finally { await page.close() }
  })
})

test(`${engine}: an editable schedule keeps the cursor its press made: a resize for the end, a hand for the body`, async () => {
  const css = await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8')
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 } })
  try {
    const url = new URL('schedule-cursor', origin).href
    await page.route(url, route => route.fulfill({ contentType: 'text/html', body: `<!doctype html><html><head><style>${css}</style></head><body style="margin:24px">
      <section class="schedule-view"><div class="schedule-view-header"><h2 class="schedule-view-title"></h2></div><div class="schedule-view-body"></div></section>
      <div class="schedule-status" role="status"></div></body></html>` }))
    await page.goto(url)
    await page.evaluate(async path => {
      const { schedule } = await import(path)
      schedule(document.querySelector('.schedule-view'), {
        locale: 'en-US', weekStart: 1, today: '2026-11-13', editable: true, from: 8, to: 18,
        value: { date: '2026-11-13', view: 'week' },
        events: [{ id: 'review', title: 'Design review', start: '2026-11-13T10:00', end: '2026-11-13T11:30' }],
      })
    }, `/@fs${fileURLToPath(new URL('../../behaviors/schedule.js', import.meta.url))}`)
    const event = page.locator('.schedule-events .schedule-event[value="review"]')
    // The schedule, the event that holds the pointer, and its lower edge, the grip a mouse presses.
    const cursors = () => event.evaluate(element => [
      getComputedStyle(element.closest('.schedule-editable')!).cursor,
      getComputedStyle(element).cursor,
      getComputedStyle(element, '::after').cursor,
    ])
    await event.scrollIntoViewIfNeeded()

    const at = await box(event)
    await page.mouse.move(at.x + at.width / 2, at.y + at.height - 3)
    await page.mouse.down()
    await page.mouse.move(at.x + at.width / 2, at.y + at.height + 40, { steps: 6 })
    assert.equal(await event.evaluate(element => element.matches('.schedule-event-resizing[aria-busy="true"]')), true, 'the end is held')
    assert.deepEqual(await cursors(), ['ns-resize', 'ns-resize', 'ns-resize'], 'a held end is a resize, though the event is busy too')
    await page.mouse.up()
    await until(() => event.evaluate(element => element.matches('.schedule-event-resizing, [aria-busy="true"]')), value => !value, 'the end is let go')

    const body = await box(event)
    await page.mouse.move(body.x + body.width / 2, body.y + 12)
    await page.mouse.down()
    await page.mouse.move(body.x + body.width / 2, body.y + 60, { steps: 6 })
    assert.equal(await event.evaluate(element => element.matches('[aria-busy="true"]:not(.schedule-event-resizing)')), true, 'the event is carried')
    assert.deepEqual(await cursors(), ['grabbing', 'grabbing', 'grabbing'], 'a carried event is held in the hand, over its grip as well')
    await page.mouse.up()
  } finally { await page.close() }
})

test(`${engine}: segmented selection honors a changed reduced-motion preference`, async () => {
  const page = await browser.newPage({ reducedMotion: 'no-preference' })
  try {
    const css = await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8')
    await page.setContent(`<style>${css}</style><div class="segmented" role="radiogroup" aria-label="View">
      <label class="segmented-item"><input class="segmented-input" type="radio" name="view" checked><span>Preview</span></label>
      <label class="segmented-item"><input class="segmented-input" type="radio" name="view"><span>Code</span></label>
    </div>`)
    const track = page.locator('.segmented')
    const motion = () => track.evaluate(element => {
      const style = getComputedStyle(element, '::before')
      return { property: style.transitionProperty, duration: style.transitionDuration }
    })
    const anchored = await page.evaluate(() => CSS.supports('anchor-scope: --segmented-thumb'))
    if (anchored) {
      const normal = await motion()
      assert.ok(normal.property.includes('left'))
      assert.ok(normal.duration.split(',').some(value => parseFloat(value) > 0), 'Ordinary motion remains available')
    }
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.getByRole('radio', { name: 'Preview' }).focus()
    await page.keyboard.press('ArrowRight')
    assert.equal(await page.getByRole('radio', { name: 'Code' }).isChecked(), true)
    if (anchored) {
      const reduced = await motion()
      assert.ok(reduced.property === 'none' || reduced.duration.split(',').every(value => parseFloat(value) === 0), `Reduced motion disables thumb travel: ${JSON.stringify(reduced)}`)
    }
    await page.keyboard.press('ArrowLeft')
    assert.equal(await page.getByRole('radio', { name: 'Preview' }).isChecked(), true, 'Native selection remains usable in the fallback too')
  } finally { await page.close() }
})

test('external sort indicators keep the same column boundaries on both reading directions', async () => {
  const page = await browser.newPage()
  try {
    await page.setContent('<table class="table" style="width:420px"><thead><tr><th class="table-heading table-heading-sortable">Microphone placement</th><th class="table-heading table-heading-sortable table-numeric">Duration</th><th class="table-heading">Notes</th></tr></thead><tbody><tr><td class="table-cell">Pier</td><td class="table-cell table-numeric">8</td><td class="table-cell">Clear</td></tr></tbody></table>')
    await page.addStyleTag({ content: await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8') })
    for (const direction of ['ltr', 'rtl']) {
      await page.locator('table').evaluate((table, dir) => { table.setAttribute('dir', dir) }, direction)
      const headings = page.locator('th')
      const positions = () => headings.evaluateAll(cells => cells.map(cell => cell.getBoundingClientRect().x))
      const initial = await positions()
      for (const [index, order] of [[0, 'ascending'], [1, 'descending']] as const) {
        await headings.evaluateAll(cells => cells.forEach(cell => cell.removeAttribute('aria-sort')))
        await headings.nth(index).evaluate((cell, value) => cell.setAttribute('aria-sort', value), order)
        assert.deepEqual(await positions(), initial)
        assert.equal(await page.locator('[aria-sort]').count(), 1)
      }
    }
  } finally { await page.close() }
})

test('wrapped alert actions start at the message text with or without a leading icon', async () => {
  const page = await browser.newPage()
  try {
    const contract = JSON.parse(await readFile(new URL('../../components/alert.json', import.meta.url), 'utf8'))
    await page.setContent(contract.example)
    await page.addStyleTag({ content: await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8') })
    for (const dir of ['ltr', 'rtl']) for (const icon of [true, false]) for (const width of [220, 260, 680]) {
      await page.locator('.alert').evaluate((root, html) => { root.outerHTML = html }, contract.example)
      const geometry = await page.locator('.alert').evaluate((root, setup) => {
        root.setAttribute('dir', setup.dir)
        root.style.inlineSize = setup.width + 'px'
        root.style.boxSizing = 'border-box'
        if (!setup.icon) root.querySelector('.alert-icon')!.remove()
        const body = root.querySelector('.alert-body')!.getBoundingClientRect()
        const action = root.querySelector('button')!.getBoundingClientRect()
        const edge = setup.dir === 'rtl' ? 'right' : 'left'
        return { offset: action[edge] - body[edge], wrapped: action.top > body.top + 10 }
      }, { dir, icon, width })
      assert.equal(geometry.wrapped, width < 680)
      if (geometry.wrapped) assert.ok(Math.abs(geometry.offset) < 1, JSON.stringify({ dir, icon, width, geometry }))
    }
  } finally { await page.close() }
})

test('a toast keeps its dismiss button beside its action, and the last of them 8px from the end', async () => {
  const page = await browser.newPage()
  try {
    await page.setContent(`<div class="toast-region" role="region" aria-label="Notifications" style="position: static; width: 360px">
  <dialog open class="toast" aria-label="New comment">
    <div class="toast-body"><p class="toast-title">New comment</p></div>
    <form method="dialog" class="toast-action"><button class="btn btn-xs">Reply</button></form>
    <form method="dialog" class="toast-close"><button class="btn btn-quiet btn-square btn-xs" aria-label="Dismiss"></button></form>
  </dialog>
</div>`)
    await page.addStyleTag({ content: await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8') })
    // The toast arrives with a transition that carries its display: measured once it has arrived.
    await page.locator('.toast').evaluate(root => Promise.all(root.getAnimations().map(animation => animation.finished)))
    assert.equal(await page.locator('.toast').evaluate(root => getComputedStyle(root).display), 'flex')
    for (const dir of ['ltr', 'rtl']) {
      const geometry = await page.locator('.toast').evaluate((root, dir) => {
        root.setAttribute('dir', dir)
        const box = root.getBoundingClientRect()
        const words = root.querySelector('.toast-body')!.getBoundingClientRect()
        const action = root.querySelector('.toast-action .btn')!.getBoundingClientRect()
        const close = root.querySelector('.toast-close .btn')!.getBoundingClientRect()
        const rtl = dir === 'rtl'
        return {
          wordsToAction: rtl ? words.left - action.right : action.left - words.right,
          actionToClose: rtl ? action.left - close.right : close.left - action.right,
          end: rtl ? close.left - box.left : box.right - close.right,
          top: close.top - box.top,
        }
      }, dir)
      const where = JSON.stringify({ dir, geometry })
      assert.ok(Math.abs(geometry.actionToClose - 4) < .5, where)
      assert.ok(geometry.wordsToAction >= 11.5, where)
      assert.ok(Math.abs(geometry.end - 8) < .5 && Math.abs(geometry.top - 8) < .5, where)
    }
  } finally { await page.close() }
})

/** A page of `height` pixels of words under a bar with its reading progress, with a way back to the top at its end. */
const scrolledPage = async (page: Page, { direction, height, after }: { direction: string, height: number, after?: string }) => {
  await page.setContent(`<!doctype html><html dir="${direction}"><head><style>${await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8')}</style></head><body style="margin: 0">
    <header class="navbar"><a class="navbar-brand" href="#top">Atlas</a><div class="navbar-progress" role="presentation"></div></header>
    <main id="top" tabindex="-1" style="padding: 24px 24px 72px"><div id="words" style="height: ${height}px">Words</div>
      <a class="btn btn-square back-to-top" href="#top" aria-label="Back to top"${after ? ` style="--back-to-top-after: ${after}"` : ''}></a></main></body></html>`)
  return {
    supported: await page.evaluate(() => CSS.supports('animation-timeline: scroll()')),
    scroll: (top: number) => page.evaluate(top => scrollTo(0, top), top),
    resize: (height: number) => page.locator('#words').evaluate((words, height) => { words.style.height = `${height}px` }, height),
    fits: () => page.evaluate(() => document.documentElement.scrollHeight <= innerHeight),
  }
}

const readers = (['ltr', 'rtl'] as const).flatMap(direction => (['no-preference', 'reduce'] as const).map(reducedMotion => ({ direction, reducedMotion })))

test(`${engine}: a way back to the top shows only where the reader has scrolled, and leaves once what is left fits`, async (t) => {
  // From the very top as well: there an ended animation keeps its last value in Chromium when nothing scrolls any more.
  for (const { direction, reducedMotion } of readers) for (const after of [undefined, '0px']) {
    const page = await browser.newPage({ viewport: { width: 800, height: 600 }, reducedMotion })
    try {
      const where = `${direction}, motion ${reducedMotion}, after ${after ?? 'a screen'}`
      const { supported, scroll, resize, fits } = await scrolledPage(page, { direction, height: 100, after })
      const link = page.locator('.back-to-top')
      const shown = () => link.evaluate(element => getComputedStyle(element).visibility === 'visible' ? Number(getComputedStyle(element).opacity) : 0)
      if (!supported) {
        assert.equal(await shown(), 0, 'without a scroll timeline it is never shown')
        t.skip('no scroll-driven animations')
        return
      }
      assert.ok(await fits())
      assert.equal(await shown(), 0, `${where}: nothing to go back over`)

      await resize(3000)
      await until(shown, value => value === 0, `${where}: at the top of a long page`)
      if (!after) {
        await scroll(590)
        await until(shown, value => value === 0, `${where}: before a screen has gone by`)
        await scroll(632)
        await until(shown, value => Math.abs(value - .5) < .01, `${where}: halfway through its 4rem`)
      }
      await scroll(1e6)
      await until(shown, value => value === 1, `${where}: at the end of a long page`)

      await resize(100)
      await until(fits, value => value, `${where}: the page fits`)
      await until(shown, value => value === 0, `${where}: once what is left fits`)

      // The keys hold it wherever the page is, and let it go.
      await resize(3000)
      await scroll(1e6)
      await until(shown, value => value === 1, `${where}: back on a long page`)
      await page.locator('.navbar-brand').evaluate((element: HTMLElement) => element.focus({ preventScroll: true }))
      // On a Mac, Safari's Tab passes a link by unless Option is held.
      await page.keyboard.press(engine === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab')
      await scroll(0)
      await page.waitForTimeout(100)
      assert.ok(await link.evaluate(element => element === document.activeElement), `${where}: the keys reach it`)
      assert.equal(await shown(), 1, `${where}: held by the keys`)
      await link.evaluate((element: HTMLElement) => element.blur())
      await until(shown, value => value === 0, `${where}: let go at the top`)
    } finally { await page.close() }
  }
})

test(`${engine}: the reading progress is empty where nothing scrolls, before the page grows and after it shrinks`, async (t) => {
  for (const { direction, reducedMotion } of readers) {
    const page = await browser.newPage({ viewport: { width: 800, height: 600 }, reducedMotion })
    try {
      const where = `${direction}, motion ${reducedMotion}`
      const { supported, scroll, resize, fits } = await scrolledPage(page, { direction, height: 100 })
      if (!supported) {
        assert.equal(await page.locator('.navbar-progress').isVisible(), false, 'without a scroll timeline it is not drawn')
        t.skip('no scroll-driven animations')
        return
      }
      const line = () => page.locator('.navbar-progress').evaluate((element) => {
        const { left, right, width } = element.getBoundingClientRect()
        return { width, start: getComputedStyle(element).direction === 'rtl' ? innerWidth - right : left }
      })
      assert.ok(await fits())
      assert.equal((await line()).width, 0, `${where}: nothing to read on to`)

      await resize(3000)
      await until(line, ({ width }) => width === 0, `${where}: at the top of a long page`)
      const room = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
      await scroll(room / 2)
      const half = await until(line, ({ width }) => Math.abs(width - 400) < 1, `${where}: half of the page`)
      assert.ok(Math.abs(half.start) < .5, `${where}: it fills from the start edge, not ${half.start}px in`)
      await scroll(room)
      await until(line, ({ width }) => width === 800, `${where}: at the end of the page`)

      await resize(100)
      await until(fits, value => value, `${where}: the page fits`)
      await until(line, ({ width }) => width === 0, `${where}: once what is left fits`)
    } finally { await page.close() }
  }
})

test(`${engine}: a bar that cannot ask whether it is stuck draws its pane as the page scrolls, and clears it once what is left fits`, async (t) => {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } })
  try {
    const { supported, scroll, resize, fits } = await scrolledPage(page, { direction: 'ltr', height: 100 })
    if (!supported) return t.skip('no scroll-driven animations')
    // Safari has no scroll-state query, nor had Chrome 115 to 132. Its two conditions are turned over, so every engine draws what they draw.
    await page.evaluate(() => {
      const style = document.querySelector('style')!
      const without = '@supports not (container-type: scroll-state)'
      if (!style.textContent!.includes(without)) throw new Error('the stylesheet no longer asks for the scroll-state query')
      style.textContent = style.textContent!.replaceAll(without, '@supports (display: block)').replaceAll('@supports (container-type: scroll-state)', '@supports not (display: block)')
    })
    // What is seen of it: an animation that has ended may leave its opacity behind, in Firefox whole and in Safari a trace.
    const pane = () => page.locator('.navbar').evaluate(element => {
      const { visibility, opacity } = getComputedStyle(element, '::before')
      return visibility === 'visible' ? Number(opacity) : 0
    })
    assert.ok(await fits())
    await until(pane, value => value === 0, 'nothing passes under it')
    await resize(3000)
    await until(pane, value => value === 0, 'at the top of a long page')
    await scroll(400)
    await until(pane, value => value === 1, 'with the page under it')
    await resize(100)
    await until(fits, value => value, 'the page fits')
    await until(pane, value => value === 0, 'once what is left fits')
  } finally { await page.close() }
})

test('a scope works the theme\'s shadows out again from the tokens a region sets', async () => {
  const page = await browser.newPage()
  try {
    const markup = `<div class="card card-flat" id="root"></div>
<div style="--color-line-contour: rgb(255 0 0); --contour-width: 1px"><div class="card card-flat" id="plain"></div></div>
<div class="scope" style="--color-line-contour: rgb(255 0 0); --contour-width: 1px">
  <div class="card card-flat" id="scoped"></div>
  <div class="scope" style="--color-line-contour: rgb(0 0 255)"><div class="card card-flat" id="nested"></div></div>
</div>
<div class="scope" style="--color-surface-raised: rgb(0 128 0)"><div class="card" id="face"></div></div>`
    const shadow = (id: string) => page.locator(`#${id}`).evaluate(element => getComputedStyle(element).boxShadow)
    for (const sheet of ['standalone.css', 'themes/paper.css']) {
      await page.setContent(markup)
      await page.addStyleTag({ content: await readFile(new URL(`../../dist/${sheet}`, import.meta.url), 'utf8') })
      const root = await shadow('root')
      // The premise: without a scope the shadow was worked out at the root, and the region's line never reaches it.
      assert.equal(await shadow('plain'), root, sheet)
      assert.match(root, /0\.5px/, sheet)
      const scoped = await shadow('scoped')
      assert.match(scoped, /rgb\(255, 0, 0\)/, `${sheet}: ${scoped}`)
      assert.match(scoped, / 1px/, `${sheet}: ${scoped}`)
      assert.doesNotMatch(scoped, /0\.5px/, `${sheet}: ${scoped}`)
      // A scope inside another works them out once more, and keeps what the outer one set and it did not.
      const nested = await shadow('nested')
      assert.match(nested, /rgb\(0, 0, 255\)/, `${sheet}: ${nested}`)
      assert.match(nested, / 1px/, `${sheet}: ${nested}`)
      // Paper's raised face is one tone, its low end made of its high end: a region that sets one sets the face.
      const face = await page.locator('#face').evaluate(element => getComputedStyle(element).backgroundImage)
      if (sheet === 'themes/paper.css') assert.equal(face.replaceAll('rgb(0, 128, 0)', '').includes('rgb'), false, `${sheet}: ${face}`)
      else assert.match(face, /rgb\(0, 128, 0\)/, `${sheet}: ${face}`)
    }
  } finally { await page.close() }
})

test('a raised control reads on every surface, one of ink too, and nothing under it shows through', async () => {
  const controls = '<button class="btn">Save</button><select class="select select-raised"><option>Week</option></select>'
  const surfaces = {
    page: controls,
    card: `<div class="card">${controls}</div>`,
    ink: `<div class="sheet sheet-inverse">${controls}</div>`,
    sent: `<ol class="messages"><li class="message message-sent"><div class="message-bubble">${controls}</div></li></ol>`,
    brand: `<div class="banner banner-brand">${controls}</div>`,
    announcement: `<div class="banner banner-inverse">${controls}</div>`,
    notice: `<div class="alert">${controls}</div>`,
    choice: `<div class="choice">${controls}</div>`,
    composer: `<div class="composer">${controls}</div>`,
  }
  for (const sheet of ['standalone.css', 'themes/paper.css', 'themes/porcelain.css']) {
    const css = await readFile(new URL(`../../dist/${sheet}`, import.meta.url), 'utf8')
    for (const colorScheme of ['light', 'dark'] as const) {
      const page = await browser.newPage({ colorScheme })
      try {
        await page.setContent(`<html class="${colorScheme}"><head><style>${css}</style></head><body style="background-color: var(--color-surface-base)">${Object.entries(surfaces).map(([name, html]) => `<section id="${name}">${html}</section>`).join('')}</body></html>`)
        const read = await page.evaluate(() => {
          const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
          // Methods, since the loader wraps a named function in a helper the page does not have.
          const color = {
            // The colors laid one over another, as the browser paints them.
            paint(...layers: string[]) {
              context.clearRect(0, 0, 1, 1)
              for (const layer of layers) { context.fillStyle = layer; context.fillRect(0, 0, 1, 1) }
              return [...context.getImageData(0, 0, 1, 1).data]
            },
            luminance(rgb: number[]) {
              return rgb.slice(0, 3).map(each => each / 255).map(each => each <= .04045 ? each / 12.92 : ((each + .055) / 1.055) ** 2.4)
                .reduce((sum, each, index) => sum + each * [.2126, .7152, .0722][index]!, 0)
            },
          }
          return [...document.querySelectorAll<HTMLElement>('.btn, .select')].map(control => {
            const style = getComputedStyle(control)
            // The last two gradients, after a select's chevron: the face's own stops, and the tint its holder names under it.
            const [face = '', under = ''] = style.backgroundImage.split('linear-gradient').slice(-2)
            const colors = /(?:oklch|oklab|rgba?|color)\([^)]*\)/g
            const stops = face.match(colors) ?? []
            const tint = under.match(colors)?.[0] ?? 'transparent'
            const words = color.luminance(color.paint(style.color))
            const faces = (stops.length ? stops : ['transparent']).map(stop => color.paint(style.backgroundColor, tint, stop))
            const holder = getComputedStyle(control.parentElement!)
            return {
              where: `${control.closest('section')!.id} ${control.className}`,
              // A holder of a flat fill: its own color over the page's.
              under: color.luminance(color.paint(getComputedStyle(document.body).backgroundColor, holder.backgroundColor)),
              low: Math.min(...faces.map(face => color.luminance(face))),
              solid: faces.every(face => face[3] === 255),
              contrast: Math.min(...faces.map(face => color.luminance(face)).map(face => (Math.max(face, words) + .05) / (Math.min(face, words) + .05))),
            }
          })
        })
        assert.equal(read.length, Object.keys(surfaces).length * 2)
        for (const each of read) {
          const where = `${sheet}, ${colorScheme}: ${JSON.stringify(each)}`
          assert.ok(each.solid, where)
          assert.ok(each.contrast >= 4.5, where)
          // Raised: on obsidian its face is lighter than what holds it, though a notice is only a tint.
          // Paper's controls are flat paper, found by their ruled edge.
          if (colorScheme === 'dark' && !sheet.includes('paper') && /^(notice|choice|composer)/.test(each.where)) assert.ok(each.low > each.under, where)
        }
      } finally { await page.close() }
    }
  }
})

/**
 * A well finds its edge on whatever holds it. The inset tone is as dark as a tray, so a track laid straight on one
 * had no edge on moonstone: there and inside another well the fill is a step below the tray, and a sheet on that
 * tray gives its own wells the inset tone back. A browser without style queries keeps the inset tone everywhere.
 */
test('a well is a step below the tray or the well that holds it, and keeps the inset tone on a sheet', async () => {
  const wells = `<div class="segmented"><label class="segmented-item"><input type="radio" class="segmented-input" name="view" checked>Preview</label></div>
    <input class="input" aria-label="Domain"><div class="input-group"><input class="input-group-field" aria-label="Search"></div>
    <select class="select"><option>Week</option></select><div class="well">Notes</div><pre class="code-block"><code>bun add</code></pre>
    <progress class="progress" value="3" max="5"></progress><meter class="meter" value="0.7"></meter><span class="icon-frame"></span><div class="wheel"></div>
    <label class="dropzone">Drop files</label><button class="btn" disabled>Save</button><button class="btn btn-quiet" aria-current="page">2</button>
    <input type="range" class="slider" aria-label="Volume">`
  const parts = '.segmented, .input, .input-group, .select, .well, .code-block, .progress, .meter, .icon-frame, .wheel, .dropzone, .btn, .slider'
  for (const sheet of ['standalone.css', 'themes/paper.css', 'themes/porcelain.css']) {
    const css = await readFile(new URL(`../../dist/${sheet}`, import.meta.url), 'utf8')
    for (const colorScheme of ['light', 'dark'] as const) {
      const page = await browser.newPage({ colorScheme })
      try {
        await page.setContent(`<html class="${colorScheme}"><head><style>${css}
          @container style(--probe: 1) { #probe { --asked: 1 } }</style></head><body>
          <section id="page">${wells}</section>
          <section id="tray" class="tray">${wells}</section>
          <section id="sheet" class="tray"><div class="sheet">${wells}</div></section>
          <section id="well" class="well">${wells}</section>
          <div style="--probe: 1"><i id="probe"></i></div><i id="inset" style="background-color: var(--color-surface-inset)"></i></body></html>`)
        const read = await page.evaluate(parts => {
          const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
          // A method, since the loader wraps a named function in a helper the page does not have.
          const color = {
            of(element: Element) {
              context.clearRect(0, 0, 1, 1)
              // A slider paints its track, a part no script can read, from this property.
              const track = document.createElement('i')
              if (element.matches('.slider')) {
                track.style.backgroundColor = getComputedStyle(element).getPropertyValue('--slider-background')
                document.body.append(track)
              }
              context.fillStyle = getComputedStyle(track.isConnected ? track : element).backgroundColor
              context.fillRect(0, 0, 1, 1)
              return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3)
            },
          }
          return {
            asked: getComputedStyle(document.querySelector('#probe')!).getPropertyValue('--asked') === '1',
            inset: color.of(document.querySelector('#inset')!),
            wells: [...document.querySelectorAll('section')].flatMap(section => [...section.querySelectorAll(parts)].map(well => ({
              in: section.id, well: well.className, fill: color.of(well), under: color.of(section),
            }))),
          }
        }, parts)
        assert.equal(read.wells.length, 4 * 14)
        for (const each of read.wells) {
          const where = `${sheet}, ${colorScheme}: ${JSON.stringify(each)}`
          if (!read.asked || each.in === 'page' || each.in === 'sheet') assert.deepEqual(each.fill, read.inset, where)
          // On obsidian the tray has little room under it, and the well's ring and its shade are drawn as well.
          else {
            assert.ok(each.under[1]! - each.fill[1]! >= (colorScheme === 'light' ? 4 : 2), where)
            // Rounded to 8 bits, a step that takes more of one channel than of another turns a near grey pink or green.
            // Porcelain's tray is plainly blue, where one step is not seen.
            if (each.in === 'tray' && colorScheme === 'light' && !sheet.includes('porcelain')) assert.equal(new Set(each.under.map((channel, index) => channel - each.fill[index]!)).size, 1, `the well keeps the tray's hue: ${where}`)
          }
        }
      } finally { await page.close() }
    }
  }
})

/**
 * A check that is not checked and a switch that is off are found on whatever holds them. On moonstone, and in both
 * schemes of Paper, they are wells as any other. On obsidian a well this small was lost on a sheet, so their face is
 * lit: lighter than the page, a tray, a sheet and a well alike. A surface of ink is near white there, where a step of
 * white is no face, so on ink they stay wells.
 */
test('an empty check and a switch that is off are wells on moonstone and lit on obsidian', async () => {
  const controls = `<input type="checkbox" class="checkbox" aria-label="All"><input type="radio" class="radio" name="plan" aria-label="Pro">
    <input type="checkbox" role="switch" class="switch" aria-label="Alerts"><ul class="tree" role="tree" aria-label="Files"><li class="tree-item" role="treeitem" aria-checked="false"><span class="tree-check" aria-hidden="true"></span><span class="tree-label">src</span></li></ul>`
  for (const sheet of ['standalone.css', 'themes/paper.css', 'themes/porcelain.css']) {
    const css = await readFile(new URL(`../../dist/${sheet}`, import.meta.url), 'utf8')
    for (const colorScheme of ['light', 'dark'] as const) {
      const page = await browser.newPage({ colorScheme })
      try {
        await page.setContent(`<html class="${colorScheme}"><head><style>${css}
          *, ::before { transition: none !important }
          @container style(--probe: 1) { #probe { --asked: 1 } }</style></head><body>
          ${['base', 'tray', 'raised', 'inset'].map(tone => `<section id="${tone}" style="background: var(--color-surface-${tone}); --surface-color: var(--color-surface-${tone})">${controls}</section>`).join('')}
          <section id="ink" class="sheet sheet-inverse">${controls}</section>
          <div style="--probe: 1"><i id="probe"></i></div><i id="inset-tone" style="background-color: var(--color-surface-inset)"></i></body></html>`)
        const read = () => page.evaluate(() => {
          const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
          const color = {
            // What is seen: a face that lets its surface through is laid over it.
            of(...elements: Element[]) {
              context.clearRect(0, 0, 1, 1)
              for (const element of elements) {
                context.fillStyle = getComputedStyle(element).backgroundColor
                context.fillRect(0, 0, 1, 1)
              }
              return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3)
            },
          }
          return {
            asked: getComputedStyle(document.querySelector('#probe')!).getPropertyValue('--asked') === '1',
            inset: color.of(document.querySelector('#inset-tone')!),
            faces: [...document.querySelectorAll('section')].flatMap(section => [...section.querySelectorAll('.checkbox, .radio, .switch, .tree-check')].map(control => ({
              in: section.id, control: control.className, face: color.of(section, control), under: color.of(section),
            }))),
          }
        })
        const { asked, inset, faces } = await read()
        assert.equal(faces.length, 5 * 4)
        for (const each of faces) {
          const where = `${sheet}, ${colorScheme}: ${JSON.stringify(each)}`
          const step = each.face[1]! - each.under[1]!
          if (each.in === 'ink') assert.deepEqual(each.face, inset, where)
          else if (colorScheme === 'dark' && !sheet.includes('paper')) assert.ok(step >= (each.control === 'switch' ? 40 : 18), where)
          else if (asked && (each.in === 'tray' || each.in === 'inset')) assert.ok(step <= (colorScheme === 'light' ? -4 : -2), where)
          else assert.deepEqual(each.face, inset, where)
        }
        // Under the pointer a well darkens a step and a lit face brightens one.
        for (const control of ['.checkbox', '.radio', '.switch']) {
          await page.locator(`#raised ${control}`).hover()
          const at = (all: typeof faces) => all.find(each => each.in === 'raised' && control === `.${each.control}`)!.face[1]!
          const moved = at((await read()).faces) - at(faces)
          assert.ok(colorScheme === 'dark' && !sheet.includes('paper') ? moved > 0 : moved < 0, `${sheet}, ${colorScheme}, ${control} under the pointer moved by ${moved}`)
        }
      } finally { await page.close() }
    }
  }
})

/**
 * More contrast, however the theme is compiled. Master CSS writes the @theme tokens as a :root rule of their own,
 * both where a documentation preview is compiled and where a project's stylesheet is (the same pipeline its Vite
 * plugin runs): from 2.2.1 in theme.tokens, which the theme layer's own rules outrank, before that in the theme
 * layer after the stylesheet's own rules; dist/ writes them first. The contrast block sets no
 * token, only the -more-contrast property each token reads first, so the block of the theme and of each theme file
 * gives what dist/ gives in all three, and a project's own value for a token holds in both modes: as it is, or with
 * a value for more contrast that the project writes the same way.
 */
test(`${engine}: more contrast firms the lines and the quiet inks, and a project's own value holds in both modes`, async (t) => {
  const { compileRenderedStylesheet } = await import('@master/css-compiler/stylesheet')
  const { default: preset } = await import('@master/css-preset/default-manifest.json', { with: { type: 'json' } })
  const { themes } = await import('../support.ts')
  const root = fileURLToPath(new URL('../../', import.meta.url))
  // One probe per scheme: light-dark() in a token resolves by the scheme of the element that reads it.
  const markup = ['light', 'dark'].map(scheme => `<i id="${scheme}" style="color-scheme: ${scheme}; color: var(--color-line-contour); background-color: var(--color-text-muted)"></i>`).join('')
  const documentWith = (css: string) => `<!doctype html><html><head><style>${css.replaceAll('</style', '<\\/style')}</style></head><body>${markup}</body></html>`
  // What a project writes after the library: with Master CSS, @theme and the theme layer; after dist/, plain CSS.
  const ordinary = { contour: 'rgb(0, 128, 0)', muted: 'rgb(0, 0, 255)' }
  const firmer = { contour: 'rgb(0, 64, 0)', muted: 'rgb(0, 0, 128)' }
  const own = (masterCSS: boolean, withContrast: boolean) => {
    const value = (token: string, color: string) => withContrast ? `var(${token}-more-contrast, ${color})` : color
    const tokens = `--color-line-contour: ${value('--color-line-contour', ordinary.contour)}; --color-text-muted: ${value('--color-text-muted', ordinary.muted)}`
    const more = withContrast ? `@media (prefers-contrast: more) { :root, :host { --color-line-contour-more-contrast: ${firmer.contour}; --color-text-muted-more-contrast: ${firmer.muted} } }` : ''
    return masterCSS ? `@theme { ${tokens} }\n@layer theme { ${more} }` : `@layer theme { :root { ${tokens} } ${more} }`
  }
  const ways = {
    dist: async (theme?: string, project = '') => documentWith(`${await readFile(new URL(`../../dist/${theme ? `themes/${theme}.css` : 'standalone.css'}`, import.meta.url), 'utf8')}\n${project}`),
    preview: async (theme?: string, project = '') => demoDocument({ page: 'components', id: 'contrast', title: 'Contrast', html: [markup], css: `${uiSource(theme)}\n${project}`, classes: [], classLists: [], highlighted: [] } as never, { html: markup, caption: '', bodyClass: '' } as never),
    // `@import '@master/ui'` resolves to master.css; the entry is named inside the package so it resolves the same way.
    project: async (theme?: string, project = '') => documentWith((await compileRenderedStylesheet(`${root}contrast.css`, `@import '@master/css';\n@import './master.css';\n${theme ? `@import './themes/${theme}.css';\n` : ''}${project}\n`, {
      baseManifest: preset as never,
      projectDir: root,
      delivery: { entryURL: '/contrast.css', stylesheetURL: (file: string) => `/${file.slice(root.length).replace(/[^\w.-]+/g, '-')}`, resourceURL: (file: string) => `/${file}`, inlineImports: true },
    })).css),
  }
  const read = async (html: string, contrast: 'more' | 'no-preference') => {
    const page = await browser.newPage({ contrast })
    try {
      await page.setContent(html)
      return await page.evaluate(() => ({
        matches: matchMedia('(prefers-contrast: more)').matches,
        ...Object.fromEntries(['light', 'dark'].map(scheme => {
          const style = getComputedStyle(document.getElementById(scheme)!)
          return [scheme, { contour: style.color, muted: style.backgroundColor }]
        })),
      })) as { matches: boolean } & Record<'light' | 'dark', { contour: string, muted: string }>
    } finally { await page.close() }
  }
  // An engine can report the emulated preference to matchMedia and still not restyle the page for it, as Firefox
  // did in Master CSS's own runs, so the check is whether a rule under the query applies.
  const probe = await read(documentWith('@media (prefers-contrast: more) { :root { --color-line-contour: rgb(1, 2, 3) } }'), 'more')
  if (!probe.matches || probe.light.contour !== 'rgb(1, 2, 3)') return t.skip(`${engine} does not restyle a page for an emulated prefers-contrast`)
  for (const theme of [undefined, ...themes.map(file => file.replace(/^themes\/|\.css$/g, ''))]) {
    const dist = await ways.dist(theme)
    const reference = { more: await read(dist, 'more'), ordinary: await read(dist, 'no-preference') }
    for (const [way, write] of Object.entries(ways)) {
      const html = await write(theme)
      const more = way === 'dist' ? reference.more : await read(html, 'more')
      const plain = way === 'dist' ? reference.ordinary : await read(html, 'no-preference')
      for (const scheme of ['light', 'dark'] as const) {
        const where = `${way}, ${theme ?? 'default'} theme, ${scheme}`
        assert.notEqual(more[scheme].contour, plain[scheme].contour, `${where}: the contour keeps its ordinary value`)
        assert.notEqual(more[scheme].muted, plain[scheme].muted, `${where}: the muted ink keeps its ordinary value`)
        assert.deepEqual(more[scheme], reference.more[scheme], `${where}: more contrast is not what dist/ gives`)
        assert.deepEqual(plain[scheme], reference.ordinary[scheme], `${where}: the ordinary values are not what dist/ gives`)
      }
      for (const withContrast of [false, true]) {
        const project = await write(theme, own(way !== 'dist', withContrast))
        const values = { 'no-preference': await read(project, 'no-preference'), more: await read(project, 'more') }
        for (const scheme of ['light', 'dark'] as const) {
          const where = `${way}, ${theme ?? 'default'} theme, ${scheme}, a project's own value${withContrast ? ' with one for more contrast' : ''}`
          assert.deepEqual(values['no-preference'][scheme], ordinary, `${where}: the project's value is lost`)
          assert.deepEqual(values.more[scheme], withContrast ? firmer : ordinary, `${where}: more contrast does not give the project's value`)
        }
      }
    }
  }
})

test('an error that a press sets off waits for the release, so the button under it is still there', async () => {
  const page = await browser.newPage({ viewport: { width: 600, height: 500 } })
  try {
    await page.setContent(`<style>${await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8')}</style><form class="p-lg flex flex-col gap-md">
      <div class="field"><label for="mail">Email</label><input class="input" id="mail" type="email" required><p class="field-error">Write an address with an @ in it.</p></div>
      <button type="button" class="btn">Continue</button></form>`)
    await page.evaluate(() => document.querySelector('.btn')!.addEventListener('click', () => { document.title = 'clicked' }))
    await page.locator('#mail').pressSequentially('nobody')
    const before = await box(page.locator('.btn'))
    await page.mouse.move(before.x + before.width / 2, before.y + before.height - 4)
    await page.mouse.down()
    await page.waitForTimeout(80)
    assert.equal((await box(page.locator('.btn'))).height, before.height)
    assert.ok(Math.abs((await box(page.locator('.btn'))).y - before.y) < 1, 'the button stays under the pointer while it is down')
    await page.mouse.up()
    assert.equal(await page.title(), 'clicked')
    await until(() => page.locator('.field-error').evaluate(element => getComputedStyle(element).visibility + getComputedStyle(element).position), value => value === 'visiblestatic', 'the error shows after the release')
    // One that shows already is not taken away by the next press.
    await page.waitForTimeout(100)
    await page.mouse.down()
    await page.waitForTimeout(80)
    assert.equal(await page.locator('.field-error').evaluate(element => getComputedStyle(element).visibility), 'visible')
    await page.mouse.up()
  } finally { await page.close() }
})

test('an edge that faded while something was past it is whole again once everything fits', async (t) => {
  const page = await browser.newPage({ viewport: { width: 700, height: 500 } })
  try {
    await page.setContent(`<style>${await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8')}</style>
      <div class="scroll-area" id="area" tabindex="0" style="height:200px"><div id="long" style="height:900px">Rows</div></div>`)
    if (!await page.evaluate(() => CSS.supports('animation-timeline: scroll()'))) return t.skip('no scroll-driven animations')
    /* How far in the mask's start edge is whole: the second stop of its gradient, in px. */
    const start = () => page.locator('#area').evaluate((element) => {
      const probe = document.createElement('i')
      const style = getComputedStyle(element)
      probe.style.cssText = `position:absolute;width:min(${style.getPropertyValue('--scroll-area-start')}, ${style.getPropertyValue('--scroll-area-fade')})`
      element.append(probe)
      const width = probe.getBoundingClientRect().width
      probe.remove()
      return width
    })
    assert.equal(await start(), 0, 'nothing is past the start')
    await page.locator('#area').evaluate(element => { element.scrollTop = 300 })
    await until(start, value => value === 24, 'the start edge fades by its whole length once the region has scrolled past it')
    await page.locator('#long').evaluate(element => { element.style.height = '100px' })
    await until(start, value => value === 0, 'the start edge is whole when what is left fits')
  } finally { await page.close() }
})

test('what stands at the end of a step leaves its title level with its box, and a long uptime fills its row', async () => {
  const page = await browser.newPage({ viewport: { width: 1400, height: 500 } })
  try {
    const step = (end: string) => `<li class="checklist-item"><label class="checklist-label"><input type="checkbox" class="checkbox"><span class="checklist-body"><span class="checklist-title">Add a domain</span></span>${end}</label></li>`
    const days = (count: number) => `<ul class="uptime" aria-label="${count} days">${Array.from({ length: count }, () => '<li class="uptime-day"></li>').join('')}</ul>`
    await page.setContent(`<style>${await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8')}</style><div style="width:1200px"><ul class="checklist">${step('')}${step('<span class="checklist-end"><span class="avatar">YL</span></span>')}${step('<span class="checklist-end"><button type="button" class="btn btn-sm">Open</button></span>')}</ul>${days(90)}${days(7)}</div>`)
    const { rows, ticks } = await page.evaluate(() => ({
      rows: [...document.querySelectorAll('.checklist-item')].map((item) => {
        const row = item.getBoundingClientRect()
        const title = item.querySelector('.checklist-title')!.getBoundingClientRect()
        const check = item.querySelector('.checkbox')!.getBoundingClientRect()
        return { title: title.top - row.top, apart: (title.top + title.bottom) / 2 - (check.top + check.bottom) / 2, height: row.height }
      }),
      ticks: [...document.querySelectorAll('.uptime')].map((row) => {
        const all = [...row.querySelectorAll('.uptime-day')]
        return { reach: all.at(-1)!.getBoundingClientRect().right - row.getBoundingClientRect().left, width: all[0].getBoundingClientRect().width }
      }),
    }))
    for (const row of rows.slice(1)) {
      assert.ok(Math.abs(row.title - rows[0].title) < .6 && Math.abs(row.apart - rows[0].apart) < .6, `the end pushes the title: ${JSON.stringify(rows)}`)
      assert.ok(Math.abs(row.height - rows[0].height) < .6, `the end makes the row taller: ${JSON.stringify(rows)}`)
    }
    assert.ok(Math.abs(ticks[0].reach - 1200) < 1, `ninety days stop at ${ticks[0].reach} of 1200px`)
    assert.ok(ticks[1].width <= 8, `a week is a row of ${ticks[1].width}px blocks`)
  } finally { await page.close() }
})

test('a toggle that is on is told from one that is off, whichever face its button wears', async () => {
  for (const scheme of ['light', 'dark'] as const) {
    const page = await browser.newPage({ viewport: { width: 600, height: 300 }, colorScheme: scheme, reducedMotion: 'reduce' })
    try {
      const pair = (face: string) => `<button type="button" class="btn ${face}" aria-pressed="false">Bold</button><button type="button" class="btn ${face}" aria-pressed="true">Bold</button>`
      const faces = ['', 'btn-quiet', 'btn-primary', 'btn-danger']
      await page.setContent(`<style>${await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8')}</style><div class="p-lg flex gap-sm flex-wrap">${faces.map(pair).join('')}</div>`)
      const drawn = await page.locator('.btn').evaluateAll(buttons => buttons.map(button => [getComputedStyle(button).boxShadow, getComputedStyle(button).backgroundImage, getComputedStyle(button).backgroundColor].join(' / ')))
      for (const [index, face] of faces.entries()) assert.notEqual(drawn[index * 2], drawn[index * 2 + 1], `${face || 'btn'} in ${scheme}`)
    } finally { await page.close() }
  }
})

test('a row and a card say which one is open, and a row\'s main link leaves its controls their own', async () => {
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } })
  try {
    await page.setContent(`<table class="table table-interactive"><tbody>
  <tr class="table-row" id="plain"><td class="table-cell table-select"><input type="checkbox" class="checkbox" aria-label="Select"></td><td class="table-cell">Borealis</td></tr>
  <tr class="table-row" id="open" aria-current="true"><td class="table-cell table-select"><input type="checkbox" class="checkbox" aria-label="Select"></td><td class="table-cell">Atlas</td></tr>
</tbody></table>
<button class="card card-interactive" id="rest" type="button" aria-pressed="false">Rest</button>
<button class="card card-interactive" id="chosen" type="button" aria-pressed="true">Chosen</button>
<a class="card card-interactive" id="current" href="#" aria-current="true">Current</a>
<ul class="list list-interactive" style="width: 360px">
  <li class="list-row" id="row"><span class="list-body"><span class="list-title"><a class="list-link" id="link" href="#" aria-current="true">Mina replied</a></span></span><span class="list-end"><button type="button" class="btn btn-xs" id="reply">Reply</button></span></li>
  <li class="list-row" id="other"><span class="list-body"><span class="list-title"><a class="list-link" href="#">Jun shared a file</a></span></span></li>
</ul>
<div class="input-group" id="group" style="width: 240px"><div class="input-group-host"><input id="hosted" aria-label="Card number" style="all: unset; width: 100%"></div></div>
<header class="navbar navbar-wide" id="bar" style="width: 800px"><ul class="navbar-nav" id="nav"><li><a class="navbar-link" href="#">Docs</a></li></ul><button class="btn btn-quiet btn-square navbar-toggle" id="toggle" aria-label="Menu"></button></header>`)
    await page.addStyleTag({ content: await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8') })
    const style = (selector: string, property: string, pseudo?: string) => page.locator(selector).evaluate((element, [property, pseudo]) => getComputedStyle(element, pseudo ?? undefined).getPropertyValue(property!), [property, pseudo] as const)

    // The current row keeps a tone the other does not have, and a 2px mark of ink at its start that takes no room.
    assert.notEqual(await style('#open', 'background-color'), await style('#plain', 'background-color'))
    assert.equal(await style('#open .table-select', 'width', '::before'), '2px')
    assert.equal(await style('#plain .table-select', 'content', '::before'), 'none')
    assert.equal(await page.locator('#open').evaluate(row => row.getBoundingClientRect().height), await page.locator('#plain').evaluate(row => row.getBoundingClientRect().height))
    // The column of checkboxes has no padding at its end: the name brings its own.
    assert.equal(await style('#open .table-select', 'padding-inline-end'), '0px')

    // A chosen card has two more layers than one at rest (the hairline and its echo), a current one has one.
    const layers = async (id: string) => (await style(id, 'box-shadow')).split(/,(?![^(]*\))/).filter(layer => !/ 0px 0px 0px 0px$| 0px 0px 0px 0px inset$/.test(layer.trim()) || !/rgba\(0, 0, 0, 0\)|transparent/.test(layer)).length
    const rest = await layers('#rest')
    assert.equal(await layers('#chosen'), rest + 2)
    assert.equal(await layers('#current'), rest + 1)

    // The main link's target is the whole row; the button at the row's end stays its own.
    const hit = (selector: string, dx: number, dy: number) => page.locator(selector).evaluate((element, [dx, dy]) => {
      const box = element.getBoundingClientRect()
      return (document.elementFromPoint(box.left + dx!, box.top + dy!) as HTMLElement | null)?.id ?? ''
    }, [dx, dy] as const)
    assert.equal(await hit('#row', 4, 4), 'link')
    assert.equal(await hit('#reply', 6, 6), 'reply')
    // The row whose link is the current one has risen as a sheet; the other has not.
    assert.notEqual(await style('#row', 'box-shadow'), 'none')
    assert.equal(await style('#other', 'box-shadow'), 'none')

    // A hosted field: the group takes its focused face while focus is anywhere in the host.
    const before = await style('#group', 'box-shadow')
    await page.locator('#hosted').focus()
    await page.waitForTimeout(250)
    assert.notEqual(await style('#group', 'box-shadow'), before)

    // A wide bar lets its links go below 64rem, and takes them back at it.
    assert.equal(await style('#nav', 'display'), 'none')
    assert.notEqual(await style('#toggle', 'display'), 'none')
    await page.locator('#bar').evaluate(bar => { (bar as HTMLElement).style.width = '1100px' })
    await page.setViewportSize({ width: 1200, height: 700 })
    assert.equal(await style('#nav', 'display'), 'flex')
    assert.equal(await style('#toggle', 'display'), 'none')
  } finally { await page.close() }
})

test('a table\'s main link covers its row and says it is current, an addon of ink reads, and a marked card is found', async () => {
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } })
  try {
    await page.setContent(`<div class="sheet" style="padding: 24px"><table class="table table-interactive" style="width: 600px"><tbody>
  <tr class="table-row" id="plain"><td class="table-cell table-select"><input type="checkbox" class="checkbox" id="pick" aria-label="Select"></td><th class="table-cell" scope="row"><a class="table-link" href="#b">Q-1042</a></th><td class="table-cell" id="far">Borealis</td></tr>
  <tr class="table-row" id="open"><td class="table-cell table-select"><input type="checkbox" class="checkbox" aria-label="Select"></td><th class="table-cell" scope="row"><a class="table-link" id="link" href="#a" aria-current="true">Q-1041</a></th><td class="table-cell">Atlas</td></tr>
</tbody></table></div>
<span class="badge badge-compound" id="compound"><span class="badge-addon badge-ink" id="addon">01</span><span class="badge-label">Confirm online</span></span>
<a class="card card-interactive" id="current" href="#" aria-current="true">Current</a>`)
    await page.addStyleTag({ content: await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8') })
    const hit = (selector: string) => page.locator(selector).evaluate(element => {
      const box = element.getBoundingClientRect()
      return (document.elementFromPoint(box.right - 6, box.top + box.height / 2) as HTMLElement | null)?.className ?? ''
    })
    // A press on a far cell of the row follows the link; the checkbox in its own cell stays its own.
    assert.equal(await hit('#far'), 'table-link')
    assert.equal(await page.locator('#pick').evaluate(element => {
      const box = element.getBoundingClientRect()
      return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) === element
    }), true)
    // The row whose link is current takes the tone and the mark; the other does not.
    const style = (selector: string, property: string, pseudo?: string) => page.locator(selector).evaluate((element, [property, pseudo]) => getComputedStyle(element, pseudo ?? undefined).getPropertyValue(property!), [property, pseudo] as const)
    assert.notEqual(await style('#open', 'background-color'), await style('#plain', 'background-color'))
    assert.equal(await style('#open .table-select', 'width', '::before'), '2px')
    assert.equal(await style('#plain .table-select', 'content', '::before'), 'none')
    // The mark stands at the row's start, inside the row, whatever the row's first cell holds.
    const mark = await page.locator('#open').evaluate(row => {
      const cell = row.querySelector('.table-select')!
      const box = row.getBoundingClientRect()
      const left = parseFloat(getComputedStyle(cell, '::before').left)
      return { left, rowLeft: box.left, cellLeft: cell.getBoundingClientRect().left }
    })
    assert.equal(mark.left, 0, JSON.stringify(mark))
    // An addon of ink: inverse words on the ink face, at the addon's own height.
    assert.equal(await style('#addon', 'background-color'), await page.evaluate(() => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--color-surface-inverse)'
      document.body.append(probe)
      return getComputedStyle(probe).color
    }))
    assert.equal(await style('#addon', 'color'), await page.evaluate(() => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--color-text-inverse)'
      document.body.append(probe)
      return getComputedStyle(probe).color
    }))
    const heights = await page.locator('#compound').evaluate(badge => [badge.getBoundingClientRect().height, badge.querySelector('.badge-addon')!.getBoundingClientRect().height])
    // The addon keeps the size every addon has: the capsule less one inset (3px) above and below, as a plain addon's.
    assert.equal(heights[0] - heights[1], 6)
    // A current card is marked a pixel wider than its contour.
    // Its shadow eases in when the styles arrive: read it once that has finished.
    await page.locator('#current').evaluate(card => Promise.all(card.getAnimations().map(animation => animation.finished)))
    assert.match(await style('#current', 'box-shadow'), /^oklch\([^)]*\) 0px 0px 0px 1\.5px/)
  } finally { await page.close() }
})

test('Safari still finds a list where its markers draw nothing', { skip: engine !== 'webkit' && 'only WebKit takes a list without markers away' }, async () => {
  const page = await browser.newPage({ viewport: { width: 600, height: 600 } })
  try {
    const words = (name: string) => `<span class="list-body"><span class="list-title">${name}</span><span class="list-description">Joined in May</span></span>`
    await page.setContent(`<style>${await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8')}</style>
      <ul class="list" id="rows"><li class="list-row">${words('Misaki')}</li><li class="list-row">${words('Yi-ching')}</li></ul>
      <ul class="list list-interactive" id="links"><li><a class="list-row" href="#a">${words('Misaki')}</a></li><li><button class="list-row" type="button">${words('Yi-ching')}</button></li></ul>
      <ul style="list-style: none; display: flex" id="bare"><li style="display: flex">Misaki</li></ul>`)
    // The role WebKit itself works out, which Playwright's own role queries do not ask for.
    const session = (page as any)._connection.toImpl(page).delegate._session
    const role = async (selector: string) => {
      const { root } = await session.send('DOM.getDocument')
      const { nodeId } = await session.send('DOM.querySelector', { nodeId: root.nodeId, selector })
      return (await session.send('DOM.getAccessibilityPropertiesForNode', { nodeId })).properties.role
    }
    assert.equal(await role('#rows'), 'list', 'rows that are the items')
    assert.equal(await role('#links'), 'list', 'rows that are links and buttons in the items')
    // The stand-in takes no room: the words start where the row does, and the row is as tall as its words.
    const row = await page.locator('#rows .list-row').first().evaluate((element) => {
      const { left, height } = element.getBoundingClientRect(), body = element.querySelector('.list-body')!.getBoundingClientRect(), { paddingTop, paddingBottom } = getComputedStyle(element)
      return { start: body.left - left, extra: height - body.height - parseFloat(paddingTop) - parseFloat(paddingBottom) }
    })
    assert.ok(Math.abs(row.start) < .5 && Math.abs(row.extra) < .5, JSON.stringify(row))
    if (await role('#bare') === 'list') console.log('WebKit no longer takes a list without markers away: the stand-ins in list.css can go')
  } finally { await page.close() }
})

test('a plain list\'s main link answers on its hairlines, a row with no body keeps its hairline, tabs fade where more wait, and a narrow card keeps its description wide', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 800 }, hasTouch: false })
  try {
    await page.setContent(`<div style="padding: 24px">
<ul class="list" id="plain" style="width: 320px">
  <li class="list-row" id="first"><span class="list-body"><span class="list-title"><a class="list-link" id="link" href="#">Q-1042 · Borealis</a></span><span class="list-description">$4,200</span></span><span class="list-end"><span class="badge">Sent</span></span></li>
  <li class="list-row" id="current"><span class="list-body"><span class="list-title"><a class="list-link" href="#" aria-current="true">Q-1041 · Atlas</a></span></span></li>
  <li class="list-row"><span class="list-body"><span class="list-title">Last</span></span></li>
</ul>
<ul class="list" style="width: 320px"><li class="list-row" id="bare"><a href="#">A row with no body</a></li><li class="list-row">Next</li></ul>
<nav class="tabs" id="tabs" style="width: 300px"><a class="tabs-item" href="#" aria-current="page">Overview</a><a class="tabs-item" href="#">Quotes</a><a class="tabs-item" href="#">Invoices</a><a class="tabs-item" href="#">Payments</a><a class="tabs-item" href="#">Customers</a><a class="tabs-item" href="#">Reports</a></nav>
<article class="card" style="width: 340px"><header class="card-header"><h3 class="card-title">Quotes</h3><p class="card-description" id="description">Twelve sent this month, three of them waiting for an answer.</p><a class="btn btn-sm card-action" id="action" href="#">View all</a></header></article>
<article class="card" style="width: 520px"><header class="card-header"><h3 class="card-title">Quotes</h3><p class="card-description" id="wide-description">Twelve sent this month.</p><a class="btn btn-sm card-action" id="wide-action" href="#">View all</a></header></article>
</div>`)
    await page.addStyleTag({ content: await readFile(new URL('../../dist/standalone.css', import.meta.url), 'utf8') })
    // The transitions the styles start as they arrive have to end; the fades that follow a scroll never do.
    await page.waitForTimeout(400)
    const style = (selector: string, property: string, pseudo?: string) => page.locator(selector).evaluate((element, [property, pseudo]) => getComputedStyle(element, pseudo ?? undefined).getPropertyValue(property!), [property, pseudo] as const)
    const box = (selector: string) => page.locator(selector).evaluate(element => { const r = element.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width } })

    // The row with a main link keeps its hairline and its words' edge; its tone reaches past the words.
    const list = await box('#plain')
    const words = await box('#first .list-title')
    const row = await box('#first')
    assert.ok(Math.abs(words.left - list.left) < .5, 'the words keep the edge the list starts on')
    assert.ok(row.left < list.left - 8, 'the row reaches into the room at its side')
    assert.equal(await style('#first', 'content', '::after'), '""', 'the hairline is drawn')
    const hairline = await page.locator('#first').evaluate(row => { const r = row.getBoundingClientRect(); const s = getComputedStyle(row, '::after'); return { start: parseFloat(s.left), end: r.width - parseFloat(s.left) - parseFloat(s.width) } })
    assert.ok(hairline.start >= 9 && hairline.end >= 9, JSON.stringify(hairline))
    assert.equal(await style('#first', 'background-color'), 'rgba(0, 0, 0, 0)')
    await page.locator('#link').hover()
    assert.notEqual(await style('#first', 'background-color'), 'rgba(0, 0, 0, 0)', 'the pointer\'s tone')
    assert.notEqual(await style('#current', 'background-color'), 'rgba(0, 0, 0, 0)', 'the current row keeps the tone')

    // A row with no list-body has no anchor: its hairline spans the row.
    const bare = await page.locator('#bare').evaluate(row => parseFloat(getComputedStyle(row, '::after').width))
    assert.ok(bare > 300, String(bare))

    // Tabs longer than their room fade at the end where more wait, and not at the start until they have scrolled.
    // The start counts how far the row has scrolled, and the mask takes the fade's width of it at most: the depths are
    // read from the mask itself.
    const fade = async () => page.locator('#tabs').evaluate((tabs) => {
      const [, start, end] = getComputedStyle(tabs).maskImage.match(/rgb\(0, 0, 0\) ([\d.]+px), rgb\(0, 0, 0\) (?:calc\(100% - ([\d.]+px)\)|100%)/) ?? []
      return [start, end ?? '0px']
    })
    assert.deepEqual(await fade(), ['0px', '24px'])
    await page.locator('#tabs').evaluate(tabs => { tabs.scrollLeft = tabs.scrollWidth })
    await page.waitForTimeout(100)
    assert.deepEqual(await fade(), ['24px', '0px'])

    // In a card of a phone's width the button moves under the description, which keeps the header's width.
    const description = await box('#description')
    const action = await box('#action')
    assert.ok(action.top >= description.bottom, 'the button stands under the words')
    assert.ok(description.width > 280, String(description.width))
    // In a wide card it stays beside the title.
    const wide = await box('#wide-action')
    const wideDescription = await box('#wide-description')
    assert.ok(wide.top < wideDescription.top, 'beside the title')
  } finally { await page.close() }
})
