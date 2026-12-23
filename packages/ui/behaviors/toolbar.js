/**
 * Toolbar: one tab stop for a row of controls, and toggle buttons that press.
 *
 * A toolbar is a single stop in the tab order; the arrow keys move between its controls. Where the browser
 * has `focusgroup`, give the toolbar `focusgroup="toolbar"` and the browser does that, and this script leaves
 * the keys to it. Elsewhere it keeps one control at `tabindex="0"` and the rest at `-1`: the one focused last,
 * so returning to the toolbar returns to it, or the first. ArrowRight and ArrowLeft move along a toolbar
 * (ArrowDown and ArrowUp in one with `aria-orientation="vertical"`), wrapping at the ends and following the
 * reading direction; Home and End go to the first and the last control. Disabled and hidden controls are
 * skipped; a control with `aria-disabled="true"` stays reachable, as it should in a toolbar. When the control that
 * holds the stop is disabled, hidden or removed (a Delete that empties the selection), the first control takes
 * the stop, so the toolbar never drops out of the tab order. A control moved out of the row, into the popover of an
 * overflow button, is given back the `tabindex` it had, or Tab would never reach it there.
 *
 * A native radio group counts as one control, its checked radio: the arrows leave it for the next control,
 * and Space chooses the focused radio. A select, a text field and a menu's list keep their own arrows.
 *
 * A button with `aria-pressed` presses on a click: `aria-pressed` turns from false to true and back. A button
 * with `aria-disabled="true"` does neither, and its click is stopped. Detaching gives every control back the
 * `tabindex` it had.
 */

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

const controls = 'button, select, input, textarea, a[href], [tabindex]'

/** What holds controls of its own inside a toolbar: they are not the toolbar's to walk. */
const nested = '[popover], dialog, [role="menu"], [role="listbox"], [role="toolbar"], .toolbar'

/** Two native radios form a group when their nonempty names and their form owners match in the same tree.
 * @param {HTMLElement} a @param {HTMLElement} b */
function sameGroup(a, b) {
  const first = /** @type {HTMLInputElement} */ (a)
  const second = /** @type {HTMLInputElement} */ (b)
  return first.type === 'radio' && second.type === 'radio' && !!first.name && first.name === second.name && first.form === second.form
}

/**
 * @param {HTMLElement} root The element with the `toolbar` class and `role="toolbar"`.
 * @returns {() => void} Removes everything the behavior added.
 */
export function toolbar(root) {
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)
  const detach = () => controller.abort()

  /** @param {Element} element @param {string} selector */
  const within = (element, selector) => {
    const found = element.closest(selector)
    return Boolean(found && found !== root && root.contains(found))
  }

  root.addEventListener('click', (event) => {
    const button = /** @type {Element} */ (event.target).closest('button, [role="button"]')
    // Only a toolbar inside this one answers for its own buttons. A button in a popover, a dialog or a menu the
    // toolbar holds is still this toolbar's to press and to stop.
    if (!button || !root.contains(button) || within(button, '[role="toolbar"], .toolbar')) return
    if (button.getAttribute('aria-disabled') === 'true') {
      event.preventDefault()
      event.stopImmediatePropagation()
      return
    }
    const pressed = button.getAttribute('aria-pressed')
    if (pressed === 'true' || pressed === 'false') button.setAttribute('aria-pressed', String(pressed !== 'true'))
  // Heard on the way down, so a click on a button with aria-disabled is stopped before its own listeners.
  }, { signal, capture: true })

  // The browser's focusgroup moves focus by itself; a second roving tabindex would fight it.
  if ('focusGroup' in HTMLElement.prototype && root.hasAttribute('focusgroup')) return detach

  /** Whether an element is drawn, where the browser says. @param {HTMLElement} element */
  const drawn = (element) => element.checkVisibility?.() ?? true
  /**
   * A control a class leaves out at this width takes no focus, so it can hold no stop. In a toolbar that is itself
   * not drawn, one in a closed dialog, nothing is: there each control counts as it will when the toolbar shows.
   * @param {HTMLElement} element
   */
  const available = (element) => !within(element, `[hidden], [inert], ${nested}`) && !element.matches(':disabled, input[type="hidden"]') && (drawn(element) || !drawn(root))

  /** The controls the keys land on, in the order of the document: one per radio group. */
  const items = () => {
    /** @type {HTMLElement[]} */
    const found = []
    for (const element of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll(controls))) {
      if (!available(element)) continue
      const radio = /** @type {HTMLInputElement} */ (element)
      if (radio.type === 'radio' && radio.name) {
        const group = found.findIndex((item) => sameGroup(item, radio))
        if (group !== -1) {
          if (radio.checked) found[group] = radio
          continue
        }
      }
      found.push(element)
    }
    return found
  }

  /** @type {Map<HTMLElement, string | null>} Each control's `tabindex` before the script wrote one. */
  const original = new Map()
  /** @param {HTMLElement} control @param {boolean} on */
  const index = (control, on) => {
    if (!original.has(control)) original.set(control, control.getAttribute('tabindex'))
    const wanted = on ? '0' : '-1'
    if (control.getAttribute('tabindex') !== wanted) control.setAttribute('tabindex', wanted)
  }
  /** Give a control back the `tabindex` it had. @param {HTMLElement} control */
  const restore = (control) => {
    const value = original.get(control)
    if (value == null) control.removeAttribute('tabindex')
    else control.setAttribute('tabindex', value)
    original.delete(control)
  }
  signal.addEventListener('abort', () => {
    for (const control of original.keys()) restore(control)
  })

  /** @type {HTMLElement | undefined} The control that holds the stop. */
  let current
  /** Make one control the toolbar's tab stop. Radios of a group keep the platform's own tab stop. */
  const rove = (/** @type {HTMLElement | undefined} */ to) => {
    for (const control of original.keys()) if (!root.contains(control) || within(control, nested)) restore(control)
    const list = items()
    const stop = to && list.includes(to) ? to : list[0]
    current = stop
    for (const item of list) {
      if (item.matches('input[type="radio"]')) {
        for (const radio of /** @type {NodeListOf<HTMLInputElement>} */ (root.querySelectorAll('input[type="radio"]'))) {
          if ((radio === item || sameGroup(radio, item)) && available(radio)) index(radio, item === stop)
        }
      } else index(item, item === stop)
    }
  }

  /** The control an element belongs to: a radio stands for its group. */
  const itemOf = (/** @type {Element} */ element) => {
    const list = items()
    const radio = /** @type {HTMLInputElement} */ (element)
    // A radio with no name is a group of one: an empty name would match the first button, whose name is empty too.
    if (radio.matches?.('input[type="radio"]') && radio.name && available(radio)) return list.find((item) => sameGroup(item, radio))
    return list.find((item) => item === element)
  }

  root.addEventListener('focusin', (event) => {
    const item = itemOf(/** @type {Element} */ (event.target))
    if (item) rove(item)
  }, { signal })

  root.addEventListener('keydown', (event) => {
    // A key a control inside has taken for itself, such as the arrows of a slider, is not the toolbar's.
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return
    const target = /** @type {HTMLElement} */ (event.target)
    // Fields and lists keep their own keys.
    if (target.matches('select, textarea, input:not([type="radio"], [type="checkbox"], [type="button"], [type="submit"], [type="reset"])')) return
    if (within(target, nested)) return
    const vertical = root.getAttribute('aria-orientation') === 'vertical'
    const rtl = getComputedStyle(root).direction === 'rtl'
    const steps = vertical
      ? /** @type {Record<string, number>} */ ({ ArrowDown: 1, ArrowUp: -1 })
      : /** @type {Record<string, number>} */ ({ ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 })
    const list = items()
    const current = itemOf(target)
    if (!current) return
    let to
    if (event.key in steps) {
      const index = list.indexOf(current)
      to = list[(index + steps[event.key] + list.length) % list.length]
    } else if (event.key === 'Home') to = list[0]
    else if (event.key === 'End') to = list.at(-1)
    else return
    event.preventDefault()
    to?.focus()
  }, { signal })

  rove(items().find((item) => item.tabIndex === 0) ?? undefined)

  // A control that turns disabled or hidden, or leaves, takes the stop with it unless another control takes it over.
  if (typeof MutationObserver === 'function') {
    const observer = new MutationObserver(() => rove(current && itemOf(current)))
    observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled', 'hidden', 'inert', 'name', 'form'] })
    signal.addEventListener('abort', () => observer.disconnect())
  }
  // A control that a class shows or leaves out at another width changes no attribute, but the toolbar's size does.
  if (typeof ResizeObserver === 'function') {
    const sizes = new ResizeObserver(() => rove(current && itemOf(current)))
    sizes.observe(root)
    signal.addEventListener('abort', () => sizes.disconnect())
  }
  return detach
}
