/**
 * Past orders. "Buy again" writes into its own row what went into the cart and what could not. The button then
 * reads "Added" and does nothing more, so a second press never buys twice. The older orders are in the page
 * already and are shown under the others; the focus goes to the first of them, since the button that was pressed
 * leaves. Nothing is sent. Returns the function that stops it and puts everything back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const older = root.querySelector('[data-orders-older]')
  const rest = root.querySelector('[data-orders-rest]')
  const more = root.querySelector('[data-orders-more]')
  const status = root.querySelector('[data-orders-status]')
  const buttons = [...root.querySelectorAll('[data-orders-again]')]

  /** What the button reads and is called. Once "Added" it stays in place, does nothing and keeps the focus. */
  function label(button, from, to) {
    button.textContent = to
    button.setAttribute('aria-label', button.getAttribute('aria-label').replace(from, to))
    if (to === 'Added') button.setAttribute('aria-disabled', 'true')
    else button.removeAttribute('aria-disabled')
  }

  for (const button of buttons) {
    button.addEventListener('click', () => {
      if (button.ariaDisabled === 'true') return
      const order = button.closest('[data-orders-item]')
      const said = order.querySelector('[data-orders-said]')
      said.textContent = status.textContent = order.dataset.buy
      said.hidden = false
      label(button, 'Buy again', 'Added')
    }, { signal })
  }

  more.addEventListener('click', () => {
    older.hidden = false
    rest.hidden = true
    const first = older.querySelector('h3')
    first.tabIndex = -1
    first.focus()
    status.textContent = '2 older orders are shown. That is all of them.'
  }, { signal })

  return () => {
    controller.abort()
    for (const said of root.querySelectorAll('[data-orders-said]')) {
      said.hidden = true
      said.textContent = ''
    }
    for (const button of buttons) label(button, 'Added', 'Buy again')
    older.querySelector('h3').removeAttribute('tabindex')
    older.hidden = true
    rest.hidden = false
    status.textContent = ''
  }
}
