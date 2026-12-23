import { afterEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { dom } from './dom.ts'
import { transfer } from '../../behaviors/transfer.js'
import { attach } from '../../behaviors/index.js'

/** happy-dom catches what a listener throws and reports it on the window; a test must not pass over it. */
const thrown: unknown[] = []
afterEach(() => assert.deepEqual(thrown.splice(0), [], 'a listener threw'))

const option = (value: string, text: string, attributes = '') => `<div class="listbox-option" role="option" data-value="${value}" aria-checked="false" ${attributes}>${text}</div>`
const button = (value: string) => `<button type="button" class="btn btn-square transfer-move" value="${value}" aria-label="${value}"></button>`

/**
 * The contract's markup: available permissions with a filter and a disabled option, the granted ones with the
 * buttons of an order, and a hidden input for each granted value.
 */
const markup = ({ granted = [['preview', 'Create previews'], ['read', 'Read deployments']], order = true } = {}) => `<div class="transfer" role="group" aria-label="Permissions">
  <div class="transfer-pane">
    <div class="transfer-header"><span id="available">Available</span><span class="transfer-count"></span></div>
    <div class="input-group transfer-filter"><input class="input-group-field" type="search" aria-label="Filter"></div>
    <div class="listbox transfer-list" role="listbox" aria-multiselectable="true" aria-labelledby="available" tabindex="0">
      ${option('deploy', 'Deploy to production')}
      ${option('domains', 'Add domains')}
      ${option('billing', 'Read invoices', 'aria-disabled="true"')}
      ${option('logs', 'Read logs')}
      ${option('tokens', 'Create tokens')}
      <div class="listbox-empty">Every permission is granted.</div>
      <div class="listbox-empty transfer-unmatched">No permission matches.</div>
    </div>
  </div>
  <div class="transfer-actions">${['add-all', 'add', 'remove', 'remove-all'].map(button).join('')}</div>
  <div class="transfer-pane">
    <div class="transfer-header"><span id="granted">Granted</span><span class="transfer-count"></span>${order ? button('up') + button('down') : ''}</div>
    <div class="listbox transfer-list" role="listbox" aria-multiselectable="true" aria-labelledby="granted" tabindex="0">
      ${granted.map(([value, text]) => option(value, text)).join('')}
      <div class="listbox-empty">Nothing granted yet.</div>
    </div>
  </div>
  ${granted.map(([value]) => `<input type="hidden" name="permissions" value="${value}">`).join('')}
  <p class="transfer-status" role="status"></p>
</div>`

function setup(html = markup(), options: Parameters<typeof transfer>[1] = {}) {
  const page = dom(html)
  page.window.addEventListener('error', (event: any) => thrown.push(event.error ?? event.message))
  const root = page.one('.transfer')
  const [source, target] = page.all('[role="listbox"]')
  const heard: string[] = []
  root.addEventListener('input', (event: any) => { if (event.target === root) heard.push('input') })
  root.addEventListener('change', (event: any) => { if (event.target === root) heard.push('change') })
  const handle = transfer(root, options)
  const values = (list: any) => [...list.querySelectorAll('[role="option"]')].map((each: any) => each.getAttribute('data-value'))
  const move = (value: string) => page.one<HTMLButtonElement>(`.transfer-move[value="${value}"]`)
  const disabled = () => Object.fromEntries(page.all<HTMLButtonElement>('.transfer-move').map(each => [each.value, each.disabled]))
  const check = (list: any, ...which: string[]) => { for (const value of which) page.click(list.querySelector(`[data-value="${value}"]`)) }
  const posted = () => page.all<HTMLInputElement>('input[type="hidden"]').map(input => `${input.name}=${input.value}`)
  const counts = () => page.all('.transfer-count').map(count => count.textContent)
  const active = (list: any) => list.querySelector('[aria-selected="true"]')?.getAttribute('data-value') ?? null
  const status = async () => { await new Promise(done => setTimeout(done, 420)); return page.one('.transfer-status').textContent }
  return { ...page, root, source, target, heard, handle, values, move, disabled, check, posted, counts, active, status }
}

test('the counts and the buttons say what the lists hold', () => {
  const { source, check, counts, disabled, handle } = setup()
  assert.deepEqual(handle.value, ['preview', 'read'])
  assert.deepEqual(counts(), ['5 items', '2 items'], 'a disabled option is shown, so it is counted')
  assert.deepEqual(disabled(), { 'add-all': false, 'add': true, 'remove': true, 'remove-all': false, 'up': true, 'down': true }, 'with nothing checked, only the buttons that move everything can do something')
  check(source, 'deploy', 'logs')
  assert.deepEqual(counts(), ['2 of 5 selected', '2 items'])
  assert.equal(disabled().add, false)
  handle()
})

test('add moves the checked options, unchecked, and focus goes to the next option of the list they left', async () => {
  const { document, source, target, check, move, click, values, heard, handle, posted, active, status } = setup()
  check(source, 'deploy', 'domains')
  click(move('add'))
  assert.deepEqual(values(source), ['billing', 'logs', 'tokens'])
  assert.deepEqual(values(target), ['preview', 'read', 'deploy', 'domains'], 'they arrive after what was chosen, in the order they had')
  assert.deepEqual(target.querySelectorAll('[aria-checked="true"]').length, 0, 'and arrive unchecked')
  assert.deepEqual(handle.value, ['preview', 'read', 'deploy', 'domains'])
  assert.deepEqual(heard, ['input', 'change'])
  assert.equal(document.activeElement, source, 'focus is in the list the options left')
  assert.equal(active(source), 'logs', 'on the next option the keys may land on: the disabled one is passed')
  assert.equal(source.getAttribute('aria-activedescendant'), source.querySelector('[data-value="logs"]').id)
  assert.deepEqual(posted(), ['permissions=preview', 'permissions=read', 'permissions=deploy', 'permissions=domains'], 'a hidden input for each chosen value, in order')
  assert.equal(await status(), '2 items moved to Granted.')
  handle()
})

test('the last option to leave hands the keys to the one before, and an emptied list holds them itself', () => {
  const { document, source, target, check, move, click, values, active, disabled } = setup()
  check(source, 'tokens')
  click(move('add'))
  assert.equal(active(source), 'logs', 'the one before the option that left')
  click(move('add-all'))
  assert.deepEqual(values(source), ['billing'], 'every option moves but the disabled one')
  assert.equal(document.activeElement, source)
  assert.equal(active(source), null, 'nothing left to move: the list itself shows focus')
  assert.equal(source.hasAttribute('aria-activedescendant'), false)
  assert.equal(disabled()['add-all'], true)
  assert.deepEqual(values(target), ['preview', 'read', 'tokens', 'deploy', 'domains', 'logs'])
})

test('remove sends an option back to the place it had among the available ones', () => {
  const { source, target, check, move, click, values, handle } = setup()
  check(source, 'domains', 'tokens')
  click(move('add'))
  check(target, 'domains')
  click(move('remove'))
  assert.deepEqual(values(source), ['deploy', 'domains', 'billing', 'logs'], 'between the options it stood between')
  click(move('remove-all'))
  assert.deepEqual(values(source), ['deploy', 'domains', 'billing', 'logs', 'tokens', 'preview', 'read'], 'what was chosen from the start comes after')
  assert.deepEqual(handle.value, [])
  assert.deepEqual(values(target), [])
})

test('Enter moves the active option by itself, and a double click moves the option it is on', () => {
  const { source, target, key, values, active, window, check } = setup()
  check(source, 'logs')
  source.focus()
  key(source, 'Home')
  assert.equal(active(source), 'deploy')
  key(source, 'ArrowDown')
  assert.equal(key(source, 'Enter'), true)
  assert.deepEqual(values(target), ['preview', 'read', 'domains'], 'the option the keys were on, not the checked one')
  assert.equal(source.querySelector('[data-value="logs"]').getAttribute('aria-checked'), 'true', 'what was checked stays checked')
  assert.equal(active(source), 'logs')
  key(source, 'Enter', { repeat: true })
  assert.deepEqual(values(target), ['preview', 'read', 'domains'], 'a key held down moves one option')
  key(source, ' ')
  assert.equal(source.querySelector('[data-value="logs"]').getAttribute('aria-checked'), 'false', 'Space still checks and unchecks')
  target.querySelector('[data-value="read"]').dispatchEvent(new window.MouseEvent('dblclick', { bubbles: true }))
  assert.deepEqual(values(target), ['preview', 'domains'])
  source.querySelector('[data-value="billing"]').dispatchEvent(new window.MouseEvent('dblclick', { bubbles: true }))
  assert.deepEqual(values(target), ['preview', 'domains'], 'a disabled option stays where it is')
})

test('up and down move the checked options of the chosen list, and the button keeps focus until it can do no more', async () => {
  const { document, target, check, move, click, values, disabled, heard, posted, status } = setup(markup({ granted: [['a', 'Alpha'], ['b', 'Beta'], ['c', 'Gamma'], ['d', 'Delta']] }))
  check(target, 'c')
  assert.deepEqual([disabled().up, disabled().down], [false, false])
  move('up').focus()
  click(move('up'))
  assert.deepEqual(values(target), ['a', 'c', 'b', 'd'])
  assert.equal(document.activeElement, move('up'))
  assert.equal(await status(), 'Gamma, position 2 of 4.')
  click(move('up'))
  assert.deepEqual(values(target), ['c', 'a', 'b', 'd'])
  assert.equal(disabled().up, true)
  assert.equal(document.activeElement, move('down'), 'first already: focus passes to the other button')
  assert.deepEqual(posted(), ['permissions=c', 'permissions=a', 'permissions=b', 'permissions=d'])
  assert.deepEqual(heard, ['input', 'change', 'input', 'change'])
  // A run moves as one, and stops as one at the end.
  check(target, 'a')
  click(move('down'))
  click(move('down'))
  assert.deepEqual(values(target), ['b', 'd', 'c', 'a'])
  assert.equal(disabled().down, true)
})

test('Alt with an arrow moves the active option of the chosen list, only where the transfer has an order', () => {
  const ordered = setup()
  ordered.target.focus()
  assert.equal(ordered.key(ordered.target, 'ArrowDown', { altKey: true }), true)
  assert.deepEqual(ordered.values(ordered.target), ['read', 'preview'])
  assert.equal(ordered.active(ordered.target), 'preview', 'the keys stay on the option that moved')
  ordered.key(ordered.target, 'ArrowUp', { altKey: true })
  assert.deepEqual(ordered.values(ordered.target), ['preview', 'read'])
  assert.equal(ordered.key(ordered.source, 'ArrowDown', { altKey: true }), false, 'the available list has no order')
  const plain = setup(markup({ order: false }))
  plain.target.focus()
  assert.equal(plain.key(plain.target, 'ArrowDown', { altKey: true }), false)
  assert.deepEqual(plain.values(plain.target), ['preview', 'read'])
})

test('a filter hides what does not match, and only what is shown is counted and moved', () => {
  const { source, target, type, one, click, move, values, counts } = setup()
  type(one('.input-group-field'), 'read')
  assert.deepEqual(values(source).filter(value => !source.querySelector(`[data-value="${value}"]`).hidden), ['billing', 'logs'])
  assert.deepEqual(counts()[0], '2 items')
  click(move('add-all'))
  assert.deepEqual(values(target), ['preview', 'read', 'logs'], 'every option shown, and no hidden one')
  click(move('remove-all'))
  assert.equal(source.querySelector('[data-value="preview"]').hidden, true, 'an option that comes back is filtered as the others are')
  assert.equal(source.querySelector('[data-value="read"]').hidden, false)
})

test('max stops a move that would pass the limit, and says so', async () => {
  const { source, target, check, click, move, key, values, disabled, status } = setup(markup(), { max: 3 })
  assert.equal(disabled()['add-all'], true, 'four options cannot all be added to two of three')
  check(source, 'deploy', 'domains')
  assert.equal(disabled().add, true, 'two more would pass it')
  check(source, 'domains')
  assert.equal(disabled().add, false)
  click(move('add'))
  assert.deepEqual(values(target), ['preview', 'read', 'deploy'])
  assert.equal(await status(), '1 item moved to Granted. No more than 3 can be chosen.')
  source.focus()
  key(source, 'Enter')
  assert.deepEqual(values(target), ['preview', 'read', 'deploy'], 'Enter moves nothing past the limit')
  assert.equal(await status(), 'No more than 3 can be chosen.')
})

test('value sets what is chosen, in order, and says nothing', () => {
  const { source, target, values, handle, heard, posted, counts } = setup()
  handle.value = ['logs', 'preview']
  assert.deepEqual(values(target), ['logs', 'preview'])
  assert.deepEqual(values(source), ['deploy', 'domains', 'billing', 'tokens', 'read'])
  assert.deepEqual(handle.value, ['logs', 'preview'])
  assert.deepEqual(posted(), ['permissions=logs', 'permissions=preview'])
  assert.deepEqual(counts(), ['5 items', '2 items'])
  assert.deepEqual(heard, [])
})

test('name writes the hidden inputs a page left out', () => {
  const page = setup(markup().replace(/<input type="hidden"[^>]*>/g, ''), { name: 'grants' })
  assert.deepEqual(page.posted(), ['grants=preview', 'grants=read'])
})

test('with draw the script moves nothing: it asks for the values and gives focus once they are drawn', async () => {
  const asked: string[][] = []
  const page = setup(markup(), { draw: values => { asked.push(values) } })
  page.check(page.source, 'deploy')
  page.click(page.move('add'))
  assert.deepEqual(asked, [['preview', 'read', 'deploy']])
  assert.deepEqual(page.values(page.target), ['preview', 'read'], 'no option moved')
  assert.deepEqual(page.handle.value, ['preview', 'read', 'deploy'], 'the value is what was asked for')
  assert.deepEqual(page.heard, ['input', 'change'])
  assert.deepEqual(page.posted(), ['permissions=preview', 'permissions=read'], 'and the inputs are the renderer\'s to write')
  // The renderer draws it.
  page.target.insertBefore(page.source.querySelector('[data-value="deploy"]'), page.target.querySelector('.listbox-empty'))
  await new Promise(done => setTimeout(done))
  assert.equal(page.document.activeElement, page.source)
  assert.equal(page.active(page.source), 'domains')
})

test('with draw a value no option stands for is kept: a move and an order leave it in its place, and focus still lands', async () => {
  const asked: string[][] = []
  const page = setup(markup(), { draw: values => { asked.push(values) } })
  page.handle.value = ['preview', 'archived', 'read']
  assert.deepEqual(asked, [['preview', 'archived', 'read']])
  assert.deepEqual(page.handle.value, ['preview', 'archived', 'read'], 'the value holds what no option stands for')
  page.check(page.source, 'deploy')
  page.click(page.move('add'))
  assert.deepEqual(asked.at(-1), ['preview', 'archived', 'read', 'deploy'])
  // The renderer writes the option anew, unchecked.
  page.source.querySelector('[data-value="deploy"]').setAttribute('aria-checked', 'false')
  page.target.insertBefore(page.source.querySelector('[data-value="deploy"]'), page.target.querySelector('.listbox-empty'))
  await new Promise(done => setTimeout(done))
  assert.equal(page.document.activeElement, page.source, 'the lists show every value an option stands for, so focus lands')
  assert.equal(page.active(page.source), 'domains')
  // An order moves the options shown around the value that is not.
  page.check(page.target, 'read')
  page.click(page.move('up'))
  assert.deepEqual(asked.at(-1), ['read', 'archived', 'preview', 'deploy'])
  page.target.insertBefore(page.target.querySelector('[data-value="read"]'), page.target.querySelector('[data-value="preview"]'))
  await new Promise(done => setTimeout(done))
  page.click(page.move('remove-all'))
  assert.deepEqual(asked.at(-1), ['archived'], 'every option shown goes back, and the value that is not shown stays')
})

test('without draw the lists are the value: a value that names no option is neither kept nor posted', () => {
  const page = setup()
  page.handle.value = ['read', 'archived', 'deploy']
  assert.deepEqual(page.values(page.target), ['read', 'deploy'])
  assert.deepEqual(page.handle.value, ['read', 'deploy'])
  assert.deepEqual(page.posted(), ['permissions=read', 'permissions=deploy'])
})

test('detach removes the listeners, the lists\' own too', () => {
  const { source, target, check, click, move, key, values, handle } = setup()
  handle()
  check(source, 'deploy')
  assert.equal(source.querySelector('[data-value="deploy"]').getAttribute('aria-checked'), 'false', 'the lists are let go')
  click(move('add-all'))
  key(source, 'Enter')
  assert.deepEqual(values(target), ['preview', 'read'])
})

test('attach() finds a transfer and leaves its lists to it', () => {
  const page = dom(markup())
  page.window.addEventListener('error', (event: any) => thrown.push(event.error ?? event.message))
  const detach = attach(page.document)
  const [source, target] = page.all('[role="listbox"]')
  page.click(source.querySelector('[data-value="deploy"]'))
  assert.equal(source.querySelector('[data-value="deploy"]').getAttribute('aria-checked'), 'true', 'checked once, by one listbox behavior')
  page.click(page.one('.transfer-move[value="add"]'))
  assert.equal(target.querySelectorAll('[role="option"]').length, 3)
  detach()
})

test('transfer: a form\'s reset puts back the values it started with and shows every option again', async () => {
  const pane = (options: string) => `<div class="transfer-pane"><div class="input-group"><input class="input-group-field" type="search"></div><div class="listbox transfer-list" role="listbox" aria-multiselectable="true" tabindex="0">${options}</div></div>`
  const { one, all } = dom(`<form><div class="transfer">${pane('<div role="option" class="listbox-option" aria-checked="false">Ada</div><div role="option" class="listbox-option" aria-checked="false">Bo</div>')}${pane('')}</div></form>`)
  const handle = transfer(one('.transfer'), { name: 'people' })
  handle.value = ['Ada']
  assert.equal(all('input[name="people"]').length, 1)
  one<HTMLFormElement>('form').reset()
  await new Promise(resolve => setTimeout(resolve, 5))
  assert.deepEqual(handle.value, [])
  assert.equal(all('input[name="people"]').length, 0)
})
