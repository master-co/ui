/**
 * Copy: hands a value to the clipboard from the button that names it, and says so.
 *
 * The button points at what it copies with `commandfor`, as a command button does (`command="--copy"`), so the
 * value stays text on the page that a reader can select: the text of the element it points at, or the value of a
 * field. A button with a `value` of its own copies that instead, for a value the page shows shortened.
 *
 * Once the clipboard has it, the script writes "Copied" into the `copy-status` right after the button, an
 * `<output>` that is announced and not seen, and empties it two seconds later; the stylesheet turns the copy icon
 * into a check while the status holds words. The clipboard is there only on a page served over HTTPS or from
 * localhost: where it is missing or refuses, the script selects the value for the keys to copy instead, and a
 * field takes the focus with it. Nothing was copied, so the status never says "Copied" then and the check never
 * shows. With `refused` it says the page's own words for that, such as which keys copy what is now selected, and
 * takes `role="alert"` for as long as it holds them: that is how the stylesheet, which draws the check from a
 * status that holds words, knows these are not the words of a copy. Without `refused` it says nothing.
 */

import { treeOf } from './internal.js'

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/**
 * @typedef {object} CopyOptions
 * @property {string} [label] What the status says once the value is on the clipboard, in the page's language. `Copied` by default.
 * @property {string} [refused] What the status says where the clipboard is missing or refuses, in the page's language, such as
 *   `Not copied. Press Ctrl+C to copy the selected value.` By then the value the button points at is selected. Nothing by default.
 * @property {number} [duration] How long the status holds its words, in milliseconds. 2000 by default.
 */

/**
 * The text a button copies: its own value, or what the element it points at holds.
 * @param {HTMLButtonElement} button
 * @returns {{ text: string, target: HTMLElement | null }}
 */
function source(button) {
  const id = button.getAttribute('commandfor')
  const target = id ? treeOf(button).getElementById(id) : null
  if (button.hasAttribute('value')) return { text: button.value, target }
  if (!target) return { text: '', target }
  if (target.matches('input, textarea')) return { text: /** @type {HTMLInputElement} */ (target).value, target }
  // A line the markup breaks, as in an address, is a line of the text: a vertical tab, which no page holds, stands for
  // it while the spaces are put right.
  const words = /** @type {HTMLElement} */ (target.cloneNode(true))
  for (const line of words.querySelectorAll('br')) line.replaceWith('\v')
  const text = words.textContent ?? ''
  // A block keeps its lines and their indents; a value in a line of words is copied as it reads, without the lines and
  // the indents of the markup it is written in.
  const kept = getComputedStyle(target).whiteSpace.startsWith('pre') || target.matches('pre, pre *')
  if (kept) return { text: text.replaceAll('\v', '\n').replace(/\s+$/, ''), target }
  return { text: text.replace(/[ \t\n\r\f]+/g, ' ').replace(/ ?\v ?/g, '\n').trim(), target }
}

/**
 * @param {HTMLButtonElement} root The button with the `copy` class.
 * @param {CopyOptions} [options]
 * @returns {() => void} Removes the listener and empties the status.
 */
export function copy(root, options = {}) {
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)
  const label = options.label ?? 'Copied'
  const refused = options.refused ?? ''
  const duration = options.duration ?? 2000
  const next = root.nextElementSibling
  const status = next?.classList.contains('copy-status') ? /** @type {HTMLElement} */ (next) : null
  let timer = 0

  /** The status is empty again, and an output again: nothing is said and the copy icon is back. */
  const quiet = () => {
    clearTimeout(timer)
    if (!status) return
    status.textContent = ''
    status.removeAttribute('role')
  }

  /**
   * The status holds words for a moment. Words that say the value was not copied are an alert, set before the
   * words, so the status is never a moment in which they read as a copy.
   * @param {string} words
   * @param {boolean} [alert]
   */
  const say = (words, alert = false) => {
    quiet()
    if (!status || !words) return
    if (alert) status.setAttribute('role', 'alert')
    status.textContent = words
    timer = window.setTimeout(quiet, duration)
  }

  /**
   * The clipboard is not there or refused: select the value, so the keys copy it, and say so in the page's words
   * where it gave any. A "Copied" still held from the press before is taken back either way.
   * @param {HTMLElement | null} target
   */
  const select = (target) => {
    if (target?.matches('input, textarea')) {
      const field = /** @type {HTMLInputElement} */ (target)
      field.focus()
      field.select()
    } else if (target) target.ownerDocument.getSelection()?.selectAllChildren(target)
    say(refused, true)
  }

  root.addEventListener('click', () => {
    if (root.disabled || root.getAttribute('aria-disabled') === 'true') return
    const { text, target } = source(root)
    if (!text) return
    const clipboard = root.ownerDocument.defaultView?.navigator.clipboard
    if (!clipboard?.writeText) return select(target)
    clipboard.writeText(text).then(
      () => { if (!signal.aborted) say(label) },
      () => { if (!signal.aborted) select(target) },
    )
  }, { signal })

  signal.addEventListener('abort', () => {
    quiet()
    if (attached.get(root) === controller) attached.delete(root)
  })
  return () => controller.abort()
}
