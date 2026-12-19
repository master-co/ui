import { mount as start } from '../status/main.js'

/**
 * The same page while an incident is open. Nothing about an incident needs a script of its own: the line at
 * the top, the incident with its updates and each system's state are markup the server sends. This module is
 * the status page's, which puts the times in the reader's zone and answers the subscription form.
 * Returns the function that stops it and puts the markup back.
 */
export function mount(root) {
  return start(root)
}
