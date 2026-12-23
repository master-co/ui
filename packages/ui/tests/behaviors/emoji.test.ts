import { afterEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { dom } from './dom.ts'
import { emoji, emojiTone } from '../../behaviors/emoji.js'
import { attach } from '../../behaviors/index.js'

/** happy-dom catches what a listener throws and reports it on the window; a test must not pass over it. */
const thrown: unknown[] = []
afterEach(() => assert.deepEqual(thrown.splice(0), [], 'a listener threw'))

/**
 * The emoji behavior makes a grid of buttons one list the keys walk in two directions, filters it from its
 * search field, writes a skin tone and says which emoji was chosen. The markup is the picker's, four emoji to
 * a row: a group of six, so a row of four over a row of two, and a group of five. The number of columns is
 * written on the grid, where the behavior reads it: happy-dom does not inherit a custom property from the root.
 */
const groups = `<div class="emoji-group" role="group" aria-labelledby="g-faces">
      <div class="emoji-label" id="g-faces">Smileys</div>
      <button type="button" class="emoji-option" id="grin" aria-label="grinning face" data-keywords="happy smile">😀</button>
      <button type="button" class="emoji-option" id="joy" aria-label="face with tears of joy" data-keywords="laugh funny">😂</button>
      <button type="button" class="emoji-option" id="wink" aria-label="winking face">😉</button>
      <button type="button" class="emoji-option" id="hearts" aria-label="smiling face with heart-eyes" data-keywords="love">😍</button>
      <button type="button" class="emoji-option" id="think" aria-label="thinking face" data-keywords="hmm">🤔</button>
      <button type="button" class="emoji-option" id="party" aria-label="partying face" data-keywords="celebrate">🥳</button>
    </div>
    <div class="emoji-group" role="group" aria-labelledby="g-hands">
      <div class="emoji-label" id="g-hands">Gestures</div>
      <button type="button" class="emoji-option" id="up" aria-label="thumbs up" data-keywords="yes approve">👍</button>
      <button type="button" class="emoji-option" id="clap" aria-label="clapping hands" data-keywords="applause">👏</button>
      <button type="button" class="emoji-option" id="point" aria-label="index pointing up">☝️</button>
      <button type="button" class="emoji-option" id="heart" aria-label="red heart" data-keywords="love">❤️</button>
      <button type="button" class="emoji-option" id="rocket" aria-label="rocket" data-keywords="ship launch">🚀</button>
    </div>`

const markup = `<button type="button" id="opener" popovertarget="picker">Add an emoji</button>
<div id="picker" popover class="popover emoji">
  <label class="input-group input-group-sm emoji-search" hidden>
    <input class="input-group-field" type="search" aria-label="Search emoji">
  </label>
  <div class="emoji-grid" aria-label="Emoji" style="--emoji-columns: 4">
    ${groups}
    <p class="emoji-empty">No emoji match.</p>
  </div>
  <div class="emoji-footer" hidden>
    <label for="tone">Skin tone</label>
    <select class="select select-sm emoji-tones" id="tone">
      <option value="">Default</option>
      <option value="🏽">Medium</option>
      <option value="🏿">Dark</option>
    </select>
  </div>
  <div class="emoji-status" role="status"></div>
</div>`

/** The same grid on the page, with no search field: the grid holds focus. */
const bare = `<div class="emoji">
  <div class="emoji-grid" aria-label="Emoji" style="--emoji-columns: 4">
    ${groups}
  </div>
</div>`

function setup(html = markup, options?: Parameters<typeof emoji>[1]) {
  const page = dom(html)
  page.window.addEventListener('error', (event: any) => thrown.push(event.error ?? event.message))
  const root = page.one('.emoji')
  const grid = page.one('.emoji-grid')
  const search = page.document.querySelector('.emoji-search input') as any
  const owner = search ?? grid
  const detach = emoji(root, options)
  const active = () => grid.querySelector('[aria-selected="true"]')?.id
  const shown = () => page.all('.emoji-option').filter((option: any) => !option.hidden).map((option: any) => option.id)
  const chosen: { emoji: string, name: string }[] = []
  root.addEventListener('select', (event: any) => chosen.push(event.detail))
  const flush = () => new Promise(resolve => setTimeout(resolve, 0))
  return { ...page, root, grid, search, owner, detach, active, shown, chosen, flush }
}

test('emojiTone: a tone is written after the one person or hand of an emoji, and taken away again', () => {
  assert.equal(emojiTone('👍', '🏽'), '👍🏽')
  assert.equal(emojiTone('👍🏽', '🏿'), '👍🏿', 'a tone it has is replaced')
  assert.equal(emojiTone('👍🏽'), '👍')
  assert.equal(emojiTone('☝️', '🏽'), '☝🏽', 'the variation selector gives way to the tone')
  assert.equal(emojiTone('☝🏽'), '☝️', 'and comes back, so the character is not drawn as text')
  assert.equal(emojiTone('🧑‍💻', '🏽'), '🧑🏽‍💻', 'inside a sequence')
  assert.equal(emojiTone('🕵️‍♂️', '🏿'), '🕵🏿‍♂️')
  assert.equal(emojiTone('🚀', '🏽'), '🚀', 'what is no person is left alone')
  assert.equal(emojiTone('❤️', '🏽'), '❤️')
  assert.equal(emojiTone('👨‍👩‍👧', '🏽'), '👨‍👩‍👧', 'and so is an emoji of several people')
  assert.equal(emojiTone('🇹🇼', '🏽'), '🇹🇼')
})

test('emoji: attached, the grid is a listbox the search field controls, and detached it is buttons again', () => {
  const { grid, search, one, all, detach } = setup()
  assert.equal(grid.getAttribute('role'), 'listbox')
  assert.ok(grid.id)
  assert.equal(search.getAttribute('role'), 'combobox')
  assert.equal(search.getAttribute('aria-controls'), grid.id)
  assert.equal(search.getAttribute('aria-expanded'), 'true')
  assert.equal(search.getAttribute('aria-autocomplete'), 'list')
  assert.ok(all('.emoji-option').every((option: any) => option.getAttribute('role') === 'option' && option.getAttribute('tabindex') === '-1'))
  assert.equal(one('.emoji-search').hidden, false, 'the parts only the script makes work are shown')
  assert.equal(one('.emoji-footer').hidden, false)
  assert.equal(grid.hasAttribute('tabindex'), false, 'focus is the field\'s')
  detach()
  assert.equal(grid.hasAttribute('role'), false)
  assert.equal(grid.hasAttribute('id'), false)
  assert.equal(search.hasAttribute('role'), false)
  assert.equal(search.hasAttribute('aria-controls'), false)
  assert.ok(all('.emoji-option').every((option: any) => !option.hasAttribute('role') && !option.hasAttribute('tabindex')))
  assert.equal(one('.emoji-search').hidden, true)
})

test('emoji: the arrows walk the grid in two directions, across groups', () => {
  const { search, key, active } = setup()
  assert.equal(active(), undefined, 'nothing is active until a key or a search')
  assert.equal(key(search, 'ArrowRight'), false, 'with no active emoji a sideways arrow is the caret\'s')
  assert.equal(key(search, 'ArrowUp'), false)
  assert.equal(key(search, 'ArrowDown'), true)
  assert.equal(active(), 'grin')
  assert.equal(search.getAttribute('aria-activedescendant'), 'grin')
  key(search, 'ArrowRight')
  key(search, 'ArrowRight')
  assert.equal(active(), 'wink')
  key(search, 'ArrowDown')
  assert.equal(active(), 'party', 'a short row is entered at its last emoji')
  key(search, 'ArrowDown')
  assert.equal(active(), 'clap', 'and the next group at the same column')
  key(search, 'ArrowLeft')
  assert.equal(active(), 'up')
  key(search, 'ArrowLeft')
  assert.equal(active(), 'party', 'a row\'s start leads to the end of the row above')
  key(search, 'ArrowRight')
  key(search, 'ArrowDown')
  assert.equal(active(), 'rocket')
  assert.equal(key(search, 'ArrowDown'), true, 'the last row keeps the key and stays')
  assert.equal(active(), 'rocket')
  key(search, 'ArrowRight')
  assert.equal(active(), 'rocket')
  key(search, 'ArrowUp')
  key(search, 'ArrowUp')
  key(search, 'ArrowUp')
  assert.equal(active(), 'grin')
  assert.equal(key(search, 'Home'), false, 'in a search field Home and End are the caret\'s')
})

test('emoji: from right to left the sideways arrows change places', () => {
  const { grid, search, key, active } = setup()
  grid.style.direction = 'rtl'
  key(search, 'ArrowDown')
  key(search, 'ArrowLeft')
  assert.equal(active(), 'joy')
  key(search, 'ArrowRight')
  assert.equal(active(), 'grin')
})

test('emoji: typing filters by the words of the name and the keywords, and the first match is active', async () => {
  const { search, type, shown, active, one, flush } = setup()
  type(search, 'fa')
  assert.deepEqual(shown(), ['grin', 'joy', 'wink', 'hearts', 'think', 'party'], 'every face')
  assert.equal(active(), 'grin')
  type(search, 'love')
  assert.deepEqual(shown(), ['hearts', 'heart'], 'a keyword finds an emoji too')
  assert.equal(active(), 'hearts')
  type(search, 'art')
  assert.deepEqual(shown(), [], 'a word is found by its start, not by its middle')
  type(search, 'face smil')
  assert.deepEqual(shown(), ['grin', 'hearts'], 'every word typed must be found')
  type(search, 'THUMBS')
  assert.deepEqual(shown(), ['up'], 'whatever its case')
  type(search, '🚀')
  assert.deepEqual(shown(), ['rocket'], 'and an emoji finds itself')
  type(search, '')
  assert.equal(shown().length, 11)
  assert.equal(active(), undefined, 'with nothing typed the grid waits for an arrow')
  await flush()
  assert.equal(one('#grin').hidden, false)
})

test('emoji: the rows of a filtered grid are the rows that are shown', () => {
  const { search, type, key, active } = setup()
  type(search, 'love')
  key(search, 'ArrowDown')
  assert.equal(active(), 'heart', 'the next group\'s first row is under the first')
  key(search, 'ArrowUp')
  assert.equal(active(), 'hearts')
})

test('emoji: Enter chooses the active emoji, says so in a select event and closes the popover', () => {
  const { root, search, type, key, chosen, isOpen } = setup()
  root.showPopover()
  assert.equal(key(search, 'Enter'), false, 'with no active emoji Enter is not taken')
  type(search, 'rocket')
  assert.equal(key(search, 'Enter'), true)
  assert.deepEqual(chosen, [{ emoji: '🚀', name: 'rocket' }])
  assert.equal(isOpen(root), false)
  assert.equal(search.value, '', 'closed, the search is cleared')
  assert.equal(search.hasAttribute('aria-activedescendant'), false)
  assert.equal(key(search, ' '), false, 'in a search field Space is a space')
})

test('emoji: a press on an emoji chooses it and does not take focus from the field', () => {
  const { root, one, click, chosen, isOpen } = setup()
  root.showPopover()
  const down = new (globalThis as any).MouseEvent('mousedown', { bubbles: true, cancelable: true })
  one('#clap').dispatchEvent(down)
  assert.equal(down.defaultPrevented, true)
  click(one('#clap'))
  assert.deepEqual(chosen, [{ emoji: '👏', name: 'clapping hands' }])
  assert.equal(isOpen(root), false)
})

test('emoji: a listener that prevents select keeps the popover open', () => {
  const { root, one, click, isOpen } = setup()
  root.addEventListener('select', (event: any) => event.preventDefault())
  root.showPopover()
  click(one('#up'))
  assert.equal(isOpen(root), true)
})

test('emoji: the select a text field says of its own text does not reach the page', () => {
  const { root, search, window } = setup()
  let heard = 0
  root.addEventListener('select', () => heard++)
  search.dispatchEvent(new window.Event('select', { bubbles: true }))
  assert.equal(heard, 0)
})

test('emoji: a skin tone is written into the emoji that take one, and the event says the emoji as shown', () => {
  const { one, click, chosen, window } = setup()
  const tones = one('.emoji-tones')
  tones.value = '🏽'
  tones.dispatchEvent(new window.Event('change', { bubbles: true }))
  assert.equal(one('#up').textContent, '👍🏽')
  assert.equal(one('#point').textContent, '☝🏽')
  assert.equal(one('#rocket').textContent, '🚀')
  assert.equal(one('#grin').textContent, '😀')
  click(one('#up'))
  assert.deepEqual(chosen, [{ emoji: '👍🏽', name: 'thumbs up' }])
  tones.value = ''
  tones.dispatchEvent(new window.Event('change', { bubbles: true }))
  assert.equal(one('#up').textContent, '👍')
  assert.equal(one('#point').textContent, '☝️')
})

test('emoji: emoji the page writes later join the list, in the tone and under the search', async () => {
  const { one, search, type, shown, document, window, flush } = setup()
  const tones = one('.emoji-tones')
  tones.value = '🏿'
  tones.dispatchEvent(new window.Event('change', { bubbles: true }))
  type(search, 'wav')
  assert.deepEqual(shown(), [])
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'emoji-option'
  button.id = 'wave'
  button.setAttribute('aria-label', 'waving hand')
  button.textContent = '👋'
  one('.emoji-group').append(button)
  await flush()
  assert.equal(button.getAttribute('role'), 'option')
  assert.equal(button.getAttribute('tabindex'), '-1')
  assert.equal(button.textContent, '👋🏿')
  assert.deepEqual(shown(), ['wave'])
})

test('emoji: groups given as an option are written into the grid, before its line for no match', () => {
  const { grid, all, one, detach, search, type, shown } = setup(markup, { groups: [{ name: 'Travel', emoji: [{ emoji: '✈️', name: 'airplane', keywords: ['flight', 'trip'] }, { emoji: '🚲', name: 'bicycle', keywords: 'bike' }] }] })
  const written = all('.emoji-group').at(-1)
  assert.equal(written.getAttribute('role'), 'group')
  assert.equal(one(`#${written.getAttribute('aria-labelledby')}`).textContent, 'Travel')
  const [plane, bike] = [...written.querySelectorAll('.emoji-option')]
  assert.equal(plane.textContent, '✈️')
  assert.equal(plane.getAttribute('aria-label'), 'airplane')
  assert.equal(plane.getAttribute('type'), 'button')
  assert.equal(plane.getAttribute('role'), 'option')
  assert.equal(bike.getAttribute('data-keywords'), 'bike')
  assert.equal(grid.lastElementChild.className, 'emoji-empty')
  type(search, 'trip')
  assert.equal(shown().length, 1)
  detach()
  assert.equal(all('.emoji-group').length, 2, 'detached, what the script wrote is gone')
})

test('emoji: the status is told what a search left, after a pause', async () => {
  const { search, type, one } = setup(markup, { announce: (count: number) => `${count} found` })
  const status = one('.emoji-status')
  const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
  type(search, 'lo')
  type(search, 'love')
  assert.equal(status.textContent, '')
  await wait(450)
  assert.equal(status.textContent, '2 found')
  type(search, 'zzz')
  await wait(450)
  assert.equal(status.textContent, 'No emoji match.')
  type(search, '')
  assert.equal(status.textContent, '', 'with nothing typed there is nothing to say')
})

test('emoji: no key is taken while an input method composes', () => {
  const { search, type, key, chosen } = setup()
  type(search, 'rocket')
  assert.equal(key(search, 'Enter', { isComposing: true }), false)
  assert.equal(key(search, 'Enter', { keyCode: 229 }), false)
  assert.equal(key(search, 'ArrowDown', { isComposing: true }), false)
  assert.deepEqual(chosen, [])
})

test('emoji: with no search field the grid holds focus, and Home, End and Space are its own', () => {
  const { grid, key, active, chosen, window } = setup(bare)
  assert.equal(grid.getAttribute('tabindex'), '0')
  grid.dispatchEvent(new window.Event('focus'))
  assert.equal(active(), 'grin', 'focus starts at the first emoji')
  assert.equal(grid.getAttribute('aria-activedescendant'), 'grin')
  assert.equal(key(grid, 'End'), true)
  assert.equal(active(), 'hearts', 'the end of the row')
  key(grid, 'ArrowDown')
  assert.equal(active(), 'party')
  key(grid, 'Home')
  assert.equal(active(), 'think')
  assert.equal(key(grid, ' '), true)
  assert.deepEqual(chosen, [{ emoji: '🤔', name: 'thinking face' }])
  key(grid, 'ArrowRight')
  key(grid, 'Enter')
  assert.deepEqual(chosen.at(-1), { emoji: '🥳', name: 'partying face' })
})

test('emoji: attach finds a picker', () => {
  const page = dom(markup)
  const detach = attach(page.document as unknown as Document)
  assert.equal(page.one('.emoji-grid').getAttribute('role'), 'listbox')
  detach()
  assert.equal(page.one('.emoji-grid').hasAttribute('role'), false)
})

test('emoji: Enter on a submit button sends its form, as a press on it does', () => {
  const { root, search, key, chosen, document } = setup(`<form><div class="emoji">
  <label class="input-group emoji-search"><input class="input-group-field" type="search" aria-label="Search emoji"></label>
  <div class="emoji-grid" aria-label="Emoji" style="--emoji-columns: 4">
    <button type="submit" class="emoji-option" name="reaction" value="👍" aria-label="thumbs up">👍</button>
    <button type="submit" class="emoji-option" name="reaction" value="🚀" aria-label="rocket">🚀</button>
  </div>
</div></form>`)
  const sent: unknown[] = []
  document.querySelector('form').addEventListener('submit', (event: any) => {
    event.preventDefault()
    sent.push(event.submitter?.value)
  })
  key(search, 'ArrowDown')
  key(search, 'ArrowRight')
  assert.equal(key(search, 'Enter'), true)
  assert.deepEqual(chosen, [{ emoji: '🚀', name: 'rocket' }])
  assert.deepEqual(sent, ['🚀'], 'the form is sent with the button as its submitter')
  assert.equal(root.querySelector('[aria-selected="true"]').value, '🚀')
})

test('emoji: Enter held down chooses once', () => {
  const { search, type, key, chosen } = setup()
  type(search, 'rocket')
  key(search, 'Enter')
  assert.equal(key(search, 'Enter', { repeat: true }), true)
  assert.equal(chosen.length, 1)
})

test('emoji: a reset of the form around it shows every emoji again', async () => {
  const { root, search, type, all, document } = setup()
  const form = document.createElement('form')
  root.before(form)
  form.append(root)
  emoji(root)
  const shown = () => all('.emoji-option').filter(option => !option.hidden).length
  const every = shown()
  type(search, 'rocket')
  assert.ok(shown() < every)
  form.reset()
  await new Promise(resolve => setTimeout(resolve, 5))
  assert.equal(search.value, '')
  assert.equal(shown(), every)
})

test('emoji: the field names no emoji once the page has taken the active one away', async () => {
  const page = dom(markup)
  const root = page.one('#picker')
  emoji(root)
  const search = page.one('input')
  search.focus()
  page.key(search, 'ArrowDown')
  assert.equal(search.getAttribute('aria-activedescendant'), 'grin')
  page.one('#grin').remove()
  await new Promise(resolve => setTimeout(resolve))
  assert.equal(search.hasAttribute('aria-activedescendant'), false)
})
