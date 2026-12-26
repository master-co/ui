import { editable } from '@master/ui/behaviors/editable.js'
import { menu } from '@master/ui/behaviors/menu.js'
import { add, list, long, read, reason, summary, weekday, words, write } from './hours.js'

const DAYS = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']
const EXPECTED = [480, 480, 480, 480, 480, 0, 0]
/** What time can be written on. A project that is closed takes no hours after that day. */
const PROJECTS = [
  { id: 'seoul', name: 'Preview region in Seoul' },
  { id: 'release', name: 'January release' },
  { id: 'campaign', name: 'Holiday campaign', closed: '2026-12-23' },
  { id: 'support', name: 'Customer support' },
  { id: 'handbook', name: 'Handbook' },
  { id: 'tokyo', name: 'Tokyo launch' },
]
/** The minutes of each project, from Monday to Sunday. */
const HOURS = {
  seoul: [180, 240, 270, 120, 0, 0, 0],
  release: [180, 150, 180, 150, 0, 0, 0],
  campaign: [120, 90, 180, 0, 0, 0, 0],
  support: [0, 0, 0, 90, 0, 0, 0],
}
const LAST = {
  seoul: [240, 180, 240, 240, 180, 0, 0],
  release: [120, 180, 120, 120, 120, 0, 0],
  campaign: [120, 120, 120, 120, 180, 0, 0],
}

const send = () => new Promise((resolve) => { setTimeout(resolve, 500) })
/** The class that takes a day out of the table where it shows one day at a time. */
const OTHER = 'hidden@container(--max-2xl)'

/**
 * The hours of a week by project and day, written in the table itself. Each cell is an editable: a number at rest, a
 * field once something is typed. This module adds what makes it a sheet: the arrow keys, Delete, taking back, and the
 * totals that follow every change.
 *
 * `days` are the seven days, `today` the one that is open where there is room for one, `projects` what time can be
 * written on, `hours` the minutes that are there already and `last` those of the week before. `expected` is how many
 * minutes each day should have and `limit` how many it may have without a reason. `note` is what came back with the
 * week: the project and the day it is about, and how many minutes stood there. `save` receives the hours, the reason
 * and the answer; when it throws, nothing was sent and the page says so. Returns the function that stops it.
 */
export function mount(root, {
  days = DAYS, today = '2026-12-25', projects = PROJECTS, hours: given = HOURS, last = LAST,
  expected = EXPECTED, limit = 600, note = null, save = send,
} = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const prefix = root.dataset.example
  const find = (name) => root.querySelector(`[data-${name}]`)
  const all = (name) => [...root.querySelectorAll(`[data-${name}]`)]
  const body = find('lines')
  const popover = find('menu')
  const detach = menu(popover)
  const rowsBefore = [...body.children].map((row) => row.cloneNode(true))
  const named = new Map(projects.map((project) => [project.id, project]))
  const copy = (hours) => new Map([...hours].map(([id, minutes]) => [id, [...minutes]]))
  /** The minutes of each line, in the order of the lines. */
  let hours = new Map(Object.entries(given).map(([id, minutes]) => [id, [...minutes]]))
  /** The weeks before each change, so that it can be taken back. */
  const past = []
  let state = 'open'
  let day = Math.max(0, days.indexOf(note?.day ?? today))
  /** The editable of each cell, and whether its field was opened by typing, as in a sheet. */
  const cells = new Map()
  let typing = false

  const closed = (id, index) => Boolean(named.get(id).closed && days[index] > named.get(id).closed)
  const totals = () => days.map((_, index) => add([...hours.values()].map((minutes) => minutes[index])))
  const empty = () => days.map((_, index) => index).filter((index) => expected[index] && !totals()[index])
  const where = (cell) => [cell.closest('[data-line]').dataset.line, Number(cell.dataset.cell)]
  const cellOf = (id, index) => body.querySelector(`[data-line="${id}"] [data-cell="${index}"]`)
  const previewOf = (cell) => cell.querySelector('.editable-preview')
  const fieldOf = (cell) => cell.querySelector('.editable-field')
  const say = (message) => { find('status').textContent = message }

  /** A line of the table for a project: the one that is there, or a new one. */
  function row(id) {
    const there = body.querySelector(`[data-line="${id}"]`)
    if (there && cells.has(there.querySelector('[data-cell]'))) return there
    const node = there ?? find('template="line"').content.querySelector('[data-line]').cloneNode(true)
    if (!there) {
      const { name, closed: until } = named.get(id)
      const shut = Boolean(until && until < days.at(-1))
      node.dataset.line = id
      node.querySelector('[data-name]').textContent = name
      const words = node.querySelector('[data-closed]')
      words.hidden = !shut
      words.textContent = shut ? `Closed on ${long(until)}` : ''
      for (const each of node.querySelectorAll('[id], [aria-labelledby]')) {
        for (const attribute of ['id', 'aria-labelledby']) {
          if (each.hasAttribute(attribute)) each.setAttribute(attribute, each.getAttribute(attribute).replaceAll('-new', `-${id}`))
        }
      }
      body.append(node)
    }
    for (const cell of node.querySelectorAll('[data-cell]')) cells.set(cell, editable(cell.querySelector('.editable')))
    return node
  }

  function show() {
    for (const each of all('line')) if (!hours.has(each.dataset.line)) forget(each)
    for (const [id, minutes] of hours) {
      const line = row(id)
      for (const cell of line.querySelectorAll('[data-cell]')) {
        const index = Number(cell.dataset.cell)
        const shut = closed(id, index)
        fieldOf(cell).placeholder = shut ? '–' : '0'
        cells.get(cell).value = minutes[index] ? write(minutes[index]) : ''
        previewOf(cell).disabled = shut || state !== 'open'
        cell.classList.toggle(OTHER, index !== day)
      }
      line.querySelector('[data-sum]').textContent = write(add(minutes))
    }
    const sums = totals()
    for (const heading of all('day')) heading.classList.toggle(OTHER, Number(heading.dataset.day) !== day)
    for (const total of all('total')) {
      const index = Number(total.dataset.total)
      const [has, of] = [sums[index], expected[index]]
      const over = has > limit
      const less = of > has
      total.classList.toggle(OTHER, index !== day)
      const number = total.querySelector('[data-number]')
      number.textContent = write(has)
      number.classList.toggle('fg-text-strong', Boolean(has || of))
      number.classList.toggle('fg-text-muted', !has && !of)
      const line = total.querySelector('[data-word]')
      line.textContent = over ? `over ${write(limit)}` : less ? `${write(of - has)} short` : ''
      line.classList.toggle('fg-text-amber', over || less)
    }
    for (const option of all('pick')) {
      const index = Number(option.dataset.pick)
      const over = sums[index] > limit
      const less = sums[index] < expected[index]
      option.querySelector('input').checked = index === day
      option.querySelector('[data-hours]').textContent = write(sums[index])
      option.querySelector('[data-mark]').classList.toggle('(visibility:hidden)', !over && !less)
      option.querySelector('[data-why]').textContent = over ? `, over ${write(limit)}` : less ? `, ${write(expected[index] - sums[index])} short` : ''
    }
    const { title, line } = summary(days, sums, expected, today)
    find('all').textContent = write(add(sums))
    find('whole').textContent = `of ${write(add(expected))}`
    find('title').textContent = title
    find('missing').textContent = line

    const long = days.map((date, index) => ({ date, minutes: sums[index] })).filter(({ minutes }) => minutes > limit)
    find('long').hidden = !long.length
    if (long.length) find('long-label').textContent = `Why ${list(long.map(({ date, minutes }) => `${words(minutes)} on ${weekday(date)}`))}?`
    if (note) {
      const now = hours.get(note.project)?.[days.indexOf(note.day)] ?? 0
      find('was').textContent = `${weekday(note.day)}, ${now === note.minutes ? words(now) : `changed from ${write(note.minutes)} to ${words(now)}`}`
      find('note').classList.toggle(OTHER, days.indexOf(note.day) !== day)
    }

    const open = state === 'open'
    const bare = empty().filter((index) => Object.values(last).some((minutes) => minutes[index]))
    find('copying').hidden = !open || !bare.length
    find('copy').textContent = bare.length === expected.filter(Boolean).length ? 'Copy last week'
      : `Copy ${bare.length === 1 ? weekday(days[bare[0]]) : `${bare.length} days`} from last week`
    const others = projects.filter(({ id, closed: until }) => !hours.has(id) && !(until && until < days[0]))
    find('adding').hidden = !open || !others.length
    for (const item of popover.querySelectorAll('[data-project]')) item.hidden = !others.some(({ id }) => id === item.dataset.project)
    find('hint').hidden = !open
    for (const field of all('words')) {
      field.readOnly = !open
      // An answer nobody wrote is not shown as one once the week is sent.
      if (!field.required) field.closest('.field').parentElement.hidden = state === 'sent' && !field.value.trim()
    }
    for (const badge of all('state')) badge.hidden = (badge.dataset.state === 'sent') === open
    find('sending').hidden = state === 'sent'
    find('back').hidden = state !== 'sent'
    return title
  }

  function forget(line) {
    for (const cell of line.querySelectorAll('[data-cell]')) {
      cells.get(cell)?.()
      cells.delete(cell)
    }
    line.remove()
  }

  /** Every change passes here: the week before it is kept, and what was done is said once. */
  function change(next, { message = '', undo = false } = {}) {
    past.push(copy(hours))
    hours = next
    const title = show()
    tell(message, undo)
    return title
  }
  function tell(message, undo = false) {
    find('message').textContent = message || find('message').dataset.message
    find('undoing').hidden = !undo
  }
  function back() {
    if (!past.length || state !== 'open') return
    hours = past.pop()
    tell('')
    say(`Taken back. ${show()}.`)
  }

  /** Say what is wrong with an open field, or take back what was said. Returns whether anything is. */
  function refuse(cell) {
    const [id, index] = where(cell)
    const field = fieldOf(cell)
    const minutes = read(field.value)
    const full = minutes !== null && totals()[index] - hours.get(id)[index] + minutes > 1440
    const wrong = minutes === null || full
    if (wrong) {
      field.setAttribute('aria-invalid', 'true')
      field.setAttribute('aria-describedby', find('hint').id)
      hint(full ? `${weekday(days[index])} would have more than 24 hours.` : reason(field.value))
    } else {
      field.removeAttribute('aria-invalid')
      field.removeAttribute('aria-describedby')
      hint()
    }
    return wrong
  }
  function hint(message) {
    find('hint').textContent = message ?? find('hint').dataset.hint
    find('hint').toggleAttribute('data-wrong', Boolean(message))
  }

  /** The next cell in a direction that is shown and can be written in. */
  function next(cell, down, right) {
    const rows = [...body.querySelectorAll('[data-line]')]
    let line = rows.indexOf(cell.closest('[data-line]'))
    let index = Number(cell.dataset.cell)
    for (;;) {
      line += down
      index += right
      const found = rows[line]?.querySelector(`[data-cell="${index}"]`)
      if (!found) return null
      if (found.checkVisibility() && !previewOf(found).disabled) return found
    }
  }
  const go = (cell) => { if (cell) previewOf(cell).focus() }
  /** The cell that Tab goes to: on along the line, then to the next line. Safari would pass over all of them, since they are buttons. */
  function beside(cell, step) {
    const open = [...cells.keys()].filter((each) => each.checkVisibility() && !previewOf(each).disabled)
      .sort((one, other) => (one.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
    return open[open.indexOf(cell) + step]
  }

  // An editable puts back the saved value when it is left with a wrong one. Here the wrong one stays, to be put right.
  root.addEventListener('blur', (event) => {
    if (event.target.matches('.editable-field:not([hidden])') && refuse(event.target.closest('[data-cell]'))) event.stopPropagation()
  }, { signal, capture: true })

  root.addEventListener('keydown', (event) => {
    const { target, key } = event
    const cell = target.closest('[data-cell]')
    if (event.isComposing || event.keyCode === 229 || event.altKey) return
    if ((event.metaKey || event.ctrlKey) && key.toLowerCase() === 'z' && !event.shiftKey && !target.matches('input, textarea')) {
      if (!past.length) return
      event.preventDefault()
      return back()
    }
    if (!cell || event.metaKey || event.ctrlKey) return
    if (key === 'Tab') {
      const to = beside(cell, event.shiftKey ? -1 : 1)
      if (!to || (target.matches('.editable-field') && refuse(cell))) return
      event.preventDefault()
      return go(to)
    }
    const steps = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }
    if (target.matches('.editable-preview')) {
      if (steps[key]) {
        event.preventDefault()
        go(next(cell, ...steps[key]))
      } else if (key === 'Delete' || key === 'Backspace') {
        event.preventDefault()
        const [id, index] = where(cell)
        if (!hours.get(id)[index]) return
        const week = copy(hours)
        week.get(id)[index] = 0
        say(`${weekday(days[index])}, 0 hours. ${change(week)}.`)
      } else if (key.length === 1 && /[\d.,:]/.test(key)) {
        // Typing on a number replaces it: the field opens with its text selected, and takes the key.
        cells.get(cell).edit()
        typing = true
      }
    } else if (steps[key] && (typing || steps[key][0])) {
      // While a number is being typed the arrows leave the cell. In one that was opened to be changed they move the caret.
      event.preventDefault()
      const to = next(cell, ...steps[key])
      if (to && !refuse(cell)) go(to)
    } else if (key === 'Enter' && !event.repeat && refuse(cell)) {
      event.preventDefault()
      event.stopPropagation()
    }
  }, { signal, capture: true })
  // After the editable has had the key: Enter has saved the field and closed it, Escape has put the number back.
  root.addEventListener('keydown', ({ target, key }) => {
    if (!target.matches('.editable-field[hidden]')) return
    if (key === 'Enter') go(next(target.closest('[data-cell]'), 1, 0))
    if (key === 'Escape') hint()
  }, { signal })
  root.addEventListener('focusin', ({ target }) => { if (!target.matches('.editable-field')) typing = false }, { signal })

  root.addEventListener('input', ({ target }) => {
    if (target.matches('.editable-field')) {
      target.removeAttribute('aria-describedby')
      hint()
    }
    if (target.matches('[data-words]')) target.removeAttribute('aria-invalid')
  }, { signal })
  root.addEventListener('change', ({ target }) => {
    const cell = target.closest('[data-cell]')
    if (cell) {
      const [id, index] = where(cell)
      const minutes = read(cells.get(cell).value)
      // Another way to write the same is no change, but it is written the one way again.
      cells.get(cell).value = minutes ? write(minutes) : ''
      if (minutes === hours.get(id)[index]) return
      const week = copy(hours)
      week.get(id)[index] = minutes
      const title = change(week)
      say(`${weekday(days[index])} ${words(totals()[index])}. ${title}.`)
    } else if (target.closest('[data-pick]')) {
      day = Number(target.closest('[data-pick]').dataset.pick)
      show()
    }
  }, { signal })

  /** The days that have nothing take what they had a week ago. A day with a number in it is not touched. */
  function fill() {
    const week = copy(hours)
    const filled = empty().filter((index) => Object.values(last).some((minutes) => minutes[index]))
    /** What is closed by now, and on which of the days it would have come. */
    const left = new Map()
    for (const [id, minutes] of Object.entries(last)) {
      for (const index of filled) {
        if (!minutes[index]) continue
        if (!named.has(id) || closed(id, index)) left.set(id, [...(left.get(id) ?? []), index])
        else {
          if (!week.has(id)) week.set(id, days.map(() => 0))
          week.get(id)[index] = minutes[index]
        }
      }
    }
    const day = (index) => weekday(days[index])
    const out = [...left].map(([id, on]) => ` ${named.get(id)?.name ?? 'A project'} is closed and was left out${on.length < filled.length ? ` on ${list(on.map(day))}` : ''}.`)
    const message = `${filled.length > 2 ? `${filled.length} days` : list(filled.map(day))} copied from last week.${out.join('')}`
    say(`${message} ${change(week, { message, undo: true })}.`)
    find('undo').focus()
  }

  function addLine(id) {
    const week = copy(hours)
    week.set(id, days.map(() => 0))
    popover.hidePopover()
    const message = `${named.get(id).name} added.`
    change(week, { message, undo: true })
    say(message)
    go(cellOf(id, closed(id, day) || !cellOf(id, day).checkVisibility() ? 0 : day))
  }

  async function submit(event) {
    const open = body.querySelector('.editable-field:not([hidden])')
    if (open) return open.focus()
    const why = root.querySelector('[data-long]:not([hidden]) [data-words]')
    if (why && !why.value.trim()) {
      why.setAttribute('aria-invalid', 'true')
      tell('A long day goes with a reason.')
      say(find('message').textContent)
      return why.focus()
    }
    const answer = root.querySelector('[data-note] [data-words]')
    if (note && !answer.value.trim() && hours.get(note.project)[days.indexOf(note.day)] === note.minutes) {
      tell(`Change ${weekday(note.day)}, or answer the note.`)
      say(find('message').textContent)
      day = days.indexOf(note.day)
      show()
      return go(cellOf(note.project, day))
    }
    const button = event.target.closest('button')
    state = 'sending'
    button.setAttribute('aria-busy', 'true')
    show()
    try {
      // A line without hours is not sent: it was added and not used.
      await save({ hours: Object.fromEntries([...hours].filter(([, minutes]) => add(minutes))), reason: why?.value.trim() ?? '', answer: answer?.value.trim() ?? '' })
      if (signal.aborted) return
      state = 'sent'
      show()
      tell(find('message').dataset.sent)
      find('back').querySelector('button').focus()
    } catch {
      if (signal.aborted) return
      state = 'open'
      show()
      tell('It was not sent. Your hours are still here, so try again.')
      button.focus()
    } finally {
      button.removeAttribute('aria-busy')
    }
    say(find('message').textContent)
  }

  root.addEventListener('click', (event) => {
    const button = event.target.closest('button')
    if (!button) return
    if (button.matches('[data-project]')) addLine(button.dataset.project)
    else if (button.matches('[data-copy]')) fill()
    else if (button.matches('[data-undo]')) {
      back()
      const first = root.querySelector('[data-copying]:not([hidden]) button') ?? find('adding').querySelector('button')
      first.focus()
    } else if (button.matches('[data-send]')) {
      if (state === 'open') submit(event)
    } else if (button.closest('[data-back]')) {
      state = 'open'
      show()
      tell('')
      say('Taken back. You can change it again.')
      find('send').focus()
    }
  }, { signal })

  show()
  tell('')

  return () => {
    controller.abort()
    detach()
    for (const off of cells.values()) off()
    cells.clear()
    hours = new Map(Object.entries(given).map(([id, minutes]) => [id, [...minutes]]))
    body.replaceChildren(...rowsBefore)
    day = Math.max(0, days.indexOf(note?.day ?? today))
    state = 'open'
    for (const field of all('words')) {
      field.value = field.defaultValue
      field.removeAttribute('aria-invalid')
    }
    show()
    for (const off of cells.values()) off()
    find('send').removeAttribute('aria-busy')
    hint()
    tell('')
    say('')
  }
}
