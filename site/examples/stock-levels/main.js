import { stepper } from '@master/ui/behaviors/stepper.js'

/** Days from an order to its delivery, and how many days an order is meant to last. */
const LEAD = 12
const COVER = 30
/** The day the page is read. An application takes it from the server that counted the stock. */
const TODAY = Date.UTC(2026, 11, 25)

const long = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })
const short = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const day = (days) => new Date(TODAY + days * 86_400_000)

/**
 * Stock levels: rows a server wrote, soonest to run out first, and one dialog that orders more of any of them.
 *
 * Each row carries what is left, how many are sold a day, the carton and the price. The dialog suggests the whole
 * cartons that last thirty days from the day they arrive, with what is still here then, and says how long any other
 * number would last. An order takes the place of the row's advice and of its button. Returns the function that stops it and puts the rows back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const list = root.querySelector('ul')
  const arrived = list.innerHTML
  const title = root.querySelector('[data-stock-title]')
  const counted = title.textContent
  const status = root.querySelector('[data-stock-status]')
  const dialog = root.querySelector('dialog')
  const form = dialog.querySelector('form')
  const field = form.elements.count
  const part = (name) => dialog.querySelector(`[data-order-${name}]`)
  const count = stepper(dialog.querySelector('.stepper'))
  let row = null

  const nameOf = (item) => item.querySelector('[data-stock-name]').textContent
  const numbers = (item) => Object.fromEntries(['left', 'rate', 'carton', 'cost'].map((key) => [key, Number(item.dataset[key])]))
  /** What will still be on the shelf the day an order placed today arrives. */
  const remains = ({ left, rate }) => Math.max(0, left - rate * LEAD)

  /** What is wrong with the number, in the words of the field. */
  function refusal() {
    const { carton } = numbers(row)
    if (field.validity.rangeOverflow) return `${field.max} at most in one order.`
    return field.validity.stepMismatch ? `Whole cartons of ${carton} only.` : `Order at least ${carton}.`
  }

  /** The hint, the total and the button follow the number. While it cannot be ordered there is nothing to add up. */
  function follow() {
    const { rate, carton, cost, left } = numbers(row)
    part('status').textContent = ''
    if (!field.checkValidity()) {
      part('error').textContent = refusal()
      part('hint').textContent = `Cartons of ${carton}.`
      part('total').textContent = '–'
      part('submit').textContent = 'Order'
      return
    }
    const kept = remains({ left, rate })
    const lasts = Math.floor((kept + count.value) / rate)
    const until = long.format(day(LEAD + lasts))
    part('hint').textContent = kept
      ? `Cartons of ${carton}. With the ${kept} still here on ${long.format(day(LEAD))}, ${count.value} last until ${until}.`
      : `Cartons of ${carton}. ${count.value} last ${lasts} days, until ${until}.`
    part('total').textContent = money.format(count.value * cost)
    part('submit').textContent = `Order ${count.value}`
  }

  function open(item) {
    row = item
    const values = numbers(row)
    const { left, rate, carton, cost } = values
    part('title').textContent = `Reorder ${nameOf(row)}`
    const without = LEAD - Math.floor(left / rate)
    part('description').textContent = `${left} left, ${rate} a day. An order placed today arrives on ${long.format(day(LEAD))}${without > 0 ? `, ${without} ${without === 1 ? 'day' : 'days'} after the last one is gone` : ''}.`
    part('price').textContent = `${money.format(cost)} each`
    field.min = field.step = carton
    count.value = Math.max(1, Math.ceil((COVER * rate - remains(values)) / carton)) * carton
    follow()
    dialog.showModal()
  }

  function order() {
    const when = Object.assign(document.createElement('time'), { dateTime: day(LEAD).toISOString().slice(0, 10), textContent: short.format(day(LEAD)) })
    // The advice stands twice, for a narrow row and a wide one; only one of the two is ever drawn.
    for (const next of row.querySelectorAll('[data-stock-next]')) {
      next.replaceChildren(`${count.value} arrive on `, when.cloneNode(true))
      next.classList.remove('fg-danger')
    }
    row.querySelector('[data-stock-order]').remove()
    const due = [...list.querySelectorAll('[data-stock-order].btn-primary')].length
    title.textContent = due ? `${due} ${due === 1 ? 'product needs' : 'products need'} an order today` : 'No product needs an order today'
    status.textContent = `Ordered ${count.value} × ${nameOf(row)}. They arrive on ${long.format(day(LEAD))}.`
    row.querySelector('[data-stock-name]').focus()
  }

  list.addEventListener('click', (event) => {
    const button = event.target.closest('[data-stock-order]')
    if (button) open(button.closest('[data-stock]'))
  }, { signal })
  field.addEventListener('input', follow, { signal })
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    // The field says what is wrong with the number; the browser's own bubble would cover those words.
    if (!field.checkValidity()) {
      field.focus()
      part('status').textContent = refusal()
      return
    }
    dialog.close()
    order()
  }, { signal })

  return () => {
    controller.abort()
    count()
    if (dialog.open) dialog.close()
    list.innerHTML = arrived
    title.textContent = counted
    status.textContent = ''
  }
}
