/**
 * Toast: removes a toast that has left.
 *
 * A toast is a `<dialog>` the page appends to a `toast-region`. The browser and the stylesheet show it, dismiss it
 * and let it run out; none of them takes it out of the document, so a page that appends a toast for each message
 * collects the ones that are gone. This script removes a toast once it has run out, and one that was dismissed once
 * it has left: it waits for the exit the stylesheet plays.
 *
 * It also hands on a close request a toast was given by mistake. A toast is an open dialog, and the browser sends
 * Esc to what opened last: a toast shown while a modal dialog is open stands over it, answers to nothing, and
 * the request ends there, so Esc no longer closes the dialog. While a modal dialog is open, the script lets the
 * toasts take the request for the length of the key (`closedby="closerequest"`), so the browser says which of
 * them it reached, and passes it to what stands under that toast: the popover open in the dialog, or the dialog
 * itself. The toast that held the request leaves with it where the browser will not let it stay.
 *
 * A modal dialog makes everything outside it inert, so a region that has to be used over one is inside it. A toast
 * that region was already showing when the dialog opened stands under the dialog in the browser's list of open
 * dialogs, and a click on it closed a dialog with `closedby="any"`, as a click on a dialog under it does. When a
 * modal dialog that holds the region opens, the script takes `open` off those toasts and sets it again in the same
 * task: nothing is drawn between, so no toast enters again or restarts its clock, and each is listed after the
 * dialog.
 *
 * A toast dismissed with the keys takes focus with it. The browser gives focus back only for a dialog a script
 * showed, and a toast is there from its `open`, so focus fell to the page and the next Tab began at its top: the
 * script gives it back to what had it before the reader went into the region. It does so too for a toast its owner
 * closes or takes out, and for a button that leaves a toast whose words change.
 *
 * And it lets a finger or a pen flick a toast away. A press on a toast, anywhere but on one of its controls, holds
 * the clocks of the region: the script says `aria-busy` on the region, which is what the stylesheet reads, until
 * the press ends. Once the press has moved a few pixels sideways it carries the toast, and the script writes how
 * far to `--toast-swipe` on that toast, in pixels, for the stylesheet to follow, fade and limit. Let go far enough
 * or fast enough, the toast is closed as its own button closes it, with the `close` an owner already hears, and
 * keeps the offset, so the stylesheet knows which way it leaves; let go short of that, the offset is taken away
 * and the toast glides home. A press that goes up or down is the page's scroll, and the browser takes it back
 * (`touch-action` in the stylesheet). A mouse does not swipe: its drag selects the toast's words, it holds the
 * clocks by hovering, and it has the button.
 *
 * It is for a region whose toasts are appended. A page that keeps a toast in its markup and opens it again by
 * setting `open` leaves this script out, and `attach()` does not attach it. An owner that takes its toasts out
 * itself, as a framework's list does, passes `remove: false` and keeps the close request handed on.
 */

import { pressed as byPointer } from './internal.js'

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/** What keeps its own press inside a toast: a swipe does not start on it. */
const controls = 'a[href], button, input, select, textarea, summary, label, [contenteditable]:not([contenteditable="false"]), [tabindex]:not([tabindex="-1"]), [role="button"], [role="link"]'

/** How far a press moves sideways, in pixels, before it is a swipe: less is a tap. */
const slop = 8

/** How far a toast is carried, in pixels, before letting go of it dismisses it. */
const far = 80

/** How fast a flick is, in pixels a millisecond: let go that fast, a toast is dismissed from nearer. */
const fast = 0.5

/** How long, in milliseconds, the places a pointer passed still say how fast it is going. */
const recent = 100

/**
 * @param {HTMLElement} root The element with the `toast-region` class.
 * @param {{ remove?: boolean }} [options]
 *   `remove`: false when the owner takes a toast that has left out of the document itself.
 * @returns {() => void} Removes the listeners. Toasts that are in the region stay.
 */
export function toast(root, { remove: removes = true } = {}) {
  // Listen for how the reader acts from now on, so the first focus this gives back already knows whether it was a press.
  byPointer(root.ownerDocument)
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)

  const toastOf = (/** @type {EventTarget | null} */ target) =>
    /** @type {HTMLDialogElement | null} */ (/** @type {Element | null} */ (target)?.matches?.('.toast') && /** @type {Element} */ (target).parentElement === root ? target : null)

  // A timed toast ends its clock with the animation the stylesheet names.
  root.addEventListener('animationend', (event) => {
    if (removes && /** @type {AnimationEvent} */ (event).animationName === 'toast-expire') toastOf(event.target)?.remove()
  }, { signal })

  const page = root.ownerDocument

  /** What had focus before it came into the region. */
  let origin = /** @type {HTMLElement | null} */ (null)
  /** The toast focus is in, or was in as it fell to the page. */
  let inside = /** @type {HTMLDialogElement | null} */ (null)
  /** What in it had focus last. */
  let at = /** @type {Element | null} */ (null)
  root.addEventListener('focusin', (event) => {
    const from = /** @type {HTMLElement | null} */ (event.relatedTarget)
    if (from && !root.contains(from)) origin = from
    at = /** @type {Element} */ (event.target)
    inside = toastOf(at.closest('.toast'))
  }, { signal })
  root.addEventListener('focusout', (event) => {
    if (event.relatedTarget) inside = null
  }, { signal })

  // A toast its owner closes by taking `open` away, or takes out of the page, says no `close`, and the button with
  // focus may leave with words that change: focus is given back all the same.
  if (typeof MutationObserver === 'function') {
    const observer = new MutationObserver(() => {
      if (inside && (!inside.open || !inside.isConnected || !at?.isConnected)) giveFocusBack(inside)
    })
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] })
    signal.addEventListener('abort', () => observer.disconnect())
  }

  /** Give focus back from a toast that closed with it, unless the page has moved it somewhere of its own. */
  const giveFocusBack = (/** @type {HTMLDialogElement} */ left) => {
    const active = page.activeElement
    if (inside !== left || !(left.contains(active) || !active || active === page.body)) return
    inside = null
    // As the browser gives it back: without scrolling the page, and after a press without the keyboard's ring.
    if (origin?.isConnected) origin.focus(/** @type {FocusOptions} */ ({ preventScroll: true, ...(byPointer(page) ? { focusVisible: false } : {}) }))
  }

  /**
   * The press on a toast, from the pointer going down to its release: the toast, the pointer and where it went
   * down, what the region said of `aria-busy` before, and, once the press carries the toast (`from` is where the
   * carrying began), how far it has carried it and the places it passed last.
   * @type {{ toast: HTMLDialogElement, pointer: number, x: number, y: number, busy: string | null, from: number | null, offset: number, trail: { x: number, at: number }[] } | null}
   */
  let hold = null

  /**
   * Let go of the toast. Every way a press ends comes here, and here alone the hold is cleared: a release, a
   * press the browser took back, one whose release was never heard, a toast closed under the finger and the
   * script removed.
   * @param {boolean} [dismiss] The toast was let go far enough or fast enough: it is closed.
   */
  const letGo = (dismiss = false) => {
    const held = hold
    if (!held) return
    hold = null
    if (held.busy === null) root.removeAttribute('aria-busy')
    else root.setAttribute('aria-busy', held.busy)
    if (held.from === null) return
    // A pointer that is gone has nothing to release.
    try { held.toast.releasePointerCapture(held.pointer) } catch {}
    // Closed, it keeps the offset: which way it was carried is which way the stylesheet lets it leave.
    if (dismiss && held.toast.open) held.toast.close()
    else held.toast.style.removeProperty('--toast-swipe')
  }

  // `close` does not bubble, so it is heard on its way down. The exit starts with the next frame: the toast is
  // removed when what is running on it has finished, and at once where nothing runs. A swiped toast an owner
  // takes out itself, or one opened again before it left, is given back its place instead.
  root.addEventListener('close', (event) => {
    const left = toastOf(event.target)
    if (!left) return
    if (hold?.toast === left) letGo()
    giveFocusBack(left)
    if (!removes && !left.style.getPropertyValue('--toast-swipe')) return
    const settle = () => {
      if (signal.aborted) return
      if (removes && !left.open) left.remove()
      else left.style.removeProperty('--toast-swipe')
    }
    const view = page.defaultView
    const frame = (/** @type {() => void} */ run) => view?.requestAnimationFrame ? view.requestAnimationFrame(run) : setTimeout(run, 0)
    frame(() => {
      const running = left.getAnimations?.() ?? []
      if (running.length) Promise.allSettled(running.map(animation => animation.finished)).then(settle)
      else settle()
    })
  }, { capture: true, signal })

  root.addEventListener('pointerdown', (event) => {
    // A mouse selects a toast's words by dragging over them, and holds the clocks by hovering.
    if (event.pointerType === 'mouse' || event.button !== 0 || !event.isPrimary) return
    // A primary pointer starts afresh: whatever was held before has gone, though its release was never heard.
    letGo()
    const target = /** @type {Element} */ (event.target)
    const pressed = toastOf(target.closest?.('.toast'))
    if (!pressed?.open) return
    const control = target.closest(controls)
    if (control && control !== pressed && pressed.contains(control)) return
    hold = { toast: pressed, pointer: event.pointerId, x: event.clientX, y: event.clientY, busy: root.getAttribute('aria-busy'), from: null, offset: 0, trail: [] }
    root.setAttribute('aria-busy', 'true')
  }, { signal })

  // The moves and the release are heard on the document: a toast its owner takes out under the finger sends none.
  page.addEventListener('pointermove', (event) => {
    if (!hold || event.pointerId !== hold.pointer) return
    // A pen lifted unheard goes on moving over the screen: with nothing pressed, the press is over.
    if (event.pointerType === 'pen' && event.buttons === 0) return letGo()
    if (hold.from === null) {
      const across = Math.abs(event.clientX - hold.x)
      // Not a swipe yet: a few pixels are a tap's, and a press that goes up or down is the page's to scroll.
      if (across < slop || across <= Math.abs(event.clientY - hold.y)) return
      // A press that has selected the toast's words is a selection, and stays one.
      const selection = page.getSelection?.()
      if (selection && !selection.isCollapsed && hold.toast.contains(selection.anchorNode)) return letGo()
      // The toast is carried from where the pointer is now, so it does not jump the pixels the press needed.
      hold.from = event.clientX
      // Capture keeps the pointer the toast's while it is carried. A scripted event has no pointer to capture.
      try { hold.toast.setPointerCapture(event.pointerId) } catch {}
    }
    hold.offset = Math.round(event.clientX - hold.from)
    hold.trail.push({ x: event.clientX, at: event.timeStamp })
    while (hold.trail.length > 1 && event.timeStamp - hold.trail[0].at > recent) hold.trail.shift()
    hold.toast.style.setProperty('--toast-swipe', String(hold.offset))
  }, { signal })

  page.addEventListener('pointerup', (event) => {
    if (!hold || event.pointerId !== hold.pointer) return
    if (hold.from === null) return letGo()
    // How fast the pointer was going as it let go, toward the side the toast stands on: one that stood still
    // before it lifted throws nothing, and one flung back toward the toast's place takes it home.
    const [first] = hold.trail.filter(each => event.timeStamp - each.at <= recent)
    const speed = first && event.timeStamp > first.at ? (event.clientX - first.x) / (event.timeStamp - first.at) : 0
    const toward = speed * Math.sign(hold.offset)
    letGo(toward >= fast || (Math.abs(hold.offset) >= far && toward > -fast))
  }, { signal })

  page.addEventListener('pointercancel', (event) => {
    if (hold && event.pointerId === hold.pointer) letGo()
  }, { signal })
  /** @type {Set<HTMLDialogElement>} The toasts that take a close request for the length of one key. */
  const lent = new Set()
  /** The modal dialogs that are open, in the order of the document. */
  const modals = () => /** @type {HTMLDialogElement[]} */ ([...page.querySelectorAll('dialog[open]')]).filter(each => each.matches(':modal'))
  const giveBack = () => {
    for (const each of lent) each.removeAttribute('closedby')
    lent.clear()
  }

  // Before the browser answers the key: with no modal dialog open a toast holds nothing back, and is left as it is.
  page.addEventListener('keydown', (event) => {
    if (/** @type {KeyboardEvent} */ (event).key !== 'Escape' || !modals().length) return
    for (const each of root.children) {
      if (!each.matches('.toast[open]:not([closedby])')) continue
      each.setAttribute('closedby', 'closerequest')
      lent.add(/** @type {HTMLDialogElement} */ (each))
    }
    // The browser answers a key as soon as its listeners have run, so the next task is after its answer.
    if (lent.size) setTimeout(giveBack, 0)
  }, { capture: true, signal })

  // `cancel` on a toast that was lent the request: it was the last to open, over what the key was meant for.
  root.addEventListener('cancel', (event) => {
    const held = toastOf(event.target)
    if (!held || !lent.has(held)) return
    // The browser lets a page keep a dialog open against a close request only now and then; the toast stays when it does.
    event.preventDefault()
    const popovers = /** @type {HTMLElement[]} */ ([...page.querySelectorAll('[popover]')]).filter(each => each.popover !== 'manual' && each.matches(':popover-open'))
    const popover = popovers[popovers.length - 1]
    if (popover) return popover.hidePopover()
    const open = modals()
    const modal = open[open.length - 1]
    if (!modal || modal.getAttribute('closedby') === 'none') return
    if (modal.requestClose) modal.requestClose()
    else if (modal.dispatchEvent(new Event('cancel', { cancelable: true }))) modal.close()
  }, { capture: true, signal })

  // `toggle` does not bubble either. It is queued after the dialog opened, before the next press can reach a toast.
  page.addEventListener('toggle', (event) => {
    const opened = /** @type {Element} */ (event.target)
    if (/** @type {ToggleEvent} */ (event).newState !== 'open' || opened?.localName !== 'dialog' || !opened.matches(':modal') || !opened.contains(root)) return
    for (const each of root.children) {
      if (!each.matches('.toast[open]')) continue
      each.removeAttribute('open')
      each.setAttribute('open', '')
    }
  }, { capture: true, signal })

  signal.addEventListener('abort', giveBack)
  // Removed under a finger, the script leaves no toast out of its place and no region busy.
  signal.addEventListener('abort', () => letGo())

  return () => controller.abort()
}
