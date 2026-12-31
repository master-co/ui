import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { chromium, type Browser, type BrowserContextOptions, type Page } from 'playwright'
import { previews, render, serve } from './previews.ts'

/**
 * 2.5.7 Dragging Movements: what a drag does, presses that do not move do too, with a mouse and with a finger. The
 * behavior tests hold the arithmetic; this holds what only a browser does around a press: the focus it moves, the
 * mouse events it makes up after a tap, the capture and the click.
 */
let browser: Browser
before(async () => { browser = await chromium.launch() })
after(async () => { await browser?.close() })

const ways: [string, BrowserContextOptions, (page: Page, x: number, y: number) => Promise<void>][] = [
  ['a mouse', { viewport: { width: 1280, height: 900 } }, (page, x, y) => page.mouse.click(x, y)],
  ['a finger', { viewport: { width: 1024, height: 900 }, hasTouch: true, isMobile: true }, (page, x, y) => page.touchscreen.tap(x, y)],
]

type Press = (x: number, y: number) => Promise<void>
type Box = { x: number, y: number, width: number, height: number, midX: number, midY: number }

async function each(id: string, work: (page: Page, press: Press, box: (selector: string) => Promise<Box>, way: string) => Promise<void>) {
  const preview = previews().find(preview => preview.id === id)
  assert.ok(preview, id)
  for (const [name, options, act] of ways) {
    const context = await browser.newContext({ reducedMotion: 'reduce', ...options })
    try {
      const show = await serve(context)
      const page = await context.newPage()
      const errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      await show(page, render(preview))
      await page.waitForTimeout(150)
      const box = async (selector: string) => {
        const found = await page.locator(selector).first().boundingBox()
        assert.ok(found, selector)
        return { ...found, midX: found.x + found.width / 2, midY: found.y + found.height / 2 }
      }
      await work(page, (x, y) => act(page, x, y), box, name)
      assert.deepEqual(errors, [], name)
      assert.equal(await page.locator('[aria-busy="true"]').count(), 0, `${name}: nothing is still held`)
    } finally {
      await context.close()
    }
  }
}
const near = (actual: number, expected: number, message: string, by = 2) => assert.ok(Math.abs(actual - expected) <= by, `${message}: ${actual}, not ${expected}`)
const held = (page: Page) => page.locator('[aria-busy="true"]').count()

test('2.5.7: a splitter', () => each('components/splitter#default', async (page, press, box, way) => {
  const root = await box('.splitter')
  const line = await box('.splitter-handle')
  await press(line.midX, line.midY)
  assert.equal(await held(page), 1, way)
  await press(root.x + root.width * .6, root.y + root.height - 12)
  near((await box('.splitter-handle')).midX, root.x + root.width * .6, way)
}))

test('2.5.7: the width of a column', () => each('components/table#resize', async (page, press, box, way) => {
  const before = await box('.table-heading:has(.table-resize)')
  const handle = await box('.table-resize')
  const cell = await box('tbody .table-row:last-child .table-cell:nth-child(2)')
  await press(handle.midX, handle.midY)
  assert.equal(await held(page), 1, way)
  await press(handle.midX + 40, cell.midY)
  near((await box('.table-heading:has(.table-resize)')).width, before.width + 40, way)
}))

test('2.5.7: a panel and its size', () => each('components/panel#opened', async (page, press, box, way) => {
  const opener = await box('[commandfor="inspector"]')
  await press(opener.midX, opener.midY)
  await page.waitForTimeout(100)
  const handle = await box('.panel-handle')
  const start = await box('.panel')
  await press(handle.x + 80, handle.midY)
  assert.equal(await held(page), 0, `${way}: one press on the header is only a press`)
  await press(handle.x + 80, handle.midY)
  assert.equal(await held(page), 1, way)
  const to = { x: Math.max(100, start.x - 60), y: start.y + 90 }
  await press(to.x, to.y)
  const moved = await box('.panel')
  near(moved.x, Math.max(8, start.x + to.x - handle.x - 80), way)
  near(moved.y, start.y + to.y - handle.midY, way)
  await press(moved.x + moved.width - 6, moved.y + moved.height - 6)
  assert.equal(await held(page), 1, `${way}: the corner`)
  await press(moved.x + moved.width + 34, moved.y + moved.height + 24)
  near((await box('.panel')).width, moved.width + 40, way)
}))

test('2.5.7: a bar of a Gantt chart and its end', () => each('components/gantt#moving', async (page, press, box, way) => {
  const bar = '.gantt-bar[role="slider"]:not([aria-disabled="true"], [aria-readonly="true"], .gantt-milestone)'
  const value = () => page.locator(bar).first().evaluate(element => { const { style } = element.closest<HTMLElement>('.gantt-row')!; return [Number(style.getPropertyValue('--from')), Number(style.getPropertyValue('--to'))] })
  const [from, to] = await value()
  const start = await box(bar)
  const unit = start.width / (to - from)
  const ticks = await box('.gantt-ticks')
  await press(start.midX, start.midY)
  await press(start.midX, start.midY)
  assert.equal(await held(page), 1, way)
  await press(start.midX + unit, ticks.midY)
  assert.deepEqual(await value(), [from + 1, to + 1], way)
  await page.waitForTimeout(550)
  const now = await box(bar)
  await press(now.x + now.width - 3, now.midY)
  await press(now.x + now.width - 3, now.midY)
  await press(now.x + now.width - 3 + unit, ticks.midY)
  assert.deepEqual(await value(), [from + 1, to + 2], way)
}))

test('2.5.7: the size of a crop', () => each('components/cropper#default', async (page, press, box, way) => {
  const corner = '.cropper-handle-bottom.cropper-handle-right'
  const crop = await box('.cropper-box')
  const handle = await box(corner)
  await press(handle.midX, handle.midY)
  assert.equal(await held(page), 1, way)
  await press(crop.x + crop.width * .7, crop.y + crop.height * .7)
  const after = await box('.cropper-box')
  near(after.width, crop.width * .7, way)
  near(after.height, crop.height * .7, way)
  near(after.x, crop.x, way)
}))

test('2.5.7: a range of two values', () => each('components/range#distance', async (page, press, box, way) => {
  const values = () => page.locator('.range input').evaluateAll(inputs => inputs.map(input => Number((input as HTMLInputElement).value)))
  const track = await box('.range')
  const [, end] = await values()
  await press(track.x + track.width * .1, track.midY)
  const [first, still] = await values()
  assert.equal(still, end, way)
  assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('range-start')), true, way)
  await press(track.x + track.width * .95, track.midY)
  const [kept, last] = await values()
  assert.equal(kept, first, way)
  assert.ok(last > end, way)
  const [least, most] = await page.locator('.range-start').first().evaluate(input => [Number((input as HTMLInputElement).min), Number((input as HTMLInputElement).max || 100)])
  near(first, least + (most - least) * .1, way, 1)
}))

test('2.5.7: a row of a tree', () => each('components/tree#moving', async (page, press, box, way) => {
  const names = () => page.locator('.tree-item').evaluateAll(rows => rows.map(row => row.querySelector('.tree-label')!.textContent!.trim()))
  const before = await names()
  const last = page.locator('.tree-item:not([aria-disabled="true"], [draggable="false"]):has(.tree-handle)').last()
  const moving = (await last.locator('.tree-label').textContent())!.trim()
  const grip = (await last.locator('.tree-handle').boundingBox())!
  await press(grip.x + grip.width / 2, grip.y + grip.height / 2)
  assert.equal(await held(page), 1, way)
  assert.equal(await page.locator('.tree-item-carried').count(), 1, way)
  const first = await box('.tree-item')
  await press(first.midX, first.y + 3)
  const after = await names()
  assert.equal(after[0], moving, way)
  assert.deepEqual([...after].sort(), [...before].sort(), way)
  assert.equal(await page.evaluate(() => document.activeElement?.querySelector('.tree-label')?.textContent?.trim()), moving, `${way}: it has focus where it landed`)
}))

test('2.5.7: an event of a schedule and its end', () => each('components/schedule#editable', async (page, press, box, way) => {
  const id = await page.locator('.schedule-events button.schedule-event').first().getAttribute('value')
  const event = `.schedule-events button.schedule-event[value="${id}"]`
  const place = () => page.locator(event).first().evaluate(element => [Number(element.style.getPropertyValue('--start')), Number(element.style.getPropertyValue('--end'))])
  await page.locator(event).first().scrollIntoViewIfNeeded()
  const [from, to] = await place()
  const start = await box(event)
  const hour = start.height / (to - from)
  const by = (from + 1 + to - from) <= 18 ? 1 : -1
  await press(start.midX, start.y + 10)
  await press(start.midX, start.y + 10)
  assert.equal(await page.locator(`${event}[aria-busy="true"]`).count(), 1, way)
  await press(start.midX, start.y + 10 + hour * by)
  const moved = await place()
  assert.ok(Math.abs(moved[0] - from - by) <= .01 && Math.abs(moved[1] - to - by) <= .01, `${way}: ${moved}, from ${[from, to]}`)
}))
