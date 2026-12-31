/**
 * Table: lets the reader size a table's columns.
 *
 * A column's heading holds a handle, a `table-resize` separator whose value is the column's width in pixels. The
 * stylesheet lays the column out from `--table-column-width` on the heading; this script only passes the number
 * on. A drag of the handle and the keys of a window splitter write the width to that property and to the handle's
 * `aria-valuenow`. A drag moves the edge as far as the pointer moved from where it took hold, so a press beside
 * the line does not make it jump. Enter and a double click put the column back to the width its markup gave it.
 *
 * Dragging is never the only way. A press on a handle that does not move picks the edge up: the handle says
 * `aria-busy="true"`, and the next press on the table, or on what holds it, brings the edge there. A press on the
 * handle again, a press on a control in the table, a press outside, Escape and focus that leaves the handle let go of
 * it where it is.
 *
 * The least and the greatest a column goes are the stylesheet's: `--table-column-min` and `--table-column-max`,
 * on the table or on one heading, in any length. The script reads what they come to in pixels for the text size
 * the page is read at and writes that to the handle's `aria-valuemin` and `aria-valuemax`, and it keeps
 * `aria-valuenow` to the width the column is laid out at, so what is announced is what is drawn. It does so as it
 * attaches, whenever the table changes size, as it does when the text does, and whenever a handle takes focus, a
 * pointer or a key. Where the two cannot be read, the attributes the markup gave the handle stand.
 *
 * The handle dispatches `input` each time the width changes and `change` when a drag ends or a key moved it.
 *
 * The behavior listens on the table and reads the headings at each event, so a renderer may replace the head.
 *
 * The function the behavior returns has a `value`: the widths of the columns that have a handle, in the order
 * of the document, in pixels. Set it to size the columns from outside; that dispatches nothing.
 */
import { lift } from './internal.js'

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/** The width a handle's column had when the behavior first met it, which Enter and a double click go back to. */
/** @type {WeakMap<Element, number>} */
const given = new WeakMap()

/**
 * @param {HTMLElement} root The element with the `table` class.
 * @param {{ step?: number }} [options] `step`: how far an arrow key moves a column's edge, in pixels. 16 by default.
 * @returns {(() => void) & { value: number[] }} Removes everything the behavior added. Its `value` is the
 *   widths of the columns that have a handle, in pixels.
 */
export function table(root, { step = 16 } = {}) {
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)

  /** The handles of this table: a cell may hold a table of its own. */
  const handles = () => /** @type {HTMLElement[]} */ ([...root.querySelectorAll('.table-resize')])
    .filter((handle) => handle.closest('.table, .table-grid') === root)
  /** @param {EventTarget | null} target */
  const handleOf = (target) => {
    const handle = /** @type {HTMLElement | null} */ (/** @type {Partial<Element> | null} */ (target)?.closest?.('.table-resize') ?? null)
    return handle && handle.closest('.table, .table-grid') === root ? handle : null
  }
  /** @param {HTMLElement} handle */
  const column = (handle) => /** @type {HTMLElement} */ (handle.closest('.table-heading') ?? handle.parentElement)
  /** @param {HTMLElement} handle */
  const disabled = (handle) => handle.getAttribute('aria-disabled') === 'true'
  const rtl = () => getComputedStyle(root).direction === 'rtl'
  /** @param {HTMLElement} handle @param {string} name @param {number} fallback */
  const number = (handle, name, fallback) => {
    const value = parseFloat(handle.getAttribute(name) ?? '')
    return Number.isFinite(value) ? value : fallback
  }
  /**
   * A length in pixels. A registered property is computed to pixels by the browser; one that is not comes back
   * as it was written, and a length in rem is still worked out, from the root's font size.
   * @param {string} written
   */
  const pixels = (written) => {
    const [, amount, unit] = /^\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)(px|rem)\s*$/i.exec(written) ?? []
    if (!unit) return NaN
    return unit.toLowerCase() === 'px' ? Number(amount) : Number(amount) * parseFloat(getComputedStyle(root.ownerDocument.documentElement).fontSize)
  }
  /**
   * The least and the greatest width of a handle's column, in whole pixels inside the stylesheet's own limits.
   * @param {HTMLElement} handle
   */
  const limits = (handle) => {
    const style = getComputedStyle(column(handle))
    const least = pixels(style.getPropertyValue('--table-column-min'))
    const greatest = pixels(style.getPropertyValue('--table-column-max'))
    const min = Number.isFinite(least) ? Math.ceil(Math.round(least * 1000) / 1000) : number(handle, 'aria-valuemin', 0)
    const max = Number.isFinite(greatest) ? Math.floor(Math.round(greatest * 1000) / 1000) : number(handle, 'aria-valuemax', Infinity)
    // The stylesheet's clamp() lets the least win where the two cross.
    return { min, max: Math.max(min, max), read: Number.isFinite(least) || Number.isFinite(greatest) }
  }
  /**
   * The width a column was asked to be: what its heading names, else what its handle says, else, for a handle
   * that says no width yet, the one its column is laid out at.
   * @param {HTMLElement} handle
   */
  const asked = (handle) => {
    const named = pixels(column(handle).style.getPropertyValue('--table-column-width'))
    return Number.isFinite(named) ? named : number(handle, 'aria-valuenow', Math.round(column(handle).getBoundingClientRect().width))
  }
  /** The width a column is laid out at: what was asked, inside its limits. @param {HTMLElement} handle */
  const now = (handle) => {
    const { min, max } = limits(handle)
    return Math.round(Math.min(max, Math.max(min, asked(handle))))
  }
  /** @param {HTMLElement} handle */
  const remember = (handle) => {
    if (!given.has(handle)) given.set(handle, asked(handle))
  }
  /**
   * Say what is drawn: the limits the stylesheet comes to at this text size, and the width inside them.
   * @param {HTMLElement} handle
   */
  const tell = (handle) => {
    const { min, max, read } = limits(handle)
    if (!read) return
    /** @param {string} name @param {number} value */
    const write = (name, value) => { if (Number.isFinite(value) && handle.getAttribute(name) !== String(value)) handle.setAttribute(name, String(value)) }
    write('aria-valuemin', min)
    write('aria-valuemax', max)
    if (handle.hasAttribute('aria-valuenow')) write('aria-valuenow', now(handle))
  }

  /**
   * Pass a width on: the property the stylesheet lays the column out from, and the value assistive technology reads.
   * @param {HTMLElement} handle
   * @param {number} value The column's width, in pixels.
   * @param {boolean} [silent] Say nothing: the width was set from outside.
   * @returns {boolean} Whether the width changed.
   */
  const set = (handle, value, silent = false) => {
    if (!Number.isFinite(value)) return false
    remember(handle)
    const heading = column(handle)
    const { min, max } = limits(handle)
    const next = Math.round(Math.min(max, Math.max(min, value)))
    // A column held at a limit is asked for less or more than it is drawn at: asking for what is drawn changes nothing.
    if (next === now(handle) && handle.getAttribute('aria-valuenow') === String(next)) return false
    heading.style.setProperty('--table-column-width', `${next}px`)
    handle.setAttribute('aria-valuenow', String(next))
    if (!silent) handle.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  }
  /** @param {HTMLElement} handle */
  const changed = (handle) => handle.dispatchEvent(new Event('change', { bubbles: true }))
  /**
   * Put a column back to the width its markup gave it. That width is what the heading asks for again, also where
   * larger text holds the column wider than it: the column narrows to it when the text is small again.
   * @param {HTMLElement} handle
   * @returns {boolean} Whether the width changed.
   */
  const reset = (handle) => {
    remember(handle)
    const width = /** @type {number} */ (given.get(handle))
    if (!Number.isFinite(width)) return false
    const before = now(handle)
    column(handle).style.setProperty('--table-column-width', `${Math.round(width)}px`)
    const next = now(handle)
    if (next === before && handle.getAttribute('aria-valuenow') === String(next)) return false
    handle.setAttribute('aria-valuenow', String(next))
    handle.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  }

  /** The pointer that holds a handle: where it took hold, how wide the column was then, and whether it has moved it. */
  let held = /** @type {{ id: number, handle: HTMLElement, x: number, width: number, moved: boolean } | null} */ (null)

  root.addEventListener('pointerdown', (event) => {
    const handle = handleOf(event.target)
    if (!handle || event.button !== 0 || disabled(handle)) return
    // One pointer holds one handle: a second finger takes nothing. A handle a renderer has since replaced holds nothing.
    if (held && held.id !== event.pointerId && held.handle.isConnected) return
    remember(handle)
    tell(handle)
    held = { id: event.pointerId, handle, x: event.clientX, width: now(handle), moved: false }
    // Capture keeps the moves coming when the pointer leaves the line. A scripted event has no pointer to capture.
    try { handle.setPointerCapture(event.pointerId) } catch {}
  }, { signal })

  root.addEventListener('pointermove', (event) => {
    if (!held || event.pointerId !== held.id) return
    // The release was lost, over a dialog of the system or another window: a mouse with no button down drags nothing.
    if (event.pointerType === 'mouse' && event.buttons === 0) return release(event)
    const by = event.clientX - held.x
    if (set(held.handle, held.width + (rtl() ? -by : by))) held.moved = true
  }, { signal })

  /** @param {PointerEvent} event */
  const release = (event) => {
    if (!held || event.pointerId !== held.id) return
    const { handle, moved } = held
    held = null
    if (moved) changed(handle)
  }
  root.addEventListener('pointerup', release, { signal })
  root.addEventListener('pointercancel', release, { signal })
  root.addEventListener('lostpointercapture', release, { signal })

  // Without a drag: a press picks an edge up, and the next one says where it goes.
  lift(root.ownerDocument, signal, (target) => {
    const handle = handleOf(target)
    return !handle || disabled(handle) ? null : {
      on: handle,
      within: root.parentElement ?? root,
      set: (by) => {
        remember(handle)
        tell(handle)
        if (set(handle, now(handle) + (rtl() ? -by.x : by.x))) changed(handle)
      }
    }
  })

  root.addEventListener('keydown', (event) => {
    const handle = handleOf(event.target)
    if (!handle || event.target !== handle || disabled(handle) || event.ctrlKey || event.metaKey || event.altKey) return
    // The edge is at the column's end, so the arrow that points to the end of the line widens the column.
    const narrower = rtl() ? 'ArrowRight' : 'ArrowLeft'
    const wider = rtl() ? 'ArrowLeft' : 'ArrowRight'
    remember(handle)
    tell(handle)
    let value
    if (event.key === narrower) value = now(handle) - step
    else if (event.key === wider) value = now(handle) + step
    else if (event.key === 'Home') value = limits(handle).min
    else if (event.key === 'End') value = limits(handle).max
    else if (event.key !== 'Enter') return
    event.preventDefault()
    if (value === undefined ? reset(handle) : set(handle, value)) changed(handle)
  }, { signal })

  // The limits are read again where a screen reader is about to read them: the text size may have changed since.
  root.addEventListener('focusin', (event) => {
    const handle = handleOf(event.target)
    if (handle && event.target === handle) { remember(handle); tell(handle) }
  }, { signal })

  root.addEventListener('dblclick', (event) => {
    const handle = handleOf(event.target)
    if (!handle || disabled(handle)) return
    if (reset(handle)) changed(handle)
  }, { signal })

  for (const handle of handles()) { remember(handle); tell(handle) }
  // Larger text changes what the limits come to and the size of the table with it: say the new ones then, for a
  // reader who meets a handle without giving it focus.
  const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { if (!held) for (const handle of handles()) tell(handle) }) : null
  sizes?.observe(root)
  signal.addEventListener('abort', () => sizes?.disconnect())

  return /** @type {(() => void) & { value: number[] }} */ (Object.defineProperty(() => controller.abort(), 'value', {
    enumerable: true,
    get: () => handles().map(now),
    set: (/** @type {unknown} */ value) => {
      if (!Array.isArray(value)) return
      handles().forEach((handle, at) => { set(handle, Number(value[at] ?? NaN), true) })
    }
  }))
}
