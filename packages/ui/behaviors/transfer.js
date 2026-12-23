/**
 * Transfer: two lists, what is available and what is chosen, and the buttons that move options across.
 *
 * The root, the element with the `transfer` class, holds two listboxes with `aria-multiselectable="true"`: the
 * first in the document is what is available, the second what is chosen. Each is a listbox like any other, and
 * this script attaches the `listbox` behavior to both, so the arrow keys move through a list, Space checks an
 * option, Shift checks a run and Control or Command with A checks them all. What is checked in a list is what
 * its button moves; it is not the value.
 *
 * A `transfer-move` button says what it does with its `value`: `add` moves the checked options of the first
 * list to the second and `remove` moves them back, `add-all` and `remove-all` move every option a list shows,
 * and `up` and `down` move the checked options of the second list one place, or the option the keys are on when
 * none is checked. A button that would do nothing is `disabled`. Enter on an option, or a double click, moves
 * that option across by itself; Alt with ArrowUp or ArrowDown in the second list does what `up` and `down` do,
 * when the transfer has those buttons.
 *
 * An option that leaves a list is no longer checked. Focus goes to the list it left, with the next option
 * active, or the one before when it was the last, or to the list itself once it holds nothing to move; after
 * `up` and `down` it stays on the button, and passes to the other one when the button can do no more. An option
 * that comes back takes the place it had among the available ones. Options with `aria-disabled="true"` stay
 * where they are, and so do the ones a filter hides.
 *
 * A pane may hold a filter, a field of an input group: typing in it sets `hidden` on the options of the pane's
 * list that do not hold the text. A pane's `transfer-count` is told how many options its list shows and how many
 * of them are checked, and the `transfer-status` region, a `role="status"`, says each move: how many options went
 * where, where an option now stands, or that the limit was reached.
 *
 * The root dispatches `input` and `change` after each move. The function the behavior returns has a `value`: the
 * chosen options in their order, each one's `data-value` or its text. Set it to choose from outside; that
 * dispatches nothing. With a `name`, the one the hidden inputs in the root already carry or the option, the root
 * holds one hidden input for each chosen value, in order, so a form posts them. A form's reset puts back the values
 * the transfer started with.
 *
 * Options may be written by something else, such as a framework that renders both lists from its own state.
 * Give `draw`, and the script moves no option and writes no input: it calls `draw` with the values to show as
 * chosen, its `value` is the list it asked for, and it gives focus once the lists show them.
 *
 * Without `draw` the lists are the value, so a value set from outside that names no option is not kept. With
 * `draw` the owner holds the value and may be showing only some of its options, a page of them or what a search
 * found: a value no option stands for is kept. It stays in the value at its place, it counts toward `max`, a
 * move leaves it alone and an order moves the options around it. It is never dropped without the owner saying so.
 */
import { activate, afterReset, enabled, filter, label, options, pressed, treeOf, valued, valueOf } from './internal.js'
import { listbox } from './listbox.js'

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

/**
 * @typedef {object} TransferMessages What the counts and the status region say.
 * @property {(selected: number, total: number) => string} [count] A pane's count: the options its list shows
 *   and how many of them are checked.
 * @property {(count: number, to: string) => string} [moved] Said after options moved, with the name of the list
 *   they went to.
 * @property {(name: string, position: number, total: number) => string} [ordered] Said after `up` or `down`
 *   moved one option: its name and its place from 1.
 * @property {(max: number) => string} [limit] Said when the limit is reached, or stopped a move.
 */

/** @type {Required<TransferMessages>} */
const english = {
  count: (selected, total) => (selected ? `${selected} of ${total} selected` : `${total} ${total === 1 ? 'item' : 'items'}`),
  moved: (count, to) => `${count} ${count === 1 ? 'item' : 'items'} moved to ${to}.`,
  ordered: (name, position, total) => `${name}, position ${position} of ${total}.`,
  limit: (max) => `No more than ${max} can be chosen.`,
}

/**
 * @typedef {object} TransferOptions
 * @property {string} [name] The name of the hidden input each chosen value is posted with. The name the hidden
 *   inputs in the root already carry by default.
 * @property {number} [max] How many options may be chosen at most.
 * @property {TransferMessages} [messages] What the counts and the status region say, in the page's language.
 * @property {(values: string[]) => unknown} [draw] Takes over moving the options: called with the values to
 *   show as chosen, in order. It may return a promise that resolves once they are drawn.
 */

/**
 * @param {HTMLElement} root The element with the `transfer` class.
 * @param {TransferOptions} [options]
 * @returns {(() => void) & { value: string[] }} Removes everything the behavior added. Its `value` is the chosen
 *   values, in order.
 */
export function transfer(root, { name, max = Infinity, messages = {}, draw } = {}) {
  // Listen for how the reader acts from now on, so the first focus this moves already knows whether it was a press.
  pressed(root.ownerDocument)
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)
  const say = { ...english, ...messages }
  const document = root.ownerDocument

  const lists = () => /** @type {HTMLElement[]} */ ([...root.querySelectorAll('[role="listbox"]')]).slice(0, 2)
  const all = (/** @type {Element | undefined} */ list) => (list ? /** @type {HTMLElement[]} */ ([...list.querySelectorAll('[role="option"]')]) : [])
  const checked = (/** @type {Element} */ list) => options(list).filter((option) => option.getAttribute('aria-checked') === 'true')
  const buttons = () => /** @type {HTMLButtonElement[]} */ ([...root.querySelectorAll('.transfer-move')])
  const ordering = () => buttons().some((button) => button.value === 'up' || button.value === 'down')
  /** What a list is called: its `aria-label`, or the words of what labels it. */
  const nameOf = (/** @type {Element} */ list) => list.getAttribute('aria-label')
    ?? (list.getAttribute('aria-labelledby') ?? '').split(/\s+/).map((id) => treeOf(root).getElementById(id)).map((named) => (named ? label(named) : '')).filter(Boolean).join(' ')
  const named = name ?? root.querySelector('input[type="hidden"][name]')?.getAttribute('name') ?? null

  for (const list of lists()) signal.addEventListener('abort', listbox(list))

  /** Where an option stands among the available ones: the place it comes back to. */
  const ranks = new WeakMap()
  let ranked = 0
  const rank = (/** @type {Element} */ option) => {
    if (!ranks.has(option)) ranks.set(option, ranked++)
    return ranks.get(option)
  }
  for (const list of lists()) all(list).forEach(rank)

  /** The values a renderer was last asked to draw: it may write them after this script has answered. */
  let drawn = all(lists()[1]).map(valueOf)
  const values = () => (draw ? [...drawn] : all(lists()[1]).map(valueOf))

  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer
  const announce = (/** @type {string} */ text) => {
    const region = root.querySelector('.transfer-status')
    if (!region) return
    region.textContent = ''
    clearTimeout(timer)
    timer = setTimeout(() => { region.textContent = text }, 400)
  }
  signal.addEventListener('abort', () => clearTimeout(timer))

  /** The options a list's ordering buttons move: the checked ones, or the one the keys are on. */
  const picked = (/** @type {Element} */ list) => {
    const marked = checked(list)
    if (marked.length) return marked
    const active = list.querySelector('[role="option"][aria-selected="true"]')
    return active && enabled(active) ? [/** @type {HTMLElement} */ (active)] : []
  }

  /** Whether the picked options of the chosen list can go a place up or down: one of them has a place to take. */
  const movable = (/** @type {1 | -1} */ by) => {
    const target = lists()[1]
    if (!target) return false
    const rows = all(target)
    const moving = picked(target)
    return moving.some((option) => {
      const beside = rows[rows.indexOf(option) + by]
      return beside && !moving.includes(beside)
    })
  }

  /** Tell each pane's count and each button what the lists hold now. */
  const sync = () => {
    const [source, target] = lists()
    if (!source || !target) return
    for (const list of [source, target]) {
      const count = list.closest('.transfer-pane')?.querySelector('.transfer-count')
      const text = say.count(checked(list).length, all(list).filter((option) => !option.closest('[hidden]')).length)
      if (count && count.textContent !== text) count.textContent = text
    }
    const room = max - values().length
    for (const button of buttons()) {
      /** @type {boolean} */
      let able
      switch (button.value) {
        case 'add': able = checked(source).length > 0 && checked(source).length <= room; break
        case 'add-all': able = options(source).length > 0 && options(source).length <= room; break
        case 'remove': able = checked(target).length > 0; break
        case 'remove-all': able = options(target).length > 0; break
        case 'up': able = movable(-1); break
        case 'down': able = movable(1); break
        default: continue
      }
      if (button.disabled === able) button.disabled = !able
    }
  }

  /** Filter each pane's list by what its field holds. */
  const sift = () => {
    for (const list of lists()) {
      const field = /** @type {HTMLInputElement | null | undefined} */ (list.closest('.transfer-pane')?.querySelector('.input-group-field'))
      if (field) filter(list, field.value)
    }
  }

  /**
   * Put an option before another of a list, or after the last one: before whatever the list holds after its
   * options, such as its empty line. An option already there is left alone.
   * @param {Element} list @param {Element} option @param {Element | null} [before]
   */
  const put = (list, option, before) => {
    const last = all(list).filter((each) => each !== option).at(-1)
    const at = before ?? (last ? last.nextElementSibling : list.firstElementChild)
    if (at === option || (option.nextElementSibling === at && option.parentElement === (at?.parentElement ?? last?.parentElement ?? list))) return
    ;(at?.parentElement ?? last?.parentElement ?? list).insertBefore(option, at ?? null)
  }

  /** Show a list of values as chosen, in that order; everything else is available, each in the place it had. */
  const show = (/** @type {string[]} */ next) => {
    drawn = [...next]
    if (draw) return draw(next)
    const [source, target] = lists()
    if (!source || !target) return undefined
    const every = [...all(source), ...all(target)]
    const chosen = /** @type {HTMLElement[]} */ (next.map((value) => every.find((option) => valueOf(option) === value)).filter(Boolean))
    for (const option of every) {
      const to = chosen.includes(option) ? target : source
      if (option.parentElement?.closest('[role="listbox"]') === to) continue
      // An option that crosses arrives unchecked, and is not the one the keys are on in a list it has left.
      option.setAttribute('aria-checked', 'false')
      option.removeAttribute('aria-selected')
      if (to === source) put(source, option, all(source).find((each) => rank(each) > rank(option)))
      else put(target, option)
    }
    // The chosen ones in the order asked for: an option already in its place is left alone.
    let at = all(target)[0]
    for (const option of chosen) {
      if (at === option) at = /** @type {HTMLElement} */ (all(target)[all(target).indexOf(option) + 1])
      else put(target, option, at)
    }
    if (named !== null) {
      // The inputs post what the list holds: a value that names no option is not chosen.
      const posted = all(target).map(valueOf)
      const held = /** @type {HTMLInputElement[]} */ ([...root.querySelectorAll('input[type="hidden"]')]).filter((input) => input.name === named)
      posted.forEach((value, index) => {
        const input = held[index] ?? root.appendChild(Object.assign(document.createElement('input'), { type: 'hidden', name: named }))
        if (input.value !== value) input.value = value
      })
      held.slice(posted.length).forEach((input) => input.remove())
    }
    sift()
    return undefined
  }

  /** @type {(() => void) | null} What waits for a renderer to draw the values it was asked for. */
  let settle = null
  /** Whether the lists show what was asked for: the values an option stands for, in the chosen list, in order. */
  const settled = () => {
    const [source, target] = lists()
    const known = new Set([...all(source), ...all(target)].map(valueOf))
    return all(target).map(valueOf).join('\n') === drawn.filter((value) => known.has(value)).join('\n')
  }

  /**
   * Take a new list of chosen values from the reader: show it, say so, and once it is drawn do what follows.
   * @param {string[]} next @param {() => void} after
   */
  const commit = (next, after) => {
    const done = show(next)
    root.dispatchEvent(new Event('input', { bubbles: true }))
    root.dispatchEvent(new Event('change', { bubbles: true }))
    const finish = () => {
      settle = null
      if (signal.aborted) return
      sift()
      after()
      sync()
    }
    if (!draw) return finish()
    settle = finish
    Promise.resolve(done).then(() => { if (settle === finish && settled()) finish() })
  }

  /** Give a list focus with one of its options active, or none: the list then shows that it holds the keys. */
  const land = (/** @type {HTMLElement} */ list, /** @type {string | null} */ value) => {
    const option = value === null ? null : options(list).find((each) => valueOf(each) === value)
    activate(list, list, option ?? null)
    if (pressed(document)) list.focus(/** @type {FocusOptions} */ ({ preventScroll: true, focusVisible: false }))
    else list.focus()
  }

  /**
   * Move options from the list they are in to the other one.
   * @param {HTMLElement} from @param {HTMLElement[]} moving
   */
  const move = (from, moving) => {
    const [source, target] = lists()
    if (!moving.length || !source || !target) return
    const adding = from === source
    const held = values()
    if (adding && held.length + moving.length > max) return announce(say.limit(max))
    // Where the keys go on: the option after the last one that leaves, or the one before the first.
    const rows = options(from)
    const rest = rows.filter((option) => !moving.includes(option))
    const next = rest.find((option) => rows.indexOf(option) > rows.indexOf(moving[moving.length - 1])) ?? rest.at(-1) ?? null
    const stays = next ? valueOf(next) : null
    const going = moving.map(valueOf)
    const to = nameOf(adding ? target : source)
    commit(adding ? [...held, ...going] : held.filter((value) => !going.includes(value)), () => {
      land(from, stays)
      const full = adding && held.length + going.length >= max
      announce(say.moved(going.length, to) + (full ? ` ${say.limit(max)}` : ''))
    })
  }

  /**
   * Move the picked options of the chosen list one place.
   * @param {1 | -1} by @param {HTMLButtonElement} [button] The button that asked, which keeps focus.
   */
  const order = (by, button) => {
    const target = lists()[1]
    if (!target || !movable(by)) return
    const rows = all(target)
    const moving = picked(target)
    // Each picked option trades places with its neighbor, from the end they move toward, so a run moves as one.
    for (const option of by < 0 ? moving : [...moving].reverse()) {
      const at = rows.indexOf(option)
      const beside = rows[at + by]
      if (!beside || moving.includes(beside)) continue
      rows[at] = beside
      rows[at + by] = option
    }
    const names = moving.map((option) => valueOf(option))
    // The options take their new order in the places they held: a value no option stands for keeps its own.
    const shown = rows.map(valueOf)
    const placed = [...shown]
    commit(values().map((value) => (shown.includes(value) ? /** @type {string} */ (placed.shift()) : value)), () => {
      const now = all(lists()[1])
      const first = now.find((option) => valueOf(option) === names[0])
      first?.scrollIntoView({ block: 'nearest' })
      // The button keeps focus; one that can do no more hands it to the other.
      if (button) {
        sync()
        const other = buttons().find((each) => each.value === (by < 0 ? 'down' : 'up'))
        if (button.disabled && other && !other.disabled) other.focus()
      }
      announce(names.length === 1 && first ? say.ordered(label(first), now.indexOf(first) + 1, now.length) : say.moved(names.length, nameOf(lists()[1])))
    })
  }

  const detach = valued(
    () => controller.abort(),
    values,
    (next) => {
      const list = [...new Set((next ?? []).map(String))]
      if (list.join('\n') === values().join('\n')) return
      // A value set from outside answers whatever move was waiting to be drawn: nothing follows it.
      settle = null
      show(list)
      sync()
    }
  )

  root.addEventListener('click', (event) => {
    const button = /** @type {HTMLButtonElement | null} */ (/** @type {Element} */ (event.target).closest('.transfer-move'))
    const [source, target] = lists()
    if (!button || !root.contains(button) || button.disabled || !source || !target) return
    switch (button.value) {
      case 'add': return move(source, checked(source))
      case 'add-all': return move(source, options(source))
      case 'remove': return move(target, checked(target))
      case 'remove-all': return move(target, options(target))
      case 'up': return order(-1, button)
      case 'down': return order(1, button)
    }
  }, { signal })

  root.addEventListener('dblclick', (event) => {
    const option = /** @type {HTMLElement | null} */ (/** @type {Element} */ (event.target).closest('[role="option"]'))
    const list = /** @type {HTMLElement | null | undefined} */ (option?.closest('[role="listbox"]'))
    if (!option || !list || !lists().includes(list) || !enabled(option)) return
    move(list, [option])
  }, { signal })

  // Heard on the way down, before the list's own behavior: Enter moves the option the keys are on instead of
  // checking it, and Alt with an arrow moves the picked options of the chosen list.
  root.addEventListener('keydown', (event) => {
    const list = /** @type {HTMLElement} */ (event.target)
    if (!lists().includes(list) || event.ctrlKey || event.metaKey || event.shiftKey) return
    if (event.key === 'Enter' && !event.altKey) {
      const active = /** @type {HTMLElement | null} */ (list.querySelector('[role="option"][aria-selected="true"]'))
      event.preventDefault()
      event.stopPropagation()
      if (active && enabled(active) && !event.repeat) move(list, [active])
    } else if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown') && list === lists()[1] && ordering()) {
      event.preventDefault()
      event.stopPropagation()
      order(event.key === 'ArrowUp' ? -1 : 1)
    }
  }, { capture: true, signal })

  // A filter: typing in a pane's field hides the options of its list that do not hold the text.
  root.addEventListener('input', (event) => {
    const field = /** @type {HTMLInputElement} */ (event.target)
    const list = field.matches?.('.input-group-field') ? field.closest('.transfer-pane')?.querySelector('[role="listbox"]') : null
    if (!list || !lists().includes(/** @type {HTMLElement} */ (list))) return
    filter(list, field.value)
    sync()
  }, { signal })

  // What is checked, what the keys are on and what a renderer wrote all change what the counts and the buttons say.
  root.addEventListener('change', sync, { signal })
  if (typeof MutationObserver === 'function') {
    const observer = new MutationObserver((records) => {
      // An option a renderer wrote is filtered as the ones before it were.
      if (records.some((record) => record.type === 'childList')) sift()
      if (settle && settled()) settle()
      else sync()
    })
    // The whole root: a renderer may write a button or a filter later, and a button is told at once what it can do.
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-checked', 'aria-selected', 'aria-disabled', 'hidden'] })
    signal.addEventListener('abort', () => observer.disconnect())
  }

  // A reset empties the filters without an `input` and leaves the hidden inputs as they are.
  const initial = values()
  afterReset(root.closest('form'), signal, () => {
    settle = null
    show(initial)
    sift()
    sync()
  })

  // A name given as an option writes the inputs of what is chosen as the page loads.
  if (!draw && named !== null) show(values())
  sift()
  sync()
  return detach
}
