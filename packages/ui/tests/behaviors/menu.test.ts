import { afterEach, test } from 'node:test'
import assert from '../assert.ts'
import { dom } from './dom.ts'
import { contextMenu, menu } from '../../behaviors/menu.js'

/** happy-dom catches what a listener throws and reports it on the window; a test must not pass over it. */
const thrown: unknown[] = []
afterEach(() => assert.deepEqual(thrown.splice(0), [], 'a listener threw'))

/**
 * The menu's behavior moves focus: to the first item when the menu opens, and through the items with the
 * keys. The markup is the contract's example with a disabled item, a hidden one, checkable label items and
 * a submenu. happy-dom does not return focus to the button when a popover closes, so nothing here asserts it.
 */
const markup = (attributes = '') => `<button type="button" class="btn" id="project" popovertarget="project-menu">Project</button>

<div id="project-menu" popover class="menu" ${attributes}>
  <button type="button" class="menu-item" id="rename" popovertarget="project-menu" popovertargetaction="hide">Rename <span class="menu-shortcut">⌘R</span></button>
  <button type="button" class="menu-item" id="duplicate" popovertarget="project-menu" popovertargetaction="hide">Duplicate</button>
  <button type="button" class="menu-item" id="transfer" disabled>Transfer</button>
  <a class="menu-item" id="settings" href="/settings">Settings</a>
  <a class="menu-item" id="billing" aria-disabled="true">Billing</a>
  <button type="button" class="menu-item" id="share" hidden>Share</button>
  <hr class="menu-separator">
  <div class="menu-label">Show</div>
  <label class="menu-item" id="archived"><input type="checkbox" class="menu-input" id="archived-input" checked>Archived projects</label>
  <label class="menu-item" id="previews"><input type="checkbox" class="menu-input" id="previews-input" disabled>Preview deployments</label>
  <button type="button" class="menu-item" id="recent" popovertarget="recent-menu" aria-haspopup="menu">Open recent<svg class="icon menu-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.3586 7.8586A0.2 0.2 0 0 1 10.3586 8.1414L6 12.5"/></svg></button>
  <div id="recent-menu" popover class="menu menu-sub">
    <button type="button" class="menu-item" id="atlas">atlas</button>
    <button type="button" class="menu-item" id="borealis">borealis</button>
  </div>
  <hr class="menu-separator">
  <button type="button" class="menu-item menu-item-danger" id="delete" popovertarget="project-menu" popovertargetaction="hide">Delete</button>
</div>`

function setup(html = markup()) {
  const page = dom(html)
  page.window.addEventListener('error', (event: any) => thrown.push(event.error ?? event.message))
  const root = page.one('#project-menu')
  const sub = page.one('#recent-menu')
  /** The id of the element that has focus. */
  const focused = () => (page.document.activeElement as any)?.id as string | undefined
  /** Press a key on the element that has focus, as a keyboard does. */
  const press = (name: string, init: Record<string, unknown> = {}) => page.key(page.document.activeElement, name, init)
  return { ...page, root, sub, focused, press }
}

test('menu: when the menu opens, focus moves to its first item', () => {
  const { root, one, focused, isOpen } = setup()
  menu(root)
  one('#project').focus()
  root.showPopover()
  assert.equal(focused(), 'rename')
  root.hidePopover()
  assert.equal(isOpen(root), false)
  assert.equal(focused(), 'rename', 'closing moves no focus: returning it to the button is the browser\'s work')
})

test('menu: a menu that begins with radios opens on the one that is checked', () => {
  const orders = (chosen: string, first = '') => `<button type="button" id="project" popovertarget="project-menu">Sort</button>
<div id="project-menu" popover class="menu">
  ${first}
  <div class="menu-label">Sort by</div>
  <label class="menu-item"><input type="radio" class="menu-input" name="sort" id="by-name" ${chosen === 'name' ? 'checked' : ''}>Name</label>
  <label class="menu-item"><input type="radio" class="menu-input" name="sort" id="by-date" ${chosen === 'date' ? 'checked' : ''}>Date</label>
  <label class="menu-item"><input type="radio" class="menu-input" name="sort" id="by-size" disabled ${chosen === 'size' ? 'checked' : ''}>Size</label>
  <hr class="menu-separator">
  <label class="menu-item"><input type="radio" class="menu-input" name="way" id="up" checked>Ascending</label>
  <div id="recent-menu" popover class="menu menu-sub"></div>
</div>`
  const opened = (html: string) => {
    const { root, one, focused } = setup(html)
    menu(root)
    one('#project').focus()
    root.showPopover()
    return focused()
  }
  assert.equal(opened(orders('date')), 'by-date')
  assert.equal(opened(orders('')), 'by-name', 'with none checked, the first')
  assert.equal(opened(orders('size')), 'by-name', 'one that is disabled takes no focus')
  assert.equal(opened(orders('date', '<button type="button" class="menu-item" id="rename">Rename</button>')), 'rename', 'under an action the action comes first')
})

test('menu: the first item the keys may land on takes focus, be it the control of a label item', () => {
  const { root, one, focused } = setup()
  one('#rename').disabled = true
  one('#duplicate').hidden = true
  one('#settings').setAttribute('aria-disabled', 'true')
  menu(root)
  root.showPopover()
  assert.equal(focused(), 'archived-input', 'a label item is focused through its checkbox')
})

test('menu: ArrowDown and ArrowUp move focus, skip disabled and hidden items and wrap at the ends', () => {
  const { root, focused, press } = setup()
  menu(root)
  root.showPopover()
  assert.equal(press('ArrowDown'), true, 'a key the behavior handles is prevented')
  assert.equal(focused(), 'duplicate')
  press('ArrowDown')
  assert.equal(focused(), 'settings', 'the disabled button is skipped')
  press('ArrowDown')
  assert.equal(focused(), 'archived-input', 'so are the disabled link and the hidden button')
  press('ArrowDown')
  assert.equal(focused(), 'recent', 'and the label item whose checkbox is disabled')
  press('ArrowDown')
  assert.equal(focused(), 'delete', 'the items of a submenu are not this menu\'s')
  assert.equal(press('ArrowDown'), true)
  assert.equal(focused(), 'rename', 'past the last item it wraps to the first')
  assert.equal(press('ArrowUp'), true)
  assert.equal(focused(), 'delete', 'before the first item it wraps to the last')
  press('ArrowUp')
  press('ArrowUp')
  assert.equal(focused(), 'archived-input')
  press('ArrowUp')
  assert.equal(focused(), 'settings')
})

test('menu: Home and End move to the first and the last item', () => {
  const { root, focused, press } = setup()
  menu(root)
  root.showPopover()
  assert.equal(press('End'), true)
  assert.equal(focused(), 'delete')
  assert.equal(press('Home'), true)
  assert.equal(focused(), 'rename')
})

test('menu: typed letters move to the next item that starts with them', (t) => {
  const { root, focused, press } = setup()
  let now = 1_000
  t.mock.method(Date, 'now', () => now)
  menu(root)
  root.showPopover()
  assert.equal(press('d'), true, 'a typed letter is prevented')
  assert.equal(focused(), 'duplicate')
  now += 100
  press('e')
  assert.equal(focused(), 'delete', 'letters typed together are read together: "de"')
  now += 1_000
  press('A')
  assert.equal(focused(), 'archived-input', 'a label item is found by its text, in any case')
  now += 1_000
  press('t')
  assert.equal(focused(), 'archived-input', 'a disabled item is never found')
  now += 1_000
  press('b')
  assert.equal(focused(), 'archived-input', 'nor a submenu\'s item from its parent')
})

test('menu: one letter pressed again walks through the items that start with it', (t) => {
  const { root, focused, press } = setup()
  let now = 1_000
  t.mock.method(Date, 'now', () => now)
  menu(root)
  root.showPopover()
  press('d')
  assert.equal(focused(), 'duplicate')
  now += 100
  press('d')
  assert.equal(focused(), 'delete')
  now += 100
  press('d')
  assert.equal(focused(), 'duplicate')
})

test('menu: Tab and Shift+Tab close the menu and are not prevented, so focus moves on', () => {
  const { root, press, isOpen } = setup()
  menu(root)
  root.showPopover()
  assert.equal(press('Tab'), false)
  assert.equal(isOpen(root), false)
  root.showPopover()
  assert.equal(press('Tab', { shiftKey: true }), false)
  assert.equal(isOpen(root), false)
})

test('menu: Enter, Space, Escape and any key it does not handle are left to the item and the popover', () => {
  const { root, focused, press, isOpen } = setup()
  menu(root)
  root.showPopover()
  assert.equal(press('Enter'), false)
  assert.equal(press(' '), false)
  assert.equal(press('Escape'), false)
  assert.equal(press('ArrowRight'), false, 'an item without a submenu has nothing to open')
  assert.equal(press('ArrowLeft'), false, 'and a menu that is not a submenu has nothing to go back to')
  assert.equal(press('ArrowDown', { altKey: true }), false)
  assert.equal(press('d', { ctrlKey: true }), false)
  assert.equal(focused(), 'rename')
  assert.equal(isOpen(root), true)
})

test('menu: the arrow into a submenu opens it from its invoker and focuses the first item; the other arrow closes it', (t) => {
  const { root, sub, one, focused, press, isOpen } = setup()
  const show = t.mock.method(sub, 'showPopover')
  menu(root)
  menu(sub)
  root.showPopover()
  one('#recent').focus()
  assert.equal(press('ArrowRight'), true)
  assert.deepEqual(show.mock.calls[0].arguments, [{ source: one('#recent') }])
  assert.equal(isOpen(sub), true)
  assert.equal(focused(), 'atlas')
  assert.equal(press('ArrowRight'), false, 'inside the submenu there is nothing further to open')
  assert.equal(press('ArrowLeft'), true)
  assert.equal(isOpen(sub), false)
  assert.equal(focused(), 'recent', 'focus is back on the item that opens the submenu')
  assert.equal(isOpen(root), true, 'the parent menu stays open')
})

test('menu: Escape in a submenu closes that level only and returns focus to its item', () => {
  const { root, sub, one, focused, press, isOpen } = setup()
  menu(root)
  menu(sub)
  root.showPopover()
  one('#recent').focus()
  press('ArrowRight')
  assert.equal(focused(), 'atlas')
  assert.equal(press('Escape'), true, 'prevented, so the browser does not close it a second time and drop focus')
  assert.equal(isOpen(sub), false)
  assert.equal(isOpen(root), true, 'the parent menu stays open')
  assert.equal(focused(), 'recent')
  assert.equal(press('Escape'), false, 'in the menu itself Escape is the browser\'s, which returns focus to the button')
})

test('menu: Escape in a submenu inside a submenu closes one level per press', () => {
  const html = markup().replace('<button type="button" class="menu-item" id="borealis">borealis</button>', `<button type="button" class="menu-item" id="borealis" popovertarget="deep-menu" aria-haspopup="menu">borealis</button>
    <div id="deep-menu" popover class="menu menu-sub"><button type="button" class="menu-item" id="deep">deep</button></div>`)
  const { root, sub, one, focused, press, isOpen } = setup(html)
  const deep = one('#deep-menu')
  menu(root)
  menu(sub)
  menu(deep)
  root.showPopover()
  one('#recent').focus()
  press('ArrowRight')
  press('ArrowDown')
  press('ArrowRight')
  assert.equal(focused(), 'deep')
  assert.equal(press('Escape'), true)
  assert.equal(isOpen(deep), false)
  assert.equal(isOpen(sub), true, 'the submenu around it hears the same key and stays open')
  assert.equal(focused(), 'borealis')
})

test('menu: the arrow into a submenu that is open already moves focus into it', () => {
  const { root, sub, one, focused, press, isOpen } = setup()
  menu(root)
  menu(sub)
  root.showPopover()
  sub.showPopover()
  one('#recent').focus()
  assert.equal(press('ArrowRight'), true)
  assert.equal(isOpen(sub), true)
  assert.equal(focused(), 'atlas')
})

test('menu: from an item with aria-disabled that a press focused, the arrows go to the items beside it', () => {
  const { root, one, focused, press } = setup(markup().replace('<a class="menu-item" id="settings" href="/settings">Settings</a>', '<button type="button" class="menu-item" id="settings" aria-disabled="true">Settings</button>'))
  menu(root)
  root.showPopover()
  one('#settings').focus()
  assert.equal(press('ArrowDown'), true)
  assert.equal(focused(), 'archived-input')
  one('#settings').focus()
  press('ArrowUp')
  assert.equal(focused(), 'duplicate')
})

test('menu: in a right-to-left menu the arrows of a submenu change places', () => {
  const { root, sub, one, focused, press, isOpen } = setup(markup('style="direction: rtl"'))
  menu(root)
  menu(sub)
  root.showPopover()
  one('#recent').focus()
  assert.equal(press('ArrowRight'), false)
  assert.equal(isOpen(sub), false)
  assert.equal(press('ArrowLeft'), true)
  assert.equal(isOpen(sub), true)
  assert.equal(focused(), 'atlas')
  assert.equal(press('ArrowLeft'), false)
  assert.equal(press('ArrowRight'), true)
  assert.equal(isOpen(sub), false)
  assert.equal(focused(), 'recent')
})

test('menu: a submenu has its own keys, and its parent does not answer them', () => {
  const { root, sub, one, focused, press, isOpen } = setup()
  menu(root)
  menu(sub)
  root.showPopover()
  one('#recent').focus()
  press('ArrowRight')
  assert.equal(press('ArrowDown'), true)
  assert.equal(focused(), 'borealis')
  press('ArrowDown')
  assert.equal(focused(), 'atlas', 'it wraps inside the submenu')
  press('End')
  assert.equal(focused(), 'borealis')
  assert.equal(press('Tab'), false)
  assert.equal(isOpen(sub), false)
  assert.equal(isOpen(root), false, 'Tab closes the submenu and the menu that holds it')
})

test('menu: without the behavior on a submenu, its parent leaves the submenu\'s keys alone', () => {
  const { root, sub, one, focused, press } = setup()
  menu(root)
  root.showPopover()
  sub.showPopover()
  one('#atlas').focus()
  assert.equal(press('ArrowDown'), false)
  assert.equal(press('End'), false)
  assert.equal(press('d'), false)
  assert.equal(focused(), 'atlas')
})

test('menu: the script adds no role and no state', () => {
  const { root, all, press } = setup()
  const before = root.outerHTML
  menu(root)
  root.showPopover()
  press('ArrowDown')
  press('End')
  press('d')
  assert.equal(root.outerHTML, before)
  assert.equal(root.hasAttribute('role'), false)
  assert.deepEqual(all('.menu-item').filter(item => item.hasAttribute('role') || item.hasAttribute('tabindex')), [])
})

test('menu: detach removes the listeners, and attaching twice leaves one behavior', () => {
  const { root, one, focused, press, isOpen } = setup()
  const focuses: string[] = []
  one('#rename').addEventListener('focus', () => focuses.push('rename'))
  menu(root)
  const detach = menu(root)
  root.showPopover()
  assert.deepEqual(focuses, ['rename'], 'one behavior answers, not two')
  detach()
  assert.equal(press('ArrowDown'), false)
  assert.equal(press('End'), false)
  assert.equal(press('d'), false)
  assert.equal(focused(), 'rename')
  press('Tab')
  assert.equal(isOpen(root), true)
  root.hidePopover()
  one('#project').focus()
  root.showPopover()
  assert.equal(focused(), 'project', 'opening no longer moves focus')
})

test('menu: a link to a place on this page closes the whole menu, from a submenu too; a link that leaves does not', () => {
  const html = markup()
    .replace('<a class="menu-item" id="settings" href="/settings">Settings</a>', '<a class="menu-item" id="settings" href="/settings">Settings</a>\n  <a class="menu-item" id="pricing" href="#pricing">Pricing</a>')
    .replace('<button type="button" class="menu-item" id="borealis">borealis</button>', '<a class="menu-item" id="changes" href="/#changes">Changes</a>') + '<section id="pricing"></section><section id="changes"></section>'
  const { root, sub, one, click, isOpen, document } = setup(html)
  // The browser would go to the place, or leave, after the listeners; here nothing goes anywhere.
  document.addEventListener('click', (event: any) => event.preventDefault())
  menu(root)
  menu(sub)
  const opened = () => { root.showPopover(); sub.showPopover() }

  opened()
  click(one('#settings'))
  assert.equal(isOpen(root), true, 'a link to another page closes the menu by leaving, which the browser does')
  click(one('#pricing'), { metaKey: true })
  assert.equal(isOpen(root), true, 'a link opened in another tab leaves the menu where it is')
  click(one('#pricing'))
  assert.equal(isOpen(root), false, 'a link to a place on this page closes the menu')

  opened()
  // happy-dom closes no nested popover with its parent: the outermost level closing is what a browser hears.
  click(one('#changes'))
  assert.equal(isOpen(root), false, 'a link in a submenu closes the menu from its outermost level')
})

/** A context menu: the page's example, a focusable target and a menu-context. */
const context = `<div class="well" id="canvas" tabindex="0">Right-click, or press the menu key</div>

<div id="canvas-menu" popover class="menu menu-context">
  <button type="button" class="menu-item" id="copy" popovertarget="canvas-menu" popovertargetaction="hide">Copy</button>
  <button type="button" class="menu-item" id="paste" popovertarget="canvas-menu" popovertargetaction="hide">Paste</button>
</div>`

function setupContext() {
  const page = dom(context)
  page.window.addEventListener('error', (event: any) => thrown.push(event.error ?? event.message))
  const target = page.one('#canvas')
  const root = page.one('#canvas-menu')
  // happy-dom has no layout: the target is given the box the keyboard opens the menu at, 200 by 100 at 100, 40.
  target.getBoundingClientRect = () => ({ left: 100, top: 40, right: 300, bottom: 140, width: 200, height: 100, x: 100, y: 40 })
  /** Send contextmenu the way a right click does; returns whether the default was prevented. */
  const rightClick = (on: any, init: Record<string, unknown> = {}) => {
    const event = new page.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, ...init })
    on.dispatchEvent(event)
    return event.defaultPrevented
  }
  const place = () => [root.style.getPropertyValue('--menu-x'), root.style.getPropertyValue('--menu-y')]
  return { ...page, target, root, rightClick, place }
}

test('contextMenu: a right click opens the menu at the pointer and prevents the browser\'s menu', () => {
  const { target, root, rightClick, place, isOpen } = setupContext()
  contextMenu(target, root)
  assert.equal(rightClick(target, { clientX: 240, clientY: 96 }), true)
  assert.deepEqual(place(), ['240px', '96px'])
  assert.equal(isOpen(root), true)
})

test('contextMenu: a right click with the menu open moves it and shows it again', () => {
  const { target, root, rightClick, place, isOpen } = setupContext()
  contextMenu(target, root)
  rightClick(target, { clientX: 240, clientY: 96 })
  const toggles: boolean[] = []
  root.addEventListener('toggle', () => toggles.push(isOpen(root)))
  rightClick(target, { clientX: 120, clientY: 60 })
  assert.deepEqual(place(), ['120px', '60px'])
  assert.deepEqual(toggles, [false, true])
})

test('contextMenu: a contextmenu event without a position opens the menu at the middle of the target', () => {
  const { target, root, rightClick, place, isOpen } = setupContext()
  contextMenu(target, root)
  assert.equal(rightClick(target), true)
  assert.deepEqual(place(), ['200px', '90px'])
  assert.equal(isOpen(root), true)
})

test('contextMenu: the ContextMenu key and Shift+F10 open the menu at the middle of the target', () => {
  const { target, root, key, place, isOpen } = setupContext()
  contextMenu(target, root)
  assert.equal(key(target, 'ContextMenu'), true, 'a key the behavior handles is prevented')
  assert.deepEqual(place(), ['200px', '90px'])
  assert.equal(isOpen(root), true)
  root.hidePopover()
  assert.equal(key(target, 'F10', { shiftKey: true }), true)
  assert.equal(isOpen(root), true)
  root.hidePopover()
  assert.equal(key(target, 'F10'), false, 'F10 by itself is left alone')
  assert.equal(key(target, 'Enter'), false)
  assert.equal(isOpen(root), false)
})

test('contextMenu: a menu written inside its target is not moved by a right click or the keys inside it', () => {
  const page = dom(`<div class="well" id="canvas" tabindex="0">Canvas
  <div id="canvas-menu" popover class="menu menu-context">
    <button type="button" class="menu-item" id="copy">Copy</button>
  </div>
</div>`)
  page.window.addEventListener('error', (event: any) => thrown.push(event.error ?? event.message))
  const target = page.one('#canvas')
  const root = page.one('#canvas-menu')
  contextMenu(target, root)
  const right = (on: any, clientX: number) => on.dispatchEvent(new page.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX, clientY: 50 }))
  right(target, 240)
  const toggles: boolean[] = []
  root.addEventListener('toggle', () => toggles.push(page.isOpen(root)))
  assert.equal(right(page.one('#copy'), 300), false, 'the browser\'s menu stays away')
  assert.equal(page.key(page.one('#copy'), 'F10', { shiftKey: true }), true)
  assert.equal(root.style.getPropertyValue('--menu-x'), '240px', 'the menu stays where it opened')
  assert.deepEqual(toggles, [], 'and is not shown again')
})

test('contextMenu: with the menu behavior, focus moves into the menu however it opens', () => {
  const { target, root, document, key, rightClick } = setupContext()
  menu(root)
  contextMenu(target, root)
  target.focus()
  key(target, 'F10', { shiftKey: true })
  assert.equal((document.activeElement as any).id, 'copy')
  root.hidePopover()
  target.focus()
  rightClick(target, { clientX: 240, clientY: 96 })
  assert.equal((document.activeElement as any).id, 'copy')
})

test('contextMenu: the browser\'s menu stays away from the menu itself', () => {
  const { target, root, one, rightClick, place, isOpen } = setupContext()
  contextMenu(target, root)
  rightClick(target, { clientX: 240, clientY: 96 })
  assert.equal(rightClick(one('#copy'), { clientX: 250, clientY: 110 }), true)
  assert.deepEqual(place(), ['240px', '96px'], 'and the menu stays where it is')
  assert.equal(isOpen(root), true)
})

test('contextMenu: detach removes the listeners, and attaching twice leaves one behavior', () => {
  const { target, root, one, key, rightClick, isOpen } = setupContext()
  contextMenu(target, root)
  const detach = contextMenu(target, root)
  const toggles: boolean[] = []
  root.addEventListener('toggle', () => toggles.push(isOpen(root)))
  rightClick(target, { clientX: 240, clientY: 96 })
  assert.deepEqual(toggles, [true], 'one behavior opens it; two would show it twice')
  root.hidePopover()
  detach()
  assert.equal(rightClick(target, { clientX: 240, clientY: 96 }), false)
  assert.equal(key(target, 'ContextMenu'), false)
  assert.equal(rightClick(one('#copy')), false)
  assert.equal(isOpen(root), false)
})


test('contextMenu: a context request before pointerup opens after release, even outside its target', () => {
  const { target, root, document, pointer, rightClick, place, isOpen } = setupContext()
  contextMenu(target, root)
  pointer(target, 'pointerdown', { button: 2 })
  assert.equal(rightClick(target, { clientX: 240, clientY: 96 }), true)
  assert.equal(isOpen(root), false, 'the pending pointerup must not immediately dismiss a new popover')
  pointer(document.body, 'pointerup', { button: 2 })
  assert.equal(isOpen(root), true)
  assert.deepEqual(place(), ['240px', '96px'])
})

test('contextMenu: cancellation and detachment discard an unfinished pointer request', () => {
  const { target, root, document, pointer, rightClick, isOpen } = setupContext()
  const detach = contextMenu(target, root)
  pointer(target, 'pointerdown', { button: 2 })
  rightClick(target, { clientX: 240, clientY: 96 })
  pointer(document.body, 'pointercancel', { button: 2 })
  pointer(document.body, 'pointerup', { button: 2 })
  assert.equal(isOpen(root), false)
  pointer(target, 'pointerdown', { button: 2 })
  rightClick(target, { clientX: 240, clientY: 96 })
  detach()
  pointer(document.body, 'pointerup', { button: 2 })
  assert.equal(isOpen(root), false)
})

test('menu: an item with autofocus that took focus as the menu opened keeps it', () => {
  const { root, one, document, focused } = setup(markup().replace('id="duplicate"', 'id="duplicate" autofocus'))
  menu(root)
  // The browser's popover focusing steps run before the toggle event is heard.
  document.addEventListener('toggle', () => one<HTMLElement>('#duplicate').focus(), { capture: true, once: true })
  one('#project').focus()
  root.showPopover()
  assert.equal(focused(), 'duplicate')
})

test('contextMenu: a finger held still for half a second opens the menu where it pressed, when it lifts', async () => {
  const { target, root, document, pointer, place, isOpen } = setupContext() as any
  contextMenu(target, root)
  const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
  pointer(target, 'pointerdown', { pointerType: 'touch', isPrimary: true, pointerId: 7, clientX: 150, clientY: 70 })
  await wait(550)
  assert.equal(isOpen(root), false, 'not while the finger is down: its release would dismiss the menu')
  pointer(document, 'pointerup', { pointerType: 'touch', pointerId: 7, clientX: 150, clientY: 70 })
  assert.equal(isOpen(root), true)
  assert.deepEqual(place(), ['150px', '70px'])
  // The click the release makes does not reach the page.
  let clicked = 0
  document.addEventListener('click', () => clicked++)
  target.dispatchEvent(new (target.ownerDocument.defaultView as any).MouseEvent('click', { bubbles: true, cancelable: true }))
  assert.equal(clicked, 0)
  target.dispatchEvent(new (target.ownerDocument.defaultView as any).MouseEvent('click', { bubbles: true, cancelable: true }))
  assert.equal(clicked, 1, 'only that one')
  assert.deepEqual(thrown, [])
})

test('contextMenu: a short tap, a finger that moves, a mouse and a cancelled press open nothing', async () => {
  const { target, root, document, pointer, isOpen } = setupContext() as any
  contextMenu(target, root)
  const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
  pointer(target, 'pointerdown', { pointerType: 'touch', isPrimary: true, pointerId: 1, clientX: 150, clientY: 70 })
  await wait(200)
  pointer(document, 'pointerup', { pointerType: 'touch', pointerId: 1 })
  assert.equal(isOpen(root), false, 'a tap')
  pointer(target, 'pointerdown', { pointerType: 'touch', isPrimary: true, pointerId: 2, clientX: 150, clientY: 70 })
  pointer(target, 'pointermove', { pointerType: 'touch', pointerId: 2, clientX: 150, clientY: 90 })
  await wait(550)
  pointer(document, 'pointerup', { pointerType: 'touch', pointerId: 2 })
  assert.equal(isOpen(root), false, 'a finger that scrolls')
  pointer(target, 'pointerdown', { pointerType: 'mouse', isPrimary: true, pointerId: 3, clientX: 150, clientY: 70 })
  await wait(550)
  pointer(document, 'pointerup', { pointerType: 'mouse', pointerId: 3 })
  assert.equal(isOpen(root), false, 'a mouse held down')
  pointer(target, 'pointerdown', { pointerType: 'touch', isPrimary: true, pointerId: 4, clientX: 150, clientY: 70 })
  await wait(550)
  pointer(document, 'pointercancel', { pointerType: 'touch', pointerId: 4 })
  pointer(document, 'pointerup', { pointerType: 'touch', pointerId: 4 })
  assert.equal(isOpen(root), false, 'a press the browser took back')
  assert.deepEqual(thrown, [])
})

test('contextMenu: Android\'s own long press during a hold opens the menu once, on the release', () => {
  const { target, root, document, pointer, rightClick, isOpen } = setupContext() as any
  contextMenu(target, root)
  const toggles: boolean[] = []
  root.addEventListener('toggle', () => toggles.push(isOpen(root)))
  pointer(target, 'pointerdown', { pointerType: 'touch', isPrimary: true, pointerId: 9, clientX: 150, clientY: 70 })
  assert.equal(rightClick(target, { clientX: 150, clientY: 70 }), true, 'the browser\'s menu is prevented')
  assert.equal(isOpen(root), false)
  pointer(document, 'pointerup', { pointerType: 'touch', pointerId: 9 })
  assert.deepEqual(toggles, [true])
  assert.deepEqual(thrown, [])
})

test('contextMenu: with on, the menu opens for an item of the target and the browser keeps its menu elsewhere', () => {
  const page = dom(`<ul id="rows"><li class="row" id="first" tabindex="0">Invoice 1</li><li class="row" id="second" tabindex="0">Invoice 2</li><li id="empty">No more</li></ul>
<div id="rows-menu" popover class="menu menu-context"><button type="button" class="menu-item">Open</button></div>`)
  const target = page.one('#rows')
  const root = page.one('#rows-menu')
  page.one('#second').getBoundingClientRect = () => ({ left: 0, top: 40, right: 200, bottom: 80, width: 200, height: 40, x: 0, y: 40 })
  const right = (on: Element) => {
    const event = new page.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 20, clientY: 10 })
    on.dispatchEvent(event)
    return event.defaultPrevented
  }
  contextMenu(target, root, { on: '.row' })
  assert.equal(right(page.one('#empty')), false, 'outside every item the browser\'s menu stays')
  assert.equal(page.isOpen(root), false)
  assert.equal(right(page.one('#first')), true)
  assert.equal(page.isOpen(root), true)
  root.hidePopover()
  const key = new page.window.KeyboardEvent('keydown', { key: 'ContextMenu', bubbles: true, cancelable: true })
  page.one('#empty').dispatchEvent(key)
  assert.equal(key.defaultPrevented, false)
  assert.equal(page.isOpen(root), false)
  page.one('#second').dispatchEvent(new page.window.KeyboardEvent('keydown', { key: 'ContextMenu', bubbles: true, cancelable: true }))
  assert.equal(page.isOpen(root), true)
  assert.deepEqual([root.style.getPropertyValue('--menu-x'), root.style.getPropertyValue('--menu-y')], ['100px', '60px'], 'the keys open it at the middle of the item')
  assert.deepEqual(thrown, [])
})

test('contextMenu: a finger\'s long press reaches the page as a contextmenu on the item, and opens the menu once', async () => {
  const page = dom(`<ul id="rows"><li class="row" id="first">Invoice 1</li><li id="empty">No more</li></ul>
<div id="rows-menu" popover class="menu menu-context"><button type="button" class="menu-item">Open</button></div>`) as any
  const target = page.one('#rows')
  const root = page.one('#rows-menu')
  contextMenu(target, root, { on: '.row' })
  const heard: string[] = []
  target.addEventListener('contextmenu', (event: MouseEvent) => heard.push(`${(event.target as Element).id} ${event.clientX},${event.clientY}`))
  const toggles: boolean[] = []
  root.addEventListener('toggle', () => toggles.push(page.isOpen(root)))
  const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
  page.pointer(page.one('#empty'), 'pointerdown', { pointerType: 'touch', isPrimary: true, pointerId: 1, clientX: 30, clientY: 90 })
  await wait(550)
  page.pointer(page.document, 'pointerup', { pointerType: 'touch', pointerId: 1 })
  assert.equal(page.isOpen(root), false, 'a long press outside every item opens nothing')
  page.pointer(page.one('#first'), 'pointerdown', { pointerType: 'touch', isPrimary: true, pointerId: 2, clientX: 30, clientY: 10 })
  await wait(550)
  page.pointer(page.document, 'pointerup', { pointerType: 'touch', pointerId: 2 })
  assert.deepEqual(heard, ['first 30,10'], 'the page hears which item, where it was pressed')
  assert.deepEqual(toggles, [true], 'and the menu opens once')
  assert.deepEqual(thrown, [])
})

test('menu: opened by a press, the first item takes focus without the keyboard\'s ring; opened by a key, with it', () => {
  const page = dom(`<button id="open" popovertarget="actions">Actions</button>
<div class="menu" id="actions" popover role="menu"><button class="menu-item" role="menuitem" id="rename">Rename</button></div>`)
  const root = page.one('#actions')
  menu(root)
  const told: unknown[] = []
  const item = page.one<HTMLButtonElement>('#rename')
  const focus = item.focus.bind(item)
  item.focus = (options?: FocusOptions) => { told.push((options as any)?.focusVisible); focus(options) }
  page.pointer(page.one('#open'), 'pointerdown', { pointerType: 'touch' })
  root.showPopover()
  root.hidePopover()
  page.one<HTMLButtonElement>('#open').focus()
  page.key(page.one('#open'), 'Enter')
  root.showPopover()
  assert.deepEqual(told, [false, true])
  assert.deepEqual(thrown, [])
})

/** A menu with an item that opens a dialog, one in a submenu that does, and a field elsewhere in the page. */
const withDialog = () => markup()
  .replace('id="rename" popovertarget="project-menu" popovertargetaction="hide"', 'id="rename" commandfor="rename-dialog" command="show-modal"')
  + '\n<dialog id="rename-dialog"><input id="name"><button type="button" id="cancel">Cancel</button></dialog>\n<input id="search">'

test('menu: when a dialog that an item opened closes, focus goes back to what the menu was opened from', async () => {
  const { root, sub, one, click, document, focused } = setup(withDialog())
  menu(root)
  menu(sub)
  const dialog = one<HTMLDialogElement>('#rename-dialog')
  const tick = () => new Promise(resolve => setTimeout(resolve))
  /**
   * A press on an item that opens the dialog. happy-dom runs no command, closes no popover under a dialog and
   * moves no focus into one: the test does what a browser does, in a browser's order.
   */
  const run = async (item: string) => {
    click(one(item))
    dialog.showModal()
    sub.hidePopover()
    root.hidePopover()
    one<HTMLElement>('#name').focus()
    await tick()
  }
  const opened = () => { one<HTMLElement>('#project').focus(); root.showPopover() }

  opened()
  await run('#rename')
  // Chromium sends close while focus is still on a control of the closed dialog.
  dialog.close()
  assert.equal(focused(), 'project', 'from inside the closed dialog')

  opened()
  await run('#rename')
  // And where the browser has already let go of it, focus is on the page.
  one<HTMLElement>('#name').blur()
  assert.equal(document.activeElement, document.body)
  dialog.close()
  assert.equal(focused(), 'project', 'from the page')

  opened()
  sub.showPopover()
  await run('#atlas')
  dialog.close()
  assert.equal(focused(), 'project', 'an item of a submenu goes back to what opened the outermost menu')

  opened()
  await run('#rename')
  // A page that sends focus somewhere of its own as the dialog closes keeps it.
  dialog.addEventListener('close', () => one<HTMLElement>('#search').focus(), { once: true, capture: true })
  dialog.close()
  assert.equal(focused(), 'search', 'focus the page has moved is left alone')

  // An item that opens no dialog leaves nothing behind: a dialog opened later from elsewhere is not the menu's.
  opened()
  click(one('#duplicate'))
  root.hidePopover()
  one<HTMLElement>('#project').focus()
  await tick()
  dialog.showModal()
  one<HTMLElement>('#name').focus()
  one<HTMLElement>('#name').blur()
  dialog.close()
  assert.equal(document.activeElement, document.body, 'a dialog no item opened')
})

test('menu: a dialog the menu stands in is not one its item opened, and a detached menu sends focus nowhere', async () => {
  const inside = dom(`<dialog id="settings"><button type="button" id="more" popovertarget="more-menu">More</button>
<div id="more-menu" popover class="menu"><button type="button" class="menu-item" id="reset" popovertarget="more-menu" popovertargetaction="hide">Reset</button></div></dialog>`)
  inside.window.addEventListener('error', (event: any) => thrown.push(event.error ?? event.message))
  const tick = () => new Promise(resolve => setTimeout(resolve))
  const settings = inside.one<HTMLDialogElement>('#settings')
  const more = inside.one('#more-menu')
  menu(more)
  settings.showModal()
  inside.one<HTMLElement>('#more').focus()
  more.showPopover()
  inside.click(inside.one('#reset'))
  more.hidePopover()
  inside.one<HTMLElement>('#more').focus()
  await tick()
  inside.one<HTMLElement>('#more').blur()
  settings.close()
  assert.equal(inside.document.activeElement, inside.document.body, 'the menu\'s own dialog closed')

  const { root, one, click, document } = setup(withDialog())
  const detach = menu(root)
  const dialog = one<HTMLDialogElement>('#rename-dialog')
  one<HTMLElement>('#project').focus()
  root.showPopover()
  click(one('#rename'))
  dialog.showModal()
  root.hidePopover()
  one<HTMLElement>('#name').focus()
  await tick()
  detach()
  one<HTMLElement>('#name').blur()
  dialog.close()
  assert.equal(document.activeElement, document.body, 'detached before the dialog closed')
})

test('the Enter that opened the menu runs nothing while it is held, and pressed anew it runs the item', () => {
  const page = dom(markup())
  menu(page.one('#project-menu'))
  page.one('#project-menu').showPopover()
  assert.equal(page.document.activeElement?.id, 'rename')
  assert.equal(page.key(page.one('#rename'), 'Enter', { repeat: true }), true)
  assert.equal(page.key(page.one('#rename'), 'Enter'), false)
})

test('the keys pass over an item a class leaves out', () => {
  const page = dom(markup())
  menu(page.one('#project-menu'))
  page.one('#project-menu').showPopover()
  // happy-dom draws nothing: a browser says an item with display: none is not visible.
  page.one('#duplicate').checkVisibility = () => false
  page.key(page.one('#rename'), 'ArrowDown')
  assert.equal(page.document.activeElement?.id, 'settings')
  page.key(page.one('#settings'), 'ArrowUp')
  assert.equal(page.document.activeElement?.id, 'rename')
})

test('ArrowLeft and ArrowRight choose no radio of a menu, and leave a checkbox alone', () => {
  const page = dom(`<div id="view" popover class="menu">
    <label class="menu-item"><input type="radio" class="menu-input" name="view" id="list" checked>List</label>
    <label class="menu-item"><input type="radio" class="menu-input" name="view" id="board">Board</label>
    <label class="menu-item"><input type="checkbox" class="menu-input" id="archived">Archived</label>
  </div>`)
  menu(page.one('#view'))
  page.one('#view').showPopover()
  // Not prevented, the browser checks the next radio of the group.
  assert.equal(page.key(page.one('#list'), 'ArrowRight'), true)
  assert.equal(page.key(page.one('#list'), 'ArrowLeft'), true)
  assert.equal(page.key(page.one('#archived'), 'ArrowRight'), false)
})

test('a long press that no click follows leaves the next click of the keys alone', async () => {
  const page = dom('<div id="card" tabindex="0"><button type="button" id="inside">Open</button></div><div id="card-menu" popover class="menu menu-context"></div>')
  contextMenu(page.one('#card'), page.one('#card-menu'))
  const touch = { pointerType: 'touch', isPrimary: true, pointerId: 1, clientX: 10, clientY: 10 }
  page.pointer(page.one('#inside'), 'pointerdown', touch)
  await new Promise((resolve) => setTimeout(resolve, 520))
  page.pointer(page.one('#inside'), 'pointerup', touch)
  assert.equal(page.isOpen(page.one('#card-menu')), true)
  let ran = 0
  page.one('#inside').addEventListener('click', () => { ran += 1 })
  page.key(page.one('#inside'), 'Enter')
  page.click(page.one('#inside'))
  assert.equal(ran, 1)
})

test('menu: a link to a place whose name holds a bare percent sign closes the menu, and throws nothing', () => {
  const { root, one, click, isOpen, document } = setup(markup().replace('href="/settings"', 'href="#save-50%"') + '<section id="save-50%"></section>')
  document.addEventListener('click', (event: any) => event.preventDefault())
  menu(root)
  root.showPopover()
  click(one('#settings'))
  assert.equal(isOpen(root), false)
})

const turn = () => new Promise((resolve) => setTimeout(resolve))

test('menu: focus moves to the item beside one that is removed, hidden or disabled while it has focus', async () => {
  for (const leave of [(item: any) => item.remove(), (item: any) => { item.hidden = true }, (item: any) => { item.disabled = true }]) {
    const { root, one, focused, press } = setup()
    const detach = menu(root)
    root.showPopover()
    press('ArrowDown')
    assert.equal(focused(), 'duplicate')
    leave(one('#duplicate'))
    await turn()
    assert.equal(focused(), 'settings')
    detach()
  }
})

test('menu: an item that leaves takes nothing from a reader who is somewhere else', async () => {
  const { root, one, focused } = setup(markup() + '<input id="elsewhere">')
  menu(root)
  root.showPopover()
  one('#elsewhere').focus()
  one('#rename').remove()
  await turn()
  assert.equal(focused(), 'elsewhere')
})

test('menu: a menu that opened with no item focuses the first to arrive', async () => {
  const page = dom('<button id="open" popovertarget="rows">Rows</button><div id="rows" popover class="menu"><div class="menu-label">Loading</div></div>')
  menu(page.one('#rows'))
  page.one('#open').focus()
  page.one('#rows').showPopover()
  assert.equal(page.document.activeElement?.id, 'open')
  page.one('#rows').innerHTML = '<button class="menu-item" id="one">One</button><button class="menu-item" id="two">Two</button>'
  await turn()
  assert.equal(page.document.activeElement?.id, 'one')
})

test('menu: Enter presses a checkbox item, and sends no form', () => {
  const { root, one, key } = setup()
  menu(root)
  root.showPopover()
  one('#archived-input').focus()
  assert.equal(key(one('#archived-input'), 'Enter'), true)
  assert.equal(one('#archived-input').checked, false)
})

test('menu: in a shadow root, focus goes back to the button once a dialog an item opened closes', async () => {
  const page = dom('<div id="host"></div>')
  const shadow = page.one('#host').attachShadow({ mode: 'open' })
  shadow.innerHTML = '<button id="open" popovertarget="rows">Rows</button><div id="rows" popover class="menu"><button class="menu-item" id="one">One</button></div><dialog id="ask"><button id="ok">OK</button></dialog>'
  menu(shadow.getElementById('rows'))
  shadow.getElementById('open').focus()
  shadow.getElementById('rows').showPopover()
  assert.equal(shadow.activeElement?.id, 'one')
  page.click(shadow.getElementById('one'))
  shadow.getElementById('ok').focus()
  await turn()
  shadow.getElementById('rows').hidePopover()
  shadow.getElementById('ask').dispatchEvent(new page.window.Event('close'))
  assert.equal(shadow.activeElement?.id, 'open')
})
