import { away, count, cover, draw, every, long, shift } from '../time-off/days.js'

/** Everybody but the person who asks, with the days they are away. */
const TEAM = [
  { id: 'you', name: 'You', away: [] },
  { id: 'pohan', name: 'Po-han Chen', away: [['2027-01-13', '2027-01-15']] },
  { id: 'misaki', name: 'Misaki Sato', away: [['2027-01-20', '2027-01-22']] },
]
/** What the person who asks has to be there for. */
const BUSY = ['2027-01-19']

/** Monday 25 to Wednesday 27 January: the month is said once where both ends share it. */
const span = ({ from, to }) => `${from.slice(0, 7) === to.slice(0, 7) ? long(from).split('\u00a0')[0] : long(from)} to ${long(to)}`

/**
 * A request for leave, seen by the one who answers. Approving is one press that can be taken back. Asking for other
 * dates offers the same days in the weeks around, looked up in the team's calendar, and wants a reason.
 *
 * `from` and `to` are the days asked for, `team` the others with the days they are away, and `busy` the days the
 * person cannot miss. Returns the function that stops it and puts the question back.
 */
export function mount(root, { from = '2027-01-18', to = '2027-01-20', team = TEAM, busy = BUSY } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-${name}]`)
  const form = find('dates')
  const { reason } = form.elements
  const names = ['waiting', 'approved', 'other']

  /** The same days a week or two earlier or later, without the ones that hold something, the ones with most people first. */
  const weeks = [-7, 7, -14, 14].map((by) => ({ from: shift(from, by), to: shift(to, by) }))
    .filter((week) => count(week).taken === count({ from, to }).taken && !every(week.from, week.to).some((day) => busy.includes(day)))
    .slice(0, 2)
    .sort((one, other) => one.from.localeCompare(other.from))
    .map((week) => ({ ...week, missing: Math.max(...every(week.from, week.to).map((day) => team.filter((person) => away(person, day)).length)) }))
  const best = Math.min(...weeks.map(({ missing }) => missing))
  const said = (week) => cover(team, count(week).working).words

  function offer() {
    find('weeks').replaceChildren(...weeks.map((week) => {
      const option = find('week').content.firstElementChild.cloneNode(true)
      option.querySelector('.choice-title').textContent = span(week)
      option.querySelector('.choice-description').textContent = said(week)
      const box = option.querySelector('input')
      box.value = week.from
      box.checked = box.defaultChecked = week.missing === best
      return option
    }))
  }

  function show(state, line) {
    find('badge').replaceChildren(find('badges').content.children[names.indexOf(state)].cloneNode(true))
    find('ask').hidden = state !== 'waiting'
    form.hidden = true
    find('done').hidden = state === 'waiting'
    if (!line) return
    find('done-line').textContent = line
    find('done-line').focus()
  }

  // Here the application sends the answer, and shows it once the server has taken it.
  find('approve').addEventListener('click', () => show('approved', 'Approved. The second talk at the Tokyo launch needs somebody else.'), { signal })

  find('other').addEventListener('click', () => {
    find('ask').hidden = true
    form.hidden = false
    // The form is taller than the buttons it replaces, so its own buttons come into view with it.
    form.scrollIntoView({ block: 'nearest' })
    form.querySelector('input').focus({ preventScroll: true })
  }, { signal })

  const cancel = () => {
    reason.removeAttribute('aria-invalid')
    show('waiting')
    find('other').focus()
  }
  find('cancel').addEventListener('click', cancel, { signal })
  form.addEventListener('keydown', (event) => event.key === 'Escape' && cancel(), { signal })
  reason.addEventListener('input', () => reason.value.trim() && reason.removeAttribute('aria-invalid'), { signal })

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    if (!reason.value.trim()) {
      reason.setAttribute('aria-invalid', 'true')
      return reason.focus()
    }
    const chosen = new FormData(form).getAll('week')
    const offered = weeks.filter((week) => chosen.includes(week.from)).map(span)
    show('other', offered.length
      ? `Kenta Nakamura can take ${new Intl.ListFormat('en-GB', { type: 'disjunction' }).format(offered)} without asking again.`
      : 'Kenta Nakamura has your reason, and can ask for other dates.')
  }, { signal })

  find('undo').addEventListener('click', (event) => {
    // It stands where the buttons stood, so the second press of a double click lands on it. That is not an answer.
    if (event.detail > 1) return
    show('waiting')
    find('status').textContent = 'Your answer is taken back. The request waits for you again.'
    find('approve').focus()
  }, { signal })

  offer()
  find('cover').textContent = said({ from, to })
  draw(find('chart'), [
    { row: find('person="kenta"'), spans: [[from, to]] },
    ...team.map((person) => ({ row: find(`person="${person.id}"`), spans: person.away })),
  ], weeks[0].from, weeks.at(-1).to)

  return () => {
    controller.abort()
    form.reset()
    reason.removeAttribute('aria-invalid')
    find('status').textContent = ''
    show('waiting')
  }
}
