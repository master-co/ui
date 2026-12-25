import { stepper } from '@master/ui/behaviors/stepper.js'

/** What a shop's server would know: the shipping, the tax and the codes it takes, each a share off the items. */
const SHIPPING = 12
const TAX = .05
const CODES = { AUTUMN10: .1 }

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
/** An amount in words: a discount carries a real minus sign, not a hyphen. */
const money = (amount) => dollars.format(amount).replace('-', '−')
/** To the cent, half a cent up, whatever a binary fraction made of it: 3.015 is 3.02. */
const cents = (amount) => Math.round((amount * 100).toFixed(4)) / 100

/**
 * A shopper's cart, with no shop behind it. Every line and every sum is in the markup, as a server would send
 * them; this module keeps the sums true while the lines change. A quantity multiplies its line, and one typed past
 * what is in stock is brought back to it. Remove takes the line out at once and leaves a row in its place that puts
 * it back. A promo code is looked up, and the discount comes off before the tax. Nothing leaves the page. Returns
 * the function that stops it and puts everything back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-cart-${name}]`)

  const lines = [...root.querySelectorAll('[data-cart-line]')]
  const steppers = lines.map((line) => stepper(line.querySelector('.stepper')))
  const quantities = steppers.map((quantity) => quantity.value)
  /** The last quantity of each line that can be bought: what is paid for while another is being typed. */
  const bought = [...quantities]
  const template = find('removed')
  const form = find('code').querySelector('form')
  const field = form.elements.code
  const error = root.querySelector('#cart-code-error')
  const status = find('status')
  const nameOf = (line) => line.querySelector('.list-title').textContent
  let code = ''
  /** The last line taken out and the row that stands in its place. */
  let removed = null

  const write = (element, amount) => {
    element.value = amount.toFixed(2)
    element.textContent = money(amount)
  }

  /** Every figure from the lines that are left. */
  function sum() {
    let count = 0
    let subtotal = 0
    lines.forEach((line, index) => {
      const field = line.querySelector('.stepper-field')
      if (field.checkValidity() && steppers[index].value) bought[index] = steppers[index].value
      const quantity = bought[index]
      const amount = Number(line.dataset.price) * quantity
      write(line.querySelector('[data-cart-amount]'), amount)
      line.querySelector('[data-cart-limit]').hidden = quantity < Number(field.max)
      if (line.hidden) return
      count += quantity
      subtotal += amount
    })
    const discount = cents(subtotal * (CODES[code] ?? 0))
    const tax = cents((subtotal - discount) * TAX)
    const total = subtotal - discount + SHIPPING + tax
    write(root.querySelector('[data-cart-sum="subtotal"]'), subtotal)
    write(root.querySelector('[data-cart-sum="discount"]'), discount ? -discount : 0)
    write(root.querySelector('[data-cart-sum="tax"]'), tax)
    write(root.querySelector('[data-cart-sum="total"]'), total)
    find('count').textContent = count ? `${count} ${count === 1 ? 'item' : 'items'}` : ''
    find('discount').hidden = find('applied').hidden = !code
    find('code').hidden = Boolean(code)
    const empty = lines.every((line) => line.hidden)
    find('full').hidden = empty
    find('empty').hidden = !empty
    return { count, total, empty }
  }

  /** A field that is left says what is paid for: the nearest quantity there is, or the last one where it was emptied. */
  function settle(line) {
    const field = line.querySelector('.stepper-field')
    const quantity = steppers[lines.indexOf(line)]
    if (quantity.value === null) quantity.value = bought[lines.indexOf(line)]
    if (!field.checkValidity()) quantity.value = Math.floor(Math.min(Math.max(quantity.value, field.min), field.max))
  }

  const say = (words, { total, empty }) => { status.textContent = `${words} ${empty ? 'Your cart is empty.' : `Total ${money(total)}.`}` }

  function restore() {
    if (!removed) return
    const { line, row } = removed
    row.remove()
    line.hidden = false
    removed = null
    say(`Put back: ${nameOf(line)}.`, sum())
    line.querySelector('[data-cart-remove]').focus()
  }

  root.addEventListener('input', (event) => {
    const line = event.target.closest('[data-cart-line]')
    if (line) sum()
    if (event.target === field) {
      field.removeAttribute('aria-invalid')
      error.textContent = ''
    }
  }, { signal })
  // A figure is said once it is settled, not at every step of a button held down.
  root.addEventListener('change', (event) => {
    const line = event.target.closest('[data-cart-line]')
    if (!line) return
    settle(line)
    const sums = sum()
    const limit = line.querySelector('[data-cart-limit]')
    say(`${nameOf(line)}, ${line.querySelector('[data-cart-amount]').textContent}.${limit.hidden ? '' : ` These are ${limit.textContent.slice(3)}.`}`, sums)
  }, { signal })

  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-cart-remove]')
    if (!button) return
    // One line waits to be put back at a time: the row of the one before it leaves.
    removed?.row.remove()
    const line = button.closest('[data-cart-line]')
    const row = template.content.firstElementChild.cloneNode(true)
    row.querySelector('[data-cart-name]').textContent = nameOf(line)
    line.after(row)
    line.hidden = true
    removed = { line, row }
    row.querySelector('button').addEventListener('click', restore, { signal })
    const sums = sum()
    say(`${nameOf(line)} removed.`, sums)
    ;(sums.empty ? find('undo-last') : row.querySelector('button')).focus()
  }, { signal })
  find('undo-last').addEventListener('click', restore, { signal })

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const typed = field.value.trim().toUpperCase()
    if (!typed || !Object.hasOwn(CODES, typed)) {
      error.textContent = typed ? `“${typed}” is not a code we know. Check the spelling, or its last day.` : 'Type the code first.'
      field.setAttribute('aria-invalid', 'true')
      field.focus()
      return
    }
    code = typed
    find('code-name').textContent = code
    say(`${code} applied: ${CODES[code] * 100}% off the items.`, sum())
    find('applied').querySelector('button').focus()
  }, { signal })
  find('applied').querySelector('button').addEventListener('click', () => {
    code = ''
    form.reset()
    find('code').querySelector('details').open = false
    say('The promo code is removed.', sum())
    find('code').querySelector('summary').focus()
  }, { signal })

  return () => {
    controller.abort()
    removed?.row.remove()
    code = ''
    form.reset()
    find('code').querySelector('details').open = false
    field.removeAttribute('aria-invalid')
    error.textContent = ''
    lines.forEach((line, index) => {
      line.hidden = false
      steppers[index].value = bought[index] = quantities[index]
      steppers[index]()
    })
    sum()
    status.textContent = ''
  }
}
