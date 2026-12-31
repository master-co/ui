/**
 * Schedule: a schedule a reader works, by the day, the week, the month or as an agenda.
 *
 * `scheduleLayout()` turns events into what each view shows, as data: the weeks of a month with each event's
 * lane and the days that hold more than the lanes do, the hours of a few days with each event's place among the
 * events it overlaps, the all-day band, and the agenda's days. It reads no element and measures nothing, so a
 * server, a framework and this script lay out the same events the same way.
 *
 * `schedule()` drives a `schedule-view`: previous, today and next (`schedule-view-previous`,
 * `schedule-view-today`, `schedule-view-next`) move by the view's period, the radios in `schedule-view-switch`
 * choose the view, and a day's number (`schedule-date-number`) opens that day. It names the period in
 * `schedule-view-title`, which the page marks `aria-live="polite"`, and writes the period into
 * `schedule-view-body` with the contract's classes. Give `draw`, and it writes neither: it calls `draw` with the
 * value and a renderer writes the same from `scheduleLayout()`. An event is the page's: a link when it has an
 * `href`, otherwise a button whose `value` is its id; pressing one dispatches a bubbling `select` CustomEvent
 * from the root with the event in `detail.event`, its id in `detail.id` and the button in `detail.element`.
 *
 * The value is `{ date, view }`: the day the view is about, as `YYYY-MM-DD`, and which view. That day is the
 * selected one: in a month its cell says `aria-selected="true"`, in a week its number says
 * `aria-pressed="true"`. The reader's moves dispatch a bubbling `input` and `change` from the root; setting the
 * returned function's `value` dispatches nothing. Its `events` are the events on show: set them to draw others,
 * which dispatches nothing either.
 *
 * A month the script writes is a grid, `role="grid"` on `schedule-weeks`: one day's number is in the tab order
 * and the arrow keys move the selected day, Home and End to the ends of its week, PageUp and PageDown by a
 * month, with Shift by a year. Each cell owns the events that start on it, with `aria-owns`, so they are read
 * with their day and Tab goes on from a day to its events. In a month narrow enough that the stylesheet shows
 * `schedule-selected`, the selected day's list under the weeks, a press on a number selects that day; in a wider
 * one it opens the day. A week narrow enough that the stylesheet shows one day works the same way: a press on a
 * heading's number shows that day.
 *
 * On the hours, the line of now is `schedule-now` with `--now`, written when today is on show and kept true
 * every half minute; `work` tints the hours outside it through `--schedule-work-from` and `--schedule-work-to`,
 * and `timeZone` names the zone in `schedule-zone` and is the zone today and now are read in.
 *
 * With `editable`, each day's list begins with a `schedule-slot`, a `role="slider"` that stands for a stretch of
 * empty time; one of them is in the tab order. ArrowUp and ArrowDown move it a `step`, PageUp and PageDown an
 * hour, Home and End to the first and the last hour shown, Shift with ArrowUp or ArrowDown moves its end, and
 * ArrowLeft and ArrowRight go to the day beside it, as the days are seen. Enter or Space dispatches a bubbling
 * `create` CustomEvent from the root with `detail.start`, `detail.end` and `detail.allDay`. A mouse or a pen
 * dragged over empty time marks the stretch in the slot, which says `aria-busy="true"` meanwhile, and the release
 * dispatches the same `create`, once its own events are over, so a dialog opened for it stays open; a click or
 * a tap creates an hour where it lands. A finger that moves scrolls. A slot that was asked for stays
 * `aria-busy="true"`, and so drawn, while a dialog names it: until `events` is set to others, or focus, a press or
 * a key comes back to the schedule.
 * A click on the empty part of a day of a month creates an all-day event there.
 *
 * An event on the hours is carried by a mouse or a pen: by its body to move it, across days too, by its
 * lower edge to change when it ends. Held, the event says `aria-busy="true"`, and `schedule-event-resizing`
 * while its end is held, and the slot of the day it is over shows the stretch it would take. With the keys, on
 * the event: Alt with ArrowUp or ArrowDown moves it a step, Alt with ArrowLeft or ArrowRight a day, and Alt and
 * Shift with ArrowUp or ArrowDown move its end. A committed change dispatches a bubbling, cancelable `move` or
 * `resize` CustomEvent from the root, with the event in `detail.event`, its id in `detail.id`, the times it
 * would take in `detail.start` and `detail.end`, and the ones it has in `detail.previous`. Unless the event is
 * cancelled the script takes the new times into its own copy of the events and draws them. A page that keeps
 * the events itself cancels it and sets `events`; one that refuses the change cancels it and sets nothing. When
 * the event arrives with other times, the script gives it focus again and says where it is now in the
 * `schedule-status` region, a `role="status"` inside the root or right after it. Escape, or a pointer the
 * browser takes back, leaves the event where it was.
 *
 * Dragging is never the only way. Two presses on an event, by a mouse, a pen or a finger, pick it up, by its lower
 * edge its end, and the next press on the hours puts it there, as far as a drag between the two would have. It says
 * `aria-busy="true"` as in a drag, and a pointer that hovers sees the stretch it would take. A press on the same
 * spot, a press outside the hours, Escape and focus that leaves the event let go of it. The first of the two
 * presses is a press of the event and dispatches its `select`: a page that opens a dialog for it, which the second
 * press never reaches, gives the dialog fields for the times.
 *
 * This part reads boxes, as a gantt does: where the pointer is on a day's hours, and which day it is over. It
 * writes only `--start`, `--end` and `--now`.
 *
 * Days are local and Gregorian, kept at noon so no daylight-saving change moves one, and days are counted with
 * the calendar, never by adding hours. An all-day event's `start` and `end` are days (`YYYY-MM-DD`); another's
 * are local times (`YYYY-MM-DDTHH:mm`), already in the zone the schedule is shown in. `end` is exclusive: an
 * all-day event on the 13th alone ends on the 14th. The hours are a clock's: every day has twenty-four of them,
 * the day the clocks change too, and a move keeps an event as long on the clock as it was. Converting between
 * zones and repeating events are the application's to resolve before the events arrive here.
 */
import { lift, pressed, treeOf } from './internal.js'

/**
 * @typedef {object} ScheduleEvent
 * @property {string} id What the event is known by; it stays the same when the event moves.
 * @property {string} title
 * @property {string} start `YYYY-MM-DD` for an all-day event, `YYYY-MM-DDTHH:mm` for another.
 * @property {string} end Exclusive, in the same form as `start`.
 * @property {boolean} [allDay]
 * @property {string} [category] A palette name for its category class, such as `blue` for `category-blue`.
 * @property {string} [href] Where the event opens. Without one, the event is a button.
 */

/**
 * @typedef {'day' | 'week' | 'month' | 'agenda'} ScheduleViewName
 * @typedef {{ date: string, view: ScheduleViewName }} ScheduleValue
 */

/**
 * @typedef {object} ScheduleMessages What the schedule writes, in the page's language.
 * @property {string} [allDay] The name of the all-day band and of an all-day event's time. `All day` by default.
 * @property {(count: number) => string} [more] The button for a day's other events. `+3 more` by default.
 * @property {(count: number, day: string) => string} [moreLabel] Its accessible name. `3 more events, <day>` by default.
 * @property {(count: number) => string} [events] A day's count, read with its number. `3 events` by default.
 * @property {string} [empty] What an agenda with no events says, and a selected day with none. `No events` by default.
 * @property {(time: string) => string} [from] In a list of a day's events, the time of one that starts that day and
 *   runs past midnight. `From 10:00 PM` by default.
 * @property {(time: string) => string} [until] The same on the day it ends. `Until 1:00 AM` by default.
 * @property {(title: string, day: string, days: string) => string} [dayOf] In a week that shows one day, what the
 *   all-day band writes for an event of several days. `Hiring week · day 1 of 5` by default.
 * @property {string} [slot] The name of a stretch of empty time, read before its day. `New event` by default.
 * @property {(label: string) => string} [moved] What the status region says once an event has moved, given its
 *   name and when it now is.
 * @property {(label: string) => string} [resized] The same once its end has moved.
 * @property {(title: string) => string} [cancelled] What it says of a drag that Escape put back.
 */

/**
 * @typedef {object} ScheduleOptions
 * @property {ScheduleEvent[]} [events]
 * @property {ScheduleValue} [value] The day and the view to show first. Today's month by default.
 * @property {string} [today] Today, as `YYYY-MM-DD`, or with the time, `YYYY-MM-DDTHH:mm`, which is where the line
 *   of now stands. Give it when the schedule is rendered on a server. Without it today and now are the clock's,
 *   in `timeZone`, and the line follows it.
 * @property {string} [locale] A BCP 47 tag for the names. The `lang` the schedule stands in by default.
 * @property {number} [weekStart] The first day of a week, 0 for Sunday to 6 for Saturday. The locale's own by default.
 * @property {number} [lanes] How many events a day of a month shows before the rest go behind its more button. 3 by default.
 * @property {number} [from] The first hour a day or a week shows at least. 8 by default.
 * @property {number} [to] The last hour a day or a week shows at least. 18 by default.
 * @property {[from: number, to: number]} [work] The working hours, such as `[9, 18]`: the hours outside them, and
 *   the days the locale's week ends with, are tinted. None by default.
 * @property {string} [timeZone] The IANA zone the events' times are in, such as `Asia/Taipei`. It is named beside
 *   the hours, and today and now are read in it. The times themselves are never converted.
 * @property {number} [shortest] The least an event is drawn as on the hours, in minutes, so a short one keeps a
 *   line for its title: at 48px an hour a line needs 24 minutes. 30 by default; 15 draws a quarter of an hour
 *   at its own length, 9px tall and without a word.
 * @property {number} [step] What a slot, a move and a new end snap to, in minutes. 30 by default.
 * @property {boolean} [editable] Whether empty time takes a new event and the events on the hours move.
 * @property {ScheduleMessages} [messages]
 * @property {(value: ScheduleValue) => void} [draw] Takes over writing the title and the body.
 */

/**
 * @typedef {object} ScheduleItem An event as one view shows it: a piece of it, in a lane or on the hours.
 * @property {ScheduleEvent} event
 * @property {string} id
 * @property {string} title
 * @property {string} label Its accessible name: the title and when it is, in words.
 * @property {string} time The time shown beside the title, or empty.
 * @property {boolean} allDay
 * @property {boolean} plain A short event in a month or a list: a dot, not a sheet.
 * @property {boolean} continued It began before this row or this day.
 * @property {boolean} continues It goes on after this row or this day.
 * @property {number} column In a lane: the day it starts on in its row, from 1.
 * @property {number} span In a lane: how many days it covers in its row.
 * @property {number} lane In a lane: its lane, from 0.
 * @property {number} start On the hours: where it begins, in hours.
 * @property {number} end On the hours: where it ends, in hours.
 * @property {number} lanes On the hours: how many events stand side by side where it does.
 * @property {boolean} day In the all-day band: the selected day's own piece, across the band.
 * @property {string} classes Its classes beyond `schedule-event`, as the contract names them.
 */

/**
 * @typedef {object} ScheduleDay
 * @property {string} date `YYYY-MM-DD`.
 * @property {string} text Its number.
 * @property {string} label The whole date, in words.
 * @property {string} summary The whole date and how many events it holds, for its number's accessible name.
 * @property {string} heading A short name for a column heading, such as `Thu 13`.
 * @property {string} weekday The short name of its weekday, such as `Thu`.
 * @property {boolean} today
 * @property {boolean} selected The day the value names.
 * @property {boolean} off A day the locale's week ends with, when `work` is given.
 * @property {boolean} outside A day of a month before or after.
 * @property {number} count How many events it holds.
 * @property {number} hidden How many of them are behind its more button.
 * @property {ScheduleItem[]} items In a month, the pieces that start in it on a shown lane; in a list, all of its events.
 * @property {ScheduleItem[]} all Every event it holds, for its more button's list.
 */

/**
 * @typedef {object} ScheduleLayout
 * @property {ScheduleValue} value
 * @property {string} title The period, as the locale writes it.
 * @property {string} today
 * @property {string} previous The value's date one period back.
 * @property {string} next The value's date one period on.
 * @property {{ name: string, short: string }[]} weekdays
 * @property {{ days: ScheduleDay[], lanes: number }[]} weeks A month's weeks.
 * @property {ScheduleDay[]} days A day's or a week's days, with their events on the hours in `items`.
 * @property {ScheduleItem[]} allDay The all-day band's events of a day or a week.
 * @property {ScheduleItem[]} allDaySelected In a week, the selected day's events of the band, each across the
 *   whole band and named with its day among its days: what a week that shows one day shows in place of the
 *   week's strip. Empty in a day, whose band is that already.
 * @property {number} from The first hour shown.
 * @property {number} to The last hour shown.
 * @property {string[]} rail The labels of the hours, from `from` to `to`.
 * @property {ScheduleDay[]} agenda The agenda's days that hold an event, with their events in `items`.
 * @property {ScheduleDay | null} selected In a month, the selected day with all of its events in `items`.
 * @property {number | null} now The hour of now, such as 13.5, when today is among the days on the hours and now
 *   is among the hours shown.
 * @property {[from: number, to: number] | null} work The working hours, when they were given.
 * @property {{ id: string, label: string, name: string } | null} zone The zone the hours are in, when it was
 *   given: its short name, such as `GMT+8`, and its name in words.
 * @property {Required<Pick<ScheduleMessages, 'allDay' | 'empty'>>} words
 */

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/** @param {number} number @param {number} [length] */
const pad = (number, length = 2) => String(number).padStart(length, '0')

/** @param {number} year @param {number} month @param {number} date */
function noon(year, month, date) {
  const result = new Date(2000, 0, 1, 12)
  result.setFullYear(year, month, date)
  return result
}

/** @param {Date} date */
const iso = (date) => `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

/** @param {unknown} text */
function day(text) {
  const match = typeof text === 'string' && /^(\d{4})-(\d{2})-(\d{2})/.exec(text)
  if (!match) return null
  const date = noon(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return iso(date) === match[0] ? date : null
}

/** A local time as its day and its minute of the day. @param {unknown} text */
function moment(text) {
  const date = day(text)
  if (!date) return null
  const match = /T(\d{2}):(\d{2})/.exec(/** @type {string} */ (text))
  return { date, minutes: match ? Math.min(1440, Number(match[1]) * 60 + Number(match[2])) : 0 }
}

/** @param {Date} date @param {number} days */
const shift = (date, days) => noon(date.getFullYear(), date.getMonth(), date.getDate() + days)
/** Calendar days from one day to another; noon to noon, so a daylight-saving hour never tips it. @param {Date} from @param {Date} to */
const between = (from, to) => Math.round((to.getTime() - from.getTime()) / 864e5)

/** @param {Date} date @param {number} count */
function months(date, count) {
  const year = date.getFullYear()
  const month = date.getMonth() + count
  return noon(year, month, Math.min(date.getDate(), noon(year, month + 1, 0).getDate()))
}

/** @param {string | undefined} locale */
function firstDay(locale) {
  try {
    const info = /** @type {any} */ (new Intl.Locale(locale ?? new Intl.DateTimeFormat().resolvedOptions().locale))
    return (info.getWeekInfo?.() ?? info.weekInfo).firstDay % 7
  } catch {
    return 1
  }
}

/** The days a locale's week ends with, 0 for Sunday to 6 for Saturday. @param {string | undefined} locale */
function weekend(locale) {
  try {
    const info = /** @type {any} */ (new Intl.Locale(locale ?? new Intl.DateTimeFormat().resolvedOptions().locale))
    return /** @type {number[]} */ ((info.getWeekInfo?.() ?? info.weekInfo).weekend).map((each) => each % 7)
  } catch {
    return [6, 0]
  }
}

/**
 * The time on the clock now, as its day and its minute: in a zone, or in the browser's own.
 * @param {string | undefined} timeZone
 */
function present(timeZone) {
  const date = new Date()
  if (timeZone) {
    try {
      /** @type {Record<string, string>} */
      const read = {}
      const parts = new Intl.DateTimeFormat('en-US', { calendar: 'gregory', numberingSystem: 'latn', timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date)
      for (const part of parts) read[part.type] = part.value
      return { date: `${pad(Number(read.year), 4)}-${read.month}-${read.day}`, minutes: Number(read.hour) * 60 + Number(read.minute) }
    } catch {
      // A zone the browser does not know: its own clock.
    }
  }
  return { date: iso(noon(date.getFullYear(), date.getMonth(), date.getDate())), minutes: date.getHours() * 60 + date.getMinutes() }
}

/**
 * A zone as it is named beside the hours: its offset, and its name in words.
 * @param {string} timeZone @param {string | undefined} locale @param {Date} date
 */
function zoneOf(timeZone, locale, date) {
  /** @param {string} style */
  const name = (style) => {
    try {
      return new Intl.DateTimeFormat(locale, /** @type {any} */ ({ timeZone, timeZoneName: style })).formatToParts(date).find((part) => part.type === 'timeZoneName')?.value
    } catch {
      return undefined
    }
  }
  const written = name('shortOffset') ?? name('short')
  // The rail is 3rem wide and holds five characters whatever their widths. A longer offset, "GMT+10", "GMT+5:30"
  // or a language's longer word for GMT, keeps its sign and its figures, "+5:30": what tells one zone from another.
  const label = written && written.length > 5 ? written.match(/[+\-\u2212][\p{Nd}:.]+/u)?.[0] ?? written : written
  return label ? { id: timeZone, label, name: name('longGeneric') ?? name('long') ?? timeZone } : null
}

/** A local time as the events write it. @param {Date} date @param {number} minutes */
const stamp = (date, minutes) => `${iso(date)}T${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`

/**
 * A local time some days and minutes on, counted with the calendar and the clock: a day the clocks change is
 * still twenty-four hours here.
 * @param {string} text @param {number} days @param {number} minutes
 */
function later(text, days, minutes) {
  const from = moment(text)
  if (!from) return text
  const total = from.minutes + minutes
  const carry = Math.floor(total / 1440)
  return stamp(shift(from.date, days + carry), total - carry * 1440)
}

/** The minutes from one local time to another, on the clock. @param {string} start @param {string} end */
function lasting(start, end) {
  const from = moment(start)
  const to = moment(end)
  return from && to ? between(from.date, to.date) * 1440 + to.minutes - from.minutes : 0
}

/** @param {string | undefined} tag */
function canonical(tag) {
  try {
    return Intl.getCanonicalLocales(tag)[0]
  } catch {
    return undefined
  }
}

/** Whether two lists hold the same events, in what the schedule draws of them. @param {ScheduleEvent[]} one @param {ScheduleEvent[]} other */
const alike = (one, other) => one.length === other.length && one.every((each, index) => {
  const beside = other[index]
  return each === beside || (/** @type {const} */ (['id', 'title', 'start', 'end', 'allDay', 'category', 'href'])).every((name) => each[name] === beside[name])
})

const views = /** @type {ScheduleViewName[]} */ (['day', 'week', 'month', 'agenda'])

/**
 * A value as the schedule reads it: a real day and a known view.
 * @param {Partial<ScheduleValue> | null | undefined} value @param {string} today
 * @returns {ScheduleValue}
 */
function settle(value, today) {
  const date = day(value?.date) ? /** @type {string} */ (value?.date).slice(0, 10) : today
  const view = views.includes(/** @type {ScheduleViewName} */ (value?.view)) ? /** @type {ScheduleViewName} */ (value?.view) : 'month'
  return { date, view }
}

/**
 * The value's date one period away.
 * @param {ScheduleValue} value @param {number} step
 */
function turn(value, step) {
  const date = /** @type {Date} */ (day(value.date))
  if (value.view === 'day') return iso(shift(date, step))
  if (value.view === 'week') return iso(shift(date, step * 7))
  return iso(months(date, step))
}

/**
 * Each event's first and last day, and whether it keeps to the hours of a day.
 * @param {ScheduleEvent} event
 */
function span(event) {
  if (event.allDay) {
    const first = day(event.start)
    if (!first) return null
    const end = day(event.end)
    const last = end && end > first ? shift(end, -1) : first
    return { event, first, last, from: 0, to: 1440, timed: false, long: true }
  }
  const from = moment(event.start)
  if (!from) return null
  let to = moment(event.end)
  if (!to || to.date < from.date || (iso(to.date) === iso(from.date) && to.minutes < from.minutes)) to = { date: from.date, minutes: from.minutes }
  // An event that ends at midnight ends with the day before.
  const last = to.minutes === 0 && to.date > from.date ? shift(to.date, -1) : to.date
  const length = between(from.date, to.date) * 1440 + to.minutes - from.minutes
  return { event, first: from.date, last, from: from.minutes, to: to.minutes, timed: true, long: length >= 1440, fromDate: from.date, toDate: to.date }
}

/**
 * Lay events out for a view: the data a renderer writes the schedule from.
 * @param {Partial<ScheduleValue>} [given] The day and the view; today's month by default.
 * @param {Omit<ScheduleOptions, 'value' | 'draw'>} [options]
 * @returns {ScheduleLayout}
 */
export function scheduleLayout(given, options = {}) {
  const locale = canonical(options.locale)
  /** @param {Intl.DateTimeFormatOptions} parts */
  const format = (parts) => new Intl.DateTimeFormat(locale, { calendar: 'gregory', ...parts })
  const full = format({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const weekdayShort = format({ weekday: 'short' })
  const agendaDate = format({ weekday: 'short', day: 'numeric', month: 'short' })
  const clock = format({ hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })
  const hour = format({ hour: 'numeric', timeZone: 'UTC' })
  const number = new Intl.NumberFormat(locale, { useGrouping: false })
  const words = {
    allDay: options.messages?.allDay ?? 'All day',
    empty: options.messages?.empty ?? 'No events',
  }
  const saysFrom = options.messages?.from ?? ((/** @type {string} */ time) => `From ${time}`)
  const saysUntil = options.messages?.until ?? ((/** @type {string} */ time) => `Until ${time}`)
  const saysDay = options.messages?.dayOf ?? ((/** @type {string} */ title, /** @type {string} */ day, /** @type {string} */ days) => `${title} · day ${day} of ${days}`)
  const counted = options.messages?.events ?? ((/** @type {number} */ count) => `${count} ${count === 1 ? 'event' : 'events'}`)
  const weekStart = Number.isInteger(options.weekStart) ? ((/** @type {number} */ (options.weekStart) % 7) + 7) % 7 : firstDay(locale)
  // Today is the one given, with the time of now only when that was given too; otherwise both are the clock's.
  const live = present(options.timeZone)
  const now = day(options.today) ?? /** @type {Date} */ (day(live.date))
  const today = iso(now)
  const minute = day(options.today) ? (/T\d{2}:\d{2}/.test(/** @type {string} */ (options.today)) ? /** @type {NonNullable<ReturnType<typeof moment>>} */ (moment(options.today)).minutes : null) : live.minutes
  const value = settle(given, today)
  const anchor = /** @type {Date} */ (day(value.date))
  const lanes = Math.max(1, Math.floor(options.lanes ?? 3))

  const spans = /** @type {NonNullable<ReturnType<typeof span>>[]} */ ((options.events ?? []).map(span).filter(Boolean))
  /** Anchor floating clock minutes in UTC so a host DST gap cannot move them. @param {number} minutes */
  const clockTime = (minutes) => new Date(Date.UTC(2000, 0, 1, 0, minutes))
  /** @param {number} minutes */
  const at = (minutes) => clock.format(clockTime(minutes))
  /** When an event is, in words. @param {NonNullable<ReturnType<typeof span>>} item */
  function when(item) {
    if (!item.timed) {
      return iso(item.first) === iso(item.last) ? full.format(item.first) : format({ day: 'numeric', month: 'long', year: 'numeric' }).formatRange(item.first, item.last)
    }
    const start = /** @type {Date} */ (item.fromDate)
    const end = /** @type {Date} */ (item.toDate)
    // The hours first: an event writes its title and then its hour, and its name says both in that order.
    if (iso(start) === iso(end)) return `${at(item.from)} – ${at(item.to)}, ${full.format(start)}`
    if (item.long) return `${full.format(start)} ${at(item.from)} – ${full.format(end)} ${at(item.to)}`
    return `${at(item.from)} – ${at(item.to)}, ${full.formatRange(start, end)}`
  }
  /** The days a long event covers beyond its first; a short one that runs past midnight is listed by its hour. @param {NonNullable<ReturnType<typeof span>>} item */
  const reach = (item) => item.long ? between(item.first, item.last) : 0
  /** The order events are listed in: all day first, longer first, earlier first. @param {NonNullable<ReturnType<typeof span>>} a @param {NonNullable<ReturnType<typeof span>>} b */
  const order = (a, b) => (a.first.getTime() - b.first.getTime()) || (Number(b.long) - Number(a.long)) || (reach(b) - reach(a)) || (a.from - b.from) || a.event.title.localeCompare(b.event.title) || a.event.id.localeCompare(b.event.id)

  /**
   * An event as a piece of a view.
   * @param {NonNullable<ReturnType<typeof span>>} item @param {Partial<ScheduleItem>} place
   * @returns {ScheduleItem}
   */
  function piece(item, place) {
    const plain = Boolean(place.plain)
    const merged = { column: 1, span: 1, lane: 0, start: 0, end: 0, lanes: 1, continued: false, continues: false, day: false, ...place, plain }
    const classes = [
      place.column !== undefined && 'schedule-event-lane',
      merged.day && 'schedule-event-day',
      plain && 'schedule-event-plain',
      merged.continued && 'schedule-event-continued',
      merged.continues && 'schedule-event-continues',
      item.event.category && `schedule-event-category category-${item.event.category}`
    ].filter(Boolean).join(' ')
    return {
      event: item.event,
      id: item.event.id,
      title: place.title ?? item.event.title,
      label: `${item.event.title}, ${when(item)}`,
      time: place.time ?? '',
      allDay: !item.timed,
      ...merged,
      classes
    }
  }

  /** @param {Date} date @returns {ScheduleDay} */
  const describe = (date) => ({ date: iso(date), text: number.format(date.getDate()), label: full.format(date), summary: full.format(date), heading: `${weekdayShort.format(date)} ${number.format(date.getDate())}`, weekday: weekdayShort.format(date), today: iso(date) === today, selected: iso(date) === value.date, off: false, outside: false, count: 0, hidden: 0, items: [], all: [] })
  /** Events on a day, listed. @param {Date} date */
  const listed = (date) => spans.filter((item) => item.first <= date && item.last >= date).sort((a, b) => {
    // What lasts whole days first, then the day's own order: a piece that began yesterday starts this day at midnight.
    const hour = (/** @type {NonNullable<ReturnType<typeof span>>} */ item) => !item.timed ? -1 : item.first < date ? 0 : item.from
    return (hour(a) - hour(b)) || order(a, b)
  }).map((item) => piece(item, {
    column: 1,
    plain: item.timed && !item.long,
    // A timed event that crosses midnight says, in words, from when on the day it starts and until when on the
    // day it ends; a day wholly inside it has all of it.
    time: !item.timed ? words.allDay
      : iso(item.first) === iso(date) ? (item.last > date ? saysFrom(at(item.from)) : at(item.from))
        : iso(item.last) === iso(date) ? saysUntil(at(item.to)) : words.allDay,
    continued: item.first < date,
    continues: item.last > date
  }))

  const corner = (/** @type {Date} */ date) => shift(date, -((date.getDay() - weekStart + 7) % 7))
  const weekdays = Array.from({ length: 7 }, (_, index) => {
    const date = shift(corner(anchor), index)
    return { name: format({ weekday: 'long' }).format(date), short: format({ weekday: 'short' }).format(date) }
  })

  /** @type {ScheduleLayout} */
  const layout = {
    value,
    title: '',
    today,
    previous: turn(value, -1),
    next: turn(value, 1),
    weekdays,
    weeks: [],
    days: [],
    allDay: [],
    allDaySelected: [],
    from: 0,
    to: 0,
    rail: [],
    agenda: [],
    selected: null,
    now: null,
    work: null,
    zone: options.timeZone ? zoneOf(options.timeZone, locale, new Date(Date.UTC(anchor.getFullYear(), anchor.getMonth(), anchor.getDate(), 12))) : null,
    words
  }

  if (value.view === 'month') {
    const first = noon(anchor.getFullYear(), anchor.getMonth(), 1)
    const last = noon(anchor.getFullYear(), anchor.getMonth() + 1, 0)
    layout.title = format({ month: 'long', year: 'numeric' }).format(first)
    for (let head = corner(first); head <= last; head = shift(head, 7)) {
      const tail = shift(head, 6)
      const days = Array.from({ length: 7 }, (_, index) => {
        const date = shift(head, index)
        return { ...describe(date), outside: date < first || date > last }
      })
      /** @type {boolean[][]} */
      const taken = []
      const inWeek = spans.filter((item) => item.first <= tail && item.last >= head).sort(order)
      for (const item of inWeek) {
        // A short event keeps to the day it starts on; a long one spans its days in this week.
        const short = item.timed && !item.long
        if (short && item.first < head) continue
        const start = item.first < head ? head : item.first
        const end = short ? start : item.last > tail ? tail : item.last
        const column = between(head, start) + 1
        const length = between(start, end) + 1
        let lane = 0
        while (taken[lane]?.slice(column - 1, column - 1 + length).some(Boolean)) lane++
        taken[lane] ??= []
        for (let index = column - 1; index < column - 1 + length; index++) taken[lane][index] = true
        const placed = piece(item, {
          column,
          span: length,
          lane,
          plain: short,
          time: item.timed && item.first >= head ? at(item.from) : '',
          continued: !short && item.first < head,
          continues: !short && item.last > tail
        })
        for (let index = column - 1; index < column - 1 + length; index++) {
          if (lane >= lanes) days[index].hidden++
        }
        if (lane < lanes) days[column - 1].items.push(placed)
      }
      for (const entry of days) {
        // A day counts what its list holds: the event that ran past midnight into it too, drawn on the day it began.
        const date = /** @type {Date} */ (day(entry.date))
        entry.count = inWeek.filter((item) => item.first <= date && item.last >= date).length
        if (entry.count) entry.summary = `${entry.label}, ${counted(entry.count)}`
        if (entry.hidden) entry.all = listed(/** @type {Date} */ (day(entry.date)))
      }
      // Every week keeps the same lanes, so the month's rows are one height.
      layout.weeks.push({ days, lanes })
    }
    // The selected day, with everything on it: what a narrow month lists under its weeks.
    const items = listed(anchor)
    const selected = describe(anchor)
    layout.selected = { ...selected, summary: items.length ? `${selected.label}, ${counted(items.length)}` : selected.label, count: items.length, items, all: items }
    return layout
  }

  if (value.view === 'agenda') {
    const first = noon(anchor.getFullYear(), anchor.getMonth(), 1)
    const last = noon(anchor.getFullYear(), anchor.getMonth() + 1, 0)
    layout.title = format({ month: 'long', year: 'numeric' }).format(first)
    for (let date = first; date <= last; date = shift(date, 1)) {
      const items = listed(date)
      if (!items.length) continue
      layout.agenda.push({ ...describe(date), heading: agendaDate.format(date), count: items.length, items, all: items })
    }
    return layout
  }

  // A day, or a week: the hours of each day, and a band for what lasts a whole day.
  const head = value.view === 'week' ? corner(anchor) : anchor
  const count = value.view === 'week' ? 7 : 1
  const tail = shift(head, count - 1)
  layout.title = value.view === 'week'
    ? format({ day: 'numeric', month: 'short', year: 'numeric' }).formatRange(head, tail)
    : full.format(anchor)

  /** @type {boolean[][]} */
  const taken = []
  for (const item of spans.filter((each) => each.long && each.first <= tail && each.last >= head).sort(order)) {
    const start = item.first < head ? head : item.first
    const end = item.last > tail ? tail : item.last
    const column = between(head, start) + 1
    const length = between(start, end) + 1
    let lane = 0
    while (taken[lane]?.slice(column - 1, column - 1 + length).some(Boolean)) lane++
    taken[lane] ??= []
    for (let index = column - 1; index < column - 1 + length; index++) taken[lane][index] = true
    layout.allDay.push(piece(item, {
      column,
      span: length,
      lane,
      time: item.timed && item.first >= head ? at(item.from) : '',
      continued: item.first < head,
      continues: item.last > tail
    }))
  }
  // The selected day's own band, for a week that shows one day: each event across it, one to a row, saying which
  // of its days this is.
  if (count > 1) {
    for (const item of spans.filter((each) => each.long && each.first <= anchor && each.last >= anchor).sort(order)) {
      const days = between(item.first, item.last) + 1
      layout.allDaySelected.push(piece(item, {
        column: 1,
        span: count,
        lane: layout.allDaySelected.length,
        day: true,
        title: days > 1 ? saysDay(item.event.title, number.format(between(item.first, anchor) + 1), number.format(days)) : item.event.title,
        // One with hours says when it starts on its first day and when it ends on its last, as a list does.
        time: !item.timed ? '' : iso(item.first) === iso(anchor) ? saysFrom(at(item.from)) : iso(item.last) === iso(anchor) ? saysUntil(at(item.to)) : ''
      }))
    }
  }

  let from = Math.max(0, Math.min(24, Math.floor(options.from ?? 8)))
  let to = Math.max(from + 1, Math.min(24, Math.ceil(options.to ?? 18)))
  const least = Math.max(1, Math.min(120, Number(options.shortest) || 30)) / 60
  const rest = Array.isArray(options.work) ? weekend(locale) : []
  for (let index = 0; index < count; index++) {
    const date = shift(head, index)
    const entry = describe(date)
    entry.count = spans.filter((item) => item.first <= date && item.last >= date).length
    if (entry.count) entry.summary = `${entry.label}, ${counted(entry.count)}`
    entry.off = rest.includes(date.getDay())
    // The pieces of the short events on this day's hours, a piece past midnight on each day it touches. One that
    // ends at midnight touches no other: it ends with its own day.
    const pieces = spans
      .filter((item) => item.timed && !item.long && item.first <= date && item.last >= date)
      .map((item) => {
        const start = iso(item.first) === iso(date) ? item.from / 60 : 0
        const finish = iso(/** @type {Date} */ (item.toDate)) === iso(date) ? item.to / 60 : 24
        return { item, finish, start, end: Math.max(finish, Math.min(24, start + least)), continued: item.first < date, continues: item.last > date }
      })
      .filter((entry) => entry.end > entry.start)
      .sort((a, b) => (a.start - b.start) || (b.end - a.end) || a.item.event.id.localeCompare(b.item.event.id))
    // Events that overlap share the width: a cluster takes as many lanes as it needs at once.
    /** @type {{ entry: typeof pieces[number], lane: number }[]} */
    let cluster = []
    /** @type {number[]} */
    let ends = []
    const close = () => {
      for (const { entry: each, lane } of cluster) {
        entry.items.push(piece(each.item, {
          start: each.start,
          end: each.end,
          lane,
          lanes: ends.length,
          time: `${at(Math.round(each.start * 60))} – ${at(Math.round(each.finish * 60) % 1440)}`,
          continued: each.continued,
          continues: each.continues
        }))
      }
      cluster = []
      ends = []
    }
    for (const each of pieces) {
      if (ends.length && Math.max(...ends) <= each.start) close()
      let lane = ends.findIndex((end) => end <= each.start)
      if (lane === -1) lane = ends.push(each.end) - 1
      else ends[lane] = each.end
      cluster.push({ entry: each, lane })
      from = Math.min(from, Math.floor(each.start))
      to = Math.max(to, Math.ceil(each.end))
    }
    close()
    layout.days.push(entry)
  }
  layout.from = from
  layout.to = to
  if (Array.isArray(options.work)) {
    const first = Math.max(from, Math.min(to, Number(options.work[0]) || 0))
    layout.work = [first, Math.max(first, Math.min(to, Number(options.work[1]) || 0))]
  }
  if (minute !== null && layout.days.some((entry) => entry.today) && minute / 60 >= from && minute / 60 <= to) layout.now = minute / 60
  layout.rail = Array.from({ length: to - from + 1 }, (_, index) => hour.format(clockTime((from + index) * 60)))
  return layout
}

/**
 * @typedef {object} ScheduleChange What `move` and `resize` carry in their `detail`.
 * @property {string} id The event's id.
 * @property {ScheduleEvent} event The event as it is.
 * @property {string} start When it would begin, `YYYY-MM-DDTHH:mm`.
 * @property {string} end When it would end, exclusive.
 * @property {{ start: string, end: string }} previous When it begins and ends now.
 */

/**
 * @param {HTMLElement} root The element with the `schedule-view` class.
 * @param {ScheduleOptions} [options]
 * @returns {(() => void) & { value: ScheduleValue, events: ScheduleEvent[] }} Removes the listeners and the
 *   tabindex it gave the title; the view it wrote stays. Its `value` is the day and the view on show, its
 *   `events` the events it draws.
 */
export function schedule(root, options = {}) {
  const page = root.ownerDocument
  // Listen for how the reader acts from now on, so the first focus this moves already knows whether it was a press.
  pressed(page)
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)

  const locale = canonical(options.locale ?? (root.closest('[lang]')?.getAttribute('lang') || undefined))
  let events = [...(options.events ?? [])]
  const settings = () => {
    const all = { ...options, locale, events }
    delete all.draw
    delete all.value
    return all
  }
  const editable = Boolean(options.editable)
  const step = Math.max(5, Math.min(120, Math.round(Number(options.step) || 30)))
  const unit = step / 60
  // Today is read when it is asked for: a page left open past midnight goes to the day it now is.
  const given = day(options.today) ? /** @type {string} */ (options.today).slice(0, 10) : null
  const today = () => given ?? present(options.timeZone).date
  let value = settle(options.value, today())

  const title = /** @type {HTMLElement | null} */ (root.querySelector('.schedule-view-title'))
  const body = /** @type {HTMLElement | null} */ (root.querySelector('.schedule-view-body'))
  const radios = () => /** @type {HTMLInputElement[]} */ ([...root.querySelectorAll('.schedule-view-switch input[type="radio"]')])
  const messages = options.messages ?? {}
  const more = messages.more ?? ((/** @type {number} */ count) => `+${count} more`)
  const moreLabel = messages.moreLabel ?? ((/** @type {number} */ count, /** @type {string} */ date) => `${count} more ${count === 1 ? 'event' : 'events'}, ${date}`)
  const say = {
    slot: messages.slot ?? 'New event',
    moved: messages.moved ?? ((/** @type {string} */ label) => `Moved: ${label}`),
    resized: messages.resized ?? ((/** @type {string} */ label) => `Changed: ${label}`),
    cancelled: messages.cancelled ?? ((/** @type {string} */ name) => `${name} is where it was`),
  }
  const hour = new Intl.DateTimeFormat(locale, { calendar: 'gregory', hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })
  /** A stretch of a day in words, from hours on the clock. @param {number} start @param {number} end */
  const stretch = (start, end) => `${hour.format(new Date(Date.UTC(2000, 0, 1, 0, Math.round(start * 60))))} – ${hour.format(new Date(Date.UTC(2000, 0, 1, 0, Math.round(end * 60) % 1440)))}`

  /** @param {string} tag @param {Record<string, string | undefined>} attributes @param {(Node | string)[]} children */
  function make(tag, attributes, ...children) {
    const element = page.createElement(tag)
    for (const [name, text] of Object.entries(attributes)) {
      if (text === undefined) continue
      // A Content Security Policy without 'unsafe-inline' drops a style attribute, and leaves properties alone.
      if (name === 'style') element.style.cssText = text
      else element.setAttribute(name, text)
    }
    element.append(...children)
    return element
  }

  /** An event: a link where it opens, a button the page listens to elsewhere. @param {ScheduleItem} item @param {string} style @param {string} [id] */
  const event = (item, style, id) => make(item.event.href ? 'a' : 'button', {
    id,
    class: `schedule-event ${item.classes}`.trim(),
    style: style || undefined,
    href: item.event.href,
    type: item.event.href ? undefined : 'button',
    value: item.event.href ? undefined : item.id,
    'aria-label': item.label
  }, make('span', { class: 'schedule-title' }, item.title), ...(item.time && !item.allDay ? [' ', make('span', { class: 'schedule-time' }, item.time)] : []))

  /** A list of events, for a popover, an agenda day or the selected day. @param {ScheduleItem[]} items */
  const list = (items) => make('ol', { class: 'schedule-list' }, ...items.map((item) => make('li', {}, event(item, ''))))

  let serial = 0
  const prefix = root.id || `schedule-${Math.random().toString(36).slice(2, 8)}`

  /**
   * A month, as a grid of days. A day's cell holds its number; the events that start on it and its more button
   * stand beside the cell, where the stylesheet can run them across days, and the cell owns them.
   * @param {ScheduleLayout} layout
   */
  function month(layout) {
    const chosen = layout.selected
    return make('div', { class: 'schedule-month' },
      make('div', { class: 'schedule-weekdays', 'aria-hidden': 'true' }, ...layout.weekdays.map((weekday) => make('span', { class: 'schedule-weekday' }, weekday.short))),
      make('div', { class: 'schedule-weeks', role: 'grid', 'aria-label': layout.title }, ...layout.weeks.map((week) => make('div', { class: 'schedule-week', role: 'row', style: `--lanes: ${week.lanes}` }, ...week.days.flatMap((entry, index) => {
        /** @type {Element[]} */
        const beside = []
        for (const item of entry.items) beside.push(event(item, `--column: ${item.column}; --span: ${item.span}; --lane: ${item.lane}`, `${prefix}-${++serial}`))
        if (entry.hidden) {
          const id = `${prefix}-${++serial}`
          beside.push(
            make('button', { type: 'button', id: `${id}-more`, class: 'schedule-more', style: `--column: ${index + 1}`, popovertarget: id, 'aria-label': moreLabel(entry.hidden, entry.label) }, more(entry.hidden)),
            make('div', { id, popover: '', class: 'popover' }, make('p', { class: 'schedule-agenda-date' }, entry.label), list(entry.all))
          )
        }
        return [make('div', {
          class: entry.outside ? 'schedule-date schedule-date-outside' : 'schedule-date',
          role: 'gridcell',
          style: `--column: ${index + 1}; --count: ${entry.count}`,
          'aria-current': entry.today ? 'date' : undefined,
          'aria-selected': entry.selected ? 'true' : undefined,
          'aria-owns': beside.map((each) => each.id).join(' ') || undefined
        }, make('button', { type: 'button', class: 'schedule-date-number', value: entry.date, tabindex: entry.selected ? '0' : '-1', 'aria-label': entry.summary }, entry.text)), ...beside]
      })))),
      ...(chosen ? [make('section', { class: 'schedule-selected', 'aria-label': chosen.label },
        make('h3', { class: 'schedule-agenda-date' }, chosen.label),
        chosen.items.length ? list(chosen.items) : make('div', { class: 'empty' }, make('p', { class: 'empty-title' }, layout.words.empty)))] : [])
    )
  }

  /** Where the slot stands when nothing has moved it yet: the hours the reader last left it at. @type {{ start: number, end: number } | null} */
  let cursor = null
  /** The slot's place among the hours shown. @param {number} from @param {number} to @param {[number, number] | null} work */
  const resting = (from, to, work) => {
    const length = Math.min(to - from, cursor ? cursor.end - cursor.start : Math.max(unit, 1))
    const start = Math.max(from, Math.min(to - length, cursor ? cursor.start : work ? work[0] : Math.max(from, 9)))
    return { start, end: start + length }
  }

  /**
   * Put a slot at a stretch of its day and say so, as a slider says its value.
   * @param {HTMLElement} slot @param {number} start @param {number} end @param {string} [name]
   */
  function place(slot, start, end, name) {
    slot.style.setProperty('--start', String(start))
    slot.style.setProperty('--end', String(end))
    slot.setAttribute('aria-valuenow', String(Math.round(start * 60)))
    slot.setAttribute('aria-valuetext', stretch(start, end))
    const words = slot.querySelector('.schedule-title')
    if (words && words.textContent !== (name ?? say.slot)) words.textContent = name ?? say.slot
    const time = slot.querySelector('.schedule-time')
    if (time) time.textContent = stretch(start, end)
  }

  /** @param {ScheduleLayout} layout */
  function hours(layout) {
    const columns = layout.days.length
    const rest = resting(layout.from, layout.to, layout.work)
    const stop = layout.days.find((entry) => entry.selected) ?? layout.days[0]
    const children = [
      ...(layout.zone ? [make('span', { class: 'schedule-zone', role: 'note', title: layout.zone.name, 'aria-label': layout.zone.name }, layout.zone.label)] : []),
      make('ol', { class: 'schedule-rail', 'aria-hidden': 'true' }, ...layout.rail.map((label) => make('li', {}, label))),
      ...layout.days.map((entry, index) => {
        /** @type {Element[]} */
        const rows = entry.items.map((item) => make('li', {}, event(item, `--start: ${item.start}; --end: ${item.end}; --lane: ${item.lane}; --lanes: ${item.lanes}`)))
        if (editable) {
          const slot = make('div', {
            class: 'schedule-slot',
            role: 'slider',
            tabindex: entry === stop ? '0' : '-1',
            'aria-orientation': 'vertical',
            'aria-label': `${say.slot}, ${entry.label}`,
            'aria-valuemin': String(layout.from * 60),
            'aria-valuemax': String(layout.to * 60)
          }, make('span', { class: 'schedule-title' }, say.slot), make('span', { class: 'schedule-time' }))
          place(slot, rest.start, rest.end)
          rows.unshift(make('li', {}, slot))
        }
        return make('div', {
          class: 'schedule-day',
          'data-value': entry.date,
          style: `--column: ${index + 1}${entry.off ? '; --schedule-work-from: 0; --schedule-work-to: 0' : ''}`,
          'aria-current': entry.today ? 'date' : undefined
        },
        columns > 1
          // The number names the whole date, so the short weekday beside it is only for the eye.
          ? make('h3', { class: 'schedule-heading' }, make('span', { 'aria-hidden': 'true' }, entry.weekday), ' ', make('button', { type: 'button', class: 'schedule-date-number', value: entry.date, 'aria-pressed': String(entry.selected), 'aria-label': entry.summary }, entry.text))
          : make('h3', { class: 'schedule-heading', 'aria-label': entry.label }, entry.label),
        make('ol', { class: 'schedule-events', 'aria-label': entry.label }, ...rows))
      })
    ]
    if (layout.allDay.length) {
      children.push(make('div', { class: 'schedule-allday', role: 'group', 'aria-label': layout.words.allDay },
        make('span', { class: 'schedule-allday-label', 'aria-hidden': 'true' }, layout.words.allDay),
        ...[...layout.allDay, ...layout.allDaySelected].map((item) => event(item, `--column: ${item.column}; --span: ${item.span}; --lane: ${item.lane}`))))
    }
    return make('div', {
      class: `schedule${layout.now === null ? '' : ' schedule-now'}${editable ? ' schedule-editable' : ''}`,
      style: [
        `--schedule-from: ${layout.from}`, `--schedule-to: ${layout.to}`, `--schedule-days: ${columns}`,
        ...(layout.now === null ? [] : [`--now: ${Math.round(layout.now * 1000) / 1000}`]),
        ...(layout.work ? [`--schedule-work-from: ${layout.work[0]}`, `--schedule-work-to: ${layout.work[1]}`] : [])
      ].join('; ')
    }, ...children)
  }

  /** @param {ScheduleLayout} layout */
  function agenda(layout) {
    if (!layout.agenda.length) return make('div', { class: 'empty' }, make('p', { class: 'empty-title' }, layout.words.empty))
    return make('ol', { class: 'schedule-agenda' }, ...layout.agenda.map((entry) => make('li', { class: 'schedule-agenda-day', 'aria-current': entry.today ? 'date' : undefined },
      make('h3', { class: 'schedule-agenda-date' }, entry.heading),
      list(entry.items))))
  }

  /** Show the value: mark the switch, and write the title and the body, or ask the renderer to. */
  function show() {
    answered()
    for (const radio of radios()) radio.checked = radio.value === value.view
    if (options.draw) {
      options.draw({ ...value })
      return rest()
    }
    const layout = scheduleLayout(value, settings())
    if (title) title.textContent = layout.title
    if (!body) return
    serial = 0
    // A body that scrolls keeps its place through the rewrite of a view it was already showing: a browser may
    // put a scroller whose content is replaced back at its top.
    const top = rested === value.view ? body.scrollTop : null
    body.replaceChildren(layout.value.view === 'month' ? month(layout) : layout.value.view === 'agenda' ? agenda(layout) : hours(layout))
    if (top !== null && body.scrollTop !== top) body.scrollTop = top
    rest()
  }

  /** The reader moved: show it and say so. @param {ScheduleValue} next */
  function move(next) {
    if (next.date === value.date && next.view === value.view) return
    value = next
    show()
    root.dispatchEvent(new Event('input', { bubbles: true }))
    root.dispatchEvent(new Event('change', { bubbles: true }))
  }

  /** The view the body's scroll was last settled for. */
  let rested = ''
  let settling = 0
  signal.addEventListener('abort', () => clearTimeout(settling))
  /** The first hour the hours showed when the body was last settled; none in a month or an agenda. */
  let opened = /** @type {number | null} */ (null)
  /** Waits for a body that has no box yet to be given one. @type {ResizeObserver | null} */
  let opening = null
  signal.addEventListener('abort', () => opening?.disconnect())
  /**
   * A body that scrolls starts each view where it is read from: the hours an hour before the working day, the
   * month and the agenda at their top. Where it stood in the view before says nothing about this one. Within a
   * view it stays where the reader put it: when other events make the hours start earlier or later, the hour at
   * the top is still at the top. A renderer writes later, so its body is settled once it has.
   */
  function rest() {
    if (!body) return
    const changed = rested !== value.view
    const first = !rested
    rested = value.view
    const settle = () => {
      // Without a box, in a dialog or a tab that is still closed, there is nothing to measure: it settles once it is shown.
      opening?.disconnect()
      opening = null
      if (typeof ResizeObserver === 'function' && !body.getClientRects().length) {
        if (changed) rested = ''
        opening = new ResizeObserver(() => { if (body.getClientRects().length) rest() })
        opening.observe(body)
        return
      }
      const lists = /** @type {HTMLElement[]} */ ([...body.querySelectorAll('.schedule .schedule-events')])
      // A narrow week shows one day: the first list that takes room is the one to measure.
      const list = lists.find((each) => each.getBoundingClientRect().height > 0) ?? lists[0]
      const now = list ? measure(list) : null
      const before = opened
      opened = now ? now.from : null
      if (body.scrollHeight <= body.clientHeight) return
      if (!changed) {
        // The same view with other events, whose hours start earlier or later: the hour at the top stays there.
        if (now && before !== null && before !== now.from) body.scrollTop = Math.max(0, body.scrollTop + (before - now.from) * now.per)
        return
      }
      if (!list || !now) {
        if (!first) body.scrollTop = 0
        return
      }
      body.scrollTop = Math.max(0, read(list.closest('.schedule'), '--schedule-work-from', 9) - now.from - 1) * now.per
    }
    clearTimeout(settling)
    if (options.draw) settling = /** @type {any} */ (setTimeout(settle, 0))
    else settle()
  }

  /**
   * Show a change that came from outside, not from what the reader pressed: what held focus in the body is written
   * again with the rest, so what stands in its place takes the focus over.
   */
  function rewrite() {
    const held = /** @type {HTMLElement | null} */ (treeOf(root).activeElement)
    const again = !options.draw && held && body?.contains(held) ? standIn(held) : null
    show()
    const next = again?.()
    if (next) next.focus(/** @type {FocusOptions} */ ({ preventScroll: true, ...(pressed(page) ? { focusVisible: false } : {}) }))
  }

  /**
   * How to find an element of the body once the body is written again: a slot and a number by their day, an event by
   * what it opens, and what belongs to a day's more button by that day.
   * @param {HTMLElement} held @returns {() => HTMLElement | null | undefined}
   */
  function standIn(held) {
    if (held.matches('.schedule-slot')) {
      const date = dateOf(held)
      return () => slotOf(date)
    }
    if (held.matches('.schedule-date-number')) return () => numberOf(/** @type {HTMLButtonElement} */ (held).value)
    const list = held.closest('.schedule-week [popover]')
    if (list || held.matches('.schedule-more')) {
      const id = list ? `${list.id}-more` : held.id
      const owner = (/** @type {string} */ name) => [...root.querySelectorAll('.schedule-date')].find((each) => each.getAttribute('aria-owns')?.split(' ').includes(name))
      const date = /** @type {HTMLButtonElement | null | undefined} */ (owner(id)?.querySelector('.schedule-date-number'))?.value ?? ''
      return () => {
        const cell = numberOf(date)?.closest('.schedule-date')
        const buttons = /** @type {HTMLElement[]} */ ([...root.querySelectorAll('.schedule-more')])
        return buttons.find((each) => owner(each.id) === cell) ?? numberOf(date)
      }
    }
    const opens = (/** @type {Element} */ each) => each.getAttribute('href') ?? each.getAttribute('value')
    // An event in pieces, over two weeks or past midnight, goes back to the piece that was held.
    const pieces = () => /** @type {HTMLElement[]} */ ([...root.querySelectorAll('.schedule-event')]).filter((each) => !each.closest('.schedule-week [popover]') && opens(each) === opens(held))
    const at = pieces().indexOf(held)
    return () => pieces()[at] ?? pieces()[0]
  }

  /* Focus, on something that was just written, or that a renderer is about to write. */

  /** @type {MutationObserver | null} */
  let waiting = null
  const forget = () => {
    waiting?.disconnect()
    waiting = null
  }
  signal.addEventListener('abort', forget)
  /**
   * Give focus to what `find` returns, now or once a renderer has written it. After a press it takes focus without
   * the keyboard's ring.
   * @param {() => HTMLElement | null | undefined} find @param {boolean} [quiet]
   */
  function seek(find, quiet) {
    forget()
    const go = () => {
      const found = find()
      if (!found || !found.isConnected) return false
      if (treeOf(root).activeElement !== found) found.focus(/** @type {FocusOptions} */ (quiet ? { focusVisible: false } : {}))
      return true
    }
    if (go() || !options.draw || typeof MutationObserver !== 'function') return
    const observer = new MutationObserver(() => { if (go()) forget() })
    waiting = observer
    observer.observe(root, { childList: true, subtree: true })
  }

  /** @param {string} date */
  const numberOf = (date) => /** @type {HTMLButtonElement[]} */ ([...root.querySelectorAll('.schedule-date-number')]).find((each) => each.value === date)
  /** @param {string} date */
  const slotOf = (date) => /** @type {HTMLElement | null} */ ([...root.querySelectorAll('.schedule-day')].find((each) => each.getAttribute('data-value') === date)?.querySelector('.schedule-slot') ?? null)
  /** @param {string} id */
  const buttonOf = (id) => /** @type {HTMLButtonElement[]} */ ([...root.querySelectorAll('.schedule-events button.schedule-event')]).find((each) => each.value === id)
  /** Whether the stylesheet shows a part it hides by itself: the selected day's list, a day's hours in a narrow week. @param {Element} element */
  const seen = (element) => getComputedStyle(element).display !== 'none'
  /** The day an element on the hours belongs to. @param {Element} inside */
  const dateOf = (inside) => inside.closest('.schedule-day')?.getAttribute('data-value') ?? value.date
  /** A number an element's inline style carries. @param {Element | null | undefined} element @param {string} name @param {number} fallback */
  const read = (element, name, fallback) => {
    const number = parseFloat(/** @type {HTMLElement | null | undefined} */ (element)?.style?.getPropertyValue(name) ?? '')
    return Number.isFinite(number) ? number : fallback
  }
  /** The hours a schedule shows. @param {Element} inside @returns {[number, number]} */
  const scale = (inside) => {
    const box = inside.closest('.schedule')
    return [read(box, '--schedule-from', 8), read(box, '--schedule-to', 18)]
  }
  /** One slot in the tab order: this one. @param {HTMLElement} slot */
  const rove = (slot) => {
    for (const each of root.querySelectorAll('.schedule-slot')) {
      const wanted = each === slot ? '0' : '-1'
      if (each.getAttribute('tabindex') !== wanted) each.setAttribute('tabindex', wanted)
    }
  }

  /** Say something in the status region, after a pause, so what took focus is read first. */
  let timer = 0
  const announce = (/** @type {string} */ words) => {
    const region = /** @type {HTMLElement | null} */ (root.nextElementSibling?.matches('.schedule-status') ? root.nextElementSibling : root.querySelector('.schedule-status'))
    if (!region) return
    region.textContent = ''
    clearTimeout(timer)
    timer = /** @type {any} */ (setTimeout(() => { region.textContent = words }, 400))
  }
  signal.addEventListener('abort', () => clearTimeout(timer))

  /* A change of an event's times: asked of the page, taken unless it says no, and said once it has arrived. */

  /** The change that waits for the event to arrive with its new times. @type {{ id: string, kind: 'move' | 'resize', quiet: boolean, start: string, end: string } | null} */
  let pending = null
  /** Whether focus is in the schedule or nowhere: the reader has not gone on to another part of the page while the change was on its way. */
  function stayed() {
    const now = treeOf(root).activeElement ?? page.activeElement
    return !now || now === page.body || root.contains(now)
  }

  /**
   * The event has been drawn again: if it is the one that was changed, it takes focus and the change is said.
   * @param {boolean} [mine] Whether the event may take focus: not from another part of the page the reader has gone on to.
   */
  function arrive(mine = true) {
    if (!pending) return
    const { id, kind, quiet, start, end } = pending
    pending = null
    const now = events.find((each) => each.id === id)
    if (!now || (now.start === start && now.end === end)) return
    if (mine) seek(() => buttonOf(id), quiet)
    const layout = scheduleLayout(value, settings())
    const label = layout.days.flatMap((entry) => entry.items).find((item) => item.id === id)?.label ?? now.title
    announce((kind === 'move' ? say.moved : say.resized)(label))
  }

  /**
   * @param {'move' | 'resize'} kind @param {ScheduleEvent} item @param {{ start: string, end: string }} next
   * @param {boolean} quiet Whether a pointer did it, so focus comes back without a ring.
   */
  function commit(kind, item, next, quiet) {
    if (next.start === item.start && next.end === item.end) return
    /** @type {ScheduleChange} */
    const detail = { id: item.id, event: item, start: next.start, end: next.end, previous: { start: item.start, end: item.end } }
    pending = { id: item.id, kind, quiet, start: item.start, end: item.end }
    if (!root.dispatchEvent(new CustomEvent(kind, { bubbles: true, cancelable: true, detail }))) return
    // A listener may have set the events already; then the change has arrived and there is nothing to take.
    if (!pending) return
    events = events.map((each) => each.id === item.id ? { ...each, start: next.start, end: next.end } : each)
    const gone = follows({ ...item, ...next })
    show()
    if (gone) went()
    arrive()
  }

  /**
   * An event carried past the days on show takes the view with it, and so does one carried onto a day a narrow week
   * hides. One that still touches a day on show, having begun the evening before, leaves the view where it is.
   * @param {ScheduleEvent} item The event, with its new times.
   * @returns {boolean} Whether the view is on another day now.
   */
  function follows(item) {
    if (value.view === 'month' || value.view === 'agenda') return false
    const now = span(item)
    const shown = [...root.querySelectorAll('.schedule-day')].filter((each) => seen(each.querySelector('.schedule-events') ?? each)).map((each) => each.getAttribute('data-value') ?? '')
    if (!now || !shown.length || shown.some((date) => date >= iso(now.first) && date <= iso(now.last))) return false
    value = { ...value, date: iso(now.first) }
    return true
  }
  /** The view went with an event the reader carried: say so. */
  function went() {
    root.dispatchEvent(new Event('input', { bubbles: true }))
    root.dispatchEvent(new Event('change', { bubbles: true }))
  }

  /** @param {{ start: string, end: string, allDay: boolean }} detail */
  const create = (detail) => root.dispatchEvent(new CustomEvent('create', { bubbles: true, detail }))
  /** A stretch of a day's hours as an event's times. @param {string} date @param {number} start @param {number} end */
  const times = (date, start, end) => {
    const midnight = `${date}T00:00`
    return { start: later(midnight, 0, Math.round(start * 60)), end: later(midnight, 0, Math.round(end * 60)), allDay: false }
  }

  /* The pointer on the hours. */

  /**
   * What the pointer holds, from the press until the release: empty time, or an event by its body or its end.
   * `hour` is the hour it was pressed at, which stays the same when the hours scroll under the pointer.
   * @type {{
   *   kind: 'create' | 'move' | 'resize', pointer: number, touch: boolean, x: number, y: number, hour: number, list: HTMLElement,
   *   held: HTMLButtonElement | null, item: ScheduleEvent | null, moving: boolean,
   *   to: { list: HTMLElement, start: number, end: number } | null, next: { start: string, end: string } | null
   * } | null}
   */
  let drag = null
  /** The click that ends a drag on an event is not a press of the event. */
  let swallow = false
  /** The `create` a release is about to ask. */
  let asking = 0
  signal.addEventListener('abort', () => clearTimeout(asking))

  /** The slot whose stretch the page was asked to name: it stays drawn until the page has answered. */
  let asked = /** @type {HTMLElement | null} */ (null)
  /** Whether a pointer asked for it, and not the keys. */
  let pointed = false
  /** The page answered, by giving events, or the reader went on: the slot rests. */
  function answered() {
    if (!asked) return
    asked.removeAttribute('aria-busy')
    asked = null
  }
  signal.addEventListener('abort', answered)
  /**
   * Ask for an event on a slot's stretch. The slot keeps saying busy, which keeps it drawn, while a dialog the
   * page opens has the focus: the reader sees the time they are naming.
   * @param {HTMLElement | null} slot @param {{ start: string, end: string, allDay: boolean }} detail
   * @param {boolean} [pointer] Whether a pointer marked the stretch.
   */
  function ask(slot, detail, pointer = false) {
    answered()
    if (slot?.isConnected) {
      asked = slot
      pointed = pointer
      slot.setAttribute('aria-busy', 'true')
    }
    create(detail)
  }

  /** Whether focus on it shows, as the keyboard's does. @param {HTMLElement} element */
  const shows = (element) => {
    try {
      return element.matches(':focus-visible')
    } catch {
      return false
    }
  }

  /** Where each slot stood before a pointer marked a stretch in it. @type {WeakMap<HTMLElement, { start: number, end: number }>} */
  const stood = new WeakMap()
  /** Every slot back where it rests, and nothing marked as held. */
  function settleMarks() {
    for (const held of root.querySelectorAll('.schedule-event[aria-busy="true"]')) held.removeAttribute('aria-busy')
    for (const held of root.querySelectorAll('.schedule-event-resizing')) held.classList.remove('schedule-event-resizing')
    for (const slot of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('.schedule-slot'))) {
      if (!slot.hasAttribute('aria-busy')) continue
      slot.removeAttribute('aria-busy')
      const [from, to] = scale(slot)
      const rest = cursor ? resting(from, to, null) : stood.get(slot) ?? resting(from, to, null)
      place(slot, rest.start, rest.end)
    }
  }

  /** The event two presses picked up, without a drag. @type {ReturnType<typeof lift> | null} */
  let lifted = null

  /** Let go without a change. @param {boolean} [told] Whether to say that an event is where it was. */
  function cancel(told) {
    if (!drag) return
    const { item, moving, kind } = drag
    drag = null
    lifted?.release()
    settleMarks()
    if (told && moving && item && kind !== 'create') announce(say.cancelled(item.title))
  }
  signal.addEventListener('abort', () => cancel())

  /** How tall an hour is on a day's list, and the hour a height on it stands for. @param {HTMLElement} list */
  const measure = (list) => {
    const box = list.getBoundingClientRect()
    const [from, to] = scale(list)
    const per = box.height / (to - from)
    return { from, to, per, at: (/** @type {number} */ y) => from + (y - box.top) / per }
  }
  /** @param {number} hours */
  const snap = (hours) => Math.round(hours / unit) * unit

  /** The day's list the pointer is over, among the ones the stylesheet shows; the one it left otherwise. @param {number} x @param {HTMLElement} fallback */
  const under = (x, fallback) => /** @type {HTMLElement[]} */ ([...root.querySelectorAll('.schedule-events')]).find((each) => {
    const box = each.getBoundingClientRect()
    return box.width > 0 && x >= box.left && x < box.right
  }) ?? fallback

  /** Mark the stretch the pointer would give. @param {HTMLElement} list @param {number} start @param {number} end @param {string} [name] */
  function mark(list, start, end, name) {
    const slot = /** @type {HTMLElement | null} */ (list.querySelector('.schedule-slot'))
    for (const other of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('.schedule-slot[aria-busy="true"]'))) if (other !== slot) other.removeAttribute('aria-busy')
    if (!slot) return
    const [from, to] = scale(list)
    if (!slot.hasAttribute('aria-busy')) {
      const rest = resting(from, to, null)
      stood.set(slot, { start: read(slot, '--start', rest.start), end: read(slot, '--end', rest.end) })
    }
    place(slot, start, Math.min(to, end), name)
    slot.setAttribute('aria-busy', 'true')
  }

  /** @param {MouseEvent} event */
  function follow(event) {
    if (!drag) return
    const { from, to, per, at } = measure(drag.list)
    if (!(per > 0)) return
    if (drag.kind === 'create') {
      const anchor = Math.max(from, Math.min(to - unit, Math.floor(drag.hour / unit) * unit))
      const here = Math.max(from, Math.min(to, snap(at(event.clientY))))
      const start = Math.min(anchor, here)
      const end = Math.max(anchor + unit, here)
      drag.to = { list: drag.list, start, end }
      mark(drag.list, start, end)
      return
    }
    const item = /** @type {ScheduleEvent} */ (drag.item)
    const held = /** @type {HTMLButtonElement} */ (drag.held)
    const by = Math.round((at(event.clientY) - drag.hour) / unit) * step
    const begins = read(held, '--start', from)
    const ends = read(held, '--end', begins + unit)
    if (drag.kind === 'resize') {
      // Never shorter than a step, or than it already is, and never past the hours on show.
      const length = lasting(item.start, item.end)
      const change = Math.max(Math.min(0, step - length), Math.min(by, Math.round((to - ends) * 60)))
      drag.next = { start: item.start, end: later(item.end, 0, change) }
      drag.to = { list: drag.list, start: begins, end: Math.max(begins + unit, ends + change / 60) }
      mark(drag.list, drag.to.start, drag.to.end, item.title)
      return
    }
    const list = under(event.clientX, drag.list)
    const days = between(/** @type {Date} */ (day(dateOf(drag.list))), /** @type {Date} */ (day(dateOf(list))))
    // The piece that is held stays among the hours on show; the event keeps its length.
    const change = Math.max(Math.round((from - begins) * 60), Math.min(by, Math.round((to - unit - begins) * 60)))
    drag.next = { start: later(item.start, days, change), end: later(item.end, days, change) }
    drag.to = { list, start: begins + change / 60, end: ends + change / 60 }
    mark(list, drag.to.start, drag.to.end, item.title)
  }

  /**
   * What a press on an event holds: its end at the lower edge, on an event tall enough to have a body over it and on
   * the piece that ends, and otherwise the event.
   * @param {HTMLElement} held @param {number} y
   * @returns {'move' | 'resize'}
   */
  const partOf = (held, y) => {
    const box = held.getBoundingClientRect()
    return box.height >= 28 && y >= box.bottom - 8 && !held.classList.contains('schedule-event-continues') ? 'resize' : 'move'
  }
  /** Mark an event as held. */
  const hold = () => {
    if (!drag) return
    drag.moving = true
    drag.held?.setAttribute('aria-busy', 'true')
    if (drag.kind === 'resize') drag.held?.classList.add('schedule-event-resizing')
  }

  // Without a drag: two presses pick an event up, and the next one on the hours says where it goes.
  if (editable) {
    lifted = lift(page, signal, (target, event) => {
      const held = /** @type {HTMLButtonElement | null} */ (target.closest('.schedule-events button.schedule-event'))
      const item = held && root.contains(held) ? events.find((each) => each.id === held.value) : null
      const list = /** @type {HTMLElement | null | undefined} */ (held?.closest('.schedule-events'))
      const { clientX: x, clientY: y } = event
      return !held || !item || item.allDay || !list || !(measure(list).per > 0) ? null : {
        on: held,
        within: list.closest('.schedule') ?? root,
        twice: true,
        wide: true,
        every: '.schedule-events *',
        start: () => {
          // No pointer is down: the number is one none has, so the drag's own listeners leave it alone.
          drag = { kind: partOf(held, y), pointer: NaN, touch: false, x, y, hour: measure(list).at(y), list, held, item, moving: true, to: null, next: null }
          hold()
        },
        over: follow,
        end: (set) => { if (!set) cancel(true) },
        set: (_, press) => {
          follow(press)
          const done = drag
          drag = null
          settleMarks()
          if (done?.item && done.next) commit(done.kind === 'resize' ? 'resize' : 'move', done.item, done.next, true)
        }
      }
    })
  }

  root.addEventListener('pointerdown', (event) => {
    forget()
    answered()
    if (!editable || drag || event.button !== 0 || !event.isPrimary) return
    const target = /** @type {Element} */ (event.target)
    const list = /** @type {HTMLElement | null} */ (target.closest?.('.schedule-events'))
    if (!list || !root.contains(list)) return
    const piece = target.closest('.schedule-event')
    const held = /** @type {HTMLButtonElement | null} */ (piece?.matches('button') ? piece : null)
    // A link is the browser's to drag, and a finger on an event is a tap or the start of a scroll.
    if (piece && (!held || event.pointerType === 'touch')) return
    const item = held ? events.find((each) => each.id === held.value) ?? null : null
    if (held && (!item || item.allDay)) return
    const kind = held ? partOf(held, event.clientY) : 'create'
    try {
      (held ?? list).setPointerCapture?.(event.pointerId)
    } catch {
      // A pointer the browser no longer knows cannot be captured; the document still hears it.
    }
    drag = { kind, pointer: event.pointerId, touch: event.pointerType === 'touch', x: event.clientX, y: event.clientY, hour: measure(list).at(event.clientY), list, held, item, moving: false, to: null, next: null }
  }, { signal })

  page.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.pointer) return
    // A press whose release never arrived, as when a menu opened over it, is over once no button is down.
    if (event.pointerType === 'mouse' && event.buttons === 0) return cancel()
    // A finger that moves is scrolling the hours; the browser takes the pointer back.
    if (drag.touch) return
    if (!drag.moving) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 4) return
      if (!(measure(drag.list).per > 0)) return
      hold()
    }
    follow(event)
  }, { signal })

  page.addEventListener('pointerup', (event) => {
    if (!drag || event.pointerId !== drag.pointer) return
    const done = drag
    if (done.kind === 'create') {
      let to = done.moving ? done.to : null
      if (!done.moving) {
        // A click, or a tap: an hour from the step it landed in.
        const { from, to: last, per } = measure(done.list)
        if (per > 0) {
          const length = Math.min(last - from, Math.max(unit, 1))
          const start = Math.max(from, Math.min(last - length, Math.floor(done.hour / unit) * unit))
          to = { list: done.list, start, end: start + length }
        }
      }
      drag = null
      if (to) cursor = { start: to.start, end: to.end }
      settleMarks()
      if (!to) return
      const slot = /** @type {HTMLElement | null} */ (to.list.querySelector('.schedule-slot'))
      if (slot) {
        place(slot, to.start, to.end)
        rove(slot)
        // The slot holds focus, so a dialog the page opens gives it back here when it closes.
        slot.focus(/** @type {FocusOptions} */ ({ preventScroll: true, focusVisible: false }))
      }
      // Asked once the release is over: a dialog the page opens for it while the pointer's own events are still
      // going would count the release as a press outside it, and close.
      const detail = times(dateOf(to.list), to.start, to.end)
      // Drawn through the wait, so the stretch does not blink between the release and the question.
      slot?.setAttribute('aria-busy', 'true')
      clearTimeout(asking)
      asking = /** @type {any} */ (setTimeout(() => ask(slot, detail, true), 0))
      return
    }
    drag = null
    settleMarks()
    if (!done.moving || !done.next || !done.item) return
    swallow = true
    setTimeout(() => { swallow = false })
    commit(done.kind, done.item, done.next, true)
  }, { signal })

  page.addEventListener('pointercancel', (event) => {
    if (drag && event.pointerId === drag.pointer) cancel()
  }, { signal })

  page.addEventListener('keydown', (event) => {
    if (drag?.moving && event.key === 'Escape') {
      event.preventDefault()
      cancel(true)
    }
  }, { signal })

  /* The keys. */

  /** The keys on a day's number in a month that is a grid. @param {KeyboardEvent} event @param {HTMLButtonElement} number */
  function monthKey(event, number) {
    const date = day(number.value)
    if (!date || event.altKey) return
    const rtl = getComputedStyle(root).direction === 'rtl'
    const numbers = /** @type {HTMLButtonElement[]} */ ([...(number.closest('.schedule-week')?.querySelectorAll('.schedule-date-number') ?? [])])
    /** @type {string | undefined} */
    let next
    if (event.key === 'PageUp' || event.key === 'PageDown') next = iso(months(date, (event.key === 'PageUp' ? -1 : 1) * (event.shiftKey ? 12 : 1)))
    else if (event.shiftKey) return
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') next = iso(shift(date, (event.key === 'ArrowRight') === rtl ? -1 : 1))
    else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') next = iso(shift(date, event.key === 'ArrowUp' ? -7 : 7))
    else if (event.key === 'Home') next = numbers[0]?.value
    else if (event.key === 'End') next = numbers.at(-1)?.value
    if (!next || !day(next)) return
    event.preventDefault()
    const to = next
    move({ ...value, date: to })
    seek(() => numberOf(to))
  }

  /** The keys on a slot. @param {KeyboardEvent} event @param {HTMLElement} slot */
  function slotKey(event, slot) {
    if (event.altKey) return
    const [from, to] = scale(slot)
    let start = read(slot, '--start', from)
    let end = read(slot, '--end', start + unit)
    const length = end - start
    const date = dateOf(slot)
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      cursor = { start, end }
      ask(slot, times(date, start, end))
      return
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      if (event.shiftKey) return
      event.preventDefault()
      const rtl = getComputedStyle(root).direction === 'rtl'
      const next = iso(shift(/** @type {Date} */ (day(date)), (event.key === 'ArrowRight') === rtl ? -1 : 1))
      cursor = { start, end }
      const beside = slotOf(next)
      if (beside && seen(beside)) {
        place(beside, start, end)
        rove(beside)
        beside.focus()
        return
      }
      // Past the days on show, or onto a day a narrow week hides: the view goes there.
      move({ ...value, date: next })
      seek(() => slotOf(next))
      return
    }
    if (event.key === 'ArrowDown') event.shiftKey ? (end = Math.min(to, end + unit)) : (start = Math.min(to - length, start + unit))
    else if (event.key === 'ArrowUp') event.shiftKey ? (end = Math.max(start + unit, end - unit)) : (start = Math.max(from, start - unit))
    else if (event.key === 'PageDown') start = Math.min(to - length, start + 1)
    else if (event.key === 'PageUp') start = Math.max(from, start - 1)
    else if (event.key === 'Home') start = from
    else if (event.key === 'End') start = to - length
    else return
    event.preventDefault()
    if (!event.shiftKey || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) end = start + length
    cursor = { start, end }
    place(slot, start, end)
    slot.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }

  /** Alt and an arrow on an event on the hours. @param {KeyboardEvent} event @param {HTMLButtonElement} button */
  function eventKey(event, button) {
    const item = events.find((each) => each.id === button.value)
    if (!item || item.allDay) return
    const along = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0
    const rtl = getComputedStyle(root).direction === 'rtl'
    const across = event.shiftKey ? 0 : event.key === 'ArrowLeft' || event.key === 'ArrowRight' ? ((event.key === 'ArrowRight') === rtl ? -1 : 1) : 0
    if (!along && !across) return
    event.preventDefault()
    if (event.shiftKey) {
      // The end moves, and the event stays at least a step long, or as long as it is when that is shorter.
      const change = Math.max(Math.min(0, step - lasting(item.start, item.end)), along)
      commit('resize', item, { start: item.start, end: later(item.end, 0, change) }, false)
      return
    }
    commit('move', item, { start: later(item.start, across, along), end: later(item.end, across, along) }, false)
  }

  root.addEventListener('keydown', (event) => {
    forget()
    answered()
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || drag?.moving) return
    const target = /** @type {Element} */ (event.target)
    const number = /** @type {HTMLButtonElement | null} */ (target.closest?.('.schedule-date-number'))
    if (number?.closest('[role="grid"]')) return monthKey(event, number)
    const slot = /** @type {HTMLElement | null} */ (target.closest?.('.schedule-slot'))
    if (slot) return slotKey(event, slot)
    const button = /** @type {HTMLButtonElement | null} */ (target.closest?.('.schedule-events button.schedule-event'))
    if (button && editable && event.altKey) eventKey(event, button)
  }, { signal })

  // A slot that takes focus by another way than the keys, a screen reader's own, is the one in the tab order.
  root.addEventListener('focusin', (event) => {
    // Focus is back from the dialog that named the stretch, or has moved on: the slot rests.
    const back = pointed && asked === event.target
    answered()
    const slot = /** @type {HTMLElement} */ (event.target)
    // A dialog that closes gives focus back with the keyboard's ring in some browsers, which would draw a slot a
    // pointer marked and its dialog cancelled. Nobody's keys are on it: it lets go, and Tab goes on from there.
    if (back && shows(slot)) return slot.blur()
    if (!slot.matches?.('.schedule-slot')) return
    if (slot.getAttribute('tabindex') !== '0') rove(slot)
    // A slot a renderer wrote has its place and not yet its words: say where it stands.
    if (!slot.hasAttribute('aria-valuetext')) {
      const [from, to] = scale(slot)
      const rest = resting(from, to, null)
      place(slot, read(slot, '--start', rest.start), read(slot, '--end', rest.end))
    }
  }, { signal })

  /** Whether the script gave the title its `tabindex`, to take focus; detaching takes it away again. */
  let gave = false
  signal.addEventListener('abort', () => {
    // Not while the title holds focus, as it may when a renderer attaches again: taking it would drop the focus.
    if (!gave || !title || title.getAttribute('tabindex') !== '-1' || treeOf(root).activeElement === title) return
    title.removeAttribute('tabindex')
  })

  root.addEventListener('click', (click) => {
    const target = /** @type {Element} */ (click.target)
    if (target.closest('.schedule-view-previous')) return move({ ...value, date: turn(value, -1) })
    if (target.closest('.schedule-view-next')) return move({ ...value, date: turn(value, 1) })
    if (target.closest('.schedule-view-today')) return move({ ...value, date: today() })
    const number = /** @type {HTMLButtonElement | null} */ (target.closest('.schedule-date-number'))
    if (number && day(number.value)) {
      const date = number.value
      // Where the stylesheet shows one day at a time, a narrow month's list or a narrow week's day, a number
      // chooses the day to show; the hours of a day are a press on the switch away.
      const chosen = root.querySelector('.schedule-selected')
      const lists = number.closest('.schedule') ? [...root.querySelectorAll('.schedule-events')] : []
      if ((chosen && number.closest('.schedule-month') && seen(chosen)) || lists.some((each) => !seen(each))) {
        move({ ...value, date })
        seek(() => numberOf(date), pressed(page))
        return
      }
      move({ date, view: 'day' })
      // The number that was pressed is gone with the month: focus goes to the name of the day now on show.
      if (title) {
        if (!title.hasAttribute('tabindex')) {
          title.setAttribute('tabindex', '-1')
          gave = true
        }
        // After a press, without the keyboard's ring, which Safari would draw on the name after a tap.
        title.focus(/** @type {FocusOptions} */ (pressed(page) ? { focusVisible: false } : {}))
      }
      return
    }
    const button = /** @type {HTMLButtonElement | null} */ (target.closest('button.schedule-event'))
    if (button && root.contains(button)) {
      if (swallow) {
        swallow = false
        return
      }
      const item = events.find((each) => each.id === button.value)
      if (item) root.dispatchEvent(new CustomEvent('select', { bubbles: true, detail: { id: item.id, event: item, element: button } }))
      return
    }
    // The empty part of a day of a month takes a new event that lasts the day.
    const cell = editable && target.matches('.schedule-date') ? target.querySelector('.schedule-date-number') : null
    const date = cell ? day(/** @type {HTMLButtonElement} */ (cell).value) : null
    if (date) create({ start: iso(date), end: iso(shift(date, 1)), allDay: true })
  }, { signal })

  root.addEventListener('change', (change) => {
    const radio = /** @type {HTMLInputElement} */ (change.target)
    if (change.target === root || !radio.matches?.('.schedule-view-switch input[type="radio"]') || !radio.checked) return
    move({ ...value, view: /** @type {ScheduleViewName} */ (views.includes(/** @type {ScheduleViewName} */ (radio.value)) ? radio.value : 'month') })
  }, { signal })

  // The line of now follows the clock, and a page left open past midnight goes on to the next day. A schedule given
  // its today keeps it.
  if (!given) {
    let date = today()
    const ticking = /** @type {any} */ (setInterval(() => {
      if (drag) return
      const next = today()
      if (next !== date) {
        date = next
        rewrite()
        return
      }
      // The line comes when the clock reaches the hours on show and goes when it leaves them.
      const box = /** @type {HTMLElement | null} */ (root.querySelector('.schedule-day[aria-current="date"]')?.closest('.schedule') ?? null)
      if (!box) return
      const [from, to] = scale(box)
      const hour = present(options.timeZone).minutes / 60
      box.classList.toggle('schedule-now', hour >= from && hour <= to)
      box.style.setProperty('--now', String(Math.round(hour * 1000) / 1000))
    }, 30000))
    // In a test or on a server the clock must not keep the process alive.
    ticking.unref?.()
    signal.addEventListener('abort', () => clearInterval(ticking))
  }

  const detach = /** @type {(() => void) & { value: ScheduleValue, events: ScheduleEvent[] }} */ (Object.defineProperties(() => controller.abort(), {
    value: {
      enumerable: true,
      get: () => ({ ...value }),
      set: (/** @type {ScheduleValue} */ next) => {
        const settled = settle(next, today())
        if (settled.date === value.date && settled.view === value.view) return
        cancel()
        value = settled
        rewrite()
      }
    },
    events: {
      enumerable: true,
      get: () => [...events],
      set: (/** @type {ScheduleEvent[]} */ next) => {
        const given = Array.isArray(next) ? [...next] : []
        const same = alike(given, events)
        events = given
        // A renderer hands over its events again each time it renders. The ones already on show are no news: they
        // end no drag, and answer neither a stretch that is being named nor a change that is on its way.
        if (same) return
        cancel()
        const mine = stayed()
        const carried = pending && events.find((each) => each.id === pending?.id)
        const gone = carried && (carried.start !== pending?.start || carried.end !== pending?.end) && follows(carried)
        rewrite()
        if (gone) went()
        arrive(mine)
      }
    }
  }))
  signal.addEventListener('abort', () => { if (attached.get(root) === controller) attached.delete(root) })

  show()
  return detach
}
