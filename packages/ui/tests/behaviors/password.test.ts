import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dom } from './dom.ts'
import { password } from '../../behaviors/password.js'
import { attach } from '../../behaviors/index.js'

const eye = '<svg class="icon input-group-reveal-off" aria-hidden="true"></svg><svg class="icon input-group-reveal-on" aria-hidden="true"></svg>'
const markup = `<form id="sign-in">
  <div class="field">
    <label for="current">Password</label>
    <div class="input-group">
      <input class="input-group-field" id="current" type="password" name="password" autocomplete="current-password" spellcheck="false" aria-describedby="current-hint" value="correct horse">
      <button type="button" class="btn btn-quiet btn-square input-group-reveal" id="named" aria-label="Show password" aria-pressed="false" aria-controls="current">${eye}</button>
    </div>
    <p class="field-hint" id="current-hint">The one you chose when you joined.</p>
    <p class="field-caps" id="current-caps" hidden>Caps Lock is on.</p>
  </div>
  <button class="btn">Sign in</button>
</form>
<div class="input-group">
  <input class="input-group-field" type="password" autocomplete="new-password" aria-label="New password">
  <button type="button" class="btn btn-quiet btn-square input-group-reveal" id="unnamed" aria-label="Show password" aria-pressed="false">${eye}</button>
</div>
<div class="input-group">
  <input class="input-group-field" id="off" type="password" aria-label="Recovery code" disabled>
  <button type="button" class="btn btn-quiet btn-square input-group-reveal" id="disabled" aria-label="Show password" aria-pressed="false" aria-controls="off" disabled>${eye}</button>
</div>`

/** A key event that reports the lock, as a real key press does. */
function press(page: ReturnType<typeof dom>, target: any, type: 'keydown' | 'keyup', lock: boolean | undefined) {
  const event = new page.window.KeyboardEvent(type, { key: 'a', bubbles: true })
  Object.defineProperty(event, 'getModifierState', { value: lock === undefined ? undefined : (name: string) => name === 'CapsLock' && lock })
  target.dispatchEvent(event)
}

test('password: a press shows the characters and another hides them, and the button says which', () => {
  const page = dom(markup)
  const button = page.one('#named')
  const field = page.one('#current')
  password(button)
  assert.equal(button.getAttribute('aria-pressed'), 'false')
  page.click(button)
  assert.equal(field.type, 'text', 'the field is a text field while the password shows')
  assert.equal(button.getAttribute('aria-pressed'), 'true')
  assert.equal(button.getAttribute('aria-label'), 'Show password', 'the name says one thing in both states')
  assert.equal(field.value, 'correct horse', 'the value is the one typed')
  assert.equal(field.getAttribute('autocomplete'), 'current-password', 'the password manager still knows the field')
  page.click(button)
  assert.equal(field.type, 'password')
  assert.equal(button.getAttribute('aria-pressed'), 'false')
  assert.deepEqual(page.errors, [])
})

test('password: the caret and the selection are where they were, and the pointer does not take the focus', () => {
  const page = dom(markup)
  const button = page.one('#named')
  const field = page.one('#current')
  password(button)
  field.focus()
  field.setSelectionRange(3, 7, 'backward')
  const down = new page.window.MouseEvent('mousedown', { bubbles: true, cancelable: true })
  button.dispatchEvent(down)
  assert.equal(down.defaultPrevented, true, 'the press is refused its focus, so the field keeps it')
  page.click(button)
  assert.equal(field.type, 'text')
  assert.equal(page.document.activeElement, field, 'focus stays in the field')
  assert.deepEqual([field.selectionStart, field.selectionEnd], [3, 7], 'the selection is put back after the type changed')
  page.click(button)
  assert.deepEqual([field.selectionStart, field.selectionEnd], [3, 7])
  assert.equal(page.document.activeElement, field)
})

test('password: Enter and Space are the button\'s own click, and leave the focus on it', () => {
  const page = dom(markup)
  const button = page.one('#named')
  const field = page.one('#current')
  password(button)
  button.focus()
  // A button turns Enter and Space into a click by itself; the click carries detail 0 when the keys made it.
  page.click(button, { detail: 0 })
  assert.equal(field.type, 'text')
  assert.equal(page.document.activeElement, button, 'the keys keep their place')
})

test('password: a password that shows is hidden when the form is submitted or reset, and when the page is left', () => {
  const page = dom(markup)
  const button = page.one('#named')
  const field = page.one('#current')
  const form = page.one('#sign-in')
  password(button)
  let seen = ''
  // The page's own handler runs after the behavior's, which listens in the capture phase.
  form.addEventListener('submit', (event: Event) => { event.preventDefault(); seen = field.type })
  page.click(button)
  form.dispatchEvent(new page.window.Event('submit', { bubbles: true, cancelable: true }))
  assert.equal(seen, 'password', 'the page reads a password field')
  assert.equal(button.getAttribute('aria-pressed'), 'false')

  page.click(button)
  form.dispatchEvent(new page.window.Event('reset', { bubbles: true, cancelable: true }))
  assert.equal(field.type, 'password', 'a reset hides it')

  page.click(button)
  assert.equal(field.type, 'text')
  page.window.dispatchEvent(new page.window.Event('pagehide'))
  assert.equal(field.type, 'password', 'the browser stores and restores a password field')
  assert.equal(button.getAttribute('aria-pressed'), 'false')
})

test('password: a button without aria-controls takes the field of its group, and names it', () => {
  const page = dom(markup)
  const button = page.one('#unnamed')
  const field = button.previousElementSibling
  const detach = password(button)
  assert.ok(field.id, 'the field is given an id')
  assert.equal(button.getAttribute('aria-controls'), field.id)
  page.click(button)
  assert.equal(field.type, 'text')
  detach()
  assert.equal(field.type, 'password', 'detaching hides the password')
  assert.equal(button.hasAttribute('aria-controls'), false, 'and takes back what the script added')
  assert.equal(field.hasAttribute('id'), false)
})

test('password: the field is the group\'s own before the one an id names, and a button outside a group goes by the id', () => {
  // Two copies of one form: the same ids twice. Each button shows the field beside it.
  const copy = (id: string) => `<div class="input-group"><input class="input-group-field" id="again" type="password" aria-label="Password"><button type="button" class="btn btn-quiet btn-square input-group-reveal" id="${id}" aria-label="Show password" aria-pressed="false" aria-controls="again"></button></div>`
  const page = dom(`${copy('first')}${copy('second')}<input class="input" id="alone" type="password" aria-label="Recovery key"><button type="button" class="btn btn-quiet btn-square input-group-reveal" id="outside" aria-label="Show the recovery key" aria-pressed="false" aria-controls="alone"></button>`)
  const second = page.one('#second')
  password(second)
  page.click(second)
  assert.deepEqual(page.all('#again').map((field: any) => field.type), ['password', 'text'], 'the second copy shows its own field')
  const outside = page.one('#outside')
  password(outside)
  page.click(outside)
  assert.equal(page.one('#alone').type, 'text')
})

test('password: while it can show, nothing proofreads the field, and the markup\'s own choices stay', () => {
  const page = dom(markup)
  const field = page.one('#current')
  const detach = password(page.one('#named'))
  assert.equal(field.getAttribute('spellcheck'), 'false', 'the markup said so already')
  assert.equal(field.getAttribute('autocapitalize'), 'none')
  assert.equal(field.getAttribute('autocorrect'), 'off')
  detach()
  assert.equal(field.getAttribute('spellcheck'), 'false', 'what the markup wrote is not the script\'s to remove')
  assert.equal(field.hasAttribute('autocapitalize'), false)
  assert.equal(field.hasAttribute('autocorrect'), false)
})

test('password: Caps Lock is said while a key reports it, and described with the field only then', () => {
  const page = dom(markup)
  const field = page.one('#current')
  const caps = page.one('#current-caps')
  password(page.one('#named'))
  assert.equal(caps.hidden, true)
  assert.equal(field.getAttribute('aria-describedby'), 'current-hint', 'a hidden line is not part of the description')
  press(page, field, 'keydown', true)
  assert.equal(caps.hidden, false)
  assert.equal(field.getAttribute('aria-describedby'), 'current-hint current-caps')
  press(page, field, 'keyup', true)
  assert.equal(field.getAttribute('aria-describedby'), 'current-hint current-caps', 'it is listed once')
  // An event made by a script, as a password manager's is, knows nothing of the lock and changes nothing.
  press(page, field, 'keydown', undefined)
  assert.equal(caps.hidden, false)
  press(page, field, 'keyup', false)
  assert.equal(caps.hidden, true, 'the lock is off again')
  assert.equal(field.getAttribute('aria-describedby'), 'current-hint')
  press(page, field, 'keydown', true)
  field.dispatchEvent(new page.window.Event('blur'))
  assert.equal(caps.hidden, true, 'leaving the field takes the line away')
  assert.deepEqual(page.errors, [])
})

test('password: a line left showing in the markup is hidden until a key says the lock is on', () => {
  const page = dom(markup)
  const caps = page.one('#current-caps')
  caps.hidden = false
  password(page.one('#named'))
  assert.equal(caps.hidden, true)
})

test('password: a disabled button and a disabled field show nothing', () => {
  const page = dom(markup)
  const button = page.one('#disabled')
  password(button)
  page.click(button)
  assert.equal(page.one('#off').type, 'password')
  button.disabled = false
  page.click(button)
  assert.equal(page.one('#off').type, 'password', 'the field itself is disabled')
})

test('password: attaching twice is safe, detach removes the listeners, and attach() finds the button', () => {
  const page = dom(markup)
  const button = page.one('#named')
  const field = page.one('#current')
  password(button)
  const detach = password(button)
  page.click(button)
  assert.equal(field.type, 'text', 'one listener answers, not two')
  detach()
  assert.equal(field.type, 'password')
  page.click(button)
  assert.equal(field.type, 'password', 'a detached button does nothing')
  press(page, field, 'keydown', true)
  assert.equal(page.one('#current-caps').hidden, true)

  const all = attach(page.document)
  page.click(button)
  assert.equal(field.type, 'text')
  all()
  assert.equal(field.type, 'password')
  assert.deepEqual(page.errors, [])
})

test('password: in a shadow root the button finds the field it names', () => {
  const { document } = dom('<div id="host"></div>')
  const tree = document.getElementById('host')!.attachShadow({ mode: 'open' })
  tree.innerHTML = '<input id="secret" type="password"><button type="button" aria-controls="secret" aria-pressed="false"></button>'
  const button = tree.querySelector('button')!
  password(button as never)
  button.click()
  assert.equal(tree.querySelector('input')!.type, 'text')
})
