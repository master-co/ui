import { mock, test } from 'node:test'
import assert from '../assert.ts'
import { execFileSync } from 'node:child_process'
import { dom } from './dom.ts'
import { schedule, scheduleLayout } from '../../behaviors/schedule.js'

const base = { locale: 'en-US', weekStart: 1, today: '2026-11-13' }
/** Intl puts thin and narrow spaces around a range's dash and before AM and PM; compare words, not spaces. */
const words = (text: string | null | undefined) => text?.replace(/\s/g, ' ')

test('scheduleLayout: floating clock times keep their labels through a host daylight-saving gap', () => {
  const script = `
    import { scheduleLayout } from ${JSON.stringify(new URL('../../behaviors/schedule.js', import.meta.url).href)}
    const date = '2026-03-08'
    const layout = scheduleLayout({ date, view: 'day' }, {
      locale: 'en-US', today: date,
      events: [{ id: 'talk', title: 'Talk', start: date + 'T02:30', end: date + 'T03:30' }],
    })
    const { time, label, start, end } = layout.days[0].items[0]
    console.log(JSON.stringify({ time, label, start, end, rail: layout.rail }))
  `
  const inZone = (TZ: string) => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8', env: { ...process.env, TZ },
  }))
  const utc = inZone('UTC')
  assert.equal(words(utc.time), '2:30 AM – 3:30 AM')
  assert.match(words(utc.label)!, /2:30 AM – 3:30 AM/)
  assert.deepEqual([utc.start, utc.end], [2.5, 3.5])
  assert.deepEqual(inZone('America/New_York'), utc)
})

test('scheduleLayout: a month is the weeks that hold its days, from the chosen first day of the week', () => {
  const monday = scheduleLayout({ date: '2026-11-13', view: 'month' }, base)
  assert.equal(monday.title, 'November 2026')
  assert.equal(monday.weekdays[0].short, 'Mon')
  assert.equal(monday.weeks[0].days[0].date, '2026-10-26', 'the first week starts on the Monday before the 1st')
  assert.equal(monday.weeks[0].days[0].outside, true)
  assert.equal(monday.weeks.at(-1)!.days.at(-1)!.date, '2026-12-06')
  assert.equal(monday.weeks.flatMap(week => week.days).find(day => day.today)?.date, '2026-11-13')

  const sunday = scheduleLayout({ date: '2026-11-13', view: 'month' }, { ...base, weekStart: 0 })
  assert.equal(sunday.weekdays[0].short, 'Sun')
  assert.equal(sunday.weeks[0].days[0].date, '2026-11-01', 'November 2026 begins on a Sunday')
})

test('scheduleLayout: a leap February, and turning across a year', () => {
  const leap = scheduleLayout({ date: '2028-02-10', view: 'month' }, base)
  const days = leap.weeks.flatMap(week => week.days).filter(day => !day.outside)
  assert.equal(days.length, 29)
  assert.equal(days.at(-1)!.date, '2028-02-29')
  const january = scheduleLayout({ date: '2026-01-31', view: 'month' }, base)
  assert.equal(january.next, '2026-02-28', 'a month on keeps to the last day of a shorter month')
  assert.equal(scheduleLayout({ date: '2026-12-31', view: 'day' }, base).next, '2027-01-01')
  assert.equal(scheduleLayout({ date: '2027-01-03', view: 'week' }, base).previous, '2026-12-27')
})

test('scheduleLayout: an all-day end is exclusive, and an event across weeks is a piece in each, marked as going on', () => {
  const layout = scheduleLayout({ date: '2026-11-13', view: 'month' }, {
    ...base,
    events: [
      { id: 'one', title: 'Holiday', start: '2026-11-13', end: '2026-11-14', allDay: true },
      { id: 'trip', title: 'Offsite', start: '2026-11-07', end: '2026-11-11', allDay: true, category: 'teal' },
    ],
  })
  const all = layout.weeks.flatMap(week => week.days.flatMap(day => day.items.map(item => ({ day: day.date, item }))))
  const holiday = all.filter(entry => entry.item.id === 'one')
  assert.equal(holiday.length, 1)
  assert.equal(holiday[0].item.span, 1, 'the 14th is not part of it')
  const trip = all.filter(entry => entry.item.id === 'trip')
  assert.deepEqual(trip.map(entry => [entry.day, entry.item.span, entry.item.continued, entry.item.continues]), [
    ['2026-11-07', 2, false, true],
    ['2026-11-09', 2, true, false],
  ])
  assert.match(trip[0].item.classes, /schedule-event-lane/)
  assert.match(trip[0].item.classes, /schedule-event-continues/)
  assert.match(trip[0].item.classes, /schedule-event-category category-teal/)
  assert.equal(words(trip[0].item.label), 'Offsite, November 7 – 10, 2026', 'the accessible name says when, with the exclusive end taken back')
})

test('scheduleLayout: a month shows its lanes and counts the rest behind a day\'s more button', () => {
  const events = Array.from({ length: 5 }, (_, index) => ({ id: `e${index}`, title: `Talk ${index}`, start: `2026-11-12T${String(9 + index).padStart(2, '0')}:00`, end: `2026-11-12T${String(10 + index).padStart(2, '0')}:00` }))
  const layout = scheduleLayout({ date: '2026-11-12', view: 'month' }, { ...base, events })
  const thursday = layout.weeks.flatMap(week => week.days).find(day => day.date === '2026-11-12')!
  assert.equal(thursday.count, 5)
  assert.equal(thursday.items.length, 3, 'three lanes by default')
  assert.equal(thursday.hidden, 2)
  assert.equal(thursday.all.length, 5, 'the more button lists all of them')
  assert.equal(thursday.items[0].plain, true, 'a short event in a month is a dot and words')
  assert.equal(words(thursday.items[0].time), '9:00 AM')
  assert.equal(thursday.summary, 'Thursday, November 12, 2026, 5 events')
  assert.ok(layout.weeks.every(week => week.lanes === 3), 'every week keeps the same lanes')
})

test('scheduleLayout: a week lays out overlapping events side by side, and splits one past midnight', () => {
  const layout = scheduleLayout({ date: '2026-11-11', view: 'week' }, {
    ...base,
    events: [
      { id: 'a', title: 'Review', start: '2026-11-11T10:00', end: '2026-11-11T11:30' },
      { id: 'b', title: 'Lunch', start: '2026-11-11T11:00', end: '2026-11-11T12:00' },
      { id: 'c', title: 'Sync', start: '2026-11-11T13:00', end: '2026-11-11T13:30' },
      { id: 'night', title: 'Deploy window', start: '2026-11-12T22:00', end: '2026-11-13T02:00' },
      { id: 'conf', title: 'Conference', start: '2026-11-12', end: '2026-11-14', allDay: true },
    ],
  })
  assert.equal(words(layout.title), 'Nov 9 – 15, 2026')
  assert.equal(layout.days.length, 7)
  const wednesday = layout.days.find(day => day.date === '2026-11-11')!
  assert.deepEqual(wednesday.items.map(item => [item.id, item.start, item.end, item.lane, item.lanes]), [
    ['a', 10, 11.5, 0, 2],
    ['b', 11, 12, 1, 2],
    ['c', 13, 13.5, 0, 1],
  ])
  const thursday = layout.days.find(day => day.date === '2026-11-12')!.items.find(item => item.id === 'night')!
  const friday = layout.days.find(day => day.date === '2026-11-13')!.items.find(item => item.id === 'night')!
  assert.deepEqual([thursday.start, thursday.end, thursday.continued, thursday.continues], [22, 24, false, true])
  assert.deepEqual([friday.start, friday.end, friday.continued, friday.continues], [0, 2, true, false])
  assert.equal(layout.from, 0, 'the hours reach the earliest event')
  assert.equal(layout.to, 24)
  assert.equal(layout.rail.length, 25)
  assert.deepEqual(layout.allDay.map(item => [item.id, item.column, item.span, item.lane]), [['conf', 4, 2, 0]])
})

test('scheduleLayout: a day keeps its hours, an empty agenda says so, and the agenda lists days in order', () => {
  const empty = scheduleLayout({ date: '2026-11-13', view: 'day' }, base)
  assert.equal(empty.title, 'Friday, November 13, 2026')
  assert.deepEqual([empty.from, empty.to], [8, 18])
  assert.equal(words(empty.rail[0]), '8 AM')
  assert.deepEqual(scheduleLayout({ view: 'agenda', date: '2026-11-13' }, base).agenda, [])

  const agenda = scheduleLayout({ date: '2026-11-13', view: 'agenda' }, {
    ...base,
    events: [
      { id: 'late', title: 'Retro', start: '2026-11-20T16:00', end: '2026-11-20T17:00' },
      { id: 'early', title: 'Kickoff', start: '2026-11-03T09:00', end: '2026-11-03T09:30' },
      { id: 'all', title: 'Holiday', start: '2026-11-20', end: '2026-11-21', allDay: true },
    ],
  })
  assert.deepEqual(agenda.agenda.map(day => [day.date, day.items.map(item => item.id)]), [
    ['2026-11-03', ['early']],
    ['2026-11-20', ['all', 'late']],
  ])
  assert.equal(agenda.agenda[1].items[0].time, 'All day')
})

test('scheduleLayout: dates are counted with the calendar across a daylight-saving change', () => {
  const layout = scheduleLayout({ date: '2026-03-08', view: 'week' }, { ...base, events: [{ id: 'x', title: 'Trip', start: '2026-03-07', end: '2026-03-10', allDay: true }] })
  assert.deepEqual(layout.days.map(day => day.date), ['2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06', '2026-03-07', '2026-03-08'])
  assert.equal(layout.allDay[0].span, 2)
  assert.equal(layout.allDay[0].continues, true)
})

const view = `<section class="schedule-view" id="team">
  <div class="schedule-view-header">
    <button type="button" class="btn btn-sm schedule-view-today">Today</button>
    <button type="button" class="btn btn-sm btn-square btn-quiet schedule-view-previous" aria-label="Previous"></button>
    <button type="button" class="btn btn-sm btn-square btn-quiet schedule-view-next" aria-label="Next"></button>
    <h2 class="schedule-view-title" aria-live="polite"></h2>
    <div class="segmented schedule-view-switch">
      <label class="segmented-item"><input class="segmented-input" type="radio" name="view" value="week">Week</label>
      <label class="segmented-item"><input class="segmented-input" type="radio" name="view" value="month">Month</label>
      <label class="segmented-item"><input class="segmented-input" type="radio" name="view" value="agenda">Agenda</label>
    </div>
  </div>
  <div class="schedule-view-body"></div>
</section>
<div class="schedule-status" role="status"></div>`
/** What the stylesheet does in a wide room: the selected day's list under a month is not shown. */
const wide = '<style>.schedule-selected { display: none }</style>'
/** And in a narrow one: a week shows the hours of the selected day alone. */
const narrow = '<style>.schedule-day:not(:has([aria-pressed="true"])) .schedule-events { display: none }</style>'

const events = [{ id: 'standup', title: 'Standup', start: '2026-11-13T09:00', end: '2026-11-13T09:15' }]

test('schedule: writes the month, names it, and moves by a month', () => {
  const page = dom(wide + view)
  const heard: string[] = []
  for (const type of ['input', 'change']) page.document.body.addEventListener(type, () => heard.push(type))
  const handle = schedule(page.one('.schedule-view'), { ...base, events })
  assert.deepEqual(handle.value, { date: '2026-11-13', view: 'month' })
  assert.equal(page.one('.schedule-view-title').textContent, 'November 2026')
  assert.equal(page.all('.schedule-week').length, 6)
  assert.equal(page.one<HTMLInputElement>('input[value="month"]').checked, true)
  assert.equal(page.one('.schedule-date[aria-current="date"] .schedule-date-number').textContent, '13')
  const standup = page.one<HTMLButtonElement>('.schedule-event')
  assert.equal(standup.value, 'standup', 'an event without a link is a button the page listens to')
  assert.equal(words(standup.getAttribute('aria-label')), 'Standup, 9:00 AM – 9:15 AM, Friday, November 13, 2026')

  page.click(page.one('.schedule-view-next'))
  assert.deepEqual(handle.value, { date: '2026-12-13', view: 'month' })
  assert.equal(page.one('.schedule-view-title').textContent, 'December 2026')
  assert.deepEqual(heard, ['input', 'change'])
  page.click(page.one('.schedule-view-today'))
  assert.equal(handle.value.date, '2026-11-13')
  assert.deepEqual(page.errors, [])
})

test('schedule: the switch chooses the view, and a day\'s number opens the day with focus on its name', () => {
  const page = dom(wide + view)
  const handle = schedule(page.one('.schedule-view'), { ...base, events })
  const week = page.one<HTMLInputElement>('input[value="week"]')
  week.checked = true
  week.dispatchEvent(new page.window.Event('change', { bubbles: true }))
  assert.equal(handle.value.view, 'week')
  assert.equal(page.all('.schedule-day').length, 7)
  assert.equal(words(page.one('.schedule-view-title').textContent), 'Nov 9 – 15, 2026')

  handle.value = { date: '2026-11-13', view: 'month' }
  // The number is pressed by a finger: the name takes focus without the keyboard's ring.
  const asked: unknown[] = []
  const name = page.one<HTMLElement>('.schedule-view-title')
  const focus = name.focus.bind(name)
  name.focus = (options?: FocusOptions) => { asked.push(options); focus(options) }
  const number = page.all<HTMLButtonElement>('.schedule-date-number').find(button => button.value === '2026-11-20')
  page.pointer(number, 'pointerdown', { pointerType: 'touch' })
  page.click(number)
  assert.deepEqual(asked, [{ focusVisible: false }])
  assert.deepEqual(handle.value, { date: '2026-11-20', view: 'day' })
  assert.equal(page.all('.schedule-day').length, 1)
  assert.equal(page.document.activeElement, page.one('.schedule-view-title'))
  assert.equal(page.one<HTMLInputElement>('input[value="month"]').checked, false, 'no radio stands for the day view')
})

test('schedule: a value set from outside is shown and says nothing; a renderer may write it instead', () => {
  const page = dom(wide + view)
  const heard: string[] = []
  page.document.body.addEventListener('change', () => heard.push('change'))
  const drawn: unknown[] = []
  const handle = schedule(page.one('.schedule-view'), { ...base, draw: next => drawn.push(next) })
  assert.deepEqual(drawn, [{ date: '2026-11-13', view: 'month' }])
  assert.equal(page.one('.schedule-view-body').children.length, 0, 'the renderer writes the body')
  handle.value = { date: '2026-11-13', view: 'agenda' }
  assert.deepEqual(drawn.at(-1), { date: '2026-11-13', view: 'agenda' })
  assert.equal(page.one<HTMLInputElement>('input[value="agenda"]').checked, true)
  assert.deepEqual(heard, [])
})

test('schedule: detach removes the listeners, and attaching twice is safe', () => {
  const page = dom(wide + view)
  const root = page.one('.schedule-view')
  const first = schedule(root, base)
  schedule(root, base)()
  page.click(page.one('.schedule-view-next'))
  assert.equal(first.value.date, '2026-11-13')
})

test('schedule: detach takes away the tabindex it gave the title to take focus, and leaves one the page wrote', () => {
  const open = (page: ReturnType<typeof dom>) => page.click(page.all<HTMLButtonElement>('.schedule-date-number').find(button => button.value === '2026-11-20'))
  {
    const page = dom(wide + view)
    const title = page.one<HTMLElement>('.schedule-view-title')
    const detach = schedule(page.one('.schedule-view'), { ...base, events })
    open(page)
    assert.equal(title.getAttribute('tabindex'), '-1')
    page.one<HTMLElement>('.schedule-view-next').focus()
    detach()
    assert.equal(title.hasAttribute('tabindex'), false, 'what the script added goes')
  }
  {
    const page = dom(wide + view)
    const root = page.one('.schedule-view')
    const title = page.one<HTMLElement>('.schedule-view-title')
    schedule(root, { ...base, events })
    open(page)
    schedule(root, { ...base, events })
    assert.equal(title.getAttribute('tabindex'), '-1', 'attached again while the title has focus, it keeps it')
    assert.equal(page.document.activeElement, title)
  }
  {
    const page = dom(wide + view.replace('aria-live="polite"', 'aria-live="polite" tabindex="-1"'))
    const detach = schedule(page.one('.schedule-view'), { ...base, events })
    open(page)
    page.one<HTMLElement>('.schedule-view-next').focus()
    detach()
    assert.equal(page.one('.schedule-view-title').getAttribute('tabindex'), '-1', 'the page\'s own stays')
  }
})

/* What the layout says of the hours: now, the working hours, the zone, the selected day. */

test('scheduleLayout: now stands among the hours only with a time and on a day on show; work and weekends are said', () => {
  const week = scheduleLayout({ date: '2026-11-13', view: 'week' }, { ...base, today: '2026-11-13T10:24', work: [9, 18] })
  assert.equal(week.now, 10.4)
  assert.deepEqual(week.work, [9, 18])
  assert.deepEqual(week.days.map(entry => entry.off), [false, false, false, false, false, true, true], 'the days the locale\'s week ends with')
  assert.deepEqual(week.days.map(entry => entry.selected), [false, false, false, false, true, false, false])
  assert.equal(week.days[4]!.weekday, 'Fri')
  assert.equal(scheduleLayout({ date: '2026-11-13', view: 'week' }, base).now, null, 'a today without a time has no line')
  assert.equal(scheduleLayout({ date: '2026-11-20', view: 'week' }, { ...base, today: '2026-11-13T10:24' }).now, null, 'another week has none')
  assert.equal(scheduleLayout({ date: '2026-11-13', view: 'day' }, { ...base, today: '2026-11-13T20:00' }).now, null, 'nor an hour that is not shown')
  assert.equal(scheduleLayout({ date: '2026-11-13', view: 'week' }, base).work, null)
})

test('scheduleLayout: a zone is named by its offset and in words, and today is read in it', () => {
  const taipei = scheduleLayout({ date: '2026-11-13', view: 'week' }, { ...base, timeZone: 'Asia/Taipei' })
  assert.equal(taipei.zone?.label, 'GMT+8')
  assert.match(taipei.zone!.name, /Taipei|Taiwan/)
  assert.equal(scheduleLayout({ date: '2026-11-13', view: 'week' }, base).zone, null)
  // The offset is the one of the days on show: New York in July and in December.
  assert.equal(scheduleLayout({ date: '2026-07-01', view: 'day' }, { ...base, timeZone: 'America/New_York' }).zone?.label, 'GMT-4')
  assert.equal(scheduleLayout({ date: '2026-12-01', view: 'day' }, { ...base, timeZone: 'America/New_York' }).zone?.label, 'GMT-5')
  // The rail holds five characters: a longer label keeps its sign and its figures, and the name keeps the words.
  const kolkata = scheduleLayout({ date: '2026-11-13', view: 'day' }, { ...base, timeZone: 'Asia/Kolkata' }).zone!
  assert.equal(kolkata.label, '+5:30')
  assert.match(kolkata.name, /India/)
  assert.equal(scheduleLayout({ date: '2026-11-13', view: 'day' }, { ...base, locale: 'ar', timeZone: 'Asia/Taipei' }).zone?.label, '+8')
  assert.equal(scheduleLayout({ date: '2026-11-13', view: 'day' }, { ...base, timeZone: 'Asia/Tokyo' }).zone?.label, 'GMT+9')
  assert.equal(scheduleLayout({ date: '2026-11-13', view: 'day' }, { ...base, timeZone: 'Pacific/Kiritimati' }).zone?.label, '+14')
  // Without a today, the day is the zone's own: Kiritimati is a day ahead of Pago Pago for all but two hours of a day.
  const east = scheduleLayout(undefined, { locale: 'en-US', timeZone: 'Pacific/Kiritimati' }).today
  const west = scheduleLayout(undefined, { locale: 'en-US', timeZone: 'Pacific/Pago_Pago' }).today
  assert.ok(east > west, `${east} is after ${west}`)
})

test('scheduleLayout: the first day of a week is the locale\'s, and a short event is drawn as long as `shortest`', () => {
  const first = (locale: string) => scheduleLayout({ date: '2026-11-13', view: 'month' }, { today: '2026-11-13', locale }).weekdays[0]!.short
  assert.equal(first('en-US'), 'Sun')
  assert.equal(first('en-GB'), 'Mon')
  assert.equal(first('de'), 'Mo')
  assert.equal(first('ar-EG'), 'السبت', 'a week that begins on Saturday')
  const short = { id: 'standup', title: 'Standup', start: '2026-11-13T09:00', end: '2026-11-13T09:15' }
  const next = { id: 'sync', title: 'Sync', start: '2026-11-13T09:15', end: '2026-11-13T10:00' }
  const drawn = (shortest?: number) => scheduleLayout({ date: '2026-11-13', view: 'day' }, { ...base, shortest, events: [short, next] }).days[0]!.items
  assert.deepEqual(drawn(15).map(item => [item.end, item.lanes]), [[9.25, 1], [10, 1]])
  const longer = drawn()
  assert.deepEqual(longer.map(item => [item.end, item.lanes]), [[9.5, 2], [10, 2]], 'drawn to half past, it shares the width with what follows')
  assert.equal(words(longer[0]!.time), '9:00 AM – 9:15 AM', 'and still says when it ends')
})

test('scheduleLayout: the hours are a clock\'s on the days the clocks change', () => {
  const script = `
    import { scheduleLayout } from ${JSON.stringify(new URL('../../behaviors/schedule.js', import.meta.url).href)}
    const out = {}
    for (const date of ['2026-03-08', '2026-11-01']) {
      const layout = scheduleLayout({ date, view: 'week' }, {
        locale: 'en-US', weekStart: 0, today: date + 'T02:30', from: 0, to: 24, timeZone: 'America/New_York',
        events: [{ id: 'night', title: 'Night shift', start: date + 'T01:00', end: date + 'T04:00' }],
      })
      const [item] = layout.days[0].items
      out[date] = { days: layout.days.map(day => day.date), rail: layout.rail.length, start: item.start, end: item.end, time: item.time, now: layout.now }
    }
    console.log(JSON.stringify(out))
  `
  const inZone = (TZ: string) => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8', env: { ...process.env, TZ } }))
  const utc = inZone('UTC')
  // A day of 23 hours and a day of 25 are both drawn as 24, with every hour named once.
  for (const date of ['2026-03-08', '2026-11-01']) {
    assert.equal(utc[date].rail, 25)
    assert.equal(utc[date].days.length, 7)
    assert.equal(utc[date].days[0], date)
    assert.deepEqual([utc[date].start, utc[date].end, utc[date].now], [1, 4, 2.5])
    assert.equal(words(utc[date].time), '1:00 AM – 4:00 AM')
  }
  assert.deepEqual(inZone('America/New_York'), utc, 'whatever zone the host is in')
  assert.deepEqual(inZone('Australia/Lord_Howe'), utc, 'a zone that changes by half an hour too')
})

test('scheduleLayout: in a list, an event that crosses midnight says from when and until when, in the page\'s words', () => {
  const long = [
    { id: 'deploy', title: 'Deploy window', start: '2026-11-12T22:00', end: '2026-11-13T01:00' },
    { id: 'migration', title: 'Migration', start: '2026-11-16T21:30', end: '2026-11-18T06:00' },
    { id: 'late', title: 'Late review', start: '2026-11-19T22:00', end: '2026-11-20T00:00' },
  ]
  const times = (options = {}) => Object.fromEntries(scheduleLayout({ date: '2026-11-13', view: 'agenda' }, { ...base, events: long, ...options }).agenda
    .map(entry => [entry.date, entry.items.map(item => words(item.time))]))
  assert.deepEqual(times(), {
    '2026-11-12': ['From 10:00 PM'],
    '2026-11-13': ['Until 1:00 AM'],
    '2026-11-16': ['From 9:30 PM'],
    '2026-11-17': ['All day'],
    '2026-11-18': ['Until 6:00 AM'],
    // It ends at midnight, which is the end of its own day: nothing is left for the next.
    '2026-11-19': ['10:00 PM'],
  })
  const german = times({ locale: 'de', messages: { from: (time: string) => `Ab ${time}`, until: (time: string) => `Bis ${time}`, allDay: 'Ganztägig' } })
  assert.deepEqual([german['2026-11-12'], german['2026-11-13'], german['2026-11-17']], [['Ab 22:00'], ['Bis 1:00'], ['Ganztägig']])
})

test('scheduleLayout: a week gives the selected day its own all-day events, each across the band and saying which of its days this is', () => {
  const events = [
    { id: 'hiring', title: 'Hiring week', start: '2026-11-09', end: '2026-11-14', allDay: true },
    { id: 'offsite', title: 'Team offsite', start: '2026-11-12', end: '2026-11-13', allDay: true },
    { id: 'holiday', title: 'Holiday', start: '2026-11-13', end: '2026-11-14', allDay: true },
    { id: 'migration', title: 'Migration', start: '2026-11-12T21:30', end: '2026-11-14T06:00' },
    { id: 'retro', title: 'Retro', start: '2026-11-13T15:00', end: '2026-11-13T16:00' },
  ]
  const band = (date: string, options = {}) => scheduleLayout({ date, view: 'week' }, { ...base, events, ...options }).allDaySelected
    .map(item => [item.title, words(item.time), item.column, item.span, item.lane, item.classes])
  assert.deepEqual(band('2026-11-13'), [
    ['Hiring week · day 5 of 5', '', 1, 7, 0, 'schedule-event-lane schedule-event-day'],
    ['Migration · day 2 of 3', '', 1, 7, 1, 'schedule-event-lane schedule-event-day'],
    // An event of one day is that day's alone: its title has nothing to add.
    ['Holiday', '', 1, 7, 2, 'schedule-event-lane schedule-event-day'],
  ], 'what lasts whole days on the day, one to a row, in the band\'s order')
  assert.deepEqual(band('2026-11-12').map(item => [item[0], item[1]]), [['Hiring week · day 4 of 5', ''], ['Migration · day 1 of 3', 'From 9:30 PM'], ['Team offsite', '']])
  assert.deepEqual(band('2026-11-14').map(item => [item[0], item[1]]), [['Migration · day 3 of 3', 'Until 6:00 AM']])
  assert.deepEqual(band('2026-11-15'), [], 'a day with none has none')
  assert.deepEqual(band('2026-11-13', { locale: 'ja', messages: { dayOf: (title: string, day: string, days: string) => `${title}（${days}日間の${day}日目）` } })[0][0], 'Hiring week（5日間の5日目）', 'in the page\'s words')
  // The name stays the event's own, with its dates: which day this is belongs to what is drawn.
  assert.match(scheduleLayout({ date: '2026-11-13', view: 'week' }, { ...base, events }).allDaySelected[0].label, /^Hiring week, /)
  assert.deepEqual(scheduleLayout({ date: '2026-11-13', view: 'day' }, { ...base, events }).allDaySelected, [], 'a day\'s band is that already')
})

test('schedule: a week writes the selected day\'s band beside the week\'s, and a press on either opens the event', () => {
  const page = dom(wide + view)
  const root = page.one('.schedule-view')
  const pressed: string[] = []
  root.addEventListener('select', (event: any) => pressed.push(event.detail.event.id))
  schedule(root, { ...base, value: { date: '2026-11-13', view: 'week' }, events: [
    { id: 'hiring', title: 'Hiring week', start: '2026-11-09', end: '2026-11-14', allDay: true },
  ] })
  const band = page.all<HTMLButtonElement>('.schedule-allday .schedule-event')
  assert.deepEqual(band.map(each => [each.getAttribute('class'), each.textContent, each.getAttribute('style')]), [
    ['schedule-event schedule-event-lane', 'Hiring week', '--column: 1; --span: 5; --lane: 0;'],
    ['schedule-event schedule-event-lane schedule-event-day', 'Hiring week · day 5 of 5', '--column: 1; --span: 7; --lane: 0;'],
  ])
  assert.equal(band[0].getAttribute('aria-label'), band[1].getAttribute('aria-label'), 'both are the event, under its own name')
  page.click(band[1])
  assert.deepEqual(pressed, ['hiring'])
})

test('scheduleLayout: lanes are counted in each cluster of overlapping events, not across a day', () => {
  const friday = (events: { id: string, title: string, start: string, end: string }[]) => scheduleLayout({ date: '2026-11-13', view: 'week' }, { ...base, events })
    .days.find(day => day.date === '2026-11-13')!.items.map(item => [item.id, item.lane, item.lanes])
  const morning = [
    { id: 'release', title: 'Release review', start: '2026-11-13T10:00', end: '2026-11-13T11:00' },
    { id: 'interview', title: 'Interview', start: '2026-11-13T10:30', end: '2026-11-13T11:30' },
    { id: 'pairing', title: 'Pairing', start: '2026-11-13T11:00', end: '2026-11-13T12:00' },
  ]
  const afternoon = [
    { id: 'demo', title: 'Demo', start: '2026-11-13T14:00', end: '2026-11-13T15:00' },
    { id: 'retro', title: 'Retro', start: '2026-11-13T16:00', end: '2026-11-13T17:00' },
  ]
  // Three in the morning, two of them at once at most: two lanes. The afternoon's two never meet: each is alone.
  assert.deepEqual(friday([...morning, ...afternoon]), [['release', 0, 2], ['interview', 1, 2], ['pairing', 0, 2], ['demo', 0, 1], ['retro', 0, 1]])
  // An event added elsewhere in the day changes no other cluster.
  assert.deepEqual(friday([...morning, ...afternoon, { id: 'new', title: 'Handover', start: '2026-11-13T12:45', end: '2026-11-13T13:30' }]).filter(([id]) => id === 'demo' || id === 'retro'), [['demo', 0, 1], ['retro', 0, 1]])
  // Moved so that it runs into the retro, the demo shares the width with it, and only with it.
  const moved = friday([...morning, { ...afternoon[0], start: '2026-11-13T15:00', end: '2026-11-13T16:30' }, afternoon[1]])
  assert.deepEqual(moved, [['release', 0, 2], ['interview', 1, 2], ['pairing', 0, 2], ['demo', 0, 2], ['retro', 1, 2]])
})

/* The month as a grid. */

const team = [
  { id: 'standup', title: 'Standup', start: '2026-11-13T09:00', end: '2026-11-13T09:15' },
  { id: 'review', title: 'Design review', start: '2026-11-13T10:00', end: '2026-11-13T11:30', category: 'teal' },
  { id: 'offsite', title: 'Offsite', start: '2026-11-07', end: '2026-11-11', allDay: true },
  { id: 'deploy', title: 'Deploy window', start: '2026-11-12T22:00', end: '2026-11-13T01:00' },
]
const daytime = team.filter(event => event.id !== 'deploy')
const focused = (page: ReturnType<typeof dom>) => page.document.activeElement as unknown as HTMLButtonElement

test('schedule: a month is a grid with one day in the tab order, and each day owns the events beside it', () => {
  const page = dom(wide + view)
  schedule(page.one('.schedule-view'), { ...base, events: team })
  const grid = page.one('.schedule-weeks')
  assert.equal(grid.getAttribute('role'), 'grid')
  assert.equal(grid.getAttribute('aria-label'), 'November 2026')
  assert.ok(page.all('.schedule-week').every(week => week.getAttribute('role') === 'row'))
  assert.ok(page.all('.schedule-date').every(cell => cell.getAttribute('role') === 'gridcell'))
  const stops = page.all<HTMLButtonElement>('.schedule-date-number').filter(number => number.getAttribute('tabindex') === '0')
  assert.deepEqual(stops.map(number => number.value), ['2026-11-13'])
  const cell = page.one('.schedule-date[aria-selected="true"]')
  assert.equal(cell.getAttribute('aria-current'), 'date')
  const owned = cell.getAttribute('aria-owns')!.split(' ').map((id: string) => page.document.getElementById(id) as unknown as HTMLButtonElement)
  assert.deepEqual(owned.map(button => button.value), ['standup', 'review'], 'the events that start on the day, in order')
  assert.equal(page.all('.schedule-date[aria-selected]').length, 1)
})

test('schedule: the arrows move the selected day, Home and End its week, PageUp and PageDown the month', () => {
  const page = dom(wide + view)
  const heard: string[] = []
  page.document.body.addEventListener('change', () => heard.push('change'))
  const handle = schedule(page.one('.schedule-view'), { ...base, events: team })
  const press = (key: string, init = {}) => page.key(focused(page), key, init)
  page.all<HTMLButtonElement>('.schedule-date-number').find(number => number.value === '2026-11-13')!.focus()
  for (const [key, init, date] of [
    ['ArrowRight', {}, '2026-11-14'], ['ArrowLeft', {}, '2026-11-13'], ['ArrowDown', {}, '2026-11-20'], ['ArrowUp', {}, '2026-11-13'],
    ['Home', {}, '2026-11-09'], ['End', {}, '2026-11-15'], ['PageDown', {}, '2026-12-15'], ['PageUp', {}, '2026-11-15'],
    ['PageDown', { shiftKey: true }, '2027-11-15'], ['PageUp', { shiftKey: true }, '2026-11-15'],
  ] as const) {
    assert.equal(press(key, init), true, `${key} is handled`)
    assert.equal(handle.value.date, date, key)
    assert.equal(focused(page).value, date, `${key} gives focus to the day`)
    assert.equal(focused(page).getAttribute('tabindex'), '0')
    assert.equal(page.all('.schedule-date-number[tabindex="0"]').length, 1)
    assert.equal(focused(page).closest('.schedule-date')!.getAttribute('aria-selected'), 'true')
  }
  assert.equal(heard.length, 10, 'each move is a change')
  // Past the month's end the month turns; the month stays a month.
  handle.value = { date: '2026-11-30', view: 'month' }
  page.all<HTMLButtonElement>('.schedule-date-number').find(number => number.value === '2026-11-30')!.focus()
  press('ArrowRight')
  assert.deepEqual(handle.value, { date: '2026-12-01', view: 'month' })
  assert.equal(page.one('.schedule-view-title').textContent, 'December 2026')
  assert.equal(focused(page).value, '2026-12-01')
  // Keys the grid does not use are left alone.
  assert.equal(press('a'), false)
  assert.equal(press('ArrowRight', { shiftKey: true }), false)
  assert.equal(press('ArrowRight', { ctrlKey: true }), false)
  assert.deepEqual(page.errors, [])
})

test('schedule: where the days run from the right, so do the arrows', () => {
  const page = dom(wide + view.replace('<section class="schedule-view"', '<section dir="rtl" style="direction: rtl" class="schedule-view"'))
  const handle = schedule(page.one('.schedule-view'), { ...base, events: team })
  page.all<HTMLButtonElement>('.schedule-date-number').find(number => number.value === '2026-11-13')!.focus()
  page.key(focused(page), 'ArrowLeft')
  assert.equal(handle.value.date, '2026-11-14')
  page.key(focused(page), 'ArrowRight')
  page.key(focused(page), 'ArrowRight')
  assert.equal(handle.value.date, '2026-11-12')
})

test('schedule: where the selected day\'s list shows, a number selects its day; a week shows the day whose number is pressed', () => {
  const page = dom(view)
  const handle = schedule(page.one('.schedule-view'), { ...base, events: team })
  assert.equal(page.one('.schedule-selected .schedule-agenda-date').textContent, 'Friday, November 13, 2026')
  assert.deepEqual(page.all<HTMLButtonElement>('.schedule-selected .schedule-event').map(button => button.value), ['deploy', 'standup', 'review'])
  // The window that began the night before says until when, in words; the others say when they start.
  assert.deepEqual(page.all('.schedule-selected .schedule-event .schedule-time').map(time => words(time.textContent)), ['Until 1:00 AM', '9:00 AM', '10:00 AM'])
  page.click(page.all<HTMLButtonElement>('.schedule-date-number').find(number => number.value === '2026-11-20'))
  assert.deepEqual(handle.value, { date: '2026-11-20', view: 'month' }, 'the month stays')
  assert.equal(focused(page).value, '2026-11-20')
  assert.equal(page.one('.schedule-selected .empty-title').textContent, 'No events')

  const narrowed = dom(narrow + view)
  const week = schedule(narrowed.one('.schedule-view'), { ...base, events: team, value: { date: '2026-11-13', view: 'week' } })
  const numbers = () => narrowed.all<HTMLButtonElement>('.schedule-heading .schedule-date-number')
  assert.deepEqual(numbers().map(number => number.getAttribute('aria-pressed')), ['false', 'false', 'false', 'false', 'true', 'false', 'false'])
  assert.equal(words(numbers()[4]!.getAttribute('aria-label')), 'Friday, November 13, 2026, 3 events')
  narrowed.click(numbers()[1])
  assert.deepEqual(week.value, { date: '2026-11-10', view: 'week' })
  assert.equal(numbers()[1]!.getAttribute('aria-pressed'), 'true')
  assert.equal((narrowed.document.activeElement as unknown as HTMLButtonElement).value, '2026-11-10')

  // In a wide week every day shows, and a number opens its day.
  const open = dom(wide + view)
  const all = schedule(open.one('.schedule-view'), { ...base, events: team, value: { date: '2026-11-13', view: 'week' } })
  open.click(open.all<HTMLButtonElement>('.schedule-heading .schedule-date-number')[1])
  assert.deepEqual(all.value, { date: '2026-11-10', view: 'day' })
})

/* The hours: now, the zone, and a press on an event. */

test('schedule: the hours say now, the working hours and the zone, and a pressed event is heard', () => {
  const page = dom(wide + view)
  const root = page.one('.schedule-view')
  const selected: any[] = []
  root.addEventListener('select', (event: any) => selected.push(event.detail))
  schedule(root, { ...base, today: '2026-11-13T10:24', events: team, work: [9, 18], timeZone: 'Asia/Taipei', value: { date: '2026-11-13', view: 'week' } })
  const box = page.one<HTMLElement>('.schedule')
  assert.ok(box.classList.contains('schedule-now'))
  assert.equal(box.style.getPropertyValue('--now'), '10.4')
  assert.equal(box.style.getPropertyValue('--schedule-work-from'), '9')
  assert.equal(box.style.getPropertyValue('--schedule-work-to'), '18')
  assert.equal(page.all<HTMLElement>('.schedule-day').at(-1)!.style.getPropertyValue('--schedule-work-to'), '0', 'a day off has no working hours')
  assert.equal(page.one('.schedule-zone').textContent, 'GMT+8')
  assert.equal(page.one('.schedule-zone').getAttribute('role'), 'note')
  assert.equal(page.all('.schedule-slot').length, 0, 'a schedule that is only read has no slots')
  const review = page.one<HTMLButtonElement>('.schedule-events .schedule-event[value="review"]')
  page.click(review)
  assert.equal(selected.length, 1)
  assert.equal(selected[0].id, 'review')
  assert.equal(selected[0].event.title, 'Design review')
  assert.equal(selected[0].element, review)
})

/* Editing: a slot of empty time, and events that move. */

const HOUR = 48
/** Give every day's list a box, as a browser would: 100px wide each, side by side, an hour 48px tall. */
function boxes(page: ReturnType<typeof dom>) {
  const box = page.document.querySelector('.schedule') as unknown as HTMLElement | null
  if (!box) return
  const span = parseFloat(box.style.getPropertyValue('--schedule-to')) - parseFloat(box.style.getPropertyValue('--schedule-from'))
  const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON() {} })
  page.all<HTMLElement>('.schedule-events').forEach((list, index) => {
    list.getBoundingClientRect = () => rect(index * 100, 0, 100, span * HOUR) as DOMRect
    for (const button of list.querySelectorAll<HTMLElement>('.schedule-event')) {
      const start = parseFloat(button.style.getPropertyValue('--start')) - parseFloat(box.style.getPropertyValue('--schedule-from'))
      const end = parseFloat(button.style.getPropertyValue('--end')) - parseFloat(box.style.getPropertyValue('--schedule-from'))
      button.getBoundingClientRect = () => rect(index * 100, start * HOUR, 100, (end - start) * HOUR) as DOMRect
    }
  })
}
const mouse = (id = 1) => ({ pointerId: id, isPrimary: true, button: 0, buttons: 1, pointerType: 'mouse' })
const pause = (time: number) => new Promise(resolve => setTimeout(resolve, time))

function editing(html = wide + view, extra = {}) {
  const page = dom(html)
  const root = page.one<HTMLElement>('.schedule-view')
  const heard: { type: string, detail: any }[] = []
  for (const type of ['create', 'move', 'resize', 'select']) root.addEventListener(type, (event: any) => heard.push({ type, detail: event.detail }))
  // Without the deploy window, which runs past midnight and would have the week show all twenty-four hours.
  const handle = schedule(root, { ...base, events: daytime, editable: true, from: 8, to: 18, value: { date: '2026-11-13', view: 'week' }, ...extra })
  boxes(page)
  const slot = (date = '2026-11-13') => page.one<HTMLElement>(`.schedule-day[data-value="${date}"] .schedule-slot`)
  const place = (element: HTMLElement) => [parseFloat(element.style.getPropertyValue('--start')), parseFloat(element.style.getPropertyValue('--end'))]
  return { page, root, heard, handle, slot, place }
}

test('schedule: a body that scrolls starts the hours before the working day, and the month at its top', () => {
  const page = dom(wide + view)
  const root = page.one<HTMLElement>('.schedule-view')
  const body = page.one<HTMLElement>('.schedule-view-body')
  let top = 0
  Object.defineProperty(body, 'scrollHeight', { get: () => 24 * HOUR })
  Object.defineProperty(body, 'clientHeight', { get: () => 400 })
  Object.defineProperty(body, 'scrollTop', { get: () => top, set: (next: number) => { top = next } })
  // Every list of hours is as tall as its hours, as a browser lays it out.
  let owner = Object.getPrototypeOf(body)
  while (owner && !Object.hasOwn(owner, 'getBoundingClientRect')) owner = Object.getPrototypeOf(owner)
  const measured = owner.getBoundingClientRect
  owner.getBoundingClientRect = function (this: HTMLElement) {
    const box = this.closest('.schedule') as HTMLElement | null
    if (!this.classList.contains('schedule-events') || !box) return measured.call(this)
    const height = (parseFloat(box.style.getPropertyValue('--schedule-to')) - parseFloat(box.style.getPropertyValue('--schedule-from'))) * HOUR
    return { left: 0, top: 0, width: 100, height, right: 100, bottom: height, x: 0, y: 0, toJSON() {} }
  }
  try {
    const handle = schedule(root, { ...base, events: daytime, from: 0, to: 24, work: [9, 18], value: { date: '2026-11-13', view: 'week' } })
    assert.equal(top, 8 * HOUR, 'an hour before the working day')
    top = 300
    handle.events = daytime
    assert.equal(top, 300, 'new events leave the reader where they are')
    // A browser that puts a scroller back at its top when its content is replaced, as WebKit does.
    const replace = body.replaceChildren.bind(body)
    body.replaceChildren = (...nodes: (Node | string)[]) => {
      replace(...nodes)
      top = 0
    }
    handle.events = daytime
    assert.equal(top, 300, 'and the body keeps its place through the rewrite')
    handle.value = { date: '2026-11-20', view: 'week' }
    assert.equal(top, 300, 'and so does another week')
    handle.value = { date: '2026-11-20', view: 'month' }
    assert.equal(top, 0, 'a month starts at its top')
    top = 120
    handle.value = { date: '2026-11-20', view: 'day' }
    assert.equal(top, 8 * HOUR)
    handle()
    // The hours reach the events: with the window that runs past midnight they are all twenty-four, without it
    // they start at eight. The hour at the top of the body stays there when the events change.
    const reaching = schedule(root, { ...base, events: team, from: 8, to: 18, work: [9, 18], value: { date: '2026-11-13', view: 'week' } })
    assert.equal(top, 8 * HOUR)
    top = 10 * HOUR
    reaching.events = daytime
    assert.equal(top, 2 * HOUR, 'ten o\'clock is two hours down a day that starts at eight')
    reaching.events = team
    assert.equal(top, 10 * HOUR, 'and ten hours down one that starts at midnight')
    reaching()
    assert.deepEqual(page.errors, [])
  } finally {
    owner.getBoundingClientRect = measured
  }
})

test('schedule: each day begins with a slot, one in the tab order, and the keys move it and its end', () => {
  const { page, heard, handle, slot, place } = editing()
  assert.equal(page.all('.schedule-slot').length, 7)
  assert.deepEqual(page.all('.schedule-slot[tabindex="0"]').map(each => each.closest('.schedule-day')!.getAttribute('data-value')), ['2026-11-13'])
  const friday = slot()
  assert.equal(friday.getAttribute('role'), 'slider')
  assert.equal(words(friday.getAttribute('aria-label')), 'New event, Friday, November 13, 2026')
  assert.equal(words(friday.getAttribute('aria-valuetext')), '9:00 AM – 10:00 AM')
  assert.deepEqual(place(friday), [9, 10])
  friday.focus()
  for (const [key, init, expected] of [
    ['ArrowDown', {}, [9.5, 10.5]], ['ArrowUp', {}, [9, 10]], ['PageDown', {}, [10, 11]], ['PageUp', {}, [9, 10]],
    ['ArrowDown', { shiftKey: true }, [9, 10.5]], ['ArrowUp', { shiftKey: true }, [9, 10]], ['ArrowUp', { shiftKey: true }, [9, 9.5]],
    ['ArrowUp', { shiftKey: true }, [9, 9.5]], ['Home', {}, [8, 8.5]], ['ArrowUp', {}, [8, 8.5]], ['End', {}, [17.5, 18]], ['ArrowDown', {}, [17.5, 18]],
  ] as const) {
    assert.equal(page.key(friday, key, init), true, key)
    assert.deepEqual(place(friday), expected, `${key}${'shiftKey' in init ? ' with Shift' : ''}`)
  }
  assert.equal(friday.getAttribute('aria-valuenow'), String(17.5 * 60))
  assert.equal(words(friday.getAttribute('aria-valuetext')), '5:30 PM – 6:00 PM')
  assert.equal(words(friday.querySelector('.schedule-time')!.textContent), '5:30 PM – 6:00 PM')

  // To the day beside it, with the same stretch; past the week, the week turns.
  page.key(friday, 'ArrowRight')
  assert.equal(page.document.activeElement, slot('2026-11-14'))
  assert.deepEqual(place(slot('2026-11-14')), [17.5, 18])
  assert.deepEqual(page.all('.schedule-slot[tabindex="0"]').length, 1)
  page.key(slot('2026-11-14'), 'ArrowRight')
  page.key(slot('2026-11-15'), 'ArrowRight')
  assert.deepEqual(handle.value, { date: '2026-11-16', view: 'week' })
  assert.equal(page.document.activeElement, slot('2026-11-16'))
  assert.deepEqual(place(slot('2026-11-16')), [17.5, 18])

  // Enter asks for an event there; the schedule itself adds nothing.
  page.key(slot('2026-11-16'), 'Enter')
  assert.deepEqual(heard, [{ type: 'create', detail: { start: '2026-11-16T17:30', end: '2026-11-16T18:00', allDay: false } }])
  assert.equal(handle.events.length, daytime.length)
  assert.deepEqual(page.errors, [])
})

test('schedule: a stretch that was asked for with the keys stays drawn until the page gives the events back', () => {
  const { page, heard, handle, slot } = editing()
  slot().focus()
  page.key(slot(), 'ArrowDown')
  page.key(slot(), 'Enter')
  assert.deepEqual(heard.pop(), { type: 'create', detail: { start: '2026-11-13T09:30', end: '2026-11-13T10:30', allDay: false } })
  assert.equal(slot().getAttribute('aria-busy'), 'true')
  // Saved: the page hands the events back with the new one, which stands where the slot was.
  handle.events = [...daytime, { id: 'new', title: 'Handover', start: '2026-11-13T09:30', end: '2026-11-13T10:30' }]
  assert.equal(page.all('.schedule-slot[aria-busy]').length, 0)
  const made = page.all<HTMLButtonElement>('.schedule-events button.schedule-event').find(button => button.value === 'new')!
  assert.deepEqual([made.style.getPropertyValue('--start'), made.style.getPropertyValue('--end')], ['9.5', '10.5'])
  assert.deepEqual(page.errors, [])
})

test('schedule: a drag over empty time marks a stretch and asks for an event; a click asks for an hour', async () => {
  const { page, heard, slot, place } = editing()
  const list = page.one<HTMLElement>('.schedule-day[data-value="2026-11-11"] .schedule-events')
  const x = 250
  // From 13:10 down to 14:50: the stretch starts on the step the press is in.
  page.pointer(list, 'pointerdown', { ...mouse(), clientX: x, clientY: (13.2 - 8) * HOUR })
  page.pointer(page.document, 'pointermove', { ...mouse(), clientX: x, clientY: (13.2 - 8) * HOUR + 2 })
  assert.equal(slot('2026-11-11').hasAttribute('aria-busy'), false, 'not yet a drag')
  page.pointer(page.document, 'pointermove', { ...mouse(), clientX: x, clientY: (14.9 - 8) * HOUR })
  assert.equal(slot('2026-11-11').getAttribute('aria-busy'), 'true')
  assert.deepEqual(place(slot('2026-11-11')), [13, 15])
  // Back above where it began: the stretch turns round its start.
  page.pointer(page.document, 'pointermove', { ...mouse(), clientX: x, clientY: (12 - 8) * HOUR })
  assert.deepEqual(place(slot('2026-11-11')), [12, 13.5])
  page.pointer(page.document, 'pointerup', { ...mouse(), buttons: 0, clientX: x, clientY: (12 - 8) * HOUR })
  assert.equal(heard.length, 0, 'asked once the release is over, so a dialog opened for it is not dismissed by it')
  await pause(5)
  assert.deepEqual(heard.pop(), { type: 'create', detail: { start: '2026-11-11T12:00', end: '2026-11-11T13:30', allDay: false } })
  assert.equal(page.document.activeElement, slot('2026-11-11'), 'the slot keeps focus for a dialog to give back')
  assert.equal(slot('2026-11-11').getAttribute('tabindex'), '0')
  // The stretch stays drawn while the page names it, in a dialog that has the focus.
  assert.equal(slot('2026-11-11').getAttribute('aria-busy'), 'true')
  assert.deepEqual(place(slot('2026-11-11')), [12, 13.5])
  page.document.body.append(Object.assign(page.document.createElement('button'), { id: 'outside' }))
  page.one<HTMLElement>('#outside').focus()
  assert.equal(slot('2026-11-11').getAttribute('aria-busy'), 'true', 'focus in the dialog leaves it')
  // Cancelled: the dialog closes and gives the focus back, and the slot rests.
  slot('2026-11-11').focus()
  assert.equal(slot('2026-11-11').hasAttribute('aria-busy'), false)

  // A click: an hour from the half hour it lands in. A tap is the same.
  for (const pointerType of ['mouse', 'touch']) {
    page.pointer(list, 'pointerdown', { ...mouse(), pointerType, clientX: x, clientY: (16.8 - 8) * HOUR })
    page.pointer(page.document, 'pointerup', { ...mouse(), pointerType, buttons: 0, clientX: x, clientY: (16.8 - 8) * HOUR })
    await pause(5)
    assert.deepEqual(heard.pop(), { type: 'create', detail: { start: '2026-11-11T16:30', end: '2026-11-11T17:30', allDay: false } })
  }
  // A finger that moves is scrolling: the browser takes the pointer back and nothing is asked.
  page.pointer(list, 'pointerdown', { ...mouse(), pointerType: 'touch', clientX: x, clientY: 100 })
  page.pointer(page.document, 'pointermove', { ...mouse(), pointerType: 'touch', clientX: x, clientY: 160 })
  assert.equal(slot('2026-11-11').hasAttribute('aria-busy'), false)
  page.pointer(page.document, 'pointercancel', { ...mouse(), pointerType: 'touch' })
  // Escape puts a drag back, and so does a mouse whose button is no longer down.
  page.pointer(list, 'pointerdown', { ...mouse(), clientX: x, clientY: 100 })
  page.pointer(page.document, 'pointermove', { ...mouse(), clientX: x, clientY: 200 })
  assert.equal(page.key(page.document, 'Escape'), true)
  assert.equal(slot('2026-11-11').hasAttribute('aria-busy'), false)
  page.pointer(page.document, 'pointerup', { ...mouse(), buttons: 0, clientX: x, clientY: 200 })
  page.pointer(list, 'pointerdown', { ...mouse(), clientX: x, clientY: 100 })
  page.pointer(page.document, 'pointermove', { ...mouse(), clientX: x, clientY: 200 })
  page.pointer(page.document, 'pointermove', { ...mouse(), buttons: 0, clientX: x, clientY: 220 })
  assert.equal(slot('2026-11-11').hasAttribute('aria-busy'), false)
  assert.equal(heard.length, 0)
  assert.deepEqual(page.errors, [])
})

test('schedule: a day of a month takes an all-day event where it is empty', () => {
  const { page, heard, handle } = editing(wide + view, { value: { date: '2026-11-13', view: 'month' } })
  page.click(page.all<HTMLButtonElement>('.schedule-date-number').find(number => number.value === '2026-11-18')!.closest('.schedule-date'))
  assert.deepEqual(heard, [{ type: 'create', detail: { start: '2026-11-18', end: '2026-11-19', allDay: true } }])
  assert.equal(handle.value.view, 'month')
})

test('schedule: Alt and the arrows move an event and its end, and the change is said', async () => {
  const { page, heard, handle } = editing()
  const review = () => page.one<HTMLButtonElement>('.schedule-events .schedule-event[value="review"]')
  const at = () => handle.events.find(event => event.id === 'review')!
  review().focus()
  assert.equal(page.key(review(), 'ArrowDown'), false, 'without Alt an arrow is the page\'s')
  assert.equal(page.key(review(), 'ArrowDown', { altKey: true }), true)
  assert.deepEqual([at().start, at().end], ['2026-11-13T10:30', '2026-11-13T12:00'])
  assert.deepEqual(heard.pop(), { type: 'move', detail: { id: 'review', event: team[1], start: '2026-11-13T10:30', end: '2026-11-13T12:00', previous: { start: '2026-11-13T10:00', end: '2026-11-13T11:30' } } })
  assert.equal(page.document.activeElement, review(), 'the event that was drawn again has focus')
  assert.equal(review().style.getPropertyValue('--start'), '10.5')
  await pause(450)
  assert.equal(words(page.one('.schedule-status').textContent), 'Moved: Design review, 10:30 AM – 12:00 PM, Friday, November 13, 2026')

  page.key(review(), 'ArrowLeft', { altKey: true })
  assert.deepEqual([at().start, at().end], ['2026-11-12T10:30', '2026-11-12T12:00'])
  assert.equal(review().closest('.schedule-day')!.getAttribute('data-value'), '2026-11-12')
  page.key(review(), 'ArrowUp', { altKey: true, shiftKey: true })
  assert.deepEqual([at().start, at().end], ['2026-11-12T10:30', '2026-11-12T11:30'])
  assert.equal(heard.pop()!.type, 'resize')
  page.key(review(), 'ArrowUp', { altKey: true, shiftKey: true })
  page.key(review(), 'ArrowUp', { altKey: true, shiftKey: true })
  assert.deepEqual([at().start, at().end], ['2026-11-12T10:30', '2026-11-12T11:00'], 'never shorter than a step')
  await pause(450)
  assert.equal(words(page.one('.schedule-status').textContent), 'Changed: Design review, 10:30 AM – 11:00 AM, Thursday, November 12, 2026')

  // Past the week the view follows the event.
  handle.value = { date: '2026-11-09', view: 'week' }
  for (let count = 0; count < 4; count++) page.key(review(), 'ArrowLeft', { altKey: true })
  assert.equal(at().start, '2026-11-08T10:30')
  assert.deepEqual(handle.value, { date: '2026-11-08', view: 'week' })
  assert.equal(page.document.activeElement, review())
  // Past midnight an event is a piece on each day, and it keeps its length.
  page.key(review(), 'ArrowDown', { altKey: true })
  assert.equal(lastingOf(at()), 30)
  assert.deepEqual(page.errors, [])
})
const lastingOf = (event: { start: string, end: string }) => (Date.parse(event.end + 'Z') - Date.parse(event.start + 'Z')) / 60000

test('schedule: a page may refuse a change, or keep the events itself and hand them back', async () => {
  const { page, root, handle } = editing()
  const review = () => page.one<HTMLButtonElement>('.schedule-events .schedule-event[value="review"]')
  let answer: 'refuse' | 'own' = 'refuse'
  let store = [...team]
  root.addEventListener('move', (event: any) => {
    event.preventDefault()
    if (answer === 'own') store = store.map(each => each.id === event.detail.id ? { ...each, start: event.detail.start, end: event.detail.end } : each)
  })
  review().focus()
  const before = review()
  page.key(review(), 'ArrowDown', { altKey: true })
  assert.equal(handle.events.find(event => event.id === 'review')!.start, '2026-11-13T10:00', 'refused: nothing moved')
  assert.equal(review(), before, 'and nothing was drawn again')
  await pause(450)
  assert.equal(page.one('.schedule-status').textContent, '')

  answer = 'own'
  page.key(review(), 'ArrowDown', { altKey: true })
  assert.equal(review(), before, 'the page has not drawn it yet')
  page.one<HTMLElement>('.schedule-view-next').focus()
  handle.events = store
  assert.equal(review().style.getPropertyValue('--start'), '10.5')
  assert.equal(page.document.activeElement, review(), 'when it arrives it takes focus')
  await pause(450)
  assert.match(words(page.one('.schedule-status').textContent)!, /^Moved: Design review, 10:30 AM – 12:00 PM, /)
  // Events set for another reason say nothing and move no focus.
  page.one<HTMLElement>('.schedule-view-next').focus()
  page.one('.schedule-status').textContent = ''
  handle.events = store
  await pause(450)
  assert.equal(page.one('.schedule-status').textContent, '')
  assert.equal(page.document.activeElement, page.one('.schedule-view-next'))
})

test('schedule: an event is carried by its body, across days, and by its lower edge to change its end', async () => {
  const { page, heard, handle, slot, place } = editing()
  const review = () => page.one<HTMLButtonElement>('.schedule-events .schedule-event[value="review"]')
  const at = () => handle.events.find(event => event.id === 'review')!
  // Friday is the fifth day, 400 to 500 across; the review runs from 10:00 to 11:30.
  const top = (10 - 8) * HOUR
  page.pointer(review(), 'pointerdown', { ...mouse(), clientX: 450, clientY: top + 10 })
  page.pointer(page.document, 'pointermove', { ...mouse(), clientX: 450, clientY: top + 10 + HOUR })
  assert.equal(review().getAttribute('aria-busy'), 'true')
  assert.equal(review().classList.contains('schedule-event-resizing'), false)
  assert.deepEqual(place(slot()), [11, 12.5], 'the slot shows where it would stand')
  assert.equal(slot().querySelector('.schedule-title')!.textContent, 'Design review')
  assert.equal(review().style.getPropertyValue('--start'), '10', 'the event itself stays until it is let go')
  // Over Wednesday, an hour and a half earlier.
  page.pointer(page.document, 'pointermove', { ...mouse(), clientX: 250, clientY: top + 10 - HOUR * 1.5 })
  assert.equal(slot().hasAttribute('aria-busy'), false)
  assert.deepEqual(place(slot('2026-11-11')), [8.5, 10])
  // It stays among the hours on show.
  page.pointer(page.document, 'pointermove', { ...mouse(), clientX: 250, clientY: top + 10 - HOUR * 5 })
  assert.deepEqual(place(slot('2026-11-11')), [8, 9.5])
  page.pointer(page.document, 'pointerup', { ...mouse(), buttons: 0, clientX: 250, clientY: 0 })
  assert.deepEqual([at().start, at().end], ['2026-11-11T08:00', '2026-11-11T09:30'])
  assert.equal(heard.pop()!.type, 'move')
  assert.equal(page.all('[aria-busy]').length, 0)
  assert.equal(slot('2026-11-11').querySelector('.schedule-title')!.textContent, 'New event', 'the slot is a slot again')
  // The click that ends the drag is not a press of the event.
  page.click(review())
  assert.equal(heard.length, 0)
  await pause(5)
  page.click(review())
  assert.equal(heard.pop()!.type, 'select')

  // By its lower edge: the end moves, and the event stays at least a step long.
  boxes(page)
  const bottom = (9.5 - 8) * HOUR
  page.pointer(review(), 'pointerdown', { ...mouse(), clientX: 250, clientY: bottom - 3 })
  page.pointer(page.document, 'pointermove', { ...mouse(), clientX: 250, clientY: bottom - 3 + HOUR })
  assert.ok(review().classList.contains('schedule-event-resizing'))
  assert.deepEqual(place(slot('2026-11-11')), [8, 10.5])
  page.pointer(page.document, 'pointermove', { ...mouse(), clientX: 250, clientY: 0 })
  assert.deepEqual(place(slot('2026-11-11')), [8, 8.5])
  page.pointer(page.document, 'pointerup', { ...mouse(), buttons: 0, clientX: 250, clientY: 0 })
  assert.deepEqual([at().start, at().end], ['2026-11-11T08:00', '2026-11-11T08:30'])
  assert.equal(heard.pop()!.type, 'resize')

  // Escape leaves it where it was, and says so; a finger never carries.
  boxes(page)
  page.pointer(review(), 'pointerdown', { ...mouse(), clientX: 250, clientY: 5 })
  page.pointer(page.document, 'pointermove', { ...mouse(), clientX: 250, clientY: 5 + HOUR })
  page.key(page.document, 'Escape')
  page.pointer(page.document, 'pointerup', { ...mouse(), buttons: 0, clientX: 250, clientY: 5 + HOUR })
  assert.equal(at().start, '2026-11-11T08:00')
  assert.equal(page.all('[aria-busy], .schedule-event-resizing').length, 0)
  await pause(450)
  assert.equal(page.one('.schedule-status').textContent, 'Design review is where it was')
  page.pointer(review(), 'pointerdown', { ...mouse(), pointerType: 'touch', clientX: 250, clientY: 5 })
  page.pointer(page.document, 'pointermove', { ...mouse(), pointerType: 'touch', clientX: 250, clientY: 5 + HOUR })
  assert.equal(page.all('[aria-busy]').length, 0)
  assert.equal(heard.filter(each => each.type !== 'select').length, 0)
  assert.deepEqual(page.errors, [])
})

test('schedule: detached while an event is held, nothing is left marked and nothing moves', () => {
  const { page, handle, heard } = editing()
  const review = page.one<HTMLButtonElement>('.schedule-events .schedule-event[value="review"]')
  page.pointer(review, 'pointerdown', { ...mouse(), clientX: 450, clientY: 110 })
  page.pointer(page.document, 'pointermove', { ...mouse(), clientX: 450, clientY: 200 })
  assert.equal(page.all('[aria-busy]').length, 2)
  handle()
  assert.equal(page.all('[aria-busy]').length, 0)
  page.pointer(page.document, 'pointerup', { ...mouse(), buttons: 0, clientX: 450, clientY: 200 })
  assert.equal(heard.length, 0)
})

test('schedule: events set from outside are drawn and say nothing', () => {
  const page = dom(wide + view)
  const heard: string[] = []
  for (const type of ['input', 'change', 'move', 'create']) page.document.body.addEventListener(type, () => heard.push(type))
  const handle = schedule(page.one('.schedule-view'), { ...base, events: team })
  assert.equal(page.all('.schedule-event[value="retro"]').length, 0)
  handle.events = [...team, { id: 'retro', title: 'Retro', start: '2026-11-13T17:00', end: '2026-11-13T17:45' }]
  assert.equal(handle.events.length, 5)
  assert.equal(page.all('.schedule-weeks .schedule-event[value="retro"]').length, 1)
  assert.deepEqual(heard, [])
})

test('scheduleLayout: an event that ends at midnight ends with its own day', () => {
  const late = { id: 'late', title: 'Late shift', start: '2026-11-12T22:00', end: '2026-11-13T00:00' }
  const layout = scheduleLayout({ date: '2026-11-12', view: 'week' }, { ...base, events: [late] })
  const [thursday, friday] = ['2026-11-12', '2026-11-13'].map(date => layout.days.find(day => day.date === date)!)
  assert.deepEqual(thursday.items.map(item => [item.start, item.end, item.continues]), [[22, 24, false]], 'whole, so its lower edge changes its end')
  assert.deepEqual([friday.items.length, friday.count], [0, 0], 'and nothing of it stands at the start of the day after')
  assert.deepEqual([layout.from, layout.to], [8, 24], 'nor do the hours reach back to midnight for it')
})

test('schedule: the line of now comes with the hours on show and goes with them', () => {
  mock.timers.enable({ apis: ['Date', 'setInterval'], now: new Date(2026, 10, 13, 7, 30) })
  try {
    const page = dom(wide + view)
    const detach = schedule(page.one('.schedule-view'), { locale: 'en-US', weekStart: 1, events: daytime, from: 8, to: 18, value: { date: '2026-11-13', view: 'week' } })
    const box = page.one<HTMLElement>('.schedule')
    assert.equal(box.classList.contains('schedule-now'), false, 'half past seven is before the hours')
    mock.timers.tick(60 * 60000)
    assert.equal(box.classList.contains('schedule-now'), true)
    assert.equal(box.style.getPropertyValue('--now'), '8.5')
    mock.timers.tick(10 * 60 * 60000)
    assert.equal(box.classList.contains('schedule-now'), false, 'half past six is after them')
    detach()
  } finally {
    mock.timers.reset()
  }
})

test('schedule: events set while something in the body has focus leave focus on what stands in its place', () => {
  const { page, handle, slot } = editing()
  const other = [...daytime, { id: 'retro', title: 'Retro', start: '2026-11-13T17:00', end: '2026-11-13T17:45' }]
  const active = () => page.document.activeElement as unknown as HTMLElement
  const review = () => page.one<HTMLButtonElement>('.schedule-events .schedule-event[value="review"]')
  review().focus()
  handle.events = other
  assert.ok(active() === review(), 'an event, by its id')
  slot().focus()
  handle.events = daytime
  assert.ok(active() === slot(), 'a slot, by its day')
  handle.value = { date: '2026-11-13', view: 'month' }
  assert.ok(active() === page.document.body, 'a view without it has nothing to give focus to')
  const number = () => page.one<HTMLButtonElement>('.schedule-date-number[value="2026-11-13"]')
  number().focus()
  handle.events = other
  assert.ok(active() === number(), 'a day, by its date')
  handle()

  const many = schedule(page.one('.schedule-view'), { ...base, lanes: 1, events: daytime, value: { date: '2026-11-13', view: 'month' } })
  page.one<HTMLElement>('.schedule-more').focus()
  many.events = other
  assert.ok(active() === page.one('.schedule-more'), 'a day\'s more button, by the day')
  page.one<HTMLElement>('.schedule-week .popover .schedule-event').focus()
  many.events = daytime
  assert.ok(active() === page.one('.schedule-more'), 'and the list it opened, which closes, gives it back to the button')
})

test('schedule: the hours that scroll under a held event are part of the way it goes', () => {
  const { page, handle, slot, place } = editing()
  const review = () => page.one<HTMLButtonElement>('.schedule-events .schedule-event[value="review"]')
  const top = (10 - 8) * HOUR
  page.pointer(review(), 'pointerdown', { ...mouse(), clientX: 450, clientY: top + 10 })
  page.pointer(page.document, 'pointermove', { ...mouse(), clientX: 450, clientY: top + 20 })
  // The wheel turns: the body scrolls two hours on, so the lists stand two hours higher.
  for (const list of page.all<HTMLElement>('.schedule-events')) {
    const box = list.getBoundingClientRect()
    list.getBoundingClientRect = () => ({ ...box, top: box.top - 2 * HOUR, bottom: box.bottom - 2 * HOUR, y: box.y - 2 * HOUR }) as DOMRect
  }
  page.pointer(page.document, 'pointermove', { ...mouse(), clientX: 450, clientY: top + 10 })
  assert.deepEqual(place(slot()), [12, 13.5])
  page.pointer(page.document, 'pointerup', { ...mouse(), buttons: 0, clientX: 450, clientY: top + 10 })
  assert.equal(handle.events.find(event => event.id === 'review')!.start, '2026-11-13T12:00')
})

test('schedule: an event shorter than a step is not made longer by a key or a press that shortens it', () => {
  const { page, heard, handle } = editing()
  const standup = () => page.one<HTMLButtonElement>('.schedule-events .schedule-event[value="standup"]')
  const end = () => handle.events.find(event => event.id === 'standup')!.end
  page.key(standup(), 'ArrowUp', { altKey: true, shiftKey: true })
  assert.equal(end(), '2026-11-13T09:15')
  assert.equal(heard.length, 0)
  page.key(standup(), 'ArrowDown', { altKey: true, shiftKey: true })
  assert.equal(end(), '2026-11-13T09:45')
})

test('schedule: every event beside a day of the month is owned by one gridcell of its row', () => {
  const page = dom(wide + view)
  schedule(page.one('.schedule-view'), { ...base, lanes: 1, events: team })
  let beside = 0
  for (const week of page.all('.schedule-week')) {
    const owned = [...week.children].filter(each => each.getAttribute('role') === 'gridcell').flatMap(cell => cell.getAttribute('aria-owns')?.split(' ') ?? [])
    // What is not a cell is a child of the row in the markup alone: a cell of the same row takes it in.
    for (const button of [...week.children].filter(each => each.matches('button'))) {
      beside++
      assert.equal(owned.filter(id => id === button.id).length, 1, `${button.getAttribute('aria-label')} belongs to one day`)
    }
    assert.ok(owned.every(id => week.contains(page.document.getElementById(id) as unknown as Element)))
  }
  assert.ok(beside >= 5)
})

test('scheduleLayout: a day of a month counts the event that ran past midnight into it, as its list does', () => {
  const layout = scheduleLayout({ date: '2026-11-14', view: 'month' }, { ...base, events: [{ id: 'night', title: 'Deploy', start: '2026-11-13T22:00', end: '2026-11-14T02:00' }] })
  const cell = layout.weeks.flatMap(week => week.days).find(day => day.date === '2026-11-14')!
  assert.equal(cell.count, 1)
  assert.equal(cell.summary, layout.selected!.summary)
})

test('schedule: an event that still touches a day on show leaves the view there; one carried onto a hidden day takes it along', () => {
  const night = { id: 'night', title: 'Deploy', start: '2026-11-13T22:00', end: '2026-11-14T02:00' }
  const { page, handle } = editing(undefined, { events: [night], value: { date: '2026-11-14', view: 'day' } })
  const event = () => page.one<HTMLButtonElement>('.schedule-events .schedule-event[value="night"]')
  event().focus()
  page.key(event(), 'ArrowDown', { altKey: true })
  assert.equal(handle.events[0].end, '2026-11-14T02:30')
  assert.deepEqual(handle.value, { date: '2026-11-14', view: 'day' })
  assert.equal(page.document.activeElement, event())

  // A narrow week draws the selected day alone.
  handle.value = { date: '2026-11-13', view: 'week' }
  const narrow = page.document.createElement('style')
  narrow.textContent = '.schedule-day:not([data-value="2026-11-13"]) .schedule-events { display: none }'
  page.document.head.append(narrow)
  handle.events = [{ id: 'review', title: 'Review', start: '2026-11-13T10:00', end: '2026-11-13T11:00' }]
  const review = page.one<HTMLButtonElement>('.schedule-events .schedule-event[value="review"]')
  review.focus()
  page.key(review, 'ArrowLeft', { altKey: true })
  assert.deepEqual(handle.value, { date: '2026-11-12', view: 'week' })
})

test('schedule: a change a page takes itself brings the view along, and leaves focus with a reader who has gone on', () => {
  const { page, root, handle } = editing('<input id="elsewhere">' + wide + view, { value: { date: '2026-11-13', view: 'day' } })
  const review = () => page.one<HTMLButtonElement>('.schedule-events .schedule-event[value="review"]')
  let asked: any
  const changes: string[] = []
  root.addEventListener('move', (event: any) => { event.preventDefault(); asked = event.detail })
  root.addEventListener('change', () => changes.push(handle.value.date))
  const take = () => handle.events.map(each => each.id === asked.id ? { ...each, start: asked.start, end: asked.end } : each)
  review().focus()
  page.key(review(), 'ArrowRight', { altKey: true })
  handle.events = take()
  assert.deepEqual(handle.value, { date: '2026-11-14', view: 'day' })
  assert.deepEqual(changes, ['2026-11-14'])
  assert.equal(page.document.activeElement, review())

  page.key(review(), 'ArrowDown', { altKey: true })
  const later = take()
  page.one('#elsewhere').focus()
  handle.events = later
  assert.equal(page.document.activeElement, page.one('#elsewhere'), 'an answer that comes late takes no focus from a field')
})

test('schedule: the events already on show, given again, end no drag and answer no stretch', () => {
  const { page, handle, slot } = editing()
  const review = page.one<HTMLButtonElement>('.schedule-events .schedule-event[value="review"]')
  page.pointer(review, 'pointerdown', { ...mouse(), clientX: 450, clientY: 110 })
  page.pointer(page.document, 'pointermove', { ...mouse(), clientX: 450, clientY: 110 + HOUR })
  handle.events = handle.events.map(each => ({ ...each }))
  assert.equal(review.getAttribute('aria-busy'), 'true')
  page.pointer(page.document, 'pointerup', { ...mouse(), buttons: 0, clientX: 450, clientY: 110 + HOUR })
  assert.equal(handle.events.find(event => event.id === 'review')!.start, '2026-11-13T11:00')
  page.key(slot(), 'Enter')
  handle.events = handle.events.map(each => ({ ...each }))
  assert.equal(slot().getAttribute('aria-busy'), 'true')
})

test('schedule: a drag that is let go puts the slot back where it stood', () => {
  const { page, slot, place } = editing()
  const before = place(slot())
  const says = slot().getAttribute('aria-valuetext')
  const review = page.one<HTMLButtonElement>('.schedule-events .schedule-event[value="review"]')
  page.pointer(review, 'pointerdown', { ...mouse(), clientX: 450, clientY: 110 })
  page.pointer(page.document, 'pointermove', { ...mouse(), clientX: 450, clientY: 110 + HOUR * 3 })
  assert.notDeepEqual(place(slot()), before)
  page.key(page.document, 'Escape')
  assert.deepEqual(place(slot()), before)
  assert.equal(slot().getAttribute('aria-valuetext'), says)
})

test('schedule: two presses pick an event up without a drag, and the next press on the hours puts it there', async () => {
  const { page, heard, handle, slot, place } = editing()
  const review = () => page.one<HTMLButtonElement>('.schedule-events .schedule-event[value="review"]')
  const at = () => { const { start, end } = handle.events.find(event => event.id === 'review')!; return [start, end] }
  const list = (date: string) => page.one<HTMLElement>(`.schedule-day[data-value="${date}"] .schedule-events`)
  const top = (10 - 8) * HOUR
  page.press(review(), 450, top + 10)
  assert.deepEqual(heard.map(({ type }) => type), ['select'], 'one press is a press of the event')
  assert.equal(review().hasAttribute('aria-busy'), false)
  page.press(review(), 450, top + 10, { pointerType: 'touch' })
  assert.equal(review().getAttribute('aria-busy'), 'true')
  assert.equal(page.document.activeElement, review())
  assert.equal(heard.length, 1, 'the second press does not press it again')
  // A pointer that hovers sees the stretch it would take.
  page.pointer(page.document, 'pointermove', { ...mouse(), buttons: 0, clientX: 250, clientY: top + 10 + HOUR })
  assert.deepEqual(place(slot('2026-11-11')), [11, 12.5])
  page.press(list('2026-11-11'), 250, top + 10 - HOUR)
  assert.deepEqual(at(), ['2026-11-11T09:00', '2026-11-11T10:30'])
  assert.deepEqual(heard.map(({ type }) => type), ['select', 'move'], 'and asks for no new event')
  assert.equal(page.all('[aria-busy]').length, 0)

  // By its lower edge, its end; onto a place the event covers now.
  boxes(page)
  const bottom = (10.5 - 8) * HOUR
  page.press(review(), 250, bottom - 3)
  page.press(review(), 250, bottom - 3)
  assert.ok(review().classList.contains('schedule-event-resizing'))
  page.press(review(), 250, bottom - 3 - HOUR / 2)
  assert.deepEqual(at(), ['2026-11-11T09:00', '2026-11-11T10:00'])

  // Escape leaves it where it is, and says so; so does a control outside the hours, which works as it does.
  boxes(page)
  heard.length = 0
  page.press(review(), 250, HOUR + 5)
  page.press(review(), 250, HOUR + 5)
  assert.equal(page.key(review(), 'Escape'), true)
  assert.equal(page.all('[aria-busy], .schedule-event-resizing').length, 0)
  await pause(450)
  assert.equal(page.one('.schedule-status').textContent, 'Design review is where it was')
  page.press(review(), 250, HOUR + 5)
  page.press(review(), 250, HOUR + 5)
  page.press(page.one('.schedule-view-next'), 700, -40)
  assert.deepEqual(handle.value, { date: '2026-11-20', view: 'week' })
  assert.deepEqual(at(), ['2026-11-11T09:00', '2026-11-11T10:00'])
  assert.deepEqual(page.errors, [])
})

test('schedule: a schedule that is not edited picks no event up', () => {
  const { page } = editing(undefined, { editable: false })
  const review = page.one<HTMLButtonElement>('.schedule-events .schedule-event[value="review"]')
  page.press(review, 450, 110)
  page.press(review, 450, 110)
  assert.equal(review.hasAttribute('aria-busy'), false)
})
