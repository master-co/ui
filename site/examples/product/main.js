import { carousel } from '@master/ui/behaviors/carousel.js'
import { stepper } from '@master/ui/behaviors/stepper.js'

/**
 * One product, its pictures and the box that buys it. The pictures are the product gallery's: a carousel with
 * thumbnails and the same pictures in a lightbox, which open at each other's picture. In the box the option
 * decides the price, the stock and which of two forms shows: how many to buy, or where to write when the set
 * is back. What is in the cart is taken off the stock, so nobody is sold a set that is not there.
 *
 * The bar at the foot of a phone is a second button of the first form, and says what it would add. It is `inert`,
 * and out of sight, until the box has left the screen, so there is never a second dark button beside the first.
 * Nothing leaves the page: the cart is a number in the header.
 * Returns the function that stops it and puts everything back.
 */
const WORDS = { 2: 'Two cups', 4: 'Four cups', 6: 'Six cups' }

export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const find = name => root.querySelector(`[data-product-${name}]`)

  const pictures = carousel(find('pictures'))
  const first = pictures.value
  const dialog = find('large')
  const large = carousel(dialog.querySelector('.carousel-view'))
  // A slide stands for the same `data-value` in both. The click is heard before `command` opens the dialog.
  find('open').addEventListener('click', () => { large.value = pictures.value }, { signal })
  dialog.addEventListener('change', () => { pictures.value = large.value }, { signal })

  const form = find('buy')
  const quantity = form.elements.quantity
  const steps = form.querySelector('.stepper')
  const detach = stepper(steps)
  const available = find('in')
  const soldOut = find('out')
  const { email } = soldOut.elements
  const adds = [...root.querySelectorAll('[data-product-add]')]
  const bar = find('bar')
  const terms = find('terms')
  const standing = terms.textContent
  /** How many sets of each option are in the cart, by the option's value, and what they cost together. */
  const inCart = new Map()
  let total = 0
  const sets = () => [...inCart.values()].reduce((sum, count) => sum + count, 0)

  const write = (name, value) => { find(name).textContent = String(value) }
  const chosen = () => {
    const { value, dataset } = form.querySelector('[name="cups"]:checked')
    const stock = Number(dataset.stock)
    const left = stock - (inCart.get(value) ?? 0)
    const all = stock === 1 ? 'The last one is in your cart' : stock === 2 ? 'Both are in your cart' : `All ${stock} are in your cart`
    const held = !stock ? 'Sold out' : left ? `${left}${left < stock ? ' more' : ''} in stock` : all
    return { value, cups: WORDS[value], price: Number(dataset.price), was: Number(dataset.was), stock, left, held }
  }

  const show = () => {
    const { cups, price, was, stock, left, held } = chosen()
    available.hidden = stock === 0
    soldOut.hidden = stock > 0
    adds.at(-1).hidden = stock === 0
    find('when').hidden = stock > 0
    // With none left the field and its buttons are off; Add to cart keeps the focus it may have, and its reason.
    if (!left && quantity.matches(':focus')) adds[0].focus()
    quantity.disabled = !left
    if (left) quantity.max = String(left)
    else for (const button of steps.querySelectorAll('button')) button.disabled = true
    for (const add of adds) {
      if (left) add.removeAttribute('aria-disabled')
      else add.setAttribute('aria-disabled', 'true')
    }
    // Read from `validity`: `checkValidity()` would send an `invalid` event, and with it the focus.
    const count = left && quantity.validity.valid ? Number(quantity.value) : 1
    write('price', price)
    write('was', was)
    write('stock', left ? `${held}. Sent within two working days.` : `${held}.`)
    write('limit', left > 1 ? `Choose a number from 1 to ${left}.` : 'There is one left. Choose 1.')
    write('total', price * count)
    write('line', stock ? `${cups}${count > 1 ? ` × ${count}` : ''} · $${price * count}` : cups)
    write('note', !left ? held : sets() ? `${sets()} in your cart` : 'Free delivery')
    return { price, count }
  }

  form.addEventListener('input', (event) => {
    if (event.target.name !== 'cups') return void show()
    const { cups, price, stock, left, held } = chosen()
    if (left && Number(quantity.value) > left) quantity.value = String(left)
    show()
    write('status', stock ? `${cups}, $${price}. ${held}.` : `${cups} are sold out. Leave your email, and we will write when they are back.`)
  }, { signal })

  // The browser's own bubble would cover the error under the field, so the field takes the focus instead.
  for (const field of [quantity, email]) {
    const hint = field.getAttribute('aria-describedby')
    const describe = invalid => field.setAttribute('aria-describedby', invalid ? `${field.id}-error` : hint)
    field.addEventListener('invalid', (event) => {
      event.preventDefault()
      describe(true)
      field.focus()
    }, { signal })
    for (const type of ['input', 'change', 'blur']) {
      field.addEventListener(type, () => describe(!field.validity.valid && field.matches(':user-invalid')), { signal })
    }
  }

  // A submit event means the quantity is a whole number that is still there to sell.
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const { value, left } = chosen()
    if (!left) return
    const { price, count } = show()
    inCart.set(value, (inCart.get(value) ?? 0) + count)
    total += price * count
    detach.value = 1
    write('count', sets())
    show()
    terms.textContent = `Added. ${sets()} ${sets() === 1 ? 'set' : 'sets'} in your cart, $${total}.`
    write('status', terms.textContent)
  }, { signal })

  soldOut.addEventListener('submit', (event) => {
    event.preventDefault()
    terms.textContent = `We will write to ${email.value.trim()} when the set with ${chosen().cups.toLowerCase()} is back.`
    write('status', terms.textContent)
  }, { signal })

  // The line under the button is the last of the box: once it is over the top of the window, the bar takes over.
  // The root has no foot, so a line still below the window counts as in it, and a jump past the box is seen too.
  const box = new IntersectionObserver((entries) => {
    bar.inert = entries.at(-1).isIntersecting
  }, { root: root.ownerDocument, rootMargin: '0px 0px 1000000px' })
  box.observe(terms)

  for (const add of adds) add.disabled = false
  show()

  return () => {
    controller.abort()
    box.disconnect()
    bar.inert = true
    if (dialog.open) dialog.close()
    pictures.value = large.value = first
    pictures()
    large()
    inCart.clear()
    total = 0
    write('count', 0)
    form.reset()
    soldOut.reset()
    show()
    detach()
    for (const add of adds) add.disabled = true
    terms.textContent = standing
    write('status', '')
  }
}
