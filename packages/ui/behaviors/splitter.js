/**
 * Splitter: moves the handle between two panes.
 *
 * The stylesheet lays the panes out from `--splitter-size` and keeps both of them `--splitter-min` wide;
 * this script only passes the number on. A drag of the handle and the keys of a window splitter write the
 * first pane's size, as a percentage of the container, to `--splitter-size` on the root and to the handle's
 * `aria-valuenow`. A drag carries the line with the pointer from where it took hold of it, so a press beside the
 * line does not make it jump. The handle's `aria-valuemin` and `aria-valuemax` are the least and the greatest it goes.
 *
 * Dragging is never the only way. A press on the handle that does not move picks it up: it says `aria-busy="true"`,
 * and the next press in the splitter brings the line there. A press on the handle again, a press on a control in a
 * pane, a press outside, Escape and focus that leaves the handle let go of it where it is.
 *
 * The handle dispatches `input` each time the size changes and `change` when a drag ends or a key moved it.
 *
 * The function the behavior returns has a `value`: the first pane's size, in percent. Set it to move the
 * handle from outside; that dispatches nothing.
 */
import { lift } from './internal.js'

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/**
 * @param {HTMLElement} root The element with the `splitter` class.
 * @param {{ step?: number }} [options] `step`: how far an arrow key moves the handle, in percent. 5 by default.
 * @returns {(() => void) & { value: number }} Removes everything the behavior added. Its `value` is the
 *   first pane's size, in percent.
 */
export function splitter(root, { step = 5 } = {}) {
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)

  // The handle is a child of the root: a pane may hold a splitter of its own.
  const handle = /** @type {HTMLElement | undefined} */ ([...root.children].find((child) => child.classList.contains('splitter-handle')))
  /** Set once the handle is found: reads the size, and writes one given from outside. */
  let read = () => NaN
  let take = (/** @type {number} */ value) => { void value }
  const detach = /** @type {(() => void) & { value: number }} */ (Object.defineProperty(() => controller.abort(), 'value', {
    enumerable: true,
    get: () => read(),
    set: (/** @type {number} */ value) => { if (Number.isFinite(value)) take(value) }
  }))
  if (!handle) return detach
  // Older markup omitted the direction of a side-by-side splitter. A separator's ARIA default is horizontal.
  if (!handle.hasAttribute('aria-orientation')) handle.setAttribute('aria-orientation', 'vertical')

  const disabled = () => handle.getAttribute('aria-disabled') === 'true'
  const stacked = () => handle.getAttribute('aria-orientation') === 'horizontal'
  const rtl = () => getComputedStyle(root).direction === 'rtl'
  /** @param {string} name @param {number} fallback */
  const number = (name, fallback) => {
    const value = parseFloat(handle.getAttribute(name) ?? '')
    return Number.isFinite(value) ? value : fallback
  }
  const least = () => number('aria-valuemin', 0)
  const greatest = () => number('aria-valuemax', 100)
  const now = () => number('aria-valuenow', 50)
  /** The size the stylesheet lays out from, which is finer than the whole number assistive technology reads. */
  const size = () => {
    // A length the page wrote, such as 240px, is no share of the container: the handle's own number stands for it.
    const own = root.style.getPropertyValue('--splitter-size').trim()
    return /^[\d.]+%$/.test(own) ? parseFloat(own) : now()
  }
  const changed = () => handle.dispatchEvent(new Event('change', { bubbles: true }))

  /**
   * Pass a size on: the property the stylesheet lays out from, and the value assistive technology reads.
   * @param {number} value The first pane's size, in percent.
   * @param {boolean} [silent] Say nothing: the size was set from outside.
   * @returns {boolean} Whether the size changed.
   */
  const set = (value, silent = false) => {
    const next = Math.round(Math.min(greatest(), Math.max(least(), value)) * 100) / 100
    if (next === size()) return false
    root.style.setProperty('--splitter-size', `${next}%`)
    handle.setAttribute('aria-valuenow', String(Math.round(next)))
    if (!silent) handle.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  }

  read = size
  take = (value) => { set(value, true) }

  /** The pointer that holds the handle, whether it has moved it, and how far from the line it took hold. */
  let held = /** @type {number | null} */ (null)
  let moved = false
  let grip = 0

  /**
   * Where a pointer stands across the container, in percent: reading the container turns a place on the screen
   * into a share of it; the stylesheet does the placing.
   * @param {PointerEvent} event
   */
  const place = (event) => {
    const box = root.getBoundingClientRect()
    const share = stacked()
      ? (event.clientY - box.top) / box.height
      : rtl() ? (box.right - event.clientX) / box.width : (event.clientX - box.left) / box.width
    return share * 100
  }

  handle.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || disabled()) return
    // One pointer holds the handle: a second finger that lands on it while the first drags takes nothing. A
    // primary pointer always starts afresh, even if the release of the one before was never heard.
    if (held !== null && held !== event.pointerId && !event.isPrimary) return
    held = event.pointerId
    moved = false
    // The handle stays where it was taken hold of under the pointer, so a press beside the line does not jump.
    const at = place(event)
    grip = Number.isFinite(at) ? at - size() : 0
    // Capture keeps the moves coming when the pointer leaves the line. A scripted event has no pointer to capture.
    try { handle.setPointerCapture(event.pointerId) } catch {}
  }, { signal })

  handle.addEventListener('pointermove', (event) => {
    if (event.pointerId !== held) return
    // A press whose release never arrived, as when a menu opened over it, is over once no button is down.
    if (disabled() || (event.pointerType === 'mouse' && event.buttons === 0)) {
      release(event)
      return
    }
    const at = place(event)
    if (Number.isFinite(at) && set(at - grip)) moved = true
  }, { signal })

  /** @param {PointerEvent} event */
  const release = (event) => {
    if (event.pointerId !== held) return
    held = null
    if (moved) changed()
  }
  handle.addEventListener('pointerup', release, { signal })
  handle.addEventListener('pointercancel', release, { signal })
  handle.addEventListener('lostpointercapture', release, { signal })

  // Without a drag: a press picks the handle up, and the next one says where the line goes.
  lift(root.ownerDocument, signal, (target) => (disabled() || !handle.contains(target) ? null : {
    on: handle,
    within: root,
    set: (by) => {
      const box = root.getBoundingClientRect()
      const share = stacked() ? by.y / box.height : (rtl() ? -by.x : by.x) / box.width
      if (Number.isFinite(share) && set(size() + share * 100)) changed()
    }
  }))

  handle.addEventListener('keydown', (event) => {
    if (disabled() || event.ctrlKey || event.metaKey || event.altKey) return
    // The arrows of the handle's own axis: a line between panes side by side moves left and right.
    const smaller = stacked() ? 'ArrowUp' : rtl() ? 'ArrowRight' : 'ArrowLeft'
    const larger = stacked() ? 'ArrowDown' : rtl() ? 'ArrowLeft' : 'ArrowRight'
    let value
    // From the size itself: the number read out is whole, and a step of half a percent would round back onto it.
    if (event.key === smaller) value = size() - step
    else if (event.key === larger) value = size() + step
    else if (event.key === 'Home') value = least()
    else if (event.key === 'End') value = greatest()
    else return
    event.preventDefault()
    if (set(value)) changed()
  }, { signal })

  return detach
}
