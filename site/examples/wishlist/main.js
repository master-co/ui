import { copy } from '@master/ui/behaviors/copy.js'

/**
 * What a shopper has saved. Moving a thing to the cart and removing it both take it off the list at once and
 * leave its place with an Undo in it, until the next one goes. "Notify me" gives way to "Cancel", and the
 * card says that a notice is on its way. The link to share is in the page and a button copies it. Nothing is sent. Returns the function that stops it and puts everything back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const items = [...root.querySelectorAll('[data-wish-item]')]
  const groups = [...root.querySelectorAll('[data-wish-group]')]
  const count = root.querySelector('[data-wish-count]')
  const empty = root.querySelector('[data-wish-empty]')
  const status = root.querySelector('[data-wish-status]')
  const share = root.querySelector('[popovertarget]')
  const stop = copy(root.querySelector('.copy'))
  /** The last thing taken off the list, what stands in its place and the button that took it. */
  let gone = null

  function draw() {
    const left = items.filter((item) => !item.hidden).length
    count.textContent = left || ''
    for (const group of groups) group.hidden = !group.querySelector('ul > li:not([hidden])')
    // "Everything else" needs something before it. Out of sight, it still leads a screen reader to the list.
    root.querySelector('[data-wish-rest]').classList.toggle('sr-only', groups[0].hidden)
    empty.hidden = left > 0
    share.hidden = !left
    return left
  }

  const things = (left) => (left === 1 ? 'One thing' : `${left || 'Nothing'}${left ? ' things' : ''}`)

  function restore() {
    if (!gone) return
    const { item, place, button } = gone
    place.remove()
    item.hidden = false
    gone = null
    status.textContent = `Put back: ${item.dataset.wishItem}. ${things(draw())} saved.`
    button.focus()
  }

  function take(button, words) {
    // One place waits for an Undo at a time: the one before it closes.
    gone?.place.remove()
    const item = button.closest('[data-wish-item]')
    const place = item.parentElement.querySelector('[data-wish-gone]').content.firstElementChild.cloneNode(true)
    place.querySelector('[data-wish-said]').textContent = `${item.dataset.wishItem} ${words}`
    item.after(place)
    item.hidden = true
    gone = { item, place, button }
    const undo = place.querySelector('button')
    undo.addEventListener('click', restore, { signal })
    status.textContent = `${item.dataset.wishItem} ${words}. ${things(draw())} saved.`
    undo.focus()
  }

  /** Asks for a notice or takes it back. The button says what a press will do next, the card what is so now. */
  function notify(button, on) {
    const item = button.closest('[data-wish-item]')
    item.querySelector('[data-wish-notice]').hidden = !on
    button.textContent = on ? 'Cancel' : 'Notify me'
    button.setAttribute('aria-label', on ? `Cancel the notice for ${item.dataset.wishItem}` : `Notify me when ${item.dataset.wishItem} is back`)
  }

  root.addEventListener('click', (event) => {
    const button = event.target.closest('button')
    if (button?.matches('[data-wish-move]')) take(button, 'is in your cart')
    if (button?.matches('[data-wish-remove]')) take(button, 'removed')
    if (button?.matches('[data-wish-notify]')) {
      const { wishItem } = button.closest('[data-wish-item]').dataset
      const on = button.textContent === 'Notify me'
      notify(button, on)
      status.textContent = on ? `We write to you once, when ${wishItem} is back.` : `We will not write to you about ${wishItem}.`
    }
  }, { signal })

  return () => {
    controller.abort()
    stop()
    gone?.place.remove()
    for (const item of items) item.hidden = false
    for (const button of root.querySelectorAll('[data-wish-notify]')) notify(button, false)
    draw()
    status.textContent = ''
  }
}
