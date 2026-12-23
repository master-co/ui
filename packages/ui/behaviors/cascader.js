/**
 * Cascader: a choice made through levels, in the columns of one panel.
 *
 * The root, the element with the `cascader` class, holds the field, a button with `cascader-field` that opens
 * the panel with `popovertarget`, and the panel, a popover with `cascader-panel`. In the panel each level is a
 * column: a listbox with `cascader-column`, which this script attaches the `listbox` behavior to, so the arrow
 * keys, Home, End and typing move through a level as through any list. An option with children names their
 * column with `aria-controls`; an option without it is a choice. A column is written after the column of the
 * option that opens it, and every column but the first starts `hidden`.
 *
 * Choosing an option with children, with a press, Enter, Space or the arrow that points into the next column,
 * checks it, shows its column and gives that column focus. The arrow that points back, or the `cascader-back`
 * button, unchecks it again and returns to its own column. Choosing an option without children is the choice:
 * the panel closes, focus returns to the field, and the field shows the path, the words of each level joined
 * by the separator, in a `cascader-lead`, a `cascader-separator` and a `cascader-leaf` written into
 * `cascader-value`. A parent that may
 * be chosen itself has a row for it in its own column, an option with the parent's `data-value`: the path then
 * ends at the parent.
 *
 * The value is the `data-value` of the chosen option, or its text: one id, since the path is what the tree says
 * about it. It is written to the hidden input in the root, and the root dispatches `input` and `change`. A
 * panel closed without a choice goes back to the path of the value, and so opens there the next time. A
 * `cascader-clear` button empties the value, and a form's reset puts back the one the cascader started with. The
 * function the behavior returns has a `value`, null for none; setting it dispatches nothing.
 *
 * Children may come later. Each time an option opens its column the root dispatches `expand`, a CustomEvent
 * whose `detail` holds the `option`, its `column` and the option's `value`. A column that opens with no option
 * in it is waiting for them: the behavior marks it `aria-busy="true"` and, when it holds a `cascader-busy` line,
 * describes it by that line, so what it waits for is read with the column's name. The page hears `expand` and
 * writes the options; the behavior hears them arrive, takes `aria-busy` away and gives the first of them the
 * keys when the column still holds focus. When the answer holds none, the page removes `aria-busy` itself.
 * A value whose option is written later, by a page that loads its levels or a framework that renders them, is
 * shown as soon as the option is there: its path is written into the field, and checked while the panel is closed.
 *
 * Escape, and the back gesture or button of a phone, close the panel as they close any popover, from whatever
 * level: the script does not stand in the way of a popover's light dismiss.
 */
import { activate, afterReset, enabled, isOpen, label, options, pressed, treeOf, valued, valueOf } from './internal.js'
import { listbox } from './listbox.js'

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/**
 * What an option is called in the path: its text, without the description under it and the hint at its end.
 * @param {Element} option
 */
function nameOf(option) {
  const copy = /** @type {Element} */ (option.cloneNode(true))
  for (const extra of copy.querySelectorAll('.listbox-description, .listbox-end')) extra.remove()
  return label(copy)
}

/**
 * @typedef {object} CascaderOptions
 * @property {string} [separator] What stands between two levels of the path in the field. " / " by default.
 */

/**
 * @param {HTMLElement} root The element with the `cascader` class.
 * @param {CascaderOptions} [options]
 * @returns {(() => void) & { value: string | null }} Removes everything the behavior added. Its `value` is the
 *   value of the chosen option, null for none.
 */
export function cascader(root, { separator = ' / ' } = {}) {
  // Listen for how the reader acts from now on, so the first focus this moves already knows whether it was a press.
  pressed(root.ownerDocument)
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)
  const document = root.ownerDocument

  const field = /** @type {HTMLElement | null} */ (root.querySelector('.cascader-field'))
  const panel = /** @type {HTMLElement | null} */ (root.querySelector('.cascader-panel'))
  const input = /** @type {HTMLInputElement | null} */ (root.querySelector('input[type="hidden"]'))
  if (!panel) return valued(() => controller.abort(), () => /** @type {string | null} */ (null), () => {})

  const columns = () => /** @type {HTMLElement[]} */ ([...panel.querySelectorAll('.cascader-column')])
  const all = (/** @type {Element} */ within) => /** @type {HTMLElement[]} */ ([...within.querySelectorAll('[role="option"]')])
  const chosen = (/** @type {Element} */ column) => all(column).find((option) => option.getAttribute('aria-checked') === 'true') ?? null
  const columnOf = (/** @type {Element} */ option) => /** @type {HTMLElement | null} */ (option.closest('.cascader-column'))
  const parent = (/** @type {Element} */ option) => option.hasAttribute('aria-controls')
  /** The column an option opens. */
  const childOf = (/** @type {Element} */ option) => {
    const column = treeOf(root).getElementById(option.getAttribute('aria-controls') ?? '')
    return column && panel.contains(column) ? column : null
  }
  /** The option that opens a column. */
  const ownerOf = (/** @type {Element | null} */ column) => (column?.id ? all(panel).find((option) => option.getAttribute('aria-controls') === column.id) ?? null : null)
  /** An option and the options that lead to it, from the first level. */
  const chainOf = (/** @type {HTMLElement | null} */ option) => {
    /** @type {HTMLElement[]} */
    const chain = []
    for (let each = option; each && !chain.includes(each); each = ownerOf(columnOf(each))) chain.unshift(each)
    return chain
  }
  /** The options checked from the first level on, each in the column the one before opens. */
  const path = () => {
    /** @type {HTMLElement[]} */
    const list = []
    for (let column = columns()[0]; column;) {
      const option = chosen(column)
      if (!option || list.includes(option)) break
      list.push(option)
      column = /** @type {HTMLElement} */ (parent(option) ? childOf(option) : null)
    }
    return list
  }
  /** The columns that are open: the first, and the one each checked option of the path opens. */
  const open = () => /** @type {HTMLElement[]} */ ([columns()[0], ...path().map((option) => (parent(option) ? childOf(option) : null))].filter(Boolean))

  /** A column is a listbox, attached once it is first shown: a page may write a column after this script ran. */
  const tended = new WeakSet()
  const tend = (/** @type {HTMLElement} */ column) => {
    if (tended.has(column)) return
    tended.add(column)
    signal.addEventListener('abort', listbox(column))
  }

  /** Show the columns of the path, hide the rest, and name the level the back row returns from. */
  const reveal = () => {
    const shown = open()
    for (const column of columns()) {
      const hide = !shown.includes(column)
      if (column.hidden !== hide) column.hidden = hide
      if (!hide) tend(column)
    }
    const title = panel.querySelector('.cascader-title')
    const owner = ownerOf(shown[shown.length - 1])
    const text = owner ? nameOf(owner) : ''
    if (title && title.textContent !== text) title.textContent = text
  }

  /** The columns this script described by their busy line. */
  const described = new WeakSet()
  /** A column that opens with no option in it waits for them, and says so. */
  const wait = (/** @type {HTMLElement} */ column) => {
    if (all(column).length) return
    if (column.getAttribute('aria-busy') !== 'true') column.setAttribute('aria-busy', 'true')
    const line = column.querySelector('.cascader-busy')
    if (!line || column.hasAttribute('aria-describedby')) return
    if (!line.id) line.id = `${column.id}-busy`
    column.setAttribute('aria-describedby', line.id)
    described.add(column)
  }
  /** A column that waits no more is no longer described by what it waited for. */
  const settle = (/** @type {HTMLElement} */ column) => {
    if (column.getAttribute('aria-busy') === 'true') column.removeAttribute('aria-busy')
    if (!described.has(column)) return
    described.delete(column)
    column.removeAttribute('aria-describedby')
  }

  /** Check one option of a column, or none. */
  const check = (/** @type {Element} */ column, /** @type {Element | null} */ option) => {
    for (const each of all(column)) {
      const state = each === option ? 'true' : 'false'
      if (each.getAttribute('aria-checked') !== state) each.setAttribute('aria-checked', state)
    }
  }

  /** Forget what was checked past a column: only it and the columns that lead to it keep their choice. */
  const prune = (/** @type {HTMLElement} */ column) => {
    const keep = [column, ...chainOf(ownerOf(column)).map(columnOf)]
    for (const each of columns()) {
      if (keep.includes(each)) continue
      check(each, null)
      activate(each, each, null)
    }
  }

  /** The option that stands for a value: one without children. */
  const leafOf = (/** @type {string | null} */ value) => (value === null ? null : all(panel).find((option) => !parent(option) && valueOf(option) === value) ?? null)

  /** Check the path to a value's option, and show its columns. A value with no option here checks nothing. */
  const show = (/** @type {string | null} */ value) => {
    const chain = chainOf(leafOf(value))
    for (const column of columns()) {
      const option = chain.find((each) => columnOf(each) === column) ?? null
      check(column, option)
      activate(column, column, option)
    }
    reveal()
  }

  /** Write the path of an option into the field, or nothing. */
  const write = (/** @type {HTMLElement | null} */ option) => {
    const holder = root.querySelector('.cascader-value')
    if (!holder) return
    const chain = chainOf(option)
    const names = chain.map(nameOf)
    // A row that stands for its parent ends the path at the parent.
    if (chain.length > 1 && valueOf(chain[chain.length - 1]) === valueOf(chain[chain.length - 2])) names.pop()
    // A part that is there already keeps its element and takes the words: what a server or a renderer wrote stays.
    const part = (/** @type {string} */ name, /** @type {string | null} */ text) => {
      const [held, ...extra] = holder.querySelectorAll(`.${name}`)
      for (const each of extra) each.remove()
      if (text === null) {
        held?.remove()
        return null
      }
      const element = held ?? Object.assign(document.createElement('span'), { className: name })
      if (element.textContent !== text) element.textContent = text
      return element
    }
    const lead = part('cascader-lead', names.length > 1 ? names.slice(0, -1).join(separator) : null)
    // The separator before the last level is a part of its own, in the lead's ink, and stays whole when the lead is cut.
    const between = part('cascader-separator', names.length > 1 ? separator : null)
    const leaf = part('cascader-leaf', names.length ? names[names.length - 1] : null)
    const order = [lead, between, leaf].filter((each) => each !== null)
    if (order.some((each, index) => each.parentElement !== holder || each.nextElementSibling !== (order[index + 1] ?? null))) holder.append(...order)
  }

  /** @type {string | null} */
  let value = input?.value || (path().filter((option) => !parent(option)).map(valueOf)[0] ?? null)

  const focus = (/** @type {HTMLElement | null} */ element) => {
    if (pressed(document)) element?.focus(/** @type {FocusOptions} */ ({ preventScroll: true, focusVisible: false }))
    else element?.focus({ preventScroll: true })
  }

  /** Give a column focus, on one of its options: the one given, its checked one or its first. */
  const enter = (/** @type {HTMLElement} */ column, /** @type {HTMLElement | null} */ option = null) => {
    tend(column)
    activate(column, column, option ?? chosen(column) ?? options(column)[0] ?? null)
    focus(column)
    column.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  /**
   * Show other columns without taking the keys from the reader: a column that held focus and is hidden by it
   * hands focus to the last one that is open.
   * @param {() => void} change
   */
  const hold = (change) => {
    const column = columns().find((each) => each === treeOf(root).activeElement)
    change()
    if (!column?.hidden || !isOpen(panel)) return
    const shown = open()
    enter(shown[shown.length - 1])
  }

  /** Take a value from the reader: an option without children, or none. */
  const commit = (/** @type {HTMLElement | null} */ option) => {
    const next = option ? valueOf(option) : null
    const changed = next !== value
    value = next
    if (input) input.value = next ?? ''
    write(option)
    if (!changed) return
    root.dispatchEvent(new Event('input', { bubbles: true }))
    root.dispatchEvent(new Event('change', { bubbles: true }))
  }

  /** What follows a choice in a column: its children's column, or the value. */
  const advance = (/** @type {HTMLElement} */ column) => {
    const option = chosen(column)
    if (!option) return
    if (parent(option)) {
      const next = childOf(option)
      if (next) wait(next)
      reveal()
      if (next) enter(next)
      root.dispatchEvent(new CustomEvent('expand', { bubbles: true, detail: { option, column: next, value: valueOf(option) } }))
      return
    }
    commit(option)
    if (isOpen(panel)) panel.hidePopover()
    focus(field)
  }

  /** Leave a column for the one before it: the option that opened it is no longer checked. */
  const leave = (/** @type {HTMLElement} */ column) => {
    const owner = ownerOf(column)
    const before = owner && columnOf(owner)
    if (!owner || !before) return false
    check(before, null)
    prune(before)
    reveal()
    enter(before, owner)
    return true
  }

  // A level was chosen: what was checked past it is forgotten, and the choice leads on.
  root.addEventListener('change', (event) => {
    const column = /** @type {HTMLElement} */ (event.target)
    if (!columns().includes(column)) return
    prune(column)
    advance(column)
  }, { signal })

  // An option that is checked already says nothing when it is chosen again: heard on the way down, it leads on
  // as it did the first time.
  root.addEventListener('click', (event) => {
    const target = /** @type {Element} */ (event.target)
    if (target.closest('.cascader-clear') && root.contains(target)) {
      // The checks go first: a page that answers the change with a value of its own keeps the path it wrote.
      show(null)
      commit(null)
      return focus(field)
    }
    if (target.closest('.cascader-back')) {
      const shown = open()
      leave(shown[shown.length - 1])
      return
    }
    const option = /** @type {HTMLElement | null} */ (target.closest('[role="option"]'))
    const column = option && columnOf(option)
    if (option && column && enabled(option) && option.getAttribute('aria-checked') === 'true') advance(column)
  }, { capture: true, signal })

  root.addEventListener('keydown', (event) => {
    const column = /** @type {HTMLElement} */ (event.target)
    if (!columns().includes(column) || event.ctrlKey || event.metaKey || event.altKey) return
    const active = /** @type {HTMLElement | null} */ (column.querySelector('[role="option"][aria-selected="true"]'))
    // The arrow that points into the next column follows the direction of the text.
    const rtl = getComputedStyle(root).direction === 'rtl'
    const into = rtl ? 'ArrowLeft' : 'ArrowRight'
    const out = rtl ? 'ArrowRight' : 'ArrowLeft'
    if (event.key === into) {
      event.preventDefault()
      if (!active || !enabled(active) || !parent(active)) return
      if (active.getAttribute('aria-checked') !== 'true') {
        check(column, active)
        prune(column)
      }
      advance(column)
    } else if (event.key === out) {
      if (leave(column)) event.preventDefault()
    } else if ((event.key === 'Enter' || event.key === ' ') && active && enabled(active) && active.getAttribute('aria-checked') === 'true') {
      event.preventDefault()
      event.stopPropagation()
      // Held down, the key that opened the panel or chose the level before would go on through the path and close it.
      if (!event.repeat) advance(column)
    }
  }, { capture: true, signal })

  // Open, the panel stands on the path of the value with the keys in its last column; closed without a choice,
  // it goes back to that path.
  panel.addEventListener('toggle', () => {
    // An option that came after the value did is in the page by now: the field takes its path.
    const option = leafOf(value)
    if (option) write(option)
    show(value)
    if (!isOpen(panel)) return
    const shown = open()
    enter(shown[shown.length - 1])
  }, { signal })

  // Options written later, by a page that loads a level or a renderer that draws them.
  if (typeof MutationObserver === 'function') {
    const observer = new MutationObserver(() => {
      for (const column of columns()) {
        const waiting = column.getAttribute('aria-busy') === 'true'
        if (waiting && !all(column).length) continue
        // The options arrived, or the page said that none will: the column waits no more.
        settle(column)
        if (waiting && treeOf(root).activeElement === column) activate(column, column, chosen(column) ?? options(column)[0] ?? null)
      }
      // The option of the value may be among them: the field takes its path, and a closed panel stands on it.
      const option = leafOf(value)
      if (option) write(option)
      if (isOpen(panel)) hold(reveal)
      else show(value)
    })
    observer.observe(panel, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-busy'] })
    signal.addEventListener('abort', () => observer.disconnect())
  }

  /** Take a value from outside: it is shown, and nothing is said. */
  const take = (/** @type {string | null | undefined} */ next) => {
    value = next === null || next === undefined || next === '' ? null : String(next)
    if (input) input.value = value ?? ''
    const option = leafOf(value)
    if (option || value === null) write(option)
    hold(() => show(value))
  }
  const detach = valued(() => controller.abort(), () => value, take)

  // A reset leaves a hidden input as it is: the value the cascader started with is put back here, as a select's is.
  const initial = value
  afterReset(input ? input.form : root.closest('form'), signal, () => take(initial))

  // The page's markup may already say the path; with a value and its option here, the script writes it.
  const first = leafOf(value)
  if (first) write(first)
  show(value)
  return detach
}
