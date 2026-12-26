import { mount as start } from '../answer-feedback/main.js'

/**
 * The same feedback in a workspace whose conversations may not leave it. Who gets what is written in the markup, which
 * has no choice of what goes with a report; the module is the one of the answer feedback.
 * Returns the function that stops it and puts the markup back.
 */
export function mount(root, options) {
  return start(root, options)
}
