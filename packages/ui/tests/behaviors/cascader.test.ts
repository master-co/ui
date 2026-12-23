import { afterEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { dom } from './dom.ts'
import { cascader } from '../../behaviors/cascader.js'
import { attach } from '../../behaviors/index.js'

/** happy-dom catches what a listener throws and reports it on the window; a test must not pass over it. */
const thrown: unknown[] = []
afterEach(() => assert.deepEqual(thrown.splice(0), [], 'a listener threw'))

const option = (value: string, text: string, attributes = '') => `<div class="listbox-option" role="option" data-value="${value}" aria-checked="false" ${attributes}>${text}</div>`
const column = (id: string, name: string, rows: string, attributes = 'hidden') => `<div class="listbox cascader-column" role="listbox" id="${id}" aria-label="${name}" tabindex="0" ${attributes}>${rows}</div>`

/**
 * The contract's markup: continents, countries and cities. Taiwan may be chosen itself, by the first row of
 * its column; Oceania is disabled; South America's countries are still to come.
 */
const markup = ({ value = '', path = '' } = {}) => `<span id="region-label">Region</span>
<div class="cascader">
  <button type="button" class="btn cascader-field" popovertarget="region-panel" aria-haspopup="dialog" aria-labelledby="region-label region-value">
    <span class="cascader-value" id="region-value"><span class="cascader-placeholder">Choose a region</span>${path}</span>
  </button>
  <button type="button" class="btn cascader-clear" aria-label="Clear region"></button>
  <input type="hidden" name="region" value="${value}">
  <div class="cascader-panel" id="region-panel" popover role="dialog" aria-label="Region">
    <button type="button" class="cascader-back"><span class="cascader-title"></span></button>
    ${column('c-0', 'Continent', option('asia', 'Asia', 'aria-controls="c-asia"') + option('europe', 'Europe', 'aria-controls="c-europe"') + option('oceania', 'Oceania', 'aria-controls="c-oceania" aria-disabled="true"') + option('sa', 'South America', 'aria-controls="c-sa"') + option('aq', 'Antarctica'), '')}
    ${column('c-asia', 'In Asia', option('jp', 'Japan', 'aria-controls="c-jp"') + option('tw', 'Taiwan', 'aria-controls="c-tw"'))}
    ${column('c-jp', 'In Japan', option('hnd', 'Tokyo') + option('kix', 'Osaka'))}
    ${column('c-tw', 'In Taiwan', option('tw', 'All of Taiwan') + option('tpe', 'Taipei') + option('khh', 'Kaohsiung'))}
    ${column('c-europe', 'In Europe', option('fra', 'Frankfurt'))}
    ${column('c-oceania', 'In Oceania', option('syd', 'Sydney'))}
    ${column('c-sa', 'In South America', '<div class="cascader-busy">Loading countries</div>', 'hidden aria-busy="true"')}
  </div>
</div>`

function setup(html = markup(), options: Parameters<typeof cascader>[1] = {}) {
  const page = dom(html)
  page.window.addEventListener('error', (event: any) => thrown.push(event.error ?? event.message))
  const root = page.one('.cascader')
  const panel = page.one('.cascader-panel')
  const field = page.one('.cascader-field')
  const input = page.one<HTMLInputElement>('input[type="hidden"]')
  const heard: string[] = []
  root.addEventListener('input', (event: any) => { if (event.target === root) heard.push('input') })
  root.addEventListener('change', (event: any) => { if (event.target === root) heard.push('change') })
  const handle = cascader(root, options)
  const shown = () => page.all('.cascader-column').filter(each => !each.hidden).map(each => each.id)
  const row = (id: string, value: string) => page.one(`#${id} [data-value="${value}"]`)
  const checked = () => page.all('[role="option"][aria-checked="true"]').map(each => each.getAttribute('data-value'))
  const active = (id: string) => page.one(`#${id}`).querySelector('[aria-selected="true"]')?.getAttribute('data-value') ?? null
  const text = () => page.all('.cascader-lead, .cascader-separator, .cascader-leaf').map(each => each.textContent).join('')
  const focused = () => (page.document.activeElement as any)?.id || (page.document.activeElement as any)?.className
  return { ...page, root, panel, field, input, heard, handle, shown, row, checked, active, text, focused }
}

test('closed, only the first column is open and the field keeps its placeholder', () => {
  const { shown, handle, text, one } = setup()
  assert.deepEqual(shown(), ['c-0'])
  assert.equal(handle.value, null)
  assert.equal(text(), '')
  assert.ok(one('.cascader-placeholder'), 'the placeholder is the page\'s and stays in the markup')
  handle()
})

test('choosing an option with children opens their column and moves into it; one without is the value', () => {
  const { panel, click, row, shown, focused, active, checked, handle, input, heard, text, isOpen, field, document, one } = setup()
  panel.showPopover()
  assert.equal(focused(), 'c-0', 'open, the keys are in the first column')
  assert.equal(active('c-0'), 'asia')
  click(row('c-0', 'asia'))
  assert.deepEqual(shown(), ['c-0', 'c-asia'])
  assert.equal(focused(), 'c-asia')
  assert.equal(active('c-asia'), 'jp', 'on its first option')
  assert.equal(handle.value, null, 'a level is not a value')
  assert.deepEqual(heard, [])
  click(row('c-asia', 'jp'))
  assert.deepEqual(shown(), ['c-0', 'c-asia', 'c-jp'])
  assert.equal(one('.cascader-title').textContent, 'Japan', 'the back row names the option the last column belongs to')
  click(row('c-jp', 'kix'))
  assert.equal(handle.value, 'kix')
  assert.equal(input.value, 'kix')
  assert.equal(text(), 'Asia / Japan / Osaka')
  assert.deepEqual([one('.cascader-lead').textContent, one('.cascader-separator').textContent, one('.cascader-leaf').textContent], ['Asia / Japan', ' / ', 'Osaka'])
  assert.deepEqual(heard, ['input', 'change'])
  assert.equal(isOpen(panel), false, 'the panel closes')
  assert.equal(document.activeElement, field, 'and focus returns to the field')
  assert.deepEqual(checked(), ['asia', 'jp', 'kix'])
})

test('another choice at a level forgets what was checked past it', () => {
  const { panel, click, row, shown, checked } = setup(markup({ value: 'kix' }))
  panel.showPopover()
  assert.deepEqual(shown(), ['c-0', 'c-asia', 'c-jp'], 'open, the panel stands on the path of the value')
  click(row('c-asia', 'tw'))
  assert.deepEqual(shown(), ['c-0', 'c-asia', 'c-tw'])
  assert.deepEqual(checked(), ['asia', 'tw'])
  click(row('c-0', 'europe'))
  assert.deepEqual(shown(), ['c-0', 'c-europe'])
  assert.deepEqual(checked(), ['europe'])
})

test('the keys: the arrow into a column chooses, the arrow back closes it, Enter on a choice commits', () => {
  const { panel, key, one, shown, focused, active, checked, handle, text } = setup()
  panel.showPopover()
  const first = one('#c-0')
  assert.equal(key(first, 'ArrowRight'), true)
  assert.deepEqual(shown(), ['c-0', 'c-asia'])
  assert.equal(focused(), 'c-asia')
  key(one('#c-asia'), 'ArrowDown')
  key(one('#c-asia'), 'ArrowRight')
  assert.deepEqual(shown(), ['c-0', 'c-asia', 'c-tw'])
  assert.equal(active('c-tw'), 'tw')
  assert.equal(key(one('#c-tw'), 'ArrowRight'), true, 'on an option without children the arrow does nothing, and does not scroll the panel')
  assert.equal(key(one('#c-tw'), 'ArrowLeft'), true)
  assert.deepEqual(shown(), ['c-0', 'c-asia'], 'back: the column closes')
  assert.equal(focused(), 'c-asia')
  assert.equal(active('c-asia'), 'tw', 'on the option that opened it')
  assert.deepEqual(checked(), ['asia'])
  assert.equal(key(first, 'ArrowLeft'), false, 'the first column has nowhere to go back to')
  key(one('#c-asia'), 'Enter')
  assert.equal(focused(), 'c-tw', 'Enter on an option with children opens their column')
  key(one('#c-tw'), 'ArrowDown')
  key(one('#c-tw'), 'Enter')
  assert.equal(handle.value, 'tpe')
  assert.equal(text(), 'Asia / Taiwan / Taipei')
})

test('a row with its parent\'s value chooses the parent: the path ends there', () => {
  const { panel, click, row, handle, text, shown } = setup()
  panel.showPopover()
  click(row('c-0', 'asia'))
  click(row('c-asia', 'tw'))
  click(row('c-tw', 'tw'))
  assert.equal(handle.value, 'tw')
  assert.equal(text(), 'Asia / Taiwan')
  panel.showPopover()
  assert.deepEqual(shown(), ['c-0', 'c-asia', 'c-tw'], 'and it opens on that row again')
})

test('an option at the first level with no children is a value by itself', () => {
  const { panel, click, row, handle, text, all } = setup()
  panel.showPopover()
  click(row('c-0', 'aq'))
  assert.equal(handle.value, 'aq')
  assert.equal(text(), 'Antarctica')
  assert.equal(all('.cascader-lead').length, 0)
  assert.equal(all('.cascader-separator').length, 0)
})

test('a disabled option opens nothing', () => {
  const { panel, click, key, row, one, shown } = setup()
  panel.showPopover()
  click(row('c-0', 'oceania'))
  assert.deepEqual(shown(), ['c-0'])
  key(one('#c-0'), 'End')
  key(one('#c-0'), 'ArrowUp')
  key(one('#c-0'), 'ArrowUp')
  key(one('#c-0'), 'ArrowRight')
  assert.notDeepEqual(shown(), ['c-0', 'c-oceania'], 'the keys do not land on it')
})

test('a panel closed without a choice goes back to the path of the value', () => {
  const { panel, click, row, shown, checked, handle, heard, text } = setup(markup({ value: 'tpe' }))
  assert.equal(text(), 'Asia / Taiwan / Taipei', 'a value with its option in the page is written as the script attaches')
  panel.showPopover()
  click(row('c-0', 'europe'))
  panel.hidePopover()
  assert.deepEqual(checked(), ['asia', 'tw', 'tpe'])
  assert.deepEqual(shown(), ['c-0', 'c-asia', 'c-tw'])
  assert.equal(handle.value, 'tpe')
  assert.deepEqual(heard, [])
  panel.showPopover()
  click(row('c-tw', 'tpe'))
  assert.deepEqual(heard, [], 'the same choice again closes the panel and says nothing')
})

test('back returns one level, and clear empties the value', () => {
  const { panel, click, one, shown, focused, handle, input, text, heard, document, field } = setup(markup({ value: 'hnd' }))
  panel.showPopover()
  click(one('.cascader-back'))
  assert.deepEqual(shown(), ['c-0', 'c-asia'])
  assert.equal(focused(), 'c-asia')
  assert.equal(one('.cascader-title').textContent, 'Asia')
  click(one('.cascader-back'))
  assert.deepEqual(shown(), ['c-0'])
  assert.equal(one('.cascader-title').textContent, '')
  assert.equal(handle.value, 'hnd', 'going back chooses nothing')
  panel.hidePopover()
  click(one('.cascader-clear'))
  assert.equal(handle.value, null)
  assert.equal(input.value, '')
  assert.equal(text(), '')
  assert.deepEqual(heard, ['input', 'change'])
  assert.equal(document.activeElement, field)
  assert.deepEqual(shown(), ['c-0'])
})

test('a column that opens empty waits: the root says expand, the column is busy and described, and options that arrive take the keys', async () => {
  const { panel, click, row, shown, focused, active, root, one, handle, text } = setup(markup().replace(' aria-busy="true"', ''))
  const asked: any[] = []
  root.addEventListener('expand', (event: any) => asked.push(event.detail))
  panel.showPopover()
  click(row('c-0', 'asia'))
  assert.deepEqual(asked.map(detail => [detail.value, detail.column.id, detail.option.getAttribute('data-value')]), [['asia', 'c-asia', 'asia']], 'every level that opens says expand')
  assert.equal(one('#c-asia').hasAttribute('aria-busy'), false, 'a column that holds its options does not wait')
  click(row('c-0', 'sa'))
  const waiting = one('#c-sa')
  assert.deepEqual(shown(), ['c-0', 'c-sa'])
  assert.equal(asked.at(-1).value, 'sa')
  assert.equal(waiting.getAttribute('aria-busy'), 'true', 'a column with no option waits for them')
  assert.equal(waiting.getAttribute('aria-describedby'), one('.cascader-busy').id, 'and is described by its busy line')
  assert.equal(one('.cascader-busy').id, 'c-sa-busy')
  assert.equal(focused(), 'c-sa', 'it holds the keys while it waits')
  assert.equal(active('c-sa'), null)
  // The page writes the options.
  one('.cascader-busy').insertAdjacentHTML('beforebegin', option('gru', 'São Paulo') + option('scl', 'Santiago'))
  await new Promise(done => setTimeout(done))
  assert.equal(waiting.hasAttribute('aria-busy'), false, 'the behavior hears them arrive')
  assert.equal(waiting.hasAttribute('aria-describedby'), false)
  assert.equal(active('c-sa'), 'gru', 'and the first of them takes the keys')
  click(row('c-sa', 'gru'))
  assert.equal(handle.value, 'gru')
  assert.equal(text(), 'South America / São Paulo')
})

test('a column the page marked busy stays as it is until the page says that nothing will come', async () => {
  const { panel, click, row, one } = setup()
  panel.showPopover()
  click(row('c-0', 'sa'))
  const waiting = one('#c-sa')
  assert.equal(waiting.getAttribute('aria-busy'), 'true')
  assert.equal(waiting.getAttribute('aria-describedby'), 'c-sa-busy')
  waiting.removeAttribute('aria-busy')
  await new Promise(done => setTimeout(done))
  assert.equal(waiting.hasAttribute('aria-describedby'), false, 'a column that waits no more is not described by what it waited for')
})

test('a value whose option is written later takes its path as soon as the option is there', async () => {
  const { handle, text, checked, shown, one } = setup(markup({ value: 'scl' }))
  assert.equal(text(), '')
  one('#c-sa').insertAdjacentHTML('afterbegin', option('scl', 'Santiago'))
  await new Promise(done => setTimeout(done))
  assert.equal(handle.value, 'scl')
  assert.equal(text(), 'South America / Santiago', 'with the panel closed')
  assert.deepEqual(checked(), ['sa', 'scl'])
  assert.deepEqual(shown(), ['c-0', 'c-sa'])
})

test('value sets the path and says nothing; separator joins the levels', () => {
  const { handle, heard, text, input, shown, checked } = setup(markup(), { separator: ' › ' })
  handle.value = 'fra'
  assert.equal(text(), 'Europe › Frankfurt')
  assert.equal(input.value, 'fra')
  assert.deepEqual(checked(), ['europe', 'fra'])
  assert.deepEqual(shown(), ['c-0', 'c-europe'])
  handle.value = null
  assert.equal(text(), '')
  assert.equal(input.value, '')
  assert.deepEqual(heard, [])
})

test('a value whose option is not in the page keeps the path the server wrote', () => {
  const { handle, text, shown } = setup(markup({ value: 'scl', path: '<span class="cascader-lead">South America / Chile</span><span class="cascader-separator"> / </span><span class="cascader-leaf">Santiago</span>' }))
  assert.equal(handle.value, 'scl')
  assert.equal(text(), 'South America / Chile / Santiago')
  assert.deepEqual(shown(), ['c-0'])
})

test('detach removes the listeners, the columns\' own too; attach() leaves the columns to the cascader', () => {
  const first = setup()
  first.handle()
  first.panel.showPopover()
  first.click(first.row('c-0', 'asia'))
  assert.deepEqual(first.shown(), ['c-0'])
  assert.deepEqual(first.checked(), [])
  const page = dom(markup())
  page.window.addEventListener('error', (event: any) => thrown.push(event.error ?? event.message))
  const detach = attach(page.document)
  page.one('.cascader-panel').showPopover()
  page.click(page.one('#c-0 [data-value="asia"]'))
  assert.equal(page.one('#c-asia').hidden, false)
  detach()
})

const levels = `<form><div class="cascader"><button type="button" class="cascader-field" popovertarget="way"><span class="cascader-value"></span></button><input type="hidden" name="region" value="tpe">
  <div class="cascader-panel" popover id="way"><div class="listbox cascader-column" role="listbox" tabindex="0"><div role="option" class="listbox-option" aria-controls="cities" data-value="asia">Asia</div></div>
  <div class="listbox cascader-column" role="listbox" tabindex="0" id="cities" hidden><div role="option" class="listbox-option" data-value="tpe">Taipei</div><div role="option" class="listbox-option" data-value="hnd">Tokyo</div></div></div></div></form>`

test('cascader: a form\'s reset puts back the value it started with', async () => {
  const { one } = dom(levels)
  const handle = cascader(one('.cascader'))
  handle.value = 'hnd'
  assert.equal(one<HTMLInputElement>('input').value, 'hnd')
  one<HTMLFormElement>('form').reset()
  await new Promise(resolve => setTimeout(resolve, 5))
  assert.equal(handle.value, 'tpe')
  assert.equal(one<HTMLInputElement>('input').value, 'tpe')
  assert.match(one('.cascader-value').textContent!, /Taipei/)
})

test('cascader: Enter held down does not go on through the path', () => {
  const { one, key, isOpen } = dom(levels)
  cascader(one('.cascader'))
  one<any>('#way').showPopover()
  assert.equal(key(one('#cities'), 'Enter', { repeat: true }), true)
  assert.equal(isOpen(one('#way')), true)
})

test('cascader: a value set while a deeper column holds focus leaves focus on the last column that is open', () => {
  const { panel, handle, row, click, focused, shown } = setup()
  panel.showPopover()
  click(row('c-0', 'asia'))
  click(row('c-asia', 'jp'))
  assert.equal(focused(), 'c-jp')
  handle.value = 'fra'
  assert.deepEqual(shown(), ['c-0', 'c-europe'])
  assert.equal(focused(), 'c-europe')
})

test('cascader: a value the page writes back while it hears the clear keeps its path checked', () => {
  const { root, handle, checked, click, one, text } = setup(markup({ value: 'hnd' }))
  root.addEventListener('change', (event: any) => { if (event.target === root) handle.value = 'fra' })
  click(one('.cascader-clear'))
  assert.equal(handle.value, 'fra')
  assert.equal(text(), 'Europe / Frankfurt')
  assert.deepEqual(checked(), ['europe', 'fra'])
})

test('cascader: the path holds an option\'s name, not the description and the hint beside it', () => {
  const { text } = setup(markup({ value: 'fra' }).replace('>Frankfurt<', '><span class="listbox-body"><span>Frankfurt</span><span class="listbox-description">eu-central-1</span></span><span class="listbox-end">12 ms</span><'))
  assert.equal(text(), 'Europe / Frankfurt')
})
