import { stepper } from '@master/ui/behaviors/stepper.js'

/**
 * A pricing page is whole without this module: the monthly prices, the comparison, the questions and the line
 * that says what a team of five pays are markup, and the two controls are off, since nothing would answer them.
 * The module turns them on and answers the two things a buyer changes. The billing period shows the prices of
 * that period and hides the others. The number of members works out what the team would pay on Pro, in the
 * period that is chosen, and the two never disagree since both are read again each time.
 * Returns the function that stops it and puts the markup back.
 */
const EACH = { monthly: 20, yearly: 16 }

export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const periods = root.querySelector('[data-pricing-periods]')
  const prices = root.querySelectorAll('[data-pricing-period]')
  const team = root.querySelector('[data-pricing-team]')
  const members = team.elements.members
  const total = root.querySelector('[data-pricing-total]')
  const bill = root.querySelector('[data-pricing-bill]')
  const status = root.querySelector('[data-pricing-status]')
  const controls = [...periods.querySelectorAll('input'), ...team.elements].filter(control => control.disabled)
  const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

  for (const control of controls) control.disabled = false
  const detach = stepper(team.querySelector('.stepper'))

  /** Shows what the field asks for, and reads it with the field, or takes it away. */
  const mark = (invalid) => {
    if (invalid) members.setAttribute('aria-invalid', 'true')
    else members.removeAttribute('aria-invalid')
    members.setAttribute('aria-describedby', invalid ? 'pricing-members-error pricing-members-note' : 'pricing-members-note')
  }

  const draw = () => {
    const period = periods.querySelector(':checked').value
    for (const price of prices) price.hidden = price.dataset.pricingPeriod !== period
    // Without a number the page can use there is no sum: a dash, and not the sum of the number before it.
    const known = members.validity.valid
    const month = members.valueAsNumber * EACH[period]
    total.textContent = known ? `${money.format(month)} a month.` : '–'
    bill.hidden = !known
    bill.textContent = period === 'yearly' ? `Billed once a year, ${money.format(month * 12)}.` : 'Billed every month.'
    return period
  }

  periods.addEventListener('change', () => {
    status.textContent = draw() === 'yearly' ? 'Showing prices billed yearly.' : 'Showing prices billed monthly.'
  }, { signal })
  team.addEventListener('input', () => {
    draw()
    // One digit more never brings too large a number back in range, so that is said at once. Anything else may
    // be half typed, and is first said when the field is left.
    const { valid, rangeOverflow } = members.validity
    mark(!valid && (rangeOverflow || members.matches(':user-invalid')))
  }, { signal })
  team.addEventListener('change', () => mark(!members.validity.valid), { signal })
  team.addEventListener('submit', event => event.preventDefault(), { signal })
  team.noValidate = true

  return () => {
    controller.abort()
    detach()
    periods.querySelector('[value="monthly"]').checked = true
    team.reset()
    team.noValidate = false
    mark(false)
    draw()
    status.textContent = ''
    for (const control of controls) control.disabled = true
  }
}
