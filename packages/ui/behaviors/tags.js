/**
 * Tags: a field that turns what is typed into values, each shown as a chip.
 *
 * The root is an input group with `input-group-wrap` and the `tags` class. It holds the chips, then one text
 * field, the element with `input-group-field`. Enter, and a delimiter (a comma by default), turn what the
 * field holds into a value: a chip is written before the field and the field is emptied. Pasted text with
 * delimiters, line breaks or tabs in it becomes as many values, joined with the text at the caret. A value
 * that is empty, already there, past `max` or refused by `validate` is not added: the field keeps the text
 * and says `aria-invalid="true"` until it changes. A delimiter from a keyboard on the screen, which names no
 * key, is heard as the text it writes.
 *
 * The field is the one tab stop. Backspace in an empty field, and the arrow key that points back, move focus
 * to the last chip's remove button; on a chip the arrows walk the chips, Backspace and Delete remove the
 * value and Escape returns to the field. A remove button removes its value on a click.
 *
 * A chip stands for its `data-value`, or for its text. A chip this script writes carries a hidden input with
 * the value when the chips already carry one with a `name`, or when `name` is given, so a form submits every
 * value; a form's reset puts back the values the field started with.
 *
 * The root dispatches `input` and `change` each time a value is added or removed. The function it returns
 * has a `value`: the values in order. Set it to replace them; that dispatches nothing.
 *
 * Chips may be written by something else, such as a framework that renders them from its own list. Give
 * `draw`, and the script writes no chip: it calls `draw` with the values to show, and its `value` is the
 * values it last drew, whether or not they are written yet.
 */
import { afterReset, chipKeys, chipName, chipValue, chipsOf, valued, write, writeChip } from './internal.js'

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/**
 * @typedef {object} TagsOptions
 * @property {string[]} [delimiters] Keys that add the value as Enter does. `[',']` by default; `[]` leaves
 *   only Enter. Pasted text is split by those that are one character, by line breaks and by tabs.
 * @property {number} [max] How many values the field holds at most.
 * @property {(value: string) => boolean} [validate] Says whether a value may be added.
 * @property {string} [name] The name of the hidden input a new chip carries. The name the chips already
 *   carry by default; without either, a chip carries none.
 * @property {(text: string) => string} [removeLabel] The accessible name of a chip's remove button.
 *   `Remove <value>` by default.
 * @property {(values: string[]) => void} [draw] Takes over writing the chips: called with every value to
 *   show, in order, whenever they change.
 */

/**
 * @param {HTMLElement} root The input group with the `tags` class.
 * @param {TagsOptions} [options]
 * @returns {(() => void) & { value: string[] }} Removes everything the behavior added. Its `value` is the
 *   values, in order.
 */
export function tags(root, { delimiters = [','], max = Infinity, validate, name, removeLabel = (text) => `Remove ${text}`, draw } = {}) {
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)

  const field = /** @type {HTMLInputElement | null} */ (root.querySelector('.input-group-field'))
  /** The values a renderer was last asked to draw: it may write them after this script has answered. */
  let drawn = chipsOf(root).map(chipValue)
  const values = () => (draw ? [...drawn] : chipsOf(root).map(chipValue))
  const document = root.ownerDocument
  const named = name ?? chipName(root)

  /** Write the chips for a list of values: the ones that stay are kept, the rest written or removed. */
  const show = (/** @type {string[]} */ next) => {
    if (draw) {
      drawn = [...next]
      return draw(next)
    }
    const kept = new Map(chipsOf(root).map((chip) => [chipValue(chip), chip]))
    for (const [value, chip] of kept) if (!next.includes(value)) chip.remove()
    if (!field) {
      for (const value of next) root.append(kept.get(value) ?? writeChip(document, { value, name: named, removeLabel }))
      return
    }
    // From the field back, a chip moves only when it is not where it belongs already: a chip that stays is
    // not taken out and put back, which would cost it focus and make a renderer's observer hear it leave.
    /** @type {Element} */
    let after = field
    for (const value of [...next].reverse()) {
      const chip = kept.get(value) ?? writeChip(document, { value, name: named, form: field.getAttribute('form'), removeLabel })
      if (chip.nextElementSibling !== after || !chip.isConnected) after.before(chip)
      after = chip
    }
  }

  const detach = valued(
    () => controller.abort(),
    values,
    (next) => {
      const list = [...new Set((next ?? []).map(String))]
      if (list.join('\n') === values().join('\n')) return
      show(list)
    }
  )
  if (!field) return detach

  const initial = values()
  const announce = () => {
    root.dispatchEvent(new Event('input', { bubbles: true }))
    root.dispatchEvent(new Event('change', { bubbles: true }))
  }
  const refuse = () => field.setAttribute('aria-invalid', 'true')

  /**
   * Add what was typed, split into values. Returns the ones that were refused.
   * @param {string[]} entries
   */
  const add = (entries) => {
    const current = values()
    /** @type {string[]} */
    const added = []
    /** @type {string[]} */
    const refused = []
    for (const entry of entries.map((each) => each.trim()).filter(Boolean)) {
      if (current.includes(entry) || added.includes(entry) || current.length + added.length >= max || (validate && !validate(entry))) {
        refused.push(entry)
        continue
      }
      added.push(entry)
    }
    if (added.length) {
      show([...current, ...added])
      announce()
    }
    return refused
  }

  /** The delimiters that are text. One that names a key, such as Tab, stands in no text that could be split by it. */
  const written = delimiters.filter((each) => [...each].length === 1)
  const splitter = new RegExp(`[\\n\\r\\t${written.map((each) => each.replace(/[\\\]^-]/g, '\\$&')).join('')}]`, 'u')
  /** True while the field holds several values that were refused together: Enter then tries each of them again. */
  let several = false
  /** Turn a text with delimiters in it into values. What follows the last one is still being typed: it stays in the field. */
  const split = (/** @type {string} */ text) => {
    const parts = text.split(splitter)
    const rest = (parts.pop() ?? '').trimStart()
    const refused = add(parts)
    // A refused value stays too, before the rest, so nothing that was pasted is lost.
    write(field, [...refused, ...(rest ? [rest] : [])].join(`${written.find((each) => each.trim()) ?? '\t'} `))
    several = refused.length > 0 && splitter.test(field.value)
    if (refused.length) refuse()
    // Refused before, and taken now that there is room: what is left in the field is not what was wrong.
    else field.removeAttribute('aria-invalid')
  }

  /** Turn the field's text into values: emptied when all of it was taken, kept and invalid when not. */
  const commit = () => {
    if (!field.value.trim()) {
      write(field, '')
      return
    }
    if (several && splitter.test(field.value)) return split(`${field.value}\n`)
    if (add([field.value]).length) return refuse()
    write(field, '')
    field.removeAttribute('aria-invalid')
  }

  /** @param {HTMLElement} chip */
  const remove = (chip) => {
    show(values().filter((value) => value !== chipValue(chip)))
    announce()
  }

  const walk = chipKeys(field, remove)
  /** True from an Enter that turned the text into values until the key is let go. */
  let entered = false
  root.addEventListener('keydown', (event) => {
    // Safari sends the Enter that ends a composition after it has ended, with isComposing false and keyCode 229.
    const composing = event.isComposing || event.keyCode === 229
    if (event.target === field && !composing && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (event.key === 'Enter' || (delimiters.includes(event.key) && !(event.key === 'Tab' && event.shiftKey))) {
        // Enter held down adds once: its repeats find the field empty, and must not submit the form for it.
        if (event.key === 'Enter' && event.repeat && entered) return event.preventDefault()
        // Enter in an empty field is left alone, so it still submits the form; so is Tab, which leaves the field.
        if ((event.key === 'Enter' || event.key === 'Tab') && !field.value.trim()) return
        event.preventDefault()
        if (!field.readOnly) commit()
        if (event.key === 'Enter') entered = true
        return
      }
    }
    walk(event)
  }, { signal })
  field.addEventListener('keyup', (event) => { if (event.key === 'Enter') entered = false }, { signal })

  field.addEventListener('input', (event) => {
    field.removeAttribute('aria-invalid')
    // A keyboard on a screen sends a keydown that names no key: its delimiter arrives as text.
    const { data, inputType, isComposing } = /** @type {InputEvent} */ (event)
    if (inputType === 'insertText' && !isComposing && data && written.includes(data) && !field.readOnly) split(field.value)
  }, { signal })

  field.addEventListener('paste', (event) => {
    const text = event.clipboardData?.getData('text') ?? ''
    if (!splitter.test(text) || field.readOnly) return
    event.preventDefault()
    // The paste lands at the caret, in place of what is selected, and joins the text on either side of it,
    // as it would in any field: "dev" and a pasted "ops, infra" are "devops" and "infra".
    const start = field.selectionStart ?? field.value.length
    const end = field.selectionEnd ?? start
    split(field.value.slice(0, start) + text + field.value.slice(end))
  }, { signal })

  root.addEventListener('click', (event) => {
    const button = /** @type {Element} */ (event.target).closest('.chip-remove')
    const chip = button?.closest('.chip')
    if (!chip || !root.contains(chip) || field.disabled || field.readOnly) return
    remove(/** @type {HTMLElement} */ (chip))
    field.focus()
  }, { signal })

  // A press on the well itself, around the chips, puts the caret in the field.
  root.addEventListener('mousedown', (event) => {
    if (event.target !== root || field.disabled) return
    event.preventDefault()
    field.focus()
  }, { signal })

  afterReset(field.form, signal, () => {
    show(initial)
    field.removeAttribute('aria-invalid')
  })

  return detach
}
