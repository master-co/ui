import { mount as start } from '../registration/main.js'

/**
 * The same registration at the moment the organizer answered that the last two day tickets are gone. The alert, the
 * empty stock and the waiting list are in the markup, as a server would send them; the module is the registration's.
 * Returns the function that stops it and puts the markup back.
 */
export function mount(root) {
  return start(root)
}
