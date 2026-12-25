const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

/**
 * Where an order goes and how fast. Every question is a group of native radios, so the answers are a form's
 * values with no script. This module shows what an answer asks for next, the fields of another address and the
 * evenings to choose from, and keeps the line at the foot true to both answers. Nothing is sent. Returns the
 * function that stops it and puts everything back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const address = root.querySelector('[data-delivery-new]')
  const evenings = root.querySelector('[data-delivery-evenings]')
  const day = root.querySelector('[data-delivery-day]')
  const rest = root.querySelector('[data-delivery-rest]')
  const chosen = (name) => root.querySelector(`[name="${name}"]:checked`)

  /** Only new words are written, so a field that is left says nothing again. */
  const write = (element, words) => {
    if (element.textContent !== words) element.textContent = words
  }

  /** The words at the foot. The day and the rest are one status, so one change is one announcement. */
  function answer() {
    const place = chosen('address')
    const method = chosen('method')
    const other = place.value === 'new'
    const evening = method.value === 'evening'
    // A disabled fieldset is neither checked nor sent, so an address that is not asked for cannot stop the form.
    address.hidden = address.disabled = !other
    evenings.hidden = !evening
    const street = other && root.elements.street.value.trim()
    write(day, evening ? chosen('evening').value : method.dataset.day)
    write(rest, `To ${street || place.dataset.place}, for ${dollars.format(Number(method.dataset.price))}.`)
  }

  root.addEventListener('change', answer, { signal })
  // A submit event means every field that is asked for holds something.
  root.addEventListener('submit', (event) => {
    event.preventDefault()
    write(rest, 'Saved. A shop goes on to the payment from here.')
  }, { signal })
  answer()

  return () => {
    controller.abort()
    root.reset()
    answer()
  }
}
