/**
 * A shop's shelf, with no shop behind it. Every product is in the markup, as a server would send it. This module
 * does four small things: the view switch lays the same cards out as a grid or one to a row, where each shows
 * its description; a color shows that color's picture; "Add to cart" counts in the cart's badge and says so;
 * and "Notify me" on what is sold out is pressed and let go. Nothing leaves the page. Returns the function
 * that stops it and puts everything back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller

  const shelf = root.querySelector('[data-product-shelf]')
  const cart = root.querySelector('[data-product-cart]')
  const status = root.querySelector('[data-product-status]')
  const descriptions = [...shelf.querySelectorAll('.card-description')]
  const nameOf = (control) => control.closest('[data-product]').querySelector('.card-link').textContent
  const pictures = new Map([...shelf.querySelectorAll('[data-product] .card-media')].map((picture) => [picture, picture.getAttribute('src')]))
  /** A button says "Added" for a moment; the timers are kept to be stopped. */
  const timers = new Map()
  let count = 0

  // The cards are the same in both views. A column as wide as the shelf leaves one card to a row, and a card
  // that wide sets its picture beside its words.
  const columns = shelf.style.getPropertyValue('--auto-grid-min')
  const view = (name) => {
    const list = name === 'list'
    shelf.style.setProperty('--auto-grid-min', list ? '100%' : columns)
    for (const description of descriptions) description.hidden = !list
  }
  root.addEventListener('change', (event) => {
    const control = event.target
    if (control.name === 'products-view') view(control.value)
    // A color is a radio that knows its picture.
    if (control.dataset.picture) control.closest('[data-product]').querySelector('.card-media').src = control.dataset.picture
  }, { signal })

  shelf.addEventListener('click', (event) => {
    const add = event.target.closest('[data-product-add]')
    if (add) {
      count += 1
      cart.textContent = String(count)
      const color = add.closest('[data-product]').querySelector('.swatch-input:checked')
      status.textContent = `${nameOf(add)}${color ? ` in ${color.getAttribute('aria-label')}` : ''} added. ${count} ${count === 1 ? 'item' : 'items'} in your cart.`
      add.textContent = 'Added'
      clearTimeout(timers.get(add))
      timers.set(add, setTimeout(() => { add.textContent = 'Add to cart' }, 1600))
      return
    }
    const notify = event.target.closest('[data-product-notify]')
    if (notify) {
      const on = notify.getAttribute('aria-pressed') !== 'true'
      notify.setAttribute('aria-pressed', String(on))
      status.textContent = on ? `We will email you when ${nameOf(notify)} is back.` : `We will not email you about ${nameOf(notify)}.`
    }
  }, { signal })

  return () => {
    controller.abort()
    for (const [button, timer] of timers) {
      clearTimeout(timer)
      button.textContent = 'Add to cart'
    }
    for (const [picture, source] of pictures) picture.setAttribute('src', source)
    for (const radio of root.querySelectorAll('input[type="radio"]')) radio.checked = radio.defaultChecked
    for (const notify of shelf.querySelectorAll('[data-product-notify]')) notify.setAttribute('aria-pressed', 'false')
    view('grid')
    cart.textContent = '0'
    status.textContent = ''
  }
}
