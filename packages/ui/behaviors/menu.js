/**
 * Menu: the keys of a popover of actions, and a menu that opens at the pointer.
 *
 * Without script a menu is a popover of buttons and links, and it is complete: the browser opens and closes
 * it, Tab moves through the items and Esc returns focus to the button. `menu(root)` adds the keys of a
 * menu. When the menu opens, focus moves to its first item, or, where the menu begins with radios, to the one
 * that is checked; the arrow keys, Home, End and typed letters
 * move focus through the items, skipping hidden and disabled ones; Tab closes the menu. An item with a
 * submenu opens it with the arrow that points into it, and the opposite arrow or Escape closes the submenu
 * and returns to that item. A submenu is a menu: attach the behavior to it too.
 *
 * The items may change while the menu is open. When the one with focus is removed, hidden or disabled, focus moves
 * to the item beside it, and a menu that opened empty, its items on their way, takes focus when they arrive.
 *
 * Items stay native. A button, a link, and the checkbox or radio of a label item run with Enter and Space, so the
 * script sets no state: on a checkbox and a radio, which answer Space alone and would send a form with Enter, it
 * makes Enter the same press. It adds no roles either: `role="menu"` and
 * `role="menuitem"` are the author's to write, together with this behavior. A link closes the menu by leaving
 * the page; a link to a place on the same page leaves nothing, so the behavior closes the whole menu for it.
 *
 * An item may open a dialog, with `commandfor` and `command="show-modal"` or from the page's script. The dialog
 * closes the menu under it, and when the dialog closes the browser has only the hidden item to give focus back
 * to, so focus falls to the page: the behavior gives it to what the menu was opened from, its button.
 *
 * `contextMenu(target, menu)` opens a `menu-context` for a target: at the pointer on a right click or a
 * long press, and at the target from the keyboard.
 */
import { enabled, inPage, isOpen, pressed, treeOf, typeahead } from './internal.js'

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()
/** @type {WeakMap<Element, AbortController>} */
const targets = new WeakMap()
/**
 * What each menu was opened from: the button the browser names, or what had focus as it opened.
 * @type {WeakMap<Element, HTMLElement>}
 */
const openers = new WeakMap()

/**
 * Where focus goes back to for a menu: what its outermost level was opened from, a submenu's own opener being
 * an item that is hidden with the menu, or else the first control of the page that opens that level.
 * @param {HTMLElement} root
 * @returns {HTMLElement | null}
 */
function openerOf(root) {
  let outer = root
  for (let up = root.parentElement?.closest('.menu'); up; up = up.parentElement?.closest('.menu')) outer = /** @type {HTMLElement} */ (up)
  const opener = openers.get(outer)
  if (opener?.isConnected) return opener
  if (!outer.id) return null
  const points = (/** @type {Element} */ each) => (each.getAttribute('popovertarget') === outer.id && each.getAttribute('popovertargetaction') !== 'hide') || each.getAttribute('commandfor') === outer.id
  return /** @type {HTMLElement | undefined} */ ([...treeOf(outer).querySelectorAll('[popovertarget], [commandfor]')].find((each) => points(each) && !outer.contains(each))) ?? null
}

/**
 * Where the keys start in a menu that opens: its first item. A menu that begins with a choice of one, a list of
 * orders or of themes, starts on the item that is chosen, as a select does, so the keys leave from where the
 * reader is. Radios further down, under actions, leave the first action where a reader expects it.
 * @param {Element[]} items The items the keys may land on.
 * @param {(item: Element) => HTMLElement} control What takes focus in an item.
 */
function startOf(items, control) {
  const [first] = items
  const radio = first && /** @type {HTMLInputElement} */ (control(first))
  if (!radio?.matches('input[type="radio"]') || !radio.name) return first
  return items.find((item) => {
    const each = /** @type {HTMLInputElement} */ (control(item))
    return each.matches('input[type="radio"]') && each.checked && each.name === radio.name && each.form === radio.form
  }) ?? first
}

/**
 * @param {HTMLElement} root The element with the `menu` class and the popover attribute.
 * @returns {() => void} Removes everything the behavior added.
 */
export function menu(root) {
  // Listen for how the reader acts from now on, so the first opening already knows whether it was a press.
  pressed(root.ownerDocument)
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)

  /** What has focus: in the shadow root the menu stands in, or else in the page. */
  const focused = () => /** @type {HTMLElement | null} */ (treeOf(root).activeElement ?? root.ownerDocument.activeElement)

  const seek = typeahead()
  /**
   * What takes focus in an item: the item, or the checkbox or radio inside a label item.
   * @param {Element} item
   */
  const control = (item) => /** @type {HTMLElement} */ (item.querySelector('.menu-input') ?? item)
  /** The items of this menu, the items of a submenu being that submenu's. */
  const own = () => [...root.querySelectorAll('.menu-item')].filter((item) => item.closest('.menu') === root)
  /** Whether an item is drawn: one a class leaves out at this width takes no focus, so the keys would stop at it. */
  const drawn = (/** @type {Element} */ item) => item.checkVisibility?.() ?? true
  /** The items of this menu the keys may land on. */
  const items = () => own().filter((item) => enabled(item) && enabled(control(item)) && drawn(item))
  /** The item focus starts on as this menu opens. */
  const start = () => startOf(items(), control)
  /**
   * The item the keys land on a step from another, wrapping at the ends. Counted from where that one stands
   * among all of them, so an item a press focused that the keys pass over, one with aria-disabled, goes to
   * its neighbours and not to an end.
   * @param {Element} from @param {1 | -1} by
   */
  const beside = (from, by) => {
    const all = own()
    const at = all.indexOf(from)
    const list = items()
    const ring = [...all.slice(at + 1), ...all.slice(0, at)].filter((item) => list.includes(item))
    return by > 0 ? ring[0] : ring.at(-1)
  }

  /** The item that has focus, and the items as they stood while it had it. @type {Element | null} */
  let held = null
  /** @type {Element[]} */
  let order = []
  /** What had focus as a menu with no item in it opened. @type {Element | null | undefined} */
  let waiting
  root.addEventListener('focusin', (event) => {
    const item = /** @type {Element} */ (event.target).closest('.menu-item')
    held = item?.closest('.menu') === root ? item : null
    waiting = undefined
  }, { signal })

  // Watched while the menu is open. An item that leaves, or can no longer be focused, takes focus with it, and the
  // keys would go nowhere: the browser closes nothing and moves focus to the page.
  const observer = typeof MutationObserver === 'function' ? new MutationObserver(() => {
    if (!isOpen(root)) return
    const before = order
    order = own()
    const active = focused()
    const lost = !active || active === root.ownerDocument.body
    const list = items()
    let to
    if (waiting !== undefined) {
      if (active === waiting || lost) to = start()
    } else if (held && (lost || held.contains(active)) && !(root.contains(held) && enabled(control(held)) && !held.closest('[hidden]'))) {
      const at = before.indexOf(held)
      to = [...before.slice(at + 1), ...before.slice(0, Math.max(at, 0)).reverse()].find((item) => list.includes(item)) ?? list[0]
      // With no item left, the next one to arrive takes focus.
      if (!to) waiting = null
    }
    if (to) control(to).focus(/** @type {FocusOptions} */ ({ focusVisible: !pressed(root.ownerDocument) }))
  }) : undefined
  const watch = () => {
    observer?.disconnect()
    if (!isOpen(root)) return
    order = own()
    observer?.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'disabled'] })
  }
  signal.addEventListener('abort', () => observer?.disconnect())
  watch()

  root.addEventListener('toggle', (event) => {
    if (event.target !== root) return
    const document = root.ownerDocument
    const active = focused()
    held = null
    watch()
    if (!isOpen(root)) return
    // What the menu was opened from is kept for the way back. The browser names the button; a menu that script
    // opened, a context menu, has what had focus.
    const source = /** @type {ToggleEvent & { source?: Element | null }} */ (event).source ?? (active && active !== document.body && !root.contains(active) ? active : null)
    if (source) openers.set(root, /** @type {HTMLElement} */ (source))
    else openers.delete(root)
    // An item with autofocus has taken focus as the browser opened the menu: it keeps it, as an action with
    // autofocus does in a coachmark and as focus already inside a panel does.
    if (root.contains(active)) {
      const item = active?.closest('.menu-item')
      held = item?.closest('.menu') === root ? item : null
      return
    }
    const first = start()
    // Nothing to focus yet: what has it now keeps it until an item arrives.
    waiting = first ? undefined : active
    // Opened by a press, the first item takes focus for the keys that may follow without a ring: Safari would
    // otherwise draw the keyboard's ring on it after a tap. Opened by a key, the ring shows where focus went.
    if (first) control(first).focus(/** @type {FocusOptions} */ ({ focusVisible: !pressed(document) }))
  }, { signal })

  // A dialog that an item opens closes the menu under it. When that dialog closes, the browser gives focus back
  // to what had it: the item, which is hidden with its menu, so focus falls to the page; in Safari a press on
  // the item has dropped focus before that. It goes to what the menu was opened from instead, unless the page
  // has moved it somewhere of its own by then. The dialog opens once the click has been heard everywhere, by the
  // item's command or by the page's script, and takes focus as it does: that is how it is known. A dialog that
  // the menu or its opener stands in is not one an item opened.
  root.addEventListener('click', (event) => {
    const item = /** @type {Element} */ (event.target).closest?.('.menu-item')
    if (item?.closest('.menu') !== root) return
    setTimeout(() => {
      const document = root.ownerDocument
      const dialog = focused()?.closest('dialog')
      const back = dialog && !signal.aborted ? openerOf(root) : null
      if (!dialog || !back || dialog.contains(root) || dialog.contains(back)) return
      dialog.addEventListener('close', () => {
        const now = focused()
        if (now && now !== document.body && !dialog.contains(now) && !root.contains(now)) return
        // As the browser gives it back: without scrolling the page, and after a press without the keyboard's ring.
        back.focus(/** @type {FocusOptions} */ ({ preventScroll: true, ...(pressed(document) ? { focusVisible: false } : {}) }))
      }, { once: true, signal })
    })
  }, { signal })

  root.addEventListener('keydown', (event) => {
    // Tab is not prevented: the menu closes, focus returns to its button, and Tab moves on from there.
    // A menu closes on a Tab from its submenu too.
    if (event.key === 'Tab') {
      if (isOpen(root)) root.hidePopover()
      return
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return
    // Escape in a submenu closes that level and returns to the item that opened it. Left to the browser, the
    // submenu closed but focus fell to the page, out of the menu still open: the next key went nowhere. A
    // deeper submenu that closed itself has prevented the key, so one press closes one level.
    if (event.key === 'Escape') {
      if (event.defaultPrevented || !root.matches('.menu-sub') || !isOpen(root)) return
      event.preventDefault()
      const opener = root.previousElementSibling
      root.hidePopover()
      if (opener?.matches('.menu-item')) control(opener).focus()
      return
    }
    const current = /** @type {Element} */ (event.target).closest('.menu-item')
    if (current?.closest('.menu') !== root) return

    // The Enter that opened the menu goes on repeating while it is held, and focus has moved to the first item by
    // then: a repeat runs nothing, or a long press of the key would run an action the reader never saw.
    if (event.key === 'Enter' && event.repeat) {
      event.preventDefault()
      return
    }

    // Enter does nothing to a checkbox or a radio by itself, and sends the form around the menu.
    const input = control(current)
    if (event.key === 'Enter' && input.matches('.menu-input')) {
      event.preventDefault()
      if (enabled(current)) input.click()
      return
    }

    // The arrow that points into a submenu follows the direction of the text.
    const rtl = getComputedStyle(root).direction === 'rtl'
    const into = rtl ? 'ArrowLeft' : 'ArrowRight'
    const out = rtl ? 'ArrowRight' : 'ArrowLeft'
    const sub = current.nextElementSibling
    if (event.key === into && current.getAttribute('aria-haspopup') === 'menu' && sub?.matches('.menu-sub') && enabled(current)) {
      event.preventDefault()
      // The submenu's own behavior moves focus to its first item as it opens. One already open, from a press
      // or a hover, opens no more: focus is moved into it here.
      if (!isOpen(sub)) /** @type {HTMLElement} */ (sub).showPopover({ source: control(current) })
      else {
        const first = startOf([...sub.querySelectorAll('.menu-item')].filter((item) => item.closest('.menu') === sub && enabled(item) && enabled(control(item)) && drawn(item)), control)
        if (first) control(first).focus()
      }
      return
    }
    const opener = root.previousElementSibling
    if (event.key === out && root.matches('.menu-sub') && isOpen(root)) {
      event.preventDefault()
      root.hidePopover()
      if (opener?.matches('.menu-item')) control(opener).focus()
      return
    }

    // A radio answers these two on its own, by checking the next one in its group. In a menu they open and close
    // submenus and choose nothing.
    if (event.key === into || event.key === out) {
      if (control(current).matches('input[type="radio"]')) event.preventDefault()
      return
    }

    const list = items()
    let to
    switch (event.key) {
      case 'ArrowDown': to = beside(current, 1); break
      case 'ArrowUp': to = beside(current, -1); break
      case 'Home': to = list[0]; break
      case 'End': to = list.at(-1); break
      default:
        to = seek(event, list, current)
        if (!to) return
    }
    event.preventDefault()
    if (to) control(to).focus()
  }, { signal })

  // A link to a place on this page moves the page under the menu and would leave it open there: the whole menu
  // closes, from its outermost level, and the browser then goes to the place.
  root.addEventListener('click', (event) => {
    const link = /** @type {Element} */ (event.target).closest?.('a[href]')
    if (link?.closest('.menu') !== root || !inPage(event)) return
    /** @type {HTMLElement} */
    let outer = root
    for (let up = root.parentElement?.closest('.menu'); up; up = up.parentElement?.closest('.menu')) outer = /** @type {HTMLElement} */ (up)
    if (isOpen(outer)) outer.hidePopover()
  }, { signal })

  return () => controller.abort()
}

/** How long a finger is held still for a context menu, in milliseconds, and how far it may drift, in pixels. */
const longPress = 500
const slop = 10

/**
 * A context menu. On `contextmenu`, which a right click and a long press send, and on a finger held still for
 * half a second, which iOS sends nothing for, the browser's own menu is
 * prevented, the pointer's place is passed to the stylesheet in `--menu-x` and `--menu-y`, and the menu is
 * shown. The ContextMenu key and Shift+F10 open it at the middle of the target, which must be focusable to
 * hear them. Attach `menu(menu)` as well for the keys inside it.
 *
 * A target that holds many items, a list or a table with one menu for its rows, names them in `on`: the menu
 * opens only for a press, a click or a key on one of them, and anywhere else in the target the browser keeps its
 * own menu. A finger's long press, which no browser on iOS reports, is sent on to the item as a `contextmenu`
 * with the place it was pressed, so the page learns which item the menu is for from the same event, whatever
 * pointer opened it.
 * @param {HTMLElement} target What the menu belongs to.
 * @param {HTMLElement} menu The element with the classes `menu menu-context` and the popover attribute.
 * @param {{ on?: string }} [options] `on`: a selector for the items of the target the menu opens for.
 * @returns {() => void} Removes everything the behavior added.
 */
export function contextMenu(target, menu, { on } = {}) {
  targets.get(target)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  targets.set(target, controller)

  /** @param {number} x @param {number} y Where the menu opens, in pixels from the viewport's left and top edges. */
  function open(x, y) {
    menu.style.setProperty('--menu-x', `${x}px`)
    menu.style.setProperty('--menu-y', `${y}px`)
    // Shown again, an open menu moves to the new place and chooses its side of it afresh.
    if (isOpen(menu)) menu.hidePopover()
    menu.showPopover()
  }

  // The keyboard has no pointer. The box of the target, or of its item, is read to say where it is; the
  // stylesheet does the placing.
  function atTarget(/** @type {Element} */ at = target) {
    const box = at.getBoundingClientRect()
    open(box.left + box.width / 2, box.top + box.height / 2)
  }

  /** The item an event is on, or the target itself when it names none: null outside every item. */
  const itemOf = (/** @type {Event} */ event) => {
    if (!on) return target
    const found = event.target instanceof Element ? event.target.closest(on) : null
    return found && target.contains(found) ? found : null
  }

  // Some engines dispatch contextmenu before the secondary pointer is released. Opening an auto
  // popover then lets that same pointerup light-dismiss it. Finish that gesture before opening.
  let secondaryPointer = false
  /** @type {(() => void) | undefined} */
  let pending
  target.addEventListener('pointerdown', (event) => {
    // Control with the main button is the secondary press of a Mac's mouse.
    secondaryPointer = event.button === 2 || (event.button === 0 && event.ctrlKey && event.pointerType === 'mouse')
  }, { signal })
  target.ownerDocument.addEventListener('pointerup', () => {
    secondaryPointer = false
    const show = pending
    pending = undefined
    show?.()
  }, { signal })
  target.ownerDocument.addEventListener('pointercancel', () => {
    secondaryPointer = false
    pending = undefined
  }, { signal })

  // A menu the page writes inside its target hears the target's events too: what happens in the menu is the menu's.
  const inside = (/** @type {Event} */ event) => event.target instanceof Node && menu.contains(event.target)

  /*
   * A long press of a finger. iOS sends no contextmenu for one, and a menu opened while the finger is still down
   * would be dismissed by its own release, as a right click's would: the press is timed here, held still for
   * half a second, and the menu opens where it began when the finger lifts. Android's own contextmenu during the
   * hold only marks it held. The click the release would make is not sent on.
   */
  /** @type {{ id: number, x: number, y: number, held: boolean, item: Element, timer: ReturnType<typeof setTimeout> } | null} */
  let hold = null
  /** The long press being sent on as a `contextmenu`, which opens the menu like any other. */
  let relayed = false
  let swallow = false
  const letGo = () => {
    if (hold) clearTimeout(hold.timer)
    hold = null
  }
  target.addEventListener('pointerdown', (event) => {
    letGo()
    const item = itemOf(event)
    if (event.pointerType !== 'touch' || !event.isPrimary || inside(event) || !item) return
    const timer = setTimeout(() => { if (hold) hold.held = true }, longPress)
    hold = { id: event.pointerId, x: event.clientX, y: event.clientY, held: false, item, timer }
  }, { signal })
  target.addEventListener('pointermove', (event) => {
    if (hold && event.pointerId === hold.id && Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > slop) letGo()
  }, { signal })
  target.ownerDocument.addEventListener('pointerup', (event) => {
    if (!hold || event.pointerId !== hold.id) return
    const { held, x, y, item } = hold
    letGo()
    if (!held) return
    swallow = true
    // The page hears the press as the `contextmenu` it would have heard for a right click, on the same item.
    const view = target.ownerDocument.defaultView
    relayed = true
    try {
      if (view) item.dispatchEvent(new view.MouseEvent('contextmenu', { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 2 }))
    } finally {
      relayed = false
    }
    open(x, y)
  }, { signal })
  target.ownerDocument.addEventListener('pointercancel', (event) => {
    if (hold && event.pointerId === hold.id) letGo()
  }, { signal })
  target.addEventListener('click', (event) => {
    if (!swallow) return
    swallow = false
    event.preventDefault()
    event.stopPropagation()
  }, { capture: true, signal })
  // A press that is not followed by a click (a release off the target) leaves nothing to swallow on the next one.
  // Nor does it leave one for the keys: the click that Enter or Space makes is the reader's own.
  for (const type of ['pointerdown', 'keydown']) target.addEventListener(type, () => { swallow = false }, { capture: true, signal })

  target.addEventListener('contextmenu', (event) => {
    // Outside every item the browser's own menu stays.
    if (!itemOf(event) && !inside(event)) return
    event.preventDefault()
    if (inside(event)) return
    // The long press sent on: the release that sent it opens the menu.
    if (relayed) return
    // The browser's own long press, during a hold that is timed here: the release opens the menu.
    if (hold) {
      hold.held = true
      return
    }
    // A browser that sends the event for a key may give it no position.
    const show = () => {
      if (event.clientX || event.clientY) open(event.clientX, event.clientY)
      else atTarget()
    }
    if (secondaryPointer) pending = show
    else show()
  }, { signal })

  // Not every browser sends `contextmenu` for these keys; macOS sends it for neither.
  target.addEventListener('keydown', (event) => {
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return
    const item = itemOf(event)
    if (!item && !inside(event)) return
    event.preventDefault()
    if (inside(event) || !item) return
    atTarget(item)
  }, { signal })

  // A browser that sends `contextmenu` when the key is released finds focus already in the menu, and a right
  // click may land on an item: either way the browser's menu stays away from this one.
  menu.addEventListener('contextmenu', (event) => event.preventDefault(), { signal })

  return () => controller.abort()
}
