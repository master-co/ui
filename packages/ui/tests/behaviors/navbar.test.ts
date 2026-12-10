import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dom } from './dom.ts'
import { navbar } from '../../behaviors/navbar.js'

/** happy-dom has no visualViewport: a test hands one in, panned as Safari pans it for a phone's keyboard. */
function setup() {
  const page = dom('<header class="navbar"><a class="navbar-brand" href="/">Acme</a></header>')
  const view = Object.assign(new page.window.EventTarget(), { offsetTop: 0, scale: 1 })
  Object.defineProperty(page.window, 'visualViewport', { value: view, configurable: true })
  const frames: (() => void)[] = []
  ;(globalThis as any).requestAnimationFrame = (callback: () => void) => frames.push(callback)
  ;(globalThis as any).cancelAnimationFrame = () => { frames.length = 0 }
  const flush = () => { while (frames.length) frames.shift()!() }
  const bar = page.one<HTMLElement>('.navbar')
  const offset = () => bar.style.getPropertyValue('--navbar-offset')
  const pan = (offsetTop: number, scale = 1) => {
    Object.assign(view, { offsetTop, scale })
    view.dispatchEvent(new page.window.Event('scroll'))
  }
  return { ...page, view, bar, offset, pan, flush }
}

test('navbar: the bar follows the page a keyboard has panned, once a frame, and lets go when it pans back', () => {
  const { bar, offset, pan, flush } = setup()
  const detach = navbar(bar)
  assert.equal(offset(), '', 'nothing is written at rest')
  pan(120.4)
  assert.equal(offset(), '', 'it waits for the frame')
  pan(184.6)
  flush()
  assert.equal(offset(), '185px', 'the last pan of the frame, in whole pixels')
  pan(0)
  flush()
  assert.equal(offset(), '', 'panned back, the property goes')
  pan(90)
  flush()
  detach()
  assert.equal(offset(), '', 'detaching takes it away')
})

test('navbar: a reader who zooms in moves past the bar, as on any page', () => {
  const { bar, offset, pan, flush } = setup()
  navbar(bar)
  pan(300, 2)
  flush()
  assert.equal(offset(), '')
})

test('navbar: without visualViewport it does nothing', () => {
  const page = dom('<header class="navbar"></header>')
  Object.defineProperty(page.window, 'visualViewport', { value: undefined, configurable: true })
  const bar = page.one<HTMLElement>('.navbar')
  const detach = navbar(bar)
  assert.equal(bar.style.getPropertyValue('--navbar-offset'), '')
  detach()
})
