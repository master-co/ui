import { mount as start } from '../moderation/main.js'

/** The same queue, opened at a post that was removed and whose author asks for a second look. */
export function mount(root) {
  return start(root, { report: 'appeal' })
}
