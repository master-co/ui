import { against, answerTo, minutes, models, money, month } from './answers.js'

const later = (value, time = 500) => new Promise((resolve) => { setTimeout(resolve, time, value) })

/** What stands under a tool for each thing it may do: what follows from it, not what the word means. */
const notes = {
  pull: { alone: 'Nothing is live before somebody merges it.', ask: 'A person says yes before it is opened.', never: 'It says what to change, and a person does it.' },
  live: { ask: 'A person says yes every time.', never: 'It says how, and a person does it.' },
  buy: { alone: '$10.00 for 1,000, and nobody is asked. It counts toward the limit.', ask: '$10.00 for 1,000. A person sees the price and says yes.', never: 'An owner buys them in Billing.' },
  email: { alone: 'It leaves Atlas Labs, and nobody has read it.', ask: 'A person reads it before it leaves.', never: 'It writes a draft, and a person sends it.' },
}
const noRoom = '$10.00 for 1,000. The limit leaves too little for it.'

/**
 * The settings of an assistant, tried before they are saved.
 *
 * One question is answered twice: with the settings that are saved and with the ones in the form. `answer` receives
 * `{ question, settings }` and answers `{ words, command, ends, meta }`; `check` receives the text the assistant is told
 * every time and answers the sentence that goes against a rule, or nothing; `save` receives the settings. When one
 * rejects, the page says so and keeps what was typed. `saved` holds what differs between the form and the settings in use.
 * Returns the function that stops the example and puts everything back.
 */
export function mount(root, { saved: before = { live: 'never' }, answer = ({ question, settings }) => later(answerTo(question, settings)), check = async (told) => against(told), save = later } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const arrived = root.innerHTML
  const find = (name, from = root) => from.querySelector(`[data-settings-${name}]`)
  const form = root.querySelector('form')
  const fields = form.elements
  const names = [...new Set([...form.querySelectorAll('[data-label]')].map((field) => field.name))]
  const label = (name) => (fields[name][0]?.dataset ?? fields[name].dataset).label ?? fields[name].dataset.label
  const read = () => Object.fromEntries(names.map((name) => [name, fields[name].value.trim()]))
  const write = (settings) => { for (const name of names) fields[name].value = settings[name] }
  const put = (element, words) => { if (element.textContent !== words) element.textContent = words }
  const list = new Intl.ListFormat('en-GB', { type: 'conjunction' })
  let saved = { ...read(), ...before }
  let dropped = null
  let saving = false
  let turn = 0
  let checking = 0
  let typing = 0
  let last = ''
  /** Answers that have been given, so nothing is asked or paid for twice. */
  const given = new Map()

  const changed = (settings = read()) => names.filter((name) => settings[name] !== saved[name])

  function foot(words, which = '', { buttons = false, undo = false } = {}) {
    put(find('said'), words)
    put(find('which'), which)
    find('discard').hidden = find('save').hidden = !buttons
    find('see').hidden = !buttons
    find('undo').hidden = !undo
  }

  /** What follows from each setting stands beside it, before anything is saved. */
  function drawFields() {
    const settings = read()
    const { cents } = models[settings.model]
    const left = Number(settings.limit) * 100 - month.used
    for (const [name, words] of Object.entries(notes)) {
      const note = root.querySelector(`[data-settings-note="${name}"]`)
      put(note, name === 'buy' && settings.buy !== 'never' && settings.limit && left < minutes ? noRoom : words[settings[name]])
      // What costs money or leaves the workspace without a person is said in full ink.
      const alone = settings[name] === 'alone' && name !== 'pull'
      note.classList.toggle('fg-text-strong', alone)
      note.classList.toggle('fg-text-muted', !alone)
    }
    put(find('bill'), month.answers * cents === month.cost
      ? `${month.answers.toLocaleString('en-US')} answers in November came to ${money(month.cost)}.`
      : `November would have cost ${money(month.answers * cents)} instead of ${money(month.cost)}.`)
    const rest = !settings.limit ? ''
      : left >= cents ? ` The rest is about ${Math.floor(left / cents).toLocaleString('en-US')} answers.`
        : settings.limit === saved.limit ? ' It has stopped until 1 January.' : ' It stops as soon as you save.'
    put(find('left'), `${money(month.used)} is used in December.${rest}`)
  }

  function drawFoot() {
    if (saving) return
    const all = changed()
    if (all.length) foot(`${all.length} change${all.length === 1 ? '' : 's'} not saved`, list.format(all.map(label)), { buttons: true })
    else foot('Everything is saved')
  }

  const side = (which) => root.querySelector(`[data-settings-answer="${which}"]`)
  const sentences = (words) => words.split(/(?<=[.?!”]) /)

  /** An answer. The sentences that `old` does not have are marked. */
  function drawAnswer(which, caption, { words, command, ends, meta }, old) {
    const article = side(which)
    put(find('caption', article), caption)
    const known = old ? sentences(old.words) : sentences(words)
    find('words', article).replaceChildren(...sentences(words).flatMap((sentence, index) => [
      index ? ' ' : '',
      known.includes(sentence) ? sentence : Object.assign(document.createElement('mark'), { className: 'mark', textContent: sentence }),
    ]))
    find('code', article).hidden = !command
    put(find('code', article).firstElementChild, command)
    put(find('ends', article), ends)
    put(find('meta', article), meta)
  }

  const ask = (question, settings) => {
    const key = JSON.stringify([question, settings])
    if (!given.has(key)) given.set(key, answer({ question, settings }).catch((error) => { given.delete(key); throw error }))
    return given.get(key)
  }

  /** The other question that shows a change which this one does not. */
  const elsewhere = () => changed().find((name) => name in notes && name !== fields.question.value)

  function below(which, words = '', button = '') {
    side('new').hidden = which !== 'new'
    find('same').hidden = which !== 'same'
    put(find('same-words'), words)
    find('where').hidden = !button
    put(find('where'), button)
  }

  async function answerAgain() {
    clearTimeout(typing)
    const mine = ++turn
    const question = fields.question.value
    const settings = read()
    const count = changed(settings).length
    const caption = `${settings.name || saved.name}, with your ${count === 1 ? 'change' : `${count} changes`}`
    // The old words stay until the new ones are there. Only the caption says that they are being written.
    const captions = [find('caption', side('now')), find('caption', side('new'))]
    for (const element of captions) element.classList.add('shimmer')
    find('trial').setAttribute('aria-busy', 'true')
    let now, next, failed
    try {
      [now, next] = await Promise.all([ask(question, saved), count ? ask(question, settings) : null])
    } catch { failed = true }
    if (signal.aborted || mine !== turn) return
    for (const element of captions) element.classList.remove('shimmer')
    find('trial').removeAttribute('aria-busy')
    if (failed) return below('same', 'No answer came. Your settings are still here.', 'Ask again')
    drawAnswer('now', `${saved.name}, as it is now`, now)
    if (!count) return below('')
    if (JSON.stringify(now) === JSON.stringify(next) && settings.name === saved.name) {
      return below('same', `The same answer. What you changed does not matter here.`, elsewhere() ? 'Ask one where it does' : '')
    }
    drawAnswer('new', caption, next, now)
    below('new')
  }

  async function checkTold() {
    const mine = ++checking
    const told = fields.told.value
    let sentence = ''
    try { sentence = await check(told) } catch { /* the server checks once more when the settings are saved */ }
    if (signal.aborted || mine !== checking) return
    const place = find('against')
    if (!sentence) return place.replaceChildren()
    if (place.dataset.sentence === sentence && place.childElementCount) return
    place.dataset.sentence = sentence
    place.innerHTML = '<div class="well flex flex-col items-start gap-sm p-md"><p class="m(0)"><span class="font-medium fg-text-strong"></span> will not be followed. A rule of Atlas Labs comes first: a person says yes before a live site changes.</p><button type="button" class="btn btn-sm" data-settings-out>Take it out</button></div>'
    place.querySelector('span').textContent = `“${sentence.replace(/\.$/, '')}”`
  }

  function settled() {
    drawFields()
    drawFoot()
    checkTold()
    answerAgain()
  }

  form.addEventListener('input', ({ target }) => {
    if (target.name === 'question') return void answerAgain()
    last = target.name
    dropped = null
    if (target.validity.valid) target.removeAttribute('aria-invalid')
    drawFields()
    drawFoot()
    clearTimeout(typing)
    if (!target.matches('select, [type=radio]')) {
      typing = setTimeout(() => { checkTold(); answerAgain() }, 600)
    } else answerAgain()
  }, { signal })

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (saving || !changed().length) return
    const wrong = [fields.name, fields.limit].filter((field) => !field.value.trim() || !field.validity.valid)
    for (const field of wrong) field.setAttribute('aria-invalid', 'true')
    if (wrong.length) return wrong[0].focus()
    saving = true
    const sent = read()
    find('save').setAttribute('aria-busy', 'true')
    find('save').innerHTML = '<span class="spinner" aria-hidden="true"></span>Saving'
    find('discard').disabled = true
    let failed = false
    try { await save(sent) } catch { failed = true }
    if (signal.aborted) return
    saving = false
    find('save').removeAttribute('aria-busy')
    find('save').textContent = 'Save'
    find('discard').disabled = false
    if (failed) return foot('Not saved', 'Your changes are still here.', { buttons: true })
    const here = find('foot').contains(document.activeElement)
    saved = sent
    drawFields()
    if (changed().length) drawFoot()
    else foot('Saved', 'The next answer follows it.')
    if (here && find('save').hidden) find('state').focus()
    answerAgain()
  }, { signal })

  root.addEventListener('click', ({ target }) => {
    const button = target.closest('button, a')
    if (!button) return
    if (button === find('discard')) {
      const count = changed().length
      dropped = read()
      write(saved)
      for (const field of form.querySelectorAll('[aria-invalid]')) field.removeAttribute('aria-invalid')
      settled()
      foot(`${count} change${count === 1 ? ' is' : 's are'} discarded`, '', { undo: true })
      find('undo').focus()
    }
    if (button === find('undo')) {
      write(dropped)
      dropped = null
      settled()
      find('discard').focus()
    }
    if (button === find('where')) {
      if (button.textContent !== 'Ask again') fields.question.value = elsewhere()
      fields.question.focus()
      answerAgain()
    }
    if (button === find('out')) {
      fields.told.value = fields.told.value.replace(find('against').dataset.sentence, '').replace(/ {2,}/g, ' ').trim()
      fields.told.focus()
      settled()
    }
    if (button === find('see')) {
      // The link goes to the answers by itself. The focus is set for browsers that only scroll.
      root.querySelector('#settings-try').focus()
    }
  }, { signal })

  return () => {
    controller.abort()
    clearTimeout(typing)
    root.innerHTML = arrived
  }
}
