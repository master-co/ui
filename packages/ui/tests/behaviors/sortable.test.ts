import { afterEach, test } from 'node:test'
import assert from '../assert.ts'
import { dom } from './dom.ts'
import { sortable } from '../../behaviors/sortable.js'

const thrown: unknown[] = []
afterEach(() => assert.deepEqual(thrown.splice(0), [], 'a listener threw'))

const item = (value: string, name: string, extra = '') => `<li class="list-row sortable-item" data-value="${value}">
    <button type="button" class="sortable-handle" aria-pressed="false" aria-label="Move ${name}"${extra}><svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="4" r="1" fill="currentColor" stroke="none"/><circle cx="10" cy="4" r="1" fill="currentColor" stroke="none"/><circle cx="6" cy="8" r="1" fill="currentColor" stroke="none"/><circle cx="10" cy="8" r="1" fill="currentColor" stroke="none"/><circle cx="6" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="10" cy="12" r="1" fill="currentColor" stroke="none"/></svg></button>
    <span class="list-body"><span class="list-title">${name}</span></span>
  </li>`

const markup = `<ol class="list sortable" aria-label="Priorities">
  ${item('onboarding', 'Onboarding')}
  ${item('billing', 'Billing')}
  ${item('search', 'Search')}
  ${item('exports', 'Exports')}
</ol>
<p class="sortable-status" role="status"></p>
<button type="button" id="elsewhere">Elsewhere</button>`

/** Let the moves, which wait for a transition or a promise, finish. */
const settle = () => new Promise(resolve => setTimeout(resolve, 0))

function setup(html = markup) {
  const page = dom(html)
  page.window.addEventListener('error', (event: any) => thrown.push(event.error ?? event.message))
  const root = page.one('.sortable')
  const heard: string[] = []
  root.addEventListener('change', () => heard.push('change'))
  const order = () => page.all('.sortable-item').map(each => each.getAttribute('data-value'))
  const handle = (value: string) => page.one<HTMLButtonElement>(`.sortable-item[data-value="${value}"] .sortable-handle`)
  const pressed = () => page.all('.sortable-handle[aria-pressed="true"]').map(each => each.closest('.sortable-item')!.getAttribute('data-value'))
  const status = page.one('.sortable-status')
  /** What the status region says once its pause is over. */
  const said = async () => {
    await new Promise(resolve => setTimeout(resolve, 450))
    return status.textContent
  }
  /** Enter on a handle: the browser clicks it, with no pointer. */
  const press = async (value: string) => {
    page.click(handle(value), { detail: 0 })
    await settle()
  }
  const key = async (value: string, name: string) => {
    const prevented = page.key(handle(value), name)
    await settle()
    return prevented
  }
  return { ...page, root, heard, order, handle, pressed, said, press, key }
}

test('sortable: Enter or Space picks an item up, and says so', async () => {
  const { root, handle, press, pressed, said } = setup()
  sortable(root)
  handle('billing').focus()
  await press('billing')
  assert.deepEqual(pressed(), ['billing'])
  assert.match(await said() ?? '', /^Billing, picked up at position 2 of 4\./)
})

test('sortable: the arrows move the item that is picked up, one place at a time, and stop at the ends', async () => {
  const { root, handle, press, key, order, said, heard, document } = setup()
  sortable(root)
  handle('billing').focus()
  await press('billing')
  assert.equal(await key('billing', 'ArrowDown'), true)
  assert.deepEqual(order(), ['onboarding', 'search', 'billing', 'exports'])
  assert.equal(document.activeElement, handle('billing'), 'the handle keeps focus')
  assert.equal(await said(), 'Billing, position 3 of 4.')
  await key('billing', 'ArrowDown')
  await key('billing', 'ArrowDown')
  assert.deepEqual(order(), ['onboarding', 'search', 'exports', 'billing'], 'it stops at the end')
  await key('billing', 'Home')
  assert.deepEqual(order(), ['billing', 'onboarding', 'search', 'exports'])
  await key('billing', 'End')
  await key('billing', 'ArrowUp')
  assert.deepEqual(order(), ['onboarding', 'search', 'billing', 'exports'])
  assert.deepEqual(heard, [], 'nothing is said to the page until the drop')
})

test('sortable: Enter or Space again drops it, dispatches change and says where', async () => {
  const { root, handle, press, key, pressed, said, heard } = setup()
  const order = sortable(root)
  handle('billing').focus()
  await press('billing')
  await key('billing', 'ArrowUp')
  await press('billing')
  assert.deepEqual(pressed(), [])
  assert.deepEqual(heard, ['change'])
  assert.deepEqual(order.value, ['billing', 'onboarding', 'search', 'exports'])
  assert.equal(await said(), 'Billing, dropped at position 1 of 4.')
})

test('sortable: Escape puts the item back where it was picked up', async () => {
  const { root, handle, press, key, order, pressed, said, heard } = setup()
  sortable(root)
  handle('search').focus()
  await press('search')
  await key('search', 'ArrowUp')
  await key('search', 'ArrowUp')
  assert.equal(await key('search', 'Escape'), true)
  await settle()
  assert.deepEqual(order(), ['onboarding', 'billing', 'search', 'exports'])
  assert.deepEqual(pressed(), [])
  assert.deepEqual(heard, [])
  assert.equal(await said(), 'Search, move cancelled. Back at position 3 of 4.')
})

test('sortable: leaving the handle drops the item', async () => {
  const { root, handle, press, key, pressed, heard, one } = setup()
  sortable(root)
  handle('exports').focus()
  await press('exports')
  await key('exports', 'ArrowUp')
  one<HTMLButtonElement>('#elsewhere').focus()
  assert.deepEqual(pressed(), [])
  assert.deepEqual(heard, ['change'])
})

test('sortable: arrows do nothing until an item is picked up', async () => {
  const { root, handle, key, order, pressed } = setup()
  sortable(root)
  handle('billing').focus()
  assert.equal(await key('billing', 'ArrowDown'), false)
  assert.deepEqual(pressed(), [])
  assert.deepEqual(order(), ['onboarding', 'billing', 'search', 'exports'])
})

test('sortable: without a drag, a press picks an item up, a press on another handle moves it there, and says so', async () => {
  const { root, handle, click, pointer, order, pressed, said, heard, document } = setup()
  sortable(root)
  click(handle('billing'), { detail: 1 })
  await settle()
  assert.deepEqual(pressed(), ['billing'])
  assert.equal(document.activeElement, handle('billing'), 'the handle takes focus, as a key\'s pick has it')
  assert.match(await said() ?? '', /^Billing, picked up at position 2 of 4\. Press the handle of another item/)
  const down = pointer(handle('exports'), 'pointerdown', { button: 0, isPrimary: true, pointerId: 1 })
  assert.equal(down, false, 'the press keeps focus on the handle picked up, so it is not dropped before the click')
  click(handle('exports'), { detail: 1 })
  await settle()
  assert.deepEqual(order(), ['onboarding', 'search', 'exports', 'billing'])
  assert.deepEqual(pressed(), [])
  assert.deepEqual(heard, ['change'])
  assert.equal(await said(), 'Billing, dropped at position 4 of 4.')
})

test('sortable: a press on the handle picked up drops it where it is', async () => {
  const { root, handle, click, order, pressed, heard } = setup()
  sortable(root)
  click(handle('search'), { detail: 1 })
  await settle()
  click(handle('search'), { detail: 1 })
  await settle()
  assert.deepEqual(pressed(), [])
  assert.deepEqual(order(), ['onboarding', 'billing', 'search', 'exports'])
  assert.deepEqual(heard, [])
})

test('sortable: the click a drag\'s release makes picks nothing up', async () => {
  const { root, handle, click, pointer, pressed, all, document, window } = setup()
  all<HTMLElement>('.sortable-item').forEach((each, index) => {
    each.getBoundingClientRect = () => ({ top: index * 40, bottom: index * 40 + 40, left: 0, right: 200, width: 200, height: 40 } as DOMRect)
  })
  sortable(root)
  pointer(handle('onboarding'), 'pointerdown', { button: 0, isPrimary: true, pointerId: 3, clientY: 20 })
  document.dispatchEvent(new window.PointerEvent('pointermove', { bubbles: true, pointerId: 3, clientY: 70 }) as any)
  document.dispatchEvent(new window.PointerEvent('pointerup', { bubbles: true, pointerId: 3, clientY: 70 }) as any)
  click(handle('onboarding'), { detail: 1 })
  await settle()
  assert.deepEqual(pressed(), [])
})

test('sortable: across, in sortable-row, ArrowRight and ArrowLeft move, and turn around from right to left', async () => {
  const { root, handle, press, key, order } = setup(markup.replace('class="list sortable"', 'class="list sortable sortable-row"'))
  sortable(root)
  handle('billing').focus()
  await press('billing')
  assert.equal(await key('billing', 'ArrowDown'), false)
  await key('billing', 'ArrowRight')
  assert.deepEqual(order(), ['onboarding', 'search', 'billing', 'exports'])
  ;(globalThis as any).getComputedStyle = () => ({ direction: 'rtl' })
  await key('billing', 'ArrowRight')
  assert.deepEqual(order(), ['onboarding', 'billing', 'search', 'exports'])
})

test('sortable: a disabled handle picks nothing up', async () => {
  const { root, press, pressed } = setup(markup.replace('aria-label="Move Search"', 'aria-label="Move Search" disabled'))
  sortable(root)
  await press('search')
  assert.deepEqual(pressed(), [])
})

/** Five items with the middle one locked: its handle is disabled. */
const lockedMarkup = `<ol class="list sortable" aria-label="Priorities">
  ${item('onboarding', 'Onboarding')}
  ${item('billing', 'Billing')}
  ${item('search', 'Search', ' disabled')}
  ${item('exports', 'Exports')}
  ${item('reports', 'Reports')}
</ol>
<p class="sortable-status" role="status"></p>
<button type="button" id="elsewhere">Elsewhere</button>`

test('sortable: a locked item keeps its place: an arrow that would cross it moves nothing and says which item is locked', async () => {
  const { root, handle, press, key, order, said, heard } = setup(lockedMarkup)
  sortable(root)
  handle('billing').focus()
  await press('billing')
  assert.equal(await key('billing', 'ArrowDown'), true, 'the key is the behavior\'s, though it moves nothing')
  assert.deepEqual(order(), ['onboarding', 'billing', 'search', 'exports', 'reports'])
  assert.equal(await said(), 'Billing, position 2 of 5. Search is locked: nothing moves past it.')
  await key('billing', 'ArrowUp')
  assert.deepEqual(order(), ['billing', 'onboarding', 'search', 'exports', 'reports'], 'it still moves among the items on its side')
  assert.equal(await said(), 'Billing, position 1 of 5.')
  await key('billing', 'ArrowUp')
  assert.equal(await said(), 'Billing, position 1 of 5.', 'at an end of the list nothing is said again')
  await press('billing')
  assert.deepEqual(heard, ['change'])
  handle('exports').focus()
  await press('exports')
  await key('exports', 'ArrowUp')
  assert.deepEqual(order(), ['billing', 'onboarding', 'search', 'exports', 'reports'], 'nor is it crossed from the other side')
  assert.equal(await said(), 'Exports, position 4 of 5. Search is locked: nothing moves past it.')
})

test('sortable: Home and End go as far as a locked item, and say that it stopped them', async () => {
  const { root, handle, press, key, order, said } = setup(lockedMarkup)
  sortable(root)
  handle('onboarding').focus()
  await press('onboarding')
  await key('onboarding', 'End')
  assert.deepEqual(order(), ['billing', 'onboarding', 'search', 'exports', 'reports'], 'the last place before the locked item')
  assert.equal(await said(), 'Onboarding, position 2 of 5. Search is locked: nothing moves past it.')
  await key('onboarding', 'Home')
  assert.deepEqual(order(), ['onboarding', 'billing', 'search', 'exports', 'reports'])
  assert.equal(await said(), 'Onboarding, position 1 of 5.', 'the start of the list is no locked item')
  await press('onboarding')
  handle('reports').focus()
  await press('reports')
  await key('reports', 'Home')
  assert.deepEqual(order(), ['onboarding', 'billing', 'search', 'reports', 'exports'], 'the first place after it')
  assert.equal(await said(), 'Reports, position 4 of 5. Search is locked: nothing moves past it.')
})

test('sortable: a press on a handle beyond a locked item sets the carried item down beside it', async () => {
  const { root, handle, click, order, pressed, said, heard } = setup(lockedMarkup)
  sortable(root)
  click(handle('onboarding'), { detail: 1 })
  await settle()
  click(handle('reports'), { detail: 1 })
  await settle()
  assert.deepEqual(order(), ['billing', 'onboarding', 'search', 'exports', 'reports'])
  assert.deepEqual(pressed(), [])
  assert.deepEqual(heard, ['change'])
  assert.equal(await said(), 'Onboarding, dropped at position 2 of 5. Search is locked: nothing moves past it.')
  // Already beside it: the press drops it where it is, changes nothing and still says why.
  click(handle('onboarding'), { detail: 1 })
  await settle()
  click(handle('exports'), { detail: 1 })
  await settle()
  assert.deepEqual(order(), ['billing', 'onboarding', 'search', 'exports', 'reports'])
  assert.deepEqual(heard, ['change'], 'a drop where it was picked up is no change')
  assert.equal(await said(), 'Onboarding, dropped at position 2 of 5. Search is locked: nothing moves past it.')
})

test('sortable: a drag stops against a locked item: the carried item goes no further, nothing beyond makes room, and the drop says why', async () => {
  const { root, handle, order, pressed, pointer, all, said, heard, document, window } = setup(lockedMarkup)
  const boxes = () => all<HTMLElement>('.sortable-item').forEach((each) => {
    each.getBoundingClientRect = () => {
      const index = all('.sortable-item').indexOf(each)
      return { top: index * 40, bottom: index * 40 + 40, left: 0, right: 200, width: 200, height: 40, x: 0, y: index * 40 } as DOMRect
    }
  })
  boxes()
  sortable(root)
  const grip = handle('onboarding')
  const carried = grip.closest<HTMLElement>('.sortable-item')!
  const offset = () => carried.style.getPropertyValue('--sortable-offset')
  const back = () => all('.sortable-item-back').map(each => each.getAttribute('data-value'))
  const move = (y: number) => document.dispatchEvent(new window.PointerEvent('pointermove', { bubbles: true, pointerId: 1, clientY: y }) as any)
  pointer(grip, 'pointerdown', { button: 0, isPrimary: true, pointerId: 1, clientY: 20 })
  move(50)
  assert.equal(offset(), '30px', 'short of the locked item it follows the pointer')
  assert.deepEqual(back(), [], 'Billing\'s middle is not passed yet')
  move(60)
  assert.equal(offset(), '40px', 'one place on is the last it may take: there it stays')
  assert.deepEqual(back(), ['billing'], 'held against the locked item, it takes the last place before it')
  move(170)
  assert.equal(offset(), '40px', 'however far the pointer goes on')
  assert.deepEqual(back(), ['billing'], 'and nothing beyond the locked item makes room')
  assert.deepEqual(all('.sortable-item-forward'), [])
  move(57)
  assert.equal(offset(), '37px')
  assert.deepEqual(back(), ['billing'], 'a pointer resting just off that line does not give the place back')
  move(50)
  assert.deepEqual(back(), [], 'a few pixels back, it does')
  move(170)
  document.dispatchEvent(new window.PointerEvent('pointerup', { bubbles: true, pointerId: 1, clientY: 170 }) as any)
  await settle()
  assert.deepEqual(order(), ['billing', 'onboarding', 'search', 'exports', 'reports'], 'the locked item is third, as it was')
  assert.deepEqual(pressed(), [])
  assert.deepEqual(heard, ['change'])
  assert.equal(await said(), 'Onboarding, dropped at position 2 of 5. Search is locked: nothing moves past it.')
})

test('sortable: a drag from beside a locked item toward it moves nothing and says why; let go short of it, the drop says only where', async () => {
  const { root, handle, order, pointer, all, said, heard, document, window } = setup(lockedMarkup)
  all<HTMLElement>('.sortable-item').forEach((each) => {
    each.getBoundingClientRect = () => {
      const index = all('.sortable-item').indexOf(each)
      return { top: index * 40, bottom: index * 40 + 40, left: 0, right: 200, width: 200, height: 40 } as DOMRect
    }
  })
  sortable(root)
  const move = (id: number, y: number) => document.dispatchEvent(new window.PointerEvent('pointermove', { bubbles: true, pointerId: id, clientY: y }) as any)
  // Exports stands right after the locked item: carried toward the start, it has nowhere to go.
  pointer(handle('exports'), 'pointerdown', { button: 0, isPrimary: true, pointerId: 2, clientY: 140 })
  move(2, 60)
  assert.equal(handle('exports').closest<HTMLElement>('.sortable-item')!.style.getPropertyValue('--sortable-offset'), '0px')
  assert.deepEqual(all('.sortable-item-forward'), [])
  document.dispatchEvent(new window.PointerEvent('pointerup', { bubbles: true, pointerId: 2, clientY: 60 }) as any)
  await settle()
  assert.deepEqual(order(), ['onboarding', 'billing', 'search', 'exports', 'reports'])
  assert.deepEqual(heard, [])
  assert.equal(await said(), 'Exports, position 4 of 5. Search is locked: nothing moves past it.')
  // Carried toward the end, where no item is locked, it goes as far as the pointer, as in any list.
  pointer(handle('exports'), 'pointerdown', { button: 0, isPrimary: true, pointerId: 3, clientY: 140 })
  move(3, 260)
  assert.equal(handle('exports').closest<HTMLElement>('.sortable-item')!.style.getPropertyValue('--sortable-offset'), '120px')
  document.dispatchEvent(new window.PointerEvent('pointerup', { bubbles: true, pointerId: 3, clientY: 260 }) as any)
  await settle()
  assert.deepEqual(order(), ['onboarding', 'billing', 'search', 'reports', 'exports'])
  assert.equal(await said(), 'Exports, dropped at position 5 of 5.')
})

test('sortable: across from right to left, a locked item stops the drag on the side the list runs to', async () => {
  const { root, handle, order, pointer, all, said, document, window } = setup(lockedMarkup.replace('class="list sortable"', 'class="list sortable sortable-row"'))
  // From right to left the first item is at the right: each is 60px wide, on a line 300px long.
  all<HTMLElement>('.sortable-item').forEach((each) => {
    each.getBoundingClientRect = () => {
      const index = all('.sortable-item').indexOf(each)
      return { left: 240 - index * 60, right: 300 - index * 60, top: 0, bottom: 40, width: 60, height: 40 } as DOMRect
    }
  })
  const computed = (globalThis as any).getComputedStyle
  ;(globalThis as any).getComputedStyle = (element: Element) => ({ ...computed(element), translate: 'none', direction: 'rtl' })
  sortable(root)
  const carried = handle('onboarding').closest<HTMLElement>('.sortable-item')!
  const move = (x: number) => document.dispatchEvent(new window.PointerEvent('pointermove', { bubbles: true, pointerId: 6, clientX: x }) as any)
  pointer(handle('onboarding'), 'pointerdown', { button: 0, isPrimary: true, pointerId: 6, clientX: 270 })
  move(100)
  assert.equal(carried.style.getPropertyValue('--sortable-offset'), '-60px', 'one place toward the left, the last before the locked item')
  assert.deepEqual(all('.sortable-item-back').map(each => each.getAttribute('data-value')), ['billing'])
  move(400)
  assert.equal(carried.style.getPropertyValue('--sortable-offset'), '130px', 'toward the start of the list, at the right, nothing holds it')
  move(100)
  document.dispatchEvent(new window.PointerEvent('pointerup', { bubbles: true, pointerId: 6, clientX: 100 }) as any)
  await settle()
  ;(globalThis as any).getComputedStyle = computed
  assert.deepEqual(order(), ['billing', 'onboarding', 'search', 'exports', 'reports'])
  assert.equal(await said(), 'Onboarding, dropped at position 2 of 5. Search is locked: nothing moves past it.')
})

test('sortable: the locked message is the page\'s to say, given the locked item\'s name and its place', async () => {
  const { root, handle, press, key, said } = setup(lockedMarkup)
  sortable(root, { messages: { locked: (name, position, count) => `${name}（第 ${position} 項，共 ${count} 項）已鎖定。` } })
  handle('billing').focus()
  await press('billing')
  await key('billing', 'ArrowDown')
  assert.equal(await said(), 'Billing, position 2 of 5. Search（第 3 項，共 5 項）已鎖定。')
})

test('sortable: setting value is the page\'s own order, which no lock holds', () => {
  const { root, order } = setup(lockedMarkup)
  const behavior = sortable(root)
  behavior.value = ['search', 'reports', 'exports', 'billing', 'onboarding']
  assert.deepEqual(order(), ['search', 'reports', 'exports', 'billing', 'onboarding'])
})

test('sortable: messages say it in the page\'s language', async () => {
  const { root, handle, press, said } = setup()
  sortable(root, { messages: { grab: (name, position, count) => `${name}：第 ${position} 項，共 ${count} 項` } })
  handle('billing').focus()
  await press('billing')
  assert.equal(await said(), 'Billing：第 2 項，共 4 項')
})

test('sortable: value is the order, and setting it puts the items in it, the same nodes, dispatching nothing', () => {
  const { root, order, heard, one } = setup()
  const handle = sortable(root)
  assert.deepEqual(handle.value, ['onboarding', 'billing', 'search', 'exports'])
  const search = one('.sortable-item[data-value="search"]')
  handle.value = ['search', 'exports', 'onboarding', 'billing']
  assert.deepEqual(order(), ['search', 'exports', 'onboarding', 'billing'])
  assert.equal(one('.sortable-item[data-value="search"]'), search)
  handle.value = ['billing']
  assert.deepEqual(order(), ['billing', 'search', 'exports', 'onboarding'], 'what the value leaves out keeps its order after it')
  assert.deepEqual(heard, [])
})

test('sortable: with move, the page moves the items, and the behavior waits for it', async () => {
  const { root, handle, press, key, order } = setup()
  const moves: [number, number][] = []
  sortable(root, {
    move: async (from, to) => {
      moves.push([from, to])
      await settle()
      const items = [...root.querySelectorAll('.sortable-item')]
      const [moved] = items.splice(from, 1)
      items.splice(to, 0, moved!)
      root.append(...items)
    },
  })
  handle('onboarding').focus()
  await press('onboarding')
  await key('onboarding', 'ArrowDown')
  await settle()
  assert.deepEqual(moves, [[0, 1]])
  assert.deepEqual(order(), ['billing', 'onboarding', 'search', 'exports'])
})

test('sortable: a handle the page rendered again gets focus back without the keyboard\'s ring after a press; after a key, as the browser gives it', async () => {
  const { root, handle, click, pointer, key, press, order, window } = setup()
  // The page renders the list again: every handle is a new node, and the one that was focused has lost it.
  sortable(root, {
    move: async (from, to) => {
      const items = [...root.querySelectorAll('.sortable-item')].map(each => each.cloneNode(true) as Element)
      const [moved] = items.splice(from, 1)
      items.splice(to, 0, moved!)
      for (const each of root.querySelectorAll('.sortable-item')) each.remove()
      root.prepend(...items)
    },
  })
  const asked: unknown[] = []
  const focus = window.HTMLElement.prototype.focus
  window.HTMLElement.prototype.focus = function (this: HTMLElement, options?: FocusOptions) {
    asked.push(options)
    focus.call(this, options)
  } as any
  // A press picks Billing up, and a press on the handle of Exports moves it there.
  pointer(handle('billing'), 'pointerdown', { button: 0, isPrimary: true, pointerId: 1 })
  click(handle('billing'), { detail: 1 })
  await settle()
  pointer(handle('exports'), 'pointerdown', { button: 0, isPrimary: true, pointerId: 1 })
  click(handle('exports'), { detail: 1 })
  await settle()
  await settle()
  assert.deepEqual(order(), ['onboarding', 'search', 'exports', 'billing'])
  assert.deepEqual(asked, [{ preventScroll: true, focusVisible: false }, { preventScroll: true, focusVisible: false }], 'the pick, then the handle rendered again')
  // The keys: Enter picks it up and an arrow moves it.
  asked.length = 0
  await key('billing', 'Enter')
  await press('billing')
  await key('billing', 'ArrowUp')
  await settle()
  assert.deepEqual(order(), ['onboarding', 'search', 'billing', 'exports'])
  assert.deepEqual(asked, [{ preventScroll: true }])
})

test('sortable: a drag moves the item once, on the release, and the items it passes make room on the way', async () => {
  const { root, handle, order, pressed, pointer, all, heard, document, window } = setup()
  // happy-dom has no layout: each item is 40px tall, one under the other.
  const boxes = () => all<HTMLElement>('.sortable-item').forEach((each) => {
    each.getBoundingClientRect = () => {
      const index = all('.sortable-item').indexOf(each)
      return { top: index * 40, bottom: index * 40 + 40, left: 0, right: 200, width: 200, height: 40, x: 0, y: index * 40 } as DOMRect
    }
  })
  boxes()
  sortable(root)
  const grip = handle('onboarding')
  const making = () => [all('.sortable-item-back').map(each => each.getAttribute('data-value')), all('.sortable-item-forward').map(each => each.getAttribute('data-value'))]
  pointer(grip, 'pointerdown', { button: 0, isPrimary: true, pointerId: 1, clientY: 20 })
  const move = (y: number) => document.dispatchEvent(new window.PointerEvent('pointermove', { bubbles: true, pointerId: 1, clientY: y }) as any)
  move(22)
  assert.deepEqual(pressed(), [], 'a few pixels is still a press')
  move(70)
  assert.deepEqual(pressed(), ['onboarding'])
  assert.equal(root.style.getPropertyValue('--sortable-size'), '40px', 'the room is the item with the gap after it')
  assert.equal(grip.closest<HTMLElement>('.sortable-item')!.style.getPropertyValue('--sortable-offset'), '50px')
  assert.deepEqual(making(), [['billing'], []], 'Billing makes room toward the start')
  move(150)
  assert.deepEqual(making(), [['billing', 'search', 'exports'], []])
  move(10)
  assert.deepEqual(making(), [[], []], 'back over its own place, nothing makes room')
  move(150)
  assert.deepEqual(order(), ['onboarding', 'billing', 'search', 'exports'], 'no node moves until the release')
  document.dispatchEvent(new window.PointerEvent('pointerup', { bubbles: true, pointerId: 1, clientY: 150 }) as any)
  await settle()
  assert.deepEqual(order(), ['billing', 'search', 'exports', 'onboarding'])
  assert.deepEqual(making(), [[], []])
  assert.equal(grip.closest<HTMLElement>('.sortable-item')!.style.getPropertyValue('--sortable-offset'), '')
  assert.equal(root.style.getPropertyValue('--sortable-size'), '')
  assert.equal(root.hasAttribute('aria-busy'), false, 'the list is busy only while the items change places')
  assert.deepEqual(pressed(), [])
  assert.deepEqual(heard, ['change'])
})

test('sortable: carried toward the start, the items it passes make room toward the end', () => {
  const { root, handle, pointer, all, document, window } = setup()
  all<HTMLElement>('.sortable-item').forEach((each, index) => {
    each.getBoundingClientRect = () => ({ top: index * 40, bottom: index * 40 + 40, left: 0, right: 200, width: 200, height: 40 } as DOMRect)
  })
  sortable(root)
  pointer(handle('exports'), 'pointerdown', { button: 0, isPrimary: true, pointerId: 2, clientY: 140 })
  document.dispatchEvent(new window.PointerEvent('pointermove', { bubbles: true, pointerId: 2, clientY: 50 }) as any)
  assert.deepEqual(all('.sortable-item-forward').map(each => each.getAttribute('data-value')), ['billing', 'search'])
  assert.deepEqual(all('.sortable-item-back'), [])
  document.dispatchEvent(new window.PointerEvent('pointercancel', { bubbles: true, pointerId: 2 }) as any)
  assert.deepEqual(all('.sortable-item-forward'), [], 'a cancelled drag takes the room away')
})

test('sortable: a pointer resting on the line between two places does not make them trade back and forth', () => {
  const { root, handle, pointer, all, document, window } = setup()
  all<HTMLElement>('.sortable-item').forEach((each, index) => {
    each.getBoundingClientRect = () => ({ top: index * 40, bottom: index * 40 + 40, left: 0, right: 200, width: 200, height: 40 } as DOMRect)
  })
  sortable(root)
  const back = () => all('.sortable-item-back').map(each => each.getAttribute('data-value'))
  const move = (y: number) => document.dispatchEvent(new window.PointerEvent('pointermove', { bubbles: true, pointerId: 4, clientY: y }) as any)
  pointer(handle('onboarding'), 'pointerdown', { button: 0, isPrimary: true, pointerId: 4, clientY: 20 })
  // Billing's middle is at 60: the carried middle has to pass it by a few pixels to take its place.
  move(58)
  move(62)
  assert.deepEqual(back(), [], 'just past the middle is not yet past it')
  move(68)
  assert.deepEqual(back(), ['billing'])
  move(58)
  assert.deepEqual(back(), ['billing'], 'and just back over it does not give the place back')
  move(52)
  assert.deepEqual(back(), [])
  document.dispatchEvent(new window.PointerEvent('pointercancel', { bubbles: true, pointerId: 4 }) as any)
})

test('sortable: an item still gliding aside is measured where it stands in the layout, not where it has got to', () => {
  const { root, handle, pointer, all, document, window } = setup()
  // Billing is 30px into a glide back from the last drag: its box is drawn 30px lower than its place.
  all<HTMLElement>('.sortable-item').forEach((each, index) => {
    const drawn = each.getAttribute('data-value') === 'billing' ? 30 : 0
    each.getBoundingClientRect = () => ({ top: index * 40 + drawn, bottom: index * 40 + 40 + drawn, left: 0, right: 200, width: 200, height: 40 } as DOMRect)
  })
  const computed = (globalThis as any).getComputedStyle
  ;(globalThis as any).getComputedStyle = (element: Element) => ({ ...computed(element), translate: element.getAttribute('data-value') === 'billing' ? '0px 30px' : 'none', direction: 'ltr' })
  sortable(root)
  pointer(handle('onboarding'), 'pointerdown', { button: 0, isPrimary: true, pointerId: 5, clientY: 20 })
  document.dispatchEvent(new window.PointerEvent('pointermove', { bubbles: true, pointerId: 5, clientY: 70 }) as any)
  assert.equal(root.style.getPropertyValue('--sortable-size'), '40px', 'the room is measured in the layout too')
  assert.deepEqual(all('.sortable-item-back').map(each => each.getAttribute('data-value')), ['billing'], 'past Billing\'s middle in the layout, 60, though it is drawn at 90')
  document.dispatchEvent(new window.PointerEvent('pointercancel', { bubbles: true, pointerId: 5 }) as any)
})

test('sortable: Escape during a drag puts the item back', async () => {
  const { root, handle, order, pressed, pointer, all, heard, document, window } = setup()
  all<HTMLElement>('.sortable-item').forEach((each, index) => {
    each.getBoundingClientRect = () => ({ top: index * 40, bottom: index * 40 + 40, left: 0, right: 200, width: 200, height: 40 } as DOMRect)
  })
  sortable(root)
  pointer(handle('search'), 'pointerdown', { button: 0, isPrimary: true, pointerId: 3, clientY: 100 })
  document.dispatchEvent(new window.PointerEvent('pointermove', { bubbles: true, pointerId: 3, clientY: 10 }) as any)
  assert.deepEqual(pressed(), ['search'])
  document.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Escape' }) as any)
  assert.deepEqual(pressed(), [])
  assert.deepEqual(order(), ['onboarding', 'billing', 'search', 'exports'])
  assert.deepEqual(all('.sortable-item-back, .sortable-item-forward'), [], 'the items that made room step back')
  assert.deepEqual(heard, [])
})

test('sortable: detach removes the listeners', async () => {
  const { root, handle, press, pressed } = setup()
  sortable(root)()
  await press('billing')
  assert.deepEqual(pressed(), [])
  void handle
})

/* What a move leaves behind when it fails, never ends or is cut short. */

test('sortable: a press whose release never came is over once the mouse moves with no button down', () => {
  const { root, pointer, document, window, handle, pressed } = setup()
  const detach = sortable(root)
  pointer(handle('billing'), 'pointerdown', { button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse', clientY: 60 })
  document.dispatchEvent(new window.PointerEvent('pointermove', { bubbles: true, pointerId: 1, pointerType: 'mouse', buttons: 0, clientY: 120 }) as any)
  assert.deepEqual(pressed(), [], 'nothing is carried')
  // The next press is heard, and with the button held it carries.
  pointer(handle('search'), 'pointerdown', { button: 0, isPrimary: true, pointerId: 2, pointerType: 'mouse', clientY: 110 })
  document.dispatchEvent(new window.PointerEvent('pointermove', { bubbles: true, pointerId: 2, pointerType: 'mouse', buttons: 1, clientY: 150 }) as any)
  assert.deepEqual(pressed(), ['search'])
  // The drag is still under way: detaching ends it, and the frame it waits for.
  detach()
})

test('sortable: detaching lets go of an item that is picked up or carried', async () => {
  const { root, pointer, document, window, handle, press, pressed } = setup()
  let detach = sortable(root)
  handle('billing').focus()
  await press('billing')
  assert.deepEqual(pressed(), ['billing'])
  detach()
  assert.deepEqual(pressed(), [], 'the handle the keys held lets go')
  detach = sortable(root)
  pointer(handle('search'), 'pointerdown', { button: 0, isPrimary: true, pointerId: 3, clientY: 110 })
  document.dispatchEvent(new window.PointerEvent('pointermove', { bubbles: true, pointerId: 3, clientY: 150 }) as any)
  assert.deepEqual(pressed(), ['search'])
  detach()
  assert.deepEqual(pressed(), [], 'and so does the one a pointer carried')
  assert.equal((root as HTMLElement).style.getPropertyValue('--sortable-size'), '', 'with the room it had measured')
})

const row = (value: string, name: string) => `<tr class="table-row sortable-item" data-value="${value}">
      <td class="table-cell"><button type="button" class="sortable-handle" aria-pressed="false" aria-label="Move ${name}"><svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="6" cy="4" r="1" fill="currentColor"/></svg></button></td>
      <td class="table-cell table-primary">${name}</td>
    </tr>`

const table = `<table class="table">
  <thead><tr class="table-row"><th class="table-heading"><span class="sr-only">Order</span></th><th class="table-heading">Item</th></tr></thead>
  <tbody class="sortable" id="design">${row('brief', 'Brief')}${row('sketch', 'Sketch')}${row('review', 'Review')}</tbody>
  <tbody class="sortable" id="build">${row('scaffold', 'Scaffold')}${row('ship', 'Ship')}</tbody>
</table>
<p class="sortable-status" role="status"></p>`

test('sortable: the bodies of a table are lists of their own, and the status after the table says their moves', async () => {
  const { one, all, document } = setup(table)
  const design = one<HTMLElement>('#design')
  const build = one<HTMLElement>('#build')
  const first = sortable(design)
  const second = sortable(build)
  const order = (body: HTMLElement) => [...body.querySelectorAll('.sortable-item')].map(each => each.getAttribute('data-value'))
  const grip = (value: string) => one<HTMLButtonElement>(`[data-value="${value}"] .sortable-handle`)
  grip('sketch').focus()
  grip('sketch').dispatchEvent(new document.defaultView!.MouseEvent('click', { bubbles: true, detail: 0 }) as any)
  assert.deepEqual(all('.sortable-handle[aria-pressed="true"]').map(each => each.closest('.sortable-item')!.getAttribute('data-value')), ['sketch'])
  const key = (name: string) => grip('sketch').dispatchEvent(new document.defaultView!.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }) as any)
  key('End')
  await settle()
  assert.deepEqual(order(design), ['brief', 'review', 'sketch'], 'End is the end of its own body')
  assert.deepEqual(order(build), ['scaffold', 'ship'], 'the other body keeps its order')
  await new Promise(resolve => setTimeout(resolve, 450))
  assert.equal(one('.sortable-status').textContent, 'Sketch, position 3 of 3.', 'a body cannot hold the status, so it stands after the table')
  key('Escape')
  await settle()
  assert.deepEqual(order(design), ['brief', 'sketch', 'review'])
  assert.deepEqual(first.value, ['brief', 'sketch', 'review'])
  assert.deepEqual(second.value, ['scaffold', 'ship'])
  first()
  second()
})

test('sortable: a page that scrolls under a pointer holding still keeps the carried item under it', () => {
  const { root, handle, pointer, all, document, window } = setup()
  // The page scrolls by moving every box up; the list's own box goes with them.
  let scrolled = 0
  root.getBoundingClientRect = () => ({ top: -scrolled, bottom: 160 - scrolled, left: 0, right: 200, width: 200, height: 160 } as DOMRect)
  all<HTMLElement>('.sortable-item').forEach((each, index) => {
    each.getBoundingClientRect = () => ({ top: index * 40 - scrolled, bottom: index * 40 + 40 - scrolled, left: 0, right: 200, width: 200, height: 40 } as DOMRect)
  })
  const detach = sortable(root)
  const carried = handle('onboarding').closest<HTMLElement>('.sortable-item')!
  const back = () => all('.sortable-item-back').map(each => each.getAttribute('data-value'))
  try {
    pointer(handle('onboarding'), 'pointerdown', { button: 0, isPrimary: true, pointerId: 6, clientY: 20 })
    document.dispatchEvent(new window.PointerEvent('pointermove', { bubbles: true, pointerId: 6, clientY: 30 }) as any)
    assert.equal(carried.style.getPropertyValue('--sortable-offset'), '10px')
    assert.deepEqual(back(), [])
    // The wheel scrolls the page 60px while the pointer holds still: the item is carried 60px further down the list.
    scrolled = 60
    document.dispatchEvent(new window.Event('scroll') as any)
    assert.equal(carried.style.getPropertyValue('--sortable-offset'), '70px')
    assert.deepEqual(back(), ['billing'], 'and the place it would land in follows')
  } finally {
    // Its frame would keep the runner alive.
    detach()
  }
})

/** Lay the items out 40 apart, and give the pointer's moves and release, which the document hears. */
function dragging(html?: string) {
  const page = setup(html)
  page.all<HTMLElement>('.sortable-item').forEach((each, index) => {
    each.getBoundingClientRect = () => ({ top: index * 40, bottom: index * 40 + 40, left: 0, right: 200, width: 200, height: 40 } as DOMRect)
  })
  const take = (value: string, clientY: number) => page.pointer(page.handle(value), 'pointerdown', { button: 0, isPrimary: true, pointerId: 1, clientY })
  const send = (type: string, clientY = 0) => page.document.dispatchEvent(new page.window.PointerEvent(type, { bubbles: true, pointerId: 1, clientY }) as any)
  return { ...page, take, send }
}

test('sortable: setting value during a drag or while an item is picked up ends the move first', async () => {
  const { root, handle, order, pressed, heard, take, send, press, key, all } = dragging()
  const list = sortable(root)
  take('onboarding', 20)
  send('pointermove', 120)
  assert.deepEqual(pressed(), ['onboarding'])
  list.value = ['exports', 'search', 'billing', 'onboarding']
  assert.deepEqual(pressed(), [], 'the drag is over')
  assert.deepEqual(all('.sortable-item-back, .sortable-item-forward'), [])
  send('pointerup', 120)
  await settle()
  assert.deepEqual([order(), heard], [['exports', 'search', 'billing', 'onboarding'], []])
  handle('search').focus()
  await press('search')
  await key('search', 'ArrowDown')
  list.value = ['onboarding', 'billing', 'search', 'exports']
  assert.deepEqual(pressed(), [])
  await key('search', 'Escape')
  assert.deepEqual([order(), heard], [['onboarding', 'billing', 'search', 'exports'], []], 'Escape has nothing left to put back')
})

test('sortable: an item already in its place is not inserted again, so what it holds keeps focus', () => {
  const { root, handle, order, document } = setup()
  const list = sortable(root)
  const moved: string[] = []
  const insert = root.insertBefore.bind(root)
  root.insertBefore = ((node: any, before: any) => { moved.push(node.getAttribute('data-value')); return insert(node, before) }) as any
  ;(root as any).moveBefore = undefined
  handle('onboarding').focus()
  list.value = ['onboarding', 'search', 'billing', 'exports']
  assert.deepEqual(order(), ['onboarding', 'search', 'billing', 'exports'])
  assert.deepEqual(moved, ['search'])
  assert.equal(document.activeElement, handle('onboarding'))
})

test('sortable: Space on a handle the pointer is dragging picks nothing up', async () => {
  const { root, order, pressed, heard, take, send, press, key } = dragging()
  sortable(root)
  take('onboarding', 20)
  send('pointermove', 70)
  await press('onboarding')
  send('pointerup', 70)
  await settle()
  assert.deepEqual(order(), ['billing', 'onboarding', 'search', 'exports'])
  assert.deepEqual([pressed(), heard], [[], ['change']])
  await key('onboarding', 'ArrowDown')
  assert.deepEqual(order(), ['billing', 'onboarding', 'search', 'exports'], 'nothing is held after the release')
})

test('sortable: Escape and Enter wait for the move an arrow began', async () => {
  for (const [name, expected, events] of [['Escape', ['onboarding', 'billing', 'search', 'exports'], []], ['Enter', ['onboarding', 'search', 'billing', 'exports'], ['change']]] as const) {
    const { root, handle, order, pressed, heard, press, key } = setup()
    const waiting: (() => void)[] = []
    sortable(root, {
      move: (from, to) => new Promise<void>((resolve) => {
        waiting.push(() => {
          const list = [...root.querySelectorAll('.sortable-item')]
          const [moved] = list.splice(from, 1)
          list.splice(to, 0, moved)
          root.append(...list)
          resolve()
        })
      }),
    })
    handle('billing').focus()
    await press('billing')
    await key('billing', 'ArrowDown')
    if (name === 'Escape') await key('billing', 'Escape')
    else await press('billing')
    while (waiting.length) {
      waiting.shift()!()
      await settle()
    }
    assert.deepEqual([order(), pressed(), heard], [[...expected], [], [...events]], name)
  }
})

test('sortable: let go before its move has finished gliding, the list stays busy until the glide of the last move ends', async (t) => {
  const { root, handle, press, key, order, pressed, heard } = setup()
  // A view transition scoped to the list, as a browser runs one: the change is made in a task after the call, once the
  // first picture is taken, the next transition cuts the glide of the one before it short, and otherwise the glide
  // ends when the test says so.
  let end = () => {}
  ;(root as any).startViewTransition = (change: () => unknown) => {
    end()
    const updateCallbackDone = new Promise(resolve => setTimeout(resolve, 0)).then(change)
    const finished = new Promise<void>((resolve) => { end = resolve })
    return { updateCallbackDone, ready: updateCallbackDone, finished }
  }
  const before = Object.getOwnPropertyDescriptor(globalThis, 'CSS')
  Object.defineProperty(globalThis, 'CSS', { value: { supports: () => true }, configurable: true, writable: true })
  t.after(() => { before ? Object.defineProperty(globalThis, 'CSS', before) : delete (globalThis as any).CSS })
  const busy = () => root.getAttribute('aria-busy')
  sortable(root)
  handle('billing').focus()
  await press('billing')
  await key('billing', 'ArrowDown')
  await press('billing')
  assert.deepEqual([order(), pressed(), heard], [['onboarding', 'search', 'billing', 'exports'], [], ['change']], 'it is dropped at once')
  assert.equal(busy(), 'true', 'the stylesheet still holds the items for the glide')
  await press('billing')
  await key('billing', 'ArrowUp')
  await press('billing')
  assert.deepEqual([order(), pressed(), heard], [['onboarding', 'billing', 'search', 'exports'], [], ['change', 'change']])
  assert.equal(busy(), 'true', 'the glide that was cut short does not end the one that runs')
  end()
  await settle()
  assert.equal(busy(), null)
})

test('sortable: a picked item taken out of the list is let go, and the next press picks up afresh', async () => {
  const { root, one, handle, pressed, press, take, send } = dragging()
  sortable(root)
  await press('billing')
  one('.sortable-item[data-value="billing"]').remove()
  take('search', 100)
  send('pointermove', 110)
  assert.deepEqual(pressed(), ['search'], 'a drag begins')
  send('pointercancel')
  await press('exports')
  assert.deepEqual(pressed(), ['exports'])
  void handle
})

test('sortable: items added or taken away during a drag leave the carried item where it was', async () => {
  const { root, one, order, heard, take, send } = dragging()
  sortable(root)
  take('onboarding', 20)
  send('pointermove', 110)
  one('.sortable-item[data-value="billing"]').remove()
  send('pointerup', 110)
  await settle()
  assert.deepEqual([order(), heard], [['onboarding', 'search', 'exports'], []])
})

test('sortable: a hidden item is passed over by the keys and is not counted', async () => {
  const { root, one, handle, order, press, key, said } = setup()
  one<HTMLElement>('.sortable-item[data-value="billing"]').hidden = true
  sortable(root)
  handle('onboarding').focus()
  await press('onboarding')
  await key('onboarding', 'ArrowDown')
  assert.deepEqual(order(), ['billing', 'search', 'onboarding', 'exports'], 'one press is one place seen')
  assert.equal(await said(), 'Onboarding, position 2 of 3.')
  await key('onboarding', 'ArrowUp')
  assert.equal(await said(), 'Onboarding, position 1 of 3.')
})

test('sortable: a drag past a hidden item makes the room of the shown ones', async () => {
  const { root, one, all, order, take, send } = dragging()
  one<HTMLElement>('.sortable-item[data-value="billing"]').hidden = true
  const shown = all<HTMLElement>('.sortable-item').filter(each => !each.hidden)
  shown.forEach((each, index) => { each.getBoundingClientRect = () => ({ top: 400 + index * 40, bottom: 440 + index * 40, left: 0, right: 200, width: 200, height: 40 } as DOMRect) })
  one<HTMLElement>('.sortable-item[data-value="billing"]').getBoundingClientRect = () => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 } as DOMRect)
  sortable(root)
  take('onboarding', 420)
  send('pointermove', 426)
  assert.equal((root as HTMLElement).style.getPropertyValue('--sortable-size'), '40px')
  assert.deepEqual(all('.sortable-item-back, .sortable-item-forward'), [], 'nothing has been passed yet')
  send('pointermove', 470)
  send('pointerup', 470)
  await settle()
  assert.deepEqual(order(), ['billing', 'search', 'onboarding', 'exports'])
})

test('sortable: a window that loses focus does not drop the item the keys hold', async () => {
  const { root, handle, press, pressed, document, window } = setup()
  sortable(root)
  handle('billing').focus()
  await press('billing')
  document.hasFocus = () => false
  handle('billing').dispatchEvent(new window.FocusEvent('focusout', { bubbles: true }) as any)
  assert.deepEqual(pressed(), ['billing'])
})

test('sortable: in a shadow root the handle keeps focus as the keys move its item', async () => {
  const page = dom('<div id="host"></div>')
  const shadow = page.one('#host').attachShadow({ mode: 'open' })
  shadow.innerHTML = markup
  const root = shadow.querySelector('.sortable') as unknown as HTMLElement
  const handle = sortable(root)
  const grip = root.querySelector<HTMLButtonElement>('[data-value="billing"] .sortable-handle')!
  grip.focus()
  page.click(grip, { detail: 0 })
  await settle()
  page.key(grip, 'ArrowDown')
  await settle()
  assert.deepEqual(handle.value, ['onboarding', 'search', 'billing', 'exports'])
  assert.equal(shadow.activeElement === grip, true)
})
