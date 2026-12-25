/** The week as it is saved: the spans of each day that is on, as clock times in the person's own zone. */
const WEEK = {
  Monday: [['09:00', '12:00'], ['14:00', '17:00']],
  Tuesday: [['09:00', '12:00'], ['14:00', '17:00']],
  Wednesday: [['09:00', '12:00'], ['14:00', '17:00']],
  Thursday: [['09:00', '12:00'], ['14:00', '17:00']],
  Friday: [['09:00', '12:00']],
  Saturday: [],
  Sunday: [],
}
const USUAL = [['09:00', '17:00']]

const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
const time = (value) => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`
const list = new Intl.ListFormat('en-GB', { type: 'conjunction' })
/** A clock time as the reader's own fields write it, 14:00 or 02:00 PM, so a sentence about one can be copied into it. */
const { hour12 } = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions()
const clock = (text) => new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', hour12, timeZone: 'UTC' }).format(minutes(text) * 60000).replace(/^24/, '00')

/**
 * The week a person can be booked. Each day is a list of spans, native time fields two by two; a day without one
 * is off. A span that ends before it starts, or that runs into another, says so under itself and is not saved.
 * Copying gives a day's spans to the days that are ticked. Returns the function that stops it.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const form = root.querySelector('form')
  const popover = root.querySelector('[popover]')
  const status = root.querySelector('[data-status]')
  const rows = new Map([...root.querySelectorAll('[data-day]')].map((row) => [row.dataset.day, row]))
  /** What a day held before it was switched off, given back when it is switched on again. */
  const before = new Map()
  let source = ''

  const spansOf = (day) => [...rows.get(day).querySelectorAll('[data-spans] > *')]
  const read = (span) => [span.querySelector('[data-from]').value, span.querySelector('[data-to]').value]
  const words = (span) => (read(span).every(Boolean) ? read(span).map(clock).join(' to ') : 'these hours')

  /** Where Add puts new hours: an hour after the last ones, or before the first where the day has no room left, or nowhere. */
  function room(day) {
    const times = spansOf(day).flatMap(read).filter(Boolean).map(minutes)
    if (!times.length) return USUAL[0]
    const [first, last] = [Math.min(...times), Math.max(...times)]
    if (last <= 22 * 60) return [time(last + 60), time(Math.min(last + 180, 23 * 60 + 59))]
    return first >= 180 ? [time(first - 180), time(first - 60)] : null
  }

  /** Name every control by its day and its place, and show what the day has: its spans, or that it is off. */
  function draw(day) {
    const row = rows.get(day)
    const spans = spansOf(day)
    row.querySelector('[data-on]').checked = spans.length > 0
    row.querySelector('[data-off]').hidden = spans.length > 0
    for (const part of row.querySelectorAll('[data-open]')) part.hidden = !spans.length
    row.querySelector('[data-add]').disabled = !room(day)
    spans.forEach((span, index) => {
      const name = spans.length > 1 ? `${day}, hours ${index + 1}` : `${day}, hours`
      const error = span.querySelector('[data-error]')
      error.id = `hours-${day}-${index}`
      span.setAttribute('aria-label', name)
      for (const [part, words] of [['from', 'from'], ['to', 'until']]) {
        const field = span.querySelector(`[data-${part}]`)
        field.setAttribute('aria-label', `${day}, ${words}`)
        field.setAttribute('aria-describedby', error.id)
      }
      span.querySelector('[data-remove]').setAttribute('aria-label', `Remove ${words(span)} on ${day}`)
    })
    check(day)
    total()
  }

  /** Why a span cannot be kept, in words, or nothing. The later of two that meet is the one that says it. */
  function check(day) {
    const spans = spansOf(day).map((span) => ({ span, from: read(span)[0], to: read(span)[1] }))
    for (const { span, from, to } of spans) {
      let reason = ''
      const other = spans.find((each) => each.span !== span && each.from && each.to && from && to
        && minutes(from) < minutes(each.to) && minutes(each.from) < minutes(to)
        && (minutes(each.from) < minutes(from) || (each.from === from && spans.indexOf(each) < spans.findIndex((one) => one.span === span))))
      if (!from || !to) reason = 'Give both a start and an end.'
      else if (minutes(to) <= minutes(from)) reason = `End after ${clock(from)}.`
      else if (other) reason = `Overlaps ${clock(other.from)} to ${clock(other.to)}. Start at ${clock(other.to)} or later.`
      span.querySelector('[data-error]').textContent = reason
      for (const field of span.querySelectorAll('input')) {
        if (reason && (other || !field.value || field.matches('[data-to]'))) field.setAttribute('aria-invalid', 'true')
        else field.removeAttribute('aria-invalid')
      }
    }
  }

  function total() {
    const on = [...rows.keys()].filter((day) => spansOf(day).length)
    const sum = on.flatMap(spansOf).filter((span) => !span.querySelector('[aria-invalid]')).reduce((all, span) => all + minutes(read(span)[1]) - minutes(read(span)[0]), 0)
    const hours = Math.floor(sum / 60)
    root.querySelector('[data-total]').textContent = on.length
      ? `${hours}${sum % 60 ? ` h ${sum % 60} min` : hours === 1 ? ' hour' : ' hours'} over ${on.length} ${on.length === 1 ? 'day' : 'days'}`
      : 'Nobody can book you while every day is off.'
  }

  function make([from, to]) {
    const span = root.querySelector('template[data-span]').content.firstElementChild.cloneNode(true)
    span.querySelector('[data-from]').value = from
    span.querySelector('[data-to]').value = to
    return span
  }

  function write(day, spans) {
    rows.get(day).querySelector('[data-spans]').replaceChildren(...spans.map(make))
    draw(day)
  }

  root.addEventListener('change', ({ target }) => {
    const day = target.closest('[data-day]')?.dataset.day
    if (!day) return
    if (target.matches('[data-on]')) {
      if (target.checked) write(day, before.get(day) ?? USUAL)
      else {
        before.set(day, spansOf(day).map(read))
        write(day, [])
      }
    } else draw(day)
  }, { signal })

  root.addEventListener('click', ({ target }) => {
    const button = target.closest('button')
    const day = button?.closest('[data-day]')?.dataset.day
    if (!day) return
    if (button.matches('[data-add]')) {
      const hours = room(day)
      const span = make(hours)
      // Kept in the order of the day: hours that go before the first stand before it.
      const later = minutes(hours[0]) > minutes(read(spansOf(day)[0])[0] || '00:00')
      rows.get(day).querySelector('[data-spans]')[later ? 'append' : 'prepend'](span)
      draw(day)
      span.querySelector('[data-from]').focus()
    } else if (button.matches('[data-remove]')) {
      const spans = spansOf(day)
      const index = spans.indexOf(button.closest('[role="group"]'))
      const removed = words(spans[index])
      if (spans.length === 1) before.set(day, [read(spans[0])])
      spans[index].remove()
      draw(day)
      const next = spansOf(day)[index] ?? spansOf(day)[index - 1]
      ;(next?.querySelector('[data-remove]') ?? rows.get(day).querySelector('[data-on]')).focus()
      status.textContent = next ? `Removed ${removed} from ${day}.` : `${day} is off.`
    } else if (button.matches('[data-copy]')) {
      source = day
      root.querySelector('#hours-copy-title').textContent = `Copy ${day} to`
      for (const label of popover.querySelectorAll('[data-target]')) {
        label.hidden = label.dataset.target === day
        // The days that are on already are the likely ones: the weekend is left for the reader to add.
        label.querySelector('input').checked = !label.hidden && spansOf(label.dataset.target).length > 0
      }
    }
  }, { signal })

  root.querySelector('[data-copy-form]').addEventListener('submit', (event) => {
    event.preventDefault()
    const days = [...popover.querySelectorAll('input:checked')].map((input) => input.value)
    for (const day of days) write(day, spansOf(source).map(read))
    popover.hidePopover()
    status.textContent = days.length ? `The hours of ${source} are copied to ${list.format(days)}.` : 'No day was ticked, so nothing was copied.'
  }, { signal })

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const wrong = form.querySelector('[data-spans] [aria-invalid]')
    if (wrong) wrong.focus()
    else {
      // Here the application saves the week: each day with its spans, and the zone they are in.
      total()
      root.querySelector('[data-total]').prepend('Saved. ')
      status.textContent = 'Working hours saved.'
    }
  }, { signal })

  for (const [day, spans] of Object.entries(WEEK)) write(day, spans)
  return () => controller.abort()
}
