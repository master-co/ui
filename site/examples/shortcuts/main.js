import { tabs } from '@master/ui/behaviors/tabs.js'
import { logs } from './logs.js'

/** Where a key is a letter of what is being written, and not a shortcut. */
const writing = (target) => Boolean(target.closest?.('textarea, select, [contenteditable], input:not([type=checkbox], [type=radio])'))

/**
 * What was typed, in the letters the shortcuts are written in. The letter counts and not the place of the key, so a
 * shortcut follows the reader's layout. Where the layout has no Latin letters, the place is what is left.
 */
function typed({ key, code, shiftKey }) {
  if (key.length > 1 || key.charCodeAt() < 128) return key.toLowerCase()
  if (code.startsWith('Key')) return code.slice(3).toLowerCase()
  return code === 'Slash' ? shiftKey ? '?' : '/' : key
}

/**
 * Keyboard shortcuts: the sheet, and a page whose shortcuts are the ones it teaches.
 *
 * The sheet is a native dialog, so its button opens it and Escape closes it without this file. What is added is the
 * question mark, the search, and the order: the group of the page the reader is on comes first, in the well. A
 * single key works only outside a field and outside a dialog, and all of them can be turned off, because a person
 * who dictates would set them off with ordinary words.
 *
 * `single` receives the choice of the switch, to be kept with the account. Returns the function that stops it.
 */
export function mount(root, { single = async (on) => { void on } } = {}) {
  const $ = (selector) => root.querySelector(selector)
  const $$ = (selector) => [...root.querySelectorAll(selector)]
  const controller = new AbortController()
  const { signal } = controller
  const { ownerDocument: page } = root
  const sheet = $('#shortcuts-sheet')
  const search = $('[data-search]')
  const find = $('[data-find-field]')
  const mac = /Mac|iPhone|iPad/.test(navigator.platform)
  const first = { ink: $('[data-here]').innerHTML, rest: $('[data-rest]').innerHTML }
  const hint = $('[data-hint]').textContent
  let commit = 'b71e04d'
  let waiting

  const say = (message) => { $('[data-status]').textContent = message }
  const on = () => $('[data-single]').checked
  const rest = () => say(on() ? 'Press ? for the shortcuts of this page.' : `Shortcuts without ${mac ? 'Command' : 'Ctrl'} are off.`)
  const now = () => $('[role=tab][aria-selected=true]').dataset.page
  const stopTabs = tabs($('[data-tabs]'))

  /* The page. */

  function log(id) {
    commit = id
    $('[data-log-title]').textContent = `End of the build of ${id}`
    $('[data-log]').replaceChildren(...logs[id].map((words) => {
      const line = document.createElement('code')
      line.className = 'code-line'
      line.dataset.find = ''
      line.textContent = `${words}\n`
      line.toggleAttribute('data-error', words.startsWith('Error'))
      return line
    }))
  }

  function filter() {
    const term = find.value.trim().toLowerCase()
    for (const panel of $$('[data-panel]')) {
      const items = [...panel.querySelectorAll('[data-find]')]
      for (const item of items) item.hidden = !item.textContent.toLowerCase().includes(term)
    }
    const left = $$(`[data-panel="${now()}"] [data-find]`).filter((item) => !item.hidden).length
    $('[data-nothing]').hidden = left > 0
    $('[data-nothing-words]').textContent = `Nothing here has “${find.value.trim()}” in it.`
    if (term) say(`${left} ${now() === 'log' ? left === 1 ? 'line' : 'lines' : left === 1 ? 'deployment' : 'deployments'} with “${find.value.trim()}”.`)
    else rest()
  }

  function go(name) {
    find.value = ''
    $(`[role=tab][data-page="${name}"]`).click()
    filter()
  }

  function move(by) {
    const rows = $$('[data-commit]').filter((row) => !row.closest('li').hidden)
    const at = rows.indexOf(page.activeElement)
    rows[at < 0 ? 0 : Math.min(rows.length - 1, Math.max(0, at + by))]?.focus()
  }

  function error(by) {
    const lines = $$('[data-error]').filter((line) => !line.hidden)
    if (!lines.length) return say('There is no error in this log.')
    const at = lines.findIndex((line) => line.getAttribute('aria-current') === 'true')
    const next = lines[at < 0 ? by > 0 ? 0 : lines.length - 1 : (at + by + lines.length) % lines.length]
    for (const line of $$('.code-line')) {
      line.classList.toggle('code-line-highlight', line === next)
      if (line === next) line.setAttribute('aria-current', 'true')
      else line.removeAttribute('aria-current')
    }
    next.scrollIntoView({ block: 'nearest', inline: 'start' })
    say(`Error ${lines.indexOf(next) + 1} of ${lines.length}: ${next.textContent.replace('Error: ', '').trim()}`)
  }

  async function copy(text, done) {
    try {
      await navigator.clipboard.writeText(text)
      say(done)
    } catch {
      say('The browser did not allow copying.')
    }
  }

  const pages = {
    deployments: {
      j: () => move(1),
      k: () => move(-1),
      c: () => {
        const row = page.activeElement.closest?.('[data-commit]')
        if (row) copy(row.dataset.commit, `Copied ${row.dataset.commit}.`)
        else say('Choose a deployment first, with J or K.')
      },
    },
    log: {
      e: (event) => error(event.shiftKey ? -1 : 1),
      w: () => {
        const { style } = $('[data-log]')
        const wraps = !style.whiteSpace
        style.whiteSpace = wraps ? 'pre-wrap' : ''
        style.overflowWrap = wraps ? 'anywhere' : ''
        say(wraps ? 'Long lines wrap.' : 'Long lines run on.')
      },
      c: () => copy(logs[commit].join('\n'), `Copied the ${logs[commit].length} lines of ${commit}.`),
    },
  }

  $('[data-panel=deployments]').addEventListener('click', (event) => {
    const row = event.target.closest('[data-commit]')
    if (!row) return
    log(row.dataset.commit)
    go('log')
    $('[data-log]').focus()
  }, { signal })
  $('[data-tabs]').addEventListener('click', filter, { signal })
  find.addEventListener('input', filter, { signal })

  /* The keys. */

  page.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.isComposing || event.altKey) return
    const key = typed(event)
    if (event.repeat && !'jk'.includes(key)) return
    if (sheet.open) {
      // The mark that opened the sheet closes it too, unless it is typed into the search.
      if (key === '?' && on() && !writing(event.target)) { event.preventDefault(); sheet.close() }
      return
    }
    if ((mac ? event.metaKey : event.ctrlKey) && !event.shiftKey && key === 'k') {
      event.preventDefault()
      find.select()
      return
    }
    if (event.metaKey || event.ctrlKey) return
    if (key === 'escape' && event.target === find) {
      find.value = ''
      filter()
      find.blur()
      return
    }
    if (writing(event.target) || !on()) return
    const act = waiting
      ? { d: () => go('deployments'), l: () => go('log') }[key]
      : { '?': () => sheet.showModal(), '/': () => find.select(), g: () => {
        say('G, then D for Deployments or L for Log.')
        waiting = setTimeout(() => { waiting = undefined; rest() }, 1500)
      }, ...pages[now()] }[key]
    if (waiting && key !== 'g' && key !== 'shift') { clearTimeout(waiting); waiting = undefined; rest() }
    if (!act) return
    event.preventDefault()
    act(event)
  }, { signal })

  /* The sheet. */

  function show() {
    const terms = search.value.toLowerCase().split(/\s+/).filter(Boolean)
    let left = 0
    for (const group of $$('[data-group]')) {
      const title = group.querySelector('h3').firstChild.data
      let some = false
      for (const row of group.querySelectorAll('[data-shortcut]')) {
        const words = [...row.querySelectorAll('[data-does], [data-said], kbd')].map((part) => part.textContent).concat(title).join(' ').toLowerCase().split(/[\s,]+/)
        row.hidden = !terms.every((term) => words.some((word) => word.startsWith(term)))
        if (!row.hidden) { some = true; left++ }
      }
      group.hidden = !some
    }
    $('[data-here-room]').hidden = $('[data-here] [data-group]').hidden
    $('[data-rest]').classList.toggle('pt-md', !$('[data-here-room]').hidden)
    $('[data-none]').hidden = left > 0
    $('[data-term]').textContent = search.value.trim()
    $('[data-count]').textContent = terms.length ? `${left} ${left === 1 ? 'shortcut' : 'shortcuts'}` : ''
  }

  /** What does not work now is still there to be read: in quieter ink, its keys flat, and said to be off. */
  function dim() {
    for (const row of $$('[data-bare]')) {
      row.querySelector('[data-does]').style.color = on() ? '' : 'var(--color-text-muted)'
      const said = row.querySelector('[data-said]')
      said.textContent = said.textContent.replace(', off', '') + (on() ? '' : ', off')
    }
    for (const key of $$('[data-bare] kbd, [data-single-key]')) key.classList.toggle('kbd-raised', on())
    $('[data-also]').hidden = !on()
    $('[data-hint]').textContent = on() ? hint : `They are off. ${mac ? 'Command' : 'Ctrl'} K, Enter and Esc still work.`
  }

  function order() {
    const groups = $$('[data-group]')
    const here = groups.find((group) => group.dataset.group === now())
    $('[data-here]').replaceChildren(here)
    // What works everywhere is next to what works here; the other pages come after both.
    const others = groups.filter((group) => group !== here)
    $('[data-rest]').replaceChildren(...others.filter((group) => group.dataset.group === 'anywhere'), ...others.filter((group) => group.dataset.group !== 'anywhere'))
    for (const group of groups) group.querySelector('[data-tag]').hidden = group !== here
  }

  sheet.addEventListener('beforetoggle', (event) => {
    if (event.newState !== 'open') return
    search.value = ''
    order()
    show()
    // On a touch screen the focus would raise a keyboard over the list that was asked for.
    search.toggleAttribute('autofocus', matchMedia('(hover: hover)').matches)
  }, { signal })
  search.addEventListener('input', show, { signal })
  $('[data-all]').addEventListener('click', () => { search.value = ''; show(); search.focus() }, { signal })
  $('[data-single]').addEventListener('change', () => {
    dim()
    rest()
    single(on())
  }, { signal })

  if (!mac) {
    for (const key of $$('[data-modifier]')) key.textContent = 'Ctrl'
    for (const words of $$('[data-said]')) words.firstChild.data = words.firstChild.data.replace('Command', 'Control')
    $('[data-modifier-name]').textContent = 'Ctrl'
  }

  log(commit)
  rest()
  // The example opens by itself, to be seen, and leaves the focus where it is: a dialog that is inert takes none. In a
  // product the sheet waits for its key.
  sheet.inert = true
  sheet.showModal()
  sheet.inert = false
  return () => {
    controller.abort()
    clearTimeout(waiting)
    stopTabs?.()
    sheet.close()
    $('[data-here]').innerHTML = first.ink
    $('[data-rest]').innerHTML = first.rest
    $('[data-single]').checked = true
    $('[data-hint]').textContent = hint
    $('[data-log]').removeAttribute('style')
    say('')
  }
}
