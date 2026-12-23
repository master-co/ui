/**
 * Emoji: the picker's keys, its search, its skin tone and the event that says which emoji was chosen.
 *
 * The markup works without it: every emoji is a button, named by `aria-label`, and a press on one is a `click`
 * the page can hear. Attached, the script makes the grid one list the keys walk. It writes `role="listbox"` on
 * the `emoji-grid` and `role="option"` on each `emoji-option`, takes the options out of the Tab order, and
 * leaves focus where the reader types: in the search field of an `emoji-search`, which it makes a
 * `role="combobox"` that controls the grid, or, with no search field, on the grid itself. The emoji the keys
 * are on is the active option: `aria-selected="true"` on it and `aria-activedescendant` on what holds focus.
 * ArrowRight and ArrowLeft go to the next emoji and the one before, the other way round from right to left;
 * ArrowDown and ArrowUp go to the same column of the row below and above, across groups. A row holds as many
 * emoji as the stylesheet's `--emoji-columns` says, which is read, never measured. Detached, every attribute
 * the script wrote is taken away again.
 *
 * Typing in the search field sets `hidden` on the emoji that do not match and makes the first match the
 * active one. An emoji matches when every word typed starts a word of its name or of its `data-keywords`.
 * Enter, or Space with no search field, chooses the active emoji; so does a press on one, which does not
 * take focus from the field. Choosing dispatches a bubbling, cancelable `select` CustomEvent on the root with
 * `detail.emoji`, the character as it is shown, and `detail.name`. Unless a listener calls
 * `preventDefault()`, a popover the picker is, or stands in, then closes. A popover that closes is cleared:
 * its search is emptied and the grid scrolls back to its start.
 *
 * An `emoji-tones`, a select or a group of radios, says a skin tone in its value: one of the five modifier
 * characters, or nothing for none. The script writes the chosen tone into every emoji that takes one and
 * leaves the others alone; the control's own `change` tells the page, which may remember it.
 *
 * The script ships no emoji. They are in the markup, or given as `groups`, which the script writes into the
 * grid after what the markup holds. An `emoji-status` in the root, a `role="status"` that takes no room, is
 * told how many emoji a search left, or the words of the `emoji-empty`, after a pause. While an input method
 * composes, no key is taken.
 */
import { activate, afterReset, enabled, isOpen, label } from './internal.js'

/** @type {WeakMap<Element, AbortController>} */
const attached = new WeakMap()

let ids = 0

/**
 * An emoji in a skin tone. The tone is one of the five modifier characters, U+1F3FB to U+1F3FF, or nothing for
 * the emoji without one. An emoji takes a tone when exactly one of its characters is a person or a part of
 * one that Unicode says can be modified; a tone it already has is replaced. Any other emoji, a flag, an
 * animal, a family of several people, is returned as it is.
 * @param {string} emoji
 * @param {string} [tone]
 * @returns {string}
 */
export function emojiTone(emoji, tone = '') {
  if ((emoji.match(/\p{Emoji_Modifier_Base}/gu) ?? []).length !== 1) return emoji
  // Without a tone, a character that is text by default asks for its emoji form again.
  return emoji.replace(/(\p{Emoji_Modifier_Base})(?:\p{Emoji_Modifier}|\uFE0F)?/u, (_, base) => base + (tone || (/\p{Emoji_Presentation}/u.test(base) ? '' : '\uFE0F')))
}

/**
 * @typedef {object} EmojiEntry
 * @property {string} emoji The character, or the sequence of characters, that is the emoji.
 * @property {string} name Its name in words, in the page's language: what a screen reader says and a search finds.
 * @property {string | string[]} [keywords] Other words a search finds it by.
 */

/**
 * @typedef {object} EmojiGroup
 * @property {string} name The caption over the group.
 * @property {EmojiEntry[]} emoji
 */

/**
 * @typedef {object} EmojiOptions
 * @property {EmojiGroup[]} [groups] Emoji for the script to write into the grid, after the groups the markup
 *   holds. Leave it out when the markup holds every emoji.
 * @property {(count: number) => string} [announce] What the status says of a search that left emoji.
 *   `12 emoji` by default.
 */

/**
 * @param {HTMLElement} root The element with the `emoji` class.
 * @param {EmojiOptions} [options]
 * @returns {() => void} Removes everything the behavior added.
 */
export function emoji(root, { groups, announce = (count) => `${count} emoji` } = {}) {
  attached.get(root)?.abort()
  const controller = new AbortController()
  const { signal } = controller
  attached.set(root, controller)
  const detach = () => controller.abort()

  const found = /** @type {HTMLElement | null} */ (root.querySelector('.emoji-grid'))
  if (!found) return detach
  const grid = found
  const document = root.ownerDocument
  const part = root.querySelector('.emoji-search')
  const search = /** @type {HTMLInputElement | null} */ (part?.matches('input') ? part : part?.querySelector('input') ?? null)
  /** What holds focus while the keys walk the grid. */
  const owner = search ?? grid
  const status = root.querySelector('.emoji-status')
  const popover = /** @type {HTMLElement | null} */ (root.closest('[popover]'))

  /** @type {[Element, string][]} The attributes the script wrote on elements that did not have them. */
  const written = []
  /**
   * @param {Element} element
   * @param {string} name
   * @param {string} value
   */
  const mark = (element, name, value) => {
    if (element.hasAttribute(name)) return
    element.setAttribute(name, value)
    written.push([element, name])
  }

  /** @returns {HTMLElement[]} Every emoji, shown or not. */
  const every = () => /** @type {HTMLElement[]} */ ([...grid.querySelectorAll('.emoji-option')])
  /** The emoji the keys may land on. */
  const shown = () => every().filter(enabled)
  const active = () => grid.querySelector('.emoji-option[aria-selected="true"]')
  /** The tone that is chosen: the value of a select, or of the checked radio of a group. */
  const tone = () => /** @type {HTMLSelectElement | null} */ (root.querySelector('select.emoji-tones, .emoji-tones input:checked'))?.value ?? ''

  /** @type {Element[]} The groups the script wrote from its options. */
  const drawn = []
  for (const group of groups ?? []) {
    const section = document.createElement('div')
    const caption = document.createElement('div')
    section.className = 'emoji-group'
    section.setAttribute('role', 'group')
    caption.className = 'emoji-label'
    caption.id = `${grid.id || 'emoji'}-group-${++ids}`
    caption.textContent = group.name
    section.setAttribute('aria-labelledby', caption.id)
    section.append(caption)
    for (const entry of group.emoji) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'emoji-option'
      button.setAttribute('aria-label', entry.name)
      const keywords = [entry.keywords ?? []].flat().join(' ')
      if (keywords) button.setAttribute('data-keywords', keywords)
      button.textContent = entry.emoji
      section.append(button)
    }
    drawn.push(section)
  }
  // Before the line for no match, which stays the last thing in the grid.
  const empty = grid.querySelector('.emoji-empty')
  if (empty?.parentElement === grid) empty.before(...drawn)
  else grid.append(...drawn)

  /** @type {WeakSet<HTMLElement>} Only emoji hidden by the search may be shown by it. */
  const filtered = new WeakSet()
  /** The words typed in the search field. */
  const words = () => (search?.value ?? '').toLowerCase().split(/\s+/).filter(Boolean)

  /** Hide the emoji that do not match what is typed: every word typed starts a word of the name or the keywords. */
  const filter = () => {
    const typed = words()
    for (const option of every()) {
      const said = `${option.getAttribute('aria-label') ?? ''} ${option.getAttribute('data-keywords') ?? ''}`.toLowerCase().split(/[\s_:,-]+/)
      const match = typed.every((word) => said.some((each) => each.startsWith(word)) || label(option).includes(word))
      if (match) {
        if (filtered.delete(option)) option.hidden = false
      } else if (!option.hidden) {
        option.hidden = true
        filtered.add(option)
      }
    }
  }

  /** Make every emoji an option of the list, in the tone that is chosen. Emoji written later are made so too. */
  const prepare = () => {
    const chosen = tone()
    for (const option of every()) {
      mark(option, 'role', 'option')
      mark(option, 'tabindex', '-1')
      const text = option.textContent ?? ''
      const toned = emojiTone(text, chosen)
      if (toned === text) continue
      // The text node a framework wrote is kept and given the new characters, so the framework still finds it.
      const node = option.childNodes.length === 1 ? option.firstChild : null
      if (node?.nodeType === 3) node.nodeValue = toned
      else option.textContent = toned
    }
  }

  /** What the status region was last told. */
  let said = ''
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let saying
  /** Tell the status what a search left, after a pause; the same words are not said twice in a row. */
  const say = () => {
    if (!status) return
    const count = shown().length
    const none = grid.querySelector('.emoji-empty')
    const text = !words().length ? '' : count ? announce(count) : none ? label(none) : ''
    if (text === said) return
    clearTimeout(saying)
    said = text
    if (!text) status.textContent = ''
    else saying = setTimeout(() => { status.textContent = text }, 400)
  }
  signal.addEventListener('abort', () => clearTimeout(saying))

  mark(grid, 'role', 'listbox')
  if (!grid.id) {
    grid.id = `emoji-grid-${++ids}`
    written.push([grid, 'id'])
  }
  if (search) {
    mark(search, 'role', 'combobox')
    mark(search, 'aria-expanded', 'true')
    mark(search, 'aria-controls', grid.id)
    mark(search, 'aria-autocomplete', 'list')
  } else mark(grid, 'tabindex', '0')
  // A part that only the script makes work may wait hidden for it.
  for (const waiting of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll(':is(.emoji-search, .emoji-footer)[hidden]'))) {
    waiting.hidden = false
    signal.addEventListener('abort', () => { waiting.hidden = true })
  }
  prepare()
  filter()

  // Emoji the page writes later, such as the ones used most, join the list as they arrive.
  const observer = typeof MutationObserver === 'function'
    ? new MutationObserver(() => {
      prepare()
      filter()
      const current = active()
      // The active emoji may have been hidden, or taken away with the name the field gives it: as after typing, a
      // search leads to its first match, and with nothing typed the grid waits for an arrow.
      if (!(current && enabled(current))) activate(owner, grid, words().length ? shown()[0] : null)
      say()
    })
    : null
  observer?.observe(grid, { childList: true, characterData: true, subtree: true })
  signal.addEventListener('abort', () => observer?.disconnect())

  /** How many emoji a row holds: what the stylesheet says, which is a plain number. */
  const columns = () => Math.max(1, Number.parseInt(getComputedStyle(grid).getPropertyValue('--emoji-columns'), 10) || 8)

  /** The rows as they are drawn: each group starts a row of its own. */
  const rows = () => {
    const across = columns()
    /** @type {HTMLElement[][]} */
    const lines = []
    /** @type {Element | null | undefined} */
    let section
    let room = 0
    for (const option of shown()) {
      const holder = option.closest('.emoji-group')
      if (holder !== section || !room) {
        lines.push([])
        section = holder
        room = across
      }
      /** @type {HTMLElement[]} */ (lines.at(-1)).push(option)
      room--
    }
    return lines
  }

  /**
   * The emoji a key leads to from the active one.
   * @param {string} key
   * @param {Element | null} from
   * @returns {HTMLElement | undefined}
   */
  const target = (key, from) => {
    const lines = rows()
    const row = lines.findIndex((line) => line.includes(/** @type {HTMLElement} */ (from)))
    if (row < 0) return key === 'ArrowDown' || key === 'ArrowRight' || key === 'ArrowLeft' || key === 'Home' ? lines[0]?.[0] : key === 'End' ? lines[0]?.at(-1) : undefined
    const line = lines[row]
    const column = line.indexOf(/** @type {HTMLElement} */ (from))
    const forward = getComputedStyle(grid).direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight'
    switch (key) {
      case 'ArrowDown': return lines[row + 1]?.[Math.min(column, lines[row + 1].length - 1)]
      case 'ArrowUp': return lines[row - 1]?.[Math.min(column, lines[row - 1].length - 1)]
      case 'Home': return line[0]
      case 'End': return line.at(-1)
      default: return key === forward ? line[column + 1] ?? lines[row + 1]?.[0] : line[column - 1] ?? lines[row - 1]?.at(-1)
    }
  }

  /** @param {Element} option */
  const choose = (option) => {
    const detail = { emoji: label(option), name: option.getAttribute('aria-label') ?? '' }
    const kept = !root.dispatchEvent(new CustomEvent('select', { bubbles: true, cancelable: true, detail }))
    if (!kept && popover && isOpen(popover)) popover.hidePopover()
  }

  /** Empty the search and start the grid again from its top. */
  const clear = () => {
    if (search) search.value = ''
    filter()
    activate(owner, grid, null)
    grid.scrollTop = 0
    say()
  }

  if (search) {
    search.addEventListener('input', () => {
      filter()
      // What is typed leads to its first match; with nothing typed, the grid waits for an arrow.
      activate(owner, grid, words().length ? shown()[0] : null)
      if (!words().length) grid.scrollTop = 0
      say()
    }, { signal })
    // A text field says `select` too, when its text is selected: that one is not the picker's.
    search.addEventListener('select', (event) => event.stopPropagation(), { signal })
  } else {
    // The grid with focus and no active emoji starts at its first one, as a listbox does.
    grid.addEventListener('focus', () => { if (!active()) activate(owner, grid, shown()[0]) }, { signal })
  }

  owner.addEventListener('keydown', (pressed) => {
    const event = /** @type {KeyboardEvent} */ (pressed)
    // While an input method composes, Enter and the arrows belong to it; Safari's Enter that commits says only 229.
    if (event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey) return
    const current = active()
    switch (event.key) {
      // With no active emoji the sideways arrows move the caret in the search field.
      case 'ArrowLeft':
      case 'ArrowRight':
        if (search && !current) return
      // falls through
      case 'ArrowDown':
      case 'ArrowUp': {
        if (event.shiftKey) return
        const next = target(event.key, current)
        if (!current && !next) return
        event.preventDefault()
        if (next) activate(owner, grid, next)
        break
      }
      // In a search field Home and End are the caret's.
      case 'Home':
      case 'End': {
        if (search || event.shiftKey) return
        event.preventDefault()
        const next = target(event.key, current)
        if (next) activate(owner, grid, next)
        break
      }
      case ' ':
        if (search) return
      // falls through
      case 'Enter':
        if (!current || !enabled(current)) return
        event.preventDefault()
        // A click, as a press is one: a submit button then sends its form too. Held down, the key chooses once.
        if (current instanceof HTMLElement && !event.repeat) current.click()
        break
    }
  }, { signal })

  // The pointer works the grid while focus, and a phone's keyboard, stay where they are.
  grid.addEventListener('mousedown', (event) => { if (/** @type {Element} */ (event.target).closest('.emoji-option')) event.preventDefault() }, { signal })
  grid.addEventListener('click', (event) => {
    const option = /** @type {Element} */ (event.target).closest('.emoji-option')
    if (option && enabled(option)) choose(option)
  }, { signal })

  root.addEventListener('change', (event) => { if (/** @type {Element} */ (event.target).closest('.emoji-tones')) prepare() }, { signal })

  // A form's reset empties the search and puts the first tone back, and neither says so.
  afterReset(search ? search.form : root.closest('form'), signal, () => {
    prepare()
    clear()
  })

  // Closed, the popover is cleared, so it opens again as it first did.
  popover?.addEventListener('toggle', () => { if (!isOpen(popover)) clear() }, { signal })

  signal.addEventListener('abort', () => {
    activate(owner, grid, null)
    for (const option of every()) if (filtered.delete(option)) option.hidden = false
    for (const section of drawn) section.remove()
    for (const [element, name] of written) element.removeAttribute(name)
  })

  return detach
}
