import { events as given } from './events.js'

const answers = { yes: 'Yes', maybe: 'Maybe', no: 'No', '': 'No answer yet' }
const wait = () => new Promise((resolve) => { setTimeout(resolve, 300) })
const first = (name) => name.split(' ')[0]

/** The parts of a moment on the clock of one place. */
const parts = (moment, zone) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(moment)).map(({ type, value }) => [type, value]))
const clock = (moment, zone) => { const { hour, minute } = parts(moment, zone); return `${hour}:${minute}` }
const day = (moment, zone) => { const { weekday, day, month } = parts(moment, zone); return `${weekday} ${day} ${month}` }

/**
 * One event, opened from the day it is in.
 *
 * What the reader has to know follows from the event and the hour: whether it is on, whether they have answered, and
 * whether joining is the next thing to do. The answer is a native radio and is sent when it is chosen. A yes that was
 * given before the event moved is not carried over. A clash is worked out from the other events the reader has not
 * said no to, so an answer to one of them settles both.
 *
 * `events` are the events of the day, `zone` is the reader's own time zone, `now` returns the present moment, and
 * `send` receives an event and what is said about it, `{ answer, note, time }`, and rejects when it did not arrive.
 * Returns the function that stops the example and puts the day back as it arrived.
 */
export function mount(root, { events: list = given, zone = 'Asia/Taipei', now = () => new Date('2026-12-25T11:22+08:00'), send = wait } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const arrived = root.innerHTML
  const find = (name) => root.querySelector(`[data-event-${name}]`)
  const events = list.map((event) => ({ note: '', draft: '', asked: null, before: null, turn: 0, ...event }))
  const buttons = new Map([...root.querySelectorAll('[data-event-id]')].map((button) => [button.dataset.eventId, button]))
  const row = find('person').content.querySelector('.list-row')
  const chip = find('slots').firstElementChild.cloneNode(true)
  const title = root.querySelector('#event-title')
  const form = find('form')
  let open = events[0]
  /** What is being written: nothing, a note, or another time. */
  let saying = ''

  const minutes = (from, to) => Math.round((new Date(to) - new Date(from)) / 6e4)
  const span = ([from, to], where = zone) => `${clock(from, where)} to ${clock(to, where)}`
  const dated = (range) => `${day(range[0], zone) === day(now(), zone) ? 'Today' : day(range[0], zone)}, ${span(range)}`
  const put = (element, words) => { if (element.textContent !== words) element.textContent = words }

  /** Whether it is on, or what is asked, in a few words and one tone. */
  function state(event) {
    const before = minutes(now(), event.start)
    if (event.canceled) return ['Canceled', 'badge-danger']
    if (minutes(now(), event.end) <= 0) return ['It is over', '']
    if (event.old && !event.mine) return ['Moved', 'badge-warning']
    if (!event.mine) return ['Not answered', 'badge-warning']
    if (before <= 0) return ['On now', '']
    if (before < 60) return [`Starts in ${before} ${before === 1 ? 'minute' : 'minutes'}`, '']
    const hours = Math.round(before / 60)
    return [`Starts in ${hours} ${hours === 1 ? 'hour' : 'hours'}`, '']
  }

  /** The first event at the same time that the reader has not said no to. */
  const clash = (event) => events.find((other) => other !== event && !other.canceled && !event.canceled && event.mine !== 'no' && other.mine !== 'no' && new Date(other.start) < new Date(event.end) && new Date(event.start) < new Date(other.end))

  function drawDay() {
    for (const event of events) {
      const button = buttons.get(event.id)
      button.toggleAttribute('aria-current', event === open)
      if (event === open) button.setAttribute('aria-current', 'true')
      put(button.querySelector('[data-event-note]'), event.canceled ? 'Canceled, ' : event.old && !event.mine ? 'Moved, ' : event.mine === 'no' ? 'No, ' : '')
    }
  }

  function drawFacts() {
    const range = [open.start, open.end]
    const [words, tone] = state(open)
    const badge = find('state')
    put(badge, words)
    badge.classList.remove('badge-danger', 'badge-warning')
    if (tone) badge.classList.add(tone)
    put(title, open.title)
    const old = find('old'), when = find('when')
    old.hidden = !open.old
    old.replaceChildren()
    if (open.old) old.append(Object.assign(document.createElement('s'), { textContent: dated(open.old) }))
    when.replaceChildren(open.canceled ? Object.assign(document.createElement('s'), { textContent: dated(range) }) : dated(range))
    // The host's clock is said only where it differs from the reader's.
    const same = clock(open.start, zone) === clock(open.start, open.zone)
    put(find('there'), open.canceled ? open.canceled : same ? open.where : `${span(range, open.zone)} in ${open.city}`)
    const join = find('join'), before = minutes(now(), open.start)
    join.hidden = !open.call || Boolean(open.canceled) || minutes(now(), open.end) <= 0
    join.classList.toggle('btn-primary', before <= 10 && open.mine !== 'no')
    if (open.call) join.href = open.call
    const other = clash(open)
    find('clash').hidden = !other
    if (other) {
      const link = Object.assign(document.createElement('a'), { href: `#${other.id}`, className: 'link', textContent: other.title })
      link.dataset.eventOther = other.id
      root.querySelector('[data-clash-words]').replaceChildren('Same time as ', link, `, ${span([other.start, other.end])}. ${other.mine ? `You said ${other.mine} to that one.` : 'You have not answered that one.'}`)
    }
  }

  function drawPeople() {
    const people = [...open.who, { name: 'You', face: 'yiching-lin', answer: open.mine, note: [open.asked && `Asked for ${dated(open.asked).replace('Today, ', '')}.`, open.note].filter(Boolean).join(' ') }]
    const count = Object.entries({ yes: 'yes', maybe: 'maybe', no: 'no', '': 'no answer' }).map(([answer, words]) => [people.filter((person) => person.answer === answer).length, words]).filter(([count]) => count)
    put(find('who'), open.canceled ? 'Who had answered' : 'Who is coming')
    put(find('count'), count.map((each) => each.join(' ')).join(', '))
    find('people').replaceChildren(...people.map((person) => {
      const item = row.cloneNode(true)
      item.querySelector('img').src = `/demo/people/${person.face}.webp`
      const name = item.querySelector('.list-title')
      const host = name.querySelector('span')
      name.replaceChildren(person.name, ...person.host ? [host] : [])
      if (person.note) item.querySelector('.list-description').textContent = person.note
      else item.querySelector('.list-description').remove()
      item.querySelector('.list-end').textContent = answers[person.answer]
      return item
    }))
  }

  function drawAnswer() {
    form.hidden = Boolean(open.canceled)
    find('off').hidden = !open.canceled
    put(find('ask'), open.old && !open.mine ? `You said ${open.was} to the old time. Can you still come?` : 'Are you coming?')
    for (const radio of find('answer').querySelectorAll('input')) radio.checked = radio.value === open.mine
    put(find('said'), open.said)
    find('answering').hidden = Boolean(saying)
    find('more').hidden = Boolean(open.asked)
    find('say-form').hidden = !saying
    find('times').hidden = saying !== 'time'
    find('taken').hidden = !open.asked
    root.querySelector('button[data-event-say="note"]').textContent = open.note ? 'Change your note' : 'Add a note'
    put(find('host'), first(open.who.find((person) => person.host).name))
  }

  function draw() { drawDay(); drawFacts(); drawPeople(); drawAnswer() }

  function show(event) {
    open = event
    saying = ''
    form.elements.note.value = ''
    draw()
  }

  /** Sends what is said, and puts everything back as it was when it does not arrive. */
  async function tell(event, change, words) {
    const before = { ...event }
    const turn = event.turn + 1
    Object.assign(event, change, { turn })
    draw()
    const { mine: answer, note, asked: time } = event
    const sent = await send(event, { answer, note, time }).then(() => true, () => false)
    // Another answer has been given since, or the example is gone.
    if (turn !== event.turn || signal.aborted) return
    // What was written is kept for the next try, and the focus does not stay on a button that goes.
    const held = document.activeElement === find('back-off')
    if (sent) Object.assign(event, { said: words, draft: '' })
    else Object.assign(event, before, { turn, said: 'Not sent. Check your connection and try again.', draft: change.note ?? '' })
    draw()
    if (held && event === open && !event.asked) root.querySelector('button[data-event-say="time"]').focus()
  }

  function narrow(shows) {
    find('day').classList.toggle('hidden@container(--max-2xl)', shows)
    find('pane').classList.toggle('hidden@container(--max-2xl)', !shows)
  }

  root.addEventListener('click', (event) => {
    const { target } = event
    // The addresses are the application's; here nothing is behind them.
    if (target.closest('a')) event.preventDefault()
    const button = target.closest('button, a[data-event-other]')
    if (!button) return
    const id = button.dataset.eventId ?? button.dataset.eventOther
    if (id) {
      show(events.find((each) => each.id === id))
      narrow(true)
      // Beside the day the focus stays on it, so the next event is one key away. A link that has gone gives it to the title.
      if (button.dataset.eventOther || !button.getClientRects().length) title.focus()
    } else if (button === find('back')) {
      narrow(false)
      buttons.get(open.id).focus()
    } else if (button.dataset.eventSay) {
      saying = button.dataset.eventSay
      form.elements.note.value = open.draft || open.note
      find('slots').replaceChildren(...open.free.map((range, index) => {
        const label = chip.cloneNode(true)
        const input = label.querySelector('input')
        input.value = index
        input.required = saying === 'time'
        label.replaceChildren(input, dated(range))
        return label
      }))
      drawAnswer()
      ;(saying === 'time' ? find('slots').querySelector('input') : form.elements.note).focus()
    } else if (button === find('cancel')) {
      const from = saying
      saying = ''
      form.elements.note.value = ''
      drawAnswer()
      root.querySelector(`button[data-event-say="${from}"]`).focus()
    } else if (button === find('back-off')) {
      const { before } = open
      tell(open, { ...before, asked: null, before: null }, 'Taken back. The time stays as it is.')
      root.querySelector('button[data-event-say="time"]').focus()
    }
  }, { signal })

  form.addEventListener('change', ({ target }) => {
    if (target.name !== 'event-answer') return
    const host = first(open.who.find((person) => person.host).name)
    tell(open, { mine: target.value, asked: null }, `You said ${target.value}. ${host} can see it.`)
  }, { signal })

  form.addEventListener('submit', (submit) => {
    submit.preventDefault()
    const note = form.elements.note.value.trim()
    const host = first(open.who.find((person) => person.host).name)
    const slot = saying === 'time' ? open.free[new FormData(form).get('event-slot')] : null
    if (!slot && !note && !open.note) { form.elements.note.focus(); return }
    saying = ''
    form.elements.note.value = ''
    if (slot) {
      tell(open, { before: { mine: open.mine, said: open.said }, mine: 'maybe', asked: slot, note }, `You asked ${host} for ${dated(slot).replace('Today, ', '')}. Until ${host} answers, the time stays as it is.`)
      find('back-off').focus()
    } else {
      tell(open, { note }, note ? `${host} can read your note.` : 'Your note is gone.')
      root.querySelector('button[data-event-say="note"]').focus()
    }
  }, { signal })

  // The minute decides what the badge says and when joining becomes the main button.
  const tick = setInterval(drawFacts, 15e3)
  draw()

  return () => {
    controller.abort()
    clearInterval(tick)
    root.innerHTML = arrived
  }
}
