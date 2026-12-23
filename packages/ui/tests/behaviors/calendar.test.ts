import { test, mock, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { dom } from './dom.ts'
import { calendar, calendarMonth, calendarPeriods, type CalendarFormat } from '../../behaviors/calendar.js'

/**
 * The calendar's behavior writes the month into the grid and moves through it. Every test stands on
 * Wednesday 11 November 2026: the clock is mocked, since today is a state the behavior draws. The markup is
 * the contract's example, whose one week the behavior replaces. happy-dom has no real activation, so a test
 * clicks a day where a browser would turn Enter or Space on the button into that click.
 */
const markup = (attributes = '') => `<div class="calendar" ${attributes}>
  <div class="calendar-header">
    <button type="button" class="btn btn-quiet btn-square btn-sm" aria-label="Previous month"></button>
    <h3 class="calendar-title" id="calendar-title" aria-live="polite">Month</h3>
    <button type="button" class="btn btn-quiet btn-square btn-sm" aria-label="Next month"></button>
  </div>
  <div class="calendar-grid" role="grid" aria-labelledby="calendar-title">
    <div class="calendar-week" role="row">
      <span class="calendar-weekday" role="columnheader" aria-label="Monday">Mo</span>
    </div>
    <div class="calendar-week" role="row">
      <button type="button" class="calendar-day" role="gridcell" aria-selected="true">13</button>
    </div>
  </div>
</div>`

beforeEach(() => mock.timers.enable({ apis: ['Date'], now: new Date(2026, 10, 11, 9, 30) }))
afterEach(() => mock.timers.reset())

/** A calendar of one month whose title is a button: it jumps to the months and the years. */
const jumping = (attributes = '') => `<div class="calendar" ${attributes}>
  <div class="calendar-header">
    <button type="button" class="btn btn-quiet btn-square btn-sm" aria-label="Previous month"></button>
    <h3 class="calendar-title" id="calendar-title" aria-live="polite"><button type="button" class="calendar-title-button" aria-description="Choose a month or a year">Month</button></h3>
    <button type="button" class="btn btn-quiet btn-square btn-sm" aria-label="Next month"></button>
  </div>
  <div class="calendar-grid" role="grid" aria-labelledby="calendar-title"></div>
</div>`

/** Two months side by side: the first month's header holds the button before, the last one's the button after. */
const twoMonths = (attributes = '') => `<div class="calendar" ${attributes}>
  <div class="calendar-month">
    <div class="calendar-header">
      <button type="button" class="btn btn-quiet btn-square btn-sm" aria-label="Previous month"></button>
      <h3 class="calendar-title" id="first-title" aria-live="polite"></h3>
    </div>
    <div class="calendar-grid" role="grid" aria-labelledby="first-title"></div>
  </div>
  <div class="calendar-month">
    <div class="calendar-header">
      <h3 class="calendar-title" id="second-title" aria-live="polite"></h3>
      <button type="button" class="btn btn-quiet btn-square btn-sm" aria-label="Next month"></button>
    </div>
    <div class="calendar-grid" role="grid" aria-labelledby="second-title"></div>
  </div>
</div>`

function setup(options: Record<string, unknown> = {}, attributes = '', html = markup) {
  const page = dom(html(attributes))
  const root = page.one('.calendar')
  const heard: unknown[] = []
  root.addEventListener('change', (event: any) => heard.push(event.detail.value))
  const detach = calendar(root, { locale: 'en-US', weekStart: 1, ...options })
  const title = () => page.one('.calendar-title').textContent
  const days = () => page.all('.calendar-day')
  /** A day of the shown month, by its number. */
  const day = (number: number) => {
    const found = page.all('.calendar-day:not(.calendar-day-outside)').find((cell) => cell.textContent === String(number))
    if (!found) throw new Error(`No day ${number} in ${title()}`)
    return found
  }
  /** The one day in the tab order, by its name. */
  const stop = () => {
    const stops = days().filter((cell) => cell.getAttribute('tabindex') === '0')
    assert.equal(stops.length, 1, 'one day is in the tab order')
    return stops[0].getAttribute('aria-label')
  }
  const focus = () => page.document.activeElement?.getAttribute('aria-label')
  const selected = () => days().filter((cell) => cell.getAttribute('aria-selected') === 'true').map((cell) => cell.getAttribute('aria-label'))
  const [previous, next] = page.all('.calendar-header button:not(.calendar-title-button)')
  /** A cell by its value: a day of its own month, a month or a year. */
  const cell = (value: string) => page.one(`.calendar-day[value="${value}"]:not(.calendar-day-outside), .calendar-period[value="${value}"]`)
  const titles = () => page.all('.calendar-title').map((each) => each.textContent)
  /** The cells in the tab order, by their value. */
  const stops = () => page.all('.calendar-grid button[tabindex="0"]').map((each) => each.value)
  return { ...page, root, heard, detach, title, days, day, stop, focus, selected, previous, next, cell, titles, stops }
}

test('calendar: it writes the weekday names and the weeks of the month with the contract\'s classes', () => {
  const { all, title, days } = setup()
  assert.equal(title(), 'November 2026')
  const rows = all('.calendar-grid > .calendar-week')
  assert.equal(rows.length, 7, 'the weekday names and six weeks: November 2026 starts on a Sunday')
  assert.ok(rows.every((row) => row.getAttribute('role') === 'row' && row.children.length === 7))
  const weekdays = all('.calendar-weekday')
  assert.deepEqual(weekdays.map((cell) => cell.textContent), ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
  assert.deepEqual(weekdays.map((cell) => cell.getAttribute('aria-label')), ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'])
  assert.ok(weekdays.every((cell) => cell.getAttribute('role') === 'columnheader'))
  assert.equal(days().length, 42)
  assert.ok(days().every((cell) => cell.tagName === 'BUTTON' && cell.getAttribute('type') === 'button' && cell.getAttribute('role') === 'gridcell'))
  assert.deepEqual(days().slice(0, 8).map((cell) => cell.textContent), ['26', '27', '28', '29', '30', '31', '1', '2'])
  assert.deepEqual(days().map((cell) => cell.classList.contains('calendar-day-outside')), [...Array(6).fill(true), ...Array(30).fill(false), ...Array(6).fill(true)])
  assert.ok(days().every((cell) => [...cell.classList].every((name) => name === 'calendar-day' || name === 'calendar-day-outside')))
  assert.equal(days()[6].getAttribute('aria-label'), 'Sunday, November 1, 2026')
})

test('calendar: today is aria-current and Tab enters the grid at today when no day is chosen', () => {
  const { all, stop, selected } = setup()
  assert.deepEqual(all('[aria-current]').map((cell) => [cell.getAttribute('aria-current'), cell.getAttribute('aria-label')]), [['date', 'Wednesday, November 11, 2026']])
  assert.equal(stop(), 'Wednesday, November 11, 2026')
  assert.deepEqual(selected(), [])
})

test('calendar: the chosen day is aria-selected, its month is shown and Tab enters the grid at it', () => {
  const { title, stop, selected, detach, all } = setup({ value: '2027-02-14' })
  assert.equal(title(), 'February 2027')
  assert.deepEqual(selected(), ['Sunday, February 14, 2027'])
  assert.equal(stop(), 'Sunday, February 14, 2027')
  assert.equal(detach.value, '2027-02-14')
  assert.equal(all('[aria-current]').length, 0, 'today is not in February 2027')
})

test('calendar: month shows a month first, and Tab enters it at its first day when it holds neither the chosen day nor today', () => {
  const { title, stop, selected } = setup({ value: '2026-11-13', month: '2026-12' })
  assert.equal(title(), 'December 2026')
  assert.equal(stop(), 'Tuesday, December 1, 2026')
  assert.deepEqual(selected(), [])
  assert.equal(setup({ value: '2026-11-13', month: '2026-11' }).stop(), 'Friday, November 13, 2026')
  assert.equal(setup({ month: '2026-11' }).stop(), 'Wednesday, November 11, 2026')
})

test('calendar: ArrowLeft and ArrowRight move focus to the day before and the day after', () => {
  const { day, key, focus, stop } = setup()
  assert.equal(key(day(11), 'ArrowRight'), true, 'a key the behavior handles is prevented')
  assert.equal(focus(), 'Thursday, November 12, 2026')
  assert.equal(stop(), 'Thursday, November 12, 2026')
  assert.equal(key(day(12), 'ArrowLeft'), true)
  assert.equal(key(day(11), 'ArrowLeft'), true)
  assert.equal(focus(), 'Tuesday, November 10, 2026')
})

test('calendar: in right-to-left text ArrowLeft goes to the day after and ArrowRight to the day before', () => {
  const { day, key, focus } = setup({}, 'style="direction: rtl"')
  key(day(11), 'ArrowLeft')
  assert.equal(focus(), 'Thursday, November 12, 2026')
  key(day(12), 'ArrowRight')
  key(day(11), 'ArrowRight')
  assert.equal(focus(), 'Tuesday, November 10, 2026')
})

test('calendar: ArrowUp and ArrowDown move focus to the same weekday of the week before and after', () => {
  const { day, key, focus } = setup()
  assert.equal(key(day(11), 'ArrowDown'), true)
  assert.equal(focus(), 'Wednesday, November 18, 2026')
  assert.equal(key(day(18), 'ArrowUp'), true)
  assert.equal(key(day(11), 'ArrowUp'), true)
  assert.equal(focus(), 'Wednesday, November 4, 2026')
})

test('calendar: Home and End move focus to the first and the last day of the week', () => {
  const { day, key, focus } = setup()
  assert.equal(key(day(11), 'Home'), true)
  assert.equal(focus(), 'Monday, November 9, 2026')
  assert.equal(key(day(9), 'End'), true)
  assert.equal(focus(), 'Sunday, November 15, 2026')
  const sunday = setup({ weekStart: 0 })
  sunday.key(sunday.day(11), 'Home')
  assert.equal(sunday.focus(), 'Sunday, November 8, 2026')
  sunday.key(sunday.day(8), 'End')
  assert.equal(sunday.focus(), 'Saturday, November 14, 2026')
})

test('calendar: a move past the edge of the month shows the neighboring month and keeps focus on the new day', () => {
  const { day, key, focus, title, stop, days } = setup({ value: '2026-11-30' })
  key(day(30), 'ArrowRight')
  assert.equal(title(), 'December 2026')
  assert.equal(focus(), 'Tuesday, December 1, 2026')
  assert.equal(stop(), 'Tuesday, December 1, 2026')
  assert.equal(days().length, 35, 'December 2026 takes five weeks')
  key(day(1), 'ArrowUp')
  assert.equal(title(), 'November 2026')
  assert.equal(focus(), 'Tuesday, November 24, 2026')
  key(day(24), 'ArrowDown')
  key(day(1), 'Home')
  assert.equal(title(), 'November 2026', 'the week of 1 December starts on 30 November')
  assert.equal(focus(), 'Monday, November 30, 2026')
})

test('calendar: PageUp and PageDown show the month before and after and move focus to the same day in it', () => {
  const { day, key, focus, title } = setup()
  assert.equal(key(day(11), 'PageDown'), true)
  assert.equal(title(), 'December 2026')
  assert.equal(focus(), 'Friday, December 11, 2026')
  assert.equal(key(day(11), 'PageUp'), true)
  assert.equal(key(day(11), 'PageUp'), true)
  assert.equal(title(), 'October 2026')
  assert.equal(focus(), 'Sunday, October 11, 2026')
})

test('calendar: a month shorter than the day in focus takes its last day, across the turn of a year', () => {
  const { day, key, focus, title } = setup({ value: '2026-12-31' })
  key(day(31), 'PageDown')
  assert.equal(focus(), 'Sunday, January 31, 2027')
  key(day(31), 'PageDown')
  assert.equal(title(), 'February 2027')
  assert.equal(focus(), 'Sunday, February 28, 2027')
  const leap = setup({ value: '2028-01-31' })
  leap.key(leap.day(31), 'PageDown')
  assert.equal(leap.focus(), 'Tuesday, February 29, 2028')
  assert.equal(leap.all('.calendar-day:not(.calendar-day-outside)').length, 29)
})

test('calendar: Shift+PageUp and Shift+PageDown show the same month of the year before and after', () => {
  const { day, key, focus, title } = setup()
  assert.equal(key(day(11), 'PageDown', { shiftKey: true }), true)
  assert.equal(title(), 'November 2027')
  assert.equal(focus(), 'Thursday, November 11, 2027')
  assert.equal(key(day(11), 'PageUp', { shiftKey: true }), true)
  assert.equal(key(day(11), 'PageUp', { shiftKey: true }), true)
  assert.equal(title(), 'November 2025')
  assert.equal(focus(), 'Tuesday, November 11, 2025')
  const leap = setup({ value: '2028-02-29' })
  leap.key(leap.day(29), 'PageDown', { shiftKey: true })
  assert.equal(leap.focus(), 'Wednesday, February 28, 2029')
})

test('calendar: Enter and Space are left to the button, whose click chooses the day', () => {
  const { day, key, click, heard, selected, stop, detach } = setup()
  assert.equal(detach.value, null)
  assert.equal(key(day(13), 'Enter'), false, 'the button turns Enter into a click')
  assert.equal(key(day(13), ' '), false, 'the button turns Space into a click')
  click(day(13))
  assert.deepEqual(selected(), ['Friday, November 13, 2026'])
  assert.equal(stop(), 'Friday, November 13, 2026')
  assert.deepEqual(heard, ['2026-11-13'])
  assert.equal(detach.value, '2026-11-13')
  click(day(20))
  assert.deepEqual(selected(), ['Friday, November 20, 2026'])
  assert.deepEqual(heard, ['2026-11-13', '2026-11-20'])
})

test('calendar: the change event bubbles from the root', () => {
  const { day, click, root, document } = setup()
  const targets: unknown[] = []
  document.addEventListener('change', (event: any) => targets.push(event.target))
  click(day(13))
  assert.deepEqual(targets, [root])
})

test('calendar: choosing says input and then change, each with the value; the first end of a range says input alone', () => {
  const said = (options: Record<string, unknown> = {}) => {
    const page = setup(options)
    const events: unknown[] = []
    for (const type of ['input', 'change']) page.root.addEventListener(type, (event: any) => events.push([type, event.detail.value]))
    return { ...page, events }
  }
  const one = said()
  one.click(one.day(13))
  assert.deepEqual(one.events, [['input', '2026-11-13'], ['change', '2026-11-13']])

  const range = said({ range: true })
  range.click(range.day(18))
  assert.deepEqual(range.events, [['input', ['2026-11-18', null]]], 'the value moved and is not complete')
  range.click(range.day(12))
  assert.deepEqual(range.events.slice(1), [['input', ['2026-11-12', '2026-11-18']], ['change', ['2026-11-12', '2026-11-18']]])

  const several = said({ multiple: true })
  several.click(several.day(20))
  assert.deepEqual(several.events, [['input', ['2026-11-20']], ['change', ['2026-11-20']]])
})

test('calendar: a key the grid has no use for is left alone', () => {
  const { day, key, focus, previous } = setup()
  day(11).focus()
  for (const name of ['Tab', 'Escape', 'a']) assert.equal(key(day(11), name), false)
  assert.equal(key(day(11), 'ArrowRight', { ctrlKey: true }), false)
  assert.equal(key(day(11), 'ArrowRight', { shiftKey: true }), false)
  assert.equal(key(day(11), 'Home', { metaKey: true }), false)
  assert.equal(key(previous, 'ArrowRight'), false, 'the keys belong to the days')
  assert.equal(focus(), 'Wednesday, November 11, 2026')
})

test('calendar: choosing a day of a neighboring month shows that month and keeps focus on the day', () => {
  const { days, click, title, heard, focus, selected } = setup()
  const outside = days()[5]
  assert.equal(outside.getAttribute('aria-label'), 'Saturday, October 31, 2026')
  outside.focus()
  assert.equal(title(), 'November 2026', 'focus alone does not turn the month under the pointer')
  click(outside)
  assert.equal(title(), 'October 2026')
  assert.deepEqual(heard, ['2026-10-31'])
  assert.deepEqual(selected(), ['Saturday, October 31, 2026'])
  assert.equal(focus(), 'Saturday, October 31, 2026')
})

test('calendar: a day that takes focus becomes the day in the tab order', () => {
  const { day, stop } = setup()
  day(20).focus()
  assert.equal(stop(), 'Friday, November 20, 2026')
})

test('calendar: the first and the last button of the header show the month before and after', () => {
  const { click, previous, next, title, stop, document } = setup()
  next.focus()
  click(next)
  assert.equal(title(), 'December 2026')
  assert.equal(stop(), 'Friday, December 11, 2026')
  assert.equal(document.activeElement, next, 'focus stays on the button')
  click(previous)
  click(previous)
  assert.equal(title(), 'October 2026')
  assert.equal(stop(), 'Sunday, October 11, 2026')
})

test('calendar: a range takes two days and marks its ends and the days between', () => {
  const { day, click, heard, selected, detach, all } = setup({ range: true })
  const classes = (name: string) => all(`.${name}`).map((cell) => cell.textContent)
  click(day(18))
  assert.deepEqual(heard, [], 'a range is not chosen until it has both ends')
  assert.deepEqual(detach.value, ['2026-11-18', null])
  assert.deepEqual(selected(), ['Wednesday, November 18, 2026'])
  assert.deepEqual([classes('calendar-day-range-start'), classes('calendar-day-range-end'), classes('calendar-day-range')], [['18'], ['18'], []], 'one day is a range of one day')
  click(day(12))
  assert.deepEqual(heard, [['2026-11-12', '2026-11-18']], 'the earlier day is the start, whichever was chosen first')
  assert.deepEqual(detach.value, ['2026-11-12', '2026-11-18'])
  assert.equal(selected().length, 7)
  assert.deepEqual(classes('calendar-day-range-start'), ['12'])
  assert.deepEqual(classes('calendar-day-range-end'), ['18'])
  assert.deepEqual(classes('calendar-day-range'), ['13', '14', '15', '16', '17'])
  click(day(25))
  assert.deepEqual(detach.value, ['2026-11-25', null], 'a third day starts a new range')
  assert.deepEqual(selected(), ['Wednesday, November 25, 2026'])
  assert.deepEqual(classes('calendar-day-range'), [])
  click(day(25))
  assert.deepEqual(heard[1], ['2026-11-25', '2026-11-25'])
  assert.deepEqual([classes('calendar-day-range-start'), classes('calendar-day-range-end')], [['25'], ['25']])
})

test('calendar: a range given as a value is drawn across the months it spans', () => {
  const { selected, title, key, day, all, detach, stop } = setup({ range: true, value: ['2026-12-03', '2026-11-27'] })
  assert.deepEqual(detach.value, ['2026-11-27', '2026-12-03'])
  assert.equal(title(), 'November 2026')
  assert.equal(stop(), 'Friday, November 27, 2026')
  assert.equal(selected().length, 7, '27 November to 3 December, the days of December shown to complete the week')
  assert.deepEqual(all('.calendar-day-range-end').map((cell) => cell.getAttribute('aria-label')), ['Thursday, December 3, 2026'])
  key(day(27), 'PageDown')
  assert.equal(title(), 'December 2026')
  assert.deepEqual(all('.calendar-day-range').map((cell) => cell.textContent), ['30', '1', '2'], 'the grid of December starts on 30 November')
  assert.deepEqual(all('.calendar-day-range-start').map((cell) => cell.textContent), [])
})

test('calendar: days before min and after max are disabled and the keys stop at them', () => {
  const { day, key, focus, days, click, heard, title, previous, next } = setup({ min: '2026-11-09', max: '2026-12-02' })
  assert.deepEqual(days().filter((cell) => !cell.disabled).map((cell) => cell.textContent), [...Array.from({ length: 22 }, (_, index) => String(index + 9)), '1', '2'])
  key(day(11), 'ArrowUp')
  assert.equal(focus(), 'Monday, November 9, 2026', 'a move past min lands on min')
  assert.equal(key(day(9), 'ArrowLeft'), true)
  assert.equal(focus(), 'Monday, November 9, 2026')
  key(day(9), 'PageUp')
  assert.equal(title(), 'November 2026')
  key(day(9), 'PageDown', { shiftKey: true })
  assert.equal(focus(), 'Wednesday, December 2, 2026', 'a move past max lands on max')
  click(day(3))
  assert.deepEqual(heard, [], 'a disabled day cannot be chosen')
  assert.equal(next.disabled, true, 'no day of January can be chosen')
  assert.equal(previous.disabled, false)
  click(previous)
  assert.equal(title(), 'November 2026')
  assert.equal(previous.disabled, true, 'no day of October can be chosen')
  assert.equal(next.disabled, false)
})

test('calendar: focus on a month button that reaches its limit moves to the grid', () => {
  const { click, next, focus, title } = setup({ max: '2026-12-20' })
  next.focus()
  click(next)
  assert.equal(title(), 'December 2026')
  assert.equal(next.disabled, true)
  assert.equal(focus(), 'Friday, December 11, 2026')
})

test('calendar: the keys pass over the days that disabled() refuses', () => {
  const weekend = (date: Date) => date.getDay() === 0 || date.getDay() === 6
  const { day, key, focus, click, heard } = setup({ value: '2026-11-13', disabled: weekend })
  assert.equal(day(14).disabled, true)
  assert.equal(day(16).disabled, false)
  key(day(13), 'ArrowRight')
  assert.equal(focus(), 'Monday, November 16, 2026')
  key(day(16), 'ArrowLeft')
  assert.equal(focus(), 'Friday, November 13, 2026')
  key(day(13), 'End')
  assert.equal(focus(), 'Friday, November 13, 2026', 'the last day of the week that can be chosen')
  key(day(13), 'PageUp')
  assert.equal(focus(), 'Tuesday, October 13, 2026')
  key(day(13), 'PageDown')
  key(day(13), 'PageDown')
  assert.equal(focus(), 'Monday, December 14, 2026', '13 December is a Sunday')
  click(day(19))
  assert.deepEqual(heard, [])
})

test('calendar: a page turns to the month beside, whatever day of it can be chosen', () => {
  const weekend = (date: Date) => date.getDay() === 0 || date.getDay() === 6
  const later = setup({ value: '2026-01-30', disabled: weekend })
  later.key(later.day(30), 'PageDown')
  assert.equal(later.focus(), 'Friday, February 27, 2026', '28 February is a Saturday, and March is not the month after')
  const earlier = setup({ value: '2026-04-01', disabled: weekend })
  earlier.key(earlier.day(1), 'PageUp')
  assert.equal(earlier.focus(), 'Monday, March 2, 2026', '1 March is a Sunday, and February is not the month before')
  const last = setup({ value: '2026-11-30', max: '2026-12-27', disabled: weekend })
  last.key(last.day(30), 'PageDown')
  assert.equal(last.focus(), 'Friday, December 25, 2026', 'max is a Sunday, and the days before it can be chosen')
})

test('calendar: Home and End go to the ends of the row a renderer drew, from whatever day its weeks start', () => {
  const page = dom(markup())
  const root = page.one('.calendar')
  const grid = page.one('.calendar-grid')
  const draw = (month: string) => {
    grid.innerHTML = calendarMonth(month, { weekStart: 0, locale: 'en-US' }).weeks.map((week) => `<div class="calendar-week" role="row">${week.map((day) =>
      `<button type="button" class="calendar-day${day.outside ? ' calendar-day-outside' : ''}" role="gridcell" value="${day.date}">${day.text}</button>`).join('')}</div>`).join('')
  }
  draw('2026-11')
  const detach = calendar(root, { locale: 'en-US', weekStart: 1, draw })
  const day = (value: string) => page.one<HTMLButtonElement>(`.calendar-day[value="${value}"]`)
  const at = () => (page.document.activeElement as unknown as HTMLButtonElement).value
  page.key(day('2026-11-11'), 'Home')
  assert.equal(at(), '2026-11-08', 'the Sunday its row begins with')
  page.key(day('2026-11-08'), 'End')
  assert.equal(at(), '2026-11-14')
  detach()
})

test('calendar: in a shadow root a month button that reaches its limit hands its focus to the grid', () => {
  const page = dom('<div id="host"></div>')
  const shadow = page.one('#host').attachShadow({ mode: 'open' })
  shadow.innerHTML = markup()
  const root = shadow.querySelector('.calendar') as unknown as HTMLElement
  calendar(root, { locale: 'en-US', max: '2026-12-20' })
  const next = root.querySelector<HTMLButtonElement>('[aria-label="Next month"]')!
  next.focus()
  next.click()
  assert.equal(next.disabled, true)
  assert.equal((shadow.activeElement as unknown as HTMLButtonElement)?.value, '2026-12-11')
})

test('calendar: the keys do not move when no day in their direction can be chosen', () => {
  const { day, key, focus } = setup({ disabled: (date: Date) => date > new Date(2026, 10, 11, 23) })
  assert.equal(key(day(11), 'ArrowRight'), true)
  assert.equal(key(day(11), 'ArrowDown'), true)
  assert.equal(key(day(11), 'PageDown'), true)
  assert.equal(focus(), null, 'focus was never moved')
  key(day(11), 'ArrowLeft')
  assert.equal(focus(), 'Tuesday, November 10, 2026')
})

test('calendar: a day in the tab order is one that can be chosen', () => {
  assert.equal(setup({ min: '2026-11-20' }).stop(), 'Friday, November 20, 2026')
  assert.equal(setup({ max: '2026-10-20' }).title(), 'October 2026')
  assert.equal(setup({ max: '2026-10-20' }).stop(), 'Tuesday, October 20, 2026')
  assert.equal(setup({ disabled: (date: Date) => date.getDate() === 11 }).stop(), 'Thursday, November 12, 2026')
  assert.equal(setup({ month: '2026-12', disabled: (date: Date) => date.getDate() < 5 }).stop(), 'Saturday, December 5, 2026')
})

test('calendar: weekStart sets the first column, and the locale sets it when the option is absent', () => {
  const sunday = setup({ weekStart: 0 })
  assert.deepEqual(sunday.all('.calendar-weekday').map((cell) => cell.textContent), ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])
  assert.equal(sunday.days().length, 35, 'a week that starts on Sunday holds 1 November in its first column')
  assert.equal(sunday.days()[0].textContent, '1')
  assert.equal(setup({ weekStart: undefined, locale: 'en-US' }).all('.calendar-weekday')[0].textContent, 'Sun')
  assert.equal(setup({ weekStart: undefined, locale: 'en-GB' }).all('.calendar-weekday')[0].textContent, 'Mon')
  assert.equal(setup({ weekStart: 6 }).all('.calendar-weekday')[0].textContent, 'Sat')
})

test('calendar: the names follow the locale, which is the lang of the page when the option is absent', () => {
  const french = setup({ locale: 'fr' })
  assert.equal(french.title(), 'novembre 2026')
  assert.equal(french.all('.calendar-weekday')[0].getAttribute('aria-label'), 'lundi')
  assert.equal(french.day(13).getAttribute('aria-label'), 'vendredi 13 novembre 2026')
  const german = setup({ locale: undefined, weekStart: undefined }, 'lang="de"')
  assert.equal(german.title(), 'November 2026')
  assert.deepEqual(german.all('.calendar-weekday').map((cell) => cell.textContent), ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'])
  assert.equal(setup({ locale: undefined }, 'lang="not a language"').all('.calendar-weekday').length, 7, 'a lang that is no language falls back to the browser\'s')
})

/** A product that writes "2026 年 11 月" and "11 月 27 日（週五）" where the locale writes "2026年11月" and "2026年11月27日 星期五". */
const weekdays = ['日', '一', '二', '三', '四', '五', '六']
const product: CalendarFormat = {
  title: (date) => `${date.getFullYear()} 年 ${date.getMonth() + 1} 月`,
  weekday: (date) => weekdays[date.getDay()],
  weekdayName: (date) => `週${weekdays[date.getDay()]}`,
  day: (date) => `${date.getMonth() + 1} 月 ${date.getDate()} 日（週${weekdays[date.getDay()]}）`,
  month: (date) => `${date.getMonth() + 1} 月`,
  year: (date) => `${date.getFullYear()} 年`,
}

test('calendar: format writes the title, the weekday names and a day\'s name in place of the locale\'s', () => {
  const { title, all, day, click, next, stop } = setup({ locale: 'zh-TW', format: product })
  assert.equal(title(), '2026 年 11 月')
  assert.deepEqual(all('.calendar-weekday').map((cell) => cell.textContent), ['一', '二', '三', '四', '五', '六', '日'])
  assert.deepEqual(all('.calendar-weekday').map((cell) => cell.getAttribute('aria-label')), ['週一', '週二', '週三', '週四', '週五', '週六', '週日'])
  assert.equal(day(27).getAttribute('aria-label'), '11 月 27 日（週五）')
  assert.equal(day(27).textContent, '27', 'the number shown stays the locale\'s')
  assert.equal(stop(), '11 月 11 日（週三）', 'the day in the tab order is named the same way')
  click(next)
  assert.equal(title(), '2026 年 12 月', 'a month the buttons turn to is written the same way')
  assert.equal(day(1).getAttribute('aria-label'), '12 月 1 日（週二）')
})

test('calendar: a word format leaves out stays the locale\'s, and the default is the locale\'s own', () => {
  const some = setup({ locale: 'zh-TW', format: { title: product.title } })
  assert.equal(some.title(), '2026 年 11 月')
  assert.equal(some.day(27).getAttribute('aria-label'), '2026年11月27日 星期五')
  assert.deepEqual(some.all('.calendar-weekday').map((cell) => [cell.textContent, cell.getAttribute('aria-label')])[0], ['週一', '星期一'])
  const none = setup({ locale: 'zh-TW' })
  assert.equal(none.title(), '2026年11月')
  assert.equal(none.day(27).getAttribute('aria-label'), '2026年11月27日 星期五')
  assert.equal(setup({ format: {} }).title(), 'November 2026')
})

test('calendar: format writes the months and the years the title jumps to', () => {
  const { click, one, all, title } = setup({ value: '2026-11-13', locale: 'zh-TW', format: product }, '', jumping)
  const jump = one<HTMLButtonElement>('.calendar-title-button')
  click(jump)
  assert.equal(title(), '2026 年')
  const months = all<HTMLButtonElement>('.calendar-period')
  assert.deepEqual(months.slice(0, 3).map((cell) => cell.textContent), ['1 月', '2 月', '3 月'])
  assert.deepEqual([months[10].value, months[10].getAttribute('aria-label')], ['2026-11', '2026 年 11 月'], 'a month\'s full name is the title\'s')
  click(jump)
  assert.equal(title(), '2020 年 – 2029 年', 'a decade is its first and its last year')
  assert.deepEqual(all<HTMLButtonElement>('.calendar-period').slice(0, 2).map((cell) => [cell.textContent, cell.getAttribute('aria-label')]), [['2019 年', '2019 年'], ['2020 年', '2020 年']])
  click(all<HTMLButtonElement>('.calendar-period')[7])
  click(all<HTMLButtonElement>('.calendar-period')[10])
  assert.equal(title(), '2026 年 11 月', 'back in the days the title is the month\'s again')
})

test('calendarMonth and calendarPeriods: format writes the data a renderer draws from, and cannot move a day', () => {
  const month = calendarMonth('2026-11', { locale: 'zh-TW', weekStart: 1, format: product })
  assert.equal(month.title, '2026 年 11 月')
  assert.deepEqual(month.weekdays[4], { name: '週五', short: '五' })
  assert.deepEqual(month.weeks.flat().find((day) => day.date === '2026-11-27'), { date: '2026-11-27', text: '27', label: '11 月 27 日（週五）', outside: false, selected: false, tab: false, range: '' })
  assert.equal(calendarMonth('2026-11', { locale: 'zh-TW', format: product, offset: 2 }).title, '2027 年 1 月', 'the months after it are written the same way')
  assert.equal(calendarMonth('2026-11', { locale: 'en-US' }).title, 'November 2026')
  const months = calendarPeriods('2026-11', { locale: 'zh-TW', format: product })
  assert.equal(months.title, '2026 年')
  assert.deepEqual(months.rows[3][1], { value: '2026-11', text: '11 月', label: '2026 年 11 月', outside: false })
  const years = calendarPeriods('2026-11', { view: 'years', locale: 'zh-TW', format: product })
  assert.equal(years.title, '2020 年 – 2029 年')
  assert.deepEqual(years.rows[0][0], { value: '2019', text: '2019 年', label: '2019 年', outside: true })
  // A formatter is handed a day of its own: one that changes it, or returns no string, changes no other word.
  const careless = calendarMonth('2026-11', { locale: 'en-US', weekStart: 1, format: { title: (date) => { date.setFullYear(1999); return 'Now' }, weekday: (date) => date.getDay() as unknown as string } })
  assert.equal(careless.title, 'Now')
  assert.equal(careless.month, '2026-11')
  assert.deepEqual(careless.weekdays.map((weekday) => weekday.short), ['1', '2', '3', '4', '5', '6', '0'])
  assert.equal(careless.weeks[0][6].label, 'Sunday, November 1, 2026')
})

test('calendar: a value that is no date is ignored', () => {
  assert.equal(setup({ value: '2026-02-30' }).detach.value, null)
  assert.equal(setup({ value: '13 November' }).detach.value, null)
  assert.equal(setup({ value: '2026-11' }).title(), 'November 2026')
  assert.deepEqual(setup({ range: true, value: ['2026-11-13', 'soon'] }).detach.value, ['2026-11-13', null])
})

test('calendar: every day of a month is written once where clocks change, at night or at midnight', () => {
  const zone = process.env.TZ
  try {
    for (const [name, month, length] of [['America/New_York', '2026-03', 31], ['America/New_York', '2026-11', 30], ['Asia/Beirut', '2026-03', 31], ['Europe/London', '2026-10', 31], ['America/Santiago', '2026-09', 30]] as const) {
      process.env.TZ = name
      const { all, day, key, focus, title } = setup({ month, value: `${month}-01` })
      assert.deepEqual(all('.calendar-day:not(.calendar-day-outside)').map((cell) => cell.textContent), Array.from({ length }, (_, index) => String(index + 1)), `${name} ${month}`)
      const last = new Set<string>()
      for (let number = 1; number < length; number++) {
        key(day(number), 'ArrowRight')
        last.add(focus())
      }
      assert.equal(last.size, length - 1, `${name} ${month}: each ArrowRight lands on a new day`)
      key(day(length), 'ArrowRight')
      assert.notEqual(title(), setup({ month }).title(), 'and the last one on the month after')
    }
  } finally {
    if (zone === undefined) delete process.env.TZ
    else process.env.TZ = zone
  }
})

test('calendar: detach removes the listeners and enables the month buttons, and leaves the month it drew', () => {
  const { detach, day, key, click, heard, next, previous, title, days } = setup({ min: '2026-11-01' })
  assert.equal(previous.disabled, true)
  detach()
  assert.equal(previous.disabled, false)
  assert.equal(key(day(11), 'ArrowRight'), false)
  click(day(13))
  click(next)
  assert.deepEqual(heard, [])
  assert.equal(title(), 'November 2026')
  assert.equal(days().length, 42)
})

test('calendar: attaching twice detaches the first', () => {
  const { root, day, click, heard, title, days } = setup()
  const second = calendar(root, { locale: 'en-US', weekStart: 1, value: '2026-12-24' })
  assert.equal(title(), 'December 2026')
  assert.equal(days().length, 35)
  click(day(25))
  assert.deepEqual(heard, ['2026-12-25'], 'one behavior answers')
  assert.equal(second.value, '2026-12-25')
})

test('calendar: a root without a grid is left alone', () => {
  const { one } = dom('<div class="calendar"></div>')
  const detach = calendar(one('.calendar'), { value: '2026-11-13' })
  assert.equal(detach.value, '2026-11-13')
  detach()
})

test('calendar: multiple turns days on and off, and its value is every chosen day, sorted', () => {
  const { day, key, click, heard, selected, detach, one, stop, errors } = setup({ multiple: true })
  assert.deepEqual(detach.value, [], 'nothing is chosen: an empty list')
  assert.equal(one('.calendar-grid').getAttribute('aria-multiselectable'), 'true')
  assert.equal(key(day(20), 'Enter'), false, 'the button turns Enter into a click')
  assert.equal(key(day(20), ' '), false, 'the button turns Space into a click')
  click(day(20))
  click(day(13))
  click(day(27))
  assert.deepEqual(detach.value, ['2026-11-13', '2026-11-20', '2026-11-27'])
  assert.deepEqual(selected(), ['Friday, November 13, 2026', 'Friday, November 20, 2026', 'Friday, November 27, 2026'])
  assert.deepEqual(heard, [['2026-11-20'], ['2026-11-13', '2026-11-20'], ['2026-11-13', '2026-11-20', '2026-11-27']], 'each click says the whole value')
  click(day(20))
  assert.deepEqual(detach.value, ['2026-11-13', '2026-11-27'], 'a chosen day clicked again is turned off')
  assert.deepEqual(heard[3], ['2026-11-13', '2026-11-27'])
  assert.equal(stop(), 'Friday, November 20, 2026', 'the day turned off keeps focus')
  assert.equal(day(20).getAttribute('aria-selected'), null)
  click(day(13))
  click(day(27))
  assert.deepEqual(heard.at(-1), [], 'the last day turned off leaves an empty list')
  assert.deepEqual(errors, [])
})

test('calendar: multiple enters the grid at the first chosen day, and min, max and disabled still hold', () => {
  const weekend = (date: Date) => date.getDay() === 0 || date.getDay() === 6
  const { stop, title, click, day, heard, detach, selected } = setup({ multiple: true, value: ['2026-12-01', '2026-11-30', 'soon', '2026-11-30'], min: '2026-11-05', max: '2026-12-20', disabled: weekend })
  assert.deepEqual(detach.value, ['2026-11-30', '2026-12-01'], 'each day once, sorted, and what is no day left out')
  assert.equal(title(), 'November 2026', 'the month of the first chosen day')
  assert.equal(stop(), 'Monday, November 30, 2026')
  assert.deepEqual(selected(), ['Monday, November 30, 2026', 'Tuesday, December 1, 2026'], 'a day of the next month shown to complete the week is chosen too')
  click(day(4))
  click(day(7))
  assert.deepEqual(heard, [], 'a day before min and a day disabled() refuses cannot be chosen')
  detach.value = ['2026-12-18', '2026-12-15']
  assert.equal(title(), 'December 2026', 'a value set from outside shows the month of its first day')
  assert.deepEqual(selected(), ['Tuesday, December 15, 2026', 'Friday, December 18, 2026'])
  detach.value = null
  assert.deepEqual(detach.value, [])
  assert.deepEqual(selected(), [])
  assert.deepEqual(heard, [])
})

test('calendar: range wins over multiple', () => {
  const { day, click, heard } = setup({ range: true, multiple: true })
  click(day(12))
  click(day(14))
  assert.deepEqual(heard, [['2026-11-12', '2026-11-14']])
})

test('calendar: the title button shows the months of the year, and again the years of the decade', () => {
  const { click, one, all, title, previous, next, stops, document, heard, errors } = setup({ value: '2026-11-13' }, '', jumping)
  const jump = one<HTMLButtonElement>('.calendar-title-button')
  const values = (selector: string) => all<HTMLButtonElement>(selector).map((cell) => cell.value)
  const names = () => [previous, next].map((button) => button.getAttribute('aria-label'))
  assert.equal(title(), 'November 2026', 'the title is written into its button')
  assert.equal(jump.getAttribute('aria-description'), 'Choose a month or a year', 'the button keeps what the markup gave it')
  jump.focus()
  click(jump)
  assert.equal(title(), '2026')
  const months = all<HTMLButtonElement>('.calendar-period')
  assert.equal(months.length, 12)
  assert.equal(all('.calendar-day, .calendar-weekday').length, 0)
  assert.deepEqual(all('.calendar-grid .calendar-week').map((row) => [row.getAttribute('role'), row.children.length]), Array(4).fill(['row', 3]), 'four rows of three')
  assert.deepEqual(months.map((cell) => cell.textContent), ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'])
  assert.ok(months.every((cell) => cell.getAttribute('type') === 'button' && cell.getAttribute('role') === 'gridcell'))
  assert.deepEqual([months[0].value, months[0].getAttribute('aria-label')], ['2026-01', 'January 2026'])
  assert.deepEqual(stops(), ['2026-11'])
  assert.deepEqual(values('.calendar-period[aria-selected="true"]'), ['2026-11'], 'the month that holds the chosen day')
  assert.deepEqual(values('.calendar-period[aria-current="date"]'), ['2026-11'], 'the month of today')
  assert.deepEqual(names(), ['Previous year', 'Next year'])
  assert.equal(document.activeElement, jump, 'focus stays on the title')

  click(jump)
  assert.match(title()!, /^2020\s–\s2029$/u)
  assert.deepEqual(values('.calendar-period'), Array.from({ length: 12 }, (_, index) => String(2019 + index)))
  assert.deepEqual(values('.calendar-period-outside'), ['2019', '2030'], 'the year before and the year after the decade')
  assert.deepEqual(stops(), ['2026'])
  assert.deepEqual(values('.calendar-period[aria-selected="true"]'), ['2026'])
  assert.deepEqual(values('.calendar-period[aria-current="date"]'), ['2026'])
  assert.deepEqual(names(), ['Previous decade', 'Next decade'])
  assert.equal(jump.disabled, true, 'the decade is as far as the title goes')
  assert.equal((document.activeElement as HTMLButtonElement | null)?.value, '2026', 'focus on the title moves into the grid')
  click(jump)
  assert.match(title()!, /^2020\s–\s2029$/u)
  assert.deepEqual(heard, [], 'a jump chooses nothing')
  assert.deepEqual(errors, [])
})

test('calendar: in the months the arrow keys move by a month and by a row, Home and End to the ends of the row, PageUp and PageDown by a year', () => {
  const { click, one, key, cell, title, document, stops } = setup({ value: '2026-11-13' }, '', jumping)
  const at = () => (document.activeElement as HTMLButtonElement | null)?.value
  click(one('.calendar-title-button'))
  assert.equal(key(cell('2026-11'), 'ArrowRight'), true)
  assert.equal(at(), '2026-12')
  assert.deepEqual(stops(), ['2026-12'])
  key(cell('2026-12'), 'ArrowRight')
  assert.equal(title(), '2027', 'a move past December shows the next year')
  assert.equal(at(), '2027-01')
  key(cell('2027-01'), 'ArrowLeft')
  assert.equal(at(), '2026-12')
  assert.equal(key(cell('2026-12'), 'ArrowUp'), true)
  assert.equal(at(), '2026-09')
  assert.equal(key(cell('2026-09'), 'ArrowDown'), true)
  assert.equal(at(), '2026-12')
  assert.equal(key(cell('2026-12'), 'Home'), true)
  assert.equal(at(), '2026-10')
  assert.equal(key(cell('2026-10'), 'End'), true)
  assert.equal(at(), '2026-12')
  assert.equal(key(cell('2026-12'), 'PageUp'), true)
  assert.deepEqual([title(), at()], ['2025', '2025-12'])
  assert.equal(key(cell('2025-12'), 'PageDown'), true)
  assert.deepEqual([title(), at()], ['2026', '2026-12'])
  for (const name of ['Tab', 'a']) assert.equal(key(cell('2026-12'), name), false)
  assert.equal(key(cell('2026-12'), 'ArrowRight', { shiftKey: true }), false)

  const rtl = setup({ value: '2026-11-13' }, 'style="direction: rtl"', jumping)
  rtl.click(rtl.one('.calendar-title-button'))
  rtl.key(rtl.cell('2026-11'), 'ArrowLeft')
  assert.equal((rtl.document.activeElement as HTMLButtonElement | null)?.value, '2026-12', 'from right to left ArrowLeft goes on')
})

test('calendar: in the years the arrow keys move by a year and by a row, Home and End to the ends of the row, PageUp and PageDown by a decade', () => {
  const { click, one, key, cell, title, document } = setup({ value: '2026-11-13' }, '', jumping)
  const at = () => (document.activeElement as HTMLButtonElement | null)?.value
  click(one('.calendar-title-button'))
  click(one('.calendar-title-button'))
  key(cell('2026'), 'ArrowRight')
  assert.equal(at(), '2027')
  key(cell('2027'), 'Home')
  assert.equal(at(), '2025', 'the row of 2025, 2026 and 2027')
  key(cell('2025'), 'End')
  assert.equal(at(), '2027')
  key(cell('2027'), 'ArrowDown')
  assert.match(title()!, /^2030\s–\s2039$/u, 'a move onto a year past the decade shows its decade')
  assert.equal(at(), '2030')
  key(cell('2030'), 'ArrowUp')
  assert.equal(at(), '2027')
  key(cell('2027'), 'PageUp')
  assert.match(title()!, /^2010\s–\s2019$/u)
  assert.equal(at(), '2017')
  key(cell('2017'), 'PageDown')
  assert.equal(at(), '2027')
  key(cell('2027'), 'ArrowLeft')
  key(cell('2026'), 'ArrowLeft')
  assert.equal(at(), '2025')
})

test('calendar: choosing a year shows its months and choosing a month its days, with focus on the same day', () => {
  const { click, one, cell, title, focus, heard, detach, previous, next, selected } = setup({ value: '2026-01-31' }, '', jumping)
  const jump = one<HTMLButtonElement>('.calendar-title-button')
  click(jump)
  click(jump)
  cell('2028').focus()
  click(cell('2028'))
  assert.equal(title(), '2028')
  assert.equal(focus(), 'January 2028', 'focus is on the month of the day it had')
  assert.equal(jump.disabled, false)
  click(cell('2028-02'))
  assert.equal(title(), 'February 2028')
  assert.equal(focus(), 'Tuesday, February 29, 2028', 'the 31st in a shorter month is its last day')
  assert.deepEqual([previous, next].map((button) => button.getAttribute('aria-label')), ['Previous month', 'Next month'], 'the month buttons have their names back')
  assert.deepEqual(heard, [])
  assert.equal(detach.value, '2026-01-31')
  assert.deepEqual(selected(), [])
})

test('calendar: Escape goes back from the months or the years to the day that was focused', () => {
  const { click, one, key, cell, title, focus, document, next } = setup({ value: '2026-11-13' }, '', jumping)
  const jump = one<HTMLButtonElement>('.calendar-title-button')
  click(jump)
  cell('2026-11').focus()
  key(cell('2026-11'), 'ArrowRight')
  click(next)
  assert.equal(title(), '2027', 'the month buttons turn a year')
  cell('2027-12').focus()
  assert.equal(key(cell('2027-12'), 'Escape'), true)
  assert.equal(title(), 'November 2026', 'Escape leaves the months as they were found')
  assert.equal(focus(), 'Friday, November 13, 2026')
  assert.equal(key(cell('2026-11-13'), 'Escape'), false, 'in the days Escape is left to what holds the calendar')

  click(jump)
  click(jump)
  key(cell('2026'), 'Escape')
  assert.equal(title(), 'November 2026')
  click(jump)
  jump.focus()
  assert.equal(key(jump, 'Escape'), true, 'Escape on the title goes back too')
  assert.equal(title(), 'November 2026')
  assert.equal(document.activeElement, jump, 'and focus stays on it')
})

test('calendar: in the months and the years what has no day between min and max is disabled, and the keys and buttons stop there', () => {
  const { click, one, all, key, cell, title, document, previous, next, focus } = setup({ value: '2026-11-13', min: '2026-03-15', max: '2027-02-10' }, '', jumping)
  const jump = one<HTMLButtonElement>('.calendar-title-button')
  const at = () => (document.activeElement as HTMLButtonElement | null)?.value
  const disabled = () => all<HTMLButtonElement>('.calendar-period').filter((cell) => cell.disabled).map((cell) => cell.value)
  click(jump)
  assert.deepEqual(disabled(), ['2026-01', '2026-02'])
  assert.deepEqual([previous.disabled, next.disabled], [true, false], 'no day of 2025 can be chosen')
  key(cell('2026-11'), 'ArrowDown')
  assert.equal(title(), '2027')
  assert.equal(at(), '2027-02')
  assert.deepEqual(disabled(), ['2027-03', '2027-04', '2027-05', '2027-06', '2027-07', '2027-08', '2027-09', '2027-10', '2027-11', '2027-12'])
  assert.deepEqual([previous.disabled, next.disabled], [false, true])
  key(cell('2027-02'), 'ArrowRight')
  assert.equal(at(), '2027-02', 'a move past max stops at its month')
  key(cell('2027-02'), 'PageUp')
  assert.equal(at(), '2026-03', 'a move past min lands on its month')
  click(cell('2026-03'))
  assert.equal(focus(), 'Sunday, March 15, 2026', 'its days open at min')
  click(jump)
  click(jump)
  assert.deepEqual(all<HTMLButtonElement>('.calendar-period').filter((cell) => !cell.disabled).map((cell) => cell.value), ['2026', '2027'])
  assert.deepEqual([previous.disabled, next.disabled], [true, true])
})

test('calendar: a month or a year that takes focus becomes the cell in the tab order; one past the decade does not', () => {
  const { click, one, cell, stops } = setup({ value: '2026-11-13' }, '', jumping)
  click(one('.calendar-title-button'))
  cell('2026-04').focus()
  assert.deepEqual(stops(), ['2026-04'])
  click(one('.calendar-title-button'))
  cell('2030').focus()
  assert.deepEqual(stops(), ['2026'])
  cell('2024').focus()
  assert.deepEqual(stops(), ['2024'])
})

test('calendar: labels name the month buttons in the months and the years; a value set from outside goes back to the days', () => {
  const { click, one, previous, next, detach, title, all } = setup({ value: '2026-11-13', labels: { previousYear: 'Année précédente', nextDecade: 'Décennie suivante' } }, '', jumping)
  const jump = one<HTMLButtonElement>('.calendar-title-button')
  click(jump)
  assert.deepEqual([previous, next].map((button) => button.getAttribute('aria-label')), ['Année précédente', 'Next year'])
  click(jump)
  assert.deepEqual([previous, next].map((button) => button.getAttribute('aria-label')), ['Previous decade', 'Décennie suivante'])
  detach.value = '2027-03-03'
  assert.equal(title(), 'March 2027')
  assert.equal(all('.calendar-period').length, 0)
  assert.equal(jump.disabled, false)
  assert.equal(previous.getAttribute('aria-label'), 'Previous month')
})

test('calendar: detach in the years gives the buttons back their names and enables them', () => {
  const { click, one, previous, next, detach, key, cell, title } = setup({ value: '2026-11-13', min: '2026-01-01' }, '', jumping)
  const jump = one<HTMLButtonElement>('.calendar-title-button')
  click(jump)
  click(jump)
  assert.equal(previous.disabled, true)
  detach()
  assert.equal(jump.disabled, false)
  assert.equal(previous.disabled, false)
  assert.deepEqual([previous, next].map((button) => button.getAttribute('aria-label')), ['Previous month', 'Next month'])
  assert.equal(key(cell('2026'), 'ArrowRight'), false)
  click(jump)
  assert.match(title()!, /^2020\s–\s2029$/u, 'the years it drew stay')
})

test('calendar: two months side by side show consecutive months, each under its own title, with one day in the tab order', () => {
  const { titles, all, stops, errors } = setup({ value: '2026-11-13' }, '', twoMonths)
  assert.deepEqual(titles(), ['November 2026', 'December 2026'])
  const grids = all('.calendar-grid')
  assert.deepEqual(grids.map((grid) => grid.querySelectorAll('.calendar-day').length), [42, 35])
  assert.deepEqual(grids.map((grid) => grid.querySelectorAll('.calendar-day:not(.calendar-day-outside)').length), [30, 31])
  assert.deepEqual(stops(), ['2026-11-13'], 'the grids are one tab stop together')
  assert.equal(all('[aria-current="date"]').length, 1)
  assert.equal(grids[0].getAttribute('aria-multiselectable'), null, 'one day is chosen at a time')
  assert.deepEqual(errors, [])
})

test('calendar: the arrow keys cross from one month\'s grid to the next, and past the last month the months turn by one', () => {
  const { key, cell, titles, document, stops } = setup({ value: '2026-11-30' }, '', twoMonths)
  const at = () => {
    const active = document.activeElement as HTMLButtonElement
    return [active.value, active.closest('.calendar-month') === document.querySelectorAll('.calendar-month')[1] ? 'second' : 'first']
  }
  key(cell('2026-11-30'), 'ArrowRight')
  assert.deepEqual(at(), ['2026-12-01', 'second'], 'the day after is in the grid beside it')
  assert.deepEqual(titles(), ['November 2026', 'December 2026'], 'nothing turns')
  assert.deepEqual(stops(), ['2026-12-01'])
  key(cell('2026-12-01'), 'ArrowUp')
  assert.deepEqual(at(), ['2026-11-24', 'first'])
  key(cell('2026-11-24'), 'PageDown')
  assert.deepEqual(at(), ['2026-12-24', 'second'])
  key(cell('2026-12-24'), 'PageDown')
  assert.deepEqual(titles(), ['December 2026', 'January 2027'], 'past the last month both months turn by one')
  assert.deepEqual(at(), ['2027-01-24', 'second'])
  key(cell('2027-01-24'), 'PageUp')
  assert.deepEqual(titles(), ['December 2026', 'January 2027'])
  assert.deepEqual(at(), ['2026-12-24', 'first'])
  key(cell('2026-12-24'), 'PageUp')
  assert.deepEqual(titles(), ['November 2026', 'December 2026'])
  assert.deepEqual(at(), ['2026-11-24', 'first'])
})

test('calendar: the month buttons turn the months shown by one', () => {
  const { click, previous, next, titles, stops } = setup({ value: '2026-11-13' }, '', twoMonths)
  click(next)
  assert.deepEqual(titles(), ['December 2026', 'January 2027'])
  assert.deepEqual(stops(), ['2026-12-13'], 'a day no longer shown moves to the same day a month on')
  click(previous)
  assert.deepEqual(titles(), ['November 2026', 'December 2026'])
  assert.deepEqual(stops(), ['2026-12-13'], 'a day still shown keeps the tab stop')
  click(previous)
  assert.deepEqual(titles(), ['October 2026', 'November 2026'])
  assert.deepEqual(stops(), ['2026-11-13'])
})

test('calendar: a range across two months is drawn in both, and min and max hold the buttons over the months shown', () => {
  const { click, cell, heard, all, previous, next } = setup({ range: true, min: '2026-11-01', max: '2027-01-31' }, '', twoMonths)
  const [first, second] = all('.calendar-month')
  const marked = (month: any, name: string) => [...month.querySelectorAll(`.${name}:not(.calendar-day-outside)`)].map((day: any) => day.textContent)
  assert.equal(all('.calendar-grid').every((grid) => grid.getAttribute('aria-multiselectable') === 'true'), true)
  click(cell('2026-11-28'))
  click(cell('2026-12-03'))
  assert.deepEqual(heard, [['2026-11-28', '2026-12-03']])
  assert.deepEqual([marked(first, 'calendar-day-range-start'), marked(first, 'calendar-day-range'), marked(first, 'calendar-day-range-end')], [['28'], ['29', '30'], []])
  assert.deepEqual([marked(second, 'calendar-day-range-start'), marked(second, 'calendar-day-range'), marked(second, 'calendar-day-range-end')], [[], ['1', '2'], ['3']])
  assert.deepEqual([previous.disabled, next.disabled], [true, false])
  click(next)
  assert.deepEqual([previous.disabled, next.disabled], [false, true], 'January is the last month with a day to choose')
})

test('calendar: with several months, month shows the first of them, and a day that takes focus in any becomes the tab stop', () => {
  const { titles, stops, cell, selected } = setup({ month: '2026-12', value: '2027-01-05' }, '', twoMonths)
  assert.deepEqual(titles(), ['December 2026', 'January 2027'])
  assert.deepEqual(stops(), ['2027-01-05'], 'the chosen day is in the months shown')
  assert.deepEqual(selected(), ['Tuesday, January 5, 2027'])
  cell('2026-12-20').focus()
  assert.deepEqual(stops(), ['2026-12-20'])
})

test('calendar: Enter held down chooses once; its repeats do not press the day again', () => {
  const { day, key, click, heard, selected } = setup({ multiple: true })
  day(12).focus()
  assert.equal(key(day(12), 'Enter'), false, 'Enter is left to the day, whose click chooses')
  click(day(12))
  assert.equal(key(day(12), 'Enter', { repeat: true }), true, 'a repeat is prevented, so the button is not pressed again')
  assert.deepEqual(heard, [['2026-11-12']])
  assert.deepEqual(selected(), ['Thursday, November 12, 2026'])
})

test('calendar: a day marked aria-disabled="true" is not chosen', () => {
  const { day, click, heard, selected } = setup()
  day(12).setAttribute('aria-disabled', 'true')
  click(day(12))
  assert.deepEqual(heard, [])
  assert.deepEqual(selected(), [])
})

test('calendar: detach gives the month buttons the disabled their author gave them', () => {
  const page = dom(markup())
  const [previous, next] = page.all<HTMLButtonElement>('.calendar-header button')
  next.disabled = true
  const detach = calendar(page.one('.calendar'), { locale: 'en-US', weekStart: 1, min: '2026-11-01' })
  assert.equal(previous.disabled, true, 'the month before min is out of reach')
  detach()
  assert.equal(previous.disabled, false)
  assert.equal(next.disabled, true, 'the button the author disabled stays so')
})

/** The days that carry a range class, as `start`, the days between and `end`, by their number. */
const drawn = (page: { all: (selector: string) => any[] }) => ['calendar-day-range-start', 'calendar-day-range', 'calendar-day-range-end']
  .map((name) => page.all(`.${name}:not(.calendar-day-outside)`).map((cell) => cell.textContent))

test('calendar: a range with one end is drawn up to the day under the pointer, and only the chosen end is aria-selected', () => {
  const page = setup({ range: true })
  const { day, click, pointer, root, heard, selected, detach } = page
  pointer(day(20), 'pointerover')
  assert.deepEqual(drawn(page), [[], [], []], 'no range is begun, so the pointer draws nothing')
  click(day(18))
  pointer(day(20), 'pointerover')
  assert.deepEqual(drawn(page), [['18'], ['19'], ['20']])
  assert.deepEqual(selected(), ['Wednesday, November 18, 2026'], 'what is drawn is not chosen')
  assert.deepEqual(detach.value, ['2026-11-18', null])
  pointer(day(16), 'pointerover')
  assert.deepEqual(drawn(page), [['16'], ['17'], ['18']], 'a day before the chosen end would be the start')
  assert.equal(day(16).getAttribute('aria-selected'), null)
  assert.equal(day(18).getAttribute('aria-selected'), 'true')
  pointer(page.one('.calendar-weekday'), 'pointerover')
  assert.deepEqual(drawn(page), [['16'], ['17'], ['18']], 'between two days the range stays where it was')
  pointer(root, 'pointerleave', { bubbles: false })
  assert.deepEqual(drawn(page), [['18'], [], ['18']], 'the pointer gone, it is its one end again')
  pointer(day(20), 'pointerover')
  click(day(20))
  assert.deepEqual(heard, [['2026-11-18', '2026-11-20']])
  assert.equal(selected().length, 3)
  pointer(day(25), 'pointerover')
  assert.deepEqual(drawn(page), [['18'], ['19'], ['20']], 'a whole range does not follow the pointer')
})

test('calendar: a range with one end follows the keys, and Enter on a day before it makes that day the start', () => {
  const page = setup({ range: true })
  const { day, click, key, heard, selected, detach, focus } = page
  click(day(18))
  day(18).focus()
  key(day(18), 'ArrowRight')
  key(day(19), 'ArrowDown')
  assert.equal(focus(), 'Thursday, November 26, 2026')
  assert.deepEqual(drawn(page), [['18'], ['19', '20', '21', '22', '23', '24', '25'], ['26']])
  assert.deepEqual(selected(), ['Wednesday, November 18, 2026'])
  key(day(26), 'PageUp')
  assert.deepEqual(page.title(), 'October 2026')
  assert.deepEqual(drawn(page).map((days) => days.length), [1, 5, 0], 'from October 26 to the end of the month shown')
  key(day(26), 'PageDown')
  key(day(26), 'ArrowUp')
  key(day(19), 'ArrowUp')
  key(day(12), 'ArrowLeft')
  assert.deepEqual(drawn(page), [['11'], ['12', '13', '14', '15', '16', '17'], ['18']])
  click(day(11))
  assert.deepEqual(heard, [['2026-11-11', '2026-11-18']])
  assert.deepEqual(detach.value, ['2026-11-11', '2026-11-18'])
  key(day(11), 'ArrowRight')
  assert.deepEqual(drawn(page), [['11'], ['12', '13', '14', '15', '16', '17'], ['18']], 'a whole range does not follow the keys')
})

test('calendar: a day that takes focus is where a range with one end reaches, and focus out of the grid takes it back', () => {
  const page = setup({ range: true }, '', (attributes = '') => `${markup(attributes)}<button type="button" id="after">After</button>`)
  const { day, click, pointer, root } = page
  click(day(18))
  day(21).focus()
  assert.deepEqual(drawn(page), [['18'], ['19', '20'], ['21']])
  pointer(day(24), 'pointerover')
  assert.deepEqual(drawn(page).map((days) => days.length), [1, 5, 1])
  pointer(root, 'pointerleave', { bubbles: false })
  assert.deepEqual(drawn(page), [['18'], ['19', '20'], ['21']], 'the pointer gone, the range is back at the day the keys are on')
  page.one('#after').focus()
  assert.deepEqual(drawn(page), [['18'], [], ['18']])
})

test('calendar: Escape on a range with one end gives back what was chosen before, and says input alone', () => {
  const page = setup({ range: true, value: ['2026-11-03', '2026-11-05'] })
  const { day, click, key, pointer, root, heard, detach } = page
  const moved: unknown[] = []
  root.addEventListener('input', (event: any) => moved.push(event.detail.value))
  assert.equal(key(day(3), 'Escape'), false, 'a whole range leaves Escape to what holds the calendar')
  click(day(18))
  pointer(day(24), 'pointerover')
  assert.deepEqual(moved, [['2026-11-18', null]])
  assert.equal(key(day(18), 'Escape'), true, 'the key is the calendar\'s own')
  assert.deepEqual(detach.value, ['2026-11-03', '2026-11-05'])
  assert.deepEqual(drawn(page), [['3'], ['4'], ['5']])
  assert.deepEqual(moved, [['2026-11-18', null], ['2026-11-03', '2026-11-05']], 'the value moved back')
  assert.deepEqual(heard, [], 'no range was chosen, so there is no change')
  assert.equal(key(day(18), 'Escape'), false, 'a second Escape is left alone')
  pointer(day(24), 'pointerover')
  assert.deepEqual(drawn(page), [['3'], ['4'], ['5']])
})

test('calendar: Escape on the first range ever begun leaves nothing chosen, and Shift with it is left alone', () => {
  const page = setup({ range: true })
  const { day, click, key, detach, selected } = page
  click(day(18))
  assert.equal(key(day(18), 'Escape', { shiftKey: true }), false)
  assert.deepEqual(detach.value, ['2026-11-18', null])
  assert.equal(key(day(18), 'Escape'), true)
  assert.equal(detach.value, null)
  assert.deepEqual(selected(), [])
  assert.deepEqual(drawn(page), [[], [], []])
})

test('calendar: a range set from outside is whole and says nothing; a day pressed after it begins another, which Escape takes back to it', () => {
  const page = setup({ range: true })
  const { day, click, key, pointer, root, heard, detach } = page
  const moved: unknown[] = []
  root.addEventListener('input', (event: any) => moved.push(event.detail.value))
  click(day(18))
  pointer(day(24), 'pointerover')
  detach.value = ['2026-11-02', '2026-11-08']
  assert.deepEqual(drawn(page), [['2'], ['3', '4', '5', '6', '7'], ['8']], 'a preset leaves nothing of a range half made')
  assert.deepEqual([moved, heard], [[['2026-11-18', null]], []], 'setting the value dispatches nothing')
  assert.equal(key(day(2), 'Escape'), false)
  click(day(10))
  assert.deepEqual(moved[1], ['2026-11-10', null], 'the page hears the reader leave the preset')
  key(day(10), 'Escape')
  assert.deepEqual(detach.value, ['2026-11-02', '2026-11-08'], 'and come back to it')
  assert.deepEqual(moved[2], ['2026-11-02', '2026-11-08'])
})

test('calendar: a range with one end does not reach to a day that cannot be chosen, and the keys stop at min and max', () => {
  const page = setup({ range: true, min: '2026-11-09', max: '2026-11-20', disabled: (date: Date) => date.getDate() === 17 })
  const { day, click, key, pointer, detach, focus } = page
  click(day(12))
  pointer(day(24), 'pointerover')
  assert.deepEqual(drawn(page), [['12'], [], ['12']], 'a day after max is not an end')
  pointer(day(17), 'pointerover')
  assert.deepEqual(drawn(page), [['12'], [], ['12']], 'nor is a disabled day')
  pointer(day(19), 'pointerover')
  assert.deepEqual(drawn(page), [['12'], ['13', '14', '15', '16', '17', '18'], ['19']], 'a range runs over a disabled day between its ends')
  day(12).focus()
  key(day(12), 'ArrowUp')
  assert.equal(focus(), 'Monday, November 9, 2026', 'a move past min stops at it')
  assert.deepEqual(drawn(page), [['9'], ['10', '11'], ['12']])
  key(day(9), 'ArrowDown')
  key(day(16), 'ArrowDown')
  assert.equal(focus(), 'Friday, November 20, 2026', 'and a move past max at max')
  assert.deepEqual(drawn(page), [['12'], ['13', '14', '15', '16', '17', '18', '19'], ['20']])
  click(day(24))
  assert.deepEqual(detach.value, ['2026-11-12', null], 'a press out of reach chooses nothing')
})

test('calendar: of two months that end at max, the last shown is the month of max', () => {
  const page = setup({ range: true, value: ['2026-11-05', '2026-11-11'], max: '2026-11-11' }, '', twoMonths)
  assert.deepEqual(page.titles(), ['October 2026', 'November 2026'], 'not November and a month with no day to choose')
  assert.deepEqual([page.previous.disabled, page.next.disabled], [false, true])
  page.detach.value = ['2026-11-11', '2026-11-11']
  assert.deepEqual(page.titles(), ['October 2026', 'November 2026'])
  const held = setup({ value: '2026-11-05', min: '2026-11-01', max: '2026-11-11' }, '', twoMonths)
  assert.deepEqual(held.titles(), ['November 2026', 'December 2026'], 'min holds the first month')
})

test('calendar: a month with hidden is left out, with the button it holds, and comes back when hidden goes', async () => {
  const page = setup({ range: true, value: ['2026-11-28', '2026-12-03'] }, '', (attributes = '') => twoMonths(attributes)
    .replace('<h3 class="calendar-title" id="first-title" aria-live="polite"></h3>', '$&<button type="button" id="alone" aria-label="Next month"></button>')
    .replace('<div class="calendar-month">\n    <div class="calendar-header">\n      <h3 class="calendar-title" id="second-title"', '<div class="calendar-month" hidden>\n    <div class="calendar-header">\n      <h3 class="calendar-title" id="second-title"'))
  const { one, all, click, key, cell, stops } = page
  const [first, second] = all('.calendar-month')
  const alone = one('#alone')
  const last = second.querySelector('button')
  assert.equal(second.hidden, true)
  assert.equal(first.querySelector('.calendar-title').textContent, 'November 2026')
  assert.equal(second.querySelector('.calendar-grid').children.length, 0, 'nothing is written into a month left out')
  assert.equal(first.querySelectorAll('.calendar-day-outside').length > 0, true)
  assert.deepEqual(stops(), ['2026-11-28'])
  key(cell('2026-11-28'), 'PageDown')
  assert.equal(first.querySelector('.calendar-title').textContent, 'December 2026', 'one month is shown, so the keys turn it')
  click(alone)
  assert.equal(first.querySelector('.calendar-title').textContent, 'January 2027', 'the button of the month shown turns it')
  click(last)
  assert.equal(first.querySelector('.calendar-title').textContent, 'January 2027', 'a button in a month left out does nothing')
  second.hidden = false
  alone.hidden = true
  await new Promise((resolve) => setTimeout(resolve))
  assert.deepEqual(page.titles(), ['January 2027', 'February 2027'], 'the script follows the attribute')
  click(alone)
  assert.deepEqual(page.titles(), ['January 2027', 'February 2027'], 'a hidden button is not a month button')
  click(last)
  assert.deepEqual(page.titles(), ['February 2027', 'March 2027'])
  page.detach()
  second.hidden = true
  await new Promise((resolve) => setTimeout(resolve))
  assert.deepEqual(page.titles(), ['February 2027', 'March 2027'], 'detached, it follows nothing')
})

test('calendar: attached again for another option it stays on the month it was turned to, and another month is shown though a day is chosen', () => {
  const { root, all, one, click } = setup({ month: '2026-11', value: '2026-11-13' })
  const title = () => one('.calendar-title').textContent
  click(all('.calendar-header button')[1])
  const again = calendar(root, { month: '2026-11', value: '2026-11-13', min: '2026-02-01', locale: 'en-GB' })
  assert.match(title()!, /December 2026/)
  again.value = '2026-11-20'
  assert.match(title()!, /November 2026/, 'a value set from outside shows its month')

  // An adapter attaches with the value it first had, then gives back the one the calendar held.
  const moved = calendar(root, { month: '2027-03', value: '2026-11-13', locale: 'en-GB' })
  moved.value = '2026-11-20'
  assert.match(title()!, /March 2027/)
  assert.equal(moved.value, '2026-11-20')
})
