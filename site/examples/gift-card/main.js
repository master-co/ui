const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'long' })
const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' })

/**
 * A gift card and the form that makes it. Every answer is written onto the card as it is given: the design, the
 * amount, the words. The sentence under the card says who gets it and when, and the button says the amount. The
 * field for another amount and the one for a day are shown, and enabled, by the choice before them. Nothing is
 * sent. Returns the function that stops it and puts everything back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-gift-${name}]`)
  const form = root.querySelector('form')
  const { amount, other, design, message, name, when, day } = form.elements
  const status = find('status')

  function draw() {
    const custom = amount.value === 'other'
    find('other').hidden = other.disabled = !custom
    // While what is typed is not an amount the card shows none: half a number on it would be a wrong one.
    const sum = custom && !other.validity.valid ? '' : dollars.format(custom ? other.value : amount.value)
    find('amount').textContent = sum || '\u00a0'
    find('add').textContent = sum ? `Add to cart · ${sum}` : 'Add to cart'

    const card = find('card')
    const picked = [...design].find((radio) => radio.checked)
    card.style.backgroundImage = `url(/demo/scenes/${picked.value}-16x9.webp)`
    card.style.colorScheme = picked.dataset.scheme
    find('message').textContent = message.value

    const later = when.value === 'day'
    find('day').hidden = day.disabled = !later
    const sent = day.validity.valid && new Date(`${day.value}T12:00`)
    const moment = !later ? ', as soon as you have paid' : sent ? ` on ${weekday.format(sent)} ${date.format(sent)} at 9:00` : ' on the day you choose'
    find('says').textContent = `${name.value.trim() || 'Your friend'} gets it by email${moment}.`
    return sum
  }

  form.addEventListener('input', () => {
    status.textContent = ''
    draw()
  }, { signal })
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    status.textContent = `A gift card of ${draw()} for ${name.value.trim()} is in your cart.`
  }, { signal })

  return () => {
    controller.abort()
    form.reset()
    draw()
    status.textContent = ''
  }
}
