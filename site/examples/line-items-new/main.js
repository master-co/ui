import { mount as start } from '../line-items/main.js'

/**
 * The same lines at the start of a quote: one that is empty, and what earlier quotes were made of. The lines, their
 * sums and the suggestions are the module of the line items, which this one starts on its own markup.
 * Returns the function that stops it and puts the lines back.
 */
export function mount(root) {
  return start(root)
}
