/**
 * Tree: one tab stop, walked and folded with the arrow keys.
 *
 * Without this script a tree still works: a branch is a native `<details>` whose `<summary>` is the row, it
 * opens and closes by itself, and every row is a tab stop. The script adds the keys of the Authoring
 * Practices tree and serves both ways the stylesheet draws a branch:
 *
 * - a `tree-group` details, which it opens and closes through `open`;
 * - a row with `aria-expanded`, whose `tree-sub` follows it, inside `role="tree"`.
 *
 * It keeps one row in the tab order (`tabindex`), skips rows inside a closed branch, `hidden` rows and
 * disabled ones, and reads direction for the horizontal arrows. A page that filters the tree hides rows with
 * `hidden`, on the row or on what holds it: when the row in the tab order is hidden, the stop goes to a row
 * that is shown. A summary, a link and a button keep the
 * activation the browser gives them. A row that has none, `role="treeitem"` on a `div`, is activated by
 * Enter, Space and a click: a branch opens or closes, and a leaf becomes the selected row
 * (`aria-selected="true"`, removed from the row that had it), which dispatches a bubbling `input` and then a
 * `change` CustomEvent from the root, each with the row in `detail.item`. Selecting or checking rows in the
 * trees below dispatches the same two.
 *
 * A branch may have something of its own to do: a folder that is also a place to go. Its row says so in one
 * of two ways: it is a link, `<a href>` with `role="treeitem"` and `aria-expanded`, or it says
 * `aria-selected`, `false` until it is the selected row. The chevron is then the part that folds, and the
 * rest of the row does the other thing: a click, Enter and Space follow the link or select the row, as they
 * do on a leaf, while a click on the chevron and the two horizontal arrows open and close the branch. The
 * chevron's target runs from the start of the row across the chevron, the whole height of the row, 24 pixels
 * wide for a mouse and 44 for a finger. The script keeps `aria-selected` on such a branch, `false` when the
 * selection leaves it. A branch that says neither folds on a click anywhere on its row.
 *
 * Inside `role="tree"` it serves three more trees:
 *
 * - With `aria-multiselectable="true"` any number of leaves are selected, as in a file list. A click selects
 *   one row alone; Control or Command with a click and Space select or unselect one; Shift with a click,
 *   Space or an arrow key selects every visible row from the anchor, the row chosen last; Control or Command
 *   with A selects every visible row, or none when they all are. A row that can be selected and is not says
 *   `aria-selected="false"`.
 * - When its rows carry `aria-checked`, it is a checkbox tree. Space, a click on a leaf and a click on a
 *   row's `tree-check` check or uncheck the row and every row under it, and each branch above says `true`,
 *   `false` or `mixed` from the rows under it.
 * - A branch that opens with no rows under it says `aria-busy="true"` until its rows arrive. Every branch
 *   the script opens dispatches a bubbling `expand` CustomEvent from the root, with the row in
 *   `detail.item` and what it stands for in `detail.value`: that is when the page writes the rows. The
 *   script hears them arrive, takes `aria-busy` away and gives them the keys at once; under a checked
 *   branch, they are checked.
 *
 * With `rename: true`, F2 turns the `tree-label` of the row in focus into an `editable`, driven by the
 * editable behavior: Enter saves, Escape puts the label back, and focus returns to the row. A new label is
 * written into the `tree-label` and dispatched as a bubbling `rename` CustomEvent from the root, with the
 * row in `detail.item`, what it stood for in `detail.value` and the new label in `detail.label`. Where the
 * label is saved after that is the page's. `edit(row)` on the function the behavior returns does what F2
 * does, with or without the option, for a page that offers renaming from a menu or a button.
 *
 * The function the behavior returns has a `value`: what the selected row stands for, its `data-value` or its
 * text, and null when no row is selected. In a multiselectable tree it is the list of the selected rows, and
 * in a checkbox tree the list of the checked leaves, branches left out, both in the order of the document.
 * Set it to select or check rows from outside; that dispatches nothing.
 *
 * A checkbox tree posts with a form through fields it does not write: a row that holds an
 * `<input type="hidden">` has that field enabled while the row says `aria-checked="true"` and disabled
 * otherwise, so the form sends the names and values of the checked rows that carry one.
 *
 * With `movable: true` a row is moved among its siblings and into another branch, by a pointer and by the keys,
 * to the same end. Nothing moves until a move is committed: while a row is carried it has the class
 * `tree-item-carried`, and the place it would land in is marked by one class, which the stylesheet draws
 * without taking room: `tree-item-target` on the row it would stand before, `tree-sub-target` on the list it
 * would end, `tree-target` on the tree for the end of the top level, and `tree-item-into` on a branch that is
 * closed or empty. The line is the list's own, so it starts at the level the row will join.
 *
 * - A mouse carries a row by any part of it once the press has moved a few pixels, so a click is still a
 *   click. A finger and a pen carry it by its `tree-handle`, the only part that refuses to scroll. The upper
 *   half of a row is the place before it and the lower half the place after it; the middle of a branch that
 *   is closed or empty is the place inside it, and a closed one opens when the pointer rests there. After
 *   the last row of a branch, how far in the pointer stands chooses the level: inside the branch at its end,
 *   or after the branch. Near an end of whatever scrolls the tree, the tree scrolls. Escape, a cancelled
 *   pointer and a lost capture put everything back.
 * - Dragging is never the only way, for a pointer that cannot press and move at once. A press on a `tree-handle`
 *   that does not move picks the row up, and the next press in the tree puts it at the place a drag would have
 *   found there; a pointer that hovers sees the place marked meanwhile. A press on its own handle, a press outside
 *   the tree, Escape and leaving the row put it back.
 * - Alt with Enter picks up the row in focus. The arrow keys then choose a place, as in a sortable: Up and
 *   Down among its siblings, Home and End to the first and the last place, the arrow that closes a branch to
 *   the place after its parent, and the arrow that opens one into the row above, as its last row, which
 *   opens. Enter or Space drops the row there, Escape puts it back and closes what the keys opened, and
 *   leaving the row drops it.
 *
 * With `sorted: true` as well, the rows stand in an order the page keeps, as folders stand by their names, and a
 * place among them would mean nothing: a move chooses only the branch a row goes into. The mark is then
 * `tree-item-into` on that branch, open or closed, or `tree-target` for the top level. The pointer chooses the
 * row under it when that row takes rows, the branch that holds it when it does not, and the top level under the
 * last row. The keys walk the branches the row may go into instead of the places, the top level first: Up and
 * Down to the previous and the next, Home and End to the first and the last, the arrow that opens a branch into
 * the first branch inside it, which opens, and the arrow that closes one out to the branch that holds it. The
 * move's `detail.index` is the end of the branch; the page draws the row where its own order puts it there.
 *
 * A row takes rows when it has a `tree-sub`, empty or not: a file has none, and an empty folder has an empty
 * one. No row goes into itself or under itself. A locked row, `aria-disabled="true"` or `draggable="false"`,
 * keeps its place: it is not carried, takes no rows, and no sibling crosses it; a row from another branch
 * lands after the locked rows a list begins with and before the ones it ends with. `allow` refuses any other
 * place before it is marked.
 *
 * A committed move dispatches a bubbling, cancelable `move` CustomEvent from the root, with the row in
 * `detail.item`, what it stands for in `detail.value`, the branch it goes into in `detail.parent`, null for
 * the top level, its place among the rows there in `detail.index`, and where it was in `detail.from`.
 * Unless the event is cancelled the script moves the row with all it holds, with `moveBefore()` where the
 * browser has it, opens the branch it went into, and writes what the move changed: `aria-expanded` leaves a
 * branch whose last row left and arrives on a row that received its first, `aria-level`, `aria-posinset`
 * and `aria-setsize` are written again on the rows that carry them, and the checks above are settled. A page
 * that draws the tree from its own data cancels the event and draws the move; the script finds the row
 * again by its value when it arrives in the branch it was sent into, at the place the page's own order
 * gives it there, opens the way to it and gives it focus. Each step is said in the
 * `tree-status` region, a `role="status"` inside the root or right after it; `messages` replaces the words.
 * `move(row, parent, index)` on the function the behavior returns does the same from a menu or a button.
 *
 * What a page carries itself, a row of a table or a file from the desktop, lands on a row of the tree with
 * the tree's own mark: `target(row)` on the function the behavior returns rings the row with
 * `tree-item-into`, takes the ring from the row that had it, and opens a closed branch the mark has rested
 * on for a moment; `target(null)` takes the ring away. It says whether the row took the mark: a row of
 * another tree and a disabled row do not. What lands, and where it is saved, is the page's.
 */
import { editable } from './editable.js'
import { lift } from './internal.js'

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/** How long typed letters stay one word, in milliseconds. */
const PAUSE = 500

/** How far a press moves before it is a drag, in pixels. */
const threshold = 4

/** How long the pointer rests on a closed branch before it opens, in milliseconds. */
const REST = 600

/** How wide the target of a chevron that folds by itself is, from the start of its row, in pixels: under a mouse, and under a finger. */
const TWISTY = 24
const TOUCH = 44

/** How near an end of the scroller the pointer starts to scroll it, in pixels, and never more than a third of it. */
const edge = 56

/** The most the scroller moves, in pixels to a millisecond. */
const pace = 0.9

/**
 * @typedef {object} TreePlace
 * @property {HTMLElement | null} parent The row of the branch; null for the top level.
 * @property {number} index The place among the rows of that branch, from 0.
 */

/**
 * @typedef {object} TreeMove
 * @property {HTMLElement} item The row that moves.
 * @property {string} value What it stands for.
 * @property {HTMLElement | null} parent The row of the branch it goes into; null for the top level.
 * @property {number} index Its place among the rows of that branch once it is there, from 0.
 * @property {TreePlace} from Where it was.
 */

/**
 * @typedef {object} TreeMessages What the status region says, given the row's name, the name of the branch,
 *   empty for the top level, the place there from 1, and how many rows that branch then holds.
 * @property {(name: string, parent: string, position: number, count: number) => string} [grab] A row is picked up with the keys.
 * @property {(name: string, parent: string, position: number, count: number) => string} [point] Picked up by a press on its handle.
 * @property {(name: string, parent: string, position: number, count: number) => string} [move] The keys chose a place.
 * @property {(name: string, parent: string) => string} [into] In a sorted tree, the keys chose the branch the row would go into.
 * @property {(name: string, parent: string, position: number, count: number) => string} [drop] A row was moved.
 * @property {(name: string, parent: string, position: number, count: number) => string} [cancel] A move was cancelled.
 * @property {(name: string) => string} [locked] A locked row is in the way, or was asked to move.
 * @property {(name: string, parent: string) => string} [refused] A place is not allowed.
 */

const placed = (/** @type {string} */ parent) => parent ? `in ${parent}` : 'at the top level'
const toward = (/** @type {string} */ parent) => parent ? `into ${parent}` : 'to the top level'

/** @type {Required<TreeMessages>} */
const english = {
  grab: (name, parent, position, count) => `${name}, picked up ${placed(parent)}, ${position} of ${count}. Up and Down move it among its siblings, Left moves it out a level, Right into the row above. Enter drops it there, Escape cancels.`,
  point: (name, parent, position, count) => `${name}, picked up ${placed(parent)}, ${position} of ${count}. Press the place it goes to, or its handle to leave it here.`,
  move: (name, parent, position, count) => `${name}: ${placed(parent)}, ${position} of ${count}.`,
  into: (name, parent) => `${name}: ${toward(parent)}.`,
  drop: (name, parent, position, count) => `Moved ${name} ${toward(parent)}, ${position} of ${count}.`,
  cancel: (name, parent, position, count) => `${name}, move cancelled. Still ${placed(parent)}, ${position} of ${count}.`,
  locked: (name) => `${name} is locked: nothing moves past it or into it.`,
  refused: (name, parent) => `${name} cannot go ${toward(parent)}.`,
}

/**
 * What picking a row up says in a sorted tree, whose keys choose a branch and not a place.
 * @type {Required<TreeMessages>['grab']}
 */
const sortedGrab = (name, parent) => `${name}, picked up ${placed(parent)}. Up and Down choose the branch it goes into, Right a branch inside that one, Left the one that holds it. Enter drops it there, Escape cancels.`

/**
 * @typedef {object} TreeOptions
 * @property {boolean} [rename] Whether F2 turns the label of the row in focus into a field. False by default.
 * @property {(label: string) => string} [renameLabel] The accessible name of that field. `Rename <label>` by default.
 * @property {boolean} [movable] Whether rows are moved by a pointer and by the keys. False by default.
 * @property {boolean} [sorted] With `movable`: the rows stand in an order the page keeps, so a move chooses only
 *   the branch a row goes into, not a place among its rows. False by default.
 * @property {(move: TreeMove) => boolean} [allow] Refuses a place, before it is marked and before a move is committed.
 * @property {TreeMessages} [messages] What the status region says about a move.
 */

/**
 * @typedef {object} TreeControl
 * @property {string | string[] | null} value What the selected row stands for, or the list of the selected rows or the checked leaves.
 * @property {(item: HTMLElement) => boolean} edit Renames a row in place, and says whether it could.
 * @property {(item: HTMLElement, parent: HTMLElement | null, index: number) => boolean} move Moves a row to a
 *   place among the rows of a branch, null for the top level, as a drop does, and says whether it was moved or
 *   handed to the page.
 * @property {(item: HTMLElement | null) => boolean} target Rings the row that would take what the page carries
 *   itself, opens a closed branch the ring rests on, and takes the ring away when given null. Says whether the
 *   row took it.
 */

/**
 * @param {HTMLElement} root The element with the `tree` class.
 * @param {TreeOptions} [options]
 * @returns {(() => void) & TreeControl} Removes the listeners and gives every row back the `tabindex` it had.
 */
export function tree(root, { rename = false, renameLabel = (label) => `Rename ${label}`, movable = false, sorted = false, allow, messages = {} } = {}) {
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)
  const say = { ...english, ...(sorted && { grab: sortedGrab }), ...messages }
  const page = root.ownerDocument

  /** The rows of this tree, not those of a tree inside it. */
  const all = () => /** @type {HTMLElement[]} */ ([...root.querySelectorAll('.tree-item')]).filter((item) => item.closest('.tree') === root)
  /** @param {Element} item */
  const valueOf = (item) => item.getAttribute('data-value') ?? (item.textContent ?? '').replace(/\s+/g, ' ').trim()
  /** A checkbox tree: its rows carry aria-checked. */
  const checkable = () => all().some((item) => item.hasAttribute('aria-checked'))
  /** A tree where any number of rows are selected. */
  const multiple = () => root.getAttribute('aria-multiselectable') === 'true' && !checkable()

  /** @param {EventTarget | null} target */
  const rowOf = (target) => {
    const item = /** @type {HTMLElement | null} */ (target instanceof Element ? target.closest('.tree-item') : null)
    return item && item.closest('.tree') === root ? item : null
  }

  /**
   * The details a row is the summary of, when the branch is a details.
   * @param {Element} item
   */
  const group = (item) => {
    const parent = /** @type {HTMLDetailsElement | null} */ (item.parentElement)
    return parent?.matches('.tree-group') ? parent : null
  }
  /** @param {Element} item */
  const isBranch = (item) => Boolean(group(item)) || item.hasAttribute('aria-expanded')
  /** @param {Element} item */
  const isClosed = (item) => {
    const details = group(item)
    return details ? !details.open : item.getAttribute('aria-expanded') === 'false'
  }
  /**
   * The rows under a branch: its details' tree-sub, or the tree-sub that follows its row.
   * @param {Element} item
   */
  const sub = (item) => {
    const details = group(item)
    const holder = details ? details.querySelector('.tree-sub') : item.nextElementSibling
    return holder?.matches('.tree-sub') ? holder : null
  }
  /** @param {Element} item */
  const empty = (item) => !sub(item)?.querySelector('.tree-item')
  /** @param {Element} item @param {boolean} open */
  const setOpen = (item, open) => {
    const details = group(item)
    if (details) {
      details.open = open
      return
    }
    item.setAttribute('aria-expanded', String(open))
    if (!open) return
    // A branch with nothing under it yet is waiting for its rows, which the page writes when it hears this.
    if (empty(item)) item.setAttribute('aria-busy', 'true')
    root.dispatchEvent(new CustomEvent('expand', { bubbles: true, detail: { item, value: valueOf(item) } }))
  }

  /**
   * The row of the branch that holds a row; null at the top level.
   * @param {Element} item
   */
  const parent = (item) => {
    const sub = item.closest('.tree-sub')
    if (!sub || !root.contains(sub)) return null
    const holder = sub.parentElement
    const row = holder?.matches('.tree-group') ? holder.querySelector('.tree-item') : sub.previousElementSibling
    return row?.matches('.tree-item') ? /** @type {HTMLElement} */ (row) : null
  }
  /** @param {Element} item @param {Element} branch */
  const within = (item, branch) => {
    for (let row = parent(item); row; row = parent(row)) if (row === branch) return true
    return false
  }
  /**
   * Whether a row is on screen: not hidden, and inside no closed branch.
   * @param {Element} item
   */
  const shown = (item) => {
    if (item.closest('[hidden]')) return false
    for (let row = parent(item); row; row = parent(row)) if (isClosed(row)) return false
    return true
  }
  /** @param {Element} item */
  const enabled = (item) => !(/** @type {HTMLButtonElement} */ (item).disabled) && item.getAttribute('aria-disabled') !== 'true'
  /** @param {Element} item */
  const label = (item) => (item.textContent ?? '').replace(/\s+/g, ' ').trim().toLowerCase()
  /**
   * A row that can be selected: a treeitem that is not a branch, or a branch that says `aria-selected`.
   * @param {Element} item
   */
  const selectable = (item) => item.getAttribute('role') === 'treeitem' && (!isBranch(item) || item.hasAttribute('aria-selected'))
  /**
   * Take the selection from a row. A branch keeps the attribute, which is what says it can be selected.
   * @param {Element} item
   */
  const unselect = (item) => {
    if (isBranch(item)) item.setAttribute('aria-selected', 'false')
    else item.removeAttribute('aria-selected')
  }
  /** @param {Element} item */
  const isSelected = (item) => item.getAttribute('aria-selected') === 'true'

  /** @param {Element} item */
  const changed = (item) => {
    for (const type of ['input', 'change']) root.dispatchEvent(new CustomEvent(type, { bubbles: true, detail: { item } }))
  }

  /**
   * Mark the selected rows of a multiselectable tree, `true` or `false` on each row that can be selected.
   * @param {Set<Element>} selected
   * @returns {boolean} Whether a row changed.
   */
  function mark(selected) {
    let moved = false
    for (const row of all()) {
      if (!selectable(row)) continue
      const next = String(selected.has(row))
      if (isSelected(row) !== selected.has(row)) moved = true
      if (row.getAttribute('aria-selected') !== next) row.setAttribute('aria-selected', next)
    }
    return moved
  }

  /**
   * Give each branch of a checkbox tree the state of the rows under it: `true` when all of them are checked,
   * `false` when none is, `mixed` otherwise. A branch with no rows under it keeps its own.
   */
  function settle() {
    const rows = all()
    /** @type {Map<Element, Element[]>} The checkable rows right under each branch. */
    const under = new Map()
    for (const row of rows) {
      const branch = parent(row)
      if (!branch || !row.hasAttribute('aria-checked')) continue
      const children = under.get(branch) ?? []
      children.push(row)
      under.set(branch, children)
    }
    // Deepest first: the rows of a branch come after it in the document, so a branch reads settled rows.
    for (const row of rows.toReversed()) {
      const children = under.get(row)
      if (!children || !row.hasAttribute('aria-checked')) continue
      const states = children.map((child) => child.getAttribute('aria-checked'))
      const state = states.every((each) => each === 'true') ? 'true' : states.every((each) => each === 'false') ? 'false' : 'mixed'
      if (row.getAttribute('aria-checked') !== state) row.setAttribute('aria-checked', state)
    }
    // A row's hidden field posts while the row is checked: a form sends the checked rows that carry one.
    for (const row of rows) {
      if (!row.hasAttribute('aria-checked')) continue
      for (const field of /** @type {NodeListOf<HTMLInputElement>} */ (row.querySelectorAll('input[type="hidden"]'))) {
        const off = row.getAttribute('aria-checked') !== 'true'
        if (rowOf(field) === row && field.disabled !== off) field.disabled = off
      }
    }
  }

  /**
   * Check or uncheck a row and every row under it that is not disabled, and settle the branches above.
   * A mixed row is checked, unless every row under it that can change is checked already.
   * @param {HTMLElement} item
   */
  function check(item) {
    const below = all().filter((row) => within(row, item) && row.hasAttribute('aria-checked') && enabled(row))
    const state = item.getAttribute('aria-checked')
    const next = state === 'true' || (state === 'mixed' && below.every((row) => row.getAttribute('aria-checked') === 'true')) ? 'false' : 'true'
    for (const row of [item, ...below]) row.setAttribute('aria-checked', next)
    settle()
    changed(item)
  }

  const detach = /** @type {(() => void) & TreeControl} */ (Object.defineProperty(() => controller.abort(), 'value', {
    enumerable: true,
    get: () => {
      if (checkable()) return all().filter((item) => !isBranch(item) && item.getAttribute('aria-checked') === 'true').map(valueOf)
      const selected = all().filter(isSelected).map(valueOf)
      return multiple() ? selected : selected[0] ?? null
    },
    set: (/** @type {string | string[] | null} */ next) => {
      // A row stands for a string: a number given for it is the same value.
      const values = next === null || next === undefined ? [] : [next].flat().map(String)
      if (checkable()) {
        for (const item of all()) {
          if (isBranch(item) || !item.hasAttribute('aria-checked')) continue
          const state = String(values.includes(valueOf(item)))
          if (item.getAttribute('aria-checked') !== state) item.setAttribute('aria-checked', state)
        }
        settle()
        return
      }
      if (multiple()) {
        mark(new Set(all().filter((item) => selectable(item) && values.includes(valueOf(item)))))
        return
      }
      // One row at most, and never a branch that only folds: `aria-selected` on it would say that it can be selected.
      const chosen = values.length ? all().find((item) => valueOf(item) === values[0] && (!isBranch(item) || item.hasAttribute('aria-selected'))) : undefined
      for (const item of all()) {
        if (item === chosen) item.setAttribute('aria-selected', 'true')
        else if (isSelected(item)) unselect(item)
      }
    }
  }))

  /** @type {Map<HTMLElement, string | null>} Each row's `tabindex` before the script wrote one. */
  const original = new Map()
  /**
   * Put one row in the tab order and take the others out.
   * @param {HTMLElement | undefined} stop
   */
  function rove(stop) {
    if (!stop) return
    for (const item of all()) {
      if (!original.has(item)) original.set(item, item.getAttribute('tabindex'))
      const index = item === stop ? '0' : '-1'
      if (item.getAttribute('tabindex') !== index) item.setAttribute('tabindex', index)
    }
  }
  /** @param {HTMLElement | undefined} item */
  function focus(item) {
    if (!item) return
    rove(item)
    item.focus()
  }
  /** Keep the tab stop on a row that can take focus: a branch that closes over it takes it. */
  function mend() {
    let stop = all().find((item) => item.getAttribute('tabindex') === '0') ?? null
    while (stop && !(shown(stop) && enabled(stop))) stop = parent(stop)
    rove(stop ?? all().find((item) => shown(item) && enabled(item)))
  }

  /** @param {HTMLElement} item */
  function select(item) {
    if (isSelected(item)) return
    for (const other of all()) if (isSelected(other)) unselect(other)
    item.setAttribute('aria-selected', 'true')
    changed(item)
  }

  /** @type {HTMLElement | null} The row a run starts from in a multiselectable tree: the one chosen last. */
  let anchor = null
  /**
   * Select, in a multiselectable tree: one row alone, or one row more or less.
   * @param {HTMLElement} item @param {boolean} alone
   */
  function choose(item, alone) {
    anchor = item
    const selected = new Set(alone ? [] : all().filter(isSelected))
    if (alone || !selected.has(item)) selected.add(item)
    else selected.delete(item)
    if (mark(selected)) changed(item)
  }
  /**
   * Select every visible row from the anchor to a row, both included, and leave the others as they are.
   * @param {HTMLElement} to
   */
  function run(to) {
    const rows = all().filter((row) => shown(row) && enabled(row))
    const end = rows.indexOf(to)
    if (end < 0) return
    const from = anchor && rows.includes(anchor) ? rows.indexOf(anchor) : end
    if (!anchor) anchor = to
    const selected = new Set([...all().filter(isSelected), ...rows.slice(Math.min(from, end), Math.max(from, end) + 1).filter(selectable)])
    if (mark(selected)) changed(to)
  }
  /** Select every visible row, or none when they all are. */
  function every() {
    const rows = all().filter((row) => shown(row) && enabled(row) && selectable(row))
    if (!rows.length) return
    const already = rows.every(isSelected)
    if (mark(new Set(already ? [] : rows))) changed(rows[0])
  }

  /** @type {((back: boolean) => void) | null} Ends the rename under way. */
  let renaming = null
  /** @type {HTMLElement | null} The editable that stands in for a label while a row is renamed. */
  let editor = null
  /**
   * Turn a row's label into an editable in place. Returns whether it did.
   * @param {HTMLElement} item
   */
  function edit(item) {
    const words = /** @type {HTMLElement | undefined} */ ([...item.querySelectorAll('.tree-label')].find((part) => rowOf(part) === item))
    if (!words || !enabled(item) || renaming) return false
    const document = root.ownerDocument
    const text = (words.textContent ?? '').trim()
    const value = valueOf(item)
    // The editable's own markup, as its contract has it: the preview holds the cell open while the field is shown.
    const holder = document.createElement('span')
    holder.className = 'editable'
    const preview = document.createElement('button')
    preview.type = 'button'
    preview.className = 'editable-preview'
    preview.tabIndex = -1
    preview.textContent = text
    const field = document.createElement('input')
    field.className = 'editable-field'
    field.setAttribute('value', text)
    field.required = true
    field.hidden = true
    field.setAttribute('aria-label', renameLabel(text))
    holder.append(preview, field)
    words.hidden = true
    words.after(holder)
    const control = editable(holder)
    editor = holder
    const listening = new AbortController()

    renaming = (back) => {
      renaming = editor = null
      listening.abort()
      control()
      holder.remove()
      words.hidden = false
      if (back) focus(item)
      else mend()
    }
    // What the field says is the editable's: the tree says `rename` instead.
    for (const type of ['input', 'change']) holder.addEventListener(type, (event) => event.stopPropagation(), { signal: listening.signal })
    field.addEventListener('change', () => {
      const next = field.value
      // Write the text the row holds, not a new node, so a framework that wrote it keeps it.
      const only = words.firstChild
      if (only && only === words.lastChild && only.nodeType === 3) only.nodeValue = next
      else words.textContent = next
      root.dispatchEvent(new CustomEvent('rename', { bubbles: true, detail: { item, value, label: next } }))
    }, { signal: listening.signal })
    // Enter and Escape close the field in the editable's own listener, which comes first: focus returns to the row.
    field.addEventListener('keydown', () => { if (field.hidden) renaming?.(true) }, { signal: listening.signal })
    // Leaving the field saves it, or puts it back; focus stays where the reader took it. Hiding the field on
    // Enter blurs it too, so this waits a task, after the keydown above has given focus back to the row.
    field.addEventListener('blur', () => setTimeout(() => { if (field.hidden) renaming?.(false) }), { signal: listening.signal })
    control.edit()
    return true
  }

  /* Moving rows. Everything here reads the tree as it stands; what a carry holds is let go in release(). */

  /** What a row is called: its `aria-label`, or the words of its label. */
  const nameOf = (/** @type {Element} */ item) => item.getAttribute('aria-label') ?? ((item.querySelector('.tree-label') ?? item).textContent ?? '').replace(/\s+/g, ' ').trim()
  /** The rows right under a branch, or at the top level, in order. */
  const childrenOf = (/** @type {Element | null} */ branch) => all().filter((row) => parent(row) === branch)
  /** The same without one row: the list a row on its way is placed in. */
  const othersOf = (/** @type {Element | null} */ branch, /** @type {Element} */ item) => childrenOf(branch).filter((row) => row !== item)
  /**
   * In a sorted tree, the place a row is sent to in a branch: after the rows it holds, before the locked ones
   * the branch ends with. The page draws it where its own order says.
   * @param {HTMLElement | null} branch @param {HTMLElement} item
   */
  const last = (branch, item) => {
    const others = othersOf(branch, item)
    return others.findLastIndex((row) => !locked(row)) + 1 || others.length
  }
  /** @param {HTMLElement} item @returns {TreePlace} */
  const placeOf = (item) => {
    const branch = parent(item)
    return { parent: branch, index: childrenOf(branch).indexOf(item) }
  }
  const same = (/** @type {TreePlace} */ a, /** @type {TreePlace} */ b) => a.parent === b.parent && a.index === b.index
  /** The list that holds the rows of a branch, or of the top level. */
  const listOf = (/** @type {Element | null} */ branch) => branch ? sub(branch) : root
  /** A locked row keeps its place: it is not carried, takes no rows, and no sibling crosses it. */
  const locked = (/** @type {Element} */ item) => !enabled(item) || item.getAttribute('draggable') === 'false'
  /**
   * The nodes that move with a row: the one that holds it in its list, or the row and the tree-sub after it
   * where nothing wraps them.
   * @param {HTMLElement} item
   */
  const unit = (item) => {
    const list = parent(item) ? item.closest('.tree-sub') : root
    /** @type {HTMLElement} */
    let node = item
    while (node.parentElement && node.parentElement !== list) node = node.parentElement
    if (node !== item) return [node]
    const under = item.nextElementSibling
    return under?.matches('.tree-sub') ? [item, /** @type {HTMLElement} */ (under)] : [item]
  }
  /** The status region: inside the root, or right after it. */
  const status = () => root.querySelector('.tree-status') ?? (root.nextElementSibling?.matches('.tree-status') ? root.nextElementSibling : null)
  /**
   * What a message is given for a row at a place.
   * @param {HTMLElement} item @param {TreePlace} at
   * @returns {[string, string, number, number]}
   */
  const spoken = (item, at) => [nameOf(item), at.parent ? nameOf(at.parent) : '', at.index + 1, othersOf(at.parent, item).length + 1]

  /** Say something in the status region, after a pause, so a focus announcement does not swallow it. */
  let saying = 0
  const announce = (/** @type {string} */ text) => {
    const region = status()
    if (!region) return
    region.textContent = ''
    clearTimeout(saying)
    saying = /** @type {any} */ (setTimeout(() => { region.textContent = text }, 400))
  }

  /** @param {HTMLElement} item @param {TreePlace} to @returns {TreeMove} */
  const moveOf = (item, to) => ({ item, value: valueOf(item), parent: to.parent, index: to.index, from: placeOf(item) })

  /**
   * Why a row may not go to a place: the locked row that says so, or nothing more than a no. Null when it may.
   * @param {HTMLElement} item @param {TreePlace} to
   * @returns {{ locked?: HTMLElement } | null}
   */
  function refusal(item, to) {
    const branch = to.parent
    if (locked(item)) return { locked: item }
    // No row goes into itself or under itself, or into a row that holds no list.
    if (branch && (branch === item || within(branch, item) || !sub(branch))) return {}
    if (branch && locked(branch)) return { locked: branch }
    const others = othersOf(branch, item)
    if (to.index < 0 || to.index > others.length) return {}
    const from = placeOf(item)
    if (from.parent === branch) {
      // Among its siblings a row does not cross a locked one.
      const crossed = others.slice(Math.min(from.index, to.index), Math.max(from.index, to.index)).find(locked)
      if (crossed) return { locked: crossed }
    } else {
      // A row that arrives leaves the locked rows a list begins and ends with where they are.
      const head = others.findIndex((row) => !locked(row))
      const tail = others.findLastIndex((row) => !locked(row)) + 1
      if (head < 0 ? to.index < others.length : to.index < head) return { locked: others[to.index] }
      if (head >= 0 && to.index > tail) return { locked: others[to.index - 1] }
    }
    return allow && !allow(moveOf(item, to)) ? {} : null
  }

  /**
   * @type {{ item: HTMLElement, keys: boolean, home: TreePlace, target: TreePlace, opened: HTMLElement[] } | null}
   * The row that is carried, where it was, where it would land, and the branches opened on the way.
   */
  let carry = null
  /** @type {{ id: number, item: HTMLElement, startX: number, startY: number, x: number, y: number, dragging: boolean, frame: number } | null} The press that may become a drag. */
  let press = null
  /** Whether a drag has just ended: the click its release makes is not a click on a row. */
  let released = false
  /** Whether Space has just dropped a row: the key coming up activates nothing. */
  let spaced = false
  /** @type {HTMLElement | null} The closed branch the pointer rests in, and the wait that opens it. */
  let resting = null
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let rest
  /**
   * @type {{ value: string, parent: string | null, index: number, among: boolean, focus: boolean, seen: boolean } | null}
   * A move the page took over: the row is found again by its value when the page has drawn it. `among` says
   * the row stays in its branch, where only its place tells that it has been drawn.
   */
  let awaiting = null

  const marks = ['tree-item-target', 'tree-item-into', 'tree-sub-target', 'tree-target']
  /** @type {HTMLElement | null} The row ringed for what the page carries itself, and the wait that opens it. */
  let marked = null
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let lingering
  /**
   * Ring the row that would take what the page carries, or no row.
   * @param {HTMLElement | null} item
   * @returns {boolean} Whether the row took the ring.
   */
  function offer(item) {
    // While the tree carries a row of its own the marks are that carry's.
    if (carry) return false
    const row = item && rowOf(item) === item && enabled(item) ? item : null
    if (row === marked) return Boolean(row)
    show()
    marked = row
    if (!row) return false
    row.classList.add('tree-item-into')
    // A mark that rests on a closed branch opens it, so a row inside it can be reached.
    if (isBranch(row) && isClosed(row)) {
      lingering = setTimeout(() => {
        if (marked === row && row.isConnected && isClosed(row)) setOpen(row, true)
      }, REST)
    }
    return true
  }
  /**
   * Mark the place the carried row would land in, with one class, and take the last mark away.
   * @returns {Element | null} What carries the mark.
   */
  function show() {
    clearTimeout(lingering)
    marked = null
    for (const name of marks) {
      for (const each of [root, ...root.querySelectorAll(`.${name}`)]) if (each.classList.contains(name)) each.classList.remove(name)
    }
    if (!carry || same(carry.target, carry.home)) return null
    const { parent: branch, index } = carry.target
    // In a sorted tree the place is the branch: its row is ringed, open or closed, and the top level is the tree's foot.
    if (sorted) {
      const at = branch ?? root
      at.classList.add(branch ? 'tree-item-into' : 'tree-target')
      return at
    }
    const others = othersOf(branch, carry.item)
    const visible = (/** @type {Element} */ row) => !row.closest('[hidden]')
    // A branch that is closed or holds nothing to stand among shows no gap: the branch itself is the place.
    if (branch && (!isBranch(branch) || isClosed(branch) || !others.some(visible))) {
      branch.classList.add('tree-item-into')
      return branch
    }
    const before = others.slice(index).find(visible)
    const at = before ?? listOf(branch)
    at?.classList.add(before ? 'tree-item-target' : branch ? 'tree-sub-target' : 'tree-target')
    return at
  }

  /** The row a press on its handle picked up, without a drag. @type {ReturnType<typeof lift> | null} */
  let lifted = null

  /** Let go of everything a carry holds: the one way a carry ends, however it ends. */
  function release() {
    const held = carry
    carry = null
    lifted?.release()
    clearTimeout(rest)
    resting = null
    if (press) {
      if (press.frame) cancelAnimationFrame(press.frame)
      try {
        if (root.hasPointerCapture?.(press.id)) root.releasePointerCapture(press.id)
      } catch {
        // A pointer the browser no longer knows holds no capture.
      }
      press = null
    }
    held?.item.classList.remove('tree-item-carried')
    show()
    return held
  }

  /** @param {HTMLElement} list @param {HTMLElement} node @param {Node | null} before */
  const put = (list, node, before) => {
    const host = /** @type {any} */ (list)
    if (typeof host.moveBefore === 'function') {
      try {
        host.moveBefore(node, before)
        return
      } catch {
        // A node that cannot be moved atomically is inserted again.
      }
    }
    list.insertBefore(node, before)
  }

  /** Write the level, the place and the size of its set again on each row that carries them. */
  function renumber() {
    const rows = all()
    /** @type {Map<Element | null, Element[]>} */
    const lists = new Map()
    for (const row of rows) {
      const branch = parent(row)
      lists.set(branch, [...(lists.get(branch) ?? []), row])
    }
    const write = (/** @type {Element} */ row, /** @type {string} */ name, /** @type {number} */ value) => {
      if (row.hasAttribute(name) && row.getAttribute(name) !== String(value)) row.setAttribute(name, String(value))
    }
    for (const row of rows) {
      let level = 1
      for (let branch = parent(row); branch; branch = parent(branch)) level += 1
      const among = lists.get(parent(row)) ?? []
      write(row, 'aria-level', level)
      write(row, 'aria-posinset', among.indexOf(row) + 1)
      write(row, 'aria-setsize', among.length)
    }
  }

  /**
   * Move a row, with all it holds, to a place in the document.
   * @param {HTMLElement} item @param {TreePlace} to
   */
  function relocate(item, to) {
    const old = parent(item)
    const list = /** @type {HTMLElement | null} */ (listOf(to.parent))
    if (!list) return
    const next = othersOf(to.parent, item)[to.index]
    const before = next ? unit(next)[0] ?? null : null
    for (const node of unit(item)) put(list, node, before)
    // A branch whose last row left is a leaf that still takes rows: it has nothing to expand, or to wait for.
    if (old && old !== to.parent && !group(old) && empty(old)) {
      old.removeAttribute('aria-expanded')
      old.removeAttribute('aria-busy')
      if (old.getAttribute('aria-checked') === 'mixed') old.setAttribute('aria-checked', 'false')
    }
  }

  /**
   * A row stands in its new place: open the way to it, write what the move changed, and say so.
   * @param {HTMLElement} item @param {boolean} take Whether the row takes focus. @param {boolean} seen Whether that focus shows a ring.
   */
  function landed(item, take, seen) {
    for (let row = parent(item); row; row = parent(row)) {
      const details = group(row)
      if (details ? !details.open : row.getAttribute('aria-expanded') !== 'true') setOpen(row, true)
    }
    renumber()
    if (checkable()) settle()
    rove(item)
    if (take) {
      item.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
      item.focus(/** @type {FocusOptions} */ ({ preventScroll: true, focusVisible: seen }))
    }
    announce(say.drop(...spoken(item, placeOf(item))))
  }

  /**
   * Move a row to a place, unless the place is its own or is refused. The page may take the move over.
   * @param {HTMLElement} item @param {TreePlace} to @param {boolean} [take] @param {boolean} [seen]
   * @returns {boolean} Whether the row was moved, or handed to the page.
   */
  function commit(item, to, take = true, seen = true) {
    if (same(to, placeOf(item)) || refusal(item, to)) return false
    const detail = moveOf(item, to)
    if (!root.dispatchEvent(new CustomEvent('move', { bubbles: true, cancelable: true, detail }))) {
      awaiting = { value: detail.value, parent: to.parent ? valueOf(to.parent) : null, index: to.index, among: detail.from.parent === to.parent, focus: take, seen }
      return true
    }
    relocate(item, to)
    landed(item, take, seen)
    return true
  }

  /**
   * Aim the carried row at a place, if it may go there.
   * @param {TreePlace} to @param {boolean} told Whether the keys chose it: the place is opened, shown and said.
   */
  function aim(to, told) {
    if (!carry) return
    const { item, home } = carry
    const no = same(to, home) ? null : refusal(item, to)
    if (no) {
      if (told) announce(no.locked ? say.locked(nameOf(no.locked)) : say.refused(nameOf(item), to.parent ? nameOf(to.parent) : ''))
      return
    }
    carry.target = to
    // The keys open the branch they go into, so the place is seen; Escape closes it again. A sorted tree rings
    // the branch's own row, which is seen as it is.
    if (told && !sorted && to.parent && isBranch(to.parent) && isClosed(to.parent)) {
      carry.opened.push(to.parent)
      setOpen(to.parent, true)
    }
    const at = show()
    if (!told) return
    ;(at ?? item).scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
    announce(sorted && !same(to, home) ? say.into(nameOf(item), to.parent ? nameOf(to.parent) : '') : say.move(...spoken(item, to)))
  }

  /**
   * Close the branches a carry opened, but for the ones that lead to a place.
   * @param {HTMLElement[]} opened @param {HTMLElement | null} [keep]
   */
  function shut(opened, keep = null) {
    for (const row of opened.toReversed()) {
      if (!row.isConnected || isClosed(row) || (keep && (row === keep || within(keep, row)))) continue
      setOpen(row, false)
    }
  }

  /**
   * Pick a row up with the keys.
   * @param {HTMLElement} item
   */
  function grab(item) {
    if (locked(item)) {
      announce(say.locked(nameOf(item)))
      return
    }
    release()
    const home = placeOf(item)
    carry = { item, keys: true, home, target: home, opened: [] }
    item.classList.add('tree-item-carried')
    announce(say.grab(...spoken(item, home)))
  }

  /**
   * Put the carried row where it was aimed.
   * @param {boolean} [take] Whether the row takes focus there. @param {boolean} [seen] Whether that focus shows a ring.
   */
  function drop(take = true, seen = true) {
    const held = release()
    if (!held?.item.isConnected) return
    const { item, home, target, opened } = held
    if (same(target, home)) {
      shut(opened)
      announce(say.move(...spoken(item, home)))
      return
    }
    shut(opened, target.parent)
    if (!commit(item, target, take, seen)) announce(say.refused(nameOf(item), target.parent ? nameOf(target.parent) : ''))
  }

  /** Put everything back: the row stays where it was, and what the carry opened closes. */
  function cancel() {
    const held = release()
    if (!held) return
    shut(held.opened)
    if (held.item.isConnected) announce(say.cancel(...spoken(held.item, placeOf(held.item))))
  }

  /**
   * The keys of a carry: the arrows choose a place, Enter and Space drop, Escape puts back.
   * @param {KeyboardEvent} event
   */
  function steer(event) {
    if (!carry) return
    const { key } = event
    if (key === 'Tab') return
    event.preventDefault()
    // Where a browser activates a summary or a button as Space comes up, that keyup is the drop's, not the row's.
    spaced = key === ' '
    if (key === 'Enter' || key === ' ') return drop()
    if (key === 'Escape') {
      // The Escape that cancels a carry closes nothing around the tree.
      event.stopPropagation()
      return cancel()
    }
    const rtl = getComputedStyle(root).direction === 'rtl'
    if (sorted) return walk(key, rtl)
    const { item, target: { parent: branch, index } } = carry
    const others = othersOf(branch, item)
    /** @type {TreePlace | null} */
    let to = null
    if (key === 'ArrowDown') to = index < others.length ? { parent: branch, index: index + 1 } : null
    else if (key === 'ArrowUp') to = index > 0 ? { parent: branch, index: index - 1 } : null
    else if (key === 'Home') to = { parent: branch, index: 0 }
    else if (key === 'End') to = { parent: branch, index: others.length }
    else if (key === (rtl ? 'ArrowRight' : 'ArrowLeft')) to = branch ? { parent: parent(branch), index: othersOf(parent(branch), item).indexOf(branch) + 1 } : null
    else if (key === (rtl ? 'ArrowLeft' : 'ArrowRight')) {
      const above = others[index - 1]
      to = above ? { parent: above, index: othersOf(above, item).length } : null
    }
    if (to && !same(to, carry.target)) aim(to, true)
  }

  /**
   * In a sorted tree, the place a branch gives the carried row: where it is, when that is the branch it is in.
   * @param {HTMLElement | null} branch
   * @returns {TreePlace}
   */
  const inside = (branch) => {
    if (!carry) return { parent: branch, index: 0 }
    return branch === carry.home.parent ? carry.home : { parent: branch, index: last(branch, carry.item) }
  }
  /** Whether a branch may take the carried row, or is the one it is in. @param {HTMLElement | null} branch */
  const takes = (branch) => {
    if (!carry) return false
    const to = inside(branch)
    return same(to, carry.home) || !refusal(carry.item, to)
  }

  /**
   * The keys of a carry in a sorted tree: they walk the branches the row may go into, the top level first.
   * @param {string} key @param {boolean} rtl
   */
  function walk(key, rtl) {
    if (!carry) return
    const { item, target: { parent: branch } } = carry
    /** @type {(HTMLElement | null)[]} The top level, then every branch on screen the row is not part of. */
    const stops = [null, ...all().filter((row) => shown(row) && sub(row) && row !== item && !within(row, item))]
    const at = stops.indexOf(branch)
    /** @type {HTMLElement | null | undefined} */
    let to
    if (key === 'ArrowDown') to = stops.slice(at + 1).find(takes)
    else if (key === 'ArrowUp') to = stops.slice(0, Math.max(at, 0)).findLast(takes)
    else if (key === 'Home') to = stops.find(takes)
    else if (key === 'End') to = stops.findLast(takes)
    else if (key === (rtl ? 'ArrowRight' : 'ArrowLeft')) {
      // Out to the branch that holds this one, or past it to the first one out that takes the row.
      for (let out = branch ? parent(branch) : undefined; out !== undefined; out = out ? parent(out) : undefined) {
        if (takes(out)) {
          to = out
          break
        }
      }
    } else if (key === (rtl ? 'ArrowLeft' : 'ArrowRight')) {
      // Into the first branch inside this one, or at the top level, that takes the row; a closed one opens to show it.
      to = all().find((row) => parent(row) === branch && sub(row) && row !== item && takes(row))
      if (to && branch && isBranch(branch) && isClosed(branch)) {
        carry.opened.push(branch)
        setOpen(branch, true)
      }
    }
    if (to !== undefined && to !== branch) aim(inside(to), true)
  }

  /**
   * The places after a row, nearest the pointer first. After the last row of a branch there are several, one
   * for each branch that ends there, and how far in the pointer stands chooses among them.
   * @param {HTMLElement} row @param {HTMLElement} item @param {number} x
   */
  function after(row, item, x) {
    const rtl = getComputedStyle(root).direction === 'rtl'
    /** @type {{ place: TreePlace, start: number }[]} */
    const levels = []
    for (let each = /** @type {HTMLElement | null} */ (row); each; each = parent(each)) {
      const others = othersOf(parent(each), item)
      const box = each.getBoundingClientRect()
      levels.push({ place: { parent: parent(each), index: others.indexOf(each) + 1 }, start: rtl ? box.right : box.left })
      if (others.at(-1) !== each) break
    }
    // The deepest level whose rows start at or before the pointer; a pointer before them all means the shallowest.
    const found = levels.findIndex((level) => rtl ? x <= level.start : x >= level.start)
    const at = found < 0 ? levels.length - 1 : found
    return [...levels.slice(at), ...levels.slice(0, at).toReversed()].map((level) => level.place)
  }

  /** Find the place under the pointer from where the rows stand, and mark it. @param {{ x: number, y: number } | null} [at] */
  function point(at = press) {
    if (!carry || !at) return
    const { item, home } = carry
    const { x, y } = at
    const reach = 24
    const frame = root.getBoundingClientRect()
    /** @type {TreePlace | null} */
    let to = null
    /** @type {HTMLElement | null} */
    let closed = null
    const rows = all().filter(shown)
    const own = rows.filter((row) => row === item || within(row, item)).map((row) => row.getBoundingClientRect())
    const onItself = own.length > 0 && y >= /** @type {DOMRect} */ (own[0]).top && y <= /** @type {DOMRect} */ (own.at(-1)).bottom
    if (!onItself && x >= frame.left - reach && x <= frame.right + reach && y >= frame.top - reach && y <= frame.bottom + reach) {
      const others = rows.filter((row) => row !== item && !within(row, item))
      const boxes = others.map((row) => row.getBoundingClientRect())
      const found = boxes.findIndex((box) => y < box.bottom)
      const nearest = found < 0 ? others.length - 1 : found
      const row = others[nearest]
      const box = boxes[nearest]
      if (row && box && sorted) {
        // The order is the page's: the row under the pointer when it takes rows, the branch that holds it when it
        // does not, and under the last row the top level. A branch that refuses the row is no place.
        const branch = y > box.bottom ? null : sub(row) ? row : parent(row)
        to = takes(branch) ? inside(branch) : null
        if (to && to.parent === row && isBranch(row) && isClosed(row)) closed = row
      } else if (row && box) {
        const part = box.height ? Math.max(0, Math.min(1, (y - box.top) / box.height)) : 0
        const before = { parent: parent(row), index: othersOf(parent(row), item).indexOf(row) }
        const open = isBranch(row) && !isClosed(row) && othersOf(row, item).some(shown)
        /** @type {TreePlace[]} */
        const places = []
        // Under an open branch's row stands its first row: the lower half of the row is the place before that one.
        // The side of the row the pointer is on comes first, and the other side when that one is refused.
        if (open) places.push(...(part < 0.5 ? [before, { parent: row, index: 0 }] : [{ parent: row, index: 0 }, before]))
        else {
          // The middle of a row that takes rows is the place inside it, after the rows it holds.
          if (sub(row) && part >= 0.25 && part <= 0.75) places.push({ parent: row, index: othersOf(row, item).length })
          const behind = after(row, item, x)
          places.push(...(part < 0.5 ? [before, ...behind] : [...behind, before]))
        }
        to = places.find((place) => same(place, home) || !refusal(item, place)) ?? null
        if (to && to.parent === row && !open && isBranch(row) && isClosed(row)) closed = row
      }
    }
    carry.target = to ?? home
    show()
    if (closed === resting) return
    clearTimeout(rest)
    resting = closed
    if (!closed) return
    // A pointer that rests on a closed branch opens it, so a place inside it can be chosen.
    rest = setTimeout(() => {
      resting = null
      if (!carry || !closed.isConnected || !isClosed(closed)) return
      carry.opened.push(closed)
      setOpen(closed, true)
      point(at)
    }, REST)
  }

  /** What scrolls the tree: the nearest box around it that scrolls up and down, or the page. */
  const scroller = () => {
    for (let each = /** @type {HTMLElement | null} */ (root); each; each = each.parentElement) {
      if (each.scrollHeight > each.clientHeight && /auto|scroll/.test(getComputedStyle(each).overflowY)) return each
    }
    return /** @type {HTMLElement | null} */ (page.scrollingElement)
  }
  /** While the pointer is near an end of what scrolls the tree, scroll it, faster the further into the end. */
  function scroll(/** @type {number} */ time, /** @type {number} */ last = time) {
    if (!press?.dragging) return
    const host = scroller()
    if (host) {
      const box = host === page.scrollingElement ? { top: 0, bottom: page.defaultView?.innerHeight ?? 0 } : host.getBoundingClientRect()
      const zone = Math.min(edge, (box.bottom - box.top) / 3)
      const depth = zone <= 0 ? 0 : press.y < box.top + zone ? press.y - (box.top + zone) : press.y > box.bottom - zone ? press.y - (box.bottom - zone) : 0
      const by = zone <= 0 ? 0 : Math.max(-2, Math.min(2, depth / zone)) * (pace / 2) * Math.min(64, time - last)
      if (by) {
        const from = host.scrollTop
        host.scrollTop += by
        // The pointer has not moved, but what is under it has.
        if (host.scrollTop !== from) point()
      }
    }
    press.frame = requestAnimationFrame((next) => scroll(next, time))
  }

  /**
   * End the press, or the drag.
   * @param {boolean} keep Whether to drop the row where the pointer is.
   */
  function finish(keep) {
    if (!press) return
    if (!press.dragging) {
      press = null
      return
    }
    // The release of a drag clicks whatever is under it; that click is not a click on a row. It comes in the
    // same task as the release, or not at all, as when the pointer was let go outside the tree.
    released = true
    setTimeout(() => { released = false })
    if (keep) drop(true, false)
    else cancel()
  }

  if (movable) {
    // Without a drag: a press picks a row up by its handle, and the next one says where it goes.
    lifted = lift(page, signal, (target) => {
      const grip = /** @type {HTMLElement | null} */ (target.closest('.tree-handle'))
      const item = grip && rowOf(grip)
      return !item || locked(item) || renaming ? null : {
        on: grip,
        within: root,
        every: '*',
        focus: item,
        start: () => {
          rove(item)
          const home = placeOf(item)
          carry = { item, keys: false, home, target: home, opened: [] }
          item.classList.add('tree-item-carried')
          announce(say.point(...spoken(item, home)))
        },
        over: (event) => point({ x: event.clientX, y: event.clientY }),
        end: (set) => {
          if (set) return
          // Let go because its handle is dragged after all: the press that drags it goes on.
          const going = press
          press = null
          cancel()
          press = going
        },
        set: (_, event) => {
          point({ x: event.clientX, y: event.clientY })
          drop(true, false)
        }
      }
    })
    root.addEventListener('pointerdown', (event) => {
      // The press that puts a row down carries no other.
      if (lifted?.held && !lifted.held.contains(/** @type {Node} */ (event.target))) return
      released = false
      awaiting = null
      const target = /** @type {Element} */ (event.target)
      const item = rowOf(target)
      const grip = target.closest('.tree-handle')
      // A mouse carries a row by any part of it that does nothing else. A finger does not: there a press on a
      // row is the start of a scroll, and only the handle refuses to scroll.
      const whole = !grip && event.pointerType === 'mouse' && !target.closest('.tree-check, .editable')
      if (!item || !(grip || whole) || event.button !== 0 || !event.isPrimary || press || renaming) return
      // A row the keys hold is dropped where they chose before another is carried.
      if (carry?.keys) drop(false)
      // Under the handle nothing scrolls and no text is selected.
      if (grip) event.preventDefault()
      if (locked(item)) return
      // A press is still a click on the row until it moves: nothing is taken yet.
      press = { id: event.pointerId, item, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, dragging: false, frame: 0 }
    }, { signal })

    page.addEventListener('pointermove', (event) => {
      if (!press || event.pointerId !== press.id) return
      // A press whose release never arrived is not a drag once no button is down.
      if (event.pointerType === 'mouse' && event.buttons === 0) return finish(false)
      press.x = event.clientX
      press.y = event.clientY
      if (!press.dragging) {
        if (Math.hypot(press.x - press.startX, press.y - press.startY) < threshold || !press.item.isConnected) return
        press.dragging = true
        const { item } = press
        const home = placeOf(item)
        carry = { item, keys: false, home, target: home, opened: [] }
        item.classList.add('tree-item-carried')
        page.getSelection?.()?.removeAllRanges()
        try {
          root.setPointerCapture?.(press.id)
        } catch {
          // A pointer the browser no longer knows cannot be captured; the document still hears it.
        }
        if (typeof requestAnimationFrame === 'function') press.frame = requestAnimationFrame((time) => scroll(time))
      }
      point()
    }, { signal })
    page.addEventListener('pointerup', (event) => {
      if (press && event.pointerId === press.id) finish(true)
    }, { signal })
    page.addEventListener('pointercancel', (event) => {
      if (press && event.pointerId === press.id) finish(false)
    }, { signal })
    // A capture taken away during a drag, by the browser or by another script, ends it where it started. The
    // capture a finger gives the handle it touched is not that one: the tree takes it over as the drag starts.
    root.addEventListener('lostpointercapture', (event) => {
      if (press?.dragging && event.pointerId === press.id && event.target === root) finish(false)
    }, { signal })
    // A wheel or a key may scroll the tree under a pointer that holds still: the place is found again.
    page.addEventListener('scroll', () => {
      if (press?.dragging) point()
    }, { signal, capture: true, passive: true })
    page.addEventListener('keydown', (event) => {
      if (press?.dragging && event.key === 'Escape') {
        event.preventDefault()
        finish(false)
      }
    }, { signal, capture: true })
    // A row that is a link, or holds a picture, is carried by this script and not by the browser's own drag.
    root.addEventListener('dragstart', (event) => {
      if (rowOf(event.target)) event.preventDefault()
    }, { signal })
    root.addEventListener('keyup', (event) => {
      if (spaced && event.key === ' ') event.preventDefault()
      spaced = false
    }, { signal })
    // Leaving the row the keys hold drops it where they chose.
    root.addEventListener('focusout', (event) => {
      if (carry?.keys && event.target === carry.item) drop(false)
    }, { signal })
  }

  /** What pressed last: a finger's chevron is a wider target than a mouse's. A click does not say it in every browser. */
  let pointer = 'mouse'
  root.addEventListener('pointerdown', (event) => { pointer = event.pointerType }, { capture: true, signal })
  /**
   * Whether a branch has something of its own to do, so that only its chevron folds it: its row is a link, or
   * can be selected.
   * @param {Element} item
   */
  const acts = (item) => item.matches('a[href]') || selectable(item)
  /**
   * Whether a click stands on the chevron of a row: on the chevron itself, or in its target, which runs from the
   * start of the row across the chevron and is as tall as the row.
   * @param {HTMLElement} item @param {MouseEvent} event
   */
  const folds = (item, event) => {
    const chevron = item.querySelector('.tree-chevron')
    if (!chevron) return false
    if (chevron.contains(/** @type {Node} */ (event.target))) return true
    // A click a key or a script made stands nowhere.
    if (!event.detail) return false
    const row = item.getBoundingClientRect()
    const box = chevron.getBoundingClientRect()
    if (!box.width || event.clientY < row.top || event.clientY > row.bottom) return false
    const rtl = getComputedStyle(root).direction === 'rtl'
    const reach = Math.max(pointer === 'touch' ? TOUCH : TWISTY, rtl ? row.right - box.left : box.right - row.left)
    const from = rtl ? row.right - event.clientX : event.clientX - row.left
    return from >= 0 && from <= reach
  }

  /** The letters typed so far, and the pause that ends them. */
  let typed = ''
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let pause
  /**
   * Move to the next row that starts with what was typed. One letter typed again goes on to the next match.
   * @param {string} character @param {HTMLElement} item @param {HTMLElement[]} rows The rows the keys may land on.
   */
  function find(character, item, rows) {
    clearTimeout(pause)
    pause = setTimeout(() => { typed = '' }, PAUSE)
    typed += character.toLowerCase()
    const again = [...typed].every((letter) => letter === typed[0])
    const at = rows.indexOf(item)
    // A word that grows may still be the row in focus; a single letter looks from the row after it.
    const from = again || at < 0 ? at + 1 : at
    const order = [...rows.slice(from), ...rows.slice(0, from)]
    focus(order.find((row) => label(row).startsWith(again ? typed[0] : typed)))
  }

  root.addEventListener('keydown', (event) => {
    const item = /** @type {HTMLElement} */ (event.target)
    if (rowOf(item) !== item) return
    // A carried row answers the keys of its carry and no other; a pointer's carry answers Escape alone.
    if (carry) return carry.keys && carry.item === item ? steer(event) : undefined
    const command = event.ctrlKey || event.metaKey
    if (movable && event.altKey && event.key === 'Enter' && !command && !event.shiftKey) {
      event.preventDefault()
      awaiting = null
      grab(item)
      return
    }
    if (event.altKey) return
    const visible = all().filter(shown)
    const rows = visible.filter(enabled)
    const at = visible.indexOf(item)
    const next = () => visible.slice(at + 1).find(enabled)
    const previous = () => visible.slice(0, Math.max(at, 0)).findLast(enabled)

    if (multiple() && event.shiftKey) {
      /** @type {HTMLElement | undefined} */
      let to
      let known = true
      if (event.key === 'ArrowDown' && !command) to = next()
      else if (event.key === 'ArrowUp' && !command) to = previous()
      else if (event.key === 'Home' && command) to = rows[0]
      else if (event.key === 'End' && command) to = rows.at(-1)
      else if (event.key === ' ' && !command) to = enabled(item) ? item : undefined
      else known = false
      if (known) {
        event.preventDefault()
        typed = ''
        if (!to) return
        // A run that starts here starts from the row the keys were on.
        if (!anchor || !rows.includes(anchor)) anchor = item
        focus(to)
        run(to)
        return
      }
    }
    if (multiple() && command && !event.shiftKey && event.key.toLowerCase() === 'a') {
      event.preventDefault()
      // Held down, it would select every row and none by turns.
      if (!event.repeat) every()
      return
    }
    if (event.key === 'F2' && rename && !command && !event.shiftKey) {
      if (edit(item)) event.preventDefault()
      return
    }
    if (command) return

    const rtl = getComputedStyle(root).direction === 'rtl'
    const inward = rtl ? 'ArrowLeft' : 'ArrowRight'
    const outward = rtl ? 'ArrowRight' : 'ArrowLeft'
    const branch = isBranch(item) && enabled(item)
    // A character to find a row by. Space is one while a word is being typed, and activates otherwise.
    const letter = event.key.length === 1 && event.key !== '*' && (event.key !== ' ' || typed !== '')

    if (event.key === 'ArrowDown') focus(next())
    else if (event.key === 'ArrowUp') focus(previous())
    else if (event.key === 'Home') focus(rows[0])
    else if (event.key === 'End') focus(rows[rows.length - 1])
    else if (event.key === inward) {
      if (branch && isClosed(item)) setOpen(item, true)
      else if (branch) focus(visible.slice(at + 1).find((row) => enabled(row) && within(row, item)))
    } else if (event.key === outward) {
      if (branch && !isClosed(item)) setOpen(item, false)
      else {
        let row = parent(item)
        while (row && !enabled(row)) row = parent(row)
        focus(row ?? undefined)
      }
    } else if (event.key === '*') {
      const level = parent(item)
      for (const row of rows) if (parent(row) === level && isBranch(row) && isClosed(row)) setOpen(row, true)
    } else if (letter) find(event.key, item, rows)
    // A key held down acts once: its repeats would check and uncheck, select and unselect, open and close by turns.
    else if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault()
    else if (event.key === ' ' && checkable() && item.hasAttribute('aria-checked')) {
      if (enabled(item)) check(item)
    } else if (event.key === ' ' && multiple() && selectable(item)) {
      if (enabled(item)) choose(item, false)
    } else if (event.key === 'Enter' || event.key === ' ') {
      // A summary and a button answer both keys by themselves, and a link answers Enter.
      if (item.matches('summary, button') || (event.key === 'Enter' && item.matches('a[href]'))) return
      item.click()
    } else return
    // A key that moved or folded ends the word being typed.
    if (!letter) typed = ''
    event.preventDefault()
  }, { signal })

  // A disabled row does nothing: its link is not followed and its details stays as it is. Said on the way
  // down, before the row or anything around it acts on the click.
  root.addEventListener('click', (event) => {
    const item = rowOf(event.target)
    if (item && !enabled(item)) event.preventDefault()
    // The click a drag's release makes, and a tap on a handle, are not a click on the row.
    if (released || (movable && item && /** @type {Element} */ (event.target).closest('.tree-handle'))) {
      released = false
      event.preventDefault()
      event.stopPropagation()
    }
  }, { capture: true, signal })

  root.addEventListener('click', (event) => {
    const item = rowOf(event.target)
    const target = /** @type {Element} */ (event.target)
    // A click in the field of a rename is the field's.
    if (!item || !enabled(item) || target.closest('.editable')) return
    rove(item)
    const box = target.closest('.tree-check')
    if (item.hasAttribute('aria-checked') && (box || !isBranch(item))) {
      // The check of a summary or a link checks the row; the row does not open or follow.
      if (box) event.preventDefault()
      check(item)
      return
    }
    if (group(item)) return
    const own = item.hasAttribute('aria-expanded') && acts(item)
    const twisty = own && folds(item, /** @type {MouseEvent} */ (event))
    // The chevron of a branch that is a link folds it, and does not follow the link.
    if (twisty) event.preventDefault()
    if (item.hasAttribute('aria-expanded') && (!own || twisty)) setOpen(item, isClosed(item))
    else if (!selectable(item)) return
    else if (!multiple()) select(item)
    else if (/** @type {MouseEvent} */ (event).shiftKey) run(item)
    else choose(item, !(/** @type {MouseEvent} */ (event).ctrlKey || /** @type {MouseEvent} */ (event).metaKey))
  }, { signal })

  // A row that takes focus some other way, under a pointer or a screen reader, becomes the tab stop. A disabled
  // one a press focused does not: the stop stays on a row the keys can land on, as mend keeps it.
  root.addEventListener('focusin', (event) => {
    const item = rowOf(event.target)
    if (item && item === event.target && enabled(item)) rove(item)
  }, { signal })

  // toggle does not bubble: capture hears every details of the tree, whoever opened or closed it.
  root.addEventListener('toggle', mend, { capture: true, signal })

  /** Bring rows written after the script attached into the pattern. */
  function arrived() {
    // A carried row the page took away is not carried any more.
    if (carry && !carry.item.isConnected) release()
    // Nor is a row renamed that went with its field: the others may be.
    if (editor && !root.contains(editor)) renaming?.(false)
    /** @type {HTMLElement | null} A checked branch whose rows arrived, which checks them. */
    let checked = null
    for (const item of all()) {
      if (item.getAttribute('aria-busy') !== 'true' || !isBranch(item) || empty(item)) continue
      item.removeAttribute('aria-busy')
      // A checked branch was checked whole: the rows that arrive under it are checked too.
      if (item.getAttribute('aria-checked') !== 'true') continue
      for (const row of all()) {
        if (!within(row, item) || !row.hasAttribute('aria-checked') || row.getAttribute('aria-checked') === 'true') continue
        row.setAttribute('aria-checked', 'true')
        checked = item
      }
    }
    if (checkable()) settle()
    else if (multiple()) mark(new Set(all().filter(isSelected)))
    mend()
    if (checked) changed(checked)
    // A move the page took over has been drawn: the row stands where it was sent, so it lands as any other.
    if (!awaiting) return
    const { value, parent: branch, index, among, focus: take, seen } = awaiting
    const row = all().find((each) => valueOf(each) === value)
    const holder = row ? parent(row) : null
    // In another branch the row has arrived wherever the page's own order puts it; among its siblings, at the place.
    if (!row || (holder ? valueOf(holder) : null) !== branch || (among && childrenOf(holder).indexOf(row) !== index)) return
    awaiting = null
    const active = /** @type {Document | ShadowRoot} */ (root.getRootNode()).activeElement
    landed(row, take && (!active || active === page.body || root.contains(active)), seen)
  }
  // Rows that arrive, and rows a filter hides or shows again: the tab stop stays on a row that can take focus.
  const observer = new MutationObserver(arrived)
  observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] })

  signal.addEventListener('abort', () => {
    if (attached.get(root) === controller) attached.delete(root)
    observer.disconnect()
    renaming?.(false)
    clearTimeout(pause)
    clearTimeout(saying)
    release()
    for (const [item, index] of original) {
      if (index === null) item.removeAttribute('tabindex')
      else item.setAttribute('tabindex', index)
    }
  })

  if (checkable()) settle()
  else if (multiple()) mark(new Set(all().filter(isSelected)))
  // Tab enters at the row the markup put in the tab order, or the selected or current row, or the first.
  const rows = all().filter((item) => shown(item) && enabled(item))
  rove(
    rows.find((item) => item.getAttribute('tabindex') === '0') ??
    rows.find((item) => isSelected(item) || item.hasAttribute('aria-current')) ??
    rows[0]
  )
  detach.edit = (item) => rowOf(item) === item && edit(item)
  detach.target = offer
  detach.move = (item, branch, index) => {
    if (rowOf(item) !== item || (branch && rowOf(branch) !== branch)) return false
    release()
    return commit(item, { parent: branch, index }, root.contains(/** @type {Document | ShadowRoot} */ (root.getRootNode()).activeElement ?? null))
  }
  return detach
}
