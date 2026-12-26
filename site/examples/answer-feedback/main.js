import { copy } from '@master/ui/behaviors/copy.js'

const list = new Intl.ListFormat('en', { type: 'unit' })
const later = (value) => new Promise((resolve) => setTimeout(resolve, 700, value))

/** The assistant, whom this page only imagines: it reads the page about the trial again and is shorter when asked. */
const write = ({ reasons }) => later(reasons.includes('long')
  ? ['Listen live stays online on Hobby. Program guide and Archive are paused on Monday 4\u00a0January and kept until Sunday 4\u00a0April.']
  : ['On Monday 4\u00a0January Wren Radio moves to Hobby, which has room for one project. Listen live stays online. Program guide and Archive are paused.',
    'Paused projects are kept for 90 days, until Sunday 4\u00a0April. Add a card before then and both come back as they were.'])

/**
 * What a reader thinks of an answer: a thumb that counts at once, and a report that is sent only with its button.
 *
 * The words for a reader are in the markup: what each reason makes of the next try (`data-again`), what goes with a
 * report (`data-says` before it is sent, `data-sent` after) and who was asked (`data-asked`).
 *
 * `save` receives everything that is kept about one answer, `{ answer, thumb, report }`, each time it changes. The
 * thumb is `good`, `bad` or null, and the report null or `{ reasons, words, scope }`, so taking back is saving less.
 * `again` receives `{ reasons, words }` and answers the paragraphs of the next answer. `ask` receives the number of
 * the answer and whether a person is asked about it. When one of them throws, the page says so and is as it was.
 * Returns the function that stops the example and puts everything back.
 */
export function mount(root, { save = later, again = write, ask = later } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name, from = root) => from.querySelector(`[data-feedback-${name}]`)
  const form = find('form')
  const { reason, words, scope } = form.elements
  const thumbs = [...root.querySelectorAll('[data-feedback-thumb]')]
  const text = find('text')
  const initial = { why: find('why').textContent, help: find('help').textContent, promise: find('promise').textContent, ask: find('ask').textContent, status: find('status').textContent }

  /* ── The answers: each version keeps its own thumb, its own report and what was being written ─────────────── */

  const read = () => ({ reasons: [...reason].filter(({ checked }) => checked).map(({ value }) => value), words: words.value, scope: [...scope ?? []].find(({ checked }) => checked)?.value })
  const version = (nodes, given = {}) => ({ nodes, thumb: null, open: true, sent: null, draft: { reasons: [], words: '', scope: scope?.[0].value }, asked: false, status: '', ...given })
  /** The first answer is read from the markup, where a thumb that was pressed on an earlier visit is still pressed. */
  const first = version([...text.childNodes], {
    thumb: thumbs.find((thumb) => thumb.getAttribute('aria-pressed') === 'true')?.dataset.feedbackThumb ?? null,
    open: !find('panel').hidden, draft: read(), status: initial.status
  })
  let versions = [{ ...first }]
  let at = 0
  const now = () => versions[at]

  const labels = (names) => [...reason].filter(({ value }) => names.includes(value)).map((input) => input.parentElement.textContent.trim())
  const put = (name, value) => { if (find(name).textContent !== value) find(name).textContent = value }

  function draw() {
    if (text.ariaBusy) return
    const { nodes, thumb, open, sent, editing, draft, asked, status } = now()
    const writing = !sent || editing
    const ready = Boolean(draft.reasons.length || draft.words.trim())
    if (text.firstChild !== nodes[0]) text.replaceChildren(...nodes)
    for (const button of thumbs) button.setAttribute('aria-pressed', String(button.dataset.feedbackThumb === thumb))
    put('status', status)

    find('panel').hidden = thumb !== 'bad' || !open
    find('open').hidden = thumb !== 'bad' || open
    put('open', sent ? 'See what you sent' : 'Say what was wrong')
    put('why', writing ? initial.why : 'Sent')
    put('promise', writing ? initial.promise : find('promise').dataset.sent)
    form.hidden = !writing
    find('receipt').hidden = writing
    find('more').hidden = !ready
    put('send', editing ? 'Send the change' : 'Send')

    for (const input of reason) input.checked = draft.reasons.includes(input.value)
    if (words.value !== draft.words) words.value = draft.words
    for (const input of scope ?? []) input.checked = input.value === draft.scope
    find('urgent').hidden = !draft.reasons.includes('unsafe')

    // What goes is shown in the conversation itself: a line beside it, there while the report is written and after.
    const said = writing ? draft : sent
    const goes = thumb === 'bad' && open && (sent || ready) ? said.scope : undefined
    const chosen = [...scope ?? []].find(({ value }) => value === said.scope)
    for (const line of root.querySelectorAll('[data-feedback-goes]')) line.hidden = !goes || line.dataset.feedbackGoes === 'all' && goes !== 'all'
    if (chosen && writing) put('scope', chosen.dataset.says)
    const told = sent ? { reasons: list.format(labels(sent.reasons)), words: sent.words, scope: chosen?.dataset.sent } : {}
    for (const line of root.querySelectorAll('[data-feedback-line]')) {
      const value = told[line.dataset.feedbackLine] ?? ''
      line.hidden = Boolean(sent) && !value
      line.lastElementChild.textContent = value
    }

    const ticked = [...reason].filter(({ value }) => draft.reasons.includes(value))
    put('retry', ticked.length === 1 && !draft.words.trim() ? ticked[0].dataset.again : ready ? 'Try again with this in mind' : 'Try again')
    put('help', asked ? find('ask').dataset.asked : initial.help)
    put('ask', asked ? 'Undo' : initial.ask)

    find('pager').hidden = versions.length < 2
    put('place', versions.length < 2 ? '' : `${at + 1} of ${versions.length}`)
    for (const button of root.querySelectorAll('[data-feedback-step]')) button.ariaDisabled = versions[at + Number(button.dataset.feedbackStep)] ? null : 'true'
  }

  /* ── Telling the makers ─────────────────────────────────────────────────────────────────────────────────────── */

  let queue = Promise.resolve()

  /**
   * Shows a change at once and saves it. The saves stand in a line, so the last press is the one that is kept, and a
   * change that could not be saved is undone, unless another has been made since.
   */
  async function change(next, failed) {
    const it = now()
    const before = { ...it }
    const token = it.token = {}
    Object.assign(it, next)
    draw()
    const { thumb, sent } = it
    const answer = versions.indexOf(it) + 1
    const saved = queue.then(() => save({ answer, thumb, report: sent }))
    queue = saved.catch(() => {})
    try {
      await saved
      return !signal.aborted
    } catch {
      if (signal.aborted || it.token !== token) return false
      Object.assign(it, before, { status: failed })
      draw()
      return false
    }
  }

  function press(thumb) {
    const { thumb: was, sent } = now()
    const deleted = sent ? ' What you sent is deleted.' : ''
    const next = was === thumb ? null : thumb
    fail('')
    change({ thumb: next, sent: null, editing: false, open: true, status: next ? `Counted, thank you.${deleted}` : `Taken back.${deleted}` }, 'That did not go through, and nothing changed. Press it again.')
  }

  function fail(message) {
    find('failed').hidden = !message
    find('failed').firstElementChild.textContent = message
  }

  async function send() {
    const it = now()
    const button = find('send')
    if (button.ariaBusy) return
    const report = { ...it.draft, words: it.draft.words.trim() }
    const token = it.token = {}
    fail('')
    button.ariaBusy = 'true'
    const saved = queue.then(() => save({ answer: versions.indexOf(it) + 1, thumb: it.thumb, report }))
    queue = saved.catch(() => {})
    try {
      await saved
      // The thumb may have been taken back while the report was on its way, and then so was the report.
      if (signal.aborted || it.token !== token) return
      Object.assign(it, { sent: report, editing: false, status: 'Counted, thank you.' })
      draw()
      if (it === now()) find('why').focus()
    } catch {
      if (!signal.aborted) fail('That was not sent. What you wrote is still here, so you can press Send again.')
    } finally {
      button.ariaBusy = null
    }
  }

  /* ── The way on ─────────────────────────────────────────────────────────────────────────────────────────────── */

  let trying = false

  /** Another answer to the same question, with what is ticked and written in mind. The one before keeps its place. */
  async function retry() {
    if (trying) return
    trying = true
    const it = now()
    const { reasons, words: said } = it.draft
    const holds = (name, hide) => { find(name).hidden = hide }
    it.open = false
    const wait = Object.assign(document.createElement('p'), { className: 'm(0)' })
    wait.append(Object.assign(document.createElement('span'), { className: 'shimmer', textContent: 'Reading the pages again' }))
    draw()
    text.replaceChildren(wait)
    text.ariaBusy = 'true'
    holds('row', true)
    holds('pager', true)
    holds('open', true)
    put('status', '')
    text.focus()
    try {
      const paragraphs = await again(it.thumb === 'bad' ? { reasons, words: said.trim() } : { reasons: [], words: '' })
      if (signal.aborted) return
      const nodes = paragraphs.map((words) => Object.assign(document.createElement('p'), { className: 'm(0)', textContent: words }))
      at = versions.push(version(nodes, { status: 'A new answer. The one before is kept.' })) - 1
    } catch {
      if (!signal.aborted) Object.assign(it, { open: it.thumb === 'bad', status: 'There is no new answer: the assistant could not be reached.' })
    } finally {
      trying = false
      text.ariaBusy = null
      holds('row', false)
      if (!signal.aborted) draw()
    }
  }

  async function person() {
    const it = now()
    it.asked = !it.asked
    draw()
    try {
      await ask(versions.indexOf(it) + 1, it.asked)
    } catch {
      if (signal.aborted) return
      it.asked = !it.asked
      draw()
      put('help', 'That did not reach anybody. Try it again.')
    }
  }

  const presses = {
    'feedback-thumb': (button) => press(button.dataset.feedbackThumb),
    'feedback-again': retry,
    'feedback-retry': retry,
    'feedback-ask': person,
    'feedback-step': (button) => {
      if (button.ariaDisabled) return
      at += Number(button.dataset.feedbackStep)
      now().status = ''
      fail('')
      draw()
    },
    'feedback-close': () => {
      Object.assign(now(), { open: false, editing: false })
      draw()
      find('open').focus()
    },
    'feedback-open': () => {
      now().open = true
      draw()
      find('why').focus()
    },
    'feedback-change': () => {
      Object.assign(now(), { editing: true, draft: { ...now().sent } })
      draw()
      find('why').focus()
    },
    'feedback-back': () => {
      press('bad')
      thumbs.find((thumb) => thumb.dataset.feedbackThumb === 'bad').focus()
    }
  }
  root.addEventListener('click', ({ target }) => {
    const button = target.closest('button')
    if (!button) return
    for (const [name, act] of Object.entries(presses)) if (button.hasAttribute(`data-${name}`)) act(button)
  }, { signal })
  form.addEventListener('input', () => {
    now().draft = read()
    draw()
  }, { signal })
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    send()
  }, { signal })

  const stopCopy = copy(root.querySelector('.copy'))
  draw()

  return () => {
    controller.abort()
    stopCopy()
    text.ariaBusy = null
    find('row').hidden = false
    find('send').ariaBusy = null
    versions = [{ ...first }]
    at = 0
    fail('')
    draw()
  }
}
