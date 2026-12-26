import { length, long, number, short, span, times, total, weekday } from '../shifts/rules.js'

const DAYS = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10']
/** The week of the person who is asked. */
const OWN = [
  { id: '05-3', day: '2027-01-05', from: '15:30', to: '21:30', place: 'Till' },
  { id: '07-1', day: '2027-01-07', from: '07:00', to: '12:00', place: 'Stock room' },
  { id: '08-2', day: '2027-01-08', from: '12:00', to: '18:00', place: 'Shop floor' },
  { id: '09-5', day: '2027-01-09', from: '15:30', to: '21:30', place: 'Shop floor' },
]
/** The shift that would go, by its id, and the one that would come. */
const OFFER = { gives: '07-1', gets: { id: '10-3', day: '2027-01-10', from: '12:00', to: '18:00', place: 'Shop floor' } }

const words = (hours) => `${hours}\u00a0${hours === 1 ? 'hour' : 'hours'}`

/**
 * An offer to swap two shifts, seen by the one who is asked: both shifts stand in the reader's own week before
 * anything is decided, and what the swap does to that week is counted.
 *
 * `days` are the days of the week, `own` the reader's shifts, `hours` those of the contract, and `offer` the id of the
 * shift that `gives` and the shift the reader `gets`. Returns the function that stops it and puts the offer back.
 */
export function mount(root, { days = DAYS, own = OWN, hours = 24, offer = OFFER } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-${name}]`)
  const template = (name) => find(`template="${name}"`).content.firstElementChild
  const gone = own.find(({ id }) => id === offer.gives)
  const after = [...own.filter((shift) => shift !== gone), offer.gets]

  /** The hours between the end of the shift before and the start of one, in a week. */
  const rest = (shift, week) => {
    const ends = week.map((each) => span(each)[1]).filter((end) => end <= span(shift)[0])
    return ends.length ? (span(shift)[0] - Math.max(...ends)) / 60 : Infinity
  }

  function fact(term, value) {
    const row = template('fact').cloneNode(true)
    row.firstElementChild.textContent = term
    row.lastElementChild.textContent = value
    return row
  }

  function show(state) {
    const week = state === 'swapped' ? after : own
    const drawn = state === 'asked' ? [...own, offer.gets] : week
    find('hours').textContent = `${total(week)} of ${words(hours)}`
    find('week').replaceChildren(...days.map((day) => {
      const here = drawn.filter((shift) => shift.day === day)
      const row = template('days').children[here.length ? 0 : 1].cloneNode(true)
      row.firstElementChild.textContent = `${short(day)} ${number(day)}`
      if (here.length) row.lastElementChild.replaceChildren(...here.map((shift) => {
        const kind = state !== 'asked' ? 0 : shift === offer.gets ? 1 : shift === gone ? 2 : 0
        const item = template('shifts').children[kind].cloneNode(true)
        item.firstElementChild.textContent = times(shift)
        item.lastElementChild.textContent = [shift.place, 'yours if you swap', 'goes to Yu-ting Liu'][kind]
        return item
      }))
      return row
    }))
    find('ask').hidden = state !== 'asked'
    find('done').hidden = state === 'asked'
  }

  function answer(state, line) {
    show(state)
    find('line').textContent = line
    find('line').focus()
  }

  // Here the application sends the answer, and shows it once the server has taken it.
  find('accept').addEventListener('click', () => answer('swapped', `Swapped. You work on ${long(offer.gets.day)}, and ${weekday(gone.day)} is free.`), { signal })
  find('decline').addEventListener('click', () => answer('declined', 'Declined. Your week stays as it is, and Yu-ting Liu can ask somebody else.'), { signal })
  find('undo').addEventListener('click', (event) => {
    // It stands where the buttons stood, so the second press of a double click lands on it. That is not an answer.
    if (event.detail > 1) return
    show('asked')
    find('status').textContent = 'Your answer is taken back. The offer waits for you again.'
    find('accept').focus()
  }, { signal })

  const change = length(offer.gets) - length(gone)
  const said = (shift) => `${short(shift.day)} ${number(shift.day)}, ${times(shift)}, ${shift.place.replace(' ', '\u00a0')}`
  find('facts').replaceChildren(
    fact('You give', said(gone)),
    fact('You get', said(offer.gets)),
    fact('Your week', change ? `${words(Math.abs(change))} ${change < 0 ? 'less' : 'more'}` : 'As long as now'),
    fact(`Rest before ${weekday(offer.gets.day)}`, words(rest(offer.gets, after))),
  )
  show('asked')

  return () => {
    controller.abort()
    find('line').textContent = find('status').textContent = ''
    show('asked')
  }
}
