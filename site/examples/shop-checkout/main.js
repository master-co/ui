const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const money = (cents) => dollars.format(cents / 100)

/** Tax on the things, in hundredths of a percent. */
const TAX = 500

const later = (result) => new Promise((resolve) => { setTimeout(resolve, 700, result) })

/**
 * The shop, which this page only imagines. Asked to pay, it looks at the shelf first and answers with what is left of
 * anything it is short of: here one of the two bowls went to someone else.
 */
const askTheShop = (order) => later(order.bowl > 1 ? { left: { bowl: 1 } } : { paid: true })

/** Safari does not scroll to what has just appeared and takes the focus, so the scroll is asked for. */
function goTo(element, block = 'center') {
  element.focus({ preventScroll: true })
  element.scrollIntoView({ block })
}

/**
 * A guest's checkout for things that are sent by post.
 *
 * Every amount on the page is worked out from the lines, the delivery and the tax, in cents, so the order, the line
 * under the delivery and the button can never say three different things. `pay` stands in for the server: it either
 * takes the money or says what is left, and then nothing is charged, the order is made smaller, and an alert over it
 * offers what to do. Nothing is sent. Returns the function that stops it and puts everything back.
 */
export function mount(root, { pay = askTheShop } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name, from = root) => from.querySelector(`[data-checkout-${name}]`)
  const all = (name) => root.querySelectorAll(`[data-checkout-${name}]`)
  const form = find('form')
  const button = find('pay')
  const alert = find('alert')
  const order = find('order')
  const bowl = find('line="bowl"')
  const spinner = Object.assign(document.createElement('span'), { className: 'spinner spinner-inline', ariaHidden: 'true' })
  const markup = { alert: alert.hidden, open: order.open, bowls: bowl.dataset.quantity }

  const lines = [...all('line')]
  const quantities = () => Object.fromEntries(lines.map(({ dataset }) => [dataset.checkoutLine, Number(dataset.quantity)]))
  const method = () => form.querySelector('[name="method"]:is(:checked, [type="hidden"])')
  const payment = () => form.querySelector('[name="payment"]:is(:checked, [type="hidden"])').value

  /** The sums of an order: as it stands, or with another number of something in it. */
  function sums(change = {}, { price } = method().dataset) {
    const order = { ...quantities(), ...change }
    const subtotal = lines.reduce((sum, { dataset }) => sum + Number(dataset.price) * order[dataset.checkoutLine], 0)
    const tax = Math.round(subtotal * TAX / 10000)
    return { subtotal, tax, shipping: Number(price), total: subtotal + tax + Number(price) }
  }

  function show() {
    const { subtotal, shipping, tax, total } = sums()
    const { price, day } = method().dataset
    find('subtotal').textContent = money(subtotal)
    find('shipping').textContent = money(shipping)
    find('method').textContent = method().value
    find('tax').textContent = money(tax)
    for (const place of all('total')) place.textContent = money(total)
    // What the choices of the alert come to follows the delivery too, should it change while the alert stands.
    find('before').textContent = money(sums({ bowl: 2 }).total)
    for (const place of all('with')) place.textContent = money(sums({ bowl: Number(place.dataset.checkoutWith) }).total)

    const count = Number(bowl.dataset.quantity)
    find('about', bowl).textContent = ['Left out', 'Large · Now 1, was 2', `Large · 2 at ${money(bowl.dataset.price)}`][count]
    find('sum', bowl).textContent = money(count * bowl.dataset.price)
    find('sum', bowl).hidden = !count
    find('back', bowl).hidden = Boolean(count)

    const door = payment() === 'door'
    find('verb').textContent = door ? 'Order for' : 'Pay'
    find('promise').textContent = `${door ? 'You pay the driver. ' : ''}Arrives ${day}.`

    // The difference is said with the choice that made it, not left to be found in the sums.
    if (find('effect')) {
      const more = Number(price) - Math.min(...[...form.elements.method].map(({ dataset }) => Number(dataset.price)))
      find('effect').textContent = `With ${method().value} delivery the total is ${money(total)}${more ? `, ${money(more)} more than standard` : ''}.`
    }
  }

  const say = (words) => { find('status').textContent = words }

  /** Change how many bowls there are, by the shop or by the shopper. */
  function take(count) {
    bowl.dataset.quantity = count
    show()
  }

  /** An error is named in the field's description only while it stands, in the place of the hint. */
  function mark(field, wrong) {
    const { checkoutError: error } = field.dataset
    if (!error) return
    const hint = document.getElementById(`${field.id}-hint`)
    if (wrong) field.setAttribute('aria-invalid', 'true')
    else field.removeAttribute('aria-invalid')
    if (wrong) field.setAttribute('aria-describedby', error)
    else if (hint) field.setAttribute('aria-describedby', hint.id)
    else field.removeAttribute('aria-describedby')
  }

  /** What belongs to an answer is there only with it. A disabled field is neither asked for nor sent. */
  function reveal() {
    const card = find('card')
    if (!card) return
    card.hidden = card.disabled = payment() !== 'card'
    const billing = find('billing')
    billing.hidden = billing.disabled = form.elements.same.checked
  }

  // The browser finds what is wrong, one event for each field. The words are the page's, and the focus goes to the first.
  form.addEventListener('invalid', (event) => {
    event.preventDefault()
    mark(event.target, true)
    if (event.target === [...form.elements].find(({ willValidate, validity }) => willValidate && !validity.valid)) goTo(event.target)
  }, { signal, capture: true })

  form.addEventListener('input', ({ target }) => {
    if (target.ariaInvalid && target.validity.valid) mark(target, false)
  }, { signal })

  form.addEventListener('change', ({ target }) => {
    if (target.dataset.checkoutError) {
      const wrong = !target.validity.valid
      mark(target, wrong)
      // The focus is in the next field by now, so what is wrong with this one is said once that one has been read.
      if (wrong) setTimeout(() => { if (target.ariaInvalid && !signal.aborted) say(document.getElementById(target.dataset.checkoutError).textContent) }, 800)
      return
    }
    reveal()
    show()
  }, { signal })

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (button.ariaBusy === 'true' || button.ariaDisabled === 'true') return
    // Not `disabled`: the button keeps the focus and the amount, and a second press does nothing.
    button.setAttribute('aria-busy', 'true')
    button.prepend(spinner)
    say('Looking at the shelf before anything is charged.')
    const { left, paid } = await pay(quantities())
    if (signal.aborted) return
    button.removeAttribute('aria-busy')
    spinner.remove()
    if (paid) {
      button.setAttribute('aria-disabled', 'true')
      alert.hidden = true
      find('verb').textContent = payment() === 'door' ? 'Ordered for' : 'Paid'
      const to = form.elements.email?.value
      find('promise').textContent = `Thank you. ${to ? `A receipt is on its way to ${to}` : 'A receipt is on its way'}.`
      return say(`${find('verb').textContent} ${money(sums().total)}. ${find('promise').textContent}`)
    }
    say('')
    take(left.bowl)
    alert.hidden = false
    goTo(alert.firstElementChild, 'nearest')
  }, { signal })

  root.addEventListener('click', ({ target }) => {
    const choice = target.closest('[data-checkout-choose]')?.dataset.checkoutChoose
    if (choice) {
      take(Number(choice))
      alert.hidden = true
      say(`${choice === '0' ? 'The bowl is left out' : 'One bowl stays'}. The total is ${money(sums().total)}.`)
      goTo(button)
    }
    if (target.closest('[data-checkout-back]')) {
      take(1)
      say(`One bowl is back. The total is ${money(sums().total)}.`)
      bowl.focus({ preventScroll: true })
    }
  }, { signal })

  const label = () => { find('toggle').textContent = `${order.open ? 'Hide' : 'Show'} the order` }
  order.addEventListener('toggle', label, { signal })
  // On a wide page the order has no row to open. Where the style sheet cannot hold it open, it is opened here.
  if (!CSS.supports('selector(::details-content)') && getComputedStyle(order.querySelector('summary')).display === 'none') order.open = true

  reveal()
  show()

  return () => {
    controller.abort()
    form.reset()
    for (const field of form.elements) if (field.dataset.checkoutError) mark(field, false)
    button.removeAttribute('aria-busy')
    button.removeAttribute('aria-disabled')
    spinner.remove()
    alert.hidden = markup.alert
    order.open = markup.open
    label()
    bowl.dataset.quantity = markup.bowls
    reveal()
    show()
    say('')
  }
}
