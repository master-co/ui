import { mount as start } from '../locations/main.js'

/**
 * The same places as a list, at twenty past midnight on 1 January 2027 in Taiwan. The hours are in the markup, and the
 * module is the one of the large block. Returns the function that stops it and puts the markup back.
 */
export function mount(root) {
  return start(root, { now: () => new Date('2027-01-01T00:20+08:00') })
}
