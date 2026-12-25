/**
 * Hold: a button that acts once it has been held down, and never on a click.
 *
 * A finger, the pointer's main button, Enter or Space starts the hold; after `--hold-duration`, which the
 * stylesheet's fill reads too, the root dispatches one bubbling `hold` event. Letting go before then, leaving the
 * button, a scroll that takes the finger, a blur, a window that loses focus or a page that is hidden ends it, and
 * nothing has happened.
 *
 * Holding is not something everyone can do, so there is a second way with the same weight: a short press arms the
 * button. It shows its second `hold-label`, "Press again to delete", the `hold-status` after it announces the same
 * words, and the next press dispatches the event. There is no time limit on that press; Escape, a press elsewhere or
 * leaving the button puts it back. A press within half a second of the first is taken for a double click and does
 * not count. The click a screen reader or voice control sends arms the button the same way.
 *
 * When the hold comes round the key or the finger is still down, and the page may have moved the focus or put another
 * button in the place of this one. What is left of that press, the repeats of the key and the click a browser makes
 * of a finger, is taken here until it is let go, even when the page has removed the button and detached it by then.
 *
 * The behavior sets `--hold-progress` to 1 while the button is held, `hidden` on the label that is not said, and the
 * status. The page listens for `hold`: without the script a press does nothing, which is the safe way to fail.
 */

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/** A second press sooner than this after the first is a double click, not an answer. */
const twice = 500

/**
 * @param {string} time A CSS time: `1.2s` or `800ms`.
 * @returns {number} Milliseconds; 1200 when it is not a time.
 */
function milliseconds(time) {
  const value = Number.parseFloat(time)
  if (!Number.isFinite(value)) return 1200
  return time.trim().endsWith('ms') ? value : value * 1000
}

/**
 * @param {HTMLButtonElement} root The button with the `hold` class.
 * @returns {() => void} Removes the listeners and puts the button back at rest.
 */
export function hold(root) {
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)
  const page = root.ownerDocument
  const [first, second] = root.querySelectorAll('.hold-label')
  const next = root.nextElementSibling
  const status = next?.classList.contains('hold-status') ? next : null
  let timer = 0
  /** The key that holds the button, or an empty string. */
  let key = ''
  /** A finger or a pen made the last press, not a mouse. */
  let touch = false
  /** The press of a pointer has been answered: the click it may end with is not another press. */
  let answered = false
  let armed = false
  let armedAt = 0

  const disabled = () => root.matches(':disabled, [aria-disabled="true"], [aria-busy="true"]')

  /** @param {boolean} on Whether one more press is what the button waits for. */
  const arm = (on) => {
    if (armed === on) return
    armed = on
    armedAt = performance.now()
    if (first && second) {
      first.toggleAttribute('hidden', on)
      second.toggleAttribute('hidden', !on)
    }
    if (status) status.textContent = on ? (second?.textContent ?? '').trim() : ''
  }

  const act = () => {
    arm(false)
    // Held or pressed twice, a finger still has its click to come.
    if (answered && touch) finger()
    root.dispatchEvent(new CustomEvent('hold', { bubbles: true }))
  }

  const start = () => {
    clearTimeout(timer)
    answered = false
    root.style.setProperty('--hold-progress', '1')
    timer = window.setTimeout(() => {
      timer = 0
      // It may have been disabled, or taken off the page, while it was held.
      if (disabled() || !root.isConnected) return stop()
      answered = !key
      act()
      // A button the page disables on the spot is not told when it is let go.
      if (disabled()) stop()
    }, milliseconds(getComputedStyle(root).getPropertyValue('--hold-duration')))
  }

  const stop = () => {
    clearTimeout(timer)
    timer = 0
    key = ''
    root.style.removeProperty('--hold-progress')
  }

  /** A press that did not come round: the first arms the button, which needs the words to say so, the next one acts. */
  const press = () => {
    if (disabled()) return
    if (!armed) arm(Boolean(second))
    else if (performance.now() - armedAt >= twice) act()
  }

  /** Takes the click of the finger that made it act: it would land on whatever stands there once the page has answered. */
  const finger = () => {
    const end = new AbortController()
    root.addEventListener('touchend', (event) => {
      end.abort()
      if (event.cancelable) event.preventDefault()
    }, { signal: end.signal })
    for (const type of ['touchcancel', 'pointerdown']) root.addEventListener(type, () => end.abort(), { signal: end.signal })
  }

  /**
   * Follows a key from its press to its release, wherever the focus goes in between.
   * @param {string} held
   */
  const follow = (held) => {
    const end = new AbortController()
    page.addEventListener('keydown', (event) => {
      if (event.key !== held) return
      // The release was lost, to another window perhaps, and this is a press of its own.
      if (!event.repeat) return end.abort()
      event.preventDefault()
      event.stopPropagation()
    }, { signal: end.signal, capture: true })
    page.addEventListener('keyup', (event) => {
      if (event.key !== held) return
      end.abort()
      // Firefox clicks when Space is let go, whatever became of its press.
      event.preventDefault()
      if (key !== held) return
      const early = timer !== 0
      stop()
      if (early) press()
    }, { signal: end.signal, capture: true })
  }

  root.addEventListener('pointerdown', (event) => {
    // Control with a click is the other button on a Mac.
    if (event.button !== 0 || event.ctrlKey || !event.isPrimary || disabled()) return
    // A finger is captured by what it lands on, and would never be told to leave it.
    if (root.hasPointerCapture?.(event.pointerId)) root.releasePointerCapture(event.pointerId)
    key = ''
    touch = event.pointerType === 'touch' || event.pointerType === 'pen'
    start()
  }, { signal })

  // Not on the click: a finger that stayed for half a second ends in none, and its press would go unanswered.
  root.addEventListener('pointerup', (event) => {
    const early = timer !== 0 && event.isPrimary
    stop()
    if (!early) return
    answered = true
    press()
  }, { signal })
  for (const type of ['pointerleave', 'pointercancel', 'blur']) root.addEventListener(type, stop, { signal })
  page.defaultView?.addEventListener('blur', stop, { signal })
  page.addEventListener('visibilitychange', stop, { signal })

  // A long press of a finger or a pen asks for the page's menu in the middle of the hold.
  root.addEventListener('contextmenu', (event) => {
    if (touch && (timer || answered)) event.preventDefault()
    else stop()
  }, { signal })

  root.addEventListener('click', (event) => {
    // A submit button would send its form on a plain click.
    event.preventDefault()
    // A click that no pointer made, from a screen reader or voice control, is a press of its own.
    if (answered && event.detail) answered = false
    else press()
  }, { signal })

  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && (armed || timer)) {
      event.preventDefault()
      stop()
      return arm(false)
    }
    if ((event.key !== 'Enter' && event.key !== ' ') || event.ctrlKey || event.metaKey || event.altKey) return
    // The browser would click on its own: at once on Enter, on release on Space.
    event.preventDefault()
    if (event.repeat || key || disabled()) return
    key = event.key
    follow(key)
    start()
  }, { signal })

  // Leaving the button takes the question back. Safari does not focus a button that is clicked, so a press elsewhere counts too.
  root.addEventListener('blur', () => arm(false), { signal })
  page.addEventListener('pointerdown', (event) => {
    if (!event.composedPath().includes(root)) arm(false)
  }, { signal })

  signal.addEventListener('abort', () => {
    stop()
    arm(false)
    if (attached.get(root) === controller) attached.delete(root)
  })
  return () => controller.abort()
}
