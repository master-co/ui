import { mount as start } from '../subscription/main.js'

/**
 * The same subscription once a parcel is being packed. The day it plays on, the parcel that stands still and the
 * choice that is open are in its markup; the rules are the subscription's. Returns the function that stops it and
 * puts everything back.
 */
export function mount(root) {
  return start(root)
}
