/**
 * A waitlist with nowhere to send to. The module counts the time left from the date on the ticket, answers an
 * address that cannot be right beside the field, and on a good one prints the place on the stub, where the form
 * was. "Give up my place" takes it back. The place and the week are the page's own words here: a server counts
 * the real ones. Returns the function that stops it and puts the form back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const ask = root.querySelector('[data-waitlist-ask]')
  const done = root.querySelector('[data-waitlist-done]')
  const form = ask.querySelector('form')
  const field = form.elements.email
  const error = form.querySelector('.field-error')
  const join = form.querySelector('.btn')
  const left = root.querySelector('[data-waitlist-left]')
  const opens = Date.parse(root.querySelector('[data-waitlist-opens]').dateTime)
  let next

  /** The figures say what the date says, today and on any other day. Once it has come only the date is left. */
  const count = () => {
    const minutes = Math.ceil((opens - Date.now()) / 60000)
    left.hidden = minutes <= 0
    root.querySelector('[data-waitlist-when]').textContent = minutes > 0 ? 'Opens in' : 'Open since'
    if (minutes <= 0) return
    const units = [Math.floor(minutes / 1440), Math.floor(minutes / 60) % 24, minutes % 60]
    left.dateTime = `P${units[0]}DT${units[1]}H${units[2]}M`
    left.querySelectorAll('.countdown-value').forEach((figure, index) => { figure.textContent = String(units[index]).padStart(2, '0') })
    // The next one falls when the minute does, so the figures never drift from the clock.
    next = setTimeout(count, (opens - Date.now()) % 60000 || 60000)
  }

  /** What is wrong with an address; nothing when it can be right. A domain has a dot, which the browser lets pass. */
  const problem = (value) => {
    if (!value) return 'Enter an address, so we can write when it is your turn.'
    return field.validity.typeMismatch || !/@.*[^.]\.[^.]+$/.test(value) ? 'This address is not complete. It looks like you@company.com.' : ''
  }

  const answer = (words) => {
    error.textContent = words
    if (words) field.setAttribute('aria-invalid', 'true')
    else field.removeAttribute('aria-invalid')
    field.setAttribute('aria-describedby', words ? 'waitlist-error' : 'waitlist-hint')
  }

  const show = (joined) => {
    ask.hidden = joined
    done.hidden = !joined
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const value = field.value.trim(), words = problem(value)
    answer(words)
    if (words) return field.focus()
    // What was typed is set as text, never as markup.
    done.querySelector('[data-waitlist-address]').textContent = value
    show(true)
    done.querySelector('[data-waitlist-done-title]').focus()
  }, { signal })

  field.addEventListener('input', () => {
    if (field.hasAttribute('aria-invalid') && !problem(field.value.trim())) answer('')
  }, { signal })

  done.querySelector('[data-waitlist-leave]').addEventListener('click', () => {
    show(false)
    field.focus()
  }, { signal })

  count()
  join.disabled = false

  return () => {
    controller.abort()
    clearTimeout(next)
    join.disabled = true
    answer('')
    show(false)
  }
}
