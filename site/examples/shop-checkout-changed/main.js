import { mount as start } from '../shop-checkout/main.js'

/**
 * The same checkout at the moment the shop answered that one bowl is left. The alert and the smaller order are in the
 * markup, as a server would send them; the module is the checkout's, which answers the choices.
 * Returns the function that stops it and puts the markup back.
 */
export function mount(root) {
  return start(root)
}
