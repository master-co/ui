import { afterEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { dom } from './dom.ts'
import { tabs } from '../../behaviors/tabs.js'

/** happy-dom catches what a listener throws and reports it on the window; a test must not pass over it. */
const thrown: unknown[] = []
afterEach(() => assert.deepEqual(thrown.splice(0), [], 'a listener threw'))

/**
 * The tabs' behavior moves one state, aria-selected, and what follows from it: the one tab in the tab order
 * and the panel that is shown. The markup is the tablist of the component page with a disabled tab added.
 */
const markup = (attributes = '') => `<div class="tabs" role="tablist" aria-label="Account" ${attributes}>
  <button type="button" class="tabs-item" role="tab" id="tab-profile" aria-selected="true" aria-controls="panel-profile">Profile</button>
  <button type="button" class="tabs-item" role="tab" id="tab-billing" aria-selected="false" aria-controls="panel-billing" data-value="billing">Billing</button>
  <button type="button" class="tabs-item" role="tab" id="tab-team" aria-selected="false" aria-controls="panel-team" disabled>Team</button>
  <button type="button" class="tabs-item" role="tab" id="tab-keys" aria-selected="false" aria-controls="panel-keys">Keys</button>
</div>
<div role="tabpanel" id="panel-profile" aria-labelledby="tab-profile">Profile settings</div>
<div role="tabpanel" id="panel-billing" aria-labelledby="tab-billing">Billing settings</div>
<div role="tabpanel" id="panel-team" aria-labelledby="tab-team">Team settings</div>
<div role="tabpanel" id="panel-keys" aria-labelledby="tab-keys">API keys</div>`

function setup(html = markup()) {
  const page = dom(html)
  page.window.addEventListener('error', (event: any) => thrown.push(event.error ?? event.message))
  const root = page.one('.tabs')
  const heard: string[] = []
  root.addEventListener('change', (event: any) => heard.push(event.detail.value))
  const selected = () => page.all('[role="tab"][aria-selected="true"]').map(tab => tab.id as string)
  const stops = () => page.all('[role="tab"][tabindex="0"]').map(tab => tab.id as string)
  const shown = () => page.all('[role="tabpanel"]').filter(panel => !panel.hidden).map(panel => panel.id as string)
  return { ...page, root, heard, selected, stops, shown }
}

test('tabs: the selected tab is the one tab stop and its panel the one shown', () => {
  const { root, selected, stops, shown, heard } = setup()
  tabs(root)
  assert.deepEqual(selected(), ['tab-profile'])
  assert.deepEqual(stops(), ['tab-profile'])
  assert.deepEqual(shown(), ['panel-profile'])
  assert.deepEqual(heard, [], 'attaching says nothing')
})

test('tabs: without a selected tab the first one that can be selected is', () => {
  const { root, selected, shown } = setup(markup().replace('aria-selected="true"', 'aria-selected="false"'))
  tabs(root)
  assert.deepEqual(selected(), ['tab-profile'])
  assert.deepEqual(shown(), ['panel-profile'])
})

test('tabs: ArrowRight and ArrowLeft move focus and select, skip a disabled tab and wrap at the ends', () => {
  const { root, one, key, document, selected, stops, shown, heard } = setup()
  tabs(root)
  assert.equal(key(one('#tab-profile'), 'ArrowRight'), true, 'a key the behavior handles is prevented')
  assert.deepEqual(selected(), ['tab-billing'])
  assert.deepEqual(stops(), ['tab-billing'])
  assert.deepEqual(shown(), ['panel-billing'])
  assert.equal(document.activeElement, one('#tab-billing'))
  key(one('#tab-billing'), 'ArrowRight')
  assert.deepEqual(selected(), ['tab-keys'], 'Team is disabled')
  key(one('#tab-keys'), 'ArrowRight')
  assert.deepEqual(selected(), ['tab-profile'], 'past the last tab is the first')
  key(one('#tab-profile'), 'ArrowLeft')
  assert.deepEqual(selected(), ['tab-keys'], 'before the first tab is the last')
  assert.deepEqual(heard, ['billing', 'Keys', 'Profile', 'Keys'], 'the value is data-value, or the text')
})

test('tabs: from a disabled tab that holds focus the arrows go to the tabs beside it, not to the ends', () => {
  const { root, one, key, selected } = setup(markup().replace('aria-controls="panel-team" disabled', 'aria-controls="panel-team" aria-disabled="true"'))
  tabs(root)
  one<HTMLElement>('#tab-team').focus()
  assert.equal(key(one('#tab-team'), 'ArrowRight'), true)
  assert.deepEqual(selected(), ['tab-keys'])
  one<HTMLElement>('#tab-team').focus()
  key(one('#tab-team'), 'ArrowLeft')
  assert.deepEqual(selected(), ['tab-billing'])
})

test('tabs: Home and End select the first and the last tab', () => {
  const { root, one, key, selected } = setup()
  tabs(root)
  key(one('#tab-profile'), 'End')
  assert.deepEqual(selected(), ['tab-keys'])
  key(one('#tab-keys'), 'Home')
  assert.deepEqual(selected(), ['tab-profile'])
})

test('tabs: from right to left the arrows change sides, and a vertical tablist takes the up and down arrows', () => {
  const rtl = setup(markup('style="direction: rtl"'))
  tabs(rtl.root)
  rtl.key(rtl.one('#tab-profile'), 'ArrowLeft')
  assert.deepEqual(rtl.selected(), ['tab-billing'])

  const vertical = setup(markup('aria-orientation="vertical"'))
  tabs(vertical.root)
  assert.equal(vertical.key(vertical.one('#tab-profile'), 'ArrowRight'), false, 'the horizontal arrows are left alone')
  vertical.key(vertical.one('#tab-profile'), 'ArrowDown')
  assert.deepEqual(vertical.selected(), ['tab-billing'])
  vertical.key(vertical.one('#tab-billing'), 'ArrowUp')
  assert.deepEqual(vertical.selected(), ['tab-profile'])
})

test('tabs: a click selects a tab; a disabled tab, a key with a modifier and an unknown key do nothing', () => {
  const { root, one, key, click, selected, heard } = setup()
  tabs(root)
  click(one('#tab-keys'))
  assert.deepEqual(selected(), ['tab-keys'])
  click(one('#tab-team'))
  assert.deepEqual(selected(), ['tab-keys'])
  click(one('#tab-keys'))
  assert.deepEqual(heard, ['Keys'], 'selecting the selected tab says nothing')
  assert.equal(key(one('#tab-keys'), 'ArrowLeft', { ctrlKey: true }), false)
  assert.equal(key(one('#tab-keys'), 'a'), false)
  assert.deepEqual(selected(), ['tab-keys'])
})

test('tabs: selecting another tab says input and then change, each with its value and the tab; setting the value says neither', () => {
  const { root, one, click, key } = setup()
  const handle = tabs(root)
  const events: unknown[] = []
  for (const type of ['input', 'change']) root.addEventListener(type, (event: any) => events.push([type, event.detail.value, event.detail.tab.id]))
  click(one('#tab-keys'))
  assert.deepEqual(events, [['input', 'Keys', 'tab-keys'], ['change', 'Keys', 'tab-keys']])
  click(one('#tab-keys'))
  assert.equal(events.length, 2, 'the selected tab says nothing again')
  key(one('#tab-keys'), 'Home')
  assert.deepEqual(events.slice(2).map(([type]: any) => type), ['input', 'change'], 'a key that selects says both')
  handle.value = 'billing'
  assert.equal(events.length, 4)
})

test('tabs: value reads the selected tab, and setting it selects without a change event', () => {
  const { root, selected, shown, stops, heard } = setup()
  const handle = tabs(root)
  assert.equal(handle.value, 'Profile')
  handle.value = 'billing'
  assert.equal(handle.value, 'billing')
  assert.deepEqual(selected(), ['tab-billing'])
  assert.deepEqual(stops(), ['tab-billing'])
  assert.deepEqual(shown(), ['panel-billing'])
  handle.value = 'nothing by that name'
  assert.deepEqual(selected(), ['tab-billing'], 'a value no tab stands for changes nothing')
  assert.deepEqual(heard, [])
})

test('tabs: the tabs of a tablist inside a panel are that tablist\'s own', () => {
  const { root, one, key, selected } = setup(markup().replace('Profile settings', `<div class="tabs" role="tablist" aria-label="Inner"><button type="button" class="tabs-item" role="tab" id="inner-a" aria-selected="true">A</button></div>`))
  tabs(root)
  key(one('#tab-keys'), 'ArrowRight')
  assert.ok(selected().includes('tab-profile'), 'the outer tablist wraps to its own first tab')
  assert.ok(selected().includes('inner-a'), 'the inner tab is left as it was')
})

test('tabs: detach removes the listeners and gives every tab its tabindex back; attaching twice leaves one behavior', () => {
  const { root, one, all, key, selected, heard } = setup()
  tabs(root)
  const detach = tabs(root)
  key(one('#tab-profile'), 'ArrowRight')
  assert.deepEqual(heard, ['billing'], 'one behavior answered')
  detach()
  assert.deepEqual(all('[role="tab"]').map(tab => tab.getAttribute('tabindex')), [null, null, null, null])
  assert.equal(key(one('#tab-billing'), 'ArrowRight'), false)
  assert.deepEqual(selected(), ['tab-billing'])
})

test('tabs: a tab added after the application moved aria-selected itself leaves that selection alone', async () => {
  const { root, one, document, selected, shown } = setup()
  tabs(root)
  one('#tab-profile').setAttribute('aria-selected', 'false')
  one('#tab-keys').setAttribute('aria-selected', 'true')
  const added = document.createElement('button')
  added.setAttribute('role', 'tab')
  added.setAttribute('aria-selected', 'false')
  added.id = 'tab-usage'
  added.textContent = 'Usage'
  root.appendChild(added)
  await Promise.resolve()
  assert.deepEqual(selected(), ['tab-keys'])
  assert.deepEqual(shown(), ['panel-keys'])
})

test('tabs: a tablist attached inside a fragment finds its panels once it is in the document', () => {
  const { document, key } = dom('<main></main>')
  const fragment = document.createDocumentFragment()
  const holder = document.createElement('div')
  holder.innerHTML = markup()
  while (holder.firstChild) fragment.appendChild(holder.firstChild)
  const root = fragment.querySelector('.tabs') as HTMLElement
  tabs(root)
  document.body.appendChild(fragment)
  key(document.getElementById('tab-profile')!, 'ArrowRight')
  assert.equal(document.getElementById('panel-billing')!.hidden, false)
  assert.equal(document.getElementById('panel-profile')!.hidden, true)
})

/** The tablist of the page's closable example: a tab that stays, and three a reader may close. */
const closable = `<div class="tabs" role="tablist" aria-label="Queries">
  <button type="button" class="tabs-item" role="tab" id="tab-saved" aria-selected="false" aria-controls="panel-saved">Saved</button>
  <button type="button" class="tabs-item" role="tab" id="tab-orders" aria-selected="true" aria-controls="panel-orders" data-value="orders">orders.sql</button>
  <button type="button" class="tabs-close" tabindex="-1" aria-hidden="true"></button>
  <button type="button" class="tabs-item" role="tab" id="tab-revenue" aria-selected="false" aria-controls="panel-revenue" data-value="revenue">revenue.sql</button>
  <button type="button" class="tabs-close" tabindex="-1" aria-hidden="true"></button>
  <button type="button" class="tabs-item" role="tab" id="tab-churn" aria-selected="false" aria-controls="panel-churn" data-value="churn">churn.sql</button>
  <button type="button" class="tabs-close" tabindex="-1" aria-hidden="true"></button>
</div>
<div role="tabpanel" id="panel-saved" aria-labelledby="tab-saved">Saved queries</div>
<div role="tabpanel" id="panel-orders" aria-labelledby="tab-orders">Orders</div>
<div role="tabpanel" id="panel-revenue" aria-labelledby="tab-revenue">Revenue</div>
<div role="tabpanel" id="panel-churn" aria-labelledby="tab-churn">Churn</div>`

/** What the tablist said: every `close` it asked for, with what it stood for. */
function closing(root: any) {
  const asked: unknown[] = []
  root.addEventListener('close', (event: any) => asked.push([event.detail.value, event.detail.tab.id, event.cancelable, event.bubbles]))
  return asked
}

test('tabs: Delete closes the focused tab that has a close button: it leaves with its button and its panel, and the next tab takes the selection and the focus', async () => {
  const { root, one, all, key, document, selected, stops, shown, heard } = setup(closable)
  tabs(root)
  const asked = closing(root)
  one<HTMLElement>('#tab-orders').focus()
  assert.equal(key(one('#tab-orders'), 'Delete'), true, 'a key the behavior handles is prevented')
  assert.deepEqual(asked, [['orders', 'tab-orders', true, false]], 'one close, cancelable, that does not bubble')
  assert.deepEqual(all('[role="tab"]').map(tab => tab.id), ['tab-saved', 'tab-revenue', 'tab-churn'])
  assert.equal(all('.tabs-close').length, 2, 'its button left with it')
  assert.equal(document.getElementById('panel-orders'), null, 'and its panel')
  await Promise.resolve()
  assert.deepEqual(selected(), ['tab-revenue'], 'the tab after it takes over')
  assert.deepEqual(stops(), ['tab-revenue'])
  assert.deepEqual(shown(), ['panel-revenue'])
  assert.equal(document.activeElement, one('#tab-revenue'), 'focus was on the tab that left, so it follows')
  assert.deepEqual(heard, ['revenue'], 'the selection that moved is said once')
})

test('tabs: Backspace closes as Delete does, the last tab hands over to the one before it, and a tab without a button keeps both keys', async () => {
  const { root, one, all, key, document, selected } = setup(closable)
  tabs(root)
  const asked = closing(root)
  key(one('#tab-orders'), 'End')
  assert.equal(key(one('#tab-churn'), 'Backspace'), true)
  await Promise.resolve()
  assert.deepEqual(asked.map(([value]: any) => value), ['churn'])
  assert.deepEqual(selected(), ['tab-revenue'], 'past the end, the tab before it')
  assert.equal(document.activeElement, one('#tab-revenue'))
  key(one('#tab-revenue'), 'Home')
  assert.equal(key(one('#tab-saved'), 'Delete'), false, 'Saved has no close button: the key is left alone')
  assert.equal(key(one('#tab-saved'), 'Backspace'), false)
  assert.equal(key(one('#tab-revenue'), 'Delete', { shiftKey: true }), false, 'a key with a modifier is another key')
  assert.equal(all('[role="tab"]').length, 3)
  assert.equal(asked.length, 1)
})

test('tabs: a press on a close button closes its tab; one that is not selected leaves the selection and says no change', async () => {
  const { root, one, all, click, document, selected, shown, heard, window } = setup(closable)
  tabs(root)
  const asked = closing(root)
  const button = one('#tab-churn').nextElementSibling
  const press = new window.MouseEvent('mousedown', { bubbles: true, cancelable: true })
  button.dispatchEvent(press)
  assert.equal(press.defaultPrevented, true, 'the press does not move focus to a button assistive technology cannot see')
  click(button)
  await Promise.resolve()
  assert.deepEqual(asked.map(([value, id]: any) => [value, id]), [['churn', 'tab-churn']])
  assert.deepEqual(all('[role="tab"]').map(tab => tab.id), ['tab-saved', 'tab-orders', 'tab-revenue'])
  assert.equal(document.getElementById('panel-churn'), null)
  assert.deepEqual(selected(), ['tab-orders'])
  assert.deepEqual(shown(), ['panel-orders'])
  assert.deepEqual(heard, [], 'the selected tab is the one it was')
})

test('tabs: a close a listener prevents removes nothing, and a close button that is disabled or hidden closes nothing', async () => {
  const { root, one, all, key, click, selected } = setup(closable)
  tabs(root)
  const asked = closing(root)
  root.addEventListener('close', (event: any) => event.preventDefault(), { once: true })
  assert.equal(key(one('#tab-orders'), 'Delete'), true, 'the key was the behavior\'s, whatever the listener decided')
  await Promise.resolve()
  assert.equal(all('[role="tab"]').length, 4, 'the owner kept the tab')
  assert.equal(all('[role="tabpanel"]').length, 4)
  assert.deepEqual(selected(), ['tab-orders'])
  const button = one('#tab-orders').nextElementSibling
  button.disabled = true
  assert.equal(key(one('#tab-orders'), 'Delete'), false, 'a tab that cannot be closed now keeps the key')
  click(button)
  button.disabled = false
  button.hidden = true
  assert.equal(key(one('#tab-orders'), 'Delete'), false)
  assert.equal(asked.length, 1)
})

test('tabs: a panel two tabs name stays while one of them is left, and closing the only tab leaves no selection', async () => {
  const { root, one, all, key, document, selected, heard } = setup(closable.replace('aria-controls="panel-revenue"', 'aria-controls="panel-orders"'))
  const handle = tabs(root)
  key(one('#tab-orders'), 'Delete')
  await Promise.resolve()
  assert.ok(document.getElementById('panel-orders'), 'revenue.sql still names it')
  assert.deepEqual(selected(), ['tab-revenue'])
  one('#tab-saved').remove()
  await Promise.resolve()
  key(one('#tab-revenue'), 'Delete')
  await Promise.resolve()
  key(one('#tab-churn'), 'Delete')
  await Promise.resolve()
  assert.equal(all('[role="tab"]').length, 0)
  assert.equal(handle.value, null)
  assert.equal(heard.at(-1), null, 'the last change says nothing is selected')
})

test('tabs: after detach a close button and Delete are the page\'s again', () => {
  const { root, one, all, key, click } = setup(closable)
  const detach = tabs(root)
  detach()
  assert.equal(key(one('#tab-orders'), 'Delete'), false)
  click(one('#tab-orders').nextElementSibling)
  assert.equal(all('[role="tab"]').length, 4)
})

test('a tablist inside a hidden panel selects its first tab, and a hidden part of a tablist does not', () => {
  const page = dom(`<div hidden>
    <div class="tabs" role="tablist" aria-label="Account">
      <span hidden><button type="button" class="tabs-item" role="tab" id="tab-old" aria-controls="panel-old">Old</button></span>
      <button type="button" class="tabs-item" role="tab" id="tab-one" aria-controls="panel-one">One</button>
      <button type="button" class="tabs-item" role="tab" id="tab-two" aria-controls="panel-two">Two</button>
    </div>
    <div role="tabpanel" id="panel-old">Old</div>
    <div role="tabpanel" id="panel-one">One</div>
    <div role="tabpanel" id="panel-two">Two</div>
  </div>`)
  assert.equal(tabs(page.one('.tabs')).value, 'One')
  assert.equal(page.one('#tab-one').tabIndex, 0)
  assert.equal(page.one('#panel-one').hidden, false)
  assert.equal(page.one('#panel-two').hidden, true)
})

test('a selected tab hidden or disabled later leaves the tab stop to the one beside it, and takes it back', async () => {
  const { root, one, selected, stops, heard } = setup()
  tabs(root)
  const turn = () => new Promise((resolve) => setTimeout(resolve))
  one('#tab-profile').disabled = true
  await turn()
  assert.deepEqual(stops(), ['tab-billing'])
  assert.deepEqual(selected(), ['tab-profile'], 'what is selected does not change')
  one('#tab-profile').disabled = false
  await turn()
  assert.deepEqual(stops(), ['tab-profile'])
  one('#tab-profile').hidden = true
  await turn()
  assert.deepEqual(stops(), ['tab-billing'])
  assert.deepEqual(heard, [])
})
