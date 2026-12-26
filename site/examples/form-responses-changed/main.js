import { mount as start } from '../form-responses/main.js'

/**
 * The same answers, opened at the question that was changed after people had answered it.
 * Returns the function that stops it and puts everything back.
 */
export function mount(root) {
  return start(root, { place: { by: 'question', question: 'clay', person: 'ren-ito' } })
}
