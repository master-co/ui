import { menu } from '@master/ui/behaviors/menu.js'
import { away, clashes, fit, length, long, times, total, weekday } from './rules.js'

const DAYS = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10']
/** Everybody who works in the shop, with the hours of their contract and the days they are away. */
const PEOPLE = [
  { id: 'anchi', name: 'An-chi Hsu', hours: 30, away: [] },
  { id: 'weiting', name: 'Wei-ting Chang', hours: 24, away: [['2027-01-09', '2027-01-09']] },
  { id: 'hsinyi', name: 'Hsin-yi Lai', hours: 30, away: [] },
  { id: 'junhao', name: 'Jun-hao Wu', hours: 24, away: [] },
  { id: 'yuting', name: 'Yu-ting Liu', hours: 24, away: [['2027-01-04', '2027-01-05']] },
  { id: 'kaiwen', name: 'Kai-wen Tsai', hours: 24, away: [] },
]
/** What the shop needs, day by day: from when to when, where, and who works it so far. */
const SHIFTS = [
  ['2027-01-04', [['10:30', '16:00', 'Till', 'anchi'], ['12:00', '18:00', 'Shop floor', 'junhao'], ['15:30', '21:30', 'Till', 'weiting']]],
  ['2027-01-05', [['10:30', '16:00', 'Till', 'hsinyi'], ['12:00', '18:00', 'Shop floor', 'anchi'], ['15:30', '21:30', 'Till', 'kaiwen']]],
  ['2027-01-06', [['10:30', '16:00', 'Till', 'yuting'], ['12:00', '18:00', 'Shop floor', 'hsinyi'], ['15:30', '21:30', 'Till', 'junhao']]],
  ['2027-01-07', [['07:00', '12:00', 'Stock room', 'junhao'], ['10:30', '16:00', 'Till', 'hsinyi'], ['12:00', '18:00', 'Shop floor', 'anchi'], ['15:30', '21:30', 'Till', '']]],
  ['2027-01-08', [['10:30', '16:00', 'Till', 'yuting'], ['12:00', '18:00', 'Shop floor', 'kaiwen'], ['15:30', '21:30', 'Till', 'weiting']]],
  ['2027-01-09', [['10:30', '16:00', 'Till', 'anchi'], ['10:30', '16:00', 'Shop floor', 'kaiwen'], ['12:00', '18:00', 'Shop floor', 'yuting'], ['15:30', '21:30', 'Till', 'hsinyi'], ['15:30', '21:30', 'Shop floor', 'kaiwen']]],
  ['2027-01-10', [['10:30', '16:00', 'Till', 'weiting'], ['10:30', '16:00', 'Shop floor', 'junhao'], ['12:00', '18:00', 'Shop floor', 'yuting'], ['15:30', '21:30', 'Till', ''], ['15:30', '21:30', 'Shop floor', 'hsinyi']]],
].flatMap(([day, shifts]) => shifts.map(([from, to, place, who], index) => ({ id: `${day.slice(-2)}-${index + 1}`, day, from, to, place, who })))

const send = () => new Promise((resolve) => { setTimeout(resolve, 500) })
const words = (count, one, many) => (count === 1 ? `1 ${one}` : `${count} ${many}`)
/** The class that takes a day out of the table where it shows one day at a time. */
const OTHER = 'hidden@container(--max-4xl)'

/**
 * A week of shifts, planned: people down, days across. A shift belongs to its day, since that is when the shop needs
 * it; what changes is who works it, by a drag inside the day's column or by the menu of the shift.
 *
 * `days` are the days of the week, `people` the ones who can work, each with the hours of their contract and the days
 * they are away, and `shifts` what is needed. `save` receives the shifts and publishes them all at once; when it
 * throws, nothing was published and the page says so. Returns the function that stops it and puts the week back.
 */
export function mount(root, { days = DAYS, people = PEOPLE, shifts: given = SHIFTS, save = send } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-${name}]`)
  const all = (name) => [...root.querySelectorAll(`[data-${name}]`)]
  const template = (name) => find(`template="${name}"`).content
  const make = (name) => template(name).firstElementChild.cloneNode(true)
  const popover = find('menu')
  const detach = menu(popover)
  const named = new Map(people.map((person) => [person.id, person]))
  let shifts = given.map((shift) => ({ ...shift }))
  /** Who works what in the week as it was published, or nothing while it is a draft. */
  let published = null
  /** The last thing done, so that it can be taken back. */
  let last = null
  /** The day shown where there is room for one. */
  let day = shifts.find(({ who }) => !who)?.day ?? days[0]
  /** The shift the menu is open for. */
  let open = null

  // Where one day has the width of the table, its shifts stand on one scale, from the first hour of the week to the last.
  const hour = (time) => Number(time.slice(0, 2)) + Number(time.slice(3)) / 60
  const [first, final] = [Math.min(...given.map(({ from }) => hour(from))), Math.max(...given.map((shift) => hour(shift.from) + length(shift)))]
  const place = (value) => String(Math.round((value - first) / (final - first) * 1000) / 10)

  const of = (id) => shifts.filter(({ who }) => who === id)
  const wrong = () => people.flatMap((person) => clashes(of(person.id)).map((clash) => ({ ...clash, person })))

  function chip(shift) {
    // The first is a shift that somebody works, the second one that nobody has.
    const item = template('shifts').firstElementChild.children[shift.who ? 0 : 1].cloneNode(true)
    const button = item.firstElementChild
    button.dataset.shift = shift.id
    item.style.setProperty('--from', place(hour(shift.from)))
    item.style.setProperty('--to', place(hour(shift.from) + length(shift)))
    const [hours, where, name] = button.children
    hours.textContent = times(shift)
    where.textContent = shift.place
    name.textContent = `, ${shift.who ? named.get(shift.who).name : 'nobody yet'}, ${long(shift.day)}`
    return item
  }

  function cell(box, who, date, found) {
    const here = shifts.filter((shift) => shift.day === date && shift.who === who).sort((one, other) => one.from.localeCompare(other.from))
    const parts = []
    if (here.length) {
      const chips = make('shifts')
      chips.replaceChildren(...here.map(chip))
      parts.push(chips)
    }
    for (const { kind, to, rest } of found.filter(({ shift, person }) => shift.day === date && person.id === who)) {
      const line = make('clash')
      line.textContent = kind === 'overlap' ? `Overlap until ${to}` : `Only ${rest} h of rest`
      parts.push(line)
    }
    if (who && !here.length && away(named.get(who), date)) parts.push(make('away'))
    box.replaceChildren(...parts)
    box.classList.toggle(OTHER, date !== day)
  }

  /** Writes the whole week from the shifts. */
  function show() {
    const found = wrong()
    const holes = of('')
    for (const heading of all('day')) {
      const date = heading.dataset.day
      const needed = shifts.filter((shift) => shift.day === date)
      const there = needed.filter(({ who }) => who)
      const count = heading.querySelector('[data-count]')
      count.textContent = `${there.length} of ${needed.length}`
      count.classList.toggle('badge-warning', there.length < needed.length)
      heading.classList.toggle(OTHER, date !== day)
    }
    for (const box of all('cell')) {
      const [who, date] = box.dataset.cell.split(' ')
      cell(box, who === 'nobody' ? '' : who, date, found)
    }
    for (const line of all('hours')) {
      const person = named.get(line.dataset.hours)
      const hours = total(of(person.id))
      line.textContent = `${hours} of ${person.hours}\u00a0h`
      line.classList.toggle('fg-text-orange', hours > person.hours)
      line.classList.toggle('fg-text-muted', hours <= person.hours)
    }
    for (const option of all('pick')) {
      const date = option.dataset.pick
      const open = holes.some((shift) => shift.day === date)
      const clash = found.some(({ shift }) => shift.day === date)
      option.querySelector('input').checked = date === day
      option.querySelector('[data-mark]').classList.toggle('(visibility:hidden)', !open && !clash)
      option.querySelector('[data-why]').textContent = open ? ', a shift nobody has' : clash ? ', something clashes' : ''
    }

    find('title').textContent = holes.length ? `${words(holes.length, 'shift has', 'shifts have')} nobody` : 'Every shift has somebody'
    find('wrong').textContent = found.length
      ? found.map(({ kind, person, shift, rest }) => (kind === 'overlap' ? `${person.name} has two shifts at once on ${weekday(shift.day)}.` : `${person.name} has ${rest} hours of rest before ${weekday(shift.day)}, and needs 11.`)).join(' ')
      : 'Everybody has one shift at a time and 11 hours of rest.'
    find('wrong').classList.toggle('fg-text-red', Boolean(found.length))

    const changed = published ? shifts.filter(({ id, who }) => published.get(id) !== who).length : 0
    const state = published ? (changed ? 'changed' : 'published') : 'draft'
    const badge = [...template('badges').children].find((each) => each.dataset.state === state).cloneNode(true)
    find('badge').replaceChildren(badge)
    find('publish').textContent = published ? `Publish ${words(changed || 1, 'change', 'changes')}` : 'Publish the week'
    find('publishing').hidden = state === 'published'
  }

  const node = (id) => root.querySelector(`[data-shift="${id}"]`)
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

  /** Gives a shift to somebody, or to nobody, and lets it glide from where it was. */
  function give(shift, who, { from = node(shift.id).getBoundingClientRect(), back = false } = {}) {
    const before = shift.who
    shift.who = who
    show()
    const moved = node(shift.id)
    const to = moved.getBoundingClientRect()
    if (!still()) moved.animate([{ translate: `${from.left - to.left}px ${from.top - to.top}px`, zIndex: 2 }, { translate: '0 0', zIndex: 2 }], { duration: 220, easing: 'cubic-bezier(.2, .8, .2, 1)' })
    const what = `${weekday(shift.day)} ${times(shift)}`
    last = back ? null : { shift, who: before }
    find('line').textContent = back ? `${what} is as it was.` : who ? `${what} goes to ${named.get(who).name}.` : `${what} has nobody now.`
    find('undoing').hidden = back
    const found = clashes(of(who)).filter((clash) => who && (clash.shift === shift || clash.before === shift))
    find('status').textContent = [find('line').textContent, ...found.map(({ kind }) => (kind === 'overlap' ? 'That is two shifts at once.' : 'That leaves less than 11 hours of rest.')), `${find('title').textContent}.`].join(' ')
    return moved
  }

  /* The menu of a shift: everybody, with what would come of it, the ones who can take it first. */

  function item(person, shift) {
    const button = make('person')
    const [name, note] = button.firstElementChild.children
    button.dataset.who = person.id
    button.setAttribute('aria-checked', String(shift.who === person.id))
    name.textContent = person.name
    const { away, clash, hours } = fit(person, shift, shifts)
    button.disabled = away
    note.textContent = away ? 'Away on this day'
      : clash?.kind === 'overlap' ? `Works ${times(clash.shift === shift ? clash.before : clash.shift)} on this day`
      : clash ? `Only ${clash.rest} hours of rest`
      : hours > person.hours ? `${hours} hours with it, ${hours - person.hours} too many`
      : `${hours} of ${person.hours} hours with it`
    return { button, rank: away ? 3 : clash ? 2 : hours > person.hours ? 1 : 0, room: person.hours - hours }
  }

  function fill(shift) {
    open = shift
    find('what').textContent = `${long(shift.day)}, ${times(shift)}, ${shift.place}`
    find('people').replaceChildren(...people.map((person) => item(person, shift)).sort((one, other) => one.rank - other.rank || other.room - one.room).map(({ button }) => button))
    find('nobody').hidden = !shift.who
  }

  root.addEventListener('click', ({ target }) => {
    // The browser opens the menu after this, so it is filled for the shift that was pressed.
    const pressed = target.closest('[data-shift]')
    if (pressed) {
      // Safari gives a button no focus when it is pressed, and Escape gives it back to what had it.
      pressed.focus({ preventScroll: true, focusVisible: false })
      return fill(shifts.find(({ id }) => id === pressed.dataset.shift))
    }
    const chosen = target.closest('[data-who]')
    if (!chosen) return
    const shift = open
    const from = node(shift.id).getBoundingClientRect()
    popover.hidePopover()
    if (chosen.dataset.who === shift.who) return node(shift.id).focus()
    give(shift, chosen.dataset.who, { from }).focus()
  }, { signal })

  /* The drag, for a mouse or a pen: a finger that moves scrolls the page, and has the menu. */

  /** The shift that is carried: where the pointer went down, the shift's own box and the cell it is over. */
  let drag = null
  /** Whether the press has carried a shift, put back or not: the click its release makes is not a press on a shift. */
  let carried = false

  function aim(over) {
    if (drag.over === over) return
    if (drag.over) drag.over.style.boxShadow = drag.over.style.borderRadius = ''
    drag.over = over
    if (over) Object.assign(over.style, { boxShadow: 'inset 0 0 0 2px var(--color-focus)', borderRadius: 'var(--radius-control)' })
  }

  function drop(kept) {
    const { button, shift, over, moved } = drag
    aim(null)
    drag = null
    if (!moved) return
    const from = button.getBoundingClientRect()
    Object.assign(button.style, { translate: '', zIndex: '', pointerEvents: '' })
    root.style.cursor = ''
    const who = over?.dataset.cell.split(' ')[0].replace('nobody', '')
    if (kept && over && who !== shift.who) return give(shift, who, { from }).focus({ preventScroll: true, focusVisible: false })
    const to = button.getBoundingClientRect()
    if (!still()) button.animate([{ translate: `${from.left - to.left}px ${from.top - to.top}px` }, { translate: '0 0' }], { duration: 180, easing: 'ease-out' })
  }

  root.addEventListener('pointerdown', (event) => {
    const button = event.target.closest('[data-shift]')
    if (!button || event.button || event.pointerType === 'touch') return
    drag = { button, shift: shifts.find(({ id }) => id === button.dataset.shift), x: event.clientX, y: event.clientY, pointer: event.pointerId, over: null, moved: false }
  }, { signal })

  root.ownerDocument.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.pointer) return
    const [x, y] = [event.clientX - drag.x, event.clientY - drag.y]
    if (!drag.moved && Math.hypot(x, y) < 5) return
    if (!drag.moved) {
      drag.moved = carried = true
      Object.assign(drag.button.style, { zIndex: '5', pointerEvents: 'none' })
      root.style.cursor = 'grabbing'
    }
    drag.button.style.translate = `${x}px ${y}px`
    const over = root.ownerDocument.elementFromPoint(event.clientX, event.clientY)?.closest('[data-cell]')
    const [who, date] = over && root.contains(over) ? over.dataset.cell.split(' ') : []
    // Only the shift's own day takes it, and nobody who is away.
    aim(date === drag.shift.day && !(named.has(who) && away(named.get(who), date)) ? over : null)
  }, { signal })

  root.ownerDocument.addEventListener('pointerup', (event) => {
    if (carried) root.addEventListener('click', (click) => { click.stopPropagation(); click.preventDefault() }, { capture: true, once: true, signal: AbortSignal.timeout(50) })
    carried = false
    if (drag && event.pointerId === drag.pointer) drop(true)
  }, { signal })
  root.ownerDocument.addEventListener('pointercancel', () => drag && drop(false), { signal })
  root.ownerDocument.addEventListener('keydown', (event) => event.key === 'Escape' && drag && drop(false), { signal })
  // A drag is not the start of a selection, nor of the browser's own drag.
  root.addEventListener('dragstart', (event) => event.preventDefault(), { signal })

  find('undo').addEventListener('click', () => {
    const { shift, who } = last
    give(shift, who, { back: true }).focus()
  }, { signal })

  root.addEventListener('change', ({ target }) => {
    if (target.name !== 'shifts-day') return
    day = target.value
    show()
  }, { signal })

  find('publish').addEventListener('click', async ({ currentTarget: button }) => {
    if (button.getAttribute('aria-busy')) return
    // Two shifts at once and too little rest are settled first. A hole is not a mistake: it goes out as an offer.
    const [clash] = wrong()
    if (clash) {
      day = clash.shift.day
      show()
      find('line').textContent = find('status').textContent = `Settle ${weekday(day)} first, then the week can be published.`
      find('undoing').hidden = true
      return node(clash.shift.id).focus()
    }
    button.setAttribute('aria-busy', 'true')
    try {
      await save(shifts.map((shift) => ({ ...shift })))
      if (signal.aborted) return
      published = new Map(shifts.map(({ id, who }) => [id, who]))
      last = null
      show()
      const holes = of('').length
      find('undoing').hidden = true
      find('line').textContent = `Published. Everybody can see their week${holes ? `, and ${words(holes, 'open shift is', 'open shifts are')} offered to whoever is free` : ''}.`
      find('line').focus()
    } catch {
      if (!signal.aborted) find('line').textContent = find('status').textContent = 'That did not go through, so nobody sees the week yet. Try again in a moment.'
    } finally {
      button.removeAttribute('aria-busy')
    }
  }, { signal })

  const line = find('line').textContent
  show()

  return () => {
    controller.abort()
    detach()
    shifts = given.map((shift) => ({ ...shift }))
    published = last = null
    day = shifts.find(({ who }) => !who)?.day ?? days[0]
    find('people').replaceChildren()
    find('what').textContent = ''
    find('line').textContent = line
    find('undoing').hidden = true
    find('status').textContent = ''
    show()
  }
}
