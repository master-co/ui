/**
 * Listbox: a list of options that stands in the page and holds focus itself.
 *
 * The stylesheet draws two states and this script moves them. The active option, the one the keys are on,
 * has `aria-selected="true"` and is named by `aria-activedescendant` on the listbox; focus never leaves
 * the listbox. A chosen option has `aria-checked="true"`: one of them, or any number of them when the
 * listbox has `aria-multiselectable="true"`. Disabled and hidden options are skipped.
 *
 * In a multiselectable list the keys also choose a run of options, as a file list does. The option chosen
 * last is the anchor: Shift with an arrow key moves and checks every option from the anchor to the new
 * active one, Shift with Space or a Shift-click checks the run up to the option, Control or Command with
 * Shift and Home or End checks up to the first or the last, and Control or Command with A checks every
 * option, or unchecks them all when they are all checked already.
 *
 * The listbox dispatches `input` and `change` each time what is chosen changes. The function the behavior
 * returns has a `value`: what the chosen option stands for, its `data-value` or its text, null when none is
 * chosen, and a list of them when the listbox is multiselectable. Set it to choose from outside; that
 * dispatches nothing.
 *
 * While its options are on their way the page says `aria-busy="true"` on the listbox. A busy list is given
 * no active option of the script's choosing when focus arrives, since what it shows answered an older
 * question; the keys still move through those options, and an option the reader moved to is theirs to
 * choose. When the list is busy no longer and holds focus, the chosen option becomes the active one, or the
 * first; so does one written later in place of an active option that has left.
 *
 * An option with `listbox-action` is an action of the list, such as Create or Retry, and not one of its
 * values: the keys land on it, but it is never checked. Enter and Space click it, as the pointer does, and
 * the page hears that `click`.
 *
 * A listbox that a text field controls, in a combobox or a command palette, is driven from that field by
 * the behavior of the same name; this one leaves it alone.
 */
import { activate, enabled, isAction, options, step, treeOf, typeahead, valued, valueOf } from './internal.js'

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/**
 * @param {HTMLElement} root The element with the `listbox` class and `role="listbox"`, focusable with `tabindex="0"`.
 * @returns {(() => void) & { value: string | string[] | null }} Removes everything the behavior added. Its
 *   `value` is what is chosen.
 */
export function listbox(root) {
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)
  /** The options that stand for a value: every one but an action of the list. */
  const all = () => [...root.querySelectorAll('[role="option"]')].filter((option) => !isAction(option))
  const multiple = () => root.getAttribute('aria-multiselectable') === 'true'
  const detach = valued(
    () => controller.abort(),
    () => {
      const chosen = all().filter((option) => option.getAttribute('aria-checked') === 'true').map(valueOf)
      return multiple() ? chosen : chosen[0] ?? null
    },
    (next) => {
      // A value is compared as text, so a number names the option whose data-value writes it; a list of one
      // choice checks the first option the value names, never two.
      const values = [next].flat().filter((value) => value !== null && value !== undefined).map(String)
      let found = false
      for (const option of all()) {
        const checked = values.includes(valueOf(option)) && (multiple() || !found)
        if (checked) found = true
        option.setAttribute('aria-checked', String(checked))
      }
    }
  )

  // A listbox that a field with role="combobox" controls belongs to that field's behavior.
  const fields = root.id ? [...treeOf(root).querySelectorAll('[role="combobox"][aria-controls]')] : []
  if (fields.some((field) => (field.getAttribute('aria-controls') ?? '').split(/\s+/).includes(root.id))) return detach

  const seek = typeahead()
  const active = () => root.querySelector('[role="option"][aria-selected="true"]')
  /** @type {Element | null} The option a run starts from: the one chosen last. */
  let anchor = null

  /**
   * Check every option from the anchor to an option, both included, and leave the others as they are.
   * Dispatches only when something was not checked before.
   * @param {Element} to
   */
  function run(to) {
    const items = options(root).filter((option) => !isAction(option))
    const from = anchor && items.includes(/** @type {HTMLElement} */ (anchor)) ? items.indexOf(/** @type {HTMLElement} */ (anchor)) : items.indexOf(/** @type {HTMLElement} */ (to))
    const end = items.indexOf(/** @type {HTMLElement} */ (to))
    if (end < 0) return
    let changed = false
    for (const option of items.slice(Math.min(from, end), Math.max(from, end) + 1)) {
      if (option.getAttribute('aria-checked') === 'true') continue
      option.setAttribute('aria-checked', 'true')
      changed = true
    }
    // An anchor that has left the list, or that a filter hides, starts no run: the next one starts from here.
    if (!anchor || !items.includes(/** @type {HTMLElement} */ (anchor))) anchor = to
    if (!changed) return
    root.dispatchEvent(new Event('input', { bubbles: true }))
    root.dispatchEvent(new Event('change', { bubbles: true }))
  }

  /** Check every option, or uncheck them all when every one is checked already. */
  function every() {
    const items = options(root).filter((option) => !isAction(option))
    const all = items.every((option) => option.getAttribute('aria-checked') === 'true')
    for (const option of items) option.setAttribute('aria-checked', String(!all))
    if (!items.length) return
    root.dispatchEvent(new Event('input', { bubbles: true }))
    root.dispatchEvent(new Event('change', { bubbles: true }))
  }

  /**
   * Choose an option. In a list of one choice it takes the check from the others; in a multiselectable list
   * it is checked or unchecked by itself.
   * @param {Element} option
   */
  function choose(option) {
    anchor = option
    if (multiple()) {
      option.setAttribute('aria-checked', String(option.getAttribute('aria-checked') !== 'true'))
    } else {
      if (option.getAttribute('aria-checked') === 'true') return
      for (const other of all()) other.setAttribute('aria-checked', String(other === option))
    }
    root.dispatchEvent(new Event('input', { bubbles: true }))
    root.dispatchEvent(new Event('change', { bubbles: true }))
  }

  // A press gives the list focus before it becomes a click. An option made active then is scrolled into view,
  // which may move the page under the pointer, and the click lands somewhere else: the press waits for it.
  // A press may end outside the list, dragged off it; the document hears where it ends, or the next focus
  // from the keyboard would be taken for one a press brought.
  let pressed = false
  // Only the main button's press becomes a click; the release of another may go to a menu and never be heard.
  root.addEventListener('pointerdown', (event) => { pressed = event.button === 0 }, { signal })
  root.addEventListener('click', () => { pressed = false }, { signal })
  root.addEventListener('contextmenu', () => { pressed = false }, { signal })
  for (const type of ['pointerup', 'pointercancel']) root.ownerDocument.addEventListener(type, () => { pressed = false }, { signal })

  /** The page says its options are on their way: the ones the list shows answered an older question. */
  const busy = () => root.getAttribute('aria-busy') === 'true'

  /** Give the list its active option: what is chosen, or the first option. A busy list waits for its answer. */
  const start = () => {
    const current = active()
    if ((current && enabled(current)) || busy()) return
    const items = options(root)
    activate(root, root, items.find((option) => option.getAttribute('aria-checked') === 'true') ?? items[0])
  }

  // Focus arrives on a list with no active option: the keys start from what is chosen, or from the first option.
  // An active option a renderer has since hidden or disabled is no place for the keys to start either.
  root.addEventListener('focus', () => { if (!pressed) start() }, { signal })

  // Options written while the list holds focus, by a framework or from a server, find it with no active
  // option, or with one that has left: it is given one again, once the list is busy no longer.
  if (typeof MutationObserver === 'function') {
    const observer = new MutationObserver(() => {
      if (treeOf(root).activeElement === root && !pressed) start()
    })
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-busy', 'hidden', 'aria-disabled'] })
    signal.addEventListener('abort', () => observer.disconnect())
  }

  root.addEventListener('keydown', (event) => {
    if (event.altKey) return
    const items = options(root)
    const current = active()
    const command = event.ctrlKey || event.metaKey
    if (multiple() && event.shiftKey) {
      /** @type {Element | undefined} */
      let to
      if (event.key === 'ArrowDown' && !command) to = step(items, current, 1, false)
      else if (event.key === 'ArrowUp' && !command) to = step(items, current, -1, false)
      else if (event.key === 'Home' && command) to = items[0]
      else if (event.key === 'End' && command) to = items.at(-1)
      else if (event.key === ' ' && !command) to = current && enabled(current) ? current : undefined
      if (to) {
        event.preventDefault()
        // A run that starts here starts from the option the keys were on.
        if (current && !(anchor && items.includes(/** @type {HTMLElement} */ (anchor)))) anchor = current
        activate(root, root, to)
        run(to)
        return
      }
    }
    if (multiple() && command && !event.shiftKey && event.key.toLowerCase() === 'a') {
      event.preventDefault()
      // Held down, it would check every option and uncheck them all by turns.
      if (!event.repeat) every()
      return
    }
    if (command) return
    let to
    switch (event.key) {
      case 'ArrowDown': to = step(items, current, 1, false); break
      case 'ArrowUp': to = step(items, current, -1, false); break
      case 'Home': to = items[0]; break
      case 'End': to = items.at(-1); break
      case 'Enter':
      case ' ':
        // Space on a list never scrolls the page, whether or not there is an option to choose.
        if (event.key === ' ') event.preventDefault()
        if (!current || !enabled(current)) return
        event.preventDefault()
        // A key held down chooses once: in a multiselectable list its repeats would check and uncheck by turns.
        // An action is clicked, as the pointer would: the page hears it, and nothing is chosen.
        if (event.repeat) return
        if (isAction(current)) /** @type {HTMLElement} */ (current).click()
        else choose(current)
        return
      default:
        to = seek(event, items, current)
        if (to) activate(root, root, to)
        return
    }
    event.preventDefault()
    if (to) activate(root, root, to)
  }, { signal })

  root.addEventListener('click', (event) => {
    const option = /** @type {Element} */ (event.target).closest('[role="option"]')
    if (!option || !root.contains(option) || !enabled(option)) return
    activate(root, root, option)
    if (isAction(option)) return
    if (multiple() && event.shiftKey) run(option)
    else choose(option)
  }, { signal })

  return detach
}
