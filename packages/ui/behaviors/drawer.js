/**
 * Drawer: lets a swiped drawer or sheet go, and gives a sheet's handle its keys.
 *
 * A dialog with `dialog-swipe` is a track that scrolls and snaps, so following a finger, a trackpad or a
 * wheel, the momentum and the fling are the browser's. This script does what scrolling cannot:
 *
 * - It closes the dialog once the panel has gone past the edge it rests on, moved there by the reader: a finger
 *   or a pen the browser took to scroll, a wheel, a mouse drag or a key. A scroll of the browser's own, which
 *   brings a focused or clicked control into view, once carried a menu's panel out of the track and closed it:
 *   the panel goes back to the rest it left instead.
 * - It gives `closedby="any"` back: the track covers the scrim the browser listens on, so a press on the
 *   track beside the panel closes the dialog here.
 * - It lets a mouse drag the panel, which a mouse cannot scroll, by its handle or by any part of it that is
 *   not a control or the scrolled body, and lets it go to the rest it was flung toward or the nearest one.
 * - It writes to `--dialog-scrim` how much of the scrim is left, from 1 down to 0 as the panel leaves.
 * - It opens the panel at its first rest, even where the browser scrolled the focused control into view
 *   while the dialog was still sliding in.
 * - In a sheet with `dialog-detents`, it opens the sheet at half height, and the handle moves it between half
 *   and full height: a press, Enter or Space goes to the other one, ArrowUp grows it and ArrowDown shrinks
 *   it. `aria-expanded` on the handle says whether the sheet is at full height.
 *
 * On every dialog it is attached to, swiped or not, a dialog opened by a press gives the control the browser
 * focused its focus again without the keyboard's ring, which Safari draws on it after a tap. A text field keeps
 * its ring, which says where typing goes. Opened by a key, the ring shows where focus went. A link to a place on
 * the page outside the dialog, as in a drawer of a page's links, closes the dialog, so the place is not left
 * under it; a link to a place inside the dialog only scrolls it.
 *
 * Escape, the close buttons and the focus that returns to the trigger stay the browser's. Attached to a
 * dialog without `dialog-swipe` it does nothing else, so a framework component may attach it to every dialog.
 */
import { inPage, pressed as byPointer } from './internal.js'

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/** Where a mouse press stays what it is instead of taking hold of the panel. */
const controls = 'a[href], button, input, select, textarea, label, summary, [contenteditable]:not([contenteditable="false"]), [tabindex], .dialog-body'

/** A field whose ring says where typing goes, so it keeps it. */
const fields = 'input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="reset"], [type="image"], [type="range"], [type="color"], [type="file"]), textarea, [contenteditable]:not([contenteditable="false"])'

/** Where a key is the control's own, not a scroll of the track. */
const typed = 'a[href], button, input, select, textarea, summary, [contenteditable]:not([contenteditable="false"])'

/** The keys that scroll what has focus. */
const scrolls = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' ']

/** How far a mouse moves before a press is a drag, in pixels. */
const slop = 4

/** How far ahead a fling is carried when the rest it lands on is chosen, in milliseconds of its speed. */
const carry = 200

/** How long a pointer may stand still before it lets go and still throw the panel, in milliseconds. */
const pause = 80

/** How long the track must stand still to have settled, where the browser has no `scrollend`. */
const still = 120

/**
 * @param {HTMLDialogElement} root The dialog with the `dialog` class.
 * @returns {() => void} Removes everything the behavior added.
 */
export function drawer(root) {
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)

  /** @type {IntersectionObserver | undefined} */
  let watching
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer
  /**
   * Whether the reader has moved the track since the panel last stood at a rest, and where that was. Only a
   * reader's move lets the panel go; it is forgotten once the panel rests in view again.
   */
  let moved = false
  let rested = 0
  /** Fingers on the track: a finger that holds still is still moving the track when it moves again. */
  let fingers = 0

  const swiping = () => root.classList.contains('dialog-swipe')
  const panel = () => /** @type {HTMLElement | null} */ (root.querySelector('.dialog-panel'))
  const detents = () => !root.classList.contains('dialog-drawer') && root.classList.contains('dialog-detents')
  const handle = () => /** @type {HTMLElement | null} */ (detents() ? root.querySelector('.dialog-handle') : null)

  /**
   * The way the panel leaves, on the screen: down for a sheet; for a drawer, toward the edge it rests on.
   * @returns {{ x: number, y: number }}
   */
  const away = () => {
    if (!root.classList.contains('dialog-drawer')) return { x: 0, y: 1 }
    const rtl = getComputedStyle(root).direction === 'rtl'
    return { x: root.classList.contains('dialog-drawer-start') === rtl ? 1 : -1, y: 0 }
  }

  /**
   * Where the panel is and where it may rest, as distances it has moved away from its open rest.
   * @returns {{ now: number, rests: number[] } | undefined}
   */
  const measure = () => {
    const own = panel()
    if (!own) return undefined
    const { x, y } = away()
    const track = root.getBoundingClientRect()
    const box = own.getBoundingClientRect()
    const style = getComputedStyle(own)
    const size = y ? box.height : box.width
    if (!size) return undefined
    const margin = parseFloat(y ? style.marginBottom : x > 0 ? style.marginRight : style.marginLeft) || 0
    const now = y ? box.bottom + margin - track.bottom : x > 0 ? box.right + margin - track.right : track.left - box.left + margin
    const rests = [0, size + 2 * margin]
    if (detents()) {
      const shown = parseFloat(getComputedStyle(own, '::before').blockSize)
      if (shown > 0 && shown < size) rests.splice(1, 0, size - shown)
    }
    return { now, rests }
  }

  /**
   * Move the panel to a rest, as far from its open rest as given.
   * @param {number} rest
   * @param {ScrollBehavior} [behavior] `auto` leaves it to the stylesheet, which is smooth without reduced motion.
   */
  const go = (rest, behavior = 'auto') => {
    const found = measure()
    if (!found) return
    const { x, y } = away()
    const by = rest - found.now
    root.scrollBy?.({ left: -x * by, top: -y * by, behavior })
  }

  /** @param {boolean} full */
  const say = (full) => handle()?.setAttribute('aria-expanded', String(full))

  /** After the track has settled, say where the sheet rests, and remember the rest it stands at in view. */
  const settled = () => {
    const found = measure()
    if (!found) return
    if (handle()) say(found.now < 1)
    const at = found.rests.find(each => Math.abs(each - found.now) < 1)
    if (at === undefined || at === found.rests.at(-1) || fingers) return
    rested = at
    moved = false
  }

  /**
   * How much of the scrim is left: all of it down to the last rest before the panel is gone, then thinning
   * to nothing as the panel leaves.
   */
  const thin = () => {
    const found = measure()
    if (!found) return
    const gone = /** @type {number} */ (found.rests.at(-1))
    const last = /** @type {number} */ (found.rests.at(-2))
    const left = Math.min(1, Math.max(0, (gone - found.now) / (gone - last)))
    root.style.setProperty('--dialog-scrim', String(Math.round(left * 1000) / 1000))
  }

  /** Close the dialog once the panel has gone from the track, by any way it went. */
  const watch = () => {
    watching?.disconnect()
    const own = panel()
    if (!own || typeof IntersectionObserver !== 'function') return
    const least = .01
    let seen = false
    watching = new IntersectionObserver((entries) => {
      const ratio = entries.at(-1)?.intersectionRatio ?? 0
      if (ratio >= least) seen = true
      else if (!seen || !root.open || !swiping()) return
      else if (moved) root.close()
      // Carried out by a scroll of the browser's own: it comes back to where it rested.
      else go(rested, 'instant')
    }, { root, threshold: [least] })
    watching.observe(own)
  }

  // Listen for how the reader acts from now on, so the first opening already knows whether it was a press.
  byPointer(root.ownerDocument)

  /**
   * Opened by a press, the control the browser focused takes focus again without the ring. Focusing it again
   * alone keeps the ring it has, so it lets focus go first; the browser has already chosen it, and nothing
   * scrolls.
   */
  const quiet = () => {
    const focused = root.ownerDocument.activeElement
    if (!root.open || !focused || focused === root || !root.contains(focused) || !byPointer(root.ownerDocument)) return
    if (!focused.matches(':focus-visible') || focused.matches(fields)) return
    const control = /** @type {HTMLElement} */ (focused)
    control.blur()
    control.focus(/** @type {FocusOptions} */ ({ focusVisible: false, preventScroll: true }))
  }

  // A dialog that opens again starts with all its scrim, before its first frame where `beforetoggle` is known.
  // Its focus is quieted as soon as the browser has given it, where a script opened it, and at `toggle` otherwise.
  root.addEventListener('beforetoggle', (event) => {
    if (/** @type {ToggleEvent} */ (event).newState !== 'open') return
    root.style.removeProperty('--dialog-scrim')
    queueMicrotask(quiet)
  }, { signal })

  root.addEventListener('toggle', (event) => {
    if (/** @type {ToggleEvent} */ (event).newState === 'open') quiet()
    if (/** @type {ToggleEvent} */ (event).newState !== 'open' || !swiping()) {
      watching?.disconnect()
      return
    }
    root.style.removeProperty('--dialog-scrim')
    moved = false
    fingers = 0
    watch()
    // The panel opens at its first rest: half height in a sheet with detents, open otherwise. A browser that
    // scrolls the focused control into view while the dialog still slides in may have moved it away.
    const found = measure()
    rested = found && found.rests.length > 2 ? found.rests[1] : 0
    if (found) go(rested, 'instant')
    // A sheet too short for a half rest opens, and stays, at full height.
    if (handle()) say(Boolean(found && found.rests.length < 3))
  }, { signal })

  // What moves the track for the reader. A tap that ends as a click is none of them: a finger the browser takes
  // to scroll is cancelled as a pointer, and a mouse moves the panel only through the drag below.
  root.addEventListener('pointercancel', (event) => { if (event.pointerType !== 'mouse') moved = true }, { signal })
  root.addEventListener('wheel', () => { moved = true }, { signal, passive: true })
  // A key scrolls the track only where no control takes it: Space on a button presses the button.
  root.addEventListener('keydown', (event) => {
    if (!scrolls.includes(event.key) || /** @type {Element} */ (event.target).closest?.(typed)) return
    moved = true
  }, { signal })
  root.addEventListener('touchstart', (event) => { fingers = event.touches.length }, { signal, passive: true })
  for (const type of ['touchend', 'touchcancel']) {
    root.addEventListener(type, (event) => {
      fingers = /** @type {TouchEvent} */ (event).touches.length
      // A finger let go of a still track: nothing scrolls after it, so the track has settled once it stays still.
      if (fingers) return
      clearTimeout(timer)
      timer = setTimeout(settled, still)
    }, { signal, passive: true })
  }

  root.addEventListener('scroll', () => {
    if (!swiping()) return
    thin()
    clearTimeout(timer)
    timer = setTimeout(settled, still)
  }, { signal })
  root.addEventListener('scrollend', () => {
    clearTimeout(timer)
    if (swiping()) settled()
  }, { signal })

  /** What a press began on, so that a drag let go of over the scrim is not a press on it. @type {EventTarget | null} */
  let pressed = null
  /**
   * A mouse drag under way. `way` is the way the panel leaves, read once as it begins: each move scrolls the
   * track and the scrim is written on the dialog as it scrolls, so asking the dialog's direction again on the
   * next move would make the browser work its style out again on every move.
   * @type {{ id: number, x: number, y: number, last: number, at: number, speed: number, moved: boolean, grip: Element | null, way: { x: number, y: number } } | null}
   */
  let drag = null
  /** A handle that was dragged is not pressed when the drag ends. */
  let dragged = false

  root.addEventListener('pointerdown', (event) => {
    pressed = event.target
    if (!swiping() || event.pointerType !== 'mouse' || event.button !== 0) return
    const target = /** @type {Element} */ (event.target)
    const own = panel()
    if (!own?.contains(target)) return
    const grip = target.closest('.dialog-handle')
    // Asked inside the panel only: a dialog given tabindex="-1" to take focus is not a control the press is on.
    const control = target.closest(controls)
    if (!grip && control && own.contains(control)) return
    // No text is selected and no focus moves; the panel is still :active, which stops the snapping.
    event.preventDefault()
    own.setPointerCapture?.(event.pointerId)
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, last: 0, at: event.timeStamp, speed: 0, moved: false, grip, way: away() }
  }, { signal })

  root.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return
    const { x, y } = drag.way
    // How far the pointer has carried the panel away from where it took hold.
    const along = x * (event.clientX - drag.x) + y * (event.clientY - drag.y)
    if (!drag.moved && Math.abs(along) < slop) return
    drag.moved = true
    moved = true
    const by = along - drag.last
    const elapsed = event.timeStamp - drag.at
    if (elapsed > 0) drag.speed = drag.speed * .2 + (by / elapsed) * .8
    drag.last = along
    drag.at = event.timeStamp
    root.scrollBy?.({ left: -x * by, top: -y * by, behavior: 'instant' })
  }, { signal })

  /** @param {PointerEvent} event */
  const release = (event) => {
    if (!drag || event.pointerId !== drag.id) return
    const { moved, speed, grip, at } = drag
    drag = null
    if (!moved) return
    // Only a release is followed by the click that would press the handle; a drag the browser took back, or
    // lost, is followed by none, and the next press of the handle, by a key too, must not be swallowed.
    dragged = Boolean(grip) && event.type === 'pointerup'
    const found = measure()
    if (!found) return
    // A pointer that stood still before it let go throws nothing.
    const thrown = event.type === 'pointerup' && event.timeStamp - at < pause ? speed * carry : 0
    const aim = found.now + thrown
    const rest = found.rests.reduce((best, each) => Math.abs(each - aim) < Math.abs(best - aim) ? each : best)
    // After the frame the panel is let go of in, when the track snaps again, so this scroll is the last word.
    requestAnimationFrame(() => { if (!signal.aborted) go(rest) })
  }
  root.addEventListener('pointerup', release, { signal })
  root.addEventListener('pointercancel', release, { signal })
  // Capture lost without a release, as when the dialog closes under the drag, ends the drag too: a mouse that
  // came back with its button up must not carry the panel.
  root.addEventListener('lostpointercapture', release, { signal })

  root.addEventListener('click', (event) => {
    if (!swiping()) return
    const grip = handle()
    if (grip && /** @type {Element} */ (event.target).closest?.('.dialog-handle') === grip) {
      if (dragged) return void (dragged = false)
      const found = measure()
      // A sheet too short for a half rest stays at full height, and its handle goes on saying so.
      if (found && found.rests.length < 3) return
      const full = grip.getAttribute('aria-expanded') === 'true'
      say(!full)
      if (found) go(full ? found.rests[1] : 0)
      return
    }
    dragged = false
    if (event.target === root && pressed === root && root.getAttribute('closedby') === 'any') root.close()
  }, { signal })

  // A link to a place on the page outside the dialog: the dialog closes before the browser goes there.
  root.addEventListener('click', (event) => {
    const place = inPage(event)
    if (place && !root.contains(place) && root.open) root.close()
  }, { signal })

  root.addEventListener('keydown', (event) => {
    const grip = handle()
    if (!grip || event.target !== grip || !swiping() || event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    const found = measure()
    if (found && found.rests.length < 3) return
    const full = event.key === 'ArrowUp'
    say(full)
    if (found) go(full ? 0 : found.rests[1])
  }, { signal })

  // Heard however the behavior ends: by its detach, or by attaching again, which aborts this one.
  signal.addEventListener('abort', () => {
    clearTimeout(timer)
    watching?.disconnect()
    // The scrim it wrote goes with it: attached again, or not at all, the dialog does not keep a stale one.
    root.style.removeProperty('--dialog-scrim')
    if (attached.get(root) === controller) attached.delete(root)
  })

  if (root.open && swiping()) watch()

  return () => controller.abort()
}
