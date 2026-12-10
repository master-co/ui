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
 * field takes the focus with it. The status says nothing then, since nothing was copied.
 */

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/**
 * @typedef {object} CopyOptions
 * @property {string} [label] What the status says once the value is on the clipboard, in the page's language. `Copied` by default.
 * @property {number} [duration] How long the status holds its words, in milliseconds. 2000 by default.
 */

/**
 * The text a button copies: its own value, or what the element it points at holds.
 * @param {HTMLButtonElement} button
 * @returns {{ text: string, target: HTMLElement | null }}
 */
function source(button) {
  const id = button.getAttribute('commandfor')
  const target = id ? button.ownerDocument.getElementById(id) : null
  if (button.hasAttribute('value')) return { text: button.value, target }
  if (!target) return { text: '', target }
  if (target.matches('input, textarea')) return { text: /** @type {HTMLInputElement} */ (target).value, target }
  const text = target.textContent ?? ''
  // A block keeps its lines and their indents; a value in a line of words is copied as it reads.
  const kept = getComputedStyle(target).whiteSpace.startsWith('pre') || target.matches('pre, pre *')
  return { text: kept ? text.replace(/\s+$/, '') : text.trim(), target }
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
  const duration = options.duration ?? 2000
  const next = root.nextElementSibling
  const status = next?.classList.contains('copy-status') ? /** @type {HTMLElement} */ (next) : null
  let timer = 0

  const copied = () => {
    if (!status) return
    clearTimeout(timer)
    status.textContent = label
    timer = window.setTimeout(() => { status.textContent = '' }, duration)
  }

  /** The clipboard is not there or refused: select the value, so the keys copy it. @param {HTMLElement | null} target */
  const select = (target) => {
    if (!target) return
    if (target.matches('input, textarea')) {
      const field = /** @type {HTMLInputElement} */ (target)
      field.focus()
      field.select()
    } else target.ownerDocument.getSelection()?.selectAllChildren(target)
  }

  root.addEventListener('click', () => {
    if (root.disabled || root.getAttribute('aria-disabled') === 'true') return
    const { text, target } = source(root)
    if (!text) return
    const clipboard = root.ownerDocument.defaultView?.navigator.clipboard
    if (!clipboard?.writeText) return select(target)
    clipboard.writeText(text).then(
      () => { if (!signal.aborted) copied() },
      () => { if (!signal.aborted) select(target) },
    )
  }, { signal })

  signal.addEventListener('abort', () => {
    clearTimeout(timer)
    if (status) status.textContent = ''
    if (attached.get(root) === controller) attached.delete(root)
  })
  return () => controller.abort()
}
