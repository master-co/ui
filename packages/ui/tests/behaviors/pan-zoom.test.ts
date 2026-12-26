import { afterEach, test } from 'node:test'
import assert from '../assert.ts'
import { dom } from './dom.ts'
import { panZoom, type PanZoomOptions } from '../../behaviors/pan-zoom.js'

/**
 * happy-dom has no layout, so the test gives the view and the content their sizes: a view of 400 by 300 with a
 * padding of 20 at the corner of the window, and content of 720 by 520, which stands whole in it at half its size.
 * The content's rectangle follows the zoom that was written and the place the view was scrolled to.
 */
const markup = `<div class="pan-zoom">
  <div class="pan-zoom-view" role="region" tabindex="0" aria-label="Floor plan" style="padding: 20px">
    <div class="pan-zoom-content"><a href="#hall">Hall</a> <input aria-label="Room"></div>
  </div>
  <div class="toolbar pan-zoom-controls" role="toolbar" aria-label="Zoom">
    <button type="button" class="btn pan-zoom-out">Further</button>
    <button type="button" class="btn pan-zoom-actual"><span class="pan-zoom-level">100%</span></button>
    <button type="button" class="btn pan-zoom-in">Nearer</button>
    <button type="button" class="btn pan-zoom-fit">Fit</button>
  </div>
  <p class="pan-zoom-status" role="status"></p>
</div>`

const detaches: (() => void)[] = []
afterEach(() => { for (const detach of detaches.splice(0)) detach() })

function setup(options?: PanZoomOptions, { width = 720, height = 520, calm = true, html = markup } = {}) {
  const page = dom(html)
  const root = page.one<HTMLElement>('.pan-zoom'), view = page.one<HTMLElement>('.pan-zoom-view'), content = page.one<HTMLElement>('.pan-zoom-content')
  const zoom = () => Number(content.style.getPropertyValue('--pan-zoom') || 1)
  const size = { view: [400, 300], content: [width, height] }
  Object.defineProperty(page.window, 'matchMedia', { value: () => ({ matches: calm }), configurable: true })
  Object.defineProperties(view, { offsetWidth: { get: () => size.view[0] }, offsetHeight: { get: () => size.view[1] }, clientWidth: { get: () => size.view[0] }, clientHeight: { get: () => size.view[1] }, clientLeft: { value: 0 }, clientTop: { value: 0 } })
  Object.defineProperties(content, { offsetWidth: { get: () => size.content[0] }, offsetHeight: { get: () => size.content[1] } })
  const scroll = { left: 0, top: 0 }
  const reach = (at: 0 | 1) => Math.max(0, size.content[at] * zoom() + 40 - size.view[at])
  const to = (left: number, top: number) => { scroll.left = Math.min(reach(0), Math.max(0, left)); scroll.top = Math.min(reach(1), Math.max(0, top)) }
  Object.defineProperties(view, { scrollLeft: { get: () => scroll.left }, scrollTop: { get: () => scroll.top } })
  view.scrollBy = (({ left, top }: ScrollToOptions) => to(scroll.left + left!, scroll.top + top!)) as typeof view.scrollBy
  view.scrollTo = (({ left, top }: ScrollToOptions) => to(left!, top!)) as typeof view.scrollTo
  view.getBoundingClientRect = () => ({ left: 0, top: 0, width: size.view[0], height: size.view[1] }) as DOMRect
  content.getBoundingClientRect = () => {
    const wide = size.content[0] * zoom(), tall = size.content[1] * zoom()
    return { left: 20 + Math.max(0, (size.view[0] - 40 - wide) / 2) - scroll.left, top: 20 + Math.max(0, (size.view[1] - 40 - tall) / 2) - scroll.top, width: wide, height: tall } as DOMRect
  }
  const heard: string[] = []
  for (const type of ['input', 'change']) root.addEventListener(type, event => { if (event.target === root) heard.push(type) })
  const handle = panZoom(root, options)
  detaches.push(handle)
  const send = (type: string, init: Record<string, unknown> = {}, target: HTMLElement = view) => {
    const event = new (page.window as any).Event(type, { bubbles: true, cancelable: true })
    Object.assign(event, init)
    target.dispatchEvent(event)
    return event.defaultPrevented as boolean
  }
  const press = (selector: string) => page.click(page.one(selector))
  return { ...page, root, view, content, zoom, size, scroll, heard, handle, send, press, said: () => page.one('.pan-zoom-status').textContent, level: () => page.one('.pan-zoom-level').textContent }
}
const rest = () => new Promise(resolve => setTimeout(resolve, 240))

test('pan-zoom: the content starts whole in the view, never larger than it is', () => {
  const large = setup()
  assert.equal(large.zoom(), 0.5, 'the padding is taken off the room')
  assert.equal(large.level(), '50%')
  assert.equal(large.said(), '', 'nothing is said before the reader does something')
  assert.equal(large.handle.value, null, 'fitted')
  assert.deepEqual(large.heard, [])
  large.handle()
  const small = setup(undefined, { width: 100, height: 80 })
  assert.equal(small.zoom(), 1)
})

test('pan-zoom: the buttons go to the next round step, and the status and the root say so', () => {
  const { zoom, press, level, said, heard, handle } = setup()
  press('.pan-zoom-in')
  assert.equal(zoom(), 0.67, 'the steps are counted from where the content stands')
  assert.equal(level(), '67%')
  assert.equal(said(), '67%')
  assert.equal(handle.value, 0.67)
  assert.deepEqual(heard, ['input', 'change'])
  press('.pan-zoom-out')
  press('.pan-zoom-out')
  assert.equal(zoom(), 0.33)
  press('.pan-zoom-actual')
  assert.equal(zoom(), 1)
  press('.pan-zoom-fit')
  assert.equal(zoom(), 0.5)
  assert.equal(handle.value, null)
  assert.equal(said(), '50%')
})

test('pan-zoom: at either end the button is aria-disabled, keeps the focus and says nothing more', () => {
  const { one, document, zoom, press, heard } = setup({ min: 0.4, max: 1.1 })
  const nearer = one<HTMLButtonElement>('.pan-zoom-in'), further = one<HTMLButtonElement>('.pan-zoom-out')
  nearer.focus()
  for (let count = 0; count < 5; count++) press('.pan-zoom-in')
  assert.equal(zoom(), 1.1, 'the last step ends at max')
  assert.equal(nearer.getAttribute('aria-disabled'), 'true')
  assert.equal(document.activeElement, nearer as unknown)
  const count = heard.length
  press('.pan-zoom-in')
  assert.equal(heard.length, count)
  for (let count = 0; count < 5; count++) press('.pan-zoom-out')
  assert.equal(zoom(), 0.4)
  assert.equal(further.getAttribute('aria-disabled'), 'true')
  assert.equal(nearer.hasAttribute('aria-disabled'), false)
})

test('pan-zoom: content that fits only under min is still shown whole, and max holds the fit', () => {
  const huge = setup({ min: 0.5 }, { width: 3600, height: 2600 })
  assert.equal(huge.zoom(), 0.1)
  assert.equal(huge.one('.pan-zoom-out').getAttribute('aria-disabled'), 'true')
  huge.handle()
  assert.equal(setup({ max: 0.8 }, { width: 100, height: 80 }).zoom(), 0.8)
})

test('pan-zoom: + and - go a step, 0 fits and 1 is its own size; the browser\'s own keys and a field\'s are left alone', () => {
  const { one, view, key, zoom, handle } = setup()
  assert.equal(key(view, '+'), true)
  assert.equal(zoom(), 0.67)
  assert.equal(key(view, '='), true, 'the key + is on, with no Shift')
  assert.equal(zoom(), 0.8)
  assert.equal(key(view, '-'), true)
  assert.equal(zoom(), 0.67)
  assert.equal(key(view, '1'), true)
  assert.equal(zoom(), 1)
  assert.equal(key(view, '0'), true)
  assert.equal(handle.value, null)
  assert.equal(key(view, '+', { ctrlKey: true }), false)
  assert.equal(key(view, '-', { metaKey: true }), false)
  assert.equal(key(view, 'ArrowRight'), false, 'the arrows are the platform\'s')
  assert.equal(key(one('input'), '1'), false)
  assert.equal(zoom(), 0.5)
})

test('pan-zoom: the wheel zooms about the pointer while Control or Command is held, and scrolls without', async () => {
  const { content, send, zoom, handle, heard, said } = setup()
  const wheel = { deltaY: -20, deltaMode: 0, clientX: 300, clientY: 200 }
  assert.equal(send('wheel', wheel), false)
  assert.equal(zoom(), 0.5)
  const place = () => { const { left, top, width, height } = content.getBoundingClientRect(); return [(300 - left) / width, (200 - top) / height] }
  const before = place()
  for (let count = 0; count < 5; count++) assert.equal(send('wheel', { ...wheel, ctrlKey: true }), true)
  assert.equal(zoom(), 1.3591, 'a fifth of e for each turn')
  for (const [at, share] of place().entries()) assert.ok(Math.abs(share - before[at]) < 0.001, 'what was under the pointer is under it')
  assert.equal(send('wheel', { ...wheel, deltaY: 1000, metaKey: true }), true)
  assert.ok(zoom() > 1.08, 'one turn never goes further than a quarter')
  assert.deepEqual(heard, [], 'nothing is said while it turns')
  assert.equal(handle.value, null)
  await rest()
  assert.deepEqual(heard, ['input', 'change'])
  assert.equal(handle.value, zoom())
  assert.equal(said(), '109%')
})

test('pan-zoom: two fingers zoom by how far apart they are, about what is between them', () => {
  const { content, send, zoom, handle, heard } = setup()
  const touches = (apart: number) => ({ touches: [{ clientX: 200 - apart, clientY: 150 }, { clientX: 200 + apart, clientY: 150 }] })
  send('touchstart', { touches: [{ clientX: 200, clientY: 150 }] })
  assert.equal(send('touchmove', { touches: [{ clientX: 220, clientY: 150 }] }), false, 'one finger scrolls the view by itself')
  send('touchstart', touches(20))
  assert.equal(send('touchmove', touches(60)), true)
  assert.equal(zoom(), 1.5)
  const { left, width } = content.getBoundingClientRect()
  assert.ok(Math.abs((200 - left) / width - 0.5) < 0.001)
  assert.equal(send('gesturechange', { scale: 9, clientX: 200, clientY: 150 }), true, 'the page does not zoom')
  assert.equal(zoom(), 1.5, 'the same pinch is not taken twice')
  send('touchend', { touches: [] })
  assert.equal(handle.value, 1.5)
  assert.deepEqual(heard, ['input', 'change'])
})

test('pan-zoom: the pinch of a trackpad in Safari zooms by its scale', () => {
  const { send, zoom, handle } = setup()
  send('gesturestart', { scale: 1, clientX: 200, clientY: 150 })
  assert.equal(send('gesturechange', { scale: 3, clientX: 200, clientY: 150 }), true)
  assert.equal(zoom(), 1.5)
  send('gestureend', { scale: 3, clientX: 200, clientY: 150 })
  assert.equal(handle.value, 1.5)
})

test('pan-zoom: a mouse drags the content, a press that did not move stays a click', () => {
  const { one, view, press, pointer, click, scroll, document, handle } = setup()
  handle.value = 1
  view.scrollTo({ left: 100, top: 100 })
  const link = one<HTMLElement>('a')
  let followed = 0
  document.addEventListener('click', event => { if (!event.defaultPrevented) followed++ })
  const mouse = { pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1 }
  pointer(link, 'pointerdown', { ...mouse, clientX: 200, clientY: 150 })
  pointer(link, 'pointermove', { ...mouse, clientX: 201, clientY: 151 })
  assert.equal(scroll.left, 100, 'a hand is never quite still')
  pointer(link, 'pointermove', { ...mouse, clientX: 170, clientY: 160 })
  assert.deepEqual(scroll, { left: 130, top: 90 })
  pointer(link, 'pointerup', { ...mouse, buttons: 0, clientX: 170, clientY: 160 })
  click(link)
  assert.equal(followed, 0, 'the click a drag ends with opens nothing')
  pointer(link, 'pointerdown', { ...mouse, clientX: 200, clientY: 150 })
  pointer(link, 'pointerup', { ...mouse, buttons: 0, clientX: 200, clientY: 150 })
  click(link)
  assert.equal(followed, 1)
  press('.pan-zoom-in')
})

test('pan-zoom: a drag ends however it ends, and never begins on a field, with a finger or on a press that was taken', () => {
  const { one, view, pointer, scroll, handle } = setup()
  handle.value = 1
  view.scrollTo({ left: 100, top: 100 })
  const mouse = { pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1 }
  const moves = (target: HTMLElement, init: Record<string, unknown> = {}) => {
    const from = scroll.left
    pointer(target, 'pointerdown', { ...mouse, ...init, clientX: 200, clientY: 150 })
    pointer(target, 'pointermove', { ...mouse, ...init, clientX: 180, clientY: 150 })
    return scroll.left - from
  }
  assert.equal(moves(one('input')), 0)
  assert.equal(moves(view, { pointerType: 'touch' }), 0)
  assert.equal(moves(view, { button: 2 }), 0)
  one<HTMLElement>('a').addEventListener('pointerdown', event => event.preventDefault(), { once: true })
  assert.equal(moves(one('a')), 0)
  assert.equal(moves(view), 20)
  // The button came up where the page was not told of it.
  pointer(view, 'pointermove', { ...mouse, buttons: 0, clientX: 100, clientY: 150 })
  pointer(view, 'pointermove', { ...mouse, clientX: 90, clientY: 150 })
  assert.equal(scroll.left, 120)
  assert.equal(moves(view), 20)
  pointer(view, 'pointercancel', mouse)
  pointer(view, 'pointermove', { ...mouse, clientX: 90, clientY: 150 })
  assert.equal(scroll.left, 140)
})

test('pan-zoom: a step glides, a second press counts from where the first one ends', async () => {
  const { zoom, press, heard, handle } = setup(undefined, { calm: false })
  press('.pan-zoom-in')
  assert.equal(zoom(), 0.5, 'it has only begun')
  assert.equal(handle.value, null, 'a step on its way is not a value yet')
  press('.pan-zoom-in')
  await new Promise(resolve => setTimeout(resolve, 260))
  assert.equal(zoom(), 0.8)
  assert.deepEqual(heard, ['input', 'change'], 'once, at rest')
  assert.equal(handle.value, 0.8)
})

test('pan-zoom: value sets the zoom within its limits and null fits the content, and neither says anything', () => {
  const { zoom, handle, heard, level } = setup()
  handle.value = 2
  assert.equal(zoom(), 2)
  assert.equal(level(), '200%')
  handle.value = 40
  assert.equal(handle.value, 4)
  handle.value = Number.NaN
  assert.equal(handle.value, 4)
  handle.value = null
  assert.equal(zoom(), 0.5)
  assert.equal(handle.value, null)
  assert.deepEqual(heard, [])
})

test('pan-zoom: describe and the language of the page write the words', () => {
  const words = setup({ describe: zoom => `Drawn at ${zoom} of its size` })
  words.press('.pan-zoom-actual')
  assert.equal(words.said(), 'Drawn at 1 of its size')
  assert.equal(words.level(), '100%')
  words.handle()
  const german = setup(undefined, { html: `<div lang="de">${markup}</div>` })
  assert.equal(german.level(), '50\u00a0%')
})

test('pan-zoom: detach gives the content back to the page and leaves the keys alone', () => {
  const { content, view, key, press, one, handle } = setup({ max: 0.5 })
  assert.equal(one('.pan-zoom-in').getAttribute('aria-disabled'), 'true')
  handle()
  assert.equal(content.style.getPropertyValue('--pan-zoom'), '')
  assert.equal(one('.pan-zoom-in').hasAttribute('aria-disabled'), false)
  assert.equal(key(view, '+'), false)
  press('.pan-zoom-in')
  assert.equal(content.style.getPropertyValue('--pan-zoom'), '')
})

test('pan-zoom: without its parts it does nothing', () => {
  const { one } = dom('<div class="pan-zoom"></div>')
  const handle = panZoom(one('.pan-zoom'))
  handle.value = 2
  assert.equal(handle.value, null)
  handle()
})
