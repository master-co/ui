/**
 * What the listbox, combobox, command and menu behaviors share: which items the keys may land on, how the
 * active option of a listbox moves, how a list is filtered and how typed letters find an item, how a player and a
 * transcript write a time, and how a chart and a transcript hand markup to the page. It is not a behavior and exports none; copy it beside the behaviors that import it.
 */

/**
 * Whether the keys may land on an item: it is not hidden, by itself or by what holds it, and not disabled.
 * @param {Element} item
 */
export function enabled(item) {
  return !item.closest('[hidden]') && !(/** @type {HTMLButtonElement} */ (item).disabled) && item.getAttribute('aria-disabled') !== 'true'
}

/** @param {Element} popover An element with the popover attribute. */
export function isOpen(popover) {
  return popover.matches(':popover-open')
}

/**
 * The text an item is found by: what it says, on one line.
 * @param {Element} item
 */
export function label(item) {
  return (item.textContent ?? '').replace(/\s+/g, ' ').trim()
}

/**
 * The value an option stands for: its `data-value`, or what it says without the description under it and the
 * hint at its end.
 * @param {Element} option
 */
export function valueOf(option) {
  const own = option.getAttribute('data-value')
  if (own !== null) return own
  const copy = /** @type {Element} */ (option.cloneNode(true))
  for (const extra of copy.querySelectorAll('.listbox-description, .listbox-end')) extra.remove()
  return label(copy)
}

/**
 * Write a field's value so that whoever listens hears the `input` that follows. A framework may shadow
 * `value` on the element to notice its own writes, as React does, and then ignores an event for a value it
 * has already seen. The setter of the element's prototype goes under that shadow.
 * @param {HTMLInputElement | HTMLTextAreaElement} field
 * @param {string} value
 */
export function write(field, value) {
  const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')?.set
  if (set) set.call(field, value)
  else field.value = value
}

/**
 * Synchronize the extra state of a control after the browser has reset its form.
 * The reset event precedes the default action, and even the last listener may cancel it.
 * @param {HTMLFormElement | null | undefined} form
 * @param {AbortSignal} signal
 * @param {() => void} sync
 */
export function afterReset(form, signal, sync) {
  form?.addEventListener('reset', event => {
    setTimeout(() => {
      if (!signal.aborted && !event.defaultPrevented) sync()
    })
  }, { signal })
}

/**
 * Give the function a behavior returns its `value`: what is chosen now, and a way to choose from outside.
 * Setting it marks the pattern and dispatches nothing, as setting the `value` of a native control does.
 * @template V
 * @param {() => void} detach
 * @param {() => V} get
 * @param {(value: V) => void} set
 * @returns {(() => void) & { value: V }}
 */
export function valued(detach, get, set) {
  return /** @type {(() => void) & { value: V }} */ (Object.defineProperty(detach, 'value', { get, set, enumerable: true }))
}

/**
 * Whether an option is an action of its list, such as Create or Retry, and not one of its values: the keys
 * land on it as on any option, but it is never filtered out or chosen, and a press on it is the page's to hear.
 * @param {Element} option
 */
export function isAction(option) {
  return option.classList.contains('listbox-action')
}

/**
 * The options of a listbox the keys may land on, in the order of the document.
 * @param {Element} list The element with `role="listbox"`.
 * @returns {HTMLElement[]}
 */
export function options(list) {
  return /** @type {HTMLElement[]} */ ([...list.querySelectorAll('[role="option"]')]).filter(enabled)
}

/**
 * The item a number of steps from another. Past an end it wraps to the other one, or stays at the end when
 * `wrap` is false. With nowhere to step from, a step forward gives the first item and a step back the last.
 * @template {Element} T
 * @param {T[]} items
 * @param {Element | null | undefined} from
 * @param {1 | -1} by
 * @returns {T | undefined}
 */
export function step(items, from, by, wrap = true) {
  const index = items.indexOf(/** @type {T} */ (from))
  if (index < 0) return by > 0 ? items[0] : items.at(-1)
  if (wrap) return items[(index + by + items.length) % items.length]
  return items[Math.min(items.length - 1, Math.max(0, index + by))]
}

/**
 * The document or the shadow root an element stands in now, where the ids it names and the element with focus are
 * found. It is asked each time: an element in a fragment has the fragment as its root until it is inserted.
 * @param {Element} element
 * @returns {Document | ShadowRoot}
 */
export function treeOf(element) {
  const root = element.getRootNode()
  return /** @type {Document | ShadowRoot} */ (root.nodeType === 9 || 'host' in root ? root : element.ownerDocument)
}

let ids = 0

/**
 * Make one option the active one, the option the arrow keys are on: `aria-selected` on the option,
 * `aria-activedescendant` on the element that holds focus, and the option scrolled into view. An option
 * without an id is given one. With no option, the list has no active option.
 * @param {Element} owner The element that holds focus: the listbox itself, or the field that controls it.
 * @param {Element} list The element with `role="listbox"`.
 * @param {Element | null | undefined} option
 */
export function activate(owner, list, option) {
  for (const other of list.querySelectorAll('[role="option"][aria-selected="true"]')) {
    if (other !== option) other.removeAttribute('aria-selected')
  }
  if (!option) return owner.removeAttribute('aria-activedescendant')
  if (!option.id) option.id = `${list.id || 'listbox'}-option-${++ids}`
  option.setAttribute('aria-selected', 'true')
  owner.setAttribute('aria-activedescendant', option.id)
  option.scrollIntoView({ block: 'nearest' })
}

/** @type {WeakSet<HTMLElement>} Only options hidden by the local search may be revealed by it. */
const filteredOut = new WeakSet()

/**
 * Filter a listbox: set `hidden` on the options whose text does not hold the query, whatever its case. The
 * stylesheet then shows the empty state and hides a group with nothing left in it. An action of the list is
 * not a match and is left as the page wrote it.
 * @param {Element} list The element with `role="listbox"`.
 * @param {string} query
 */
export function filter(list, query) {
  const text = query.trim().toLowerCase()
  for (const option of /** @type {NodeListOf<HTMLElement>} */ (list.querySelectorAll('[role="option"]'))) {
    if (isAction(option)) continue
    if (label(option).toLowerCase().includes(text)) {
      if (filteredOut.delete(option)) option.hidden = false
    } else if (!option.hidden) {
      option.hidden = true
      filteredOut.add(option)
    }
  }
}

/**
 * Typeahead. The function it returns takes a keydown: a letter, a digit or a sign, never a space or a key
 * held with Control, Command or Alt. It prevents the key's default and gives the item the typed letters
 * lead to, or nothing. Letters typed within half a second of each other are read together; one letter
 * pressed again and again walks through the items that start with it.
 * @returns {<T extends Element>(event: KeyboardEvent, items: T[], current?: Element | null) => T | undefined}
 */
export function typeahead() {
  let typed = ''
  let last = 0
  return (event, items, current) => {
    // A key event without a key is what a browser sends when it fills a field in.
    if (event.key?.length !== 1 || event.key === ' ' || event.ctrlKey || event.metaKey || event.altKey) return undefined
    event.preventDefault()
    const now = Date.now()
    if (now - last > 500) typed = ''
    last = now
    typed += event.key.toLowerCase()
    const again = typed.length > 1 && [...typed].every((letter) => letter === typed[0])
    const text = again ? typed[0] : typed
    // The first letter and a repeated one look past the current item; more letters may stay on it.
    const start = Math.max(0, items.indexOf(/** @type {any} */ (current)) + (again || typed.length === 1 ? 1 : 0))
    return [...items.slice(start), ...items.slice(0, start)].find((item) => label(item).toLowerCase().startsWith(text))
  }
}

/*
 * Values as chips. A field that collects several values, the tags field and a combobox with a
 * multiselectable list, shows each value as a chip in an input group with `input-group-wrap`, before the
 * text field. What follows is what the two share: the chip a value is written as, what a chip stands for,
 * and the keys that walk from the field to the chips and back.
 */

/**
 * The chips a field holds, in the order of the document.
 * @param {Element} group The input group, or anything that holds the chips and the field.
 * @returns {HTMLElement[]}
 */
export function chipsOf(group) {
  return /** @type {HTMLElement[]} */ ([...group.querySelectorAll('.chip')])
}

/**
 * What a chip stands for: its `data-value`, or what it says.
 * @param {Element} chip
 */
export function chipValue(chip) {
  return chip.getAttribute('data-value') ?? label(chip)
}

/**
 * A chip for a value, written with the contract's classes: the text, a hidden input that carries the value
 * into a form when there is a `name`, and a remove button out of the tab order, named with the value.
 * @param {Document} document
 * @param {{ value: string, text?: string, name?: string | null, form?: string | null, removeLabel: (text: string) => string }} chip
 */
export function writeChip(document, { value, text = value, name, form, removeLabel }) {
  const chip = document.createElement('span')
  chip.className = 'chip'
  chip.setAttribute('data-value', value)
  chip.append(text)
  if (name) {
    const hidden = document.createElement('input')
    hidden.type = 'hidden'
    hidden.name = name
    hidden.value = value
    if (form != null) hidden.setAttribute('form', form)
    chip.append(hidden)
  }
  const remove = document.createElement('button')
  remove.type = 'button'
  remove.className = 'chip-remove'
  remove.tabIndex = -1
  remove.setAttribute('aria-label', removeLabel(text))
  // The ✕ the button holds: Master Icons' x at 16, as the contract's markup writes it.
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  for (const [attribute, value] of Object.entries({ 'class': 'icon', 'viewBox': '0 0 16 16', 'fill': 'none', 'stroke': 'currentColor', 'stroke-width': '1', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) icon.setAttribute(attribute, value)
  for (const d of ['M4 4L12 12', 'M4 12L12 4']) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('d', d)
    icon.append(path)
  }
  remove.append(icon)
  chip.append(remove)
  return chip
}

/**
 * The name a new chip's hidden input takes: the name the chips already carry.
 * @param {Element} group
 */
export function chipName(group) {
  return group.querySelector('.chip input[type="hidden"][name]')?.getAttribute('name') ?? null
}

/**
 * Whether the caret stands at the start of a field with nothing selected, where the keys reach the chips. An email
 * field does not say where its caret is: it is known to be at the start only while the field is empty.
 * @param {HTMLInputElement} field
 */
function atStart(field) {
  if (field.selectionStart === null) return !field.value
  return field.selectionStart === 0 && field.selectionEnd === 0
}

/**
 * The keys between a field and the chips before it. The field is the one tab stop; a chip is reached with
 * Backspace or the arrow key that points at it, and its remove button takes focus. On a chip the arrows walk
 * the chips and back to the field, Backspace and Delete remove it, Escape and any letter return to the field.
 * Returns the listener to add, with the abort signal, to the element that holds the chips and the field.
 * @param {HTMLInputElement} field
 * @param {(chip: HTMLElement) => void} remove Removes a chip's value. Called only while the field is enabled.
 */
export function chipKeys(field, remove) {
  /** @param {KeyboardEvent} event */
  return (event) => {
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return
    // Backspace held down to clear what was typed stops at the empty field, instead of going on through the values.
    if (event.repeat && (event.key === 'Backspace' || event.key === 'Delete') && !(event.target === field && field.value)) {
      event.preventDefault()
      return
    }
    const group = /** @type {HTMLElement} */ (event.currentTarget)
    const target = /** @type {HTMLElement} */ (event.target)
    const chips = chipsOf(group)
    // The direction is read only for a horizontal arrow, the one key it turns: reading the computed style for
    // every letter typed in the field would ask the browser for styles on each of them.
    const rtl = (event.key === 'ArrowLeft' || event.key === 'ArrowRight') && getComputedStyle(group).direction === 'rtl'
    const back = rtl ? 'ArrowRight' : 'ArrowLeft'
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight'
    /** @param {HTMLElement | undefined} chip */
    const focus = (chip) => {
      const button = /** @type {HTMLElement | null | undefined} */ (chip?.querySelector('.chip-remove'))
      if (button) button.focus()
      else field.focus()
    }

    if (target === field) {
      if (!chips.length || !atStart(field)) return
      if (event.key === back || (event.key === 'Backspace' && !field.value)) {
        event.preventDefault()
        focus(chips.at(-1))
      }
      return
    }

    const chip = /** @type {HTMLElement | null} */ (target.closest('.chip'))
    if (!chip || !target.matches('.chip-remove')) return
    const index = chips.indexOf(chip)
    switch (event.key) {
      case back:
        event.preventDefault()
        focus(chips[Math.max(0, index - 1)])
        break
      case forward:
        event.preventDefault()
        focus(chips[index + 1])
        break
      case 'Home':
        event.preventDefault()
        focus(chips[0])
        break
      case 'End':
      case 'Escape':
        event.preventDefault()
        field.focus()
        break
      case 'Backspace':
      case 'Delete': {
        event.preventDefault()
        if (field.disabled || field.readOnly) return
        // Backspace leaves focus on the chip before, Delete on the one after; with neither, the field.
        const next = event.key === 'Backspace' ? chips[index - 1] ?? chips[index + 1] : chips[index + 1]
        remove(chip)
        focus(next)
        break
      }
      default:
        // A letter typed on a chip is meant for the field: focus moves before the key is read.
        // Space is not one: on the remove button it presses the button, as Enter does.
        if (event.key.length === 1 && event.key !== ' ') field.focus()
    }
  }
}

/**
 * A time as a clock: 0:05, 12:40, 1:02:09.
 * @param {number} seconds
 * @param {boolean} [hours] Whether to write the hours though there are none.
 */
export function clock(seconds, hours = false) {
  const whole = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0
  const h = Math.floor(whole / 3600)
  const m = Math.floor(whole / 60) % 60
  const s = String(whole % 60).padStart(2, '0')
  return h || hours ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

/** @type {{ createHTML(markup: string): string } | null | undefined} */
let policy

/**
 * Markup a behavior wrote, for `innerHTML`. A page whose Content Security Policy requires Trusted Types takes it
 * from the policy named `master-ui`. Every word in the markup has to be escaped, or stripped of its tags, first.
 * @param {string} markup
 */
export function trusted(markup) {
  if (policy === undefined) {
    // A page that names the policies it allows and leaves this one out refuses it.
    try {
      policy = /** @type {any} */ (globalThis).trustedTypes?.createPolicy('master-ui', { createHTML: (/** @type {string} */ text) => text }) ?? null
    } catch { policy = null }
  }
  return policy ? policy.createHTML(markup) : markup
}

/**
 * Open a controlled popover from its unique declarative invoker. A popover can
 * have several invokers or stand alone, so only use a source when it is clear.
 * @param {HTMLElement} popover
 */
export function showFromPopoverTrigger(popover) {
  const root = /** @type {Document | ShadowRoot} */ (popover.getRootNode())
  const attribute = popover.getAttribute('popover') === 'hint' ? 'interestfor' : 'popovertarget'
  const HTMLElement = popover.ownerDocument.defaultView?.HTMLElement
  const invokers = popover.id && HTMLElement
    ? [...root.querySelectorAll(`[${attribute}]`)].filter(element =>
      element instanceof HTMLElement
      && element.getAttribute(attribute) === popover.id
      && element.getAttribute('popovertargetaction') !== 'hide')
    : []
  const source = invokers.length === 1 ? invokers[0] : undefined
  popover.showPopover(HTMLElement && source instanceof HTMLElement ? { source } : undefined)
}

/**
 * Where a click on a link goes when it stays on the page: the element that a link to a fragment of the page's own
 * address names, or the document's root for a fragment that names none. A click that leaves the page, opens
 * another tab or window, downloads, or that something else has already taken answers null.
 * @param {MouseEvent} event
 * @returns {Element | null}
 */
export function inPage(event) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null
  const link = /** @type {Element | null} */ (event.target)?.closest?.('a[href]')
  if (!link || (link.getAttribute('target') || '_self') !== '_self' || link.hasAttribute('download')) return null
  const href = link.getAttribute('href') ?? ''
  if (!href.includes('#')) return null
  const document = link.ownerDocument
  const to = new URL(href, document.baseURI)
  if (to.href.split('#')[0] !== document.URL.split('#')[0]) return null
  let name = to.hash.slice(1)
  // A fragment with a bare percent sign, as in #save-50%, is no encoding: it is the name as it is written.
  try { name = decodeURIComponent(name) } catch { /* It stands as it is. */ }
  return (name && (document.getElementById(name) ?? document.getElementsByName(name)[0])) || document.documentElement
}

/**
 * Whether the last thing the reader did in a document was a press of a pointer rather than a key, heard once for
 * each document that asks.
 * @type {WeakMap<Document, { pointer: boolean }>}
 */
const modality = new WeakMap()

/**
 * Whether the reader's last act in a document was a press of a pointer rather than a key. Ask it once when a
 * behavior is attached, so the first answer already knows.
 * @param {Document} document
 */
export function pressed(document) {
  let state = modality.get(document)
  if (!state) {
    const heard = { pointer: false }
    state = heard
    modality.set(document, heard)
    document.addEventListener('pointerdown', () => { heard.pointer = true }, { capture: true })
    document.addEventListener('keydown', (event) => {
      if (!['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) heard.pointer = false
    }, { capture: true })
  }
  return state.pointer
}

/** What a press on one of these does is its own, also while the next press is to set something down. */
const controls = 'a[href], button, input, select, textarea, summary, label, [contenteditable]:not([contenteditable="false"]), [role="button"], [role="link"], [role="slider"], [role="separator"][tabindex], [role="option"], [role="menuitem"], [role="tab"], [role="treeitem"]'

/** How far a pointer goes before a press is a drag, in pixels. */
const slop = 4

/** How long after a press another one on the same part makes the two of them one, in milliseconds. */
const TWICE = 500

/**
 * What a press picks up.
 * @typedef {object} Lifted
 * @property {HTMLElement} on The part that was pressed. It says `aria-busy="true"` while it is held, and a press on
 *   it again lets go of it where it is.
 * @property {Element} within Where the next press sets it down. A press outside lets go of it.
 * @property {(by: { x: number, y: number }, event: MouseEvent) => void} set Sets it down. `by` is how far a drag from
 *   the first press to this one would have carried the part, in pixels, from where it stands now.
 * @property {HTMLElement} [focus] What holds focus meanwhile, so the keys go on from here: the part by default. When
 *   focus leaves it, it lets go.
 * @property {boolean} [twice] It takes two presses to pick up: a press on the part means something else, or nothing,
 *   and must not have the next one move it.
 * @property {boolean} [wide] The part is wide enough to be set down on a place it covers now: a press on it sets it
 *   down too, unless it lands on the spot it was picked up at.
 * @property {string} [every] The controls inside `within` that set it down too, instead of doing their own work.
 * @property {() => void} [start] Runs once it is held.
 * @property {(event: PointerEvent) => void} [over] Hears a pointer that hovers meanwhile.
 * @property {(set: boolean) => void} [end] Runs when it is no longer held, before `set` when it is set down.
 */

/**
 * A drag without dragging. A press that does not move picks a part up, and the next press sets it down where it
 * lands: for a reader whose hand, head pointer or switch can press and cannot hold a press while it moves. It listens
 * beside a pattern's own drag and never in its place. Escape, a press on the part again, a press on a control or
 * outside, and focus that goes elsewhere let go of the part where it is.
 * @param {Document} document
 * @param {AbortSignal} signal
 * @param {(target: Element, event: MouseEvent) => Lifted | null | undefined} find What a press on an element picks up, if anything.
 * @returns {{ readonly held: HTMLElement | null, release: () => void }} `held` is the part that is picked up.
 */
export function lift(document, signal, find) {
  /** @type {(Lifted & { grip: { x: number, y: number } }) | null} */
  let held = null
  /**
   * The press under way: where it began, whether it went far enough to be a drag, whether it is to set the part down
   * and whether it is over.
   * @type {{ target: Element, x: number, y: number, far: boolean, taken: boolean, up: boolean } | null}
   */
  let down = null
  /** The last press on a part that takes two. @type {{ on: Element, time: number } | null} */
  let first = null
  const release = (set = false) => {
    if (!held) return
    const { on, end } = held
    held = null
    on.removeAttribute('aria-busy')
    end?.(set)
  }
  signal.addEventListener('abort', () => release())

  document.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !event.isPrimary) return
    const target = /** @type {Element} */ (event.composedPath?.()[0] ?? event.target)
    down = { target, x: event.clientX, y: event.clientY, far: false, taken: false, up: false }
    if (held && !held.on.isConnected) release()
    if (!held) return
    const { on, within, wide, every } = held
    if (on.contains(target)) {
      down.taken = Boolean(wide)
      return
    }
    const control = target.closest?.(controls)
    if (!within.contains(target) || (control && control !== within && within.contains(control) && !(every && control.matches(every)))) {
      release()
      return
    }
    down.taken = true
    // Focus stays where it is, so the part is still held when the click comes.
    event.preventDefault()
  }, { capture: true, signal })
  document.addEventListener('pointermove', (event) => {
    if (down?.up) down = null
    if (down && !down.far && Math.hypot(event.clientX - down.x, event.clientY - down.y) >= slop) {
      down.far = true
      // The part is dragged after all: the drag has it from here.
      if (held?.on.contains(down.target)) release()
    }
    if (held && !down) held.over?.(event)
  }, { capture: true, passive: true, signal })
  document.addEventListener('pointerup', () => { if (down) down.up = true }, { capture: true, signal })
  document.addEventListener('pointercancel', () => { down = null }, { capture: true, signal })

  document.addEventListener('click', (event) => {
    const press = down
    down = null
    // A click a key or a script made has no press before it, and a drag has done its own work.
    if (!press || !event.detail || press.far) return
    if (held) {
      const { on, grip, set } = held
      const box = on.getBoundingClientRect()
      const by = { x: event.clientX - grip.x - box.left, y: event.clientY - grip.y - box.top }
      if (!press.taken || (on.contains(press.target) && Math.hypot(by.x, by.y) < slop)) return release()
      event.preventDefault()
      event.stopPropagation()
      release(true)
      set(by, event)
      return
    }
    const found = find(press.target, event)
    const again = first
    first = null
    if (!found) return
    if (found.twice) {
      if (again?.on !== found.on || event.timeStamp - again.time > TWICE) {
        first = { on: found.on, time: event.timeStamp }
        return
      }
      // The second press picks the part up, and does not do again what the first one did.
      event.preventDefault()
      event.stopPropagation()
    }
    const box = found.on.getBoundingClientRect()
    const holder = found.focus ?? found.on
    if (treeOf(holder).activeElement !== holder) holder.focus(/** @type {FocusOptions} */ ({ preventScroll: true, focusVisible: false }))
    held = { ...found, grip: { x: press.x - box.left, y: press.y - box.top } }
    found.on.setAttribute('aria-busy', 'true')
    found.start?.()
  }, { capture: true, signal })

  document.addEventListener('keydown', (event) => {
    if (!held || event.key !== 'Escape') return
    // The Escape that lets go closes nothing around the part.
    event.preventDefault()
    event.stopPropagation()
    release()
  }, { capture: true, signal })
  document.addEventListener('focusout', (event) => {
    // A window that loses focus has not left the part, and a press that sets it down has not either.
    if (!held || down?.taken || document.hasFocus?.() === false) return
    if ((event.composedPath?.()[0] ?? event.target) === (held.focus ?? held.on)) release()
  }, { capture: true, signal })

  return { get held() { return held?.on ?? null }, release: () => release() }
}
