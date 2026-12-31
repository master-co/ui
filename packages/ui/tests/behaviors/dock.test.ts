import { test } from 'node:test'
import assert from '../assert.ts'
import { dom } from './dom.ts'
import { dock } from '../../behaviors/dock.js'

/** happy-dom has no pointer and no :focus-visible of its own: a test says which tile each is on. */
function setup() {
  const page = dom(`<button id="before">Before</button><nav class="dock" aria-label="Apps">
    <a class="dock-item" href="/harbor"><span class="dock-label">Harbor</span></a>
    <a class="dock-item" href="/dunes"><span class="dock-label">Dunes</span></a>
  </nav>`)
  const root = page.one<HTMLElement>('.dock')
  const tiles = page.all<HTMLElement>('.dock-item')
  const on: { hover?: HTMLElement, focus?: HTMLElement } = {}
  const { matches } = page.window.Element.prototype as any
  const { querySelectorAll } = root
  for (const tile of tiles) tile.matches = (selector: string) => selector === ':hover' ? on.hover === tile : selector === ':focus-visible' ? on.focus === tile : matches.call(tile, selector)
  root.querySelectorAll = ((selector: string) => selector.includes(':hover') ? tiles.filter(tile => on.hover === tile || on.focus === tile) : querySelectorAll.call(root, selector)) as typeof root.querySelectorAll
  const escape = () => {
    const event = new page.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    document.body.dispatchEvent(event as unknown as Event)
    return event.defaultPrevented
  }
  const leave = (tile: HTMLElement, type: 'pointerleave' | 'focusout') => {
    if (type === 'pointerleave') on.hover = undefined
    else on.focus = undefined
    tile.dispatchEvent(new page.window.Event(type, { bubbles: type === 'focusout' }) as unknown as Event)
  }
  const label = (tile: HTMLElement) => tile.style.getPropertyValue('--dock-label')
  return { ...page, root, tiles, on, escape, leave, label }
}

test('dock: Escape puts away the label under the pointer until the pointer has left', () => {
  const { root, tiles, on, escape, leave, label } = setup()
  dock(root)
  assert.equal(escape(), false, 'with no label shown the key is left to the page')
  on.hover = tiles[0]
  assert.equal(escape(), true, 'the key that puts a label away closes nothing else')
  assert.deepEqual(tiles.map(label), ['0', ''])
  assert.equal(escape(), false, 'a second press is the page’s again')
  leave(tiles[0]!, 'pointerleave')
  assert.equal(label(tiles[0]!), '', 'the next visit shows it')
})

test('dock: a label put away stays so while either the pointer or the focus is on its tile', () => {
  const { root, tiles, on, escape, leave, label } = setup()
  dock(root)
  on.hover = on.focus = tiles[1]
  escape()
  leave(tiles[1]!, 'pointerleave')
  assert.equal(label(tiles[1]!), '0', 'the focus is still there')
  leave(tiles[1]!, 'focusout')
  assert.equal(label(tiles[1]!), '')
})

test('dock: removing the behavior shows a label that was put away, and leaves the key alone', () => {
  const { root, tiles, on, escape, label } = setup()
  const detach = dock(root)
  on.focus = tiles[0]
  escape()
  detach()
  assert.equal(label(tiles[0]!), '')
  assert.equal(escape(), false)
})
