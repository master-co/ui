/**
 * Pan and zoom: how near the content is, where it is held while that changes, and dragging it with a mouse.
 *
 * The view is a region that scrolls, so moving about in it is the platform's: a finger, a wheel, the arrow keys
 * and a scroll bar. This script writes one custom property on the content, `--pan-zoom`, and scrolls the view so
 * that what was under the pointer, or in the middle, stays there.
 *
 * - **Nearer and further.** A `pan-zoom-in` and a `pan-zoom-out` button go to the next of a list of round steps,
 *   and so do + and - on the view. The wheel zooms while Control or Command is held, which is also what a pinch
 *   on a trackpad sends, and so do two fingers. At either end the button is `aria-disabled` and keeps the focus.
 * - **Fitted.** The content starts whole in the view, and never larger than it is, and stays whole when the view or
 *   the content changes its size, until the reader zooms. A `pan-zoom-fit` button, and 0 on the view, fit it again.
 *   A `pan-zoom-actual` button, and 1 on the view, show it at its own size.
 * - **Dragged.** A mouse or a pen drags the content, from anywhere but a field or a button in it. A press that
 *   did not move stays a click, so links in the content work.
 * - **What is said.** The level is written into every `pan-zoom-level`, and into the `pan-zoom-status`, a polite
 *   live region, once a zoom has come to rest. `describe` says it in the page's words.
 *
 * The root dispatches `input` and `change` once a zoom has come to rest. The function the behavior returns has a
 * `value`: the zoom, where 1 is the content's own size, or null while the content is fitted. Set it to zoom about the
 * middle of the view, or to null to fit the content; that dispatches nothing.
 */

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/** The steps the buttons and the keys go to. */
const STEPS = [0.05, 0.1, 0.15, 0.25, 0.33, 0.5, 0.67, 0.8, 1, 1.25, 1.5, 2, 3, 4, 6, 8, 12, 16]
/** How long a step takes, in milliseconds. */
const GLIDE = 180
/** How far a pointer moves before a press becomes a drag, in pixels. */
const SLOP = 3
/** How long after the last turn of a wheel the zoom has ended, in milliseconds. */
const REST = 200

/**
 * @typedef {object} PanZoomOptions
 * @property {number} [min] The furthest, .1 by default. Content that fits only from further away is still shown whole.
 * @property {number} [max] The nearest, 4 by default.
 * @property {(zoom: number) => string} [describe] What the status says of a zoom. A percentage by default.
 */

/**
 * The language a view stands in; undefined, which is the browser's own, where the page names none it knows.
 * @param {Element} root
 */
function language(root) {
  try {
    return Intl.getCanonicalLocales(root.closest('[lang]')?.getAttribute('lang') || undefined)[0]
  } catch {
    return undefined
  }
}

/**
 * @param {HTMLElement} root The element with the `pan-zoom` class.
 * @param {PanZoomOptions} [options]
 * @returns {(() => void) & { value: number | null }} Removes the listeners and the `--pan-zoom` it wrote, so the
 *   content stands as the page's own says. Its `value` is the zoom, null while the content is fitted.
 */
export function panZoom(root, { min = 0.1, max = 4, describe } = {}) {
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)

  const view = /** @type {HTMLElement} */ (root.querySelector('.pan-zoom-view'))
  const content = /** @type {HTMLElement} */ (root.querySelector('.pan-zoom-content'))
  const percent = new Intl.NumberFormat(language(root), { style: 'percent' }).format
  let zoom = 1
  let fitted = true
  /** The value the last zoom came to rest at. A step on its way is not a value yet. */
  let rested = /** @type {number | null} */ (null)
  /** The frame of a step that is on its way. */
  let frame = 0
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let resting

  const detach = /** @type {(() => void) & { value: number | null }} */ (Object.defineProperty(() => controller.abort(), 'value', {
    enumerable: true,
    get: () => rested,
    set: (/** @type {number | null} */ next) => {
      if (!view || !content || next === rested && !frame || Number.isNaN(next)) return
      settle()
      fitted = next === null || next === undefined
      write(fitted ? whole() : limit(Number(next)), middle())
      rested = fitted ? null : zoom
      tell()
    }
  }))
  if (!view || !content) return detach

  const calm = () => root.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

  /** The zoom at which the content shows whole in the view, inside its padding, and no larger than it is. */
  function whole() {
    const style = getComputedStyle(view)
    const room = (/** @type {string} */ start, /** @type {string} */ end, /** @type {number} */ size) => size - (parseFloat(style.getPropertyValue(start)) || 0) - (parseFloat(style.getPropertyValue(end)) || 0)
    // `offsetWidth` is counted before the element's own zoom, so it is the size the content has by itself.
    const wide = room('padding-left', 'padding-right', view.offsetWidth) / content.offsetWidth
    const tall = room('padding-top', 'padding-bottom', view.offsetHeight) / content.offsetHeight
    const next = Math.min(1, max, wide, tall)
    // Rounded down, so a hair too much never brings a scroll bar.
    return next > 0 && Number.isFinite(next) ? Math.floor(next * 1000) / 1000 : 1
  }

  /** Content too large for `min` may still be shown whole. */
  const least = () => Math.min(min, whole())
  const limit = (/** @type {number} */ next) => Math.min(max, Math.max(least(), next))

  /** The middle of the view, as a pointer would say it. */
  function middle() {
    const { left, top, width, height } = view.getBoundingClientRect()
    return { x: left + width / 2, y: top + height / 2 }
  }

  /**
   * The place in the content that is under a point of the window, as shares of its size.
   * @param {{ x: number, y: number }} point
   */
  function under({ x, y }) {
    const { left, top, width, height } = content.getBoundingClientRect()
    return { x: width ? (x - left) / width : 0.5, y: height ? (y - top) / height : 0.5 }
  }

  /**
   * Zoom, and scroll so that a place in the content stands under a point of the window. Relative scrolling, so it
   * holds in every writing direction; the browser keeps it inside the content.
   * @param {number} next
   * @param {{ x: number, y: number }} point
   * @param {{ x: number, y: number }} [place] What was under the point when the gesture began.
   */
  function write(next, point, place = under(point)) {
    zoom = Math.round(next * 10000) / 10000
    content.style.setProperty('--pan-zoom', String(zoom))
    const { left, top, width, height } = content.getBoundingClientRect()
    view.scrollBy({ left: left + place.x * width - point.x, top: top + place.y * height - point.y, behavior: 'instant' })
    const words = percent(zoom)
    for (const level of root.querySelectorAll('.pan-zoom-level')) if (level.textContent !== words) level.textContent = words
    for (const [name, end] of /** @type {const} */ ([['.pan-zoom-in', zoom >= max], ['.pan-zoom-out', zoom <= least()]])) {
      for (const button of root.querySelectorAll(name)) {
        if (end) button.setAttribute('aria-disabled', 'true')
        else button.removeAttribute('aria-disabled')
      }
    }
  }

  /** Write the level where it is said. */
  function tell() {
    const status = root.querySelector('.pan-zoom-status')
    const words = describe ? describe(zoom) : percent(zoom)
    if (status && status.textContent !== words) status.textContent = words
  }

  /** A zoom has come to rest: say where, unless it went nowhere. */
  function say() {
    const next = fitted ? null : zoom
    if (next === rested) return
    rested = next
    tell()
    for (const type of ['input', 'change']) root.dispatchEvent(new Event(type, { bubbles: true }))
  }

  /** End a step that is on its way, where it is. */
  function settle() {
    cancelAnimationFrame(frame)
    frame = 0
  }

  /**
   * Go to a zoom in a short glide, by equal ratios, about a point.
   * @param {number} next
   * @param {{ x: number, y: number }} [point]
   */
  function go(next, point = middle()) {
    settle()
    const from = zoom, place = under(point)
    if (from === next) return say()
    if (calm()) {
      write(next, point, place)
      return say()
    }
    /** @type {number | undefined} */
    let start
    const step = (/** @type {number} */ now) => {
      start ??= now
      const share = Math.min(1, (now - start) / GLIDE)
      write(from * (next / from) ** (1 - (1 - share) ** 3), point, place)
      if (share < 1) frame = requestAnimationFrame(step)
      else {
        frame = 0
        write(next, point, place)
        say()
      }
    }
    frame = requestAnimationFrame(step)
    goal = next
  }

  /** Where the step on its way ends, so that a second press counts from there. */
  let goal = 1

  /** @param {1 | -1} way */
  function step(way) {
    const from = frame ? goal : zoom, near = 0.005
    const next = way > 0 ? STEPS.find((each) => each > from * (1 + near)) : STEPS.findLast((each) => each < from * (1 - near))
    fitted = false
    go(limit(next ?? (way > 0 ? max : least())))
  }

  function fits() {
    fitted = true
    go(whole())
  }

  function actual() {
    fitted = false
    go(limit(1))
  }

  root.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('.pan-zoom-in, .pan-zoom-out, .pan-zoom-fit, .pan-zoom-actual') : null
    if (!button || !root.contains(button) || button.getAttribute('aria-disabled') === 'true') return
    if (button.matches('.pan-zoom-in')) step(1)
    else if (button.matches('.pan-zoom-out')) step(-1)
    else if (button.matches('.pan-zoom-fit')) fits()
    else actual()
  }, { signal })

  view.addEventListener('keydown', (event) => {
    // The browser's own zoom is held with Control or Command, and a field in the content keeps its keys.
    if (event.target !== view || event.ctrlKey || event.metaKey || event.altKey) return
    const act = { '+': () => step(1), '=': () => step(1), '-': () => step(-1), _: () => step(-1), 0: fits, 1: actual }[event.key]
    if (!act) return
    event.preventDefault()
    act()
  }, { signal })

  /** What the wheel turns about: it holds while the pointer rests, also while the content is too small to scroll. */
  let turned = /** @type {{ x: number, y: number, place: { x: number, y: number } } | null} */ (null)

  /** A zoom by the wheel ends when nothing more has come for a moment. */
  function rest() {
    clearTimeout(resting)
    resting = setTimeout(() => {
      turned = null
      say()
    }, REST)
  }

  view.addEventListener('wheel', (event) => {
    if (!event.ctrlKey && !event.metaKey) return
    event.preventDefault()
    settle()
    fitted = false
    // A line and a page are what some mice count in; one turn never goes further than a quarter.
    const turn = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1)
    const point = { x: event.clientX, y: event.clientY }
    if (!turned || Math.hypot(point.x - turned.x, point.y - turned.y) > SLOP) turned = { ...point, place: under(point) }
    write(limit(zoom * Math.exp(-Math.max(-22, Math.min(22, turn)) / 100)), point, turned.place)
    rest()
  }, { signal, passive: false })

  /** Two fingers, and the pinch of a trackpad in Safari, which sends gestures of its own: what they began from. */
  let pinch = /** @type {{ zoom: number, apart: number, place: { x: number, y: number } } | null} */ (null)

  /** @param {TouchList} touches */
  const hold = ([one, two]) => ({ apart: Math.hypot(one.clientX - two.clientX, one.clientY - two.clientY) || 1, point: { x: (one.clientX + two.clientX) / 2, y: (one.clientY + two.clientY) / 2 } })

  view.addEventListener('touchstart', (event) => {
    if (event.touches.length !== 2) {
      pinch = null
      return
    }
    settle()
    const { apart, point } = hold(event.touches)
    pinch = { zoom, apart, place: under(point) }
  }, { signal, passive: true })

  view.addEventListener('touchmove', (event) => {
    if (!pinch || event.touches.length !== 2) return
    if (event.cancelable) event.preventDefault()
    const { apart, point } = hold(event.touches)
    fitted = false
    write(limit(pinch.zoom * apart / pinch.apart), point, pinch.place)
  }, { signal, passive: false })

  for (const type of ['touchend', 'touchcancel']) {
    view.addEventListener(type, () => {
      if (!pinch) return
      pinch = null
      say()
    }, { signal })
  }

  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
    view.addEventListener(type, (event) => {
      const { scale, clientX: x, clientY: y } = /** @type {Event & { scale: number, clientX: number, clientY: number }} */ (event)
      event.preventDefault()
      // On a phone the same pinch arrives as touches, which have it already.
      if (pinch && pinch.apart) return
      if (type === 'gestureend') {
        pinch = null
        return say()
      }
      if (type === 'gesturestart' || !pinch) {
        settle()
        pinch = { zoom, apart: 0, place: under({ x, y }) }
      }
      fitted = false
      write(limit(pinch.zoom * scale), { x, y }, pinch.place)
    }, { signal, passive: false })
  }

  /** The press that may become a drag: where it began, how far the view was scrolled, and whether it has moved. */
  let press = /** @type {{ id: number, x: number, y: number, left: number, top: number, moved: boolean } | null} */ (null)
  /** Set while the click that ends a drag has yet to come. */
  let dragged = false

  view.addEventListener('pointerdown', (event) => {
    dragged = false
    // A finger scrolls the view by itself. A press on the view's own scroll bar lands past its client box.
    if (event.defaultPrevented || event.pointerType === 'touch' || event.button > 1 || !(event.target instanceof Element)) return
    if (event.target.closest('button, input, select, textarea, summary, label, [contenteditable]:not([contenteditable="false"])')) return
    const box = view.getBoundingClientRect()
    if (event.clientX - box.left - view.clientLeft > view.clientWidth || event.clientY - box.top - view.clientTop > view.clientHeight) return
    // The wheel pressed down asks for the browser's own scrolling, which this is.
    if (event.button === 1) event.preventDefault()
    settle()
    press = { id: event.pointerId, x: event.clientX, y: event.clientY, left: view.scrollLeft, top: view.scrollTop, moved: false }
  }, { signal })

  view.addEventListener('pointermove', (event) => {
    if (!press || event.pointerId !== press.id) return
    // The release was never told: the button is up again.
    if (!event.buttons) return release()
    const x = event.clientX - press.x, y = event.clientY - press.y
    if (!press.moved) {
      if (Math.hypot(x, y) < SLOP) return
      press.moved = true
      view.setPointerCapture?.(event.pointerId)
    }
    view.scrollTo({ left: press.left - x, top: press.top - y, behavior: 'instant' })
  }, { signal })

  function release() {
    dragged = Boolean(press?.moved)
    press = null
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) view.addEventListener(type, () => { if (press) release() }, { signal })

  // A drag selects no words and carries no picture or link away, and the click it ends with opens nothing.
  view.addEventListener('selectstart', (event) => { if (press) event.preventDefault() }, { signal })
  view.addEventListener('dragstart', (event) => { if (press) event.preventDefault() }, { signal })
  view.addEventListener('click', (event) => {
    if (!dragged) return
    dragged = false
    event.preventDefault()
    event.stopPropagation()
  }, { signal, capture: true })

  // In the next frame: the zoom written there changes the size that is watched.
  let watching = 0
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
    cancelAnimationFrame(watching)
    watching = requestAnimationFrame(() => {
      if (frame || pinch || turned) return
      const next = fitted ? whole() : limit(zoom)
      if (next !== zoom) write(next, middle())
    })
  })
  observer?.observe(view)
  observer?.observe(content)

  signal.addEventListener('abort', () => {
    settle()
    clearTimeout(resting)
    cancelAnimationFrame(watching)
    observer?.disconnect()
    content.style.removeProperty('--pan-zoom')
    for (const button of root.querySelectorAll('.pan-zoom-in, .pan-zoom-out')) button.removeAttribute('aria-disabled')
  })

  write(whole(), middle())
  return detach
}
