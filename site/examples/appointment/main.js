import { calendar } from '@master/ui/behaviors/calendar.js'
import { MINUTES, openings, takenMeanwhile } from './openings.js'

/** Offered in the list beside the visitor's own zone, which is found and chosen for them. */
const ZONES = ['Asia/Taipei', 'Asia/Tokyo', 'Asia/Seoul', 'Asia/Singapore', 'Europe/Berlin', 'Europe/London', 'America/New_York', 'America/Los_Angeles']

/** Cities that browsers still give under an older name. */
const NAMES = { Calcutta: 'Kolkata', Katmandu: 'Kathmandu', Rangoon: 'Yangon', Saigon: 'Ho Chi Minh City' }

const PARTS = [['Night', 6], ['Morning', 12], ['Afternoon', 18], ['Evening', 24]]

/**
 * Booking a time with one person. The free times are instants; the visitor's time zone decides which day each
 * falls on and what the clock says, so another zone moves both and keeps the choice. The calendar behavior draws
 * the month and closes the days that hold no free time, the times are native radios, and the choice is said in a
 * sentence before the button. Nothing is sent: a timer stands in for the request, and refuses the one time that is
 * taken meanwhile. Returns the function that stops it.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (selector) => root.querySelector(selector)
  /** Write words where they changed, so a live region does not say the same thing twice. */
  const put = (selector, words) => { if (find(selector).textContent !== words) find(selector).textContent = words }
  /** The markup's own templates, so what the script adds is drawn by the classes the page already holds. */
  const copy = (name) => find(`template[data-${name}]`).content.firstElementChild.cloneNode(true)
  const form = find('form')
  const month = find('.calendar')
  const button = find('[data-book]')
  const select = form.elements.zone
  let free = openings(new Date(), 60)
  const own = Intl.DateTimeFormat().resolvedOptions().timeZone
  let zone = own
  let day = ''
  /** The start that is chosen, and the one that is booked, as instants. */
  let choice = null
  let booked = null
  /** The start that was chosen and refused, until another is chosen; how often the call was moved; the request on its way. */
  let lost = null
  let moves = 0
  let request = 0

  const write = (options) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, ...options })
  /** The day an instant falls on in the visitor's zone, as YYYY-MM-DD. */
  const dayOf = (instant) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant)
  const gone = takenMeanwhile(free, dayOf)
  const clock = (instant) => write({ hour: '2-digit', minute: '2-digit' }).format(instant)
  const long = (instant) => write({ weekday: 'long', day: 'numeric', month: 'long' }).format(instant).replace(',', '')
  const span = (instant) => `${clock(instant)} to ${clock(new Date(instant.getTime() + MINUTES * 60000))}`
  const city = (id) => {
    const name = id.split('/').pop().replaceAll('_', ' ')
    return NAMES[name] ?? name
  }
  const offset = (id, instant) => new Intl.DateTimeFormat('en-GB', { timeZone: id, timeZoneName: 'shortOffset' }).formatToParts(instant).find((part) => part.type === 'timeZoneName').value
  const iso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

  let picker
  /** The month, with every day closed that has no free time in this zone. */
  function drawMonth() {
    const open = new Set(free.map(dayOf))
    if (!open.has(day)) day = dayOf(choice ?? free[0])
    const days = [...open].sort()
    picker = calendar(month, { value: day, month: day.slice(0, 7), min: days[0], max: days.at(-1), weekStart: 1, locale: 'en-GB', disabled: (date) => !open.has(iso(date)) })
  }

  /** The times of the chosen day, under the part of the day they fall in. */
  function drawTimes() {
    const times = free.filter((instant) => dayOf(instant) === day)
    put('#appointment-day', long(times[0]))
    put('[data-free]', `${times.length} ${times.length === 1 ? 'time' : 'times'} free`)
    // The offsets are those of this day: a zone that moves its clocks has another one in summer.
    for (const option of select.options) option.textContent = `${city(option.value)} (${offset(option.value, times[0])})`
    let from = 0
    find('[data-times]').replaceChildren(...PARTS.flatMap(([name, until]) => {
      const hour = (instant) => Number(clock(instant).slice(0, 2))
      const some = times.filter((instant) => hour(instant) >= from && hour(instant) < until)
      from = until
      if (!some.length) return []
      const group = copy('part')
      group.querySelector('legend').textContent = name
      group.querySelector('div').append(...some.map((instant) => {
        const label = copy('time')
        const input = label.querySelector('input')
        input.value = instant.toISOString()
        input.checked = choice?.getTime() === instant.getTime()
        label.lastChild.data = clock(instant)
        return label
      }))
      return [group]
    }))
  }

  /** The choice in one sentence, and what the button does with it. */
  function say() {
    const place = `${city(zone)} time`
    put('[data-choice]', choice ? `${long(choice)}, ${span(choice)}` : lost ? `${clock(lost)} has just been taken` : 'Choose a time')
    put('[data-note]', booked ? `Your call stays on ${long(booked)}, ${clock(booked)}, until you move it.`
      : choice ? place
      : lost ? `Choose another time on ${find('#appointment-day').textContent}.` : `Shown in ${place}.`)
    button.textContent = booked ? 'Move the call' : 'Book the call'
    // The invitation has its address already when a call is moved; what the visitor may want then is a way back.
    find('[data-address]').hidden = Boolean(booked)
    find('[data-keep]').hidden = !booked
  }

  function draw() {
    drawMonth()
    drawTimes()
    say()
  }

  /** The call as a file any calendar opens. The booking's own id with a higher sequence moves the call added before. */
  function file() {
    const stamp = (instant) => instant.toISOString().replace(/[-:]|\.\d+/g, '')
    const text = (words) => words.replace(/[\\;,]/g, '\\$&').replaceAll('\n', '\\n')
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Atlas//Booking//EN', 'BEGIN:VEVENT',
      'UID:call-4821@atlas.dev', `SEQUENCE:${moves}`, `DTSTAMP:${stamp(new Date())}`,
      `DTSTART:${stamp(booked)}`, `DTEND:${stamp(new Date(booked.getTime() + MINUTES * 60000))}`,
      `SUMMARY:${text(find('#appointment-title').textContent)}`, `DESCRIPTION:${text('With Po-han Chen, by video. The link is in the invitation.')}`,
      'END:VEVENT', 'END:VCALENDAR', '']
    return `data:text/calendar;charset=utf-8,${encodeURIComponent(lines.join('\r\n'))}`
  }

  const without = (start) => free.filter((instant) => instant.getTime() !== start.getTime())

  function show(done) {
    find('[data-picker]').hidden = done
    find('[data-booked]').hidden = !done
    root.setAttribute('aria-labelledby', done ? 'appointment-booked' : 'appointment-title')
  }

  function finish(start) {
    if (booked) moves++
    // The new time is taken from now on, and the one it replaces is free again.
    free = [...without(start), ...(booked ? [booked] : [])].sort((a, b) => a - b)
    booked = start
    find('[data-booked-what]').textContent = moves ? 'Your new time with Po-han Chen' : 'Booked with Po-han Chen'
    find('#appointment-booked').textContent = long(booked)
    find('[data-booked-time]').textContent = `${span(booked)}, ${city(zone)} time`
    find('[data-booked-email]').textContent = `Sent to ${form.elements.email.value}`
    find('[data-calendar]').href = file()
    show(true)
    find('#appointment-booked').focus()
  }

  /** The time went while the visitor read: it leaves the list, the day stays, and the sentence says why. */
  function refuse(start) {
    lost = start
    choice = null
    free = without(start)
    draw()
  }

  select.append(...[...new Set([own, ...ZONES])].map((id) => {
    const option = new Option(city(id), id, id === own, id === own)
    option.className = 'select-option'
    return option
  }))

  month.addEventListener('change', () => {
    day = picker.value
    // A time belongs to its day: another day starts with none chosen.
    choice = lost = null
    drawTimes()
    say()
  }, { signal })

  form.addEventListener('change', ({ target }) => {
    if (target === select) {
      zone = select.value
      if (choice) day = dayOf(choice)
      draw()
    } else if (target.name === 'time') {
      choice = new Date(target.value)
      lost = null
      say()
    }
  }, { signal })

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    if (button.getAttribute('aria-busy') === 'true') return
    button.setAttribute('aria-busy', 'true')
    // What was asked for, whatever the visitor presses while the answer is on its way.
    const start = choice
    const spinner = document.createElement('span')
    spinner.className = 'spinner spinner-inline'
    spinner.setAttribute('aria-hidden', 'true')
    button.prepend(spinner)
    // The request. The server looks once more whether the time is free, and its answer decides.
    request = setTimeout(() => {
      button.removeAttribute('aria-busy')
      if (start.getTime() === gone.getTime()) refuse(start)
      else finish(start)
    }, 700)
  }, { signal })

  find('[data-reschedule]').addEventListener('click', () => {
    day = dayOf(booked)
    choice = lost = null
    draw()
    show(false)
    month.querySelector('.calendar-day[tabindex="0"]')?.focus()
  }, { signal })

  find('[data-keep]').addEventListener('click', () => {
    show(true)
    find('#appointment-booked').focus()
  }, { signal })

  draw()
  return () => {
    controller.abort()
    clearTimeout(request)
    picker()
  }
}
