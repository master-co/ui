/**
 * Suggest: the list a text field opens for the word at its caret: people after `@`, commands after `/`.
 *
 * It is the combobox's way of working, attached to a caret in a field of several lines. Focus stays in the
 * field, a `<textarea>` or a text `<input>` that says `aria-autocomplete="list"` and names its lists in
 * `aria-controls`. Each list is a `role="listbox"` with `popover="manual"` that says which sign opens it in
 * `data-trigger`. Typing that sign where a word starts (or, with `data-trigger-at="line"`, where a line
 * starts) opens its list; what is typed after it, up to the caret, is the query. The field then dispatches a
 * bubbling `suggest` CustomEvent with `detail.trigger` and `detail.query`, the script sets `hidden` on the
 * options that do not hold the query, and the first one left is the active option: `aria-selected="true"` on
 * the option, `aria-activedescendant` on the field. The field keeps the role it has: a textarea takes no
 * other, and a text box has no `aria-expanded`, so the list's being open is said by its active option and by
 * the status.
 *
 * Enter, Tab or a press on an option accepts it: the sign and the query are replaced by what the option
 * stands for, its `data-value` or its text, and a space. The text is written as typing writes it, so the
 * browser's own undo steps back through it and the field dispatches `input`. Before writing, the field
 * dispatches a bubbling, cancelable `accept` CustomEvent with `detail.trigger`, `detail.query`,
 * `detail.value`, `detail.option`, and `detail.start` and `detail.end`, the range the sign and the query
 * hold; a listener that calls `preventDefault()` keeps the text as it is and does what it likes with it.
 * Escape closes the list and leaves the text; the list stays closed until another sign is typed. A space,
 * a caret that leaves the word and a field that loses focus close it too.
 *
 * The script ships no data. With `filter: false` it hides nothing: the page, or a server, writes the options
 * that answer the `suggest` event. While they are on their way the page says `aria-busy="true"` on the list:
 * a busy list keeps no active option of the script's choosing, so Enter waits for the answer instead of
 * accepting an older one, and the first option becomes active once the list is busy no longer. A list with
 * nothing to show, no option and no `listbox-empty` line, is not opened at all.
 *
 * A `composer-status` in the root, a `role="status"` that takes no room, is told how many suggestions the
 * open list holds, or the words of its `listbox-empty`, after a pause, so each key of a reader still typing
 * says nothing. While an input method composes, nothing is read and no key is taken.
 */
import { activate, enabled, filter, isOpen, label, options, step, treeOf, valueOf } from './internal.js'

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/**
 * Write text over a part of a field as typing would, so undo steps back through it and whoever listens hears
 * the `input`. `insertText` is the one call that keeps the browser's undo history; where it is not there the
 * range is set and the event dispatched by hand.
 * @param {HTMLInputElement | HTMLTextAreaElement} field
 * @param {number} start
 * @param {number} end
 * @param {string} text
 */
function replace(field, start, end, text) {
  const next = field.value.slice(0, start) + text + field.value.slice(end)
  field.setSelectionRange(start, end)
  try {
    if (field.ownerDocument.execCommand?.('insertText', false, text) && field.value === next) return
  } catch { /* A document that refuses the command is written by hand. */ }
  field.setRangeText(text, start, end, 'end')
  field.setSelectionRange(start + text.length, start + text.length)
  const Input = typeof InputEvent === 'function' ? InputEvent : Event
  field.dispatchEvent(new Input('input', { bubbles: true, inputType: 'insertReplacementText', data: text }))
}

/**
 * @typedef {object} SuggestOptions
 * @property {boolean} [filter] Hide the options that do not hold the query. True by default; false when the
 *   page writes the matching options itself.
 * @property {(count: number) => string} [announce] What the status says of a list that holds options.
 *   `3 suggestions` by default.
 */

/**
 * @typedef {object} SuggestToken The sign and the query at the caret.
 * @property {HTMLElement} list The list the sign opens.
 * @property {string} trigger The sign.
 * @property {number} start Where the sign stands in the field's text.
 * @property {number} end Where the caret is.
 * @property {string} query What is typed between the two.
 */

/**
 * @param {HTMLElement} root What holds the field and the status: a `composer`, or the field itself.
 * @param {SuggestOptions} [options]
 * @returns {() => void} Removes everything the behavior added.
 */
export function suggest(root, { filter: filtering = true, announce = (count) => (count === 1 ? '1 suggestion' : `${count} suggestions`) } = {}) {
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)
  const detach = () => controller.abort()

  const marked = '[aria-autocomplete="list"]'
  const found = /** @type {HTMLTextAreaElement | HTMLInputElement | null} */ (root.matches(marked) ? root : root.querySelector(marked))
  if (!found) return detach
  const field = found
  const document = root.ownerDocument
  const status = root.querySelector('.composer-status')

  /** The lists the field names, each with the sign that opens it. They are asked for each time, so a renderer may replace them. */
  const lists = () => {
    const scope = treeOf(field)
    return /** @type {HTMLElement[]} */ ((field.getAttribute('aria-controls') ?? '').split(/\s+/).filter(Boolean)
      .map((id) => scope.getElementById(id)).filter((list) => list?.getAttribute('data-trigger')))
  }
  /** @param {EventTarget | null} target */
  const owner = (target) => lists().find((list) => list.contains(/** @type {Node | null} */ (target)))
  /** @param {Element} list */
  const busy = (list) => list.getAttribute('aria-busy') === 'true'
  /** @param {Element} list */
  const active = (list) => list.querySelector('[role="option"][aria-selected="true"]')
  /** Whether a list has something to show: an option, or its own line for an answer that holds none. */
  const showable = (/** @type {Element} */ list) => [...list.querySelectorAll('[role="option"]')].some((option) => !option.closest('[hidden]'))
    || (!busy(list) && Boolean(list.querySelector('.listbox-empty')))

  /** @type {SuggestToken | null} What the list is open for. */
  let token = null
  /** Where the sign of a list the reader closed with Escape stands: that word opens nothing again. */
  let dismissed = -1
  /** True once the reader has moved the active option with the keys, until the query changes. */
  let moved = false
  /** True from a query that changed until the list has been given its active option. */
  let fresh = false
  /** True from an Enter that accepted an option until the key is let go. */
  let entered = false

  /** The sign and the query at the caret, when the caret stands in a word that starts with a list's sign. */
  const read = () => {
    if (field.disabled || field.readOnly) return null
    const caret = field.selectionStart
    if (caret === null || caret !== field.selectionEnd) return null
    const text = field.value
    let start = caret
    while (start > 0 && !/\s/.test(text[start - 1])) start--
    for (const list of lists()) {
      const trigger = /** @type {string} */ (list.getAttribute('data-trigger'))
      if (!text.startsWith(trigger, start) || caret < start + trigger.length) continue
      if (list.getAttribute('data-trigger-at') === 'line' && start > 0 && text[start - 1] !== '\n') continue
      return { list, trigger, start, end: caret, query: text.slice(start + trigger.length, caret) }
    }
    return null
  }

  /** What the status region was last told. */
  let said = ''
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let saying
  /** Tell the status what the open list holds, after a pause; the same words are not said twice in a row. */
  const say = () => {
    if (!status) return
    const list = token?.list
    const count = list && isOpen(list) ? options(list).length : 0
    const empty = list && isOpen(list) ? list.querySelector('.listbox-empty') : null
    const words = count ? announce(count) : empty ? label(empty) : ''
    if (words === said) return
    clearTimeout(saying)
    said = words
    if (!words) status.textContent = ''
    else saying = setTimeout(() => { status.textContent = words }, 400)
  }
  signal.addEventListener('abort', () => clearTimeout(saying))

  /**
   * Options written after the typing that asked for them, by a framework or from a server, and a list that is
   * busy no longer: the list is filtered and opened again for what it holds now.
   */
  const observer = typeof MutationObserver === 'function'
    ? new MutationObserver(() => {
      if (!token) return
      if (filtering) filter(token.list, token.query)
      sync()
    })
    : null
  signal.addEventListener('abort', () => observer?.disconnect())
  /** @type {Element | null} */
  let watched = null
  const watch = (/** @type {Element | null} */ list) => {
    if (list === watched) return
    watched = list
    observer?.disconnect()
    if (list) observer?.observe(list, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['aria-busy'] })
  }

  /** Open the list the token names when it has something to show, close every other, and keep the active option true. */
  function sync() {
    const list = token?.list ?? null
    for (const other of lists()) {
      if (other === list) continue
      if (isOpen(other)) other.hidePopover()
      if (active(other)) activate(field, other, null)
    }
    watch(list)
    if (!list) {
      field.removeAttribute('aria-activedescendant')
      return say()
    }
    if (showable(list)) {
      // The field is the list's source, so a list that no stylesheet anchors stands against the field.
      if (!isOpen(list)) list.showPopover(/** @type {any} */ ({ source: field }))
    } else if (isOpen(list)) list.hidePopover()
    const current = active(list)
    if (!isOpen(list)) activate(field, list, null)
    // What a busy list still shows answered an older query: the option the script chose is let go.
    else if (busy(list)) { if (!moved && current) activate(field, list, null) }
    else if (fresh || !(current && enabled(current))) activate(field, list, options(list)[0])
    fresh = false
    say()
  }

  /** Read the caret again and bring the list in step with it. */
  const update = () => {
    let next = read()
    if (!next) dismissed = -1
    else if (next.start === dismissed) next = null
    const changed = Boolean(next) && (!token || next?.list !== token.list || next?.start !== token.start || next?.query !== token.query)
    token = next
    if (next && changed) {
      moved = false
      fresh = true
      if (filtering) filter(next.list, next.query)
      field.dispatchEvent(new CustomEvent('suggest', { bubbles: true, detail: { trigger: next.trigger, query: next.query } }))
    }
    sync()
  }

  const close = () => {
    token = null
    sync()
  }

  /** @param {Element} option */
  const accept = (option) => {
    if (!token) return
    const { trigger, query, start, end } = token
    const value = valueOf(option)
    close()
    const event = new CustomEvent('accept', { bubbles: true, cancelable: true, detail: { trigger, query, value, option, start, end } })
    if (field.dispatchEvent(event)) replace(field, start, end, `${value} `)
  }

  // While an input method composes, the text is not the reader's yet: it is read once the composition ends.
  field.addEventListener('input', (event) => { if (!(/** @type {InputEvent} */ (event).isComposing)) update() }, { signal })
  field.addEventListener('compositionend', update, { signal })

  // The caret may leave the word without a key that types: an arrow, a press, a selection.
  field.addEventListener('keyup', (event) => {
    const { key } = /** @type {KeyboardEvent} */ (event)
    if (key === 'Enter') entered = false
    if (token && ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'].includes(key)) update()
  }, { signal })
  field.addEventListener('click', () => { if (token) update() }, { signal })
  document.addEventListener('selectionchange', () => { if (token && treeOf(field).activeElement === field) update() }, { signal })

  // The keys are taken before a listener of the page's on the field hears them, so Enter means one thing:
  // a page that sends on Enter leaves a key whose default was prevented.
  field.addEventListener('keydown', (pressed) => {
    const event = /** @type {KeyboardEvent} */ (pressed)
    // While an input method composes, Enter and the arrows belong to it. Safari ends the composition before the
    // Enter that commits it, which then says only keyCode 229.
    if (event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey) return
    // Enter held down accepts once: its repeats do not reach the page, which would send the message.
    if (event.key === 'Enter' && event.repeat && entered) return event.preventDefault()
    const list = token?.list
    if (!token || !list || !isOpen(list)) return
    const current = active(list)
    switch (event.key) {
      // With Shift held the arrows are the field's own: they select its text.
      case 'ArrowDown':
      case 'ArrowUp':
        if (event.shiftKey) return
        event.preventDefault()
        moved = true
        activate(field, list, step(options(list), current, event.key === 'ArrowDown' ? 1 : -1))
        break
      // With no active option the key is the field's: Enter adds a line or sends, Tab moves on. In a busy list
      // Enter waits, since the answer to what was typed is on its way.
      case 'Enter':
      case 'Tab':
        if (event.shiftKey) return
        if (current && enabled(current)) {
          event.preventDefault()
          entered = event.key === 'Enter'
          accept(current)
        } else if (event.key === 'Enter' && busy(list)) event.preventDefault()
        break
      // Prevented while the list is open, so a dialog around the field stays open. The text is left as it is.
      case 'Escape':
        event.preventDefault()
        dismissed = token.start
        close()
        break
    }
  }, { capture: true, signal })

  field.addEventListener('blur', () => {
    dismissed = -1
    close()
  }, { signal })

  // A form that sends or resets empties the field without an `input`.
  for (const type of ['submit', 'reset']) field.form?.addEventListener(type, () => setTimeout(() => { if (!signal.aborted) update() }), { signal })

  // The pointer works the list while the caret, and a phone's keyboard, stay with the field.
  // The document hears a press inside a shadow root as one on its host: the path says where it was.
  const pressed = (/** @type {Event} */ event) => event.composedPath()[0] ?? event.target
  document.addEventListener('mousedown', (event) => { if (owner(pressed(event))) event.preventDefault() }, { signal })
  document.addEventListener('click', (event) => {
    const list = owner(pressed(event))
    const option = list && /** @type {Element} */ (pressed(event)).closest('[role="option"]')
    if (option && enabled(option) && token?.list === list) accept(option)
  }, { signal })

  signal.addEventListener('abort', () => {
    for (const list of lists()) {
      if (isOpen(list)) list.hidePopover()
      activate(field, list, null)
    }
  })

  return detach
}
