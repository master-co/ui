import { documents as given, sources as arrive } from './sources.js'

const wait = (time) => new Promise((resolve) => { setTimeout(resolve, time) })

/**
 * What an assistant reads, and why it does not know something.
 *
 * A question is looked up in everything there is, what was refused included, so a no can say why: the page was
 * refused, the reading is old, the document is for some people, or no source says it. A source with a problem has one
 * button, the same one in its row and under the question, and putting it right answers the question again.
 *
 * `sources` and `documents` are what is read and what can be found. `fix(source)` and `read(source)` start a reading
 * and `remove(source)` and `restore(source)` take a source away and bring it back; each rejects when it did not work.
 * Returns the function that stops the example and puts everything back.
 */
export function mount(root, { sources: all = arrive, documents: every = given, fix = () => wait(400), read = () => wait(200), remove = () => wait(200), restore = () => wait(200) } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const arrived = root.innerHTML
  const find = (name) => root.querySelector(`[data-ks-${name}]`)
  const timers = new Set()
  let sources = all.map((source) => ({ ...source }))
  const documents = every.map((document) => ({ ...document }))
  const row = (id) => root.querySelector(`[data-source="${id}"]`)
  const part = (id, name) => row(id).querySelector(`[data-source-${name}]`)
  const field = find('form').elements.question
  /** The question that was asked last, what it found, and the source that was taken away last. */
  let asked = field.value
  let found
  let gone = null

  const amount = (count, { unit }) => `${count} ${unit[count === 1 ? 0 : 1]}`
  const put = (element, words) => { if (element.textContent !== words) element.textContent = words }

  function drawSource(source) {
    const { id, state, reading, count, of } = source
    const busy = reading !== undefined
    put(part(id, 'read'), `Read ${source.read}`)
    const end = part(id, 'end')
    if (state || busy) {
      const badge = Object.assign(document.createElement('span'), { className: busy ? 'badge badge-dot badge-live' : 'badge badge-warning', textContent: busy ? 'Reading' : state })
      if (end.textContent !== badge.textContent) end.replaceChildren(badge)
    } else put(end, amount(count, source))
    part(id, 'problem').hidden = !state || busy
    part(id, 'reading').hidden = !busy
    if (busy) {
      row(id).querySelector('[data-reading-words]').textContent = `Reading ${reading} of ${amount(of, source)}`
      row(id).querySelector('progress').value = reading
    }
    put(part(id, 'count'), count === of ? amount(count, source) : `${count} of ${amount(of, source)}`)
    part(id, 'again').hidden = Boolean(state) || busy
  }

  function drawSum() {
    const open = sources.filter((source) => source.state && source.reading === undefined).length
    put(find('sum'), `${sources.length} ${sources.length === 1 ? 'source' : 'sources'}. ${open ? `${open} ${open === 1 ? 'needs' : 'need'} something from you.` : 'Nothing is waiting for you.'}`)
  }

  /** The first document that a word of the question leads to, whether or not it was read. */
  const look = (question) => documents.find(({ source, words, title }) => sources.some(({ id }) => id === source) && [title, ...words].some((word) => question.toLowerCase().includes(word.toLowerCase())))

  function drawResult() {
    found = look(asked)
    const source = found && sources.find(({ id }) => id === found.source)
    find('where').hidden = !source
    if (!source) {
      put(find('verdict'), 'No. Nothing it reads says this.')
      put(find('why'), `It looked in ${sources.length} ${sources.length === 1 ? 'source' : 'sources'}. If it is written down somewhere, add that place as a source.`)
      return
    }
    const busy = source.reading !== undefined
    put(find('verdict'), found.refused ? busy ? 'No, not yet. The page is being read.' : 'No. One page has the answer, and it could not be read.' : found.some ? 'Yes, for some people.' : source.state ? `Yes, as it was ${source.read}.` : 'Yes.')
    put(find('why'), found.refused ? busy ? 'The answer comes as soon as the source is read.' : source.problem : found.some ?? found.answer)
    put(find('title'), found.title)
    put(find('from'), found.refused ? source.name : `${source.name}, read ${source.read}`)
    find('fix').hidden = !source.state || busy
    if (source.fix) put(find('fix'), source.fix)
  }

  function ask() {
    asked = field.value
    drawResult()
  }

  /** Reads a source to its end, a part at a time. The reading before it is used until then. */
  function follow(source) {
    drawSource(source); drawSum(); drawResult()
    const step = Math.ceil(source.of / 12)
    const timer = setInterval(() => {
      source.reading += step
      if (source.reading < source.of) return drawSource(source)
      clearInterval(timer)
      timers.delete(timer)
      Object.assign(source, { count: source.of, read: 'just now' })
      delete source.reading
      delete source.state
      for (const document of documents) if (document.source === source.id) document.refused = false
      drawSource(source); drawSum(); drawResult()
      say(`${source.name} is read, ${amount(source.count, source)}.`)
    }, 350)
    timers.add(timer)
  }

  /** What came of something, and the way back while there is one. */
  function say(words, undo = false) {
    put(find('status'), words)
    if (!undo) gone = null
    find('undo').hidden = !undo
  }

  /** Starts a reading once the server has agreed. The button goes with the problem, so the focus moves to `next`. */
  async function start(source, call, button, next) {
    button.disabled = true
    const done = await call(source).then(() => true, () => false)
    if (signal.aborted) return
    button.disabled = false
    if (!done) { say(`${source.name} could not be opened. Try again.`); button.focus(); return }
    source.reading = source.count < source.of ? source.count : 0
    follow(source)
    next.focus()
  }

  find('form').addEventListener('submit', (event) => { event.preventDefault(); ask() }, { signal })

  root.addEventListener('click', async (event) => {
    if (event.target.closest('a')) event.preventDefault()
    const button = event.target.closest('button')
    if (!button) return
    const id = button.closest('[data-source]')?.dataset.source
    const source = sources.find((each) => each.id === id)
    if (button.parentElement === find('examples')) {
      field.value = button.value
      ask()
    } else if (button === find('fix')) {
      start(sources.find((each) => each.id === found.source), fix, button, find('verdict'))
    } else if (button.matches('[data-source-fix]')) {
      start(source, fix, button, row(id).querySelector('summary'))
    } else if (button.matches('[data-source-again]')) {
      start(source, read, button, row(id).querySelector('summary'))
    } else if (button.matches('[data-source-remove]')) {
      const before = sources
      sources = sources.filter((each) => each !== source)
      row(id).hidden = true
      drawSum(); drawResult()
      const done = await remove(source).then(() => true, () => false)
      if (signal.aborted) return
      if (done) {
        gone = { before, id }
        say(`${source.name} is removed. The assistant no longer answers from it.`, true)
        find('undo').focus()
      } else {
        sources = before
        row(id).hidden = false
        drawSum(); drawResult()
        say(`${source.name} is still here. Try again.`)
        button.focus()
      }
    } else if (button === find('undo')) {
      const { before, id: back } = gone
      const done = await restore(before.find((each) => each.id === back)).then(() => true, () => false)
      if (signal.aborted) return
      if (!done) { say('It is still removed. Try again.', true); return }
      sources = before
      row(back).hidden = false
      drawSum(); drawResult()
      say(`${before.find((each) => each.id === back).name} is back.`)
      row(back).querySelector('summary').focus()
    }
  }, { signal })

  drawResult()
  for (const source of sources) if (source.reading !== undefined) follow(source)

  return () => {
    controller.abort()
    for (const timer of timers) clearInterval(timer)
    root.innerHTML = arrived
  }
}
