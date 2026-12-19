/**
 * A landing page is whole without this module: every section is markup, the phone's menu opens and closes by
 * the dialog's own commands, and the questions are native <details>. The module does two small things.
 * It answers the billing period: the monthly and the yearly prices are both in the page, and the one that is
 * not chosen is hidden, with a line for a screen reader that says which is showing. And it closes the phone's
 * menu when a link in it is followed, since a link to a section stays on this page and the drawer would stay
 * over it.
 * Returns the function that stops it and puts the prices back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const periods = root.querySelector('[data-landing-periods]')
  const prices = root.querySelectorAll('[data-landing-period]')
  const status = root.querySelector('[data-landing-status]')
  const menu = root.querySelector('#landing-menu')

  const show = (period) => {
    for (const price of prices) price.hidden = price.dataset.landingPeriod !== period
  }

  periods.addEventListener('change', (event) => {
    show(event.target.value)
    status.textContent = event.target.value === 'yearly' ? 'Showing prices billed yearly.' : 'Showing prices billed monthly.'
  }, { signal })

  menu.addEventListener('click', (event) => {
    if (event.target.closest('a')) menu.close()
  }, { signal })

  return () => {
    controller.abort()
    periods.querySelector('[value="monthly"]').checked = true
    show('monthly')
    status.textContent = ''
  }
}
