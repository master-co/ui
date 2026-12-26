import { afterEach, test } from 'node:test'
import assert from '../assert.ts'
import { dom } from './dom.ts'
import { calendar, calendarMonth, calendarPeriods, combobox, command, compare, cropper, dial, gantt, listbox, otp, panel, panZoom, player, signature, splitter, stepper, tour, tree, wheel } from '../../behaviors/index.js'
import { stub } from './media.ts'

/** happy-dom catches what a listener throws and reports it on the window; a test must not pass over it. */
const thrown: unknown[] = []
afterEach(() => assert.deepEqual(thrown.splice(0), [], 'a listener threw'))

/**
 * What a renderer other than the page's own markup needs from a behavior: a value it can read and set, an
 * `input` a framework hears, a list it may write itself, and a calendar whose grid it draws. These are the
 * seams the framework components stand on, so they are tested here once, without a framework.
 */
function setup(html: string) {
  const page = dom(html)
  page.window.addEventListener('error', (event: any) => thrown.push(event.error ?? event.message))
  const heard: string[] = []
  for (const type of ['input', 'change']) page.document.body.addEventListener(type, () => heard.push(type))
  /** Let a MutationObserver's callback run. */
  const settle = () => new Promise(resolve => setTimeout(resolve, 0))
  return { ...page, heard, settle }
}

const comboboxMarkup = `<div class="combobox">
  <div class="input-group">
    <input class="input-group-field" role="combobox" aria-expanded="false" aria-controls="region-list" aria-autocomplete="list" autocomplete="off" aria-label="Region">
    <button type="button" class="combobox-toggle" tabindex="-1" aria-label="Show regions"><svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.3586 7.8586A0.2 0.2 0 0 1 10.3586 8.1414L6 12.5" transform="rotate(90 8 8)"/></svg></button>
  </div>
  <div id="region-list" popover="manual" class="listbox" role="listbox" aria-label="Regions">
    <div class="listbox-option" role="option" data-value="hnd" aria-checked="false">Tokyo <span class="listbox-end">Japan</span></div>
    <div class="listbox-option" role="option" data-value="sin" aria-checked="false">Singapore</div>
    <div class="listbox-option" role="option" aria-checked="false">Frankfurt</div>
    <div class="listbox-empty">No regions match.</div>
  </div>
</div>`

test('combobox: value is the chosen option\'s data-value, or its text, and null while nothing is chosen', () => {
  const { one, all, key, type } = setup(comboboxMarkup)
  const field = one<HTMLInputElement>('[role="combobox"]')
  const handle = combobox(one('.combobox'))
  assert.equal(handle.value, null)
  type(field, 'tok')
  key(field, 'Enter')
  assert.equal(handle.value, 'hnd')
  assert.equal(field.value, 'Tokyo', 'the field holds the option\'s text, without its hint')
  type(field, 'fra')
  key(field, 'Enter')
  assert.equal(handle.value, 'Frankfurt', 'an option without data-value stands for its text')
  type(field, 'something else')
  assert.equal(handle.value, null, 'typing over the chosen value takes it away')
  assert.equal(all('[aria-checked="true"]').length, 0)
})

test('combobox: setting value checks the option, writes its text and says nothing', () => {
  const { one, all, heard } = setup(comboboxMarkup)
  const field = one<HTMLInputElement>('[role="combobox"]')
  const handle = combobox(one('.combobox'))
  handle.value = 'sin'
  assert.equal(field.value, 'Singapore')
  assert.deepEqual(all('[aria-checked="true"]').map(option => option.getAttribute('data-value')), ['sin'])
  handle.value = 'no such region'
  assert.equal(all('[aria-checked="true"]').length, 0, 'a value no option stands for checks none')
  assert.equal(field.value, 'Singapore', 'and leaves the text, which the options may yet arrive for')
  handle.value = null
  assert.equal(field.value, '')
  assert.deepEqual(heard, [], 'a value set from outside dispatches nothing')
})

test('combobox: query is the text in the field, typed or chosen, apart from the value', () => {
  const { one, key, type } = setup(comboboxMarkup)
  const field = one<HTMLInputElement>('[role="combobox"]')
  const handle = combobox(one('.combobox'))
  assert.equal(handle.query, '')
  type(field, 'sing')
  assert.equal(handle.query, 'sing')
  assert.equal(handle.value, null, 'typing is a query, not a value')
  key(field, 'Enter')
  assert.equal(handle.query, 'Singapore', 'a choice writes its text, and the query is that text')
  assert.equal(handle.value, 'sin')
  handle.value = 'hnd'
  assert.equal(handle.query, 'Tokyo', 'so does a value set from outside')
})

test('combobox: setting query writes the field and filters as typing does, and says nothing', () => {
  const { one, all, heard, isOpen } = setup(comboboxMarkup)
  const field = one<HTMLInputElement>('[role="combobox"]')
  const list = one('[role="listbox"]')
  const handle = combobox(one('.combobox'))
  handle.query = 'fra'
  assert.equal(field.value, 'fra')
  assert.deepEqual(all('[role="option"]').map(option => option.hidden), [true, true, false])
  assert.equal(isOpen(list), false, 'it does not open the list')
  assert.equal(handle.value, null)
  handle.query = ''
  assert.deepEqual(all('[role="option"]').map(option => option.hidden), [false, false, false])
  assert.deepEqual(heard, [], 'a query set from outside dispatches nothing')

  const open = combobox(one('.combobox'))
  list.showPopover()
  open.query = 'sin'
  assert.equal(field.getAttribute('aria-activedescendant'), all('[role="option"]')[1].id, 'an open list gets its first match as the active option')
  open.query = ''

  const own = combobox(one('.combobox'), { filter: false })
  own.query = 'zzz'
  assert.deepEqual(all('[role="option"]').map(option => option.hidden), [false, false, false], 'with filter: false the page writes the matches')
})

test('combobox: a choice is written through the prototype\'s setter, so a shadowed value still hears it', () => {
  const { one, key, type, window } = setup(comboboxMarkup)
  const field = one<HTMLInputElement>('[role="combobox"]')
  // What React does to an input it renders: its own `value` on the element, to notice what it wrote.
  const native = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!
  let seen = field.value
  Object.defineProperty(field, 'value', {
    configurable: true,
    get() { return native.get!.call(this) },
    set(next: string) { seen = String(next); native.set!.call(this, next) },
  })
  const changes: string[] = []
  field.addEventListener('input', () => { if (field.value !== seen) { seen = field.value; changes.push(seen) } })
  combobox(one('.combobox'))
  type(field, 'sing')
  changes.length = 0
  key(field, 'Enter')
  assert.deepEqual(changes, ['Singapore'], 'the listener saw a value it had not been told of')
})

test('combobox: with filter false it hides nothing, and options written later get an active option', async () => {
  const { one, all, type, document, settle, isOpen } = setup(comboboxMarkup)
  const field = one<HTMLInputElement>('[role="combobox"]')
  const list = one('[role="listbox"]')
  combobox(one('.combobox'), { filter: false })
  type(field, 'zzz')
  assert.equal(all('[role="option"][hidden]').length, 0, 'no option is hidden')
  assert.ok(isOpen(list))
  // The page answers the typing: it replaces the options.
  for (const option of all('[role="option"]')) option.remove()
  await settle()
  assert.equal(field.getAttribute('aria-activedescendant'), null, 'no option, no active option')
  const option = document.createElement('div')
  option.className = 'listbox-option'
  option.setAttribute('role', 'option')
  option.textContent = 'Zurich'
  list.prepend(option)
  await settle()
  assert.equal(option.getAttribute('aria-selected'), 'true', 'the first option that arrived is active')
  assert.equal(field.getAttribute('aria-activedescendant'), option.id)
})

test('command: with filter false it hides nothing, and keeps an active option as the options change', async () => {
  const { one, all, type, document, settle } = setup(`<dialog id="palette" class="dialog command" aria-label="Command palette">
  <label class="command-search"><input class="command-input" type="search" role="combobox" aria-expanded="true" aria-controls="palette-list" aria-label="Search commands"></label>
  <div class="listbox command-list" id="palette-list" role="listbox" aria-label="Commands">
    <div class="listbox-option" role="option" id="cmd-new">New project</div>
    <div class="listbox-option" role="option" id="cmd-deploy">Deploy to production</div>
  </div>
</dialog>`)
  const field = one<HTMLInputElement>('.command-input')
  command(one('.command'), { filter: false, shortcut: false })
  type(field, 'zzz')
  assert.equal(all('[role="option"][hidden]').length, 0)
  one('#cmd-new').remove()
  await settle()
  assert.equal(field.getAttribute('aria-activedescendant'), 'cmd-deploy', 'the active option left, the first one took its place')
  const option = document.createElement('div')
  option.className = 'listbox-option'
  option.setAttribute('role', 'option')
  option.id = 'cmd-invite'
  option.textContent = 'Invite a member'
  one('.command-list').append(option)
  await settle()
  assert.equal(field.getAttribute('aria-activedescendant'), 'cmd-deploy', 'an option that is still there stays active')
})

const listboxMarkup = (attributes = '') => `<div class="listbox" role="listbox" aria-label="Framework" tabindex="0" ${attributes}>
  <div class="listbox-option" role="option" data-value="astro" aria-checked="true">Astro</div>
  <div class="listbox-option" role="option" data-value="next" aria-checked="false">Next.js</div>
  <div class="listbox-option" role="option" aria-checked="false">SvelteKit</div>
</div>`

test('listbox: value reads and sets the chosen option, one or several, and setting it says nothing', () => {
  const single = setup(listboxMarkup())
  const one = listbox(single.one('.listbox'))
  assert.equal(one.value, 'astro')
  one.value = 'SvelteKit'
  assert.equal(one.value, 'SvelteKit')
  assert.deepEqual(single.all('[aria-checked="true"]').length, 1)
  one.value = null
  assert.equal(one.value, null)
  assert.deepEqual(single.heard, [])

  const several = setup(listboxMarkup('aria-multiselectable="true"'))
  const many = listbox(several.one('.listbox'))
  assert.deepEqual(many.value, ['astro'])
  many.value = ['next', 'SvelteKit']
  assert.deepEqual(many.value, ['next', 'SvelteKit'])
  several.click(several.all('[role="option"]')[0])
  assert.deepEqual(many.value, ['astro', 'next', 'SvelteKit'])
})

test('otp: value reads and fills the slots, keeps only what a slot allows, and setting it says nothing', () => {
  const { one, all, heard } = setup(`<fieldset class="otp" aria-label="Verification code">
  <input class="otp-slot" inputmode="numeric" pattern="[0-9]" maxlength="1" aria-label="Digit 1">
  <input class="otp-slot" inputmode="numeric" pattern="[0-9]" maxlength="1" aria-label="Digit 2">
  <input class="otp-slot" inputmode="numeric" pattern="[0-9]" maxlength="1" aria-label="Digit 3">
</fieldset>`)
  const handle = otp(one('.otp'))
  assert.equal(handle.value, '')
  handle.value = '4a82'
  assert.deepEqual(all<HTMLInputElement>('.otp-slot').map(slot => slot.value), ['4', '8', '2'])
  assert.equal(handle.value, '482')
  handle.value = '7'
  assert.deepEqual(all<HTMLInputElement>('.otp-slot').map(slot => slot.value), ['7', '', ''])
  assert.deepEqual(heard, [])
})

test('splitter: value reads and sets the size within its limits, and setting it says nothing', () => {
  const { one, heard } = setup(`<div class="splitter" style="--splitter-size: 36%">
  <div class="splitter-pane">Files</div>
  <div class="splitter-handle" role="separator" tabindex="0" aria-label="Resize" aria-valuenow="36" aria-valuemin="15" aria-valuemax="85"></div>
  <div class="splitter-pane">Editor</div>
</div>`)
  const root = one<HTMLElement>('.splitter')
  const handle = splitter(root)
  assert.equal(handle.value, 36)
  handle.value = 62.5
  assert.equal(handle.value, 62.5)
  assert.equal(root.style.getPropertyValue('--splitter-size'), '62.5%')
  assert.equal(one('.splitter-handle').getAttribute('aria-valuenow'), '63')
  handle.value = 99
  assert.equal(handle.value, 85, 'it stops at aria-valuemax')
  assert.deepEqual(heard, [])
})

test('dial: value reads and sets the number on a step within the ends, and setting it says nothing', () => {
  const { one, heard } = setup(`<div class="dial" role="slider" tabindex="0" aria-label="Volume" aria-valuenow="40" aria-valuemin="0" aria-valuemax="100" style="--dial-value: 40">
  <span class="dial-value">40%</span>
  <span class="dial-thumb"></span>
  <input type="hidden" name="volume" value="40">
</div>`)
  const root = one<HTMLElement>('.dial')
  const handle = dial(root)
  assert.equal(handle.value, 40)
  handle.value = 62.6
  assert.equal(handle.value, 63)
  assert.equal(root.style.getPropertyValue('--dial-value'), '63')
  assert.equal(one('.dial-value').textContent, '63%')
  assert.equal(one<HTMLInputElement>('input[type="hidden"]').value, '63')
  handle.value = -5
  assert.equal(handle.value, 0, 'it stops at aria-valuemin')
  assert.deepEqual(heard, [])
})

test('panel: value reads and sets the place, the size and the fold, and setting it says nothing', () => {
  const { one, heard } = setup(`<div id="layers" popover="manual" role="dialog" class="panel" aria-labelledby="layers-title">
  <div class="panel-header">
    <button type="button" class="panel-handle" aria-label="Move the Layers panel with the arrow keys"></button>
    <h2 class="panel-title" id="layers-title">Layers</h2>
    <div class="panel-actions"><button type="button" class="btn btn-quiet btn-sm btn-square panel-minimize" aria-pressed="false" aria-label="Minimize"></button></div>
  </div>
  <div class="panel-body">Header</div>
</div>`)
  const root = one<HTMLElement>('.panel')
  const handle = panel(root)
  assert.deepEqual(handle.value, { x: null, y: null, width: null, height: null, minimized: false })
  handle.value = { x: 40, y: 96, width: 288, height: 360, minimized: true }
  assert.deepEqual(handle.value, { x: 40, y: 96, width: 288, height: 360, minimized: true })
  assert.equal(root.style.getPropertyValue('--panel-x'), '40px')
  assert.equal(one('.panel-minimize').getAttribute('aria-pressed'), 'true')
  assert.deepEqual(heard, [])
})

test('tree: value reads and sets the selected row, and setting it says nothing', () => {
  const { one, all, click, heard } = setup(`<ul class="tree" role="tree" aria-label="Files">
  <li role="none"><div class="tree-item" role="treeitem" data-value="src/a">a.css</div></li>
  <li role="none"><div class="tree-item" role="treeitem">README.md</div></li>
</ul>`)
  const handle = tree(one('.tree'))
  assert.equal(handle.value, null)
  click(all('.tree-item')[0])
  assert.equal(handle.value, 'src/a')
  heard.length = 0
  handle.value = 'README.md'
  assert.deepEqual(all('[aria-selected="true"]').map(item => item.textContent), ['README.md'])
  handle.value = null
  assert.equal(all('[aria-selected="true"]').length, 0)
  assert.deepEqual(heard, [])
})

test('wheel: value reads and sets each column\'s option, and setting it says nothing', () => {
  const { one, all, heard } = setup(`<div class="wheel" role="group" aria-label="Time">
  <div class="wheel-column" role="listbox" aria-label="Hour" tabindex="0">
    <div class="wheel-option" role="option" aria-selected="true">09</div>
    <div class="wheel-option" role="option" aria-selected="false">10</div>
  </div>
  <div class="wheel-column" role="listbox" aria-label="Period" tabindex="0">
    <div class="wheel-option" role="option" data-value="am" aria-selected="false">AM</div>
    <div class="wheel-option" role="option" data-value="pm" aria-selected="true">PM</div>
  </div>
</div>`)
  for (const column of all<any>('.wheel-column')) column.scrollTo = () => {}
  const handle = wheel(one('.wheel'))
  assert.deepEqual(handle.value, ['09', 'pm'])
  handle.value = ['10', 'am']
  assert.deepEqual(handle.value, ['10', 'am'])
  assert.deepEqual(all('[aria-selected="true"]').map(option => option.textContent), ['10', 'AM'])
  handle.value = ['11', 'am']
  assert.deepEqual(handle.value, ['10', 'am'], 'a value a column does not have leaves that column as it is')
  assert.deepEqual(heard, [])
})

const calendarMarkup = `<div class="calendar" lang="en-GB">
  <div class="calendar-header">
    <button type="button" class="btn" aria-label="Previous month"></button>
    <h3 class="calendar-title" id="calendar-title" aria-live="polite"></h3>
    <button type="button" class="btn" aria-label="Next month"></button>
  </div>
  <div class="calendar-grid" role="grid" aria-labelledby="calendar-title"></div>
</div>`

test('calendarMonth: a month as data, with the days that complete its weeks', () => {
  const view = calendarMonth('2026-11', { locale: 'en-GB', weekStart: 1 })
  assert.equal(view.month, '2026-11')
  assert.equal(view.title, 'November 2026')
  assert.deepEqual(view.weekdays.map(weekday => weekday.name), ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'])
  assert.equal(view.weeks.length, 6, 'November 2026 starts on a Sunday, so it spans six weeks from Monday')
  assert.deepEqual(view.weeks[0][0], { date: '2026-10-26', text: '26', label: 'Monday, 26 October 2026', outside: true, selected: false, tab: false, range: '' })
  assert.deepEqual(view.weeks[0][6], { date: '2026-11-01', text: '1', label: 'Sunday, 1 November 2026', outside: false, selected: false, tab: false, range: '' })
  assert.equal(view.weeks.flat().filter(day => !day.outside).length, 30)
  assert.equal(calendarMonth('2026-11-13', { locale: 'en-GB' }).month, '2026-11', 'a day stands for its month')
  assert.match(calendarMonth().month, /^\d{4}-\d{2}$/, 'this month by default')
})

test('calendarMonth: a value given with the month marks its days in the data, as the behavior marks them', () => {
  const days = (options: Record<string, unknown>) => calendarMonth('2026-11', { locale: 'en-GB', weekStart: 1, ...options }).weeks.flat().filter(day => day.selected || day.tab || day.range)
  assert.deepEqual(days({ value: '2026-11-13' }).map(day => [day.date, day.selected, day.tab, day.range]), [['2026-11-13', true, true, '']])
  assert.deepEqual(days({ value: ['2026-11-12', '2026-11-14'], range: true }).map(day => [day.date, day.tab, day.range]), [
    ['2026-11-12', true, 'calendar-day-range-start'],
    ['2026-11-13', false, 'calendar-day-range'],
    ['2026-11-14', false, 'calendar-day-range-end'],
  ])
  assert.deepEqual(days({ value: ['2026-11-12', null], range: true }).map(day => [day.date, day.range]), [['2026-11-12', 'calendar-day-range-start calendar-day-range-end']], 'a range of one day until its end is chosen')
  assert.deepEqual(days({ value: 'not a date' }), [])

  // The data and the behavior agree: what one says, the other draws.
  const { one, all } = setup(calendarMarkup)
  calendar(one('.calendar'), { value: ['2026-11-12', '2026-11-14'], range: true, locale: 'en-GB', weekStart: 1 })
  const drawn = all<HTMLButtonElement>('.calendar-day').filter(day => day.getAttribute('aria-selected') === 'true').map(day => [day.value, day.getAttribute('tabindex') === '0', [...day.classList].filter(name => name.startsWith('calendar-day-range')).join(' ')])
  assert.deepEqual(drawn, days({ value: ['2026-11-12', '2026-11-14'], range: true }).map(day => [day.date, day.tab, day.range]))
})

test('calendar: the days it writes carry their date as value', () => {
  const { one, all } = setup(calendarMarkup)
  calendar(one('.calendar'), { value: '2026-11-13' })
  const days = all<HTMLButtonElement>('.calendar-day')
  assert.equal(days.length, 42)
  assert.equal(one<HTMLButtonElement>('[aria-selected="true"]').value, '2026-11-13')
  assert.equal(days[0].value, '2026-10-26')
})

test('calendar: setting value chooses and shows its month; the same value given back moves nothing', () => {
  const { one, all, key, heard } = setup(calendarMarkup)
  const handle = calendar(one('.calendar'), { value: '2026-11-13', range: true })
  handle.value = ['2026-11-28', '2026-12-03']
  assert.deepEqual(handle.value, ['2026-11-28', '2026-12-03'])
  assert.equal(one('.calendar-title').textContent, 'November 2026', 'the month of the first day')
  key(one('[tabindex="0"]'), 'PageDown')
  assert.equal(one('.calendar-title').textContent, 'December 2026')
  handle.value = ['2026-11-28', '2026-12-03']
  assert.equal(one('.calendar-title').textContent, 'December 2026', 'a round trip of the value does not turn the month back')
  handle.value = null
  assert.equal(handle.value, null)
  assert.equal(all('[aria-selected="true"]').length, 0)
  assert.deepEqual(heard, [])
})

test('calendar: with draw it writes no day, asks for the month and marks the days once they are written', async () => {
  const { one, all, key, click, document, settle } = setup(calendarMarkup)
  const root = one('.calendar')
  const grid = one('.calendar-grid')
  const asked: string[] = []
  /** A renderer: what a framework component does with the month it is given. */
  const render = (month: string) => {
    const view = calendarMonth(month, { locale: 'en-GB', weekStart: 1 })
    one('.calendar-title').textContent = view.title
    grid.innerHTML = view.weeks.map(week => `<div class="calendar-week" role="row">${week.map(day => `<button type="button" class="calendar-day${day.outside ? ' calendar-day-outside' : ''}" role="gridcell" tabindex="-1" value="${day.date}" aria-label="${day.label}">${day.text}</button>`).join('')}</div>`).join('')
  }
  render('2026-11')
  const written = grid.innerHTML
  const changes: unknown[] = []
  root.addEventListener('change', (event: any) => changes.push(event.detail.value))
  const handle = calendar(root, { value: '2026-11-13', draw: month => { asked.push(month); render(month) } })
  assert.deepEqual(asked, [], 'the grid already holds the month, so nothing is asked for')
  assert.equal(grid.innerHTML.replace(/ (aria-selected|aria-current|tabindex|disabled)="[^"]*"/g, ''), written.replace(/ tabindex="[^"]*"/g, ''), 'it wrote no element')
  assert.equal(one<HTMLButtonElement>('[aria-selected="true"]').value, '2026-11-13', 'it marked the days that were there')
  assert.equal(one<HTMLButtonElement>('[tabindex="0"]').value, '2026-11-13')

  one<HTMLButtonElement>('[tabindex="0"]').focus()
  key(one('[tabindex="0"]'), 'PageDown')
  assert.deepEqual(asked, ['2026-12'])
  await settle()
  assert.equal(one('.calendar-title').textContent, 'December 2026', 'the renderer names the month')
  assert.equal(one<HTMLButtonElement>('[tabindex="0"]').value, '2026-12-13')
  assert.equal(document.activeElement, one('[tabindex="0"]'), 'focus follows into the month that was written')

  click(one('button[value="2026-12-24"]'))
  assert.deepEqual(changes, ['2026-12-24'])
  assert.equal(handle.value, '2026-12-24')
  assert.equal(all('[aria-selected="true"]').length, 1)

  handle.value = '2027-02-02'
  assert.deepEqual(asked, ['2026-12', '2027-02'], 'a value set from outside asks for its month')
  await settle()
  assert.equal(one<HTMLButtonElement>('[aria-selected="true"]').value, '2027-02-02')

  // A renderer may write the same month again, as a framework does when anything it reads changes.
  render('2027-02')
  await settle()
  assert.equal(one<HTMLButtonElement>('[aria-selected="true"]').value, '2027-02-02', 'days written again are marked again')
  handle()
  render('2027-02')
  await settle()
  assert.equal(all('[aria-selected="true"]').length, 0, 'once detached it marks nothing')
})

test('stepper: value reads and writes the field, the buttons follow, and setting it says nothing', () => {
  const { one, all, heard } = setup(`<div class="input-group stepper">
  <button type="button" class="btn btn-square" value="-1" tabindex="-1" aria-label="Fewer seats"></button>
  <input class="input-group-field stepper-field" type="number" min="1" max="12" value="4" aria-label="Seats">
  <button type="button" class="btn btn-square" value="1" tabindex="-1" aria-label="More seats"></button>
</div>`)
  const handle = stepper(one('.stepper'))
  assert.equal(handle.value, 4)
  handle.value = 12
  assert.equal(one<HTMLInputElement>('.stepper-field').value, '12')
  assert.deepEqual(all<HTMLButtonElement>('button').map(button => button.disabled), [false, true], 'the button toward the limit is disabled')
  handle.value = null
  assert.equal(handle.value, null)
  assert.deepEqual(all<HTMLButtonElement>('button').map(button => button.disabled), [false, false])
  assert.deepEqual(heard, [])
})

test('compare: value reads and moves the range input, and setting it says nothing', () => {
  const { one, heard } = setup(`<figure class="compare">
  <img class="compare-before" src="/a.jpg" alt="Before" width="800" height="500">
  <img class="compare-after" src="/b.jpg" alt="After">
  <input type="range" class="compare-range" min="0" max="100" value="50" aria-label="Show more of the graded picture">
</figure>`)
  const root = one<HTMLElement>('.compare')
  const handle = compare(root)
  assert.equal(handle.value, 50)
  handle.value = 80
  assert.equal(one<HTMLInputElement>('.compare-range').value, '80')
  assert.equal(root.style.getPropertyValue('--compare-position'), '80%')
  assert.deepEqual(heard, [])
})

test('tour: value reads and opens the step the tour is on, null when it is not running, and setting it says nothing', () => {
  const { one, isOpen, document } = setup(`<button type="button" id="search">Search</button>
<button type="button" id="share">Share</button>
<div class="coachmark-tour">
  <div class="coachmark" id="first" popover="manual" role="dialog" aria-label="Search" data-target="#search"></div>
  <div class="coachmark" id="second" popover="manual" role="dialog" aria-label="Share" data-target="#share"></div>
</div>`)
  const root = one<HTMLElement>('.coachmark-tour')
  const heard: string[] = []
  for (const type of ['change', 'end']) root.addEventListener(type, () => heard.push(type))
  const handle = tour(root)
  assert.equal(handle.value, null)
  handle.value = 1
  assert.equal(handle.value, 1)
  assert.equal(isOpen(one('#second')), true)
  assert.equal(document.activeElement, one('#second'))
  handle.value = null
  assert.equal(handle.value, null)
  assert.equal(isOpen(one('#second')), false)
  assert.deepEqual(heard, [])
})

test('gantt: value is each bar\'s range by its row\'s id; set, it moves the bars, rows written later too, and says nothing', () => {
  const { one, all, heard } = setup(`<ol class="gantt" style="--gantt-from: 0; --gantt-to: 10" aria-label="Plan">
  <li class="gantt-row" data-value="design" style="--from: 2; --to: 6"><span class="gantt-label">Design</span><span class="gantt-bar" role="slider">Days 3 to 6</span></li>
</ol>`)
  const root = one<HTMLElement>('.gantt')
  const handle = gantt(root, { text: false })
  assert.deepEqual(handle.value, { design: [2, 6] })
  root.insertAdjacentHTML('beforeend', '<li class="gantt-row" style="--from: 7; --to: 9"><span class="gantt-label">Build</span><span class="gantt-bar" role="slider">Days 8 to 9</span></li>')
  assert.deepEqual(handle.value, { design: [2, 6], Build: [7, 9] }, 'a row without data-value stands for its label')
  handle.value = { design: [3, 7], Build: [6, 8] }
  assert.equal(one<HTMLElement>('.gantt-row').style.getPropertyValue('--from'), '3')
  assert.equal(all('.gantt-bar')[1].getAttribute('aria-valuetext'), '6 to 8')
  assert.equal(all('.gantt-bar')[1].textContent, 'Days 8 to 9', 'with text false the renderer writes the text')
  assert.deepEqual(heard, [])
})

test('signature: value reads and draws the strokes, a copy is given out, and setting it says nothing', () => {
  const { one, all, heard } = setup(`<fieldset class="signature">
  <legend class="signature-label">Sign the agreement</legend>
  <div class="signature-pad">
    <svg class="signature-ink" viewBox="0 0 400 160" role="img" aria-label="Your drawn signature"></svg>
  </div>
  <input type="hidden" class="signature-value" name="signature">
</fieldset>`)
  const handle = signature(one<HTMLElement>('.signature'))
  assert.deepEqual(handle.value, [])
  handle.value = [[[40, 80, .5], [90, 70, .6]]]
  assert.equal(all('.signature-stroke').length, 1)
  assert.match(one<HTMLInputElement>('.signature-value').value, /^<svg/)
  const read = handle.value
  read[0][0][0] = 0
  assert.equal(handle.value[0][0][0], 40, 'what is read out does not change the drawing')
  handle.value = [[[40, 80, .5], [90, 70, .6]]]
  assert.deepEqual(heard, [])
})

test('calendarMonth: several chosen days, the months after a month, and the month of the value by default', () => {
  const days = (options: Record<string, unknown>) => calendarMonth('2026-11', { locale: 'en-GB', weekStart: 1, ...options }).weeks.flat().filter(day => day.selected || day.tab || day.range)
  assert.deepEqual(days({ value: ['2026-11-20', '2026-11-13', 'soon'], multiple: true }).map(day => [day.date, day.selected, day.tab, day.range]), [
    ['2026-11-13', true, true, ''],
    ['2026-11-20', true, false, ''],
  ], 'each chosen day is selected, and the first is the tab stop')
  assert.deepEqual(days({ value: ['2026-11-12', '2026-11-14'], range: true, multiple: true }).map(day => day.range), ['calendar-day-range-start', 'calendar-day-range', 'calendar-day-range-end'], 'range wins over multiple')
  assert.deepEqual(days({ value: '2026-10-31' }).map(day => [day.date, day.selected, day.tab]), [['2026-10-31', true, false]], 'a day shown only to complete a week is not the tab stop')
  const next = calendarMonth('2026-11', { locale: 'en-GB', weekStart: 1, offset: 2 })
  assert.deepEqual([next.month, next.title], ['2027-01', 'January 2027'])
  assert.equal(calendarMonth(undefined, { value: ['2027-03-09', '2027-02-02'], multiple: true }).month, '2027-02', 'the month of the first chosen day')
})

test('calendarPeriods: the months of a year and the years of a decade, three to a row', () => {
  const months = calendarPeriods('2026-11', { locale: 'en-GB' })
  assert.deepEqual([months.view, months.title, months.rows.length], ['months', '2026', 4])
  assert.ok(months.rows.every(row => row.length === 3))
  assert.deepEqual(months.rows[0][0], { value: '2026-01', text: 'Jan', label: 'January 2026', outside: false })
  assert.equal(calendarPeriods('2026-11-13', { locale: 'de' }).rows[2][2].text, 'Sep', 'the names follow the locale')
  const years = calendarPeriods('2026', { view: 'years', locale: 'en-GB' })
  assert.equal(years.view, 'years')
  assert.match(years.title, /^2020\s?–\s?2029$/u)
  assert.deepEqual(years.rows.flat().map(cell => cell.value), Array.from({ length: 12 }, (_, index) => String(2019 + index)))
  assert.deepEqual(years.rows.flat().filter(cell => cell.outside).map(cell => cell.value), ['2019', '2030'])
  assert.equal(calendarPeriods('2030-01', { view: 'years' }).rows[0][1].value, '2030', 'a year that ends in 0 starts its decade')
})

const twoMonthsMarkup = `<div class="calendar" lang="en-GB">
  <div class="calendar-month">
    <div class="calendar-header">
      <button type="button" class="btn" aria-label="Previous month"></button>
      <h3 class="calendar-title" id="first-title" aria-live="polite"></h3>
    </div>
    <div class="calendar-grid" role="grid" aria-labelledby="first-title"></div>
  </div>
  <div class="calendar-month">
    <div class="calendar-header">
      <h3 class="calendar-title" id="second-title" aria-live="polite"></h3>
      <button type="button" class="btn" aria-label="Next month"></button>
    </div>
    <div class="calendar-grid" role="grid" aria-labelledby="second-title"></div>
  </div>
</div>`

test('calendar: with draw and two months it asks for the first month, and marks the days of both once they are written', async () => {
  const { one, all, key, document, settle } = setup(twoMonthsMarkup)
  const asked: string[] = []
  /** A renderer: what a framework component does with the first month it is given. */
  const render = (month: string) => all('.calendar-grid').forEach((grid, offset) => {
    const view = calendarMonth(month, { locale: 'en-GB', weekStart: 1, offset })
    all('.calendar-title')[offset].textContent = view.title
    grid.innerHTML = view.weeks.map(week => `<div class="calendar-week" role="row">${week.map(day => `<button type="button" class="calendar-day${day.outside ? ' calendar-day-outside' : ''}" role="gridcell" tabindex="-1" value="${day.date}" aria-label="${day.label}">${day.text}</button>`).join('')}</div>`).join('')
  })
  render('2026-11')
  calendar(one('.calendar'), { value: ['2026-11-13', '2026-12-24'], multiple: true, draw: month => { asked.push(month); render(month) } })
  assert.deepEqual(asked, [])
  const chosen = () => all<HTMLButtonElement>('[aria-selected="true"]:not(.calendar-day-outside)').map(day => day.value)
  assert.deepEqual(chosen(), ['2026-11-13', '2026-12-24'])
  const stop = () => one<HTMLButtonElement>('.calendar-day[tabindex="0"]')
  stop().focus()
  key(stop(), 'PageDown')
  assert.deepEqual(asked, [], 'December is shown')
  key(stop(), 'PageDown')
  assert.deepEqual(asked, ['2026-12'], 'past the last month it asks for the first of the months to show')
  await settle()
  assert.deepEqual(all('.calendar-title').map(title => title.textContent), ['December 2026', 'January 2027'])
  assert.equal(stop().value, '2027-01-13')
  assert.equal(document.activeElement, stop())
  assert.deepEqual(chosen(), ['2026-12-24'])
})

test('calendar: with draw, a jump asks for the months or the years, and the renderer writes their cells', async () => {
  const { one, all, click, key, settle, document } = setup(calendarMarkup.replace('aria-live="polite"></h3>', 'aria-live="polite"><button type="button" class="calendar-title-button"></button></h3>'))
  const asked: [string, string][] = []
  const grid = one('.calendar-grid')
  const render = (month: string, view: string) => {
    const button = one('.calendar-title-button')
    if (view === 'days') {
      const data = calendarMonth(month, { locale: 'en-GB', weekStart: 1 })
      button.textContent = data.title
      grid.innerHTML = data.weeks.map(week => `<div class="calendar-week" role="row">${week.map(day => `<button type="button" class="calendar-day${day.outside ? ' calendar-day-outside' : ''}" role="gridcell" tabindex="-1" value="${day.date}">${day.text}</button>`).join('')}</div>`).join('')
      return
    }
    const data = calendarPeriods(month, { view: view as 'months' | 'years', locale: 'en-GB' })
    button.textContent = data.title
    grid.innerHTML = data.rows.map(row => `<div class="calendar-week" role="row">${row.map(cell => `<button type="button" class="calendar-period${cell.outside ? ' calendar-period-outside' : ''}" role="gridcell" tabindex="-1" value="${cell.value}" aria-label="${cell.label}">${cell.text}</button>`).join('')}</div>`).join('')
  }
  render('2026-11', 'days')
  calendar(one('.calendar'), { value: '2026-11-13', draw: (month, view) => { asked.push([month, view]); render(month, view) } })
  click(one('.calendar-title-button'))
  assert.deepEqual(asked, [['2026-11', 'months']])
  await settle()
  assert.equal(one('.calendar-title-button').textContent, '2026')
  assert.equal(one<HTMLButtonElement>('.calendar-period[tabindex="0"]').value, '2026-11', 'the cells it wrote are marked')
  assert.equal(one<HTMLButtonElement>('.calendar-period[aria-selected="true"]').value, '2026-11')
  one<HTMLButtonElement>('.calendar-period[tabindex="0"]').focus()
  key(one('.calendar-period[tabindex="0"]'), 'ArrowRight')
  assert.equal((document.activeElement as HTMLButtonElement).value, '2026-12')
  click(one('.calendar-period[value="2026-12"]'))
  assert.deepEqual(asked.at(-1), ['2026-12', 'days'])
  await settle()
  assert.equal(one('.calendar-title-button').textContent, 'December 2026')
  assert.equal((document.activeElement as HTMLButtonElement).value, '2026-12-13', 'focus follows into the month that was written')
  assert.equal(all('.calendar-period').length, 0)
})

test('cropper: value reads and sets the crop in the picture\'s pixels, fitted inside it, and setting it says nothing', () => {
  const { one, heard } = setup(`<div class="cropper" style="--cropper-x: .1; --cropper-y: .1; --cropper-width: .5; --cropper-height: .5">
  <img class="cropper-image" src="/a.jpg" alt="A harbor" width="800" height="600">
  <div class="cropper-box" role="application" tabindex="0" aria-label="Crop"></div>
</div>`)
  const root = one<HTMLElement>('.cropper')
  const handle = cropper(root)
  assert.deepEqual(handle.value, { x: 80, y: 60, width: 400, height: 300 })
  handle.value = { x: 200, y: 150, width: 400, height: 300 }
  assert.equal(root.style.getPropertyValue('--cropper-x'), '0.25')
  assert.equal(root.style.getPropertyValue('--cropper-y'), '0.25')
  handle.value = { x: 700, y: 0, width: 400, height: 300 }
  assert.deepEqual(handle.value, { x: 400, y: 0, width: 400, height: 300 }, 'a crop past the edge is kept inside the picture')
  handle.value = { ...handle.value }
  assert.deepEqual(heard, [])
})

test('pan-zoom: value is the zoom, null while the content is fitted, and setting it says nothing', () => {
  const { one, heard } = setup(`<div class="pan-zoom">
  <div class="pan-zoom-view" role="region" tabindex="0" aria-label="Floor plan"><div class="pan-zoom-content">The plan</div></div>
</div>`)
  const handle = panZoom(one<HTMLElement>('.pan-zoom'), { max: 3 })
  assert.equal(handle.value, null)
  handle.value = 1.5
  assert.equal(handle.value, 1.5)
  assert.equal(one<HTMLElement>('.pan-zoom-content').style.getPropertyValue('--pan-zoom'), '1.5')
  handle.value = 9
  assert.equal(handle.value, 3, 'the nearest is the limit')
  handle.value = null
  assert.equal(handle.value, null)
  assert.deepEqual(heard, [])
})

test('player: value reads the media\'s time, and setting it seeks and says nothing a control would', () => {
  const { one, heard } = setup(`<div class="player" role="group" aria-label="Episode">
  <audio class="player-media" src="/episode.m4a" controls></audio>
  <div class="player-controls">
    <span class="player-elapsed">0:00</span>
    <input type="range" class="slider player-seek" min="0" max="0" step="any" value="0" aria-label="Seek">
  </div>
</div>`)
  stub(one('.player-media'), { duration: 60 })
  const handle = player(one<HTMLElement>('.player'))
  assert.equal(handle.value, 0)
  handle.value = 42
  assert.equal(one<HTMLMediaElement>('.player-media').currentTime, 42)
  assert.equal(one<HTMLInputElement>('.player-seek').value, '42')
  assert.equal(one('.player-elapsed').textContent, '0:42')
  assert.deepEqual(heard, [])
})
