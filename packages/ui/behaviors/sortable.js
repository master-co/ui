/**
 * Sortable: a list whose items are put in order by dragging a handle or with the keys.
 *
 * The root, the element with the `sortable` class, holds the items, `sortable-item`, each with a button,
 * `sortable-handle`, named with what it moves: a list and its rows, a stack of cards, or the body of a table and
 * its rows. The list runs down the page, or across it with `sortable-row`.
 *
 * With the pointer: a press on a handle that moves more than a few pixels picks the item up. The handle says
 * `aria-pressed="true"` while it is carried and the item follows the pointer through `--sortable-offset`.
 * The items between its place and the one it would land in make room: they carry `sortable-item-back` or
 * `sortable-item-forward`, and the stylesheet moves them by `--sortable-size`, the carried item's size with
 * the gap after it, which the root carries during the drag. Where each item stands is measured once, as the
 * item is picked up, so an item still gliding aside never moves the place it is aimed at, and the place
 * changes only once the carried item's middle is a few pixels past a neighbor's: a pointer that rests on the
 * line between two places does not make them trade back and forth. No node moves until the release, which
 * moves the item once, while the root says `aria-busy="true"`. Escape puts it back. While the pointer is near
 * an end of what scrolls the list, the list itself, the box it stands in or the page, that is scrolled, and the
 * item stays under the pointer however the page moves beneath it.
 *
 * With the keys: Enter or Space on a handle picks the item up, the arrow keys along the list move it one
 * place at a time, Enter or Space drops it and Escape puts it back where it was picked up. Leaving the handle
 * drops it too. Each step is said in the `sortable-status` region, a `role="status"` inside the root or
 * right after it, or right after the table when the root is a table's body: picked up, moved, dropped or put
 * back, with the place it is in. An item is called by its `aria-label`, or by the first words it holds.
 *
 * Without a drag: a press on a handle that does not move, a click or a tap, picks the item up as Enter does
 * and gives its handle focus. A press on another item's handle then moves it to that place and drops it, and a
 * press on its own handle drops it where it is. Dragging is never the only way, for a pointer that cannot
 * drag, a screen reader's double tap, or a hand that would rather not.
 *
 * A move is the item node itself moving, with `moveBefore()` where the browser has it so what it holds keeps
 * its state, and inside a view transition where the browser has one and motion is not reduced: the items
 * slide to their places. The root dispatches `input` and `change` after a move. The function it returns has
 * a `value`, the order of the items: each one's `data-value`, or its text. Set it to put them in that order;
 * that dispatches nothing.
 *
 * A locked item: an item whose handle is `disabled` keeps its place. Nothing picks it up, and no move crosses
 * it, so what stands before it stays before it. An arrow key that would pass it moves nothing, Home and End go
 * as far as it, a press on a handle beyond it sets the carried item down beside it, and a drag stops against it:
 * the carried item goes no further than the last place it may take, however far the pointer goes on. Each time
 * the status region says which item is locked. Setting `value` is the page's own order, and no lock holds it.
 * It ends a move in progress first, since the places that move was between are the old order's.
 *
 * An item that is `hidden`, such as one a filter leaves out, keeps its place in the order and is not counted: a
 * key passes over it, and nothing makes room for it.
 *
 * Items may be written by something else, such as a framework that renders them from its own list. Give
 * `move`, and the script moves no node: it calls `move(from, to)` with the two places, and waits for the
 * promise it returns, if any, before the view transition takes its second picture.
 */
import { label, pressed, treeOf, valued } from './internal.js'

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/**
 * @typedef {object} SortableMessages What the status region says, given the item's name, its place from 1
 *   and the number of items.
 * @property {(name: string, position: number, count: number) => string} [grab]
 * @property {(name: string, position: number, count: number) => string} [point] Picked up by a press without a drag.
 * @property {(name: string, position: number, count: number) => string} [move]
 * @property {(name: string, position: number, count: number) => string} [drop]
 * @property {(name: string, position: number, count: number) => string} [cancel]
 * @property {(name: string, position: number, count: number) => string} [locked] Said after a move or a drop
 *   that a locked item stopped, given the locked item's name and its place.
 */

/** @type {Required<SortableMessages>} */
const english = {
  grab: (name, position, count) => `${name}, picked up at position ${position} of ${count}. Use the arrow keys to move it, Space to drop it, Escape to cancel.`,
  point: (name, position, count) => `${name}, picked up at position ${position} of ${count}. Press the handle of another item to move it there, or this one to drop it.`,
  move: (name, position, count) => `${name}, position ${position} of ${count}.`,
  drop: (name, position, count) => `${name}, dropped at position ${position} of ${count}.`,
  cancel: (name, position, count) => `${name}, move cancelled. Back at position ${position} of ${count}.`,
  locked: (name) => `${name} is locked: nothing moves past it.`,
}

/** How far a press moves before it is a drag, in pixels. */
const threshold = 4

/** How far past a neighbor's middle the carried item's middle goes before they trade places, in pixels. */
const hysteresis = 6

/**
 * @param {HTMLElement} root The element with the `sortable` class.
 * @param {{ messages?: SortableMessages, move?: (from: number, to: number) => unknown }} [options]
 *   `messages`: what the status region says. `move`: takes over moving the items.
 * @returns {(() => void) & { value: string[] }} Removes everything the behavior added. Its `value` is the
 *   order of the items.
 */
export function sortable(root, { messages = {}, move } = {}) {
  // Listen for how the reader acts from now on, so the first focus this moves already knows whether it was a press.
  pressed(root.ownerDocument)
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)
  const say = { ...english, ...messages }
  const document = root.ownerDocument

  const items = () => /** @type {HTMLElement[]} */ ([...root.querySelectorAll('.sortable-item')]).filter((item) => item.closest('.sortable') === root)
  const valueOfItem = (/** @type {Element} */ item) => item.getAttribute('data-value') ?? label(item)
  /** What an item is called: its `aria-label`, or the first words it holds, such as a row's title. */
  const nameOf = (/** @type {Element} */ item) => {
    const own = item.getAttribute('aria-label')
    if (own) return own
    const walker = document.createTreeWalker(item, 4 /* NodeFilter.SHOW_TEXT */)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = (node.textContent ?? '').replace(/\s+/g, ' ').trim()
      if (text) return text
    }
    return label(item)
  }
  /** The items on show: a hidden one has its place in the order, and none for the reader. */
  const shown = () => items().filter((item) => !item.hidden)
  const row = () => root.classList.contains('sortable-row')
  /**
   * The status region: inside the root, right after it, or, for the body of a table, which holds only rows and
   * stands among the table's own parts, right after the table.
   */
  const status = () => {
    const after = [root, root.matches('tbody, thead, tfoot') ? root.closest('table') : null]
      .map((each) => each?.nextElementSibling)
      .find((each) => each?.matches('.sortable-status'))
    return /** @type {HTMLElement | null} */ (root.querySelector('.sortable-status') ?? after ?? null)
  }

  /**
   * Put a node at a place among the items, the node itself, so what it holds keeps its state.
   * @param {HTMLElement} item
   * @param {number} index
   */
  const place = (item, index) => {
    // Inserted again where it is, a node would lose the focus it holds.
    if (items()[index] === item) return
    const others = items().filter((each) => each !== item)
    const container = /** @type {HTMLElement} */ (item.parentElement)
    const before = others[index] ?? others.at(-1)?.nextSibling ?? null
    const host = /** @type {any} */ (container)
    if (typeof host.moveBefore === 'function') {
      try {
        host.moveBefore(item, before)
        return
      } catch {
        // A node that cannot be moved atomically, such as one from another document, is inserted again.
      }
    }
    container.insertBefore(item, before)
  }

  const detach = valued(
    () => controller.abort(),
    () => items().map(valueOfItem),
    (next) => {
      const order = [next ?? []].flat().map(String)
      const current = items()
      if (current.map(valueOfItem).join('\n') === order.join('\n')) return
      // The order an owner sets while it carries out a move is that move.
      if (!moving) letGo()
      const ranked = [...current].sort((a, b) => {
        const at = (/** @type {Element} */ item) => {
          const index = order.indexOf(valueOfItem(item))
          return index < 0 ? order.length + current.indexOf(/** @type {HTMLElement} */ (item)) : index
        }
        return at(a) - at(b)
      })
      ranked.forEach((item, index) => place(item, index))
    }
  )

  /** Say something in the status region, after a pause, so a focus announcement does not swallow it. */
  let timer = 0
  const announce = (/** @type {string} */ text) => {
    const region = status()
    if (!region) return
    region.textContent = ''
    clearTimeout(timer)
    timer = /** @type {any} */ (setTimeout(() => { region.textContent = text }, 400))
  }
  signal.addEventListener('abort', () => clearTimeout(timer))

  const motion = () => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  /**
   * Run a change inside a view transition where there is one: scoped to the list where the browser can, or to
   * the table that holds a table's body, otherwise of the document. Resolves once the change is made.
   * @param {() => unknown} update
   * @returns {Promise<unknown> & { made: Promise<unknown> }} When the transition, or the change without one, is
   *   over; its `made` is when the change itself has been made, before the items have finished gliding.
   */
  const transition = (update) => {
    // While the items change places, the list is busy: the stylesheet lets nothing glide but the transition.
    // It turns busy inside the change, after the first picture is taken, so an item still gliding aside is
    // pictured where it is and goes on from there instead of jumping to where it was going.
    const change = () => {
      root.setAttribute('aria-busy', 'true')
      return update()
    }
    const done = () => root.removeAttribute('aria-busy')
    const whole = /** @type {any} */ (document).startViewTransition
    const named = typeof CSS !== 'undefined' && CSS.supports?.('view-transition-name', 'match-element')
    // A part of a table, such as its body, cannot hold a transition of its own (the browser aborts it for its
    // layout, and the items only jump), so the table that holds it does.
    const scope = /** @type {any} */ (String(getComputedStyle(root).display).startsWith('table-') ? root.closest('table, .table') ?? root : root)
    const scoped = scope.startViewTransition
    if (!named || !motion() || (!scoped && !whole)) {
      const made = Promise.resolve(change())
      return Object.assign(made.finally(done), { made })
    }
    const running = scoped ? scoped.call(scope, change) : whole.call(document, change)
    const made = /** @type {Promise<unknown>} */ (running.updateCallbackDone)
    // Whoever waits for the change hears of its failure; nobody has to.
    made.catch(() => {})
    // A transition the next one cuts short still made its change: only its animation is given up.
    running.ready?.catch(() => {})
    return Object.assign(running.finished.catch(() => {}).finally(done), { made })
  }

  /**
   * Move an item from one place to another and say so. With `move`, the owner of the items moves it.
   * @param {HTMLElement} item
   * @param {number} to
   * @param {() => void} [after] Runs inside the change, once the item is in its new place.
   */
  const shift = (item, to, after) => {
    const from = items().indexOf(item)
    const handle = /** @type {HTMLElement | null} */ (item.querySelector('.sortable-handle'))
    const focused = handle && treeOf(root).activeElement === handle
    return transition(async () => {
      if (from !== to) {
        if (move) await move(from, to)
        else place(item, to)
      }
      after?.()
      // A node inserted again loses focus; the handle gets it back without scrolling the page again.
      const moved = move ? items()[to] : item
      const again = /** @type {HTMLElement | null} */ (moved?.querySelector('.sortable-handle'))
      // After a press, without the keyboard's ring, which Safari would draw on it after a tap.
      if (focused && again && treeOf(root).activeElement !== again) again.focus(/** @type {FocusOptions} */ ({ preventScroll: true, ...(pressed(document) ? { focusVisible: false } : {}) }))
      moved?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
    })
  }

  const changed = () => {
    root.dispatchEvent(new Event('input', { bubbles: true }))
    root.dispatchEvent(new Event('change', { bubbles: true }))
  }

  /* The keys. */

  /** @type {{ item: HTMLElement, from: number } | null} */
  let grabbed = null
  /** True while a key's move is running: the blur it may cause is not leaving the handle. */
  let moving = false
  /** The key's move that is running, for what has to come after it. */
  let running = /** @type {Promise<unknown>} */ (Promise.resolve())
  /** True once a drag has ended, until the next press: the click its release makes is not a press. */
  let released = false

  const handleOf = (/** @type {Element | null} */ item) => /** @type {HTMLElement | null} */ (item?.querySelector('.sortable-handle') ?? null)
  /** @returns {[number, number]} */
  const position = (/** @type {HTMLElement} */ item) => [shown().indexOf(item) + 1, shown().length]

  /** An item the reader may not move, its handle disabled: it keeps its place, and no move crosses it. */
  const locked = (/** @type {Element} */ item) => Boolean(/** @type {HTMLButtonElement | null} */ (handleOf(item))?.disabled)
  /**
   * How far an item may go: the places between the locked items on either side of it, or the ends of the list.
   * @param {HTMLElement} item
   * @returns {{ least: number, most: number, before: HTMLElement | null, after: HTMLElement | null }} The first
   *   and the last place it may take, and the locked item that ends each side, if one does.
   */
  const reach = (item) => {
    const list = items()
    let least = list.indexOf(item)
    let most = least
    while (least > 0 && !locked(list[least - 1])) least--
    while (most < list.length - 1 && !locked(list[most + 1])) most++
    return { least, most, before: list[least - 1] ?? null, after: list[most + 1] ?? null }
  }
  /** What is added to a message when a locked item stopped the move: which one, read before anything moves. */
  const stoppedBy = (/** @type {HTMLElement | null} */ wall) => (wall ? ` ${say.locked(nameOf(wall), ...position(wall))}` : '')

  const pick = (/** @type {HTMLElement} */ item, pointed = false) => {
    grabbed = { item, from: items().indexOf(item) }
    handleOf(item)?.setAttribute('aria-pressed', 'true')
    announce((pointed ? say.point : say.grab)(nameOf(item), ...position(item)))
  }

  const drop = (/** @type {HTMLElement} */ item, stopped = '') => {
    const from = grabbed?.from ?? -1
    grabbed = null
    // The handle stays pressed through the move's transition and lets go after it.
    handleOf(item)?.setAttribute('aria-pressed', 'false')
    const now = items().indexOf(item)
    announce(say.drop(nameOf(item), ...position(item)) + stopped)
    if (now !== from) changed()
  }

  const cancel = async (/** @type {HTMLElement} */ item) => {
    const from = grabbed?.from ?? items().indexOf(item)
    grabbed = null
    moving = true
    // A `move` that throws or rejects leaves the list as it was and still able to move.
    try {
      await shift(item, from)
    } finally {
      moving = false
    }
    const current = items()[from] ?? item
    handleOf(current)?.setAttribute('aria-pressed', 'false')
    announce(say.cancel(nameOf(current), ...position(current)))
  }

  /** Forget an item picked up that has left the list since: nothing says so when it goes. */
  const forget = () => {
    if (grabbed && !moving && !root.contains(grabbed.item)) grabbed = null
  }

  root.addEventListener('click', async (event) => {
    const handle = /** @type {HTMLElement | null} */ (/** @type {Element} */ (event.target).closest('.sortable-handle'))
    const item = /** @type {HTMLElement | null} */ (handle?.closest('.sortable-item') ?? null)
    if (!handle || !item || item.closest('.sortable') !== root) return
    if (/** @type {HTMLButtonElement} */ (handle).disabled) return
    forget()
    // Enter and Space: pick up and drop where it is. Not under a pointer that is dragging: it has the item.
    if (/** @type {MouseEvent} */ (event).detail === 0) {
      if (drag?.dragging) return
      if (grabbed?.item === item) {
        // Pressed before an arrow's move is made, it drops the item where that move puts it.
        if (moving) await running
        if (grabbed) drop(grabbed.item)
      }
      else {
        if (grabbed) drop(grabbed.item)
        pick(item)
      }
      return
    }
    // The pointer: the click a drag's release makes has already moved the item.
    if (released) {
      released = false
      return
    }
    if (moving) return
    if (!grabbed) {
      pick(item, true)
      // The handle takes focus, as a key's pick has it: the arrows and Escape work from here, and a press
      // elsewhere on the page drops the item where it is. The pointer asked for it, so no ring is drawn: the
      // grip in its well and the raised item already say which one is picked up.
      handle.focus(/** @type {FocusOptions} */ ({ preventScroll: true, focusVisible: false }))
      return
    }
    if (grabbed.item === item) {
      drop(item)
      return
    }
    // A press on another item's handle: the item picked up takes that place, and is dropped there. A handle
    // beyond a locked item sets it down beside that item, the last place it may take.
    const wanted = items().indexOf(item)
    const { least, most, before, after } = reach(grabbed.item)
    const to = Math.min(most, Math.max(least, wanted))
    const stopped = stoppedBy(wanted < least ? before : wanted > most ? after : null)
    moving = true
    // A `move` that throws or rejects leaves the list as it was and still able to move.
    try {
      await shift(grabbed.item, to)
    } finally {
      moving = false
    }
    const current = move ? items()[to] : grabbed?.item
    if (grabbed && current) {
      grabbed.item = current
      drop(current, stopped)
    }
  }, { signal })

  root.addEventListener('keydown', async (event) => {
    if (!grabbed || event.ctrlKey || event.metaKey || event.altKey) return
    const handle = /** @type {Element} */ (event.target).closest('.sortable-handle')
    if (!handle || handle.closest('.sortable-item') !== grabbed.item) return
    const item = grabbed.item
    const rtl = getComputedStyle(root).direction === 'rtl'
    const steps = row()
      ? /** @type {Record<string, number>} */ ({ ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 })
      : /** @type {Record<string, number>} */ ({ ArrowDown: 1, ArrowUp: -1 })
    if (event.key === 'Escape') {
      event.preventDefault()
      // Pressed before an arrow's move is made, it takes that move back too.
      if (moving) await running
      if (grabbed) await cancel(grabbed.item)
      return
    }
    if (!(event.key in steps) && event.key !== 'Home' && event.key !== 'End') return
    event.preventDefault()
    if (moving) return
    const list = items()
    const from = list.indexOf(item)
    let wanted = event.key === 'Home' ? list.indexOf(shown()[0]) : event.key === 'End' ? list.indexOf(shown()[shown().length - 1]) : from + steps[event.key]
    // A place is one the reader sees: a step goes on past the hidden items, and past the last shown one there is none.
    while (event.key in steps && list[wanted]?.hidden) wanted += steps[event.key]
    if (!list[wanted]) wanted = from
    // No further than a locked item: the step that would cross it moves nothing, and Home and End stop beside it.
    const { least, most, before, after } = reach(item)
    const to = Math.min(most, Math.max(least, wanted))
    const stopped = stoppedBy(wanted < least ? before : wanted > most ? after : null)
    if (to === from) {
      // At an end of the list there is nothing to say. At a locked item, the reader hears why nothing moved.
      if (stopped) announce(say.move(nameOf(item), ...position(item)) + stopped)
      return
    }
    moving = true
    // A `move` that throws or rejects leaves the list as it was and still able to move. The next key waits for
    // the item to be in its place, not for the glide to end: three presses of an arrow are three places.
    try {
      const { made } = shift(item, to)
      running = made.catch(() => {})
      await made
    } finally {
      moving = false
    }
    const current = move ? items()[to] : item
    if (grabbed && current) {
      grabbed.item = current
      announce(say.move(nameOf(current), ...position(current)) + stopped)
    }
  }, { signal })

  root.addEventListener('focusout', (event) => {
    if (!grabbed || moving) return
    if (/** @type {Element} */ (event.target).closest('.sortable-item') !== grabbed.item) return
    // A window that loses focus has not left the handle: the item is still held when the reader comes back.
    if (document.hasFocus?.() === false) return
    drop(grabbed.item)
  }, { signal })

  /* The pointer. */

  /**
   * A drag in progress. `others` are the items it passes and `middles` where their middles stand in the root's
   * scrolled content, and `middle` the carried item's own, all measured once as it is picked up. `origin` and
   * `scroll` are where the root stood on the screen and how far it was scrolled at the press, and `area` is what
   * scrolls the list while the pointer is near one of its ends, `carry` the part of a pixel it has yet to scroll.
   * `least` and `most` are the first and the last place it may take, between the locked items `before` and
   * `after` it, and `min` and `max` how far it may be carried along the screen to stand in them: past either the
   * carried item stays, `wall` says which one holds it (-1, 1 or 0) and `past` that the pointer has gone on.
   * @type {{ item: HTMLElement, handle: HTMLElement, id: number, start: number, origin: number, scroll: number, last: number, dragging: boolean, from: number, to: number, frame: number, others: HTMLElement[], middles: number[], middle: number, rtl: boolean, area: Element | null, carry: number, least: number, most: number, before: HTMLElement | null, after: HTMLElement | null, min: number, max: number, wall: number, past: boolean } | null}
   */
  let drag = null
  const axis = (/** @type {PointerEvent | MouseEvent} */ event) => (row() ? event.clientX : event.clientY)
  const scrollOf = () => (row() ? root.scrollLeft : root.scrollTop)

  /** The items that make room step back to where they were. */
  const unmark = () => {
    for (const item of items()) item.classList.remove('sortable-item-back', 'sortable-item-forward')
  }

  /** The root's start along the list, on the screen. Its box never moves with the items inside it. */
  const originOf = () => {
    const box = root.getBoundingClientRect()
    return row() ? box.left : box.top
  }

  /**
   * How far the list's content has moved under the pointer since the press, without the pointer moving: the root
   * scrolled, or the page or a box around the root did and carried the root with it.
   */
  const drift = () => (drag ? drag.origin - originOf() + scrollOf() - drag.scroll : 0)

  /**
   * What scrolls the list along its length: the root, when it scrolls, or the nearest box around it that does, or
   * the page. The body of a table never scrolls itself; the box the table stands in does.
   * @returns {Element | null}
   */
  const scrollerOf = () => {
    const across = row()
    const page = document.scrollingElement ?? document.documentElement
    for (let at = /** @type {Element | null} */ (root); at && at !== page && at !== document.body; at = at.parentElement) {
      const style = getComputedStyle(at)
      const length = across ? at.scrollWidth - at.clientWidth : at.scrollHeight - at.clientHeight
      if (length > 0 && /auto|scroll|overlay/.test(across ? style.overflowX : style.overflowY)) return at
    }
    return (across ? page.scrollWidth - page.clientWidth : page.scrollHeight - page.clientHeight) > 0 ? page : null
  }

  /**
   * An item's box in the layout: its box without the translate it wears now, which is wherever an item gliding
   * aside, or back, has got to, so a measure taken mid-glide is still true.
   * @param {HTMLElement} each
   * @returns {{ start: number, size: number }} Along the list, on the screen.
   */
  const laid = (each) => {
    const box = each.getBoundingClientRect()
    const [x = 0, y = 0] = String(getComputedStyle(each)?.translate ?? '').split(' ').map((part) => parseFloat(part) || 0)
    return row() ? { start: box.left - x, size: box.width } : { start: box.top - y, size: box.height }
  }

  /**
   * Where an item's middle stands in the layout, in the root's scrolled content.
   * @param {HTMLElement} each
   * @param {number} origin The root's start on the screen.
   */
  const settled = (each, origin) => {
    const { start, size } = laid(each)
    return start + size / 2 - origin + scrollOf()
  }

  /** Measure the drag's items once, as the item is picked up; no node moves until the release. */
  const measure = () => {
    if (!drag) return
    const origin = originOf()
    const list = items()
    drag.from = list.indexOf(drag.item)
    drag.to = drag.from
    drag.others = list.filter((each) => each !== drag?.item)
    // A hidden item has no box. It stands with the shown one before it, or with the first when it leads the list,
    // so it is passed as that one is.
    let middle = NaN
    drag.middles = drag.others.map((each) => (each.hidden ? middle : middle = settled(each, origin)))
    const first = drag.middles.find(Number.isFinite) ?? 0
    drag.middles = drag.middles.map((each) => (Number.isFinite(each) ? each : first))
    drag.middle = settled(drag.item, origin)
    drag.rtl = row() && getComputedStyle(root)?.direction === 'rtl'
    // Between locked items: the places it may take, and how far along the screen the last of them is on each
    // side. From right to left the list's start is at the right, so the sides trade their locked items.
    const { least, most, before, after } = reach(drag.item)
    Object.assign(drag, { least, most, before, after })
    const own = laid(drag.item)
    const within = list.slice(least, most + 1).filter((each) => !each.hidden)
    const ends = [laid(within[0]), laid(within[within.length - 1])]
    const [low, high] = drag.rtl ? [after, before] : [before, after]
    drag.min = low ? Math.min(...ends.map((each) => each.start)) - own.start : -Infinity
    drag.max = high ? Math.max(...ends.map((each) => each.start + each.size)) - (own.start + own.size) : Infinity
    drag.wall = 0
    drag.past = false
  }

  /**
   * How far the item is carried from its place: as far as the pointer has gone, and no further than the last
   * place it may take beside a locked item. There it stays while the pointer goes on, and it leaves again only
   * once the pointer is back by a few pixels, so a pointer resting on that line holds it still.
   */
  const travel = () => {
    if (!drag) return 0
    const asked = drag.last - drag.start + drift()
    if (asked >= drag.max) drag.wall = 1
    else if (asked <= drag.min) drag.wall = -1
    else if ((drag.wall > 0 && asked < drag.max - hysteresis) || (drag.wall < 0 && asked > drag.min + hysteresis)) drag.wall = 0
    drag.past = asked > drag.max || asked < drag.min
    return Math.min(drag.max, Math.max(drag.min, asked))
  }

  /**
   * Find where the item would land from its middle, and have the items between its place and that one make
   * room: toward the start when it is carried toward the end, and the other way. Its middle is where it was
   * measured plus how far it has been carried; a neighbor's is where it stands in the layout, without the room
   * it is making, so the place does not chase itself. To trade places the carried middle has to pass a
   * neighbor's by a few pixels, which keeps a resting pointer from flipping them.
   */
  const aim = () => {
    if (!drag) return
    const { from, others, middles, rtl } = drag
    // Both sides are read in the root's content, so a scroll of the root, of a box around it or of the page moves neither.
    const carried = drag.middle + travel()
    // Along the list: right to left, a place further on is further left.
    const along = (/** @type {number} */ middle) => (rtl ? -middle : middle)
    const current = drag.to
    let to = others.findIndex((_, index) => along(carried) < along(middles[index]) + (index < current ? -hysteresis : hysteresis))
    if (to < 0) to = others.length
    // Held against a locked item, it takes the last place before it, which its middle may never reach past its
    // neighbor's; and wherever its middle is, it takes no place beyond one.
    if (drag.wall) to = (drag.wall > 0) === !rtl ? drag.most : drag.least
    to = Math.min(drag.most, Math.max(drag.least, to))
    drag.to = to
    others.forEach((each, index) => {
      // `index` is the place the item would take with the carried one gone from the list.
      each.classList.toggle('sortable-item-back', index >= from && index < to)
      each.classList.toggle('sortable-item-forward', index >= to && index < from)
    })
  }

  const follow = () => {
    if (!drag) return
    drag.item.style.setProperty('--sortable-offset', `${travel()}px`)
  }

  /**
   * While the pointer is near an end of what scrolls the list, the list itself, a box around it or the page,
   * scroll it, faster the further in it is. An end the window cuts off is the window's edge.
   */
  const scroll = (/** @type {number} */ time, /** @type {number} */ before = time) => {
    if (!drag?.dragging) return
    const area = drag.area
    if (area?.isConnected) {
      const page = area === (document.scrollingElement ?? document.documentElement)
      const box = page ? null : area.getBoundingClientRect()
      const window = document.defaultView ?? globalThis
      const view = row() ? window.innerWidth : window.innerHeight
      const start = Math.max(0, box ? (row() ? box.left : box.top) : 0)
      const end = Math.min(view, box ? (row() ? box.right : box.bottom) : view)
      const size = row() ? drag.item.offsetWidth : drag.item.offsetHeight
      const zone = Math.min(size, (end - start) / 3)
      const into = drag.last < start + zone ? drag.last - (start + zone) : drag.last > end - zone ? drag.last - (end - zone) : 0
      if (into && zone > 0) {
        const speed = Math.max(-2, Math.min(2, into / zone)) * 0.6
        // An engine keeps a scroll offset in whole pixels: a slow frame's part of one is kept until it adds up.
        drag.carry += speed * (time - before)
        const by = Math.trunc(drag.carry)
        drag.carry -= by
        if (row()) area.scrollLeft += by
        else area.scrollTop += by
        follow()
        aim()
      }
    }
    drag.frame = requestAnimationFrame((next) => scroll(next, time))
  }

  /**
   * How far an item makes room by: from the carried item's start to the next one's, which counts the gap
   * between them. The carried item is measured once, as it is picked up, where the items stand in the layout.
   * @param {HTMLElement} item
   */
  const room = (item) => {
    const list = shown()
    const index = list.indexOf(item)
    const next = list[index + 1]
    const before = list[index - 1]
    const own = laid(item)
    if (next) return Math.abs(laid(next).start - own.start)
    if (before) return Math.abs(own.start - laid(before).start)
    return own.size
  }

  const end = (/** @type {boolean} */ keep) => {
    if (!drag) return
    const { item, handle, dragging, to, frame, others } = drag
    const list = items()
    // Items added, taken away or put in another order since it was picked up: the place it was aimed at is gone.
    if (list[drag.from] !== item || list.length !== others.length + 1 || list.filter((each) => each !== item).some((each, index) => each !== others[index])) keep = false
    // Let go while a locked item held it back: the status says which one, read before anything moves.
    const stopped = keep && drag.past ? stoppedBy((drag.wall > 0) === !drag.rtl ? drag.after : drag.before) : ''
    cancelAnimationFrame(frame)
    drag = null
    if (!dragging) return
    released = true
    const from = items().indexOf(item)
    if (!keep || to === from) {
      // The items that made room glide back, and so does the carried one.
      unmark()
      item.style.removeProperty('--sortable-offset')
      handle.setAttribute('aria-pressed', 'false')
      root.style.removeProperty('--sortable-size')
      if (!keep && item.isConnected) announce(say.cancel(nameOf(item), ...position(item)))
      // It never left its place, and the reader hears what kept it there.
      else if (stopped) announce(say.move(nameOf(item), ...position(item)) + stopped)
      return
    }
    // The items that made room already stand where they land: the move takes the room away and puts the node
    // there in one change, so only the carried item travels.
    const settle = () => {
      const current = move ? items()[to] : item
      handleOf(current ?? item)?.setAttribute('aria-pressed', 'false')
      handle.setAttribute('aria-pressed', 'false')
      root.style.removeProperty('--sortable-size')
      return current
    }
    // Another press waits for the item to be in its place, not for the glide to end.
    moving = true
    const free = () => { moving = false }
    const carried = shift(item, to, () => {
      unmark()
      item.style.removeProperty('--sortable-offset')
      // The item is in its place: the page hears of the order it can now read.
      changed()
    })
    carried.made.then(free, free)
    carried.then(() => {
      const current = settle()
      if (current) announce(say.drop(nameOf(current), ...position(current)) + stopped)
    }, () => {
      // The owner did not move it: the items that made room and the carried one go back, and the handle lets go.
      unmark()
      item.style.removeProperty('--sortable-offset')
      settle()
    })
  }

  root.addEventListener('pointerdown', (event) => {
    const handle = /** @type {HTMLElement | null} */ (/** @type {Element} */ (event.target).closest('.sortable-handle'))
    const item = /** @type {HTMLElement | null} */ (handle?.closest('.sortable-item') ?? null)
    if (!handle || !item || item.closest('.sortable') !== root || event.button !== 0 || !event.isPrimary || drag || moving) return
    if (/** @type {HTMLButtonElement} */ (handle).disabled) return
    released = false
    forget()
    // With an item picked up, a press on a handle chooses where it goes: focus stays on the picked handle, so
    // the item is not dropped before the click.
    if (grabbed) {
      event.preventDefault()
      return
    }
    // No text is selected and nothing scrolls under the press; focus stays where it was, so a ring the keys
    // would show does not appear for the pointer.
    event.preventDefault()
    try {
      handle.setPointerCapture?.(event.pointerId)
    } catch {
      // A pointer the browser no longer knows cannot be captured; the document still hears it.
    }
    const at = items().indexOf(item)
    drag = { item, handle, id: event.pointerId, start: axis(event), origin: originOf(), scroll: scrollOf(), last: axis(event), dragging: false, from: at, to: at, frame: 0, others: [], middles: [], middle: 0, rtl: false, area: null, carry: 0, least: at, most: at, before: null, after: null, min: -Infinity, max: Infinity, wall: 0, past: false }
  }, { signal })

  document.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return
    // A press whose release never arrived, as when a menu opened over it, is over once no button is down.
    if (event.pointerType === 'mouse' && event.buttons === 0) {
      end(false)
      return
    }
    drag.last = axis(event)
    if (!drag.dragging) {
      if (Math.abs(drag.last - drag.start) < threshold) return
      // An item the keys picked up since the press is dropped where it is before this one is carried.
      if (grabbed) drop(grabbed.item)
      drag.dragging = true
      // Measured before anything is carried or makes room.
      measure()
      drag.area = scrollerOf()
      root.style.setProperty('--sortable-size', `${room(drag.item)}px`)
      drag.handle.setAttribute('aria-pressed', 'true')
      drag.frame = requestAnimationFrame((time) => scroll(time))
    }
    follow()
    aim()
  }, { signal })

  // The page or a box around the list scrolled under a pointer that holds still, by the wheel or by the keys: the
  // item stays under the pointer, and the place it would land in follows.
  document.addEventListener('scroll', () => {
    if (!drag?.dragging) return
    follow()
    aim()
  }, { capture: true, passive: true, signal })

  document.addEventListener('pointerup', (event) => {
    if (drag && event.pointerId === drag.id) end(true)
  }, { signal })
  document.addEventListener('pointercancel', (event) => {
    if (drag && event.pointerId === drag.id) end(false)
  }, { signal })
  document.addEventListener('keydown', (event) => {
    if (drag?.dragging && event.key === 'Escape') {
      event.preventDefault()
      end(false)
    }
  }, { signal })

  // A capture taken away during a drag, by the browser or by another script, ends it where it started.
  root.addEventListener('lostpointercapture', (event) => {
    if (drag?.dragging && event.pointerId === drag.id && event.target === drag.handle) end(false)
  }, { signal })

  /** Let go of an item that is carried or held: everything the drag and the pick wrote is taken back, without a word. */
  const letGo = () => {
    if (drag) {
      cancelAnimationFrame(drag.frame)
      if (drag.dragging) {
        released = true
        unmark()
        drag.item.style.removeProperty('--sortable-offset')
        drag.handle.setAttribute('aria-pressed', 'false')
        root.style.removeProperty('--sortable-size')
      }
    }
    drag = null
    if (grabbed) handleOf(grabbed.item)?.setAttribute('aria-pressed', 'false')
    grabbed = null
  }
  signal.addEventListener('abort', letGo)

  return detach
}
