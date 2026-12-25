import { stepper } from '@master/ui/behaviors/stepper.js'
import { between, dateWords, dates, iso, noon, parse, placeWords, words } from './rule.js'

/** How many of the next dates are shown, and how many are counted before the last one is left unsaid. */
const SHOWN = 5
const COUNTED = 1000

/**
 * A repeat rule and what comes of it. The form holds the rule in native fields; after every change the module
 * writes it back as one sentence with the next dates, which `rule.js` counts. What cannot happen, a week
 * without a day or an end before the start, is said in the sentence's place. Returns the function that stops it.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const form = root.querySelector('form')
  const find = (selector) => root.querySelector(selector)
  const fields = form.elements
  const now = new Date()
  const today = noon(now.getFullYear(), now.getMonth(), now.getDate())
  /** The example's rule starts on the Monday after today, so its dates are always ahead. */
  const monday = noon(today.getFullYear(), today.getMonth(), today.getDate() + ((8 - today.getDay()) % 7 || 7))
  const long = (date) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(date)
  const short = (date) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', ...(date.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' }) }).format(date).replace(',', '')
  const away = (days) => (days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`)
  const capital = (text) => `${text[0].toUpperCase()}${text.slice(1)}`
  const count = (field) => Math.max(1, Math.min(99, Math.round(Number(field.value)) || 1))

  const read = () => ({
    every: count(fields.every),
    unit: fields.unit.value,
    days: [...form.querySelectorAll('[name="day"]:checked')].map((input) => Number(input.value)),
    monthly: fields.monthly.value,
    from: parse(fields.from.value),
    ends: fields.ends.value,
    until: parse(fields.until.value),
    times: count(fields.times),
  })

  /** Why the rule cannot run and the field that would mend it, or nothing. */
  const refusal = (rule) => {
    if (!rule.from) return ['Choose the day it starts from.', fields.from]
    if (rule.unit === 'week' && !rule.days.length) return ['Choose at least one day of the week.', fields.day[0]]
    if (rule.ends === 'on' && !rule.until) return ['Choose the date it ends on.', fields.until]
    if (!dates(rule, 1).length) return ['It ends before the first date.', fields.until]
    if (!dates(rule, 1, today).length) return ['Its last date has passed.', rule.ends === 'on' ? fields.until : fields.from]
    return []
  }
  const invalid = (field, on) => (on ? field.setAttribute('aria-invalid', 'true') : field.removeAttribute('aria-invalid'))

  /** Draw the rule and what comes of it. Returns the field to mend when it cannot run. */
  function draw() {
    const rule = read()
    const several = rule.every > 1 ? 's' : ''
    for (const option of fields.unit.options) option.textContent = option.value + several
    find('[data-times-word]').textContent = rule.times === 1 ? 'time' : 'times'
    for (const part of form.querySelectorAll('[data-for]')) part.hidden = part.dataset.for !== rule.unit
    for (const part of form.querySelectorAll('[data-ends]')) part.hidden = part.dataset.ends !== rule.ends
    if (rule.from) {
      find('[data-month-date]').textContent = capital(dateWords(rule.from))
      find('[data-month-weekday]').textContent = capital(placeWords(rule.from))
      fields.until.min = iso(rule.from)
    }

    const [reason, wrong] = refusal(rule)
    for (const field of fields.day) invalid(field, wrong === fields.day[0])
    for (const field of [fields.from, fields.until]) invalid(field, wrong === field)
    const text = words(rule.from ? rule : { ...rule, from: today }, (date) => (date ? long(date) : ''))
    find('[data-kicker]').textContent = reason ? 'Nothing is sent yet' : 'It is sent'
    find('[data-words]').textContent = reason || `${capital(text)}.`
    const next = reason ? [] : dates(rule, SHOWN, today)
    find('[data-next]').hidden = !next.length
    find('[data-dates]').replaceChildren(...next.map((date) => {
      const row = find('template[data-date]').content.querySelector('li').cloneNode(true)
      const time = row.querySelector('time')
      time.dateTime = iso(date)
      time.textContent = short(date)
      row.querySelector('[data-in]').textContent = away(between(today, date))
      return row
    }))
    // An end is worth a line of its own: the last date, and how many there are up to it.
    const every = !reason && rule.ends !== 'never' ? dates(rule, COUNTED) : []
    find('[data-last]').textContent = every.length > SHOWN && every.length < COUNTED ? `${rule.ends === 'on' ? `${every.length} in all. ` : ''}The last is on ${long(every.at(-1))}.` : ''
    return wrong
  }

  function reset() {
    form.reset()
    fields.from.value = iso(monday)
    fields.until.value = iso(noon(monday.getFullYear(), monday.getMonth() + 3, monday.getDate()))
    draw()
  }

  form.addEventListener('input', draw, { signal })
  // A number out of its range is counted as the nearest one in it, and the field then says so too.
  form.addEventListener('change', ({ target }) => {
    if (target.type !== 'number' || target.value === String(count(target))) return
    target.value = count(target)
    target.dispatchEvent(new Event('input', { bubbles: true }))
  }, { signal })
  find('[data-reset]').addEventListener('click', reset, { signal })
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const wrong = draw()
    if (wrong) wrong.focus()
    // Here the application saves the rule, not the dates: they are counted again wherever they are needed.
    else find('[data-last]').textContent = `Saved. The next one goes out on ${short(dates(read(), 1, today)[0])}.`
  }, { signal })

  const detach = [...form.querySelectorAll('.stepper')].map((element) => stepper(element))
  reset()
  return () => {
    controller.abort()
    for (const stop of detach) stop()
  }
}
