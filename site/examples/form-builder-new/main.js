import { mount as start } from '../form-builder/main.js'

/**
 * The same builder with a form that nobody has seen: a title, no question yet and nothing published.
 * Returns the function that stops it and puts the form back.
 */
export function mount(root) {
  return start(root, { draft: { title: 'Which glaze next?', text: '', questions: [] } })
}
