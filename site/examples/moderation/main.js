import { queue as reported, rules } from './reports.js'

const people = (count) => (count === 1 ? '1 person' : `${count} people`)
const first = (name) => name.split(' ')[0]
/** How long a decision can be taken back, before anybody is told. */
const minute = 60_000

/**
 * A queue of reports, one at a time. A decision is chosen, the words that go out with it are read and changed, and
 * then the next report comes. Both sides are told a minute later, so until then a decision can be undone.
 *
 * `queue` is what was reported, as in `reports.js`, and `report` the id of the one to start with. Nothing is sent: an
 * application sends the decision at the end of `decide`. Returns the function that stops it and puts everything back.
 */
export function mount(root, { queue = reported, report: start = queue.reports[0].id } = {}) {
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

  let waiting = [...queue.reports].sort((a, b) => (b.id === start) - (a.id === start))
  let { seen } = queue
  let shown = false
  let resting = false
  /** The last decision, while it can still be undone. */
  let last
  let timer
  /** What the reader has written to an author, by report and choice. */
  const letters = new Map()

  const current = () => waiting[0]
  const chosen = () => current()?.choices.find(({ id }) => id === $('[data-choices] :checked')?.value)

  /* The thing itself, and what stands around it. */

  function words(node, { by, on, words }) {
    node.hidden = !words
    $('[data-by]', node).textContent = by ?? ''
    $('[data-on]', node).textContent = on ?? ''
    $('[data-words]', node).textContent = words ?? ''
  }

  function thing() {
    const { thing, cover } = current()
    const node = $('[data-thing]')
    words(node, thing)
    const text = $('[data-words]', node)
    if (cover?.kind === 'part') {
      const [before, after] = thing.words.split('{part}')
      const part = Object.assign(document.createElement(shown ? 'mark' : 'span'), { className: shown ? 'mark' : 'badge', textContent: shown ? cover.words : cover.instead })
      text.replaceChildren(before, part, after)
    }
    // What is covered is not in the page at all, so nobody hears or finds it by accident.
    const covered = cover?.kind === 'words' && !shown
    if (covered) text.textContent = ''
    text.hidden = covered
    $('[data-covered]', node).hidden = !covered
    $('[data-covered-says]', node).textContent = cover?.says ?? ''
    const figure = $('[data-picture]', node)
    figure.hidden = !thing.picture
    if (thing.picture) {
      const picture = $('img', figure)
      picture.src = thing.picture.src
      picture.alt = shown ? thing.picture.alt : 'A picture that is covered'
      picture.classList.toggle('(filter:blur(28px))', !shown)
      picture.classList.toggle('(scale:1.15)', !shown)
    }
    // The button stands in the middle of a covered picture, in its corner once it is shown, and under words.
    const at = cover && (cover.kind !== 'picture' ? 'words' : shown ? 'corner' : 'cover')
    for (const place of node.querySelectorAll('[data-show-at]')) {
      place.hidden = place.dataset.showAt !== at
      $('[data-show]', place).textContent = shown ? 'Cover it again' : `Show ${cover?.name ?? 'it'}`
    }
  }

  /* Why it was reported. */

  function why() {
    const { reasons, about, thing, appeal } = current()
    const count = reasons.reduce((sum, { people }) => sum + people, 0)
    $('[data-appeal]').hidden = $('[data-removed]').hidden = !appeal
    $('[data-appeal-title]').textContent = `${first(thing.by)} asks for a second look`
    $('[data-appeal-words]').textContent = appeal?.words ?? ''
    $('[data-appeal-says]').textContent = appeal ? `${appeal.by} removed it on ${appeal.on}. An appeal is decided by somebody else.` : ''
    $('[data-count]').textContent = `Reported by ${people(count)}`
    $('[data-apart]').hidden = reasons.length < 2
    $('[data-reasons]').replaceChildren(...reasons.map(({ rule, people, quotes }) => {
      const node = copy('reason')
      $('[data-rule]', node).textContent = rules[rule].name
      $('[data-people]', node).textContent = reasons.length > 1 ? String(people) : ''
      $('[data-rule-says]', node).textContent = rules[rule].says
      $('[data-quotes]', node).replaceChildren(...quotes.map(({ by, words }) => {
        const quote = copy('quote')
        $('[data-quote]', quote).textContent = `“${words}”`
        $('[data-quote-by]', quote).textContent = by
        return quote
      }))
      return node
    }))
    $('[data-about]').textContent = about
  }

  /* The decision, and the words that go out with it. */

  function choices() {
    const { choices } = current()
    $('[data-choices]').replaceChildren(...choices.map(({ id, name, does }, i) => {
      const node = copy('choice')
      const input = $('input', node)
      input.name = `${root.id}-decision`
      input.value = id
      input.setAttribute('aria-keyshortcuts', String(i + 1))
      $('[data-name]', node).textContent = name
      $('[data-does]', node).textContent = does
      $('kbd', node).textContent = String(i + 1)
      return node
    }))
  }

  function letter() {
    const report = current()
    const choice = chosen()
    const name = first(report.thing.by)
    const field = $('[data-author]')
    const count = report.reasons.reduce((sum, { people }) => sum + people, 0)
    const wait = choice?.second ? `, once ${choice.second} has agreed` : ''
    $('[data-author-title]').textContent = `${name} is told${wait}`
    $('[data-reporters-title]').textContent = `The ${count === 1 ? 'person' : `${count} people`} who reported it ${count === 1 ? 'is' : 'are'} told${wait}`
    field.disabled = !choice?.author
    field.value = choice?.author ? letters.get(`${report.id}/${choice.id}`) ?? choice.author : ''
    field.placeholder = choice ? `${name} is not told that it was reported.` : 'When you have chosen, the words stand here. Read them, and change what you would say in another way.'
    $('[data-reporters]').textContent = choice ? choice.reporters || 'Nothing. For them nothing has changed.' : 'Nothing yet.'
    $('[data-decide]').disabled = !choice
    $('[data-decide]').textContent = choice?.button ?? 'Decide'
  }

  /** Who will hear of a decision, and when. */
  function told({ report, choice }) {
    if (choice.second) return `Nobody is told before ${choice.second} agrees.`
    if (choice.author && choice.reporters) return 'Both sides are told in a minute.'
    return choice.author ? `${first(report.thing.by)} is told in a minute.` : 'Those who reported it are told in a minute.'
  }

  function head() {
    const node = $('[data-waiting]')
    const count = waiting.length
    node.textContent = count ? `${count} waiting${count < queue.reports.length ? '.' : `, the oldest since ${queue.oldest}.`}` : 'Nothing is waiting.'
    $('[data-last]').hidden = !last
    $('[data-last-says]').textContent = last ? `${last.choice.done} ${told(last)}` : ''
    $('[data-later]').disabled = count < 2
    $('[data-pause]').hidden = seen < queue.enough || resting
    $('[data-pause-says]').textContent = `You have uncovered ${seen} in the last hour.`
  }

  /** The report at the head of the queue. */
  function render() {
    const report = current()
    $('[data-report]').hidden = !report || resting
    $('[data-empty]').hidden = Boolean(report) || resting
    $('[data-rest]').hidden = !resting
    head()
    if (!report) return
    $('[data-thread]').textContent = report.thread
    words($('[data-before]'), report.before ?? {})
    words($('[data-after]'), report.after ?? {})
    thing()
    why()
    choices()
    letter()
  }

  function next() {
    shown = false
    render()
    const place = $(current() ? '[data-thread]' : '[data-empty] p')
    place.focus({ preventScroll: true })
    root.scrollIntoView({ block: 'nearest' })
  }

  /** The words are on their way: the decision stands. */
  function tell() {
    clearTimeout(timer)
    last = undefined
    head()
  }

  function decide() {
    const report = current()
    const choice = chosen()
    if (!choice) return
    clearTimeout(timer)
    last = { report, choice, shown }
    waiting = waiting.slice(1)
    next()
    timer = setTimeout(tell, minute)
    say(`${$('[data-last-says]').textContent} ${waiting.length ? `Next: ${current().thread}` : 'Nothing is waiting.'}`)
  }

  function undo() {
    const { report, choice } = last
    clearTimeout(timer)
    waiting = [report, ...waiting]
    shown = last.shown
    last = undefined
    render()
    const input = $(`[data-choices] [value="${choice.id}"]`)
    input.checked = true
    letter()
    input.focus()
    say('Undone. Nobody was told.')
  }

  render()

  root.addEventListener('change', ({ target }) => {
    if (!target.matches('[data-choices] input')) return
    // Safari does not focus a radio that is clicked, and Enter is to send the decision there too.
    target.focus({ preventScroll: true })
    letter()
  }, { signal })
  root.addEventListener('input', ({ target }) => {
    if (target.matches('[data-author]')) letters.set(`${current().id}/${chosen().id}`, target.value)
  }, { signal })

  root.addEventListener('keydown', (event) => {
    const writing = event.target.matches('textarea')
    if (writing && event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      return decide()
    }
    if (writing || event.metaKey || event.ctrlKey || event.altKey || !current() || resting) return
    const input = root.querySelectorAll('[data-choices] input')[Number(event.key) - 1]
    if (!input) return
    input.checked = true
    input.focus()
    letter()
  }, { signal })

  root.addEventListener('submit', (event) => {
    event.preventDefault()
    decide()
  }, { signal })

  root.addEventListener('click', ({ target }) => {
    const button = target.closest('button')
    if (!button) return
    if (button.matches('[data-show]')) {
      shown = !shown
      if (shown) seen += 1
      thing()
      head()
      ;[...root.querySelectorAll('[data-show]')].find((each) => each.checkVisibility()).focus()
      say(shown ? `${current().cover.name[0].toUpperCase()}${current().cover.name.slice(1)} is shown.` : 'Covered again.')
    }
    if (button.matches('[data-later]')) {
      waiting = [...waiting.slice(1), waiting[0]]
      next()
      say('Put at the end.')
    }
    if (button.matches('[data-undo]')) undo()
    if (button.matches('[data-pause-start], [data-pause-end]')) {
      resting = button.matches('[data-pause-start]')
      if (!resting) seen = 0
      render()
      $(resting ? '[data-rest] p' : '[data-thread]').focus()
    }
  }, { signal })

  return () => {
    controller.abort()
    clearTimeout(timer)
    root.innerHTML = arrived
  }
}
