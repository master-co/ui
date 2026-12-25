import { copy } from '@master/ui/behaviors/copy.js'
import { follow } from '@master/ui/behaviors/follow.js'
import { lines as next, start } from './run.js'

/**
 * Log viewer: the lines a server wrote, and what helps to read them.
 *
 * One line is the current one: the reader steps to it, presses it or moves it with ArrowUp and ArrowDown, and the bar
 * at the foot says which it is and copies it. The two buttons step through the errors, through the warnings while only
 * those show, and through the lines that match while something is typed in the search. A level and a search narrow the
 * log together: a line that does not fit leaves the list, so its number and the lines around it stay true when it
 * comes back. The current line is kept while it is out of sight, and the foot speaks of what is there instead.
 *
 * "Build again" plays a second build from `run.js`, a line at a time, as an application would add the lines of a
 * stream. The log follows its end meanwhile, until the reader scrolls away.
 *
 * Returns the function that stops it and puts the log back as it arrived.
 */
export function mount(root) {
  const $ = (selector) => root.querySelector(selector)
  const controller = new AbortController()
  const { signal } = controller
  const log = $('[data-log]')
  const search = $('[data-search]')
  const place = $('[data-place]')
  const steps = [...root.querySelectorAll('[data-step]')]
  const again = $('[data-again]')
  const halt = $('[data-stop]')
  const badge = $('[data-badge]')
  const copying = $('[data-copy]')
  const wrapping = $('[data-wrap]')
  const following = $('[data-follow]')
  const arrived = [log.innerHTML, badge.className, badge.textContent, $('[data-summary]').textContent]

  /** A line of the log, with its words as they came: a search writes its marks into the element, never into these. */
  function read(element) {
    const words = element.querySelector('[data-message]').textContent
    return {
      element,
      level: element.dataset.level,
      number: Number(element.querySelector('[data-number]').textContent),
      time: element.querySelector('time').textContent,
      words,
      lower: words.toLowerCase(),
    }
  }
  let lines = [...log.querySelectorAll('[data-line]')].map(read)
  /** A line of each level as the server wrote it, to be filled in for the lines of the next build. */
  const models = Object.fromEntries(lines.map(({ level, element }) => [level, element.cloneNode(true)]))
  let current = lines.find(({ element }) => element.getAttribute('aria-current') === 'true') ?? null
  let level = 'all'
  let term = ''
  /** The clock of the build that is running, or 0. */
  let running = 0
  let typing = 0

  const say = (words) => { $('[data-status]').textContent = words }
  const fits = (line) => (level === 'all' || line.level === level) && line.lower.includes(term)
  const shown = () => lines.filter(fits)
  /** What the buttons step through: the matches of a search, or else the level that is on show, or else the errors. */
  const stops = () => shown().filter((line) => term || line.level === (level === 'warn' ? 'warn' : 'error'))
  const kind = () => term ? ['match', 'matches'] : level === 'warn' ? ['warning', 'warnings'] : ['error', 'errors']

  /** Words as the log sets them: an address may break after a slash, so it does not leave GET alone on a line. */
  const set = (words) => words.split(/(?<=[^/]\/)(?=[^/\s])/).flatMap((part, i) => i ? [document.createElement('wbr'), part] : [part])

  /** The words of a line, with each match in a mark; the one in the current line is the one the reader stands on. */
  function mark(line) {
    // A line that has no mark and needs none is left as it is: a log has thousands of them.
    if (!term && !line.marked) return
    line.marked = Boolean(term)
    const parts = []
    let from = 0
    for (let at = term ? line.lower.indexOf(term) : -1; at >= 0; at = line.lower.indexOf(term, from)) {
      const found = Object.assign(document.createElement('mark'), { className: 'mark', textContent: line.words.slice(at, at + term.length) })
      if (line === current) found.setAttribute('aria-current', 'true')
      parts.push(...set(line.words.slice(from, at)), found)
      from = at + term.length
    }
    line.element.querySelector('[data-message]').replaceChildren(...parts, ...set(line.words.slice(from)))
  }

  /**
   * Bring the current line to the middle of the log, or, a line at a time, only as far as it needs. Only the log
   * scrolls; the page stays where it is.
   */
  function reveal(least = false) {
    if (!current?.element.isConnected) return
    follower.value = false
    const { offsetTop: top, offsetHeight: height } = current.element
    const room = log.clientHeight - height
    log.scrollTop = least ? Math.min(top - 32, Math.max(top - room + 32, log.scrollTop)) : top - room / 2
  }

  /** What is said about the log around it: the counts, the place among the stops, the current line. */
  function around() {
    for (const count of root.querySelectorAll('[data-count]')) count.textContent = lines.filter((line) => line.level === count.dataset.count).length
    const list = stops()
    const at = list.indexOf(current)
    const [one, many] = kind()
    $('[data-kind]').textContent = at >= 0 ? `${one[0].toUpperCase()}${one.slice(1)} ` : ''
    place.textContent = !list.length ? `No ${many}` : at >= 0 ? `${at + 1} of ${list.length}` : `${list.length} ${list.length === 1 ? one : many}`
    for (const button of steps) {
      button.disabled = !list.length
      button.setAttribute('aria-label', `${button.dataset.step === '1' ? 'Next' : 'Previous'} ${one}`)
    }
    const { length } = shown()
    const here = current && fits(current)
    $('[data-current]').textContent = here ? `Line ${current.number} at ${current.time}` : length < lines.length ? `${length} of ${lines.length} lines` : `${length} lines`
    copying.lastChild.textContent = here ? 'Copy line' : length < lines.length ? 'Copy these' : 'Copy log'
    copying.disabled = !length
    following.checked = follower.value
  }

  function pick(line) {
    const before = current
    current = line
    for (const each of [before, line]) {
      if (!each) continue
      each.element.classList.toggle('code-line-highlight', each === line)
      if (each === line) each.element.setAttribute('aria-current', 'true')
      else each.element.removeAttribute('aria-current')
      mark(each)
    }
    around()
  }

  /** The lines that fit the level and the search. A log with none says so in its place. */
  function draw() {
    const list = shown()
    // The marks are written while the lines are out of the page: in it, each of thousands would restyle the log.
    log.replaceChildren()
    for (const line of list) mark(line)
    log.append(...list.flatMap((line) => [line.element, '\n']))
    widen()
    $('[data-lines]').hidden = !list.length
    $('[data-none]').hidden = list.length > 0
    if (running && follower.value) follower.value = true
    else reveal()
    around()
  }

  /** The numbers of a long log take the room of its last one. */
  function widen() {
    log.style.setProperty('--log-number', `${Math.max(2, String(lines.length).length)}ch`)
  }

  function step(by) {
    const list = stops()
    if (!list.length) return
    const from = current?.number ?? 0
    // From a line that is no stop itself, the next one in that direction; past an end, on from the other.
    pick(by > 0 ? list.find((line) => line.number > from) ?? list[0] : list.findLast((line) => line.number < from) ?? list.at(-1))
    reveal()
    around()
    say(`${$('[data-kind]').textContent}${place.textContent}, line ${current.number}: ${current.words.trim()}`)
  }

  const follower = follow(log)
  // What is copied is put together when it is asked for, not at every line that arrives.
  copying.addEventListener('click', () => {
    const those = current && fits(current) ? [current] : shown()
    copying.value = those.map((line) => `${line.time} ${line.level} ${line.words}`).join('\n')
  }, { signal, capture: true })
  const uncopy = copy(copying, { refused: 'Not copied. Select the line and copy it with the keyboard.' })
  log.addEventListener('change', around, { signal })

  root.addEventListener('change', (event) => {
    if (!event.target.matches('[name="log-level"]')) return
    level = event.target.value
    draw()
    say(`${shown().length} of ${lines.length} lines show.`)
  }, { signal })

  search.addEventListener('input', () => {
    term = search.value.trim().toLowerCase()
    // As find in page does: the first match from where the reader stands.
    const list = stops()
    if (term && list.length && !list.includes(current)) pick(list.find((line) => line.number > (current?.number ?? 0)) ?? list[0])
    draw()
    // Said once the typing rests, not at every letter.
    clearTimeout(typing)
    if (term) typing = setTimeout(() => say(list.length ? `${list.length} ${list.length === 1 ? 'match' : 'matches'}, the first from here on line ${current.number}.` : 'No match.'), 600)
  }, { signal })
  search.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return
    event.preventDefault()
    step(event.shiftKey ? -1 : 1)
  }, { signal })

  for (const button of steps) button.addEventListener('click', () => step(Number(button.dataset.step)), { signal })

  log.addEventListener('click', (event) => {
    const element = event.target.closest('[data-line]')
    // Words that were just selected are the reader's to copy; the press that ends the selection picks nothing.
    if (!element || !getSelection().isCollapsed) return
    const line = lines.find((each) => each.element === element)
    pick(line === current ? null : line)
  }, { signal })

  // With a line picked, the arrows move it, so any line can be copied without a pointer. Escape lets go of it, and
  // the arrows scroll the log again.
  log.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || !current || !fits(current)) return
    if (event.key === 'Escape') {
      event.preventDefault()
      return pick(null)
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const list = shown()
    const next = list[list.indexOf(current) + (event.key === 'ArrowDown' ? 1 : -1)]
    if (!next) return
    pick(next)
    reveal(true)
    around()
    say(`Line ${next.number}, ${next.level}: ${next.words.trim()}`)
  }, { signal })

  $('[data-clear]').addEventListener('click', () => {
    search.value = ''
    term = ''
    level = 'all'
    root.querySelector('[name="log-level"][value="all"]').checked = true
    draw()
    search.focus()
  }, { signal })

  wrapping.addEventListener('change', () => {
    const wraps = wrapping.checked
    // Off, the words take the length they have and the log scrolls across.
    log.style.setProperty('--log-message', wraps ? 'minmax(0, 1fr)' : 'max-content')
    log.style.setProperty('--log-wrap', wraps ? 'pre-wrap' : 'pre')
    if (follower.value) follower.value = true
    else reveal()
  }, { signal })

  following.addEventListener('change', () => { follower.value = following.checked }, { signal })

  /** What the header says about the build, and the one thing it offers: to stop a build that runs, or to start another. */
  function state(tone, word, summary) {
    badge.className = `badge badge-dot ${tone}`
    badge.textContent = word
    $('[data-summary]').textContent = summary
    const [shown, hidden] = running ? [halt, again] : [again, halt]
    const held = hidden === document.activeElement
    shown.hidden = false
    if (held) shown.focus()
    hidden.hidden = true
    $('[data-following]').hidden = !running
    // A build that failed asks for another. One that is done does not.
    again.classList.toggle('btn-primary', tone !== 'badge-success')
  }

  function append([seconds, kind, words]) {
    const element = models[kind].cloneNode(true)
    const time = element.querySelector('time')
    time.textContent = new Date(new Date(start).getTime() + seconds * 1000).toTimeString().slice(0, 8)
    time.dateTime = `2026-12-25T${time.textContent}`
    element.classList.remove('code-line-highlight')
    element.removeAttribute('aria-current')
    element.querySelector('[data-number]').textContent = lines.length + 1
    const message = element.querySelector('[data-message]')
    message.replaceChildren(...set(words))
    // A wrapped line goes on under its own words, and one that is indented under its indent.
    const indent = words.search(/\S/)
    message.style.setProperty('--log-indent', indent && indent + 2)
    const line = read(element)
    lines.push(line)
    mark(line)
    if (lines.length % 10 === 0) widen()
    if (fits(line)) {
      $('[data-lines]').hidden = false
      $('[data-none]').hidden = true
      log.append(element, '\n')
    }
    around()
  }

  function stop() {
    clearInterval(running)
    running = 0
  }

  halt.addEventListener('click', () => {
    stop()
    append([next[lines.length - 1][0], 'warn', 'Stopped by Yi-ching Lin'])
    state('badge-warning', 'Stopped', 'Nothing was deployed. atlas.dev still serves 4f021c8.')
    say('The build was stopped.')
  }, { signal })

  again.addEventListener('click', () => {
    lines = []
    current = null
    log.replaceChildren()
    $('[data-lines]').hidden = false
    $('[data-none]').hidden = true
    follower.value = true
    running = setInterval(() => {
      append(next[lines.length])
      if (lines.length < next.length) return
      stop()
      state('badge-success', 'Ready', 'Ready after 42 s: 38 routes are live in 14 regions.')
      say('The build is ready after 42 seconds.')
    }, 220)
    state('badge-info badge-live', 'Building', 'Commit b71e04d again, started at 14:06:40.')
    append(next[0])
    say('The build has started again.')
  }, { signal })

  widen()
  reveal()
  around()

  return () => {
    stop()
    clearTimeout(typing)
    controller.abort()
    follower()
    uncopy()
    ;[log.innerHTML, badge.className, badge.textContent, $('[data-summary]').textContent] = arrived
    again.classList.add('btn-primary')
    again.hidden = false
    halt.hidden = true
    $('[data-following]').hidden = true
    wrapping.checked = true
    log.style.setProperty('--log-message', 'minmax(0, 1fr)')
    log.style.setProperty('--log-wrap', 'pre-wrap')
    root.querySelector('[name="log-level"][value="all"]').checked = true
    $('[data-lines]').hidden = false
    $('[data-none]').hidden = true
    search.value = ''
    say('')
  }
}
