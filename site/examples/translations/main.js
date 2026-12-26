import { tabs } from '@master/ui/behaviors/tabs.js'
import { compare } from '../version-history/diff.js'
import { deployments } from './deployments.js'
import { filled, forms, missing, stale, unknown } from './lines.js'

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' })
/** A date and its month, on one line. */
const dated = (on) => day.format(new Date(`${on}T12:00`)).replace(' ', '\u00a0')
const list = new Intl.ListFormat('en', { type: 'conjunction' })
const lines = (count) => (count === 1 ? '1 line' : `${count} lines`)

/**
 * The words of a page beside their translation. One line is open at a time; saving it, or saying that it is still
 * right, opens the next one that has something to do.
 *
 * `page` is the words, as in `deployments.js`. `place` is where the reader starts: the `language` and the `line`, both
 * as ids. Nothing is sent: an application saves a line at the end of `keep`. Returns the function that stops it and
 * puts everything back.
 */
export function mount(root, { page = deployments, place = { language: 'ja', line: 'kept' } } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const document = root.ownerDocument
  const arrived = root.innerHTML
  const $ = (selector, from = root) => from.querySelector(selector)
  const models = [...$('template').content.querySelectorAll('[data-new]')]
  const copy = (name) => {
    const node = document.importNode(models.find((model) => model.dataset.new === name), true)
    node.removeAttribute('data-new')
    return node
  }
  const say = (message) => { $('[data-status]').textContent = message }

  let language = page.languages.find(({ id }) => id === place.language)
  let open = place.line
  let all = false
  /** The translations as they are saved: the words by plural form, and whether the English has changed since. */
  const saved = new Map(page.languages.map((each) => [each.id, new Map(page.lines.map(({ id, en }) => {
    const words = each.lines[id] ?? ''
    return [id, { words: typeof words === 'string' ? { other: words } : words, old: each.outdated.includes(id), plural: typeof en !== 'string' }]
  }))]))
  /** What has been typed and not saved, and what was there before the last save. Both by language and line. */
  const drafts = new Map()
  const before = new Map()
  const key = (line, at = language) => `${at.id}/${line.id}`
  const lineOf = (id) => page.lines.find((line) => line.id === id)
  const formsOf = (line, at = language) => (typeof line.en === 'string' ? [{ form: 'other', first: 1 }] : forms(at.id))
  const english = (line, form) => (typeof line.en === 'string' ? line.en : line.en[form] ?? line.en.other)
  const stored = (line, at = language) => saved.get(at.id).get(line.id)

  /* How a line stands. */

  /** By how many pixels a label is longer than its button, measured in a real one. */
  function over(line, words, at = language) {
    if (!line.width || !words) return 0
    const label = $('[data-measure] span')
    label.parentElement.style.width = `${line.width}px`
    label.lang = at.id
    label.textContent = words
    return Math.max(0, label.scrollWidth - label.clientWidth)
  }

  /** The one thing that is wrong with the words of a line, the worst first, or nothing. */
  function fault(line, words, at = language) {
    const needed = formsOf(line, at)
    if (needed.some(({ form }) => !words[form]?.trim())) return { kind: 'none', badge: 'Not translated' }
    for (const { form, numbers } of needed) {
      // A form that is for one number alone may write that number as a word. Russian says "one" of 21 too, and may not.
      const alone = /^\d+$/.test(numbers)
      const left = missing(english(line, form), words[form]).filter((place) => !alone || place !== '{count}')
      const odd = unknown(english(line, form), words[form])
      if (left.length) return { kind: 'left', form, places: left, badge: `${left[0]} is missing` }
      if (odd.length) return { kind: 'odd', form, places: odd, badge: `${odd[0]} is unknown` }
    }
    const extra = over(line, words.other, at)
    return extra ? { kind: 'long', extra, badge: 'Too long' } : undefined
  }

  /** What is to be done with a line as it is saved, or nothing. */
  function task(line, at = language) {
    const { words, old } = stored(line, at)
    if (at.writing?.[line.id]) return { kind: 'busy', badge: 'Being written' }
    const wrong = fault(line, words, at)
    if (wrong && wrong.kind !== 'long') return wrong
    return old ? { kind: 'old', badge: 'Out of date' } : wrong
  }

  const toDo = (at = language) => page.lines.filter((line) => task(line, at))

  /* Drawing. */

  /** Words, with every place the product fills in set apart. */
  function write(node, words) {
    node.replaceChildren(...words.split(/(\{[^{}]*\})/).filter(Boolean).map((part) => {
      if (!/^\{.*\}$/.test(part)) return part
      return Object.assign(document.createElement('code'), { className: 'code', textContent: part })
    }))
  }

  /** What has changed in the English: the words that went, struck, and the ones that came. */
  function difference(node, was, now) {
    const pieces = compare(was, now).map(({ kind, words }) => ({ kind, text: words.join('') }))
    node.replaceChildren(...pieces.flatMap(({ kind, text }, i) => {
      if (kind === 'same') {
        const span = document.createElement('span')
        write(span, text)
        return [...span.childNodes]
      }
      const mark = document.createElement(kind === 'gone' ? 'del' : 'ins')
      mark.className = mark.localName
      write(mark, text.trimEnd())
      return [mark, kind === 'gone' && pieces[i + 1]?.kind === 'new' ? ' ' : text.slice(text.trimEnd().length)]
    }))
  }

  function badge(node, state) {
    const tone = { none: '', busy: '', old: 'badge-warning', long: 'badge-warning', left: 'badge-danger', odd: 'badge-danger', done: 'badge-success', draft: '' }
    node.hidden = !state
    if (!state) return
    node.className = `badge ${tone[state.kind]}`.trim()
    node.textContent = state.badge
  }

  /** A line at rest: the English, the translation, and what is to be done. */
  function rest(line) {
    const node = copy('rest')
    const words = drafts.get(key(line)) ?? stored(line).words
    const { writing } = language
    const target = $('[data-target]', node)
    const done = before.get(key(line))
    const typed = drafts.has(key(line))
    node.dataset.line = line.id
    write($('[data-open]', node), english(line, 'other'))
    target.lang = language.id
    write(target, writing?.[line.id]?.words ?? Object.values(words).at(-1) ?? '')
    if (writing?.[line.id]) target.append(copy('caret'))
    badge($('[data-badge]', node), typed ? { kind: 'draft', badge: 'Not saved' } : done && !task(line) ? { kind: 'done', badge: done.said } : task(line))
    $('[data-undo]', node).hidden = !done
    return node
  }

  /** The line that is open. */
  function editor(line) {
    const node = copy('open')
    const { old, words } = stored(line)
    const busy = language.writing?.[line.id]
    const needed = formsOf(line)
    const plural = typeof line.en !== 'string'
    node.dataset.line = line.id
    $('[data-where]', node).textContent = line.where
    // The English: once, or one sentence for each of its own forms.
    const sources = $('[data-sources]', node)
    for (const { form, numbers } of plural ? forms('en') : [{ form: 'other' }]) {
      const part = copy('source')
      $('[data-numbers]', part).textContent = numbers ? `For ${numbers}` : ''
      $('[data-numbers]', part).hidden = !plural
      const text = $('[data-source]', part)
      if (old) difference(text, line.was, line.en)
      else write(text, english(line, form))
      sources.append(part)
    }
    const changed = $('[data-changed]', node)
    changed.hidden = !old
    if (old) changed.textContent = `${line.changed.by} changed it on ${dated(line.changed.on)}.`

    // The translation: a field for each form the language has.
    const fields = $('[data-fields]', node)
    $('[data-language]', node).textContent = language.english
    $('[data-busy]', node).hidden = !busy
    $('[data-foot]', node).hidden = Boolean(busy)
    if (busy) {
      const text = $('[data-busy-words]', node)
      text.lang = language.id
      write(text, busy.words)
      text.append(copy('caret'))
      $('[data-busy-name]', node).textContent = busy.by.split(' ')[0]
      $('[data-busy-says]', node).textContent = `${busy.by} is writing this line. It opens for you once it is saved.`
    } else {
      for (const { form, numbers } of needed) {
        const field = copy('field')
        const input = $('textarea', field)
        const id = `${root.id}-${form}`
        const label = $('label', field)
        input.id = id
        input.dataset.form = form
        input.lang = language.id
        input.value = (drafts.get(key(line)) ?? words)[form] ?? ''
        input.defaultValue = words[form] ?? ''
        label.htmlFor = id
        label.textContent = plural ? `For ${numbers}` : `The line in ${language.english}`
        label.classList.toggle('sr-only', !plural)
        $('[data-error]', field).id = `${id}-error`
        input.setAttribute('aria-describedby', `${id}-error`)
        fields.append(field)
      }
    }
    // The line where it will stand, in both languages.
    for (const [side, words] of [['en', english(line, 'other')], ['to', '']]) {
      const box = $(`[data-place="${side}"]`, node)
      box.hidden = busy || !(line.width || line.sample)
      $('[data-button]', box).hidden = !line.width
      $('[data-reads]', box).hidden = Boolean(line.width)
      $('[data-button]', box).style.width = line.width ? `${line.width}px` : ''
      if (side === 'en') show(box, line, words, 'en-GB')
      else $('[data-reads-words]', box).lang = $('[data-button-words]', box).lang = language.id
    }
    return node
  }

  /** An example of the line in its place: the button itself, or the sentence with its places filled in. */
  function show(box, line, words, at) {
    $('[data-button-words]', box).textContent = words
    $('[data-reads-words]', box).textContent = filled(words, line.sample, at)
  }

  const typed = (node) => Object.fromEntries([...node.querySelectorAll('textarea')].map((input) => [input.dataset.form, input.value]))

  /** The translation where it will stand. Of several plural forms it is the one that is being written. */
  function example(node) {
    const line = lineOf(node.dataset.line)
    const now = typed(node)
    const box = $('[data-place="to"]', node)
    const needed = formsOf(line)
    const { form, first } = needed.find(({ form }) => form === $('[data-fields] :focus', node)?.dataset.form) ?? needed.at(-1)
    // Every form gets a number that it is for.
    const sample = needed.length > 1 ? { ...line.sample, '{count}': first } : line.sample
    box.hidden = !(line.width || line.sample) || !now[form]?.trim()
    show(box, { ...line, sample }, now[form], language.id)
  }

  /** Everything in the open line that follows what is typed. */
  function check(node) {
    const line = lineOf(node.dataset.line)
    const { old, words } = stored(line)
    if (language.writing?.[line.id]) return badge($('[data-badge]', node), task(line))
    const now = typed(node)
    const changed = Object.keys(now).some((form) => now[form] !== (words[form] ?? ''))
    const wrong = fault(line, now)
    if (changed) drafts.set(key(line), now)
    else drafts.delete(key(line))
    badge($('[data-badge]', node), wrong && wrong.kind !== 'long' && wrong.kind !== 'none' ? wrong : changed ? { kind: 'draft', badge: 'Not saved' } : old ? { kind: 'old', badge: 'Out of date' } : wrong)

    for (const field of $('[data-fields]', node).children) {
      const input = $('textarea', field)
      const { form } = input.dataset
      const mine = wrong?.form === form && wrong
      const error = $('[data-error]', field)
      input.toggleAttribute('aria-invalid', Boolean(mine))
      if (mine) input.setAttribute('aria-invalid', 'true')
      $('[data-error-words]', error).textContent = mine ? (mine.kind === 'left'
        ? `${list.format(mine.places)} ${mine.places.length === 1 ? 'is' : 'are'} missing. Click where it belongs, then put it in.`
        : `Nothing fills in ${list.format(mine.places)}. A reader would see it as it is.`) : ''
      const put = $('[data-put]', error)
      put.hidden = mine?.kind !== 'left'
      if (mine?.kind === 'left') {
        put.value = mine.places[0]
        $('[data-put-words]', put).textContent = `Put in ${mine.places[0]}`
      }
    }

    // A number that has gone from the English is the easiest thing to overlook.
    const left = old ? stale(line.was, line.en, now.other) : []
    const hint = $('[data-hint]', node)
    hint.hidden = !left.length && wrong?.kind !== 'long'
    hint.textContent = left.length ? `It still says ${list.format(left)}.` : wrong?.kind === 'long' ? `${wrong.extra} px too long for its button, so the end is cut.` : ''

    example(node)
    $('[data-still]', node).hidden = !old || changed
    $('[data-back]', node).hidden = !changed
    $('[data-save]', node).disabled = !changed
  }

  function counts() {
    const rows = $('[data-tabs]')
    for (const each of page.languages) {
      const tab = rows.querySelector(`[data-value="${each.id}"]`)
      const count = toDo(each).length
      const ring = $('[data-ring]', tab)
      ring.setAttribute('aria-valuenow', String(page.lines.length - count))
      ring.setAttribute('aria-valuemax', String(page.lines.length))
      $('[data-left]', tab).textContent = count ? `${count} to do` : 'Done'
    }
    $('[data-to-do]').textContent = String(toDo().length)
    $('[data-all]').textContent = String(page.lines.length)
  }

  /** The lines that are listed. One that is finished stays until the reader turns to something else. */
  let listed = []
  function gather() {
    before.clear()
    listed = all ? page.lines : toDo()
    const free = listed.filter((line) => task(line) && task(line).kind !== 'busy')
    if (!listed.some(({ id }) => id === open)) open = (free[0] ?? listed[0])?.id
  }

  function render() {
    counts()
    $('[data-new-language]').hidden = !language.added || !toDo().length
    $('[data-new-language]').textContent = `${language.english} was added today. Nobody can choose it until all ${lines(page.lines.length)} are written.`
    $('[data-nothing]').hidden = listed.length > 0
    $('[data-pane]').setAttribute('aria-label', language.english)
    $('[data-list]').replaceChildren(...listed.map((line) => (line.id === open ? editor(line) : rest(line))))
    const node = $('[data-list] form')?.closest('[data-line]')
    if (node) check(node)
  }

  /** Go to a line. On a touch screen the keyboard would cover it, so there the English is what is reached. */
  function go(id) {
    open = id
    render()
    const node = $(`[data-line="${id}"]`)
    const field = $('textarea', node)
    const target = field && !matchMedia('(pointer: coarse)').matches ? field : $('[data-source]', node)
    target.focus({ preventScroll: true })
    if (target === field) field.setSelectionRange(field.value.length, field.value.length)
    node.scrollIntoView({ block: 'nearest' })
  }

  /** Save the open line, with new words or as it is, and go on to the next one that has something to do. */
  function keep(line, words, said) {
    before.set(key(line), { ...stored(line), said })
    saved.get(language.id).set(line.id, { ...stored(line), words, old: false })
    drafts.delete(key(line))
    const from = listed.indexOf(line)
    const next = [...listed.slice(from + 1), ...listed.slice(0, from)].find((each) => task(each) && task(each).kind !== 'busy')
    const left = toDo()
    const rest = left.length ? `${lines(left.length)} left in ${language.english}` : `${language.english} is done`
    if (next) {
      go(next.id)
      say(`${said}. ${rest}. Next: ${english(next, 'other')}`)
    } else {
      open = undefined
      render()
      $(`[data-line="${line.id}"] [data-undo]`).focus()
      say(`${said}. ${rest}.`)
    }
  }

  $('h2').textContent = page.title
  $('[data-count]').textContent = `${lines(page.lines.length)}, written in English. What you save goes out with the next deployment.`
  $('[data-tabs]').replaceChildren(...page.languages.map((each) => {
    const tab = copy('tab')
    tab.dataset.value = each.id
    tab.setAttribute('aria-selected', String(each === language))
    $('[data-name]', tab).textContent = each.name
    $('[data-name]', tab).lang = each.id
    $('[data-ring]', tab).setAttribute('aria-label', `${each.english}, lines without anything to do`)
    return tab
  }))
  gather()
  render()
  const untab = tabs($('[data-tabs]'))

  root.addEventListener('change', ({ target, detail }) => {
    if (target.matches('[data-tabs]')) {
      language = page.languages.find(({ id }) => id === detail.value)
      gather()
      render()
    }
    if (target.name === `${root.id}-show`) {
      all = target.value === 'all'
      gather()
      render()
    }
  }, { signal })

  root.addEventListener('input', ({ target }) => {
    if (target.matches('textarea')) check(target.closest('[data-line]'))
  }, { signal })
  root.addEventListener('focusin', ({ target }) => {
    if (target.matches('textarea')) example(target.closest('[data-line]'))
  }, { signal })

  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey) || !event.target.matches('textarea')) return
    event.preventDefault()
    const node = event.target.closest('[data-line]')
    const button = $('[data-save]:not(:disabled), [data-still]:not([hidden])', node)
    button?.click()
  }, { signal })

  root.addEventListener('submit', (event) => {
    event.preventDefault()
    const node = event.target.closest('[data-line]')
    const line = lineOf(node.dataset.line)
    const words = typed(node)
    const wrong = fault(line, words)
    if (wrong && wrong.kind !== 'long') {
      const input = [...node.querySelectorAll('textarea')].find((input) => (wrong.form ? input.dataset.form === wrong.form : !input.value.trim()))
      if (wrong.kind === 'none') {
        input.setAttribute('aria-invalid', 'true')
        $('[data-error-words]', input.closest('.field')).textContent = formsOf(line).length > 1 ? 'Write this form too.' : 'Write the line first.'
      }
      return input.focus()
    }
    keep(line, words, 'Saved')
  }, { signal })

  root.addEventListener('click', ({ target }) => {
    const button = target.closest('button')
    const node = button?.closest('[data-line]')
    if (button?.matches('[data-show-all]')) {
      all = true
      gather()
      render()
      for (const input of root.querySelectorAll(`[name="${root.id}-show"]`)) input.checked = input.value === 'all'
      $(`[name="${root.id}-show"]:checked`).focus()
    }
    if (!node) return
    const line = lineOf(node.dataset.line)
    if (button.matches('[data-open]')) go(line.id)
    if (button.matches('[data-still]')) keep(line, stored(line).words, 'Still right')
    if (button.matches('[data-undo]')) {
      const { said, ...was } = before.get(key(line))
      saved.get(language.id).set(line.id, was)
      before.delete(key(line))
      go(line.id)
      say(`Undone. ${lines(toDo().length)} left in ${language.english}.`)
    }
    if (button.matches('[data-back]')) {
      drafts.delete(key(line))
      go(line.id)
    }
    if (button.matches('[data-put]')) {
      const input = $('textarea', button.closest('.field'))
      input.setRangeText(button.value, input.selectionStart, input.selectionEnd, 'end')
      input.focus()
      check(node)
    }
  }, { signal })

  return () => {
    controller.abort()
    untab()
    root.innerHTML = arrived
  }
}
