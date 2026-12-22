/**
 * A product's search in a command palette. Before anything is typed the list holds the recent searches and a
 * few actions; typing writes the projects, people and actions that match at once, since the page has them, and
 * the docs when the server answers, with the part that matched marked. Enter opens what is active, runs it, or
 * searches again. A timer in `data.js` stands in for the server: where `docs()` waits, an application
 * fetches. Returns the function that stops everything.
 */
import { command } from '@master/ui/behaviors/command.js'
import { docs, people, projects } from './data.js'

/** What Enter does on the active option, by its kind: the footer says it. */
const enters = {
  recent: 'to search again',
  project: 'to open the project',
  person: 'to open the profile',
  doc: 'to open the doc',
  action: 'to run',
  help: 'to search help',
  clear: 'to clear'
}

/** @param {HTMLElement} root The element with `data-example="search"`. */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const dialog = /** @type {HTMLDialogElement} */ (root.querySelector('dialog.command'))
  const field = /** @type {HTMLInputElement} */ (dialog.querySelector('.command-input'))
  const list = /** @type {HTMLElement} */ (dialog.querySelector('.command-list'))
  const none = /** @type {HTMLElement} */ (dialog.querySelector('[data-none]'))
  const status = /** @type {HTMLElement} */ (dialog.querySelector('[data-status]'))
  const enter = /** @type {HTMLElement} */ (dialog.querySelector('[data-enter]'))
  const result = /** @type {HTMLElement} */ (root.querySelector('[data-result]'))

  /** @param {string} kind */
  const group = (kind) => /** @type {HTMLElement} */ (list.querySelector(`[data-group="${kind}"]`))
  /** @param {string} name @param {string} [selector] A part of the markup, from its template. */
  const part = (name, selector) => {
    const template = /** @type {HTMLTemplateElement} */ (root.querySelector(`template[data-part="${name}"]`))
    const copy = /** @type {HTMLElement} */ (/** @type {Element} */ (template.content.firstElementChild).cloneNode(true))
    return selector ? /** @type {HTMLElement} */ (copy.querySelector(selector)) : copy
  }

  // The actions are the page's own and stay in the markup: a search shows the ones it matches.
  const actions = [.../** @type {NodeListOf<HTMLElement>} */ (group('action').querySelectorAll('[role="option"]'))].map((option) => {
    const title = /** @type {HTMLElement} */ (option.querySelector('[data-title]'))
    option.dataset.name = title.textContent ?? ''
    return { option, title, name: option.dataset.name, suggested: !option.hidden }
  })
  const ways = /** @type {HTMLElement[]} */ ([...group('out').querySelectorAll('[role="option"]')])

  // The recent searches, newest first. The first one in the markup is the pattern for the ones written later.
  const pattern = /** @type {HTMLElement} */ (group('recent').querySelector('[role="option"]'))
  let recent = [...group('recent').querySelectorAll('[role="option"]')].map((option) => /** @type {HTMLElement} */ (option).dataset.value ?? '')

  /**
   * A text with the first place it holds the query in a mark.
   * @param {string} text @param {string} query
   * @returns {(string | Node)[]}
   */
  const marked = (text, query) => {
    const at = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1
    if (at < 0) return [text]
    const mark = part('mark')
    mark.textContent = text.slice(at, at + query.length)
    return [text.slice(0, at), mark, text.slice(at + query.length)]
  }

  /** @param {string} kind @param {HTMLElement[]} options The options of a group give way to these. */
  const fill = (kind, options) => {
    for (const option of group(kind).querySelectorAll('[role="option"]')) option.remove()
    group(kind).append(...options)
  }

  /** @param {'project' | 'person'} kind @param {{ name: string, detail: string, end: string, portrait?: string }} row @param {string} query */
  const row = (kind, row, query) => {
    const option = part(kind, '[role="option"]')
    option.dataset.name = row.name
    option.querySelector('[data-title]')?.replaceChildren(...marked(row.name, query))
    option.querySelector('[data-detail]')?.replaceChildren(...marked(row.detail, query))
    option.querySelector('[data-end]')?.replaceChildren(row.end)
    if (row.portrait) option.querySelector('img')?.setAttribute('src', `/demo/people/${row.portrait}.webp`)
    return option
  }

  /** @param {{ name: string, path: string[], text: string, end: string }} page @param {string} query */
  const doc = (page, query) => {
    const option = part('doc', '[role="option"]')
    option.dataset.name = page.name
    option.querySelector('[data-title]')?.replaceChildren(...marked(page.name, query))
    option.querySelector('[data-path]')?.replaceChildren(...page.path.map((step) => {
      const crumb = part('crumb', '.listbox-crumb')
      crumb.textContent = step
      return crumb
    }))
    // The passage is shown where it is what matched; a title that matched says enough.
    const excerpt = /** @type {HTMLElement} */ (option.querySelector('[data-excerpt]'))
    if (page.name.toLowerCase().includes(query.toLowerCase())) excerpt.remove()
    else excerpt.replaceChildren(...marked(page.text, query))
    option.querySelector('[data-end]')?.replaceChildren(page.end)
    return option
  }

  let request = new AbortController()
  let announcing = 0

  /**
   * @param {boolean} on The docs are on their way: their group says so to assistive technology, and a line in it to
   * the eye. The list is not busy: the rows it holds answer the query being typed, and a busy list steps its
   * options back as the answer to an older one.
   */
  const waiting = (on) => {
    if (on) group('doc').setAttribute('aria-busy', 'true')
    else group('doc').removeAttribute('aria-busy')
  }

  /** @param {string} query What the list holds is the whole answer: count it, and offer a way out of none. */
  const settle = (query) => {
    waiting(false)
    const found = [...list.querySelectorAll('[role="option"]:not([data-kind="recent"], [data-kind="help"], [data-kind="clear"])')].filter((option) => !option.closest('[hidden]')).length
    const nothing = Boolean(query) && !found
    none.hidden = !nothing
    for (const way of ways) way.hidden = !nothing
    for (const term of dialog.querySelectorAll('[data-term]')) term.textContent = query
    // Said once the typing rests, so a screen reader hears the last count and not each one on the way.
    announcing = window.setTimeout(() => {
      status.textContent = !query ? '' : nothing ? `No results for “${query}”. 2 suggestions.` : `${found} result${found === 1 ? '' : 's'}.`
    }, 400)
  }

  function search() {
    const query = field.value.trim()
    const text = query.toLowerCase()
    request.abort()
    request = new AbortController()
    clearTimeout(announcing)
    none.hidden = true
    for (const way of ways) way.hidden = true
    for (const option of group('recent').querySelectorAll('[role="option"]')) /** @type {HTMLElement} */ (option).hidden = Boolean(query)
    /** @param {{ name: string, detail: string }} row A project or a person is found by its name or by the line under it. */
    const holds = (row) => `${row.name}\n${row.detail}`.toLowerCase().includes(text)
    fill('project', query ? projects.filter(holds).map((project) => row('project', project, query)) : [])
    fill('person', query ? people.filter(holds).map((person) => row('person', person, query)) : [])
    for (const action of actions) {
      action.option.hidden = query ? !action.name.toLowerCase().includes(text) : !action.suggested
      action.title.replaceChildren(...marked(action.name, query))
    }
    if (!query) {
      fill('doc', [])
      return settle('')
    }
    // The docs are the server's: a line holds their place until they come.
    fill('doc', [part('searching', '[role="option"]')])
    waiting(true)
    const { signal: asked } = request
    docs(query, asked).then((pages) => {
      if (asked.aborted) return
      fill('doc', pages.map((page) => doc(page, query)))
      settle(query)
    })
  }

  /** @param {string} query A search that led somewhere is a recent one. */
  const remember = (query) => {
    if (!query) return
    recent = [query, ...recent.filter((other) => other.toLowerCase() !== query.toLowerCase())].slice(0, 3)
    fill('recent', recent.map((value, index) => {
      const option = /** @type {HTMLElement} */ (pattern.cloneNode(true))
      option.id = `search-recent-${index + 1}`
      option.removeAttribute('aria-selected')
      option.dataset.value = value
      // Its words are the text after its icon.
      option.lastChild?.replaceWith(value)
      return option
    }))
  }

  /** @param {string} value The field takes a value as if it were typed: the list and the active option follow. */
  const type = (value) => {
    field.value = value
    field.dispatchEvent(new Event('input', { bubbles: true }))
    field.focus()
  }

  // Before the behavior, so the list is written by the time it makes the first option the active one.
  field.addEventListener('input', search, { signal })
  const detach = command(dialog, { filter: false })

  // In the capture phase, before the behavior closes the palette on a click: a recent search and Clear keep it open.
  list.addEventListener('click', (event) => {
    const option = /** @type {HTMLElement | null} */ (/** @type {Element} */ (event.target).closest('[role="option"]'))
    if (!option || option.getAttribute('aria-disabled') === 'true') return
    const query = field.value.trim()
    const name = option.dataset.name ?? ''
    switch (option.dataset.kind) {
      case 'recent': event.stopPropagation(); return type(option.dataset.value ?? '')
      case 'clear': event.stopPropagation(); return type('')
      // Where the example writes a sentence, an application navigates: these options are links there.
      case 'project': result.textContent = `Opened the project ${name}.`; break
      case 'person': result.textContent = `Opened ${name}’s profile.`; break
      case 'doc': result.textContent = `Opened the doc “${name}”.`; break
      case 'action': result.textContent = option.dataset.done ?? ''; break
      case 'help': result.textContent = `Opened help with a search for “${query}”.`; break
    }
    remember(query)
  }, { capture: true, signal })

  // The footer says what Enter does on the active option.
  const follow = new MutationObserver(() => {
    const active = /** @type {HTMLElement | null} */ (list.querySelector('[role="option"][aria-selected="true"]'))
    enter.textContent = enters[/** @type {keyof typeof enters} */ (active?.dataset.kind ?? '')] ?? 'to open'
  })
  follow.observe(field, { attributes: true, attributeFilter: ['aria-activedescendant'] })

  // A palette opened again starts from the recent searches, not from the last query.
  dialog.addEventListener('close', () => {
    field.value = ''
    field.dispatchEvent(new Event('input', { bubbles: true }))
  }, { signal })

  // The shortcut is written for the keyboard in front of the reader.
  if (!/Mac|iPhone|iPad/.test(navigator.platform)) {
    for (const key of root.querySelectorAll('[data-modifier]')) key.textContent = 'Ctrl'
  }

  return () => {
    controller.abort()
    request.abort()
    clearTimeout(announcing)
    follow.disconnect()
    detach()
    if (dialog.open) dialog.close()
  }
}
