import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dom } from './dom.ts'
import { copy } from '../../behaviors/copy.js'

const markup = `<p>
  <code class="code" id="key">  pk_live_9f2c  </code>
  <button type="button" class="btn copy" id="by-target" commandfor="key" command="--copy">Copy</button>
  <output class="copy-status"></output>
</p>
<p>
  <input class="input" id="field" value="https://atlas.dev/p/9f2c">
  <button type="button" class="btn copy" id="by-field" commandfor="field" command="--copy">Copy</button>
  <output class="copy-status"></output>
</p>
<pre class="code-block" id="block"><code>@theme {
  --color-brand: indigo;
}
</code></pre>
<button type="button" class="btn copy" id="by-block" commandfor="block" command="--copy">Copy</button>
<output class="copy-status"></output>
<button type="button" class="btn copy" id="by-value" value="https://atlas.dev/projects/9f2c1a7e04" commandfor="key" command="--copy">Copy</button>
<output class="copy-status"></output>
<button type="button" class="btn copy" id="disabled" commandfor="key" command="--copy" disabled>Copy</button>
<output class="copy-status"></output>`

const tick = () => new Promise(resolve => setTimeout(resolve, 0))

/** A clipboard that keeps what it is given, or refuses. */
function clipboard(page: ReturnType<typeof dom>, refuses = false) {
  const written: string[] = []
  Object.defineProperty(page.window.navigator, 'clipboard', {
    value: { writeText: (text: string) => refuses ? Promise.reject(new Error('NotAllowedError')) : (written.push(text), Promise.resolve()) },
    configurable: true,
  })
  return written
}

test('copy: copies what commandfor points at, as it reads, and says so for a moment', async () => {
  const page = dom(markup)
  const written = clipboard(page)
  const button = page.one('#by-target')
  const status = button.nextElementSibling
  copy(button, { duration: 30 })
  page.click(button)
  await tick()
  assert.deepEqual(written, ['pk_live_9f2c'], 'a value in a line of words is copied without the spaces around it')
  assert.equal(status.textContent, 'Copied')
  await new Promise(resolve => setTimeout(resolve, 50))
  assert.equal(status.textContent, '', 'the status empties again, so the icon comes back')
  assert.deepEqual(page.errors, [])
})

test('copy: a field gives its value, a block keeps its lines, and a value of its own wins', async () => {
  const page = dom(markup)
  const written = clipboard(page)
  for (const id of ['#by-field', '#by-block', '#by-value']) {
    copy(page.one(id))
    page.click(page.one(id))
  }
  await tick()
  assert.deepEqual(written, ['https://atlas.dev/p/9f2c', '@theme {\n  --color-brand: indigo;\n}', 'https://atlas.dev/projects/9f2c1a7e04'])
})

test('copy: a disabled button copies nothing, and the status says "Copied" in the page\'s language', async () => {
  const page = dom(markup)
  const written = clipboard(page)
  copy(page.one('#disabled'))
  page.click(page.one('#disabled'))
  copy(page.one('#by-target'), { label: '已複製' })
  page.click(page.one('#by-target'))
  await tick()
  assert.deepEqual(written, ['pk_live_9f2c'])
  assert.equal(page.one('#by-target').nextElementSibling.textContent, '已複製')
  assert.equal(page.one('#disabled').nextElementSibling.textContent, '')
})

test('copy: where the clipboard refuses, the value is selected for the keys and the status claims nothing', async () => {
  const page = dom(markup)
  clipboard(page, true)
  copy(page.one('#by-field'))
  page.click(page.one('#by-field'))
  copy(page.one('#by-target'))
  await tick()
  const field = page.one<HTMLInputElement>('#field')
  assert.equal(page.document.activeElement, field, 'a field takes the focus')
  assert.equal([field.selectionStart, field.selectionEnd].join(), `0,${field.value.length}`, 'with its value selected')
  assert.equal(page.one('#by-field').nextElementSibling.textContent, '')
  page.click(page.one('#by-target'))
  await tick()
  assert.equal(page.document.getSelection()?.toString().trim(), 'pk_live_9f2c', 'a value on the page is selected')
  assert.equal(page.one('#by-target').nextElementSibling.textContent, '')
})

test('copy: with words for a refusal, the status says them as an alert, and never as a copy', async () => {
  const page = dom(markup)
  clipboard(page, true)
  const button = page.one('#by-target')
  const status = button.nextElementSibling
  copy(button, { refused: 'Not copied. Press Ctrl+C to copy the selected key.', duration: 30 })
  page.click(button)
  await tick()
  assert.equal(page.document.getSelection()?.toString().trim(), 'pk_live_9f2c', 'the value is selected for the keys')
  assert.equal(status.textContent, 'Not copied. Press Ctrl+C to copy the selected key.')
  assert.equal(status.getAttribute('role'), 'alert', 'which is how the stylesheet keeps the check away')
  assert.ok(!status.matches(':not(:empty, [role="alert"])'), 'the status does not read as copied')
  await new Promise(resolve => setTimeout(resolve, 50))
  assert.equal(status.textContent, '', 'the words leave after a moment')
  assert.equal(status.hasAttribute('role'), false, 'and the status is an output again')

  // A button with a value of its own and nothing to point at has nothing to select, and still says it.
  const alone = page.one('#by-value')
  alone.removeAttribute('commandfor')
  copy(alone, { refused: 'Not copied' })
  page.click(alone)
  await tick()
  assert.equal(alone.nextElementSibling.textContent, 'Not copied')
  assert.equal(alone.nextElementSibling.getAttribute('role'), 'alert')
  assert.deepEqual(page.errors, [])
})

test('copy: a page with no clipboard at all is told the same, and a copy after a refusal is a copy again', async () => {
  const page = dom(markup)
  Object.defineProperty(page.window.navigator, 'clipboard', { value: undefined, configurable: true })
  const button = page.one('#by-field')
  const status = button.nextElementSibling
  const detach = copy(button, { refused: 'Press Ctrl+C to copy the link.' })
  page.click(button)
  assert.equal(page.document.activeElement, page.one('#field'), 'the field takes the focus')
  assert.equal(status.textContent, 'Press Ctrl+C to copy the link.', 'at once: there was nothing to wait for')
  assert.equal(status.getAttribute('role'), 'alert')

  const written = clipboard(page)
  page.click(button)
  await tick()
  assert.deepEqual(written, ['https://atlas.dev/p/9f2c'])
  assert.equal(status.textContent, 'Copied')
  assert.equal(status.hasAttribute('role'), false, 'the alert is gone with its words, so the check may show')

  // The other way round: a refusal takes back a "Copied" that is still held, with or without words for it.
  clipboard(page, true)
  page.click(button)
  await tick()
  assert.equal(status.textContent, 'Press Ctrl+C to copy the link.')
  assert.equal(status.getAttribute('role'), 'alert')
  detach()
  assert.equal(status.textContent, '')
  assert.equal(status.hasAttribute('role'), false, 'detaching leaves no alert behind')

  clipboard(page)
  copy(button)
  page.click(button)
  await tick()
  assert.equal(status.textContent, 'Copied')
  clipboard(page, true)
  page.click(button)
  await tick()
  assert.equal(status.textContent, '', 'without words, a refusal still takes the check away')
})

test('copy: detaching empties the status and stops copying', async () => {
  const page = dom(markup)
  const written = clipboard(page)
  const button = page.one('#by-target')
  const detach = copy(button)
  page.click(button)
  await tick()
  detach()
  assert.equal(button.nextElementSibling.textContent, '')
  page.click(button)
  await tick()
  assert.deepEqual(written, ['pk_live_9f2c'])
})

test('copy: inside a shadow root it copies what stands there', async () => {
  const page = dom('<div id="host"></div>')
  const written = clipboard(page)
  const shadow = page.one<any>('#host').attachShadow({ mode: 'open' })
  shadow.innerHTML = '<code id="key">pk_live_9f2c</code><button type="button" class="btn copy" commandfor="key" command="--copy">Copy</button><output class="copy-status"></output>'
  copy(shadow.querySelector('.copy'))
  page.click(shadow.querySelector('.copy'))
  await tick()
  assert.deepEqual(written, ['pk_live_9f2c'])
  assert.deepEqual(page.errors, [])
})

test('copy: words are copied as they read, a broken line as a line and the lines of the markup as spaces', async () => {
  const page = dom(`<address id="address">Atlas Ltd.<br>
    12 Harbour Street,
    Taipei 100</address>
  <button type="button" class="btn copy" commandfor="address" command="--copy">Copy</button>
  <pre id="block">one<br>  two</pre>
  <button type="button" class="btn copy" commandfor="block" command="--copy">Copy</button>`)
  const written = clipboard(page)
  for (const button of page.all('.copy')) {
    copy(button as HTMLButtonElement)
    page.click(button)
  }
  await tick()
  assert.deepEqual(written, ['Atlas Ltd.\n12 Harbour Street, Taipei 100', 'one\n  two'])
  assert.equal(page.all('#address br').length, 1, 'the page keeps its own')
})
