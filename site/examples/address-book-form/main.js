import { addressForm } from '../address-book/form.js'

/**
 * The form of an address on a page of its own. `save` receives the address and rejects when it was not kept. Returns
 * the function that stops the example and puts everything back as it arrived.
 */
export function mount(root, { save = async (address) => { void address } } = {}) {
  const controller = new AbortController()
  const arrived = root.innerHTML
  const form = root.querySelector('[data-address-form]')
  const status = root.querySelector('[data-form-status]')
  const { read, stop } = addressForm(form)

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    try {
      await save(read())
      if (!controller.signal.aborted) status.textContent = 'Saved. The next bill goes here.'
    } catch {
      if (!controller.signal.aborted) status.textContent = 'Not saved. Everything you wrote is still here; try again in a moment.'
    }
  }, { signal: controller.signal })

  return () => {
    controller.abort()
    stop()
    root.innerHTML = arrived
  }
}
