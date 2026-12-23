import { afterEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { dom } from './dom.ts'
import { listbox } from '../../behaviors/listbox.js'

/** happy-dom catches what a listener throws and reports it on the window; a test must not pass over it. */
const thrown: unknown[] = []
afterEach(() => assert.deepEqual(thrown.splice(0), [], 'a listener threw'))

/**
 * The listbox's behavior moves two states: the active option, aria-selected on the option and
 * aria-activedescendant on the list, and the chosen one, aria-checked. The markup is the contract's example
 * with more options, a disabled one among them.
 */
const markup = (attributes = '') => `<div class="listbox" role="listbox" aria-label="Framework" tabindex="0" aria-activedescendant="fw-astro" ${attributes}>
  <div class="listbox-option" role="option" id="fw-astro" aria-selected="true" aria-checked="true">Astro</div>
  <div class="listbox-option" role="option" id="fw-next" aria-checked="false">Next.js</div>
  <div class="listbox-option" role="option" id="fw-nuxt" aria-checked="false" aria-disabled="true">Nuxt</div>
  <div class="listbox-option" role="option" id="fw-svelte" aria-checked="false">SvelteKit</div>
  <div class="listbox-option" role="option" id="fw-solid" aria-checked="false">Solid Start</div>
</div>`

function setup(html = markup()) {
  const page = dom(html)
  page.window.addEventListener('error', (event: any) => thrown.push(event.error ?? event.message))
  const root = page.one('.listbox')
  const heard: string[] = []
  page.document.body.addEventListener('input', (event: any) => { if (event.target === root) heard.push('input') })
  page.document.body.addEventListener('change', (event: any) => { if (event.target === root) heard.push('change') })
  /** The id of the active option, checked both ways the behavior says it. */
  const active = () => {
    const selected = page.all('[role="option"][aria-selected="true"]')
    assert.equal(selected.length, 1, 'one option is active')
    assert.equal(root.getAttribute('aria-activedescendant'), selected[0].id, 'aria-activedescendant names the active option')
    return selected[0].id as string
  }
  const checked = () => page.all('[role="option"][aria-checked="true"]').map(option => option.id as string)
  return { ...page, root, heard, active, checked }
}

test('listbox: ArrowDown and ArrowUp move the active option, skip a disabled one and stop at the ends', () => {
  const { root, key, active } = setup()
  listbox(root)
  assert.equal(key(root, 'ArrowDown'), true, 'a key the behavior handles is prevented')
  assert.equal(active(), 'fw-next')
  key(root, 'ArrowDown')
  assert.equal(active(), 'fw-svelte', 'Nuxt is disabled')
  key(root, 'ArrowDown')
  assert.equal(active(), 'fw-solid')
  assert.equal(key(root, 'ArrowDown'), true)
  assert.equal(active(), 'fw-solid', 'the last option is the end')
  key(root, 'ArrowUp')
  key(root, 'ArrowUp')
  assert.equal(active(), 'fw-next', 'Nuxt is skipped on the way back')
  key(root, 'ArrowUp')
  assert.equal(key(root, 'ArrowUp'), true)
  assert.equal(active(), 'fw-astro', 'the first option is the end')
})

test('listbox: the active option is scrolled into view', () => {
  const { root, one, key } = setup()
  const seen: unknown[] = []
  one('#fw-next').scrollIntoView = (options: unknown) => { seen.push(options) }
  listbox(root)
  key(root, 'ArrowDown')
  assert.deepEqual(seen, [{ block: 'nearest' }])
})

test('listbox: Home and End move to the first and the last option', () => {
  const { root, key, active } = setup()
  listbox(root)
  assert.equal(key(root, 'End'), true)
  assert.equal(active(), 'fw-solid')
  assert.equal(key(root, 'Home'), true)
  assert.equal(active(), 'fw-astro')
})

test('listbox: Home and End skip a disabled option at an end', () => {
  const { root, one, key, active } = setup()
  one('#fw-astro').setAttribute('aria-disabled', 'true')
  one('#fw-solid').setAttribute('aria-disabled', 'true')
  listbox(root)
  key(root, 'End')
  assert.equal(active(), 'fw-svelte')
  key(root, 'Home')
  assert.equal(active(), 'fw-next')
})

test('listbox: Enter and Space choose the active option, one at a time', () => {
  const { root, key, checked, heard, all } = setup()
  listbox(root)
  key(root, 'ArrowDown')
  assert.deepEqual(checked(), ['fw-astro'], 'moving does not choose')
  assert.equal(key(root, 'Enter'), true)
  assert.deepEqual(checked(), ['fw-next'])
  assert.deepEqual(all('[role="option"]').map(option => option.getAttribute('aria-checked')), ['false', 'true', 'false', 'false', 'false'])
  assert.deepEqual(heard, ['input', 'change'])
  key(root, 'ArrowDown')
  assert.equal(key(root, ' '), true)
  assert.deepEqual(checked(), ['fw-svelte'])
  assert.deepEqual(heard, ['input', 'change', 'input', 'change'])
  key(root, 'Enter')
  assert.deepEqual(checked(), ['fw-svelte'], 'choosing the chosen option keeps it')
  assert.equal(heard.length, 4, 'and changes nothing, so nothing is dispatched')
})

test('listbox: with aria-multiselectable, Enter and Space check and uncheck the active option by itself', () => {
  const { root, key, checked, heard } = setup(markup('aria-multiselectable="true"'))
  listbox(root)
  key(root, 'ArrowDown')
  key(root, ' ')
  assert.deepEqual(checked(), ['fw-astro', 'fw-next'])
  key(root, 'End')
  key(root, 'Enter')
  assert.deepEqual(checked(), ['fw-astro', 'fw-next', 'fw-solid'])
  key(root, ' ')
  assert.deepEqual(checked(), ['fw-astro', 'fw-next'])
  assert.deepEqual(heard, ['input', 'change', 'input', 'change', 'input', 'change'])
})

test('listbox: typed letters move to the next option that starts with them', (t) => {
  const { root, key, active } = setup()
  let now = 1_000
  t.mock.method(Date, 'now', () => now)
  listbox(root)
  assert.equal(key(root, 's'), true, 'a typed letter is prevented')
  assert.equal(active(), 'fw-svelte')
  now += 100
  key(root, 'o')
  assert.equal(active(), 'fw-solid', 'letters typed together are read together: "so"')
  now += 1_000
  key(root, 'N')
  assert.equal(active(), 'fw-next', 'after a pause the letters start again, in any case; disabled Nuxt is never found')
  now += 1_000
  key(root, 'n')
  assert.equal(active(), 'fw-next', 'the only enabled match keeps the place')
  now += 1_000
  key(root, 'z')
  assert.equal(active(), 'fw-next', 'no match, no move')
})

test('listbox: one letter pressed again walks through the options that start with it', (t) => {
  const { root, key, active } = setup()
  let now = 1_000
  t.mock.method(Date, 'now', () => now)
  listbox(root)
  key(root, 's')
  assert.equal(active(), 'fw-svelte')
  now += 100
  key(root, 's')
  assert.equal(active(), 'fw-solid')
  now += 100
  key(root, 's')
  assert.equal(active(), 'fw-svelte', 'and around again')
})

test('listbox: hidden options are skipped by every key', () => {
  const { root, one, key, active } = setup()
  one('#fw-next').hidden = true
  one('#fw-solid').hidden = true
  listbox(root)
  key(root, 'ArrowDown')
  assert.equal(active(), 'fw-svelte')
  key(root, 'End')
  assert.equal(active(), 'fw-svelte')
  key(root, 'n')
  assert.equal(active(), 'fw-svelte')
})

test('listbox: a key it does not handle is left alone', () => {
  const { root, key, active, checked } = setup()
  listbox(root)
  assert.equal(key(root, 'Tab'), false)
  assert.equal(key(root, 'Escape'), false)
  assert.equal(key(root, 'ArrowRight'), false)
  assert.equal(key(root, 'ArrowDown', { altKey: true }), false)
  assert.equal(key(root, 'a', { ctrlKey: true }), false)
  assert.equal(key(root, 's', { metaKey: true }), false)
  assert.equal(active(), 'fw-astro')
  assert.deepEqual(checked(), ['fw-astro'])
})

test('listbox: focus on a list with no active option starts from the chosen one, or from the first', () => {
  const html = markup().replace(' aria-activedescendant="fw-astro"', '').replace(' aria-selected="true" aria-checked="true"', ' aria-checked="false"')
  const first = setup(html)
  listbox(first.root)
  assert.equal(first.root.hasAttribute('aria-activedescendant'), false, 'nothing is active before focus')
  first.root.focus()
  assert.equal(first.active(), 'fw-astro')
  assert.deepEqual(first.checked(), [], 'focus does not choose')
  assert.equal(first.document.activeElement, first.root, 'focus stays on the list')

  const chosen = setup(html.replace('id="fw-svelte" aria-checked="false"', 'id="fw-svelte" aria-checked="true"'))
  listbox(chosen.root)
  chosen.root.focus()
  assert.equal(chosen.active(), 'fw-svelte')
})

test('listbox: focus that a press brings does not move the active option: the click that follows does', () => {
  const html = markup().replace(' aria-activedescendant="fw-astro"', '').replace(' aria-selected="true" aria-checked="true"', ' aria-checked="true"')
  const { root, one, pointer, click, active, checked, all } = setup(html)
  const scrolled: string[] = []
  for (const option of all('[role="option"]')) option.scrollIntoView = () => { scrolled.push(option.id) }
  listbox(root)
  // A press on another option: the browser focuses the list between the press and the click.
  pointer(one('#fw-solid'), 'pointerdown')
  root.focus()
  assert.equal(root.hasAttribute('aria-activedescendant'), false, 'the chosen option is not made active under the pointer')
  assert.deepEqual(scrolled, [], 'so nothing scrolls before the click')
  pointer(one('#fw-solid'), 'pointerup')
  click(one('#fw-solid'))
  assert.equal(active(), 'fw-solid')
  assert.deepEqual(checked(), ['fw-solid'], 'the click chooses the option that was pressed')
  // Focus from the keyboard, afterwards, behaves as before.
  root.blur()
  root.removeAttribute('aria-activedescendant')
  one('#fw-solid').removeAttribute('aria-selected')
  root.focus()
  assert.equal(active(), 'fw-solid', 'focus without a press starts from the chosen option')
})

test('listbox: a press dragged off the list and let go outside does not keep the next focus from the keys', () => {
  const html = markup().replace(' aria-activedescendant="fw-astro"', '').replace(' aria-selected="true" aria-checked="true"', ' aria-checked="true"')
  const { root, one, pointer, active, document } = setup(html)
  listbox(root)
  pointer(one('#fw-solid'), 'pointerdown')
  pointer(document.body, 'pointerup')
  root.focus()
  assert.equal(active(), 'fw-astro', 'focus from the keyboard starts from the chosen option')
})

test('listbox: with no active option, ArrowDown starts at the first and ArrowUp at the last', () => {
  const html = markup().replace(' aria-activedescendant="fw-astro"', '').replace(' aria-selected="true"', '')
  const down = setup(html)
  listbox(down.root)
  down.key(down.root, 'ArrowDown')
  assert.equal(down.active(), 'fw-astro')
  const up = setup(html)
  listbox(up.root)
  up.key(up.root, 'ArrowUp')
  assert.equal(up.active(), 'fw-solid')
  const none = setup(html)
  listbox(none.root)
  assert.equal(none.key(none.root, 'Enter'), false, 'with nothing active, Enter has nothing to choose')
  assert.deepEqual(none.checked(), ['fw-astro'])
})

test('listbox: a click makes an option active and chooses it; a disabled option does neither', () => {
  const { root, one, click, active, checked, heard } = setup()
  listbox(root)
  click(one('#fw-svelte'))
  assert.equal(active(), 'fw-svelte')
  assert.deepEqual(checked(), ['fw-svelte'])
  assert.deepEqual(heard, ['input', 'change'])
  click(one('#fw-nuxt'))
  assert.equal(active(), 'fw-svelte')
  assert.deepEqual(checked(), ['fw-svelte'])
  assert.equal(heard.length, 2)
})

test('listbox: an option without an id is given one when it becomes active', () => {
  const { root, all, key } = setup(markup().replace(/ id="fw-[a-z]+"/g, '').replace(' aria-activedescendant="fw-astro"', ''))
  listbox(root)
  key(root, 'ArrowDown')
  const option = all('[role="option"]')[1]
  assert.ok(option.id, 'the option has an id')
  assert.equal(root.getAttribute('aria-activedescendant'), option.id)
  assert.equal(all('[role="option"]').filter(other => other.id).length, 1, 'only the option that is pointed at')
})

test('listbox: a listbox that a combobox controls is left to that combobox', () => {
  const { root, one, click, key, checked } = setup(`<input role="combobox" aria-controls="frameworks">${markup('id="frameworks"')}`)
  listbox(root)
  assert.equal(key(root, 'ArrowDown'), false)
  click(one('#fw-svelte'))
  assert.deepEqual(checked(), ['fw-astro'])
})

test('listbox: detach removes the listeners, and attaching twice leaves one behavior', () => {
  const { root, one, key, click, active, checked, heard } = setup()
  listbox(root)
  const detach = listbox(root)
  key(root, 'ArrowDown')
  key(root, 'Enter')
  assert.equal(active(), 'fw-next')
  assert.deepEqual(heard, ['input', 'change'], 'one behavior answers, not two')
  detach()
  assert.equal(key(root, 'ArrowDown'), false)
  assert.equal(key(root, 's'), false)
  click(one('#fw-solid'))
  assert.equal(active(), 'fw-next')
  assert.deepEqual(checked(), ['fw-next'])
  assert.equal(heard.length, 2)
})

test('listbox: in a multiselectable list Shift with an arrow checks the run from the option chosen last', () => {
  const { root, one, click, key, active, checked, heard } = setup(markup('aria-multiselectable="true"'))
  listbox(root)
  click(one('#fw-next'))
  assert.deepEqual(checked(), ['fw-astro', 'fw-next'])
  heard.length = 0
  assert.equal(key(root, 'ArrowDown', { shiftKey: true }), true)
  assert.equal(active(), 'fw-svelte', 'Nuxt is disabled')
  assert.deepEqual(checked(), ['fw-astro', 'fw-next', 'fw-svelte'], 'the disabled option in the run stays as it is')
  assert.deepEqual(heard, ['input', 'change'])
  key(root, 'ArrowDown', { shiftKey: true })
  assert.deepEqual(checked(), ['fw-astro', 'fw-next', 'fw-svelte', 'fw-solid'])
})

test('listbox: Shift with Space and a Shift-click check the run up to the option', () => {
  const { root, one, click, key, checked } = setup(markup('aria-multiselectable="true"').replace('aria-selected="true" aria-checked="true"', 'aria-checked="false"').replace(' aria-activedescendant="fw-astro"', ''))
  listbox(root)
  click(one('#fw-next'))
  click(one('#fw-solid'), { shiftKey: true })
  assert.deepEqual(checked(), ['fw-next', 'fw-svelte', 'fw-solid'])
  click(one('#fw-astro'))
  key(root, 'ArrowDown')
  key(root, ' ', { shiftKey: true })
  assert.deepEqual(checked(), ['fw-astro', 'fw-next', 'fw-svelte', 'fw-solid'], 'Astro to Next.js, both already or now checked')
})

test('listbox: Control or Command with Shift and Home or End checks up to the first or the last', () => {
  const { root, one, click, key, active, checked } = setup(markup('aria-multiselectable="true"').replace('aria-selected="true" aria-checked="true"', 'aria-checked="false"').replace(' aria-activedescendant="fw-astro"', ''))
  listbox(root)
  click(one('#fw-svelte'))
  assert.equal(key(root, 'End', { shiftKey: true, ctrlKey: true }), true)
  assert.equal(active(), 'fw-solid')
  assert.deepEqual(checked(), ['fw-svelte', 'fw-solid'])
  key(root, 'Home', { shiftKey: true, metaKey: true })
  assert.equal(active(), 'fw-astro')
  assert.deepEqual(checked(), ['fw-astro', 'fw-next', 'fw-svelte', 'fw-solid'])
})

test('listbox: Control or Command with A checks every option, and unchecks them all once they are', () => {
  const { root, key, checked, heard } = setup(markup('aria-multiselectable="true"'))
  listbox(root)
  assert.equal(key(root, 'a', { ctrlKey: true }), true)
  assert.deepEqual(checked(), ['fw-astro', 'fw-next', 'fw-svelte', 'fw-solid'])
  key(root, 'A', { metaKey: true })
  assert.deepEqual(checked(), [])
  assert.deepEqual(heard, ['input', 'change', 'input', 'change'])
})

test('listbox: in a list of one choice, the run keys and Control with A are left alone', () => {
  const { root, key, active, checked } = setup()
  listbox(root)
  assert.equal(key(root, 'a', { ctrlKey: true }), false)
  key(root, 'ArrowDown', { shiftKey: true })
  assert.equal(active(), 'fw-next', 'Shift with an arrow still moves')
  assert.deepEqual(checked(), ['fw-astro'])
})

test('listbox: Space, Enter and Control+A held down choose once', () => {
  const { root, key, checked, heard } = setup(markup('aria-multiselectable="true"'))
  listbox(root)
  key(root, 'ArrowDown')
  assert.equal(key(root, ' '), true)
  assert.deepEqual(checked(), ['fw-astro', 'fw-next'])
  assert.equal(key(root, ' ', { repeat: true }), true, 'a repeat is still prevented')
  assert.equal(key(root, 'Enter', { repeat: true }), true)
  assert.deepEqual(checked(), ['fw-astro', 'fw-next'], 'and does not uncheck the option')
  key(root, 'a', { ctrlKey: true })
  assert.deepEqual(checked(), ['fw-astro', 'fw-next', 'fw-svelte', 'fw-solid'])
  assert.equal(key(root, 'a', { ctrlKey: true, repeat: true }), true)
  assert.deepEqual(checked(), ['fw-astro', 'fw-next', 'fw-svelte', 'fw-solid'], 'the repeat does not uncheck them all')
  assert.deepEqual(heard, ['input', 'change', 'input', 'change'])
})

test('listbox: a value given as a number names the option whose data-value writes it, and checks one of a single list', () => {
  const { root, checked } = setup(markup().replace('id="fw-next"', 'id="fw-next" data-value="2"').replace('id="fw-svelte"', 'id="fw-svelte" data-value="2"'))
  const handle = listbox(root)
  handle.value = 2 as never
  assert.deepEqual(checked(), ['fw-next'], 'two options that stand for one value: the list of one choice checks the first')
  assert.equal(handle.value, '2')
  handle.value = null
  assert.deepEqual(checked(), [])
})

test('listbox: focus that finds the active option hidden or disabled since starts from the chosen option', () => {
  const { root, active, one } = setup()
  listbox(root)
  one('#fw-astro').removeAttribute('aria-checked')
  one('#fw-svelte').setAttribute('aria-checked', 'true')
  one('#fw-astro').hidden = true
  root.dispatchEvent(new Event('focus'))
  assert.equal(active(), 'fw-svelte')
})

/** Long enough for the observer to have heard. */
const settled = () => new Promise(resolve => setTimeout(resolve))

/** Give the list focus as the Tab key does: happy-dom moves `activeElement` and dispatches `focus`. */
const focus = (root: any) => root.focus()

test('listbox: a busy list is given no active option, and gets one when it is busy no longer', async () => {
  const { root, all, key, checked } = setup(markup('aria-busy="true"').replace(' aria-activedescendant="fw-astro"', '').replace(' aria-selected="true"', ''))
  listbox(root)
  focus(root)
  assert.equal(all('[aria-selected="true"]').length, 0, 'what the list shows answered an older question')
  assert.equal(root.hasAttribute('aria-activedescendant'), false)
  assert.equal(key(root, 'Enter'), false, 'with no active option Enter chooses nothing')
  assert.deepEqual(checked(), ['fw-astro'])

  root.removeAttribute('aria-busy')
  await settled()
  assert.equal(root.getAttribute('aria-activedescendant'), 'fw-astro', 'the chosen option becomes the active one')
})

test('listbox: an option the reader moved to in a busy list stays theirs to choose', async () => {
  const { root, key, active, checked } = setup(markup('aria-busy="true"').replace(' aria-activedescendant="fw-astro"', '').replace(' aria-selected="true"', ''))
  listbox(root)
  focus(root)
  key(root, 'ArrowDown')
  key(root, 'ArrowDown')
  assert.equal(active(), 'fw-next')
  key(root, 'Enter')
  assert.deepEqual(checked(), ['fw-next'])
})

test('listbox: options written while the list holds focus get an active option; elsewhere they do not', async () => {
  const { root, one, all, document } = setup()
  listbox(root)
  // Without focus, the list is left as the page wrote it.
  one('#fw-astro').remove()
  await settled()
  assert.equal(all('[aria-selected="true"]').length, 0)

  focus(root)
  assert.equal(root.getAttribute('aria-activedescendant'), 'fw-next', 'focus starts from the first option')
  one('#fw-next').remove()
  await settled()
  assert.equal(document.activeElement, root)
  assert.equal(root.getAttribute('aria-activedescendant'), 'fw-svelte', 'an active option that left is replaced; Nuxt is disabled')
})

test('listbox: an action is clicked and never chosen', () => {
  const { root, one, key, click, checked, heard, active } = setup(markup().replace('</div>\n</div>', '</div>\n  <div class="listbox-option listbox-action" role="option" id="fw-other">Suggest a framework</div>\n</div>'))
  const handle = listbox(root)
  const action = one('#fw-other')
  let clicks = 0
  action.addEventListener('click', () => clicks++)
  key(root, 'End')
  assert.equal(active(), 'fw-other', 'the keys land on it')
  assert.equal(key(root, 'Enter'), true)
  assert.equal(clicks, 1, 'Enter clicks it')
  key(root, ' ')
  assert.equal(clicks, 2, 'and so does Space')
  key(root, 'Enter', { repeat: true })
  assert.equal(clicks, 2, 'a key held down clicks once')
  click(action)
  assert.equal(clicks, 3)
  assert.deepEqual(checked(), ['fw-astro'], 'what is chosen is as it was')
  assert.equal(action.hasAttribute('aria-checked'), false)
  assert.deepEqual(heard, [], 'no input or change says a value was chosen')
  handle.value = 'Suggest a framework'
  assert.equal(action.hasAttribute('aria-checked'), false, 'a value names no action')
})

test('listbox: a run starts from the option the keys are on when the one it started from has left the list', () => {
  const { window, all, key } = dom(`<div class="listbox" role="listbox" aria-multiselectable="true" tabindex="0">${['a', 'b', 'c', 'd'].map(each => `<div role="option" class="listbox-option" id="${each}" aria-checked="false">${each}</div>`).join('')}</div>`)
  const root = window.document.querySelector('.listbox') as unknown as HTMLElement
  listbox(root)
  key(root, 'ArrowDown')
  key(root, ' ')
  window.document.getElementById('a')!.remove()
  key(root, 'ArrowDown')
  key(root, 'ArrowDown', { shiftKey: true })
  assert.deepEqual(all('[aria-checked="true"]').map(option => option.id), ['b', 'c'])
})
