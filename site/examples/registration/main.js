import { qr } from '@master/ui/behaviors/qr.js'
import { stepper } from '@master/ui/behaviors/stepper.js'

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const money = (cents) => dollars.format(cents / 100)
const list = new Intl.ListFormat('en', { type: 'conjunction' })
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six']
const ORDINALS = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth']
const NOUNS = { day: ['day ticket', 'day tickets'], workshop: ['workshop ticket', 'workshop tickets'], online: ['online place', 'online places'] }
const noun = (kind, count) => NOUNS[kind][count === 1 ? 0 : 1]

/** The most people one form takes. */
const MOST = 6

/** The organizer, whom this page only imagines: there is a place for everybody the page said there was one for. */
const answer = ({ people }) => new Promise((resolve) => {
  setTimeout(resolve, 700, { numbers: people.map((_, index) => `AD-0${247 + index}`) })
})

/** The day as a file for a calendar. The moments carry their zone, so the entry is right wherever it is opened. */
function calendar(online) {
  const text = (words) => words.replace(/[\\;,]/g, '\\$&')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Atlas//Atlas Day//EN', 'BEGIN:VEVENT',
    'UID:atlas-day-2027@atlas.example', 'DTSTAMP:20261225T020000Z', 'DTSTART:20270318T020000Z', 'DTEND:20270318T090000Z',
    'SUMMARY:Atlas Day', `LOCATION:${text(online ? 'https://day.atlas.example' : 'Riverside Hall, Taipei')}`,
    `DESCRIPTION:${text(online ? 'The link opens at 9:45 in Taipei.' : 'Doors at 9:15. Bring the code on your ticket.')}`,
    'END:VEVENT', 'END:VCALENDAR', '']
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(lines.join('\r\n'))}`
}

/**
 * Registration for an event: a form for one person or a group, beside the ticket that it fills in.
 *
 * What a kind costs, how many are left and how many wait are on its radio, so the markup is the only copy, and every
 * sum, name and place on the ticket is worked out from it. A kind with nothing left is a waiting list.
 *
 * `register` receives `{ kind, waiting, meanwhile, people }` and answers `{ numbers }`, one for each ticket, or
 * `{ left }` when there is less than was asked for. Then nothing was charged: the page takes the true number, keeps
 * every name and says so over the ticket. When it throws, the page says that too. Nothing is sent.
 * Returns the function that stops the example and puts everything back.
 */
export function mount(root, { register = answer } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name, from = root) => from.querySelector(`[data-registration-${name}]`)
  const form = find('form')
  const field = form.elements.people
  const people = stepper(field.closest('.stepper'))
  const send = find('send')
  const alert = find('alert')
  const meanwhile = form.elements.meanwhile
  const radios = [...form.elements.kind]
  const spinner = Object.assign(document.createElement('span'), { className: 'spinner spinner-inline', ariaHidden: 'true' })
  const markup = { rows: root.querySelectorAll('[data-registration-person]').length, stock: radios.map(({ dataset }) => ({ ...dataset })), alert: alert.hidden, title: find('alert-title').textContent, text: find('alert-text').textContent, instead: find('instead').hidden }
  const prefix = root.dataset.example
  /** The codes on the tickets, which stop with the example. */
  let codes = []

  const write = (name, words, from) => { find(name, from).textContent = words }
  /** Written only when it differs, since a status that is written again is read again. */
  const say = (words, name = 'status') => { if (find(name).textContent !== words) write(name, words) }

  /* ── The order: read from the form each time, never kept beside it ─────────────────────────────────────────── */

  const nameOf = (radio) => radio.closest('.choice').querySelector('.choice-title').textContent
  const left = ({ dataset }) => Number(dataset.left ?? Infinity)

  function order() {
    const radio = radios.find(({ checked }) => checked)
    const day = radios.find(({ value }) => value === 'day')
    const count = Math.min(MOST, Math.max(1, Math.trunc(people.value ?? 1)))
    const waiting = left(radio) < 1
    const offered = waiting && radio !== day && left(day) >= count
    const both = offered && meanwhile.checked
    const price = Number((both ? day : radio).dataset.price)
    return { radio, kind: radio.value, count, waiting, offered, both, more: radio.dataset.price - day.dataset.price, each: price, total: waiting && !both ? 0 : price * count, ahead: Number(radio.dataset.waiting ?? 0) }
  }

  const rows = () => [...root.querySelectorAll('form [data-registration-person]')]
  const inputs = (row) => ({ name: row.querySelector('[name="name"]'), email: row.querySelector('[name="email"]') })

  /** As many rows as people. One that leaves keeps what was typed in it, and is neither asked for nor sent. */
  function seat(count) {
    while (rows().length < count) {
      const index = rows().length
      const row = find('another').content.firstElementChild.cloneNode(true)
      row.setAttribute('aria-label', `${ORDINALS[index]} person`)
      write('ordinal', `${ORDINALS[index]} person`, row)
      for (const [key, input] of Object.entries(inputs(row))) {
        const error = input.nextElementSibling
        input.id = `${prefix}-${key}-${index + 1}`
        error.id = `${input.id}-error`
        input.dataset.registrationError = error.id
        input.previousElementSibling.htmlFor = input.id
      }
      find('people').append(row)
    }
    rows().forEach((row, index) => {
      row.hidden = index >= count
      for (const input of Object.values(inputs(row))) input.disabled = row.hidden
    })
  }

  /** The names on the ticket, as they are typed. A place without one yet says whose it is. */
  function drawNames() {
    const seated = rows().filter(({ hidden }) => !hidden)
    find('names').replaceChildren(...seated.map((row, index) => {
      const name = inputs(row).name.value.trim()
      return Object.assign(document.createElement('li'), { textContent: name || (index ? `${ORDINALS[index]} person` : 'Your name'), className: `heading${seated.length > 1 ? '' : ' heading-xl'}${name ? '' : ' fg-text-muted'}` })
    }))
  }

  const places = (first, count) => count === 1 ? `Place ${first}` : `Places ${first} ${count === 2 ? 'and' : 'to'} ${first + count - 1}`
  const ahead = (count) => count ? `${count} ${count === 1 ? 'person is' : 'people are'} ahead of you.` : 'Nobody is ahead of you.'

  function draw() {
    const now = order()
    const { radio, kind, count, waiting, offered, both, each, total } = now
    const free = !waiting && !each
    field.max = left(radio) > 0 ? Math.min(MOST, left(radio)) : MOST
    people.value = Math.min(people.value ?? count, field.max)
    seat(count)
    drawNames()

    for (const one of radios) {
      const { value, dataset } = one
      if (dataset.left === undefined) continue
      const queue = Number(dataset.waiting)
      write(`left="${value}"`, left(one) ? `${dataset.left} left` : 'Sold out')
      write(`then="${value}"`, left(one) ? dataset.then ?? '' : `${queue || 'Nobody'} ${queue > 1 ? 'people ' : queue ? 'person ' : ''}waiting`)
    }

    const title = nameOf(radio)
    write('kind', waiting && !both ? `${title}, waiting list` : title)
    write('where', kind === 'online' ? 'From 10:00 in Taipei, both halls live' : 'Doors at 9:15, Riverside Hall, Taipei')
    find('card').hidden = !total
    find('waiting').hidden = !waiting
    find('meanwhile').hidden = !offered
    write('place', waiting ? `${places(now.ahead + 1, count)} on the waiting list` : '')
    write('terms', waiting ? `${ahead(now.ahead)} When ${count === 1 ? 'a seat comes' : 'seats come'} free we write to you, and you have two days to take ${count === 1 ? 'it' : 'them'} at today’s price, ${money(Number(radio.dataset.price))}${count === 1 ? '' : ' each'}.` : '')

    write('line', waiting && !both ? 'To pay now' : `${count} ${noun(both ? 'day' : kind, count)}`)
    write('total', free ? 'Free' : money(total))
    write('note', waiting && !both ? 'Waiting costs nothing.' : free ? 'No card, and no account.' : count > 1 ? `${money(each)} each, tax included.` : 'Tax included.')
    write('verb', total ? `Pay ${money(total)}` : waiting ? 'Join the waiting list' : count === 1 ? 'Take the place' : `Take ${count} places`)
    write('promise', total ? 'Give a place back until Thursday 4\u00a0March and all of its price returns.' : waiting ? 'You can leave the list whenever you like.' : 'We send the link, and the recordings a week later.')
const sent = kind === 'online' ? 'link' : 'ticket'
    write('hint', count > 1 ? `${count === MOST ? 'Six people at most. ' : ''}Leave an address out and its ${sent} goes to the first one.` : waiting && !both ? 'We write to this address when it is your turn.' : `The ${sent} is sent to this address.`)
    return now
  }

  /* ── The fields ────────────────────────────────────────────────────────────────────────────────────────────── */

  /** An error is named in the field's description only while it stands. */
  function mark(input, wrong) {
    if (wrong) {
      input.setAttribute('aria-invalid', 'true')
      input.setAttribute('aria-describedby', input.dataset.registrationError)
    } else {
      input.removeAttribute('aria-invalid')
      input.removeAttribute('aria-describedby')
    }
  }

  /** Safari does not scroll to what has just appeared and takes the focus, so the scroll is asked for. */
  function goTo(element, block = 'center') {
    element.focus({ preventScroll: true })
    element.scrollIntoView({ block })
  }

  form.addEventListener('invalid', (event) => {
    if (!event.target.dataset.registrationError) return
    event.preventDefault()
    mark(event.target, true)
    if (event.target === [...form.elements].find(({ willValidate, validity }) => willValidate && !validity.valid)) goTo(event.target)
  }, { signal, capture: true })

  form.addEventListener('input', ({ target }) => {
    if (target.ariaInvalid && target.validity.valid) mark(target, false)
    if (target.name === 'name') drawNames()
  }, { signal })

  form.addEventListener('change', ({ target }) => {
    if (target.dataset.registrationError) return mark(target, !target.validity.valid)
    if (target.name === 'kind') alert.hidden = true
    const { waiting, count, ahead: queue } = draw()
    say(`${waiting ? `${places(queue + 1, count)} on the waiting list. ` : ''}${find('line').textContent}, ${find('total').textContent}.`)
  }, { signal })

  /* ── The answer ────────────────────────────────────────────────────────────────────────────────────────────── */

  function warn(title, text, instead = false) {
    write('alert-title', title)
    write('alert-text', text)
    find('instead').hidden = !instead
    alert.hidden = false
    goTo(alert.firstElementChild, 'nearest')
  }

  /** Less is left than was asked for. The page takes the true number, and nobody has to type a name twice. */
  function short({ radio, kind, count }, rest) {
    radio.dataset.left = rest
    if (rest) people.value = rest
    draw()
    warn(rest
      ? `${NUMBERS[rest].replace(/^./, (letter) => letter.toUpperCase())} ${noun(kind, rest)} ${rest === 1 ? 'is' : 'are'} left, not ${NUMBERS[count]}`
      : `The last ${count === 1 ? '' : `${NUMBERS[count]} `}${noun(kind, count)} ${count === 1 ? 'is' : 'are'} gone`,
    `Somebody took ${rest ? 'the rest' : count === 1 ? 'it' : 'them'} while you were typing. Nothing was charged, and the names are kept.`, !rest)
  }

  find('online').addEventListener('click', () => {
    radios.find(({ value }) => value === 'online').click()
    goTo(send)
  }, { signal })

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (send.ariaBusy === 'true') return
    const now = order()
    const who = rows().filter(({ hidden }) => !hidden).map((row) => Object.fromEntries(Object.entries(inputs(row)).map(([key, input]) => [key, input.value.trim()])))
    // Not `disabled`: the button keeps the focus and the amount, and a second press does nothing.
    send.setAttribute('aria-busy', 'true')
    send.prepend(spinner)
    try {
      const reply = await register({ kind: now.kind, waiting: now.waiting, meanwhile: now.both, people: who })
      if (signal.aborted) return
      if (reply.left === undefined) finish(now, who, reply.numbers)
      else short(now, reply.left)
    } catch {
      if (signal.aborted) return
      warn('That did not go through', 'Nothing was charged and nothing is lost. Try again in a moment.')
    } finally {
      send.removeAttribute('aria-busy')
      spinner.remove()
    }
  }, { signal })

  /* ── What is kept ──────────────────────────────────────────────────────────────────────────────────────────── */

  const tickets = find('tickets')

  /**
   * One ticket. Its stub holds a code for the door, when it has one, and a figure with its label. `given` is the
   * sentence that stands in its place once it is given back, with the way to undo that.
   */
  function print({ kind, name, when, where, code, label, value, give, giveName, given }) {
    const item = find('ticket').content.firstElementChild.cloneNode(true)
    for (const [part, words] of Object.entries({ kind, name, when, where, label })) write(`ticket-${part}`, words, item)
    find('ticket-value', item).append(value)
    const plate = item.querySelector('.qr')
    if (code) {
      plate.dataset.value = code
      plate.firstElementChild.setAttribute('aria-label', `QR code for the door, ${name}`)
      codes.push(qr(plate))
    } else plate.remove()
    const button = find('give', item)
    if (!give) button.remove()
    button.textContent = give
    button.setAttribute('aria-label', giveName)
    button.addEventListener('click', () => {
      const line = find('given').content.firstElementChild.cloneNode(true)
      line.querySelector('p').textContent = given
      item.replaceWith(line)
      told()
      say(given, 'told')
      const undo = line.querySelector('button')
      undo.addEventListener('click', () => {
        line.replaceWith(item)
        told()
        say(`${name}: kept after all.`, 'told')
        button.focus()
      }, { signal })
      undo.focus()
    }, { signal })
    return item
  }

  /** The title and the way on, from the tickets that are left. */
  let told = () => {}

  function finish(now, who, numbers) {
    const { radio, kind, count, waiting, both } = now
    const title = nameOf(radio)
    const online = kind === 'online'
    const sent = list.format([...new Set(who.map(({ email }) => email).filter(Boolean))])
    const items = []
    if (!waiting || both) who.forEach(({ name }, index) => items.push(print({
      kind: both ? 'Day ticket' : title,
      name,
      when: 'Thursday 18 March 2027',
      where: online ? 'From 10:00 in Taipei, both halls live' : 'Doors at 9:15, Riverside Hall, Taipei',
      code: online ? '' : `https://atlas.example/t/${numbers[index]}`,
      label: online ? 'Opens at 9:45' : 'Show this at the door',
      value: online ? Object.assign(document.createElement('a'), { className: 'link', href: '#', textContent: 'day.atlas.example' }) : numbers[index],
      // Online there is room for everybody, so nothing has to be given back.
      give: online ? '' : 'Give back',
      giveName: `Give back the place of ${name}`,
      given: `The place of ${name} is given back. ${money(now.each)} returns to your card.`
    })))
    if (waiting) items.push(print({
      kind: 'Waiting list',
      name: title,
      when: ahead(now.ahead),
      where: 'When it is your turn, you have two days to answer.',
      label: count === 1 ? 'Your place in the list' : 'Your places in the list',
      value: Object.assign(document.createElement('span'), { className: 'heading heading-lg', textContent: count === 1 ? `${now.ahead + 1}` : `${now.ahead + 1} ${count === 2 ? 'and' : 'to'} ${now.ahead + count}` }),
      give: 'Leave the list',
      giveName: 'Leave the waiting list',
      given: 'You left the waiting list.'
    }))
    tickets.replaceChildren(...items)

    told = () => {
      const kept = items.filter((item) => item.isConnected)
      const holds = !waiting || both ? kept.filter((item) => items.indexOf(item) < count).length : 0
      write('done-title', holds ? `See you ${online ? 'online ' : ''}on Thursday 18 March.` : kept.length ? 'You are on the waiting list.' : count === 1 ? 'Your place is given back.' : 'Your places are given back.')
      write('done-lead', holds
        ? `${online ? 'The link is' : holds === 1 ? 'The ticket is' : 'The tickets are'} on ${holds === 1 || online ? 'its' : 'their'} way to ${sent}.`
        : kept.length ? `We write to ${who[0].email} when it is your turn. Nothing was charged.` : 'Changed your mind? Undo works for as long as this page is open.')
      find('calendar').hidden = !holds
      write('back', !holds ? '' : online ? 'If you cannot watch, there is nothing to cancel. The recordings are sent to you anyway.' : 'Give a place back until Thursday 4\u00a0March and all of its price returns within five days. Somebody on the waiting list gets it.')
    }
    find('calendar').href = calendar(online)
    told()
    show(true)
    find('done-title').focus({ preventScroll: true })
    root.scrollIntoView({ block: 'start' })
  }

  function show(done) {
    find('ask').hidden = done
    find('done').hidden = !done
    root.setAttribute('aria-labelledby', done ? find('done-title').id : `${prefix}-title`)
  }

  /** The form as it was found, with nobody's name in it. */
  function clear() {
    form.reset()
    rows().slice(markup.rows).forEach((row) => row.remove())
    for (const input of form.elements) if (input.dataset.registrationError) mark(input, false)
    codes.forEach((stop) => stop())
    codes = []
    tickets.replaceChildren()
    for (const name of ['done-title', 'done-lead', 'back', 'status', 'told']) write(name, '')
    find('calendar').removeAttribute('href')
    find('calendar').hidden = false
    draw()
    show(false)
  }

  find('more').addEventListener('click', () => {
    clear()
    alert.hidden = true
    goTo(inputs(rows()[0]).name)
  }, { signal })

  draw()

  return () => {
    controller.abort()
    radios.forEach((radio, index) => Object.assign(radio.dataset, markup.stock[index]))
    clear()
    alert.hidden = markup.alert
    write('alert-title', markup.title)
    write('alert-text', markup.text)
    find('instead').hidden = markup.instead
    spinner.remove()
    people()
  }
}
