import { copy } from '@master/ui/behaviors/copy.js'
import { gaps, list, parse, read, upper, variables } from './data.js'

/** How long a value stays in the open, in milliseconds. */
const OPEN = 30000

/**
 * Environment variables: the values of one environment at a time, all of them hidden until one is asked for.
 *
 * What is shown is what the environment reads: its own value, or the shared one. One value is in the open at a time,
 * for half a minute; showing another, or opening another environment, hides it sooner. A pasted .env is read as it is
 * typed, so the dialog says what it adds and what it changes before anything is saved, and each change can be undone
 * from the line it leaves behind.
 *
 * The values live in this module because it has no server. An application keeps them there and sends one when it is
 * asked for. Nothing here writes a hidden value into the page: not on its copy button, and not into the field that
 * replaces it.
 *
 * Returns the function that stops it and puts the variables back as they arrived.
 */
export function mount(root) {
  const $ = (selector) => root.querySelector(selector)
  const controller = new AbortController()
  const { signal } = controller
  const body = $('[data-rows]')
  const model = body.firstElementChild.cloneNode(true)
  const mask = model.querySelector('[data-value]').cloneNode(true)
  const arrived = body.innerHTML
  const paste = $('#variables-paste-form')
  const edit = $('#variables-edit-form')
  let all = structuredClone(variables)
  let environment = 'production'
  let shown = ''
  let editing
  let before
  let detach = []
  let timer

  const say = (message) => { $('[data-status]').textContent = message }
  const find = (name) => all.find((variable) => variable.name === name)

  const line = (name) => body.querySelector(`[data-variable="${name}"]`)

  /** The value that is in the open goes back under its dots where it stands, so the focus stays where it is. */
  function hide() {
    clearTimeout(timer)
    const open = shown && line(shown)
    shown = ''
    if (!open) return
    open.querySelector('[data-value]').replaceChildren(...mask.cloneNode(true).childNodes)
    open.querySelector('[data-show]').setAttribute('aria-pressed', 'false')
  }

  function show(name) {
    hide()
    shown = name
    line(name).querySelector('[data-value]').textContent = read(find(name), environment).value
    line(name).querySelector('[data-show]').setAttribute('aria-pressed', 'true')
    timer = setTimeout(() => {
      hide()
      say(`${name} is hidden again.`)
    }, OPEN)
  }

  function draw() {
    clearTimeout(timer)
    shown = ''
    detach.forEach((stop) => stop())
    detach = []
    body.replaceChildren(...all.map((variable) => {
      const { name } = variable
      const { value, missing, note, open, overrides } = read(variable, environment)
      const empty = value === ''
      const row = model.cloneNode(true)
      row.dataset.variable = name
      row.querySelector('[data-name]').textContent = name
      const from = row.querySelector('[data-note]')
      from.textContent = note
      from.classList.toggle('fg-text-body', Boolean(overrides))
      from.classList.toggle('fg-text-muted', !overrides)
      row.querySelector('[data-set]').hidden = Boolean(missing)
      row.querySelector('[data-unset]').hidden = !missing
      const cell = row.querySelector('[data-value]')
      if (missing) {
        cell.className = 'badge badge-dot badge-warning'
        cell.textContent = 'Missing'
      } else if (empty) {
        cell.className = 'text-xs fg-text-muted'
        cell.textContent = 'Empty'
      } else if (open) cell.textContent = value
      else cell.replaceChildren(...mask.cloneNode(true).childNodes)
      row.querySelector('[data-show-room]').hidden = Boolean(open || empty)
      const show = row.querySelector('[data-show]')
      show.setAttribute('aria-pressed', 'false')
      show.setAttribute('aria-label', `Show ${name}`)
      const clip = row.querySelector('[data-copy]')
      clip.setAttribute('aria-label', `Copy ${name}`)
      clip.hidden = empty
      detach.push(copy(clip))
      row.querySelector('[data-set] [data-edit]').setAttribute('aria-label', `Edit ${name}`)
      row.querySelector('[data-unset] [data-edit]').setAttribute('aria-label', `Add a value for ${name}`)
      return row
    }))
    $('[data-gaps]').textContent = gaps(all)
  }

  /** The control a press came from is written anew with its row: focus goes to the one that took its place. */
  const focus = (name, control) => [...line(name).querySelectorAll(control)].find((button) => button.checkVisibility())?.focus()

  /** A closed dialog holds no value. It is emptied once it has faded, so nobody sees its words change on the way out. */
  async function clear(form) {
    const dialog = form.closest('dialog')
    await Promise.allSettled(dialog.getAnimations().map((animation) => animation.finished))
    if (!dialog.open) form.reset()
  }

  function keep(change, words) {
    before = structuredClone(all)
    change()
    all.sort((a, b) => a.name < b.name ? -1 : 1)
    draw()
    $('[data-changed-words]').textContent = words
    $('[data-changed]').hidden = false
    say(words)
  }

  $('[data-environments]').addEventListener('change', (event) => {
    environment = event.target.value
    $('[data-changed]').hidden = true
    draw()
    const missing = all.filter((variable) => read(variable, environment).missing).length
    say(`${upper(environment)}, ${all.length - missing} variables${missing ? ` and ${missing} missing` : ''}.`)
  }, { signal })

  // A value is on its copy button only while the press lasts: put there before the behavior reads it, gone after.
  body.addEventListener('click', (event) => {
    const clip = event.target.closest('[data-copy]')
    if (clip) clip.value = read(find(clip.closest('[data-variable]').dataset.variable), environment).value
  }, { signal, capture: true })

  body.addEventListener('click', (event) => {
    const button = event.target.closest('button')
    if (!button) return
    const { variable: name } = button.closest('[data-variable]').dataset
    if (button.matches('[data-copy]')) button.removeAttribute('value')
    else if (button.matches('[data-show]')) {
      if (shown === name) hide()
      else show(name)
    } else if (button.matches('[data-edit]')) {
      editing = name
      const { value = '', own, open } = read(find(name), environment)
      // Opening the field is not asking to see the value: it holds one only if the row already shows it.
      const seen = open || shown === name
      $('#variables-edit-title').textContent = name
      $('#variables-edit-description').textContent = own || !value ? `${value && !seen ? 'Its new value' : 'Its value'} in ${environment}, from the next deployment.` : `The shared value stays as it is. What you save here is for ${environment} only.`
      $('[data-remove-room]').hidden = !own
      $('[data-remove]').textContent = find(name).shared === undefined ? 'Remove' : 'Use the shared value'
      $('[data-remove]').classList.toggle('btn-danger', find(name).shared === undefined)
      edit.elements.value.value = seen ? value : ''
      $('#variables-edit').showModal()
      edit.elements.value.select()
    }
  }, { signal })

  // A value may have several lines, as a private key does, so the field is a textarea; Enter still saves.
  edit.elements.value.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return
    event.preventDefault()
    edit.requestSubmit()
  }, { signal })

  edit.addEventListener('submit', () => {
    const { value } = edit.elements.value
    if (value === read(find(editing), environment).value) return
    keep(() => { find(editing)[environment] = value }, `${editing} is saved for ${environment}. The next deployment has it.`)
  }, { signal })

  $('[data-remove]').addEventListener('click', () => {
    const shared = find(editing).shared !== undefined
    $('#variables-edit').close()
    keep(() => {
      delete find(editing)[environment]
      if (Object.keys(find(editing)).length === 1) all = all.filter((variable) => variable.name !== editing)
    }, shared ? `${upper(environment)} uses the shared ${editing} again.` : `${editing} is removed from ${environment}.`)
  }, { signal })
  $('#variables-edit').addEventListener('close', () => {
    clear(edit)
    if (find(editing)) focus(editing, '[data-edit]')
    else $('[data-undo]').focus()
  }, { signal })

  $('[data-undo]').addEventListener('click', () => {
    all = before
    draw()
    $('[data-changed]').hidden = true
    $('[data-environments] input:checked').focus()
    say('The change is undone.')
  }, { signal })

  /** What the pasted lines would do, said under them while they are written: only what is not so already is saved. */
  function weigh() {
    const { found, wrong, twice } = parse(paste.elements.text.value)
    const where = paste.elements.where.value
    const there = (name) => find(name) && (where === 'shared' ? find(name).shared : read(find(name), where).value)
    const names = [...found.keys()].filter((name) => there(name) !== found.get(name))
    const changed = names.filter((name) => there(name) !== undefined)
    const parts = [
      names.length > changed.length && `${names.length - changed.length} new`,
      changed.length && `${changed.length === 1 ? changed[0] : changed.length} changed`,
      found.size > names.length && `${found.size - names.length} already there`,
    ].filter(Boolean)
    const last = twice.length ? ` ${list(twice)} ${twice.length === 1 ? 'is' : 'are'} written twice, and the last one counts.` : ''
    $('[data-found]').textContent = found.size ? `${found.size} found: ${parts.join(', ')}.${last}` : 'Comments, quotes and values of several lines are understood.'
    $('[data-paste-save]').textContent = names.length ? `Save ${names.length} ${names.length === 1 ? 'variable' : 'variables'}` : 'Save variables'
    return { found, names, wrong, where }
  }
  paste.addEventListener('input', () => {
    paste.elements.text.removeAttribute('aria-invalid')
    weigh()
  }, { signal })
  $('#variables-paste').addEventListener('beforetoggle', (event) => {
    if (event.newState !== 'open') return
    paste.reset()
    paste.elements.where.value = environment
    paste.elements.text.removeAttribute('aria-invalid')
    weigh()
  }, { signal })

  $('#variables-paste').addEventListener('close', () => clear(paste), { signal })

  paste.addEventListener('submit', (event) => {
    const { found, names, wrong, where } = weigh()
    if (!names.length || wrong.length) {
      event.preventDefault()
      const [at, why] = wrong[0] ?? []
      $('[data-wrong]').textContent = at ? `Line ${at} ${why}.` : found.size ? 'All of these values are already there.' : 'Write at least one variable, such as NAME=value.'
      paste.elements.text.setAttribute('aria-invalid', 'true')
      paste.elements.text.focus()
      return
    }
    keep(() => {
      for (const name of names) {
        if (!find(name)) all.push({ name })
        find(name)[where] = found.get(name)
      }
    }, `${names.length === 1 ? `${names[0]} is` : `${names.length} variables are`} saved for ${where === 'shared' ? 'every environment' : where}. The next deployment has ${names.length === 1 ? 'it' : 'them'}.`)
  }, { signal })

  draw()
  return () => {
    controller.abort()
    clearTimeout(timer)
    detach.forEach((stop) => stop())
    root.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close())
    body.innerHTML = arrived
    $('[data-environments] [value="production"]').checked = true
    $('[data-gaps]').textContent = gaps(variables)
    $('[data-changed]').hidden = true
    paste.reset()
    say('')
  }
}
