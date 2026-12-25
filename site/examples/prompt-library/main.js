/**
 * A library of prompts with blanks. Choosing one asks for its blanks in a form, and the text under the form fills
 * as they are typed; using it puts the finished text where a message is written, still open to change. Search looks
 * at the title, what the prompt is for and its text. The prompts, who may change them and the chat are your
 * application's. Returns the function that stops it.
 */
import { copy } from '@master/ui/behaviors/copy.js'
import { prompts } from './prompts.js'

export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const one = (name) => root.querySelector(`[data-${name}]`)
  const view = (name) => root.querySelector(`[data-view="${name}"]`)
  const search = root.querySelector('input[type="search"]')
  const rows = [...root.querySelectorAll('[data-prompt]')]
  const form = one('form')
  const blanks = one('blanks')
  const composer = one('composer')
  const message = composer.querySelector('textarea')
  const stop = copy(one('copy'))
  /** What was typed into each prompt, so looking at another one loses nothing. */
  const typed = new Map()
  let current = prompts[0]

  const make = (tag, attributes = {}, ...children) => {
    const element = document.createElement(tag)
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value)
    element.append(...children)
    return element
  }

  const control = ({ name, hint, long, options }) => {
    if (options) return make('select', { class: 'select', name }, ...options.map(option => make('option', { class: 'select-option' }, option)))
    if (long) return make('textarea', { class: 'input input-auto', name, rows: 2, style: '--input-rows: 2', placeholder: hint, required: '' })
    return make('input', { class: 'input', name, placeholder: hint, autocomplete: 'off', required: '' })
  }

  const list = new Intl.ListFormat('en')
  /** The controls of the blanks that are still open. */
  const missing = () => current.blanks.map(({ name }) => form.elements.namedItem(name)).filter(each => !each.value.trim())
  const value = (name) => form.elements.namedItem(name).value.trim()
  const label = (name) => current.blanks.find(blank => blank.name === name).label
  /** The text in pieces: every second one is the name of a blank. */
  const pieces = () => current.text.split(/\[([^\]]+)\]/)

  function write() {
    one('text').replaceChildren(...pieces().map((piece, index) => {
      if (index % 2 === 0) return piece
      return value(piece) ? make('mark', { class: 'mark' }, value(piece)) : make('span', { class: 'badge badge-outline' }, label(piece))
    }))
    // Copied with a blank still open, the text keeps the brackets, so the next reader sees what is missing.
    one('copy').value = pieces().map((piece, index) => index % 2 ? value(piece) || `[${label(piece)}]` : piece).join('')
    const left = missing().length
    say(left ? `${left} ${left === 1 ? 'blank is' : 'blanks are'} still open` : 'Every blank is filled')
  }

  /** Said again only when it changed, so that typing on in one field is not announced letter by letter. */
  function say(words) {
    if (one('left').textContent !== words) one('left').textContent = words
  }

  function open(id) {
    typed.set(current.id, Object.fromEntries(new FormData(form)))
    current = prompts.find(prompt => prompt.id === id)
    one('title').textContent = current.title
    one('by').textContent = `${current.by[0]} · used ${current.used} times`
    one('face').src = `/demo/people/${current.by[1]}.webp`
    blanks.replaceChildren(...current.blanks.map(blank =>
      make('label', { class: `field ${blank.long ? 'w-full' : '(flex:1_1_7rem)'}` }, blank.label, control(blank))))
    for (const [name, words] of Object.entries(typed.get(id) ?? {})) form.elements.namedItem(name).value = words
    view('use').hidden = true
    view('fill').hidden = false
    mark()
    write()
  }

  /** The row of the open prompt is marked while the prompt stands beside the list, and not where it takes its place. */
  function mark() {
    const beside = one('list').checkVisibility() && one('pane').checkVisibility()
    for (const row of rows) {
      if (beside && row.dataset.prompt === current.id) row.setAttribute('aria-current', 'true')
      else row.removeAttribute('aria-current')
    }
  }

  function find() {
    const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const kind = root.querySelector('[name="prompt-library-kind"]:checked').value
    let count = 0
    for (const row of rows) {
      const prompt = prompts.find(({ id }) => id === row.dataset.prompt)
      const all = [prompt.title, prompt.about, prompt.text].join(' ').toLowerCase()
      const fits = (kind === 'all' || kind === prompt.kind) && words.every(word => all.includes(word))
      row.parentElement.hidden = !fits
      if (fits) count += 1
    }
    one('found').textContent = !words.length && kind === 'all' ? '' : count ? `${count} of ${rows.length} prompts` : 'No prompt says that. Try another word or another kind.'
  }

  search.addEventListener('input', find, { signal })
  root.addEventListener('change', (event) => { if (event.target.name === 'prompt-library-kind') find() }, { signal })
  form.addEventListener('input', write, { signal })

  root.addEventListener('click', (event) => {
    const row = event.target.closest('[data-prompt]')
    if (!row) return
    open(row.dataset.prompt)
    root.toggleAttribute('data-open', true)
    // Side by side the focus stays in the list, to look at the next one. Alone, the prompt takes it.
    if (!row.checkVisibility()) one('title').focus()
  }, { signal })

  one('back').addEventListener('click', () => {
    root.toggleAttribute('data-open', false)
    rows.find(row => row.dataset.prompt === current.id).focus()
  }, { signal })

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    // The first blank that is still open takes the focus, all of them are marked, and the line says which they are.
    const empty = missing()
    if (empty.length) {
      for (const each of empty) {
        each.setAttribute('aria-invalid', 'true')
        each.setAttribute('aria-describedby', 'prompt-library-left')
      }
      say(`Still to fill: ${list.format(empty.map(each => label(each.name)))}`)
      return empty[0].focus()
    }
    message.value = one('copy').value
    composer.hidden = false
    one('messages').replaceChildren()
    view('fill').hidden = true
    view('use').hidden = false
    message.focus()
    message.setSelectionRange(message.value.length, message.value.length)
  }, { signal })
  form.addEventListener('input', (event) => { 
    if (!event.target.value.trim()) return
    event.target.removeAttribute('aria-invalid')
    event.target.removeAttribute('aria-describedby')
  }, { signal })

  one('return').addEventListener('click', () => {
    view('use').hidden = true
    view('fill').hidden = false
    form.querySelector('.btn-primary').focus()
  }, { signal })

  composer.addEventListener('submit', (event) => {
    event.preventDefault()
    const words = message.value.trim()
    if (!words) return message.focus()
    one('messages').append(make('li', { class: 'message message-sent' }, make('div', { class: 'message-bubble (white-space:pre-wrap)' }, words)))
    message.value = ''
    message.focus()
  }, { signal })

  const sizes = new ResizeObserver(mark)
  sizes.observe(root)
  write()
  return () => {
    controller.abort()
    sizes.disconnect()
    stop()
  }
}
