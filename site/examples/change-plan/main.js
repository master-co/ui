const wait = () => new Promise((resolve) => { setTimeout(resolve, 900) })

/** What the status line says when a plan is chosen: the one fact that decides. */
const facts = {
  hobby: 'Hobby: nothing is due. Eleven projects go offline on 1 January.',
  monthly: 'Pro, paid monthly: this is your plan.',
  yearly: 'Pro, paid yearly: $984.29 is due today.',
  enterprise: 'Enterprise: talk to sales for a price.'
}

/** What stands in place of the form afterwards. */
const results = {
  yearly: () => ['Atlas Labs has Pro for a year', 'You paid $984.29 with the Visa ending in 4821. The receipt is on its way to billing@atlaslabs.dev, and nothing more is charged before 25 December 2027.'],
  hobby: (keep) => ['Hobby starts on Friday 1 January', `${keep} stays online. Until 31 December everything works as it does today, and you can still change your mind.`]
}

/**
 * What stands over the button when it did not work: whether anything was charged, and which plan they have. A refused
 * card is an answer. When none came back the money may have left, and only the invoices can say.
 */
const failures = {
  declined: 'The Visa ending in 4821 was declined, so nothing was charged. You are still on Pro, paid monthly.',
  yearly: 'No answer came back, so the Visa may have been charged. Look at your invoices before you pay again.',
  hobby: 'That did not go through, so nothing has changed. You are still on Pro, paid monthly. Try again in a moment.'
}

/**
 * Change plan: the plans are radios, and the panel beside them says what the chosen one changes.
 *
 * Every panel is in the markup with its amounts already worked out, as the server sends them: a price added up in the
 * page can differ from the one that is charged. The script shows the panel of the chosen plan, takes the select of a
 * hidden panel out of the form, and puts the result in place of the form.
 *
 * `change` stands in for the server. When it throws, the panel says what was charged and what was not: an error with
 * `declined: true` is a refused card, any other one is an answer that never came. Returns the function that stops the
 * example.
 */
export function mount(root, { change = wait } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-plan-${name}]`)
  const form = find('form')
  const { keep } = form.elements

  const show = () => {
    for (const panel of root.querySelectorAll('[data-plan-panel]')) panel.hidden = panel.dataset.planPanel !== form.elements.plan.value
    keep.disabled = form.elements.plan.value !== 'hobby'
    for (const line of root.querySelectorAll('[data-plan-error]')) line.textContent = ''
  }
  const mark = () => {
    if (keep.disabled || keep.value) keep.removeAttribute('aria-invalid')
    else keep.setAttribute('aria-invalid', 'true')
  }

  form.addEventListener('change', ({ target }) => {
    if (target === keep) return mark()
    show()
    find('status').textContent = facts[target.value]
  }, { signal })

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const plan = form.elements.plan.value
    const panel = root.querySelector(`[data-plan-panel="${plan}"]`)
    const button = panel.querySelector('[type=submit]')
    if (!button || button.ariaBusy === 'true') return
    mark()
    if (!keep.disabled && !keep.value) return keep.focus()

    const spinner = Object.assign(document.createElement('span'), { className: 'spinner spinner-inline', ariaHidden: 'true' })
    button.ariaBusy = 'true'
    button.prepend(spinner)
    // Each panel has a line of its own for a failure: the other one is hidden, and would tell nobody.
    const line = panel.querySelector('[data-plan-error]')
    line.textContent = ''
    try {
      await change({ plan, keep: keep.value })
      if (signal.aborted) return
      const [title, text] = results[plan](keep.value)
      find('done-title').textContent = title
      find('done-text').textContent = text
      // Paid is paid; going down can be taken back until the day it happens.
      find('back').hidden = plan !== 'hobby'
      find('out').hidden = plan === 'hobby'
      form.hidden = true
      find('done').hidden = false
      root.setAttribute('aria-labelledby', 'change-plan-done')
      find('done-title').focus()
    } catch (error) {
      line.textContent = failures[error?.declined ? 'declined' : plan]
    } finally {
      spinner.remove()
      button.ariaBusy = null
    }
  }, { signal })

  find('back').addEventListener('click', () => {
    form.reset()
    form.elements.plan.value = 'monthly'
    show()
    form.hidden = false
    find('done').hidden = true
    root.setAttribute('aria-labelledby', 'change-plan-title')
    form.querySelector('[name=plan]:checked').focus()
  }, { signal })

  return () => controller.abort()
}
