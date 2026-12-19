import { carousel } from '@master/ui/behaviors/carousel.js'
import { stepper } from '@master/ui/behaviors/stepper.js'

/**
 * One product's pictures beside the box that buys it. The pictures are a carousel with a strip of thumbnails:
 * it scrolls and snaps, and a thumbnail is a link to its picture, with no script. This module attaches the
 * carousel behavior, which drives the two buttons, marks the thumbnail of the picture in view and gives the
 * strip its arrow keys. The same pictures stand in a lightbox, a second carousel: it opens at the picture in
 * view and the first follows it. In the box it attaches the stepper, works the price out from the option and
 * the quantity, and answers "Add to cart" in words. Nothing leaves the page. Returns the function that stops
 * it and puts everything back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller

  const pictures = carousel(root.querySelector('[data-gallery]'))
  const first = pictures.value
  const dialog = root.querySelector('[data-gallery-large]')
  const large = carousel(dialog.querySelector('.carousel-view'))
  // A slide stands for the same `data-value` in both. The click is heard before `command` opens the dialog.
  root.querySelector('[data-gallery-open]').addEventListener('click', () => { large.value = pictures.value }, { signal })
  dialog.addEventListener('change', () => { pictures.value = large.value }, { signal })

  const form = root.querySelector('[data-gallery-buy]')
  const quantity = form.elements.quantity
  const detach = stepper(form.querySelector('.stepper'))
  const add = form.querySelector('[data-gallery-add]')
  const status = form.querySelector('[data-gallery-status]')
  const said = status.textContent
  const write = (name, value) => { form.querySelector(`[data-gallery-${name}]`).textContent = String(value) }

  const price = () => {
    const option = form.querySelector('[name="cups"]:checked')
    const each = Number(option.dataset.price)
    const was = Number(option.dataset.was)
    const count = quantity.checkValidity() ? Number(quantity.value) : 1
    write('price', each)
    write('was', was)
    write('off', was - each)
    write('saving', `Save ${Math.round((1 - each / was) * 100)}%`)
    write('total', each * count)
    return { option, each, count }
  }
  form.addEventListener('input', price, { signal })
  // A submit event means the quantity is a whole number the stock allows.
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const { option, each, count } = price()
    const cups = option.parentElement.textContent.trim().toLowerCase()
    status.textContent = `${count} × Stoneware carafe set with ${cups}, $${each * count}, added to your cart.`
  }, { signal })

  add.disabled = false
  price()

  return () => {
    controller.abort()
    if (dialog.open) dialog.close()
    pictures.value = large.value = first
    pictures()
    large()
    detach()
    form.reset()
    price()
    add.disabled = true
    status.textContent = said
  }
}
