import { afterEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { dom } from './dom.ts'
import { command } from '../../behaviors/command.js'

/** happy-dom catches what a listener throws and reports it on the window; a test must not pass over it. */
const thrown: unknown[] = []
afterEach(() => assert.deepEqual(thrown.splice(0), [], 'a listener threw'))

/**
 * The command palette's behavior filters the list from the field, moves the active option, clicks it on
 * Enter and opens the dialog on a shortcut; the dialog itself stays the browser's. The markup is the
 * contract's example with the page's two groups, a disabled command and a link among them.
 */
const markup = `<button type="button" class="btn" commandfor="palette" command="show-modal">Search commands</button>

<dialog id="palette" class="dialog command" closedby="any" aria-label="Command palette">
  <label class="command-search">
    <input class="command-input" type="search" role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant="cmd-new" aria-autocomplete="list" aria-label="Search commands" autocomplete="off" placeholder="Type a command or search" autofocus>
  </label>
  <div class="listbox command-list" id="palette-list" role="listbox" aria-label="Commands">
    <div class="listbox-group" role="group" aria-labelledby="group-suggestions">
      <div class="listbox-label" id="group-suggestions">Suggestions</div>
      <div class="listbox-option" role="option" id="cmd-new" aria-selected="true">New project</div>
      <div class="listbox-option" role="option" id="cmd-deploy">Deploy to production</div>
      <div class="listbox-option" role="option" id="cmd-transfer" aria-disabled="true">Transfer project</div>
    </div>
    <div class="listbox-group" role="group" aria-labelledby="group-go">
      <div class="listbox-label" id="group-go">Go to</div>
      <a class="listbox-option" role="option" id="cmd-settings" href="#settings">Settings</a>
      <div class="listbox-option" role="option" id="cmd-billing">Billing</div>
    </div>
    <div class="listbox-empty">No commands match.</div>
  </div>
</dialog>`

function setup(html = markup) {
  const page = dom(html)
  page.window.addEventListener('error', (event: any) => thrown.push(event.error ?? event.message))
  const root = page.one('.command')
  const field = page.one('.command-input')
  /** The id of the active option, or null, checked both ways the behavior says it. */
  const active = () => {
    const selected = page.all('[role="option"][aria-selected="true"]')
    assert.ok(selected.length < 2, 'at most one option is active')
    assert.equal(field.getAttribute('aria-activedescendant'), selected[0]?.id ?? null, 'aria-activedescendant names the active option')
    return (selected[0]?.id ?? null) as string | null
  }
  const shown = () => page.all('[role="option"]').filter(option => !option.hidden).map(option => option.id as string)
  /** The commands that ran, by the click a command listens to. */
  const ran: string[] = []
  for (const option of page.all('[role="option"]')) option.addEventListener('click', () => ran.push(option.id))
  return { ...page, root, field, active, shown, ran }
}

test('command: only one palette handles a shortcut and an inner editor may consume it', () => {
  const other = markup.replace(/palette|cmd-/g, name => name === 'palette' ? 'other-palette' : 'other-cmd-')
  const { all, document, key } = setup(markup + other)
  const [first, second] = all<HTMLDialogElement>('dialog')
  command(first)
  command(second)
  key(document.body, 'k', { ctrlKey: true })
  assert.equal(first.open, true)
  assert.equal(second.open, false)
  first.close()
  second.showModal()
  const input = second.querySelector('input')!
  input.addEventListener('keydown', event => event.preventDefault(), { once: true })
  key(input, 'k', { ctrlKey: true })
  assert.equal(second.open, true)
  key(input, 'k', { ctrlKey: true })
  assert.deepEqual([first.open, second.open], [false, false])
})

test('command: options added during local search must match before they can become active', async () => {
  const { root, field, type, active, one } = setup()
  command(root)
  type(field, 'archive')
  const list = one('.command-list')
  list.insertAdjacentHTML('beforeend', '<div role="option" id="other">Edit</div><div role="option" id="matching">Archive</div>')
  await new Promise(resolve => setTimeout(resolve))
  assert.equal(one('#other').hidden, true)
  assert.equal(one('#matching').hidden, false)
  assert.equal(active(), 'matching')
  type(field, '')
  assert.equal(one('#other').hidden, false)
})

test('command: typing hides the options that do not match and makes the first match the active one', () => {
  const { root, field, all, type, active, shown } = setup()
  command(root)
  type(field, 'pro')
  assert.deepEqual(shown(), ['cmd-new', 'cmd-deploy', 'cmd-transfer'])
  assert.equal(active(), 'cmd-new')
  type(field, 'B')
  assert.deepEqual(shown(), ['cmd-billing'], 'whatever the case')
  assert.equal(active(), 'cmd-billing')
  assert.deepEqual(all('.listbox-group').map(group => group.hidden), [false, false], 'hiding an emptied group is the stylesheet\'s work')
  type(field, 'transfer')
  assert.deepEqual(shown(), ['cmd-transfer'])
  assert.equal(active(), null, 'a disabled command is shown and never active')
  type(field, 'zz')
  assert.deepEqual(shown(), [])
  assert.equal(active(), null)
  type(field, '')
  assert.equal(shown().length, 5)
  assert.equal(active(), 'cmd-new')
})

test('command: ArrowDown and ArrowUp move the active option, skip a disabled one and wrap at the ends', () => {
  const { root, field, key, active } = setup()
  command(root)
  assert.equal(key(field, 'ArrowDown'), true, 'a key the behavior handles is prevented')
  assert.equal(active(), 'cmd-deploy')
  key(field, 'ArrowDown')
  assert.equal(active(), 'cmd-settings', 'Transfer project is disabled')
  key(field, 'ArrowDown')
  key(field, 'ArrowDown')
  assert.equal(active(), 'cmd-new', 'past the last option it wraps to the first')
  assert.equal(key(field, 'ArrowUp'), true)
  assert.equal(active(), 'cmd-billing', 'before the first option it wraps to the last')
  key(field, 'ArrowUp')
  key(field, 'ArrowUp')
  assert.equal(active(), 'cmd-deploy')
})

test('command: the arrow keys move through the filtered options only', () => {
  const { root, field, type, key, active } = setup()
  command(root)
  type(field, 'e')
  assert.equal(active(), 'cmd-new')
  key(field, 'ArrowDown')
  key(field, 'ArrowDown')
  assert.equal(active(), 'cmd-settings')
  key(field, 'ArrowDown')
  assert.equal(active(), 'cmd-new', 'Billing is hidden')
})

test('command: Home and End move to the first and the last option', () => {
  const { root, field, key, active } = setup()
  command(root)
  assert.equal(key(field, 'End'), true)
  assert.equal(active(), 'cmd-billing')
  assert.equal(key(field, 'Home'), true)
  assert.equal(active(), 'cmd-new')
  assert.equal(key(field, 'End', { shiftKey: true }), false, 'with Shift they select text in the field')
  assert.equal(active(), 'cmd-new')
})

test('command: Enter runs the active command by clicking it, and the palette closes', () => {
  const { root, field, key, ran } = setup()
  command(root)
  root.showModal()
  key(field, 'ArrowDown')
  assert.equal(key(field, 'Enter'), true)
  assert.deepEqual(ran, ['cmd-deploy'])
  assert.equal(root.open, false)
})

test('command: Enter on a link option clicks the link', () => {
  const { root, field, one, type, key, ran } = setup()
  command(root)
  root.showModal()
  let followed = 0
  one('#cmd-settings').addEventListener('click', (event: any) => { followed++; event.preventDefault() })
  type(field, 'sett')
  key(field, 'Enter')
  assert.deepEqual(ran, ['cmd-settings'])
  assert.equal(followed, 1)
  assert.equal(root.open, false, 'the palette closes whatever the click went on to do')
})

test('command: with nothing matching, Enter is left alone and the palette stays', () => {
  const { root, field, type, key, ran } = setup()
  command(root)
  root.showModal()
  type(field, 'zz')
  assert.equal(key(field, 'Enter'), false)
  assert.deepEqual(ran, [])
  assert.equal(root.open, true)
})

test('command: a click on a command closes the palette; a click on a disabled one or beside the options does not', () => {
  const { root, one, click } = setup()
  command(root)
  root.showModal()
  click(one('#cmd-transfer'))
  assert.equal(root.open, true)
  click(one('.listbox-label'))
  assert.equal(root.open, true)
  click(one('.command-search'))
  assert.equal(root.open, true)
  click(one('#cmd-billing'))
  assert.equal(root.open, false)
})

test('command: Command+K and Control+K open the palette from anywhere, and close it when it is open', () => {
  const { root, field, document, one, key } = setup()
  command(root)
  assert.equal(key(document.body, 'k', { metaKey: true }), true, 'the shortcut is prevented')
  assert.equal(root.open, true)
  assert.equal(key(field, 'k', { metaKey: true }), true, 'from the field too')
  assert.equal(root.open, false)
  assert.equal(key(one('.btn'), 'K', { ctrlKey: true }), true)
  assert.equal(root.open, true)
  key(document.body, 'k', { ctrlKey: true })
  assert.equal(root.open, false)
})

test('command: a shortcut held down opens the palette once, and its repeats change nothing', () => {
  const { root, document, key } = setup()
  command(root)
  key(document.body, 'k', { metaKey: true })
  assert.equal(key(document.body, 'k', { metaKey: true, repeat: true }), true, 'a repeat is still the shortcut, so it is prevented')
  key(document.body, 'k', { metaKey: true, repeat: true })
  key(document.body, 'k', { metaKey: true, repeat: true })
  assert.equal(root.open, true)
})

test('command: the shortcut is only that key with Command or Control', () => {
  const { root, document, key } = setup()
  command(root)
  assert.equal(key(document.body, 'k'), false)
  assert.equal(key(document.body, 'k', { altKey: true, ctrlKey: true }), false)
  assert.equal(key(document.body, 'k', { shiftKey: true, metaKey: true }), false)
  assert.equal(key(document.body, 'j', { metaKey: true }), false)
  assert.equal(root.open, false)
})

test('command: the shortcut option names another key, or none', () => {
  const other = setup()
  command(other.root, { shortcut: 'p' })
  assert.equal(other.key(other.document.body, 'k', { metaKey: true }), false)
  assert.equal(other.key(other.document.body, 'p', { metaKey: true }), true)
  assert.equal(other.root.open, true)

  const none = setup()
  command(none.root, { shortcut: false })
  assert.equal(none.key(none.document.body, 'k', { metaKey: true }), false)
  assert.equal(none.root.open, false)
})

test('command: Escape, and any key it does not handle, is left to the dialog and the field', () => {
  const { root, field, key, active } = setup()
  command(root)
  root.showModal()
  assert.equal(key(field, 'Escape'), false)
  assert.equal(key(field, 'Tab'), false)
  assert.equal(key(field, 'a'), false)
  assert.equal(key(field, 'ArrowLeft'), false)
  assert.equal(key(field, 'ArrowDown', { altKey: true }), false)
  assert.equal(key(field, 'Enter', { isComposing: true }), false, 'while an input method composes, the keys are its own')
  assert.equal(key(field, 'Enter', { keyCode: 229 }), false, 'and so is the Enter that commits a composition Safari has ended')
  assert.equal(root.open, true)
  assert.equal(active(), 'cmd-new')
})

test('command: attaching gives the palette an active option when the markup has none it can use', () => {
  const none = setup(markup.replace(' aria-activedescendant="cmd-new"', '').replace(' aria-selected="true"', ''))
  command(none.root)
  assert.equal(none.active(), 'cmd-new')

  const disabled = setup(markup.replace('id="cmd-new" aria-selected="true"', 'id="cmd-new" aria-selected="true" aria-disabled="true"'))
  command(disabled.root)
  assert.equal(disabled.active(), 'cmd-deploy')

  const kept = setup(markup.replace('aria-activedescendant="cmd-new"', 'aria-activedescendant="cmd-billing"').replace(' aria-selected="true"', '').replace('id="cmd-billing"', 'id="cmd-billing" aria-selected="true"'))
  command(kept.root)
  assert.equal(kept.active(), 'cmd-billing', 'an active option the markup names is kept')
})

test('command: an option without an id is given one when it becomes active', () => {
  const { root, field, all, key } = setup(markup.replace(/ id="cmd-[a-z]+"/g, '').replace(' aria-activedescendant="cmd-new"', ''))
  command(root)
  key(field, 'ArrowDown')
  const option = all('[role="option"]')[1]
  assert.ok(option.id)
  assert.equal(field.getAttribute('aria-activedescendant'), option.id)
})

test('command: detach removes the listeners, the shortcut among them, and attaching twice leaves one behavior', () => {
  const { root, field, document, one, type, key, click, active, shown, ran } = setup()
  command(root)
  const detach = command(root)
  root.showModal()
  key(field, 'ArrowDown')
  assert.equal(active(), 'cmd-deploy', 'one behavior answers, not two')
  key(field, 'Enter')
  assert.deepEqual(ran, ['cmd-deploy'])
  key(document.body, 'k', { metaKey: true })
  assert.equal(root.open, true, 'one shortcut opens it; two would open and close it')
  detach()
  assert.equal(key(field, 'ArrowDown'), false)
  assert.equal(key(field, 'Enter'), false)
  type(field, 'bill')
  assert.equal(shown().length, 5, 'typing filters nothing')
  click(one('#cmd-billing'))
  assert.equal(root.open, true)
  assert.equal(key(document.body, 'k', { metaKey: true }), false)
  assert.equal(root.open, true)
})

test('command: an option the markup marks active is named on the field from the start', () => {
  const { one } = dom('<dialog class="dialog command" aria-label="Commands"><label class="command-search"><input class="command-input" role="combobox" aria-expanded="true" aria-controls="list" aria-label="Search"></label><div class="command-list listbox" id="list" role="listbox" aria-label="Commands"><div class="listbox-option" role="option" id="new" aria-selected="true">New file</div><div class="listbox-option" role="option" id="open">Open</div></div></dialog>')
  command(one('.command'))
  assert.equal(one('.command-input').getAttribute('aria-activedescendant'), 'new')
})

test('command: on a layout of another script the shortcut is the key where the letter stands', () => {
  const { root, document, key } = setup()
  command(root)
  assert.equal(key(document.body, 'л', { ctrlKey: true, code: 'KeyK' }), true, 'Control with the key of K on a Russian layout')
  assert.equal(root.open, true)
  assert.equal(key(document.body, 'v', { ctrlKey: true, code: 'KeyK' }), false, 'a Latin layout that puts another letter there is read by its letter')
  assert.equal(key(document.body, 'л', { ctrlKey: true, code: 'KeyL' }), false)
  assert.equal(root.open, true)
})

/**
 * Results that come from a server: the page writes them and says `aria-busy` on the list while they are on
 * their way. The list holds a line for that time, and the dialog a status region.
 */
const remote = `<dialog id="search" class="dialog command" closedby="any" aria-label="Search">
  <label class="command-search">
    <input class="command-input" type="search" role="combobox" aria-expanded="true" aria-controls="search-list" aria-autocomplete="list" aria-label="Search the documentation" autocomplete="off" autofocus>
  </label>
  <div class="listbox command-list" id="search-list" role="listbox" aria-label="Results">
    <div class="listbox-busy">Searching…</div>
    <div class="listbox-empty">No pages match.</div>
  </div>
  <p class="command-status" role="status"></p>
</dialog>`

/** Stands for the page: it writes the results an answer holds, before the lines that end the list. */
function answer(list: any, names: string[]) {
  for (const option of list.querySelectorAll('[role="option"]:not(.listbox-action)')) option.remove()
  for (const name of names) {
    const option = list.ownerDocument.createElement('div')
    option.className = 'listbox-option'
    option.setAttribute('role', 'option')
    option.id = `page-${name.toLowerCase().replace(' ', '-')}`
    option.textContent = name
    list.querySelector('.listbox-busy').before(option)
  }
}

/** Long enough for the observer to have heard, and with `pause` for the status region to have spoken. */
const settled = (pause = 0) => new Promise(resolve => setTimeout(resolve, pause))

test('command: a busy list has no active option, Enter waits, and the answer brings one', async () => {
  const { root, field, one, type, key, active } = setup(remote)
  const list = one('.command-list')
  command(root, { filter: false })
  root.showModal()
  answer(list, ['Anchor positioning', 'Anchor scope'])
  await settled()
  assert.equal(active(), 'page-anchor-positioning', 'results that arrive get an active option')
  const ran: string[] = []
  list.addEventListener('click', (event: any) => ran.push(event.target.id))

  // The reader types on, and the page asks again: what the list shows answered an older query.
  type(field, 'anchor s')
  list.setAttribute('aria-busy', 'true')
  await settled()
  assert.equal(active(), null, 'the option the script made active is let go')
  assert.equal(key(field, 'Enter'), true, 'Enter waits')
  assert.deepEqual(ran, [], 'no older result ran')
  assert.equal(root.open, true, 'and the palette stays open')

  // Typing while it is still busy asks for no active option either.
  type(field, 'anchor sc')
  assert.equal(active(), null)

  answer(list, ['Anchor scope'])
  list.removeAttribute('aria-busy')
  await settled()
  assert.equal(active(), 'page-anchor-scope', 'the first result of the answer is active')
  key(field, 'Enter')
  assert.deepEqual(ran, ['page-anchor-scope'])
  assert.equal(root.open, false)
})

test('command: a result the reader moved to in a busy list stays theirs to run', async () => {
  const { root, field, one, type, key, active } = setup(remote)
  const list = one('.command-list')
  command(root, { filter: false })
  root.showModal()
  answer(list, ['Anchor positioning', 'Anchor scope'])
  await settled()
  type(field, 'anchor')
  list.setAttribute('aria-busy', 'true')
  await settled()
  assert.equal(active(), null)
  key(field, 'ArrowDown')
  key(field, 'ArrowDown')
  // The list changes under the reader while it is still busy.
  list.querySelector('.listbox-busy').textContent = 'Still searching…'
  await settled()
  assert.equal(active(), 'page-anchor-scope', 'the result the reader is on is not let go')
  const ran: string[] = []
  list.addEventListener('click', (event: any) => ran.push(event.target.id))
  key(field, 'Enter')
  assert.deepEqual(ran, ['page-anchor-scope'])
})

test('command: a palette that opens busy has no active option until its results arrive', async () => {
  const { root, field, one, active, key } = setup(remote.replace('role="listbox"', 'role="listbox" aria-busy="true"').replace('<div class="listbox-busy">', '<div class="listbox-option" role="option" id="page-old">An older result</div><div class="listbox-busy">'))
  command(root, { filter: false })
  root.showModal()
  assert.equal(active(), null)
  assert.equal(key(field, 'Enter'), true)
  assert.equal(root.open, true)
  one('.command-list').removeAttribute('aria-busy')
  await settled()
  assert.equal(active(), 'page-old')
})

test('command: the status region says what the list shows in place of results, after a pause', async () => {
  const { root, field, one, type } = setup(remote)
  const list = one('.command-list')
  const status = one('.command-status')
  command(root, { filter: false })
  await settled(450)
  assert.equal(status.textContent, '', 'a closed palette says nothing')

  root.showModal()
  type(field, 'anc')
  list.setAttribute('aria-busy', 'true')
  await settled()
  assert.equal(status.textContent, '', 'nothing is said at once')
  answer(list, ['Anchor positioning'])
  list.removeAttribute('aria-busy')
  await settled(450)
  assert.equal(status.textContent, '', 'an answer that came within the pause was never announced as a wait')

  type(field, 'ancx')
  list.setAttribute('aria-busy', 'true')
  answer(list, [])
  await settled(450)
  assert.equal(status.textContent, 'Searching…', 'a wait with nothing to show is said')
  list.removeAttribute('aria-busy')
  await settled(450)
  assert.equal(status.textContent, 'No pages match.', 'and so is an answer that holds nothing')

  answer(list, ['Anchor positioning'])
  await settled()
  assert.equal(status.textContent, '', 'results take the words away: the active option is what is read')

  answer(list, [])
  await settled(450)
  assert.equal(status.textContent, 'No pages match.')
  root.close()
  root.dispatchEvent(new (root.ownerDocument.defaultView as any).Event('close'))
  await settled(450)
  assert.equal(status.textContent, '', 'a closed palette says nothing')
})

test('command: detaching leaves no words on their way to the status region', async () => {
  const { root, field, one, type } = setup(remote)
  const detach = command(root, { filter: false })
  root.showModal()
  type(field, 'anc')
  one('.command-list').setAttribute('aria-busy', 'true')
  await settled()
  detach()
  await settled(450)
  assert.equal(one('.command-status').textContent, '')
})

test('command: an action is never filtered out, and runs under the line that says nothing matches', () => {
  const { root, field, one, type, key, active, shown } = setup(markup.replace('<div class="listbox-empty">No commands match.</div>', `<div class="listbox-empty">No commands match.</div>
    <div class="listbox-option listbox-action" role="option" id="cmd-docs">Search the documentation</div>`))
  command(root)
  root.showModal()
  let ran = 0
  one('#cmd-docs').addEventListener('click', () => ran++)
  type(field, 'bill')
  assert.deepEqual(shown(), ['cmd-billing', 'cmd-docs'])
  assert.equal(active(), 'cmd-billing')
  type(field, 'zz')
  assert.deepEqual(shown(), ['cmd-docs'], 'the action stays when no command matches')
  assert.equal(active(), 'cmd-docs')
  assert.equal(key(field, 'Enter'), true)
  assert.equal(ran, 1)
  assert.equal(root.open, false, 'a command that ran closes the palette')
})

test('command: an open palette is told the height of the visual viewport, and a closed one is not', () => {
  const { root, window } = setup()
  /** Stands for the visual viewport of a phone: 812px tall, 420px once the keyboard is up. */
  const view = Object.assign(new (window as any).EventTarget(), { height: 812, scale: 1 })
  Object.defineProperty(window, 'visualViewport', { value: view, configurable: true })
  const told = () => root.style.getPropertyValue('--command-viewport-height')
  const detach = command(root)
  assert.equal(told(), '', 'a closed palette has no height to keep')

  root.showModal()
  root.dispatchEvent(new (window as any).Event('toggle'))
  assert.equal(told(), '812px')
  view.height = 420.6
  view.dispatchEvent(new (window as any).Event('resize'))
  assert.equal(told(), '420px', 'the keyboard rose')
  view.height = 210.3
  view.scale = 2
  view.dispatchEvent(new (window as any).Event('resize'))
  assert.equal(told(), '420px', 'pinched closer, the palette keeps the height it has at rest')

  root.close()
  root.dispatchEvent(new (window as any).Event('close'))
  assert.equal(told(), '', 'closed, the property is taken away')

  root.showModal()
  root.dispatchEvent(new (window as any).Event('toggle'))
  assert.notEqual(told(), '')
  detach()
  assert.equal(told(), '', 'detaching takes it away too')
  view.dispatchEvent(new (window as any).Event('resize'))
  assert.equal(told(), '', 'and hears the viewport no longer')
})

test('the Enter that opened the palette runs nothing while it is held', () => {
  const page = dom(markup)
  command(page.one('#palette'))
  let ran = 0
  page.one('#cmd-new').addEventListener('click', () => { ran += 1 })
  assert.equal(page.key(page.one('.command-input'), 'Enter', { repeat: true }), true)
  assert.equal(ran, 0)
  page.key(page.one('.command-input'), 'Enter')
  assert.equal(ran, 1)
})

test('command: a page that hides the options itself never leaves a hidden one active', async () => {
  const { root, one, active } = setup()
  command(root, { filter: false })
  assert.equal(active(), 'cmd-new')
  one('#cmd-new').hidden = true
  await new Promise((resolve) => setTimeout(resolve))
  assert.equal(active(), 'cmd-deploy')
})
