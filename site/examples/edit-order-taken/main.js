import { mount as start } from '../edit-order/main.js'

/**
 * The same order just after somebody else bought the last set with four cups. What the server answered is in its
 * markup, the size that is gone and the sum without it; the rules are the edit order's. Returns the function that
 * stops it and puts everything back.
 */
export function mount(root) {
  return start(root)
}
