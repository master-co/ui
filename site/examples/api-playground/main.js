import { copy } from '@master/ui/behaviors/copy.js'
import { tabs } from '@master/ui/behaviors/tabs.js'
import { answers } from './answers.js'
import { languages } from './request.js'

const NAMES = { 201: 'Created', 401: 'Unauthorized', 422: 'Unprocessable Content', 429: 'Too Many Requests' }
const count = (n) => `${n} ${n === 1 ? 'second' : 'seconds'}`

/**
 * API playground: the fields of a request, the same request as code, and what comes back.
 *
 * Every change writes the code again from the values of the form, in all three languages, and marks the lines of the
 * field it was made in. An answer is said in a sentence over its JSON. An answer that names a field marks that field,
 * and where the page knows the way out it has a button for it.
 *
 * `send` receives `{ key, live, project, branch, target, note, clear_cache, idempotency_key }` and resolves with
 * `{ status, ms, headers, body }`, whatever the status. It rejects when nothing came back; the next request then
 * carries the same `idempotency_key`, so that one deployment is made and not two. `testKey` is the reader's own key.
 * Returns the function that stops the example and puts the page back as it arrived.
 */
export function mount(root, { send = answers(), testKey = 'atl_test_9f2c7d10ab' } = {}) {
  const arrived = root.innerHTML
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-play-${name}]`)
  const form = find('form')
  const { key, project, branch, note, clear_cache: cache } = form.elements
  const button = find('send')
  const icon = button.firstElementChild
  const spinner = Object.assign(document.createElement('span'), { className: 'spinner spinner-inline', ariaHidden: 'true' })
  const fields = Object.fromEntries([...form.querySelectorAll('[data-field]')].map((field) => [field.dataset.field, field]))
  const hints = { test: find('key-hint').textContent, live: 'Not on this page: the code reads it from ATLAS_TOKEN. Send goes out as you.' }

  /** The field whose lines are marked: the one in use, or the last that was. */
  let current = 'branch'
  /** The test key as it was typed, while the live one is chosen. */
  let typed = key.value
  /** Whether what is on show answers the request as it stands. */
  let fresh = false
  let once
  let timer
  let fix

  const live = () => form.elements.mode.value === 'live'
  const values = () => ({ key: key.value, live: live(), project: project.value, branch: branch.value.trim(), target: form.elements.target.value, note: note.value.trim(), clear_cache: cache.checked })
  const say = (words) => { find('announce').textContent = words }
  const line = (text, marked, field) => {
    const element = document.createElement('span')
    element.className = `code-line${marked ? ' code-line-highlight' : ''}`
    if (field) element.dataset.line = field
    element.append(...text)
    return element
  }
  const value = (text) => Object.assign(document.createElement('span'), { className: 'fg-text-strong', textContent: text })
  /** A line of JSON: its value in full ink, and what does not fit goes on under its own indent. */
  const readable = (text) => {
    const [, name, said, end] = /^(\s*"[^"]+": )([^{]+?)(,?)$/.exec(text) ?? [null, text, '', '']
    const element = line([name, ...said ? [value(said)] : [], end], /^\s*"field":/.test(text))
    element.className += ' (padding-inline-start:calc(1rem_+_var(--indent,0)*1ch)) (text-indent:calc(var(--indent,0)*-1ch))'
    element.style.setProperty('--indent', text.search(/\S/) + 2)
    return element
  }
  const broken = (lines) => lines.flatMap((each, i) => i ? ['\n', each] : [each])

  function drawCode() {
    for (const [name, write] of Object.entries(languages)) {
      root.querySelector(`[data-play-code="${name}"]`).replaceChildren(...broken(write(values()).map(([field, ...pieces]) => line(
        pieces.map((piece) => Array.isArray(piece) ? value(piece[0]) : piece),
        field === current,
        field
      ))))
    }
  }

  /** What pressing Send would do, said before it is pressed. */
  function drawMeaning() {
    const { target } = values()
    find('target-hint').textContent = target === 'production' ? `At ${project.value}.atlas.dev, for everybody.` : 'At an address of its own.'
    find('means').textContent = !live()
      ? 'With your test key, nothing is built.'
      : target === 'production' ? 'This is real, and everybody would see it. Atlas asks you first.' : 'This is real. It builds, and uses build minutes.'
  }

  /** A field with something wrong says so itself, and its lines in the code are the marked ones. */
  function wrong(name, words) {
    const control = form.elements[name]
    fields[name].querySelector('[data-play-error]').textContent = words
    if (!words) return control.removeAttribute('aria-invalid')
    control.setAttribute('aria-invalid', 'true')
    current = name
    drawCode()
  }

  function offer(words, act) {
    fix = act
    find('fix-room').hidden = !words
    find('fix').textContent = words
  }

  function drawAnswer(answer, took) {
    const status = find('status')
    status.textContent = answer.status ? `${answer.status} ${NAMES[answer.status] ?? ''}`.trim() : 'No answer'
    status.className = `badge badge-sm ${answer.status === 201 ? 'badge-success' : answer.status === 429 ? 'badge-warning' : 'badge-danger'}`
    find('took').textContent = took
    find('headers').replaceChildren(...broken(Object.entries(answer.headers).map(([name, said]) => line([`${name}: `, value(said)]))))
    find('headers-toggle').hidden = !answer.status
    if (!answer.status) unfold(false)
    find('body').replaceChildren(...broken(answer.status ? JSON.stringify(answer.body, null, 2).split('\n').map(readable) : [line([answer.body])]))
  }

  /** The sentence over the answer, and once for a screen reader with the status in front of it. */
  function drawWords(words, status = '') {
    find('words').textContent = words
    say(`${status && `${status}. `}${words}`)
  }

  function unfold(open) {
    find('headers').hidden = !open
    find('headers-toggle').setAttribute('aria-expanded', open)
    find('headers-toggle').querySelector('svg').style.rotate = open ? 'x 180deg' : ''
  }

  /** The key has to rest. The seconds are counted in the sentence, and said aloud only at the start and the end. */
  function rest(seconds, words) {
    const until = Date.now() + seconds * 1000
    const left = () => Math.max(0, Math.ceil((until - Date.now()) / 1000))
    button.setAttribute('aria-disabled', 'true')
    timer = setInterval(() => {
      if (left()) {
        find('words').textContent = `${words} You can send again in ${count(left())}.`
        return
      }
      wake()
      drawWords('You can send again.')
    }, 250)
  }

  function wake() {
    clearInterval(timer)
    timer = undefined
    button.removeAttribute('aria-disabled')
  }

  const repair = (name, value) => () => {
    form.elements[name].value = value
    if (name === 'key') typed = value
    current = name
    changed(name)
    button.focus()
  }

  async function go() {
    if (button.ariaBusy === 'true') return
    const request = values()
    // One that got no answer is sent again under the key it had, so the server knows it for the same.
    once ??= crypto.randomUUID()
    const began = performance.now()
    button.setAttribute('aria-busy', 'true')
    icon.replaceWith(spinner)
    let answer
    try {
      answer = await send({ ...request, idempotency_key: once })
      once = undefined
    } catch {
      answer = { status: 0, headers: {}, body: 'Nothing came back.' }
    }
    if (signal.aborted) return
    spinner.replaceWith(icon)
    button.removeAttribute('aria-busy')

    const { status, body } = answer
    const name = `${status} ${NAMES[status] ?? ''}`.trim()
    drawAnswer(answer, status ? `${answer.ms} ms` : `${Math.max(1, Math.round((performance.now() - began) / 1000))} s`)
    offer('')
    fresh = true
    if (!status) {
      drawWords('It may have arrived all the same. Send it again: it carries the same Idempotency-Key, so Atlas builds it once.', 'No answer')
      offer('Send again', () => {
        button.focus()
        go()
      })
    } else if (status === 401) {
      wrong('key', body.error.message)
      drawWords(body.error.message, name)
      offer('Put my test key back', repair('key', testKey))
    } else if (status === 422) {
      wrong(body.error.field, body.error.message)
      drawWords(body.error.message, name)
      offer(`Use ${body.error.closest}`, repair(body.error.field, body.error.closest))
    } else if (status === 429) {
      const seconds = Number(answer.headers['retry-after'])
      drawWords(`${body.error.message} You can send again in ${count(seconds)}.`, name)
      rest(seconds, body.error.message)
    } else if (request.live) {
      drawWords(`Atlas is building ${request.branch}. In about a minute it is at ${new URL(body.url).host}.`, name)
    } else {
      drawWords(`Atlas would build ${request.branch} and put it at ${new URL(body.url).host}. This was a test, so it did not.`, name)
    }
  }

  /** The values are other ones now: the code says so at once, and the answer admits that it is to the request before. */
  function changed(name) {
    drawCode()
    drawMeaning()
    if (fields[name]?.querySelector('[data-play-error]')) wrong(name, '')
    if (name === 'project') wrong('branch', '')
    once = undefined
    if (!fresh || timer) return
    fresh = false
    offer('')
    for (const each of find('body').querySelectorAll('.fg-text-strong')) each.classList.remove('fg-text-strong')
    drawWords('You have changed the request since. Send it for a new answer.')
  }

  form.addEventListener('input', ({ target }) => {
    const { field } = target.closest('[data-field]').dataset
    if (target.name === 'mode') {
      if (live()) typed = key.value
      key.value = live() ? '$ATLAS_TOKEN' : typed
      key.readOnly = live()
      find('key-hint').textContent = hints[form.elements.mode.value]
    }
    current = field
    changed(field)
  }, { signal })

  form.addEventListener('focusin', ({ target }) => {
    const { field } = target.closest('[data-field]').dataset
    if (field === current) return
    current = field
    drawCode()
  }, { signal })

  // The browser finds what is missing; the words stand in the field, where they stay until it is put right.
  form.addEventListener('invalid', (event) => {
    event.preventDefault()
    const { target } = event
    wrong(target.name, target.name === 'branch' ? 'Which branch? The request needs one.' : 'A test key is atl_test_ and ten characters. Keep a live one off this page.')
    if (target === form.querySelector(':invalid')) target.focus()
  }, { signal, capture: true })

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    if (button.ariaDisabled === 'true') return
    const { target } = values()
    if (!live() || target !== 'production') return void go()
    find('real-branch').textContent = branch.value.trim()
    find('real-host').textContent = `${project.value}.atlas.dev`
    find('real').returnValue = ''
    find('real').showModal()
  }, { signal })

  find('real').addEventListener('close', () => { if (find('real').returnValue === 'send') go() }, { signal })
  find('fix').addEventListener('click', () => fix?.(), { signal })
  find('headers-toggle').addEventListener('click', () => unfold(find('headers').hidden), { signal })
  const detach = [tabs(find('languages')), ...[...root.querySelectorAll('.copy')].map((each) => copy(each))]

  return () => {
    controller.abort()
    clearInterval(timer)
    for (const stop of detach) stop()
    root.innerHTML = arrived
  }
}
