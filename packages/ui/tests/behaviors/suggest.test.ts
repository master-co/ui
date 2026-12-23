import { afterEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { dom } from './dom.ts'
import { suggest } from '../../behaviors/suggest.js'
import { attach } from '../../behaviors/index.js'

/** happy-dom catches what a listener throws and reports it on the window; a test must not pass over it. */
const thrown: unknown[] = []
afterEach(() => assert.deepEqual(thrown.splice(0), [], 'a listener threw'))

/**
 * The suggest behavior reads the word at the caret of a composer's field, opens the list whose sign the word
 * starts with, moves the active option and writes the accepted one in place of the sign and the query. The
 * markup is the composer's, with a list of people for @ and a list of commands for a / that starts a line.
 */
const markup = `<form class="composer">
  <div id="people" popover="manual" class="listbox" role="listbox" aria-label="People" data-trigger="@">
    <div class="listbox-option" role="option" id="p-misaki" data-value="@misaki">Misaki Sato<span class="listbox-end">@misaki</span></div>
    <div class="listbox-option" role="option" id="p-kenta" data-value="@kenta">Kenta Nakamura<span class="listbox-end">@kenta</span></div>
    <div class="listbox-option" role="option" id="p-mei" data-value="@meiling" aria-disabled="true">Mei-Ling Wang<span class="listbox-end">@meiling</span></div>
    <div class="listbox-option" role="option" id="p-pohan" data-value="@pohan">Po-Han Chen<span class="listbox-end">@pohan</span></div>
  </div>
  <div id="commands" popover="manual" class="listbox" role="listbox" aria-label="Commands" data-trigger="/" data-trigger-at="line">
    <div class="listbox-option" role="option" id="c-deploy" data-value="/deploy">Deploy</div>
    <div class="listbox-option" role="option" id="c-rollback" data-value="/rollback">Roll back</div>
    <div class="listbox-empty">No commands match.</div>
  </div>
  <textarea class="composer-field" name="message" aria-label="Message" aria-autocomplete="list" aria-haspopup="listbox" aria-controls="people commands"></textarea>
  <div class="composer-status" role="status"></div>
  <div class="composer-toolbar"><div class="composer-end"><button class="btn btn-primary btn-sm">Send</button></div></div>
</form>`

function setup(options?: Parameters<typeof suggest>[1], html = markup) {
  const page = dom(html)
  page.window.addEventListener('error', (event: any) => thrown.push(event.error ?? event.message))
  const root = page.one('.composer')
  const field = page.one('.composer-field')
  const people = page.one('#people')
  const commands = page.one('#commands')
  const detach = suggest(root, options)
  field.focus()
  /** Type: the whole text, with the caret at its end or where given. */
  const type = (text: string, caret = text.length) => {
    field.value = text
    field.setSelectionRange(caret, caret)
    field.dispatchEvent(new page.window.Event('input', { bubbles: true }))
  }
  const active = (list = people) => list.querySelector('[aria-selected="true"]')?.id
  const shown = (list = people) => [...list.querySelectorAll('[role="option"]')].filter((option: any) => !option.hidden).map((option: any) => option.id)
  const flush = () => new Promise(resolve => setTimeout(resolve, 0))
  return { ...page, root, field, people, commands, detach, type, active, shown, flush }
}

test('suggest: a sign where a word starts opens its list on the first option', () => {
  const { field, people, type, active, isOpen } = setup()
  assert.equal(isOpen(people), false)
  type('Thanks @')
  assert.equal(isOpen(people), true)
  assert.equal(active(), 'p-misaki')
  assert.equal(field.getAttribute('aria-activedescendant'), 'p-misaki')
  assert.equal(field.hasAttribute('role'), false, 'a textarea takes no role')
  assert.equal(field.hasAttribute('aria-expanded'), false, 'and a text box has no aria-expanded')
})

test('suggest: a sign inside a word opens nothing', () => {
  const { people, commands, type, isOpen } = setup()
  type('mail misaki@atlas.dev')
  assert.equal(isOpen(people), false)
  type('either/or')
  assert.equal(isOpen(commands), false)
})

test('suggest: what follows the sign filters the options and is said in a suggest event', () => {
  const { field, people, type, shown, active, isOpen } = setup()
  const heard: unknown[] = []
  field.addEventListener('suggest', (event: any) => heard.push(event.detail))
  type('@')
  type('@k')
  assert.deepEqual(shown(), ['p-misaki', 'p-kenta'], 'the query is looked for anywhere in an option, whatever its case')
  assert.equal(active(), 'p-misaki')
  type('@ke')
  assert.deepEqual(shown(), ['p-kenta'])
  assert.equal(active(), 'p-kenta', 'a query that changes starts from the first match again')
  assert.deepEqual(heard, [{ trigger: '@', query: '' }, { trigger: '@', query: 'k' }, { trigger: '@', query: 'ke' }])
  type('@ke ')
  assert.equal(isOpen(people), false, 'a space ends the word')
  assert.equal(field.hasAttribute('aria-activedescendant'), false)
  assert.equal(heard.length, 3, 'nothing is said of a word that ended')
})

test('suggest: a list for the start of a line opens there and nowhere else', () => {
  const { commands, type, active, isOpen } = setup()
  type('see /dep')
  assert.equal(isOpen(commands), false, 'not in the middle of a line')
  type('/dep')
  assert.equal(isOpen(commands), true)
  assert.equal(active(commands), 'c-deploy')
  type('Done.\n/ro')
  assert.equal(isOpen(commands), true, 'the start of a second line is one')
  assert.equal(active(commands), 'c-rollback')
})

test('suggest: only one list is open, the one of the word at the caret', () => {
  const { people, commands, type, isOpen } = setup()
  type('/dep')
  assert.equal(isOpen(commands), true)
  type('/deploy @')
  assert.equal(isOpen(commands), false)
  assert.equal(isOpen(people), true)
})

test('suggest: the arrows move the active option, skipping a disabled one and wrapping', () => {
  const { field, type, key, active } = setup()
  type('@')
  assert.equal(key(field, 'ArrowDown'), true)
  assert.equal(active(), 'p-kenta')
  key(field, 'ArrowDown')
  assert.equal(active(), 'p-pohan', 'the disabled option is passed over')
  key(field, 'ArrowDown')
  assert.equal(active(), 'p-misaki')
  key(field, 'ArrowUp')
  assert.equal(active(), 'p-pohan')
  assert.equal(field.getAttribute('aria-activedescendant'), 'p-pohan')
})

test('suggest: Enter writes the active option in place of the sign and the query, with a space', () => {
  const { field, people, type, key, isOpen } = setup()
  const heard: string[] = []
  field.addEventListener('input', () => heard.push(field.value))
  const accepted: any[] = []
  field.addEventListener('accept', (event: any) => accepted.push(event.detail))
  type('Thanks @ke')
  heard.length = 0
  assert.equal(key(field, 'Enter'), true)
  assert.equal(field.value, 'Thanks @kenta ')
  assert.equal(field.selectionStart, 14, 'the caret stands after the space')
  assert.deepEqual(heard, ['Thanks @kenta '], 'the field says input once')
  assert.equal(isOpen(people), false)
  assert.equal(field.hasAttribute('aria-activedescendant'), false)
  assert.equal(accepted.length, 1)
  assert.deepEqual({ ...accepted[0], option: accepted[0].option.id }, { trigger: '@', query: 'ke', value: '@kenta', option: 'p-kenta', start: 7, end: 10 })
})

test('suggest: Tab accepts as Enter does, and only what stands before the caret is replaced', () => {
  const { field, type, key } = setup()
  type('@poXY', 3)
  assert.equal(key(field, 'Tab'), true)
  assert.equal(field.value, '@pohan XY')
  assert.equal(field.selectionStart, 7)
})

test('suggest: with the list closed, and with Shift, Enter and Tab are the field\'s own', () => {
  const { field, type, key } = setup()
  type('Hello')
  assert.equal(key(field, 'Enter'), false)
  assert.equal(key(field, 'Tab'), false)
  assert.equal(key(field, 'ArrowDown'), false)
  assert.equal(key(field, 'Escape'), false)
  type('@')
  assert.equal(key(field, 'Enter', { shiftKey: true }), false, 'Shift with Enter adds a line')
  assert.equal(field.value, '@')
})

test('suggest: a listener that prevents accept keeps the text', () => {
  const { field, people, type, key, isOpen } = setup()
  field.addEventListener('accept', (event: any) => event.preventDefault())
  type('@ke')
  assert.equal(key(field, 'Enter'), true)
  assert.equal(field.value, '@ke')
  assert.equal(isOpen(people), false, 'the list closes all the same')
})

test('suggest: Escape closes the list, leaves the text, and the word opens nothing again', () => {
  const { field, people, type, key, isOpen } = setup()
  type('@ke')
  assert.equal(key(field, 'Escape'), true)
  assert.equal(isOpen(people), false)
  assert.equal(field.value, '@ke')
  type('@ken')
  assert.equal(isOpen(people), false, 'the same word stays dismissed')
  assert.equal(key(field, 'Enter'), false, 'and Enter is the field\'s again')
  type('@ken @')
  assert.equal(isOpen(people), true, 'another sign opens it')
})

test('suggest: a press on an option accepts it and the caret stays in the field', () => {
  const { field, people, type, click, one, document, isOpen } = setup()
  type('@')
  const down = new (globalThis as any).MouseEvent('mousedown', { bubbles: true, cancelable: true })
  one('#p-pohan').dispatchEvent(down)
  assert.equal(down.defaultPrevented, true, 'the press does not take focus from the field')
  click(one('#p-mei'))
  assert.equal(field.value, '@', 'a disabled option is not accepted')
  click(one('#p-pohan'))
  assert.equal(field.value, '@pohan ')
  assert.equal(document.activeElement, field)
  assert.equal(isOpen(people), false)
})

test('suggest: a caret that leaves the word and a field that loses focus close the list', () => {
  const { field, people, type, isOpen, window, one } = setup()
  type('Hi @ke')
  field.setSelectionRange(2, 2)
  field.dispatchEvent(new window.KeyboardEvent('keyup', { key: 'ArrowLeft', bubbles: true }))
  assert.equal(isOpen(people), false)
  type('Hi @ke')
  assert.equal(isOpen(people), true)
  one('.btn').focus()
  assert.equal(isOpen(people), false)
})

test('suggest: nothing is read and no key is taken while an input method composes', () => {
  const { field, people, type, key, isOpen, window } = setup()
  field.value = '@k'
  field.setSelectionRange(2, 2)
  const composing = new window.Event('input', { bubbles: true }) as any
  Object.defineProperty(composing, 'isComposing', { value: true })
  field.dispatchEvent(composing)
  assert.equal(isOpen(people), false, 'the text is not the reader\'s yet')
  field.dispatchEvent(new window.Event('compositionend', { bubbles: true }))
  assert.equal(isOpen(people), true, 'it is read once the composition ends')
  assert.equal(key(field, 'Enter', { isComposing: true }), false)
  assert.equal(key(field, 'Enter', { keyCode: 229 }), false)
  assert.equal(field.value, '@k')
  type('@k')
})

test('suggest: a list with nothing to show is not opened; one with a line for no match shows it', () => {
  const { people, commands, type, isOpen } = setup()
  type('@zz')
  assert.equal(isOpen(people), false, 'no option and no line')
  type('/zz')
  assert.equal(isOpen(commands), true, 'its listbox-empty is something to show')
})

test('suggest: with filter false the page writes the options, and a busy list keeps no active option', async () => {
  const { field, people, type, key, active, shown, isOpen, flush, document } = setup({ filter: false })
  type('@k')
  assert.deepEqual(shown(), ['p-misaki', 'p-kenta', 'p-mei', 'p-pohan'], 'nothing is hidden')
  assert.equal(active(), 'p-misaki')
  people.setAttribute('aria-busy', 'true')
  await flush()
  assert.equal(active(), undefined, 'what it shows answered an older query')
  assert.equal(key(field, 'Enter'), true, 'Enter waits for the answer')
  assert.equal(field.value, '@k')
  const option = document.createElement('div')
  option.setAttribute('role', 'option')
  option.id = 'p-kenji'
  option.setAttribute('data-value', '@kenji')
  option.textContent = 'Kenji Ito'
  people.replaceChildren(option)
  people.removeAttribute('aria-busy')
  await flush()
  assert.equal(isOpen(people), true)
  assert.equal(active(), 'p-kenji', 'the first of the new options is the active one')
  key(field, 'Enter')
  assert.equal(field.value, '@kenji ')
})

test('suggest: a busy list with nothing to show waits closed, and opens when its options arrive', async () => {
  const { people, type, isOpen, flush, document } = setup({ filter: false })
  people.replaceChildren()
  people.setAttribute('aria-busy', 'true')
  type('@k')
  assert.equal(isOpen(people), false)
  const option = document.createElement('div')
  option.setAttribute('role', 'option')
  option.textContent = 'Kenta Nakamura'
  people.append(option)
  people.removeAttribute('aria-busy')
  await flush()
  assert.equal(isOpen(people), true)
})

test('suggest: the status is told how many suggestions there are, after a pause', async () => {
  const { type, one, key, field } = setup({ announce: (count: number) => `${count} people` })
  const status = one('.composer-status')
  const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
  type('@')
  type('@ke')
  assert.equal(status.textContent, '', 'each key of a reader still typing says nothing')
  await wait(450)
  assert.equal(status.textContent, '1 people')
  type('/zz')
  await wait(450)
  assert.equal(status.textContent, 'No commands match.', 'a list with none says its own line')
  type('/')
  key(field, 'Escape')
  assert.equal(status.textContent, '', 'a closed list says nothing')
})

test('suggest: a read-only field opens nothing, and the field itself may be the root', () => {
  const page = dom(markup)
  const field = page.one('.composer-field')
  const detach = suggest(field)
  field.focus()
  field.value = '@'
  field.setSelectionRange(1, 1)
  field.readOnly = true
  field.dispatchEvent(new page.window.Event('input', { bubbles: true }))
  assert.equal(page.isOpen(page.one('#people')), false)
  field.readOnly = false
  field.dispatchEvent(new page.window.Event('input', { bubbles: true }))
  assert.equal(page.isOpen(page.one('#people')), true)
  detach()
})

test('suggest: detach closes the list and removes the listeners', () => {
  const { field, people, type, key, detach, isOpen } = setup()
  type('@')
  detach()
  assert.equal(isOpen(people), false)
  assert.equal(field.hasAttribute('aria-activedescendant'), false)
  type('@k')
  assert.equal(isOpen(people), false)
  assert.equal(key(field, 'ArrowDown'), false)
})

test('suggest: attach finds a composer and leaves its lists to it', () => {
  const page = dom(markup)
  const detach = attach(page.document as unknown as Document)
  const field = page.one('.composer-field')
  field.focus()
  field.value = '@'
  field.setSelectionRange(1, 1)
  field.dispatchEvent(new page.window.Event('input', { bubbles: true }))
  assert.equal(page.isOpen(page.one('#people')), true)
  page.click(page.one('#p-kenta'))
  assert.equal(field.value, '@kenta ')
  assert.equal(page.one('#p-kenta').hasAttribute('aria-checked'), false, 'the listbox behavior did not take the list')
  detach()
})

test('suggest: an arrow with Shift held selects the field\'s text and is left to it', () => {
  const { field, key, type, active } = setup()
  type('@')
  const first = active()
  assert.equal(key(field, 'ArrowUp', { shiftKey: true }), false)
  assert.equal(active(), first)
})
