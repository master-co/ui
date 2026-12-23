/**
 * Command palette: a dialog that is one search field over a listbox of commands.
 *
 * The dialog is native: a button with `command="show-modal"` opens it, and the browser supplies the scrim,
 * the focus trap and Esc. This script adds what a palette has beyond a dialog. Typing in the
 * `command-input` sets `hidden` on the options that do not match and makes the first match the active one;
 * the stylesheet hides a group with nothing left in it and shows the empty state. The arrow keys move the
 * active option, `aria-selected="true"` on the option and `aria-activedescendant` on the field. Enter
 * clicks the active option, so a link navigates and a listener on the option runs, and a click on an option,
 * from Enter or the pointer, closes the palette. A shortcut, Command or Control with K, opens the palette
 * from anywhere and closes it again.
 *
 * With `filter: false` the script hides nothing: the page, or a server, decides which options the list
 * holds, and writes them, or hides those that do not match, while the reader types. Whenever the options change, the first of them becomes the
 * active one unless one still is.
 *
 * While the options are on their way the page says so with `aria-busy="true"` on the list, and takes it
 * away when they are written, or when they could not be loaded. A busy list has no active option of the
 * script's choosing: the options it still shows answered an older query, so Enter waits for the answer
 * instead of running one of them. An option the reader moved to with the arrows stays theirs to run. When
 * the list is busy no longer, the first option becomes the active one.
 *
 * A `command-status` in the dialog, a `role="status"` that takes no room, is told what the list shows in
 * place of options: the words of its `listbox-busy` line while it is busy, those of its `listbox-empty`
 * once it holds no option. It is told after a pause, so an answer that comes at once, and each key of a
 * reader still typing, say nothing.
 *
 * A phone's keyboard takes the foot of the viewport, and on most phones no CSS unit says so. While the
 * palette is open the script writes the height of the visual viewport to `--command-viewport-height` on the
 * dialog, each time it changes, and the stylesheet ends the palette above the keys. It takes the property
 * away when the palette closes.
 *
 * An option with `listbox-action` is never filtered out: a row such as "Search the documentation for…"
 * stays under whatever matches, and under the line that says nothing does. It is a command as the others
 * are: running it closes the palette.
 */
import { activate, enabled, filter, isAction, label, options, step } from './internal.js'

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/**
 * @param {HTMLDialogElement} root The dialog with the `command` class.
 * @param {{ shortcut?: string | false, filter?: boolean }} [options] `shortcut`: the key that, with Command or
 *   Control, opens and closes the palette. `'k'` by default; `false` for none. `filter`: hide the options that
 *   do not hold what is typed. True by default; false when the page writes the matching options itself.
 * @returns {() => void} Removes everything the behavior added.
 */
export function command(root, { shortcut = 'k', filter: filtering = true } = {}) {
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)
  const detach = () => controller.abort()

  const field = /** @type {HTMLInputElement | null} */ (root.querySelector('.command-input'))
  const list = root.querySelector('.command-list')
  if (!field || !list) return detach

  const active = () => /** @type {HTMLElement | null} */ (list.querySelector('[role="option"][aria-selected="true"]'))

  // An option the markup already marks active is announced from the start, not after the first key.
  if (active() && enabled(/** @type {Element} */ (active()))) activate(field, list, /** @type {HTMLElement} */ (active()))

  /** The page says its options are on their way: the ones the list shows answered an older query. */
  const busy = () => list.getAttribute('aria-busy') === 'true'
  /** True once the reader has moved the active option with the keys, until they type again. */
  let moved = false

  const status = root.querySelector('.command-status')
  /** What the status region was last told. */
  let said = ''
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let saying
  /**
   * Tell the status region what the open palette shows in place of options, after a pause: that they are on
   * their way, or that there are none. The same words are not said twice in a row, and nothing is said of a
   * list that holds a match, whose name the active option already gives.
   */
  const say = () => {
    if (!status) return
    const line = !root.open || options(list).some((option) => !isAction(option)) ? null : list.querySelector(busy() ? '.listbox-busy' : '.listbox-empty')
    const words = line ? label(line) : ''
    if (words === said) return
    clearTimeout(saying)
    said = words
    if (!words) status.textContent = ''
    else saying = setTimeout(() => { status.textContent = words }, 400)
  }
  signal.addEventListener('abort', () => clearTimeout(saying))

  field.addEventListener('input', () => {
    if (filtering) filter(list, field.value)
    moved = false
    activate(field, list, busy() ? null : options(list)[0])
    say()
  }, { signal })

  // Options written later, by a framework or from a server, leave the palette without an active option, or
  // with one that has left: the first of them becomes it. While the page says the list is busy, what it
  // shows is an older answer: an active option the reader did not move to is let go, and the first of the
  // new ones becomes it once the list is busy no longer.
  if (typeof MutationObserver === 'function') {
    const observer = new MutationObserver(() => {
      if (filtering) filter(list, field.value)
      const current = active()
      if (busy()) {
        if (!moved && current) activate(field, list, null)
      } else if (!current || !options(list).includes(current)) activate(field, list, options(list)[0])
      say()
    })
    // A page that decides which options are held may keep them all and hide those that are not. The script's own
    // filter hides options too, and is not to answer itself.
    observer.observe(list, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['aria-busy', 'aria-disabled', ...(filtering ? [] : ['hidden'])] })
    signal.addEventListener('abort', () => observer.disconnect())
  }

  // What is left of the viewport over a keyboard is something only the visual viewport's event knows: the
  // stylesheet takes it as a custom property and does the fitting. Pinched closer, the palette keeps the
  // height it has at rest.
  const view = root.ownerDocument.defaultView?.visualViewport
  const fit = () => {
    if (view && root.open) root.style.setProperty('--command-viewport-height', `${Math.floor(view.height * view.scale)}px`)
    else root.style.removeProperty('--command-viewport-height')
  }
  view?.addEventListener('resize', fit, { signal })
  signal.addEventListener('abort', () => root.style.removeProperty('--command-viewport-height'))

  // The palette says what it shows when it opens, and nothing once it has closed. Where a dialog says no
  // toggle, the focus its field takes as it opens says it is open.
  for (const type of ['toggle', 'close', 'focusin']) root.addEventListener(type, () => { say(); fit() }, { signal })

  field.addEventListener('keydown', (event) => {
    // While an input method composes, Enter and the arrows belong to it. Safari ends the composition before the
    // Enter that commits it, which then says only keyCode 229.
    if (event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey) return
    const items = options(list)
    const current = active()
    let to
    switch (event.key) {
      case 'ArrowDown': to = step(items, current, 1); break
      case 'ArrowUp': to = step(items, current, -1); break
      // With Shift held, Home and End stay the field's own: they select its text.
      case 'Home': if (event.shiftKey) return; to = items[0]; break
      case 'End': if (event.shiftKey) return; to = items.at(-1); break
      // In a busy list with no active option Enter waits: the answer to what was typed is on its way, and
      // neither an older command nor a form around the palette is what the reader meant.
      case 'Enter':
        // The Enter that opened the palette goes on repeating while it is held, with focus in the field by then:
        // a repeat runs nothing, or a long press of the key would run the first command.
        if (event.repeat) {
          event.preventDefault()
          return
        }
        if (!current || !items.includes(current)) {
          if (busy()) event.preventDefault()
          return
        }
        event.preventDefault()
        current.click()
        return
      default: return
    }
    event.preventDefault()
    moved = true
    activate(field, list, to)
  }, { signal })

  // A command has run once its option is clicked, by Enter or by the pointer: the palette closes.
  list.addEventListener('click', (event) => {
    const option = /** @type {Element} */ (event.target).closest('[role="option"]')
    if (option && enabled(option)) root.close()
  }, { signal })

  if (shortcut) {
    /** @param {KeyboardEvent} event */
    const toggle = (event) => {
      if (event.defaultPrevented || event.isComposing || !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return
      // A layout that writes another script, Cyrillic or Greek, names the key in it: the key that stands where
      // the letter does is the shortcut there.
      const key = event.key?.toLowerCase() ?? ''
      const latin = /^[a-z]$/i.test(shortcut)
      if (key !== shortcut.toLowerCase() && !(latin && /[^\x00-\x7f]/.test(key) && event.code === `Key${shortcut.toUpperCase()}`)) return
      event.preventDefault()
      // A shortcut held down repeats: it opened the palette once, and must not close and open it again and again.
      if (event.repeat) return
      if (root.open) root.close()
      else root.showModal()
    }
    // An open palette gets the shortcut from its field before it reaches other
    // palettes listening on the document. The one that handles it consumes it.
    root.addEventListener('keydown', toggle, { signal })
    root.ownerDocument.addEventListener('keydown', toggle, { signal })
  }

  // The palette opens with an active option, so Enter has something to run, unless its options are still on
  // their way.
  if (filtering && field.value) filter(list, field.value)
  const marked = active()
  if (!busy() && (!marked || !options(list).includes(marked))) activate(field, list, options(list)[0])
  say()
  fit()
  return detach
}
