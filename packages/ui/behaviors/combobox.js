/**
 * Combobox: a text field that opens a listbox of matches.
 *
 * Focus stays in the field, the element with `role="combobox"`. Typing sets `hidden` on the options that do
 * not match, opens the list and makes the first match the active option; the stylesheet shows the empty
 * state by itself. The active option has `aria-selected="true"` and is named by `aria-activedescendant` on
 * the field. Choosing an option, with Enter or the pointer, writes its text into the field, marks it
 * `aria-checked="true"` and closes the list. The list is a `popover="manual"`: this script opens and closes
 * it and keeps the field's `aria-expanded` in step. A disabled or read-only field neither opens the list nor
 * takes an option.
 *
 * The field dispatches `input` and `change` when an option is chosen, as it does for typing.
 *
 * The function it returns has a `value`: what the chosen option stands for, its `data-value` or its text,
 * and null while the field holds text that no option was chosen for. Set it to choose an option from
 * outside; that writes the option's text into the field and dispatches nothing.
 *
 * It also has a `query`: the text in the field, what the reader is looking for. It is not the value: it
 * changes with every key, and holds the chosen option's text once one is chosen. Set it to write the field
 * from outside; that filters the options as typing does and dispatches nothing.
 *
 * With `filter: false` the script hides nothing: the page, or a server, decides which options the list
 * holds, and writes them while the reader types. It reads `query` on the field's `input` to know what to
 * look for. Options that arrive while the list is open get an active option again.
 *
 * While the options are on their way the page says so with `aria-busy="true"` on the list, and takes it
 * away when they are written, or when they could not be loaded. A busy list has no active option of the
 * script's choosing: the options it still shows answered an older query, so Enter waits for the answer
 * instead of choosing one of them, or of reaching the form. An option the reader moved to with the arrows
 * stays theirs to choose. When the list is busy no longer, the first option becomes the active one.
 *
 * A `combobox-status` in the root, a `role="status"` that takes no room, is told what the open list shows
 * in place of options: the words of its `listbox-busy` line while it is busy, those of its
 * `listbox-empty` once it holds no option. It is told after a pause, so an answer that comes at once, and
 * each key of a reader still typing, say nothing.
 *
 * An option with `listbox-action` is an action of the list, such as Create or Retry, and not one of its
 * values. The keys land on it as on any option, and typing makes it the active one when nothing else
 * matches, but it is never filtered out, written into the field or checked: Enter clicks it, as the pointer
 * does, the page hears that `click`, and the list stays open.
 *
 * A list with `aria-multiselectable="true"` holds several values. The field is then an input group with
 * `input-group-wrap`, and each chosen option is a chip before the field. Choosing checks or unchecks an
 * option, empties the field and keeps the list open, so the next value is a few keys away. The field is the
 * one tab stop: Backspace in an empty field reaches the last chip, and the keys on a chip are those of the
 * tags field. Removing a chip unchecks its option. The `value` is then the list of chosen values, in the
 * order they were chosen. A chip this script writes carries a hidden input with the value when the chips
 * already carry one with a `name`, or when `name` is given; with `draw`, the page writes the chips itself.
 * With `filter: false` the options are the answer to one query: a chosen value keeps its chip while its option
 * is not among them, and an option that comes back for it is checked again.
 *
 * A form's reset puts back what was chosen when the behavior started.
 */
import { activate, afterReset, chipKeys, chipName, chipValue, chipsOf, enabled, filter, isAction, isOpen, label, options, step, valued, valueOf, write, writeChip } from './internal.js'

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/**
 * What an option writes into the field: its text, without the description under it and the hint at its end.
 * @param {Element} option
 */
function text(option) {
  const copy = /** @type {Element} */ (option.cloneNode(true))
  for (const extra of copy.querySelectorAll('.listbox-description, .listbox-end')) extra.remove()
  return label(copy)
}

/**
 * @typedef {object} ComboboxOptions
 * @property {boolean} [filter] Hide the options that do not hold what is typed. True by default; false when
 *   the page writes the matching options itself.
 * @property {string} [name] With several values: the name of the hidden input a new chip carries. The name
 *   the chips already carry by default.
 * @property {(text: string) => string} [removeLabel] With several values: the accessible name of a chip's
 *   remove button. `Remove <value>` by default.
 * @property {(values: string[]) => void} [draw] With several values: takes over writing the chips, called
 *   with the chosen values whenever they change.
 */

/**
 * @param {HTMLElement} root The element with the `combobox` class.
 * @param {ComboboxOptions} [options]
 * @returns {(() => void) & { value: string | string[] | null, query: string }} Removes everything the behavior
 *   added. Its `value` is what the chosen option stands for, or the list of them when the list is
 *   multiselectable; its `query` the text in the field.
 */
export function combobox(root, { filter: filtering = true, name, removeLabel = (text) => `Remove ${text}`, draw } = {}) {
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)

  const field = /** @type {HTMLInputElement | null} */ (root.querySelector('[role="combobox"]'))
  const list = /** @type {HTMLElement | null} */ (root.querySelector('[role="listbox"]'))
  const toggle = root.querySelector('.combobox-toggle')
  /** The options that stand for a value: every one but an action of the list. */
  const all = () => (list ? [...list.querySelectorAll('[role="option"]')].filter((option) => !isAction(option)) : [])
  const multiple = () => list?.getAttribute('aria-multiselectable') === 'true'
  const group = field?.closest('.input-group') ?? root
  const named = name ?? chipName(group)

  /**
   * The chosen values, in the order they were chosen: the chips' order when the script attaches, then each
   * value as it is chosen. A checked option it has not seen chosen comes last, in the order of the list.
   */
  let order = chipsOf(group).map(chipValue)
  const chosen = () => {
    const checked = all().filter((option) => option.getAttribute('aria-checked') === 'true').map(valueOf)
    // Options the page writes itself are one query's matches: a value none of them stands for is still chosen.
    const known = order.filter((value) => checked.includes(value) || (!filtering && !all().some((option) => valueOf(option) === value)))
    return [...known, ...checked.filter((value) => !known.includes(value))]
  }

  /** Write the chips for the chosen values: the ones that stay are kept, the rest written or removed. */
  const chips = (/** @type {string[]} */ next = chosen()) => {
    order = [...next]
    if (!multiple() || !field) return
    if (draw) return draw(next)
    const kept = new Map(chipsOf(group).map((chip) => [chipValue(chip), chip]))
    for (const [value, chip] of kept) if (!next.includes(value)) chip.remove()
    // From the field back, a chip moves only when it is not where it belongs already, as in the tags field: a
    // chip that stays is not taken out and put back, which would cost it focus and make a renderer's observer
    // hear it leave.
    /** @type {Element} */
    let after = field
    for (const value of [...next].reverse()) {
      const option = all().find((each) => valueOf(each) === value)
      const chip = kept.get(value) ?? writeChip(root.ownerDocument, { value, text: option ? text(option) : value, name: named, form: field.getAttribute('form'), removeLabel })
      if (chip.nextElementSibling !== after || !chip.isConnected) after.before(chip)
      after = chip
    }
  }

  const detach = valued(
    () => controller.abort(),
    () => {
      if (multiple()) return chosen()
      const checked = all().find((option) => option.getAttribute('aria-checked') === 'true')
      return checked ? valueOf(checked) : null
    },
    (next) => {
      if (!field || !list) return
      if (multiple()) {
        const values = [next ?? []].flat().filter((value) => value !== null && value !== undefined).map(String)
        for (const option of all()) option.setAttribute('aria-checked', String(values.includes(valueOf(option))))
        chips(filtering ? values.filter((value) => all().some((option) => valueOf(option) === value)) : [...new Set(values)])
        return
      }
      // A value is compared as text, so a number names the option whose data-value writes it.
      const given = next === null || next === undefined ? null : String(next)
      const option = given === null ? undefined : all().find((each) => valueOf(each) === given)
      for (const other of all()) other.setAttribute('aria-checked', String(other === option))
      const before = field.value
      if (option) field.value = text(option)
      else if (given === null) field.value = ''
      // The list is filtered by the text the field holds, as it is after typing or a choice: text written from
      // outside does not leave it filtered by a query the field no longer says.
      if (filtering && field.value !== before) filter(list, field.value)
    }
  )
  const handle = /** @type {typeof detach & { query: string }} */ (Object.defineProperty(detach, 'query', {
    enumerable: true,
    get: () => field?.value ?? '',
    set: (/** @type {string | null | undefined} */ next) => {
      const query = next ?? ''
      if (!field || !list) return
      // The text the field already holds is filtered too, so a first query a renderer drew is matched.
      if (field.value !== query) field.value = query
      if (filtering) filter(list, query)
      if (isOpen(list)) activate(field, list, options(list)[0])
    }
  }))
  if (!field || !list) return handle

  const active = () => list.querySelector('[role="option"][aria-selected="true"]')
  /** True while the field hears the `input` this script dispatches, which is not typing. */
  let choosing = false
  /** True once typing has asked for an active option, until the list closes. */
  let seeking = false
  /** True from an Enter that chose an option until the key is let go. */
  let entered = false
  /** True once the reader has moved the active option with the keys, until they type again or the list closes. */
  let moved = false

  /** The page says its options are on their way: the ones the list shows answered an older query. */
  const busy = () => list.getAttribute('aria-busy') === 'true'

  const status = root.querySelector('.combobox-status')
  /** What the status region was last told. */
  let said = ''
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let saying
  /**
   * Tell the status region what the open list shows in place of options, after a pause: that they are on
   * their way, or that there are none. The same words are not said twice in a row, and nothing is said of a
   * list that holds an option, whose name the active option already gives. An action is not such an option:
   * the line over it is still what the list says.
   */
  const say = () => {
    if (!status) return
    const line = !isOpen(list) || options(list).some((option) => !isAction(option)) ? null : list.querySelector(busy() ? '.listbox-busy' : '.listbox-empty')
    const words = line ? label(line) : ''
    if (words === said) return
    clearTimeout(saying)
    said = words
    if (!words) status.textContent = ''
    else saying = setTimeout(() => { status.textContent = words }, 400)
  }
  signal.addEventListener('abort', () => clearTimeout(saying))

  /** Keep `aria-expanded` in step with the popover. A closed list has no active option. */
  const sync = () => {
    field.setAttribute('aria-expanded', String(isOpen(list)))
    if (!isOpen(list)) {
      activate(field, list, null)
      seeking = false
      moved = false
    }
    say()
  }

  /** A disabled or read-only field takes no value: its list does not open and no option is chosen. */
  const locked = () => field.disabled || field.readOnly

  const open = () => {
    if (locked()) return
    if (!isOpen(list)) list.showPopover()
    sync()
  }

  const close = () => {
    if (isOpen(list)) list.hidePopover()
    sync()
  }

  const announce = () => {
    choosing = true
    field.dispatchEvent(new Event('input', { bubbles: true }))
    field.dispatchEvent(new Event('change', { bubbles: true }))
    choosing = false
  }

  /** @param {Element} option */
  const choose = (option) => {
    if (locked()) return
    if (multiple()) {
      const next = chosen().filter((value) => value !== valueOf(option))
      const checking = option.getAttribute('aria-checked') !== 'true'
      option.setAttribute('aria-checked', String(checking))
      chips(checking ? [...next, valueOf(option)] : next)
      // The field starts the next search; the list stays open on the option just chosen.
      write(field, '')
      if (filtering) filter(list, '')
      announce()
      return
    }
    write(field, text(option))
    for (const other of all()) other.setAttribute('aria-checked', String(other === option))
    close()
    announce()
  }

  /** Remove a chip's value: its option is unchecked. */
  const unchoose = (/** @type {HTMLElement} */ chip) => {
    const value = chipValue(chip)
    for (const option of all()) if (valueOf(option) === value) option.setAttribute('aria-checked', 'false')
    chips(chosen().filter((each) => each !== value))
    announce()
  }

  field.addEventListener('input', () => {
    if (choosing) return
    if (filtering) filter(list, field.value)
    // Typing over a chosen value takes its check away: the field no longer holds it. With several values the
    // field only searches, and the chips keep what is chosen.
    const checked = multiple() ? null : all().find((option) => option.getAttribute('aria-checked') === 'true')
    if (checked && text(checked) !== field.value) checked.setAttribute('aria-checked', 'false')
    open()
    seeking = true
    moved = false
    activate(field, list, busy() ? null : options(list)[0])
    say()
  }, { signal })

  // Options written after the typing that asked for them, by a framework or from a server, find the list
  // open with no active option, or with one that has left: the first of them becomes it. While the page
  // says the list is busy, what it shows is an older answer: the option typing made active is let go, and
  // the first of the new ones becomes it once the list is busy no longer.
  if (typeof MutationObserver === 'function') {
    const observer = new MutationObserver((records) => {
      if (!filtering && multiple()) {
        for (const option of all()) {
          const written = records.some((record) => [...record.addedNodes].some((node) => node.contains(option)))
          if (written && order.includes(valueOf(option))) option.setAttribute('aria-checked', 'true')
        }
      }
      if (filtering && seeking) filter(list, field.value)
      const current = active()
      if (busy()) {
        if (seeking && !moved && current) activate(field, list, null)
      } else if (seeking && isOpen(list) && !(current && enabled(current))) activate(field, list, options(list)[0])
      say()
    })
    observer.observe(list, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['aria-busy'] })
    signal.addEventListener('abort', () => observer.disconnect())
  }

  // A field the page locks while it saves a choice loses focus without a word of it: nothing else would close the list.
  if (typeof MutationObserver === 'function') {
    const observer = new MutationObserver(() => { if (locked()) close() })
    observer.observe(field, { attributes: true, attributeFilter: ['disabled', 'readonly'] })
    signal.addEventListener('abort', () => observer.disconnect())
  }

  field.addEventListener('keydown', (event) => {
    // While an input method composes, Enter and the arrows belong to it. Safari ends the composition before the
    // Enter that commits it, which then says only keyCode 229.
    if (event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey) return
    const expanded = isOpen(list)
    const current = active()
    switch (event.key) {
      // With Shift held the arrows are the field's own: they select its text.
      case 'ArrowDown':
      case 'ArrowUp':
        if (event.shiftKey) return
        event.preventDefault()
        open()
        // A list that stays closed, on a read-only field, has no active option.
        if (!isOpen(list)) return
        moved = true
        activate(field, list, step(options(list), current, event.key === 'ArrowDown' ? 1 : -1))
        break
      // With the list closed, and with Shift held, Home and End stay the field's own: they move the caret.
      case 'Home':
      case 'End':
        if (!expanded || event.shiftKey) return
        event.preventDefault()
        moved = true
        activate(field, list, event.key === 'Home' ? options(list)[0] : options(list).at(-1))
        break
      // Without an active option Enter is left alone, so it still submits a form, and an open list closes with
      // it: a list left open over a form that a script sent showed choices for a question already answered.
      // Enter held down chooses once: its repeats neither check and uncheck an option by turns nor, once the
      // list has closed, reach the form. In a busy list with no active option it waits: the answer to what
      // was typed is on its way, and neither an older option nor the form is what the reader meant.
      case 'Enter':
        if (event.repeat && entered) return event.preventDefault()
        if (expanded && busy() && !(current && enabled(current))) return event.preventDefault()
        if (expanded && (!current || !enabled(current))) return close()
        if (!expanded || !current) return
        event.preventDefault()
        // An action is clicked, as the pointer would: the page hears it, and nothing is chosen.
        if (isAction(current)) /** @type {HTMLElement} */ (current).click()
        else choose(current)
        entered = true
        break
      // Prevented while the list is open, so a dialog around the field stays open.
      case 'Escape':
        if (!expanded) return
        event.preventDefault()
        close()
        break
    }
  }, { signal })

  field.addEventListener('keyup', (event) => { if (event.key === 'Enter') entered = false }, { signal })

  field.addEventListener('click', open, { signal })

  // With several values, the chips before the field: the keys between them, and their remove buttons.
  const walk = chipKeys(field, unchoose)
  group.addEventListener('keydown', (event) => { if (multiple()) walk(/** @type {KeyboardEvent} */ (event)) }, { signal })
  group.addEventListener('click', (event) => {
    const chip = /** @type {Element} */ (event.target).closest('.chip-remove')?.closest('.chip')
    if (!chip || !multiple() || field.disabled || field.readOnly) return
    unchoose(/** @type {HTMLElement} */ (chip))
    field.focus()
  }, { signal })

  // The list closes when focus leaves the field for something outside the combobox.
  root.addEventListener('focusout', (event) => {
    if (!root.contains(/** @type {Node | null} */ (event.relatedTarget))) close()
  }, { signal })

  // Something else may close the popover: the field says what is true.
  list.addEventListener('toggle', sync, { signal })

  // The pointer works the list and the toggle while the caret stays in the field.
  list.addEventListener('mousedown', (event) => event.preventDefault(), { signal })
  toggle?.addEventListener('mousedown', (event) => event.preventDefault(), { signal })

  list.addEventListener('click', (event) => {
    const option = /** @type {Element} */ (event.target).closest('[role="option"]')
    if (option && enabled(option) && !isAction(option)) choose(option)
  }, { signal })

  toggle?.addEventListener('click', () => {
    if (isOpen(list)) close()
    else open()
    field.focus()
  }, { signal })

  // The form has put the field's first text back without an `input`: the checks, the chips and the filter follow.
  const initial = handle.value
  afterReset(field.form, signal, () => {
    if (multiple() || initial !== null) handle.value = initial
    else for (const option of all()) option.setAttribute('aria-checked', 'false')
    if (filtering) filter(list, field.value)
  })

  // The list closes with the script, which alone could close it, and shows again what the search hid: attached again
  // with `filter: false`, nothing would.
  signal.addEventListener('abort', () => {
    if (isOpen(list)) list.hidePopover()
    field.setAttribute('aria-expanded', 'false')
    activate(field, list, null)
    if (filtering) filter(list, '')
  })

  sync()
  return handle
}
