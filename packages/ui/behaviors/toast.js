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
 * It is for a region whose toasts are appended. A page that keeps a toast in its markup and opens it again by
 * setting `open` leaves this script out, and `attach()` does not attach it. An owner that takes its toasts out
 * itself, as a framework's list does, passes `remove: false` and keeps the close request handed on.
 */

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/**
 * @param {HTMLElement} root The element with the `toast-region` class.
 * @param {{ remove?: boolean }} [options]
 *   `remove`: false when the owner takes a toast that has left out of the document itself.
 * @returns {() => void} Removes the listeners. Toasts that are in the region stay.
 */
export function toast(root, { remove: removes = true } = {}) {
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

  // `close` does not bubble, so it is heard on its way down. The exit starts with the next frame: the toast is
  // removed when what is running on it has finished, and at once where nothing runs.
  root.addEventListener('close', (event) => {
    const left = removes ? toastOf(event.target) : null
    if (!left) return
    const remove = () => { if (!signal.aborted && !left.open) left.remove() }
    const view = root.ownerDocument.defaultView
    const frame = (/** @type {() => void} */ run) => view?.requestAnimationFrame ? view.requestAnimationFrame(run) : setTimeout(run, 0)
    frame(() => {
      const running = left.getAnimations?.() ?? []
      if (running.length) Promise.allSettled(running.map(animation => animation.finished)).then(remove)
      else remove()
    })
  }, { capture: true, signal })

  const page = root.ownerDocument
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

  return () => controller.abort()
}
