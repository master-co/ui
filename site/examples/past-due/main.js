const wait = (time = 1100) => new Promise((resolve) => { setTimeout(resolve, time) })

/**
 * Stands in for the payment provider. The Visa is refused once more, for another reason than before. The account is
 * debited over some days, and another card is asked for on the provider's own page.
 */
async function askProvider({ method }) {
  await wait()
  if (method === 'visa') throw Object.assign(new Error('Refused'), { reason: 'confirm' })
  if (method === 'bank') return { by: 'bank account ending in 7310', arrives: { date: '2027-01-08', day: 'Fri 8\u00a0January', words: 'Friday 8\u00a0January' } }
  return { by: 'Mastercard ending in 3056' }
}

/** Stands in for the bank's own page, on which the owner of the card says that it is them. */
async function askBank() {
  await wait()
  return { by: 'Visa ending in 4821' }
}

/** What each way to pay does, in the line next to the button and on the button. */
const methods = {
  visa: ['It goes through once there is enough money behind it.', 'Try the Visa again'],
  bank: ['Nothing stops while the money is on its way.', 'Pay from the bank account'],
  card: ['It is charged today, and every month from then on.', 'Go on to the card']
}

/** What a bank answers, in the words of a person, and what to press next. */
const reasons = {
  funds: ['There is still not enough money behind it.', 'Try the Visa again'],
  confirm: ['Refused for another reason. The bank wants to hear from you that this payment is yours.', 'Confirm it with the bank'],
  expired: ['The Visa has expired, so it takes another card.', 'Go on to another card'],
  refused: ['The bank gave no reason. Ask the bank, or pay another way.', 'Try the Visa again']
}

/**
 * Past due: a payment that failed, the days around it, and the ways to put it right.
 *
 * The days are one line. What the reader does is written into today, and the days after it change with it, so the
 * line is true at every moment.
 *
 * `pay` receives `{ method }` and answers `{ by, arrives }`: what paid, and the day the money arrives when that is
 * not today. It rejects with a `reason`, one of the four above. A rejection without one means that no answer came
 * back, and then the page does not say that nothing was paid. `confirm` opens the bank's own page after the reason
 * `confirm`, and answers like `pay`. Returns the function that stops the example and puts the page back.
 */
export function mount(root, { pay = askProvider, confirm = askBank } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-due-${name}]`)
  const form = find('form')
  const line = find('line')
  const days = root.querySelector('.timeline')
  const arrived = { days: days.innerHTML, title: find('title').innerHTML, note: find('note').innerHTML, line: line.innerHTML, refused: find('refused').innerHTML }
  /** Why the Visa was refused a moment ago. It is said again when the reader comes back to it. */
  let refusal = null

  /** One day of the line: its marker's tone, its words and, when it has become another day, its date. */
  function day(name, words, { tone, date } = {}) {
    const item = find(name)
    item.querySelector('.timeline-description').textContent = words
    if (tone) item.querySelector('.timeline-marker').className = `timeline-marker timeline-marker-${tone}`
    if (!date) return
    const time = item.querySelector('time')
    time.dateTime = date.date
    time.textContent = date.day
  }

  /** The line next to the button says what the chosen way does, or why the last try failed. */
  function say(words, failed) {
    line.textContent = failed ? '' : words
    const told = failed ? words : ''
    if (find('error').textContent !== told) find('error').textContent = told
  }

  function draw() {
    const method = form.elements.method.value
    const failed = method === 'visa' && refusal
    const [words, act] = failed ? refusal : methods[method]
    say(words, failed)
    find('act').textContent = act
  }

  function finish({ by, arrives }) {
    if (arrives) {
      find('title').textContent = '$105.00 is on its way'
      find('note').textContent = `It arrives by ${arrives.words}. Nothing stops until then, and we do not try the Visa again.`
      day('today', `Sent just now from the ${by}.`, { tone: 'info' })
      day('next', 'The money arrives, and January is paid.', { date: arrives })
      day('last', 'Only if it has not arrived: eleven projects go offline until it does.')
    } else {
      find('title').textContent = 'January is paid'
      find('note').textContent = `$105.00 was charged to the ${by}. The receipt is on its way to billing@atlaslabs.dev.`
      day('today', `Paid just now with the ${by}.`, { tone: 'success' })
      day('next', `The next $105.00 is charged to the ${by}.`, { date: { date: '2027-02-01', day: 'Mon 1\u00a0February' } })
      find('last').hidden = true
    }
    find('receipt').hidden = Boolean(arrives)
    form.hidden = true
    find('done').hidden = false
    find('title').focus()
  }

  form.addEventListener('change', draw, { signal })

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const button = form.querySelector('[type="submit"]')
    if (button.getAttribute('aria-busy') === 'true') return
    const chosen = form.elements.method.value
    // The Visa has expired: its button goes on to another card.
    const method = chosen === 'visa' && refusal === reasons.expired ? 'card' : chosen
    const spinner = Object.assign(document.createElement('span'), { className: 'spinner spinner-inline', ariaHidden: 'true' })
    button.setAttribute('aria-busy', 'true')
    button.prepend(spinner)
    find('methods').disabled = true
    try {
      const answer = await (method === 'visa' && refusal === reasons.confirm ? confirm() : pay({ method }))
      if (!signal.aborted) finish(answer)
    } catch (error) {
      if (signal.aborted) return
      const reason = reasons[error?.reason]
      if (reason && method === 'visa') {
        refusal = reason
        find('refused').textContent = 'Refused just now'
        day('today', 'The Visa was refused once more. All 12 projects are still online.', { tone: 'danger' })
      }
      draw()
      if (!reason || method !== 'visa') say(reason?.[0] ?? 'No answer came back, so it may have been paid. Look at your invoices before you try again.', true)
    } finally {
      spinner.remove()
      button.removeAttribute('aria-busy')
      find('methods').disabled = false
    }
  }, { signal })

  return () => {
    controller.abort()
    refusal = null
    form.reset()
    draw()
    days.innerHTML = arrived.days
    for (const name of ['title', 'note', 'line', 'refused']) find(name).innerHTML = arrived[name]
    find('receipt').hidden = false
    form.hidden = false
    find('done').hidden = true
  }
}
