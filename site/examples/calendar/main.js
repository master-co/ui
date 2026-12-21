/**
 * A team calendar on local data. The schedule behavior draws the period and says what the reader did; this
 * module keeps the events: which calendars are on show, what a search leaves, the details of the event that was
 * pressed, and the form that adds or changes one. Where it changes `events`, an application saves. Returns the
 * function that stops it.
 */
import { schedule } from '@master/ui/behaviors/schedule.js'
import { calendar } from '@master/ui/behaviors/calendar.js'
import { combobox } from '@master/ui/behaviors/combobox.js'
import { events as seed, people, zone } from './events.js'

const today = '2026-11-13T10:24'
const locale = 'en-US'
const views = ['month', 'week', 'day', 'agenda']

/** `YYYY-MM-DDTHH:mm`, a number of minutes on, on the clock. */
const later = (text, minutes) => {
  const [date, time = '00:00'] = text.split('T')
  const [year, month, day] = date.split('-').map(Number)
  const [hour, minute] = time.split(':').map(Number)
  const moved = new Date(Date.UTC(year, month - 1, day, hour, minute + minutes))
  return moved.toISOString().slice(0, 16)
}

/** A repeating event as its occurrences over the eight weeks to come; the first keeps the id. */
function occurrences(event, repeat) {
  if (!repeat) return [event]
  const all = []
  for (let index = 0; index < 56 && all.length < 40; index++) {
    const start = later(event.start, index * 1440)
    const day = new Date(`${start.slice(0, 10)}T12:00Z`)
    const first = new Date(`${event.start.slice(0, 10)}T12:00Z`)
    const fits = repeat === 'daily' ? day.getUTCDay() % 6 !== 0 : repeat === 'weekly' ? index % 7 === 0 : day.getUTCDate() === first.getUTCDate()
    if (!fits) continue
    const each = { ...event, id: index ? `${event.id}@${start.slice(0, 10)}` : event.id, start: event.allDay ? start.slice(0, 10) : start, end: later(event.end, index * 1440).slice(0, event.allDay ? 10 : 16) }
    all.push(each)
  }
  return all.length ? all : [event]
}

export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const view = root.querySelector('.schedule-view')
  const details = root.querySelector('#calendar-event')
  const dialog = root.querySelector('#calendar-form')
  const drawer = root.querySelector('#calendar-panel')
  const finder = root.querySelector('#calendar-search')
  const form = dialog.querySelector('form')
  const status = view.querySelector('.schedule-status')
  // The header's field, and the one in a popover where the header has room for a button only: the same words.
  const searches = [...root.querySelectorAll('[data-search]')]
  let sought = ''
  const list = root.querySelector('[data-calendars]')

  /** Every event the application has, whatever is on show. */
  let all = seed.map((event) => ({ ...event }))
  let serial = 0
  /** The event the details and the form are about; none while the form adds one. */
  let current = null

  const shown = () => {
    const on = new Set([...list.querySelectorAll('input:checked')].map((input) => input.value))
    return all.filter((event) => on.has(event.category) && matches(event))
  }
  const matches = (event) => {
    const words = sought.trim().toLowerCase()
    return !words || [event.title, event.where, ...(event.who ?? [])].join(' ').toLowerCase().includes(words)
  }

  /* The address carries the view and the day, so a reload or a shared link opens the same week. */
  const address = new URLSearchParams(root.ownerDocument.defaultView.location.search)
  // Where the week would show one day: the body's 36rem and the view's padding.
  const narrow = root.getBoundingClientRect().width < 608
  const first = {
    date: /^\d{4}-\d{2}-\d{2}$/.test(address.get('date') ?? '') ? address.get('date') : today.slice(0, 10),
    // A phone starts on the agenda: a list reads better there than seven columns.
    view: views.includes(address.get('view')) ? address.get('view') : narrow ? 'agenda' : 'week',
  }
  const board = schedule(view, {
    events: shown(), value: first, today, locale, weekStart: 1,
    from: 8, to: 18, work: [9, 18], timeZone: zone, editable: true, step: 15,
    messages: { empty: 'Nothing scheduled' },
  })
  const filtered = root.querySelector('[data-filtered]')
  const draw = () => {
    board.events = shown()
    // What a search leaves, in words under the header: the field may be out of sight, in its popover.
    const words = sought.trim()
    filtered.hidden = !words
    if (!words) return
    const count = all.filter(matches).length
    filtered.querySelector('[data-matches]').textContent = `${count === 1 ? '1 event matches' : `${count || 'No'} events match`} “${words}”`
  }
  /** An agenda opens on today, where the month has it: what is past is a scroll away. */
  const settle = () => {
    if (board.value.view !== 'agenda') return
    const body = view.querySelector('.schedule-view-body')
    const day = body.querySelector('.schedule-agenda-day[aria-current="date"]')
    // The body's own scroll, not scrollIntoView, which would move a page this one is framed in.
    if (day) body.scrollTop += day.getBoundingClientRect().top - body.getBoundingClientRect().top
  }
  settle()

  const jump = root.querySelector('#calendar-jump')
  const picker = calendar(jump, { value: first.date, locale, weekStart: 1 })
  jump.addEventListener('change', () => {
    if (typeof picker.value !== 'string' || picker.value === board.value.date) return
    board.value = { ...board.value, date: picker.value }
    remember()
    // In the drawer, a day that was picked is the answer: the drawer closes on the schedule.
    if (drawer.open) drawer.close()
  }, { signal })
  function remember() {
    const { date, view: name } = board.value
    if (picker.value !== date) picker.value = date
    try {
      const { history, location } = root.ownerDocument.defaultView
      const next = new URL(location.href)
      next.searchParams.set('view', name)
      next.searchParams.set('date', date)
      history.replaceState(history.state, '', next)
    } catch {
      // A document without an address of its own, such as a preview, keeps none.
    }
  }
  view.addEventListener('change', (event) => {
    if (event.target !== view) return
    remember()
    settle()
  }, { signal })

  /*
   * The picker and the calendars stand in the aside while the shell shows it, and in the drawer while it does
   * not. The same elements move, so what is checked, and the month the picker is on, move with them.
   */
  const panel = root.querySelector('[data-panel]')
  const home = root.querySelector('[data-panel-home]')
  const away = root.querySelector('[data-panel-away]')
  const toggle = root.querySelector('[data-panel-toggle]')
  const scope = root.ownerDocument.defaultView
  // The application's navigation is a rail beside the calendar, and a drawer where the shell has no room for it.
  const rail = root.querySelector('.shell-sidebar')
  const menu = root.querySelector('#calendar-nav')
  function place() {
    // The rail is back: its drawer has nothing left to show either.
    if (menu.open && scope.getComputedStyle(rail).display !== 'none') menu.close()
    const standing = scope.getComputedStyle(home).display !== 'none'
    const target = standing ? home : away
    if (panel.parentNode === target) return
    const active = root.ownerDocument.activeElement
    const focused = panel.contains(active) ? active : null
    // The aside is back: its drawer has nothing left to show.
    if (standing && drawer.open) drawer.close()
    if ('moveBefore' in target) target.moveBefore(panel, null)
    else target.append(panel)
    if (focused) (standing ? focused : toggle).focus()
  }
  const observer = new scope.ResizeObserver(place)
  observer.observe(root)
  place()

  /* Which calendars are on show. */
  list.addEventListener('change', draw, { signal })
  const seek = (words) => {
    sought = words
    for (const each of searches) if (each.value !== words) each.value = words
    draw()
  }
  for (const each of searches) {
    each.addEventListener('input', () => seek(each.value), { signal })
    // Enter in the popover's field is the answer: the popover closes on what it found.
    each.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || !finder.contains(each) || !finder.matches(':popover-open')) return
      // Prevented, or the key would go on to press the button that focus returns to, and open the popover again.
      event.preventDefault()
      finder.hidePopover()
    }, { signal })
  }
  root.querySelector('[data-clear]').addEventListener('click', () => {
    seek('')
    view.querySelector('.schedule-view-body').focus()
  }, { signal })

  /* The details of an event, in a popover by the event. */
  const field = (name) => details.querySelector(`[data-field="${name}"]`)
  const nameOf = (category) => list.querySelector(`input[value="${category}"]`)?.closest('label')?.textContent.trim() ?? category
  view.addEventListener('select', ({ detail }) => {
    current = all.find((event) => event.id === detail.id) ?? null
    if (!current) return
    const badge = field('calendar')
    badge.className = `badge badge-category badge-dot category-${current.category}`
    badge.textContent = nameOf(current.category)
    field('title').textContent = current.title
    // The event's own name says when it is, in words, after its title.
    field('when').textContent = detail.element.getAttribute('aria-label').slice(current.title.length + 2)
    field('where').textContent = current.where || 'No place set'
    field('who').replaceChildren(...(current.who?.length ? current.who : ['No guests']).map((name) => {
      const row = root.ownerDocument.createElement('span')
      row.className = 'flex items-center gap-xs'
      if (people[name]) {
        const initials = name.split(/[\s-]+/).filter((part, index, parts) => index === 0 || index === parts.length - 1).map((part) => part[0]).join('').toUpperCase()
        row.innerHTML = `<span class="avatar avatar-xs" aria-hidden="true"><img class="avatar-image" src="/demo/people/${people[name]}.webp" alt="" width="20" height="20"><span class="avatar-fallback">${initials}</span></span>`
      }
      row.append(name)
      return row
    }))
    // The popover stands by the event that opened it, where the browser can anchor it to its source.
    try {
      details.showPopover({ source: detail.element })
    } catch {
      details.showPopover()
    }
  }, { signal })

  /* The form: one for a new event and for a change. */
  const control = (name) => form.elements.namedItem(name)
  const whole = () => {
    const on = control('allDay').checked
    for (const each of form.querySelectorAll('[data-timed]')) each.hidden = on
    for (const each of form.querySelectorAll('[data-whole]')) each.hidden = !on
    control('date').required = control('start').required = control('end').required = !on
    control('from').required = control('until').required = on
  }
  /*
   * The guests are chosen from the workspace's people, each a chip in the field; a name the list does not hold,
   * someone from outside, is added with the action under the matches and is then an option like the others.
   */
  const guestBox = form.querySelector('[data-guests]')
  const guestList = guestBox.querySelector('.listbox')
  const adding = guestBox.querySelector('.listbox-action')
  const guests = combobox(guestBox, { name: 'guests' })
  const known = () => [...guestList.querySelectorAll('.listbox-option:not(.listbox-action)')].map((option) => option.dataset.value)
  /** A guest the list does not hold yet, written as an option before its empty line. */
  const person = (name) => {
    if (known().includes(name)) return
    const option = root.ownerDocument.createElement('div')
    option.className = 'listbox-option'
    option.setAttribute('role', 'option')
    option.setAttribute('aria-checked', 'false')
    option.dataset.value = name
    option.textContent = name
    guestList.querySelector('.listbox-empty').before(option)
  }
  // The action offers the name typed while nobody in the list has it, and goes once somebody does.
  const offer = () => {
    const name = guests.query.trim()
    adding.hidden = !name || known().some((each) => each.toLowerCase() === name.toLowerCase())
    adding.querySelector('[data-guest-add]').textContent = `Add “${name}”`
  }
  guestBox.addEventListener('input', offer, { signal })
  adding.addEventListener('click', () => {
    const name = guests.query.trim()
    if (!name) return
    person(name)
    guests.value = [...guests.value, name]
    // The field starts the next search, as after any choice; the list stays open.
    guests.query = ''
    offer()
  }, { signal })

  control('allDay').addEventListener('change', () => {
    // The day goes with the form from one shape to the other.
    if (control('allDay').checked) control('from').value = control('until').value = control('date').value
    else control('date').value = control('from').value || control('date').value
    whole()
  }, { signal })

  /** @param {{ start: string, end: string, allDay: boolean }} stretch @param {object | null} event */
  function ask(stretch, event) {
    current = event
    form.reset()
    dialog.querySelector('.dialog-title').textContent = event ? 'Edit event' : 'New event'
    control('title').value = event?.title ?? ''
    control('allDay').checked = stretch.allDay
    control('date').value = control('from').value = stretch.start.slice(0, 10)
    control('start').value = stretch.allDay ? '10:00' : stretch.start.slice(11)
    control('end').value = stretch.allDay ? '11:00' : stretch.end.slice(11)
    // An all-day event's end is exclusive; the form asks for its last day.
    control('until').value = stretch.allDay ? later(stretch.end, -1440).slice(0, 10) : stretch.start.slice(0, 10)
    control('category').value = event?.category ?? 'green'
    control('where').value = event?.where ?? ''
    for (const name of event?.who ?? []) person(name)
    guests.value = event?.who ?? []
    guests.query = ''
    offer()
    control('end').setCustomValidity('')
    whole()
    if (details.matches(':popover-open')) details.hidePopover()
    dialog.showModal()
  }
  for (const button of root.querySelectorAll('[data-new]')) {
    button.addEventListener('click', () => {
      // The next half hour from now on the day on show, for an hour.
      const start = `${board.value.date}T10:30`
      ask({ start, end: later(start, 60), allDay: false }, null)
    }, { signal })
  }
  view.addEventListener('create', ({ detail }) => ask(detail, null), { signal })
  details.querySelector('[data-edit]').addEventListener('click', () => current && ask({ start: current.start, end: current.end, allDay: Boolean(current.allDay) }, current), { signal })
  details.querySelector('[data-delete]').addEventListener('click', () => {
    if (!current) return
    all = all.filter((event) => event !== current)
    status.textContent = `Deleted ${current.title}`
    current = null
    details.hidePopover()
    draw()
    view.querySelector('.schedule-view-body').focus()
  }, { signal })

  form.addEventListener('submit', (submit) => {
    const allDay = control('allDay').checked
    const date = allDay ? control('from').value : control('date').value
    const start = allDay ? date : `${date}T${control('start').value}`
    // An end at or before the start is the next day's: an event may run past midnight.
    const end = allDay
      ? later(`${control('until').value < date ? date : control('until').value}T00:00`, 1440).slice(0, 10)
      : control('end').value > control('start').value ? `${date}T${control('end').value}` : `${later(`${date}T00:00`, 1440).slice(0, 10)}T${control('end').value}`
    const who = [...guests.value]
    const next = { ...(current ?? { id: `event-${++serial}` }), title: control('title').value.trim() || 'Untitled', start, end, allDay, category: control('category').value, where: control('where').value.trim(), who }
    // The events are kept one by one: a repeat writes the ones to come, from a new event or from one that is changed.
    const written = occurrences(next, control('repeat').value)
    all = current ? all.flatMap((event) => event === current ? written : [event]) : [...all, ...written]
    status.textContent = `${current ? 'Saved' : 'Added'} ${next.title}`
    current = null
    // The event's calendar is turned on, so what was just saved is on show.
    const box = list.querySelector(`input[value="${next.category}"]`)
    if (box) box.checked = true
    sought = ''
    for (const each of searches) each.value = ''
    board.value = { ...board.value, date: start.slice(0, 10) }
    remember()
    draw()
    submit.preventDefault()
    dialog.close()
    // Focus goes to the event that was saved: what opened the form may be gone, or drawn again.
    const saved = [...view.querySelectorAll('.schedule-event')].find((element) => element.getAttribute('value') === next.id)
    ;(saved ?? view.querySelector('.schedule-view-body')).focus()
  }, { signal })

  /* A move or a new end: the events are kept here, so the change is taken here and given back. */
  for (const kind of ['move', 'resize']) {
    view.addEventListener(kind, (event) => {
      const { id, start, end } = event.detail
      event.preventDefault()
      all = all.map((each) => each.id === id ? { ...each, start, end } : each)
      draw()
    }, { signal })
  }

  /* Add calendar: the next of a few calendars the workspace has, each with a color nobody uses yet. An
     application would ask for the name and the color. */
  const spare = [['pink', 'Design'], ['amber', 'Support'], ['cyan', 'Security'], ['lime', 'Finance']]
  const add = root.querySelector('[data-add-calendar]')
  add.addEventListener('click', () => {
    const [category, name] = spare.shift() ?? []
    if (!category) return
    const label = list.querySelector('label').cloneNode(true)
    const box = label.querySelector('input')
    label.className = `check category-${category}`
    box.value = category
    box.checked = true
    box.nextSibling.textContent = name
    list.append(label)
    control('category').append(new Option(name, category))
    status.textContent = `Added ${name}`
    // Focus goes to the calendar that was made, each time, so the last one does not leave it on a dead button.
    box.focus()
    if (!spare.length) add.disabled = true
  }, { signal })

  remember()
  return () => {
    controller.abort()
    observer.disconnect()
    board()
    picker()
    guests()
    for (const each of [dialog, drawer, menu]) if (each.open) each.close()
    for (const each of [details, finder]) if (each.matches(':popover-open')) each.hidePopover()
    home.append(panel)
  }
}
