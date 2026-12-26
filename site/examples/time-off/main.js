import { calendar } from '@master/ui/behaviors/calendar.js'
import { amount, away, count, cover, draw, free, list, long, short } from './days.js'

/** The other people of the team, each with the days they are away already. */
const TEAM = [
  { id: 'pohan', name: 'Po-han Chen', away: [['2027-01-13', '2027-01-15']] },
  { id: 'misaki', name: 'Misaki Sato', away: [['2026-12-31', '2027-01-05'], ['2027-01-20', '2027-01-22'], ['2027-02-15', '2027-02-19']] },
  { id: 'kenta', name: 'Kenta Nakamura', away: [['2026-12-28', '2026-12-31']] },
]
/** What this person leads, so that somebody has to take it over. */
const LEADS = [
  { id: 'planning', name: 'Sprint planning', day: '2027-01-04', time: '10:00' },
  { id: 'launch', name: 'Tokyo launch', day: '2027-01-19', time: '18:30' },
  { id: 'review', name: 'Quarterly review', day: '2027-02-17', time: '14:00' },
]
/** What each kind of leave is called in a sum, what the reader has to know about it, and who has to agree. */
const KINDS = {
  annual: { of: 'of leave', hint: (left) => `${amount(left)} left, to take by 30\u00a0June.`, foot: 'Po-han Chen usually answers within a day.' },
  sick: { of: 'of sick leave', hint: () => 'Nobody has to agree to it.', foot: 'Po-han Chen is told. The team sees that you are away, and not why.' },
  unpaid: { of: 'without pay', hint: () => 'It comes off your pay, not off your leave.', foot: 'Po-han Chen usually answers within a day.' },
}

const send = () => new Promise((resolve) => { setTimeout(resolve, 500) })

/**
 * A request for leave that is counted while the days are chosen: what it takes, what is left, who else is away and
 * what has to be handed over. The numbers come from `days.js`, so a server can count the same.
 *
 * `today` is the first day that can be chosen, `until` the last. `from` and `to` are what is chosen at the start.
 * `year` and `taken` are the days of annual leave a person has and has had. `save` receives the request and sends it;
 * when it throws, nothing was sent and the page says so. Returns the function that stops it and puts everything back.
 */
export function mount(root, { today = '2026-12-26', until = '2027-03-31', from = '2026-12-29', to = '2027-01-04', year = 14, taken = 5, team = TEAM, leads = LEADS, save = send } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-${name}]`)
  const form = root.querySelector('form')
  const { first, last } = form.elements
  const [month, grid] = ['title', 'grid'].map((part) => root.querySelector(`.calendar-${part}`))
  const title = month.textContent
  const picker = calendar(find('calendar'), { range: true, value: [from, to], month: '2027-01', min: today, max: until, weekStart: 1, locale: 'en-GB', disabled: (date) => Boolean(free(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`)) })
  /** Whether the days that are more than the balance are taken without pay. */
  let split = false
  /** Who takes over what, kept while the days change, by the id of the thing. */
  const handed = new Map()
  let now

  /** What is chosen. One day is a whole choice: the second end of the range is only needed for more than one. */
  function read() {
    const [start, end] = picker.value ?? [from, to]
    const request = { kind: form.elements.kind.value, from: start, to: end ?? start, first: first.value, last: last.value }
    const sum = count(request)
    const left = year - taken
    const over = request.kind === 'annual' ? Math.max(0, sum.taken - left) : 0
    return { ...request, ...sum, left, over, paid: request.kind === 'annual' ? sum.taken - over : 0 }
  }

  /** A copy of what a template holds. */
  const make = (name) => find(name).content.firstElementChild.cloneNode(true)

  function row(term, value) {
    const item = make('row')
    item.firstElementChild.textContent = term
    item.lastElementChild.textContent = value
    return item
  }

  function rows({ from, to, away, weekends, holidays, halves }) {
    const one = from === to
    const off = [
      weekends && [weekends > 2 ? `${weekends / 2} weekends` : 'The weekend', weekends],
      ...holidays.map(([name, days]) => [`${name}, ${days.length > 1 ? `${short(days[0])} to ${short(days.at(-1))}` : long(days[0])}`, days.length]),
      ...halves.map(([way, day]) => [`At work ${way} noon on ${short(day)}`, 0.5]),
    ].filter(Boolean)
    return [row(one ? long(from) : `${long(from)} to ${long(to)}`, amount(away)), ...off.map(([name, days]) => row(name, `−${days}`))]
  }

  /** The fields for what falls on these days. The people who are away stay in the list, and say why they cannot. */
  function hand({ working }) {
    const falling = leads.filter(({ day }) => working.includes(day))
    if (!falling.length) return find('clashes').replaceChildren(make('clear'))
    find('clashes').replaceChildren(...falling.map((lead) => {
      const field = make('clash')
      const [label, select, error] = field.children
      select.id = `time-off-${lead.id}`
      select.name = `lead-${lead.id}`
      select.dataset.lead = lead.id
      label.htmlFor = select.id
      label.textContent = `Who leads ${lead.name} on ${short(lead.day)}, ${lead.time}?`
      error.id = `${select.id}-error`
      select.setAttribute('aria-describedby', error.id)
      const option = (text, value, disabled = false) => {
        const each = new Option(text, value)
        each.className = 'select-option'
        each.disabled = disabled
        return each
      }
      select.append(
        option('Choose somebody', ''),
        ...team.map((person) => (away(person, lead.day) ? option(`${person.name}, away`, person.id, true) : option(person.name, person.id))),
        option('Nobody: call it off', 'off'),
      )
      select.value = handed.get(lead.id) ?? ''
      if (select.selectedIndex < 0 || select.selectedOptions[0].disabled) select.value = ''
      return field
    }))
  }

  function show(announce = true) {
    now = read()
    if (!now.over) split = false
    const kind = KINDS[now.kind]
    const one = now.from === now.to

    // The two ends of the range, each with its half day; a single day can be its morning or its afternoon.
    find('label="first"').textContent = one ? long(now.from) : short(now.from)
    find('label="last"').textContent = short(now.to)
    find('last').hidden = one
    first.options[1].hidden = first.options[1].disabled = !one
    first.options[2].textContent = one ? 'Only the afternoon' : 'From noon'

    const words = split ? `${amount(now.paid)} of leave, ${now.over}\u00a0without\u00a0pay` : `${amount(now.taken)} ${kind.of}`
    const span = one ? `on ${long(now.from)}` : `for ${amount(now.away)} away`
    find('taken').textContent = words
    find('away').textContent = span
    find('sum').replaceChildren(...rows(now))
    find('kind').textContent = kind.hint(now.left)
    find('answers').textContent = kind.foot

    for (const [name, value] of [['these', now.paid], ['left', now.left - now.paid]]) {
      const part = find(name)
      part.style.setProperty('--value', String(value))
      part.classList.toggle('breakdown-none', !value)
      part.querySelector('.breakdown-value').textContent = String(value)
    }
    find('over').hidden = !now.over
    find('over').firstElementChild.classList.toggle('alert-warning', !split)
    find('over-line').textContent = !now.over ? '' : split ? `Without pay: ${amount(now.over)}.` : `That is ${amount(now.over)} more than you have.`
    find('split').textContent = split ? 'Undo' : `Take ${amount(now.over)} without pay`

    draw(find('chart'), [
      { row: find('person="you"'), spans: [[now.from, now.to]] },
      ...team.map((person) => ({ row: find(`person="${person.id}"`), spans: person.away })),
    ], now.from, now.to)
    const here = cover(team, now.working)
    find('cover').textContent = here.words
    find('cover').classList.toggle('fg-text-orange', here.empty)

    hand(now)
    find('send').textContent = now.kind === 'sick' ? 'Tell Po-han Chen' : `Ask for ${amount(now.taken)}`
    if (announce) find('status').textContent = `${words} ${span}. ${now.over && !split ? `${find('over-line').textContent} ` : ''}${here.words}`
  }

  // The first press begins a new range, so the halves of the old one do not belong to it.
  find('calendar').addEventListener('input', ({ detail }) => {
    if (!detail) return
    first.value = 'whole'
    last.value = 'whole'
    show()
  }, { signal })

  form.addEventListener('change', ({ target }) => {
    if (target.dataset.lead) {
      handed.set(target.dataset.lead, target.value)
      return target.removeAttribute('aria-invalid')
    }
    if (target.matches('[name="kind"], [name="first"], [name="last"]')) show()
  }, { signal })

  find('split').addEventListener('click', () => {
    split = !split
    show()
  }, { signal })

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const button = find('send')
    if (button.getAttribute('aria-busy')) return
    if (now.over && !split) return find('split').focus()
    const open = [...find('clashes').querySelectorAll('select')].filter((select) => !select.value)
    for (const select of open) select.setAttribute('aria-invalid', 'true')
    if (open.length) return open[0].focus()
    button.setAttribute('aria-busy', 'true')
    try {
      const { kind, from, to, first, last, paid, over } = now
      await save({ kind, from, to, first, last, paid, unpaid: over, hand: Object.fromEntries([...find('clashes').querySelectorAll('select')].map((select) => [select.dataset.lead, select.value])), note: form.elements.note.value.trim() })
      if (signal.aborted) return
      find('sent-line').textContent = kind === 'sick' ? 'Po-han Chen has been told. Get well soon.' : `Po-han Chen has your request. Until there is an answer, the team sees these days as asked for.`
      sent(true)
    } catch {
      if (!signal.aborted) find('answers').textContent = find('status').textContent = 'That did not go through, so nothing was sent. Try again in a moment.'
    } finally {
      button.removeAttribute('aria-busy')
    }
  }, { signal })

  function sent(state) {
    find('fields').disabled = state
    find('ask').hidden = state
    find('sent').hidden = !state
    if (state) find('sent-line').focus()
  }

  find('undo').addEventListener('click', () => {
    sent(false)
    find('status').textContent = 'The request is taken back. Nothing you chose is lost.'
    find('send').focus()
  }, { signal })

  show(false)

  return () => {
    controller.abort()
    form.reset()
    handed.clear()
    split = false
    picker.value = [from, to]
    show(false)
    sent(false)
    find('status').textContent = ''
    picker()
    month.textContent = title
    grid.replaceChildren()
  }
}
