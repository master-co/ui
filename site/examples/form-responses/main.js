import { chart } from '@master/ui/behaviors/chart.js'
import { tabs } from '@master/ui/behaviors/tabs.js'
import { choices, met, standing, tally, versions, words } from './results.js'
import { workshop } from './workshop.js'

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' })
const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
const hour = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })
const list = new Intl.ListFormat('en', { type: 'conjunction' })
/** A date and its month, on one line. */
const dated = (at) => day.format(new Date(at)).replace(' ', '\u00a0')
const people = (count) => (count === 1 ? '1 person' : `${count} people`)
const many = (count) => (count === 1 ? '1 answer' : `${count} answers`)

/**
 * The answers to a form, read by question or by person. The reader has one place, a question and a person, and the
 * switch turns the page round it: what stands in the list on one side stands in the pane on the other.
 *
 * `form` is the form with its questions and its people, as in `workshop.js`; `place` is where the reader starts: `by`
 * is `question` or `person`, and `question` and `person` are ids. Nothing is sent. An application saves a mark at the
 * end of `mark`. Returns the function that stops it and puts everything back.
 */
export function mount(root, { form = workshop, place = { by: 'question', question: 'serve', person: 'ren-ito' } } = {}) {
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

  let { by, question: asked, person: chosen } = place
  let only = false
  /** The answer whose people are named under the chart: a version of the question and a row of it. */
  let row
  const marks = new Set(form.marked)
  let charts = []

  const questionOf = (id) => form.questions.find((question) => question.id === id)
  const personOf = (id) => form.people.find((person) => person.id === id)
  const isNew = ({ at }) => at > form.looked
  /** The people who are listed: all of them, or the marked ones. What is counted is never narrowed. */
  const listed = (from = form.people) => (only ? from.filter(({ id }) => marks.has(id)) : from)

  /** Why somebody did not answer, in a few words. */
  function silence(question, person) {
    const why = standing(question, person)
    if (why === 'empty') return 'Left empty'
    if (why === 'later') return `Not asked: the question was added on ${dated(question.since)}`
    return `Not asked: the answer before was “${words(questionOf(question.when.question), person)}”`
  }

  /** What a question brought, in a line. */
  function headline(question) {
    if (question.kind === 'text') {
      const { answered } = tally(form, question)
      const fresh = answered.filter(isNew).length
      return `${many(answered.length)}${fresh ? `, ${fresh} new` : ''}`
    }
    const { top, answered } = tally(form, versions(question)[0])
    return `${top.label}, ${top.people.length} of ${answered.length}`
  }

  /* The list on the side: what the reader can turn to. On a narrow page it is a select. */

  const entries = () => (by === 'question'
    ? form.questions.map((question) => ({ id: question.id, name: question.label, says: headline(question), end: '' }))
    : listed().map((person) => {
      const question = questionOf(asked)
      return { id: person.id, name: person.name, says: standing(question, person) === 'answered' ? words(question, person) : silence(question, person).split(':')[0], end: isNew(person) ? 'New' : dated(person.at), on: dated(person.at) }
    }))

  function side() {
    const at = by === 'question' ? asked : chosen
    const what = entries()
    const rows = $('[data-tabs]')
    rows.setAttribute('aria-label', by === 'question' ? 'Questions' : 'People')
    const old = new Map([...rows.children].map((tab) => [tab.dataset.value, tab]))
    rows.replaceChildren(...what.map(({ id, name, says, end }) => {
      const tab = old.get(id) ?? copy('tab')
      tab.dataset.value = id
      tab.setAttribute('aria-selected', String(id === at))
      $('[data-name]', tab).textContent = name
      $('[data-says]', tab).textContent = says
      $('[data-end]', tab).textContent = end
      $('[data-end]', tab).hidden = !end
      return tab
    }))
    const pick = $('[data-pick]')
    pick.setAttribute('aria-label', by === 'question' ? 'Question' : 'Person')
    for (const option of [...pick.options]) option.remove()
    pick.append(...what.map(({ id, name, on }) => Object.assign(new Option(on ? `${name}, ${on}` : name, id, false, id === at), { className: 'select-option' })))
    const index = what.findIndex(({ id }) => id === at)
    $('[data-step="-1"]').disabled = index <= 0
    $('[data-step="1"]').disabled = index === what.length - 1
  }

  /** Show the chosen row of the list without moving the page. */
  function scroll() {
    const area = $('[data-scroll]')
    const tab = $('[aria-selected="true"]', area)
    if (!tab) return
    const { top, bottom } = tab.getBoundingClientRect()
    const view = area.getBoundingClientRect()
    if (top < view.top || bottom > view.bottom) area.scrollTop += top - view.top - (view.height - (bottom - top)) / 2
  }

  /* A mark: the same one, wherever the person's answer is read. */

  function drawMark(button, person) {
    const on = marks.has(person.id)
    button.setAttribute('aria-pressed', String(on))
    $('[data-on]', button).hidden = !on
    $('[data-off]', button).hidden = on
  }

  function mark(person) {
    marks.has(person.id) ? marks.delete(person.id) : marks.add(person.id)
    // The last mark is gone: there is nothing left to narrow the list to.
    if (!marks.size) only = false
    render()
  }

  /* The pane, by question. */

  function letters(people) {
    $('[data-letter-list]').replaceChildren(...people.map((person) => {
      const letter = copy('letter')
      const button = $('[data-mark]', letter)
      letter.dataset.at = person.id
      letter.classList.toggle('card-bare', person.id !== chosen)
      $('[data-open]', letter).textContent = person.name
      $('[data-date]', letter).textContent = `${dated(person.at)}${isNew(person) ? ', new' : ''}`
      $('[data-words]', letter).textContent = person.answers[asked]
      button.setAttribute('aria-label', `Mark the answer of ${person.name}`)
      drawMark(button, person)
      return letter
    }))
  }

  /** One version of a question as a chart. Its figures are the counts themselves, so there is no scale beside it. */
  function draw(figure, { version, rows }) {
    const until = Boolean(version.until)
    const scale = version.kind === 'scale'
    const index = row?.until === until ? rows.findIndex(({ id }) => id === row.id) : -1
    return chart(figure, {
      type: 'bar',
      horizontal: !scale,
      values: true,
      axis: false,
      ticks: 1,
      legend: false,
      label: `${version.label} People by answer`,
      labels: rows.map(({ label }) => label),
      series: [{ name: 'People', values: rows.map(({ people }) => people.length) }],
      select: true,
      selected: index < 0 ? null : index,
    })
  }

  function counts(tallies) {
    for (const stop of charts) stop()
    const box = $('[data-charts]')
    box.classList.toggle('grid-cols(2)@container(--3xl)', tallies.length > 1)
    box.replaceChildren(...tallies.map(({ version, answered, asked: were, rows }) => {
      const node = copy('count')
      const scale = version.kind === 'scale'
      const figure = $('[data-chart]', node)
      $('[data-version]', node).hidden = tallies.length === 1
      $('[data-version-title]', node).textContent = version.until ? `Until ${dated(version.until)}` : `Since ${dated(version.since ?? form.since)}`
      $('[data-version-says]', node).textContent = `${scale ? 'A scale from 1 to 5' : `A choice of ${rows.length}`}. ${answered.length} of ${people(were)} answered.`
      figure.style.setProperty('--chart-height', tallies.length > 1 ? '9rem' : `${rows.length * 2.75}rem`)
      figure.classList.toggle('chart-quiet', Boolean(version.until))
      figure.addEventListener('chartselect', ({ detail }) => {
        if (detail.index !== null || row?.until === Boolean(version.until)) row = detail.index === null ? undefined : { until: Boolean(version.until), id: rows[detail.index].id }
        // One bar is chosen on the page: the other chart lets go of its own, as a second press on it does.
        const other = detail.index !== null && [...box.querySelectorAll('.chart-point[aria-selected="true"]')].find((point) => !figure.contains(point))
        if (other) return other.dispatchEvent(new Event('click', { bubbles: true }))
        who(tallies)
      }, { signal })
      return node
    }))
    charts = [...box.querySelectorAll('[data-chart]')].map((figure, i) => draw(figure, tallies[i]))
    who(tallies)
  }

  /** The people behind the bar that is chosen. */
  function who(tallies) {
    const from = row && tallies.find(({ version }) => Boolean(version.until) === row.until)?.rows.find(({ id }) => id === row.id)
    const shown = from ? listed(from.people) : []
    $('[data-who-title]').textContent = from ? `“${from.label}”: ${only ? `${shown.length} marked of ${people(from.people.length)}` : people(from.people.length)}` : 'Choose a bar to see who answered so'
    $('[data-who]').replaceChildren(...shown.map((person) => {
      const item = copy('who')
      const button = $('[data-open]', item)
      item.dataset.at = person.id
      button.toggleAttribute('aria-current', person.id === chosen)
      if (person.id === chosen) button.setAttribute('aria-current', 'true')
      $('[data-name]', item).textContent = person.name
      $('[data-end]', item).textContent = isNew(person) ? 'New' : dated(person.at)
      return item
    }))
  }

  function byQuestion() {
    const question = questionOf(asked)
    const tallies = versions(question).map((version) => tally(form, version))
    const [{ answered, asked: were }] = tallies
    const isText = question.kind === 'text'
    const all = were === form.people.length && answered.length === were
    const { when } = question
    $('[data-question]').textContent = question.label
    $('[data-asked]').textContent = question.before
      ? `The question was changed on ${dated(question.since)}, after ${people(tallies[1].asked)} had been asked. The answers before and after are counted apart.`
      : all ? `All ${people(were)} answered.`
        : `${answered.length} of ${people(were)} answered.${when ? ` Added on ${dated(question.since)}, and asked only after “${questionOf(when.question).options.find(({ id }) => id === when.option).label}”.` : ''}`
    $('[data-letters]').hidden = !isText
    $('[data-counts]').hidden = isText
    if (isText) letters(listed(answered))
    else counts(tallies)
    const empty = tallies.flatMap((each) => each.empty)
    const stopped = form.unfinished.filter((each) => each.stopped === asked)
    $('[data-rest]').textContent = [
      only && isText && `${listed(answered).length} of ${many(answered.length)} marked.`,
      empty.length && `${empty.length > 3 ? people(empty.length) : list.format(empty.map(({ name }) => name))} left it empty.`,
      ...stopped.map(({ at }) => `One more person stopped here on ${dated(at)} and has not sent the form. What they typed is not shown.`),
    ].filter(Boolean).join(' ')
    $('[data-rest]').hidden = !$('[data-rest]').textContent
  }

  /* The pane, by person. */

  function byPerson() {
    const person = personOf(chosen)
    const at = new Date(person.at)
    const button = $('[data-pane-for="person"] [data-mark]')
    $('[data-person]').textContent = person.name
    $('[data-when]').textContent = `${weekday.format(at)} at ${hour.format(at)}${isNew(person) ? ', new' : ''}`
    drawMark(button, person)
    $('[data-mark-words]', button).textContent = marks.has(person.id) ? 'Marked' : 'Mark'
    $('[data-write]').textContent = `write to ${person.name}`
    $('[data-answers]').replaceChildren(...form.questions.map((question) => {
      const card = copy('answer')
      const answered = standing(question, person) === 'answered'
      const version = met(question, person)
      const beside = $('[data-beside]', card)
      card.dataset.at = question.id
      card.classList.toggle('card-bare', question.id !== asked)
      $('[data-asks]', card).textContent = question.label
      $('[data-words]', card).textContent = answered ? words(question, person) : silence(question, person)
      $('[data-words]', card).classList.toggle('fg-text-muted', !answered)
      $('[data-words]', card).classList.toggle('fg-text-strong', answered)
      if (answered && choices(version).length) {
        const { rows, answered: all } = tally(form, version)
        const same = rows.find(({ id }) => id === person.answers[question.id]).people.length
        beside.textContent = `${same} of ${people(all.length)} chose it${version.until ? `, on a scale from 1, ${version.low}, to 5, ${version.high}. It was asked this way until ${dated(version.until)}` : ''}.`
      }
      beside.hidden = !beside.textContent
      return card
    }))
  }

  function render() {
    side()
    const pane = $('[data-pane]')
    for (const each of root.querySelectorAll('[data-pane-for]')) each.hidden = each.dataset.paneFor !== by
    pane.setAttribute('aria-label', by === 'question' ? questionOf(asked).label : personOf(chosen).name)
    ;(by === 'question' ? byQuestion : byPerson)()
    for (const input of root.querySelectorAll(`[name="${root.id}-by"]`)) input.checked = input.value === by
    const box = $('[data-only]')
    box.checked = only
    box.disabled = !marks.size
    $('[data-marked]').textContent = String(marks.size)
  }

  /** The bar that opens with a question is the one the reader's person chose, or the longest. */
  function open() {
    const question = questionOf(asked)
    const person = personOf(chosen)
    const answered = standing(question, person) === 'answered'
    row = answered ? { until: Boolean(met(question, person).until), id: person.answers[asked] } : { until: false, id: tally(form, versions(question)[0]).top?.id }
  }

  /** Turn to another question or another person. The other half of the place stays. */
  function turn(to) {
    if (by === 'question') asked = to
    else chosen = to
    open()
    render()
    scroll()
  }

  const count = form.people.filter(isNew).length
  $('h2').textContent = form.title
  $('[data-count]').textContent = `${many(form.people.length)} since ${dated(form.since)}, ${count}\u00a0new. ${form.unfinished.length} more not sent yet.`
  open()
  render()
  const untab = tabs($('[data-tabs]'))
  scroll()

  root.addEventListener('change', ({ target, detail }) => {
    if (target.matches('[data-tabs]')) return turn(detail.value)
    if (target.matches('[data-pick]')) return turn(target.value)
    if (target.name === `${root.id}-by`) {
      by = target.value
      if (by === 'person' && !listed().some(({ id }) => id === chosen)) chosen = listed()[0].id
      open()
      render()
      scroll()
    }
    if (target.matches('[data-only]')) {
      only = target.checked
      if (by === 'person' && !listed().some(({ id }) => id === chosen)) chosen = listed()[0].id
      render()
      scroll()
      say(only ? `Only the ${marks.size} marked are listed.` : 'Everybody is listed.')
    }
  }, { signal })

  root.addEventListener('click', ({ target }) => {
    const button = target.closest('button')
    if (!button) return
    const { at } = button.closest('[data-at]')?.dataset ?? {}
    if (button.matches('[data-step]')) {
      const ids = entries().map(({ id }) => id)
      turn(ids[ids.indexOf(by === 'question' ? asked : chosen) + Number(button.dataset.step)])
      if (button.disabled) $(`[data-step]:not(:disabled)`)?.focus()
    }
    // A name turns the page to the person, and a question to everybody's answers to it.
    if (button.matches('[data-open]')) {
      if (by === 'question') [by, chosen] = ['person', at]
      else [by, asked] = ['question', at]
      open()
      render()
      scroll()
      $(by === 'question' ? '[data-question]' : '[data-person]').focus()
    }
    if (button.matches('[data-mark]')) {
      const person = personOf(at ?? chosen)
      const place = [...root.querySelectorAll('[data-letter-list] [data-mark]')].indexOf(button)
      mark(person)
      if (at) {
        const left = [...root.querySelectorAll('[data-letter-list] [data-mark]')]
        ;(root.querySelector(`[data-at="${at}"] [data-mark]`) ?? left[Math.min(place, left.length - 1)] ?? $('[data-only]')).focus()
      }
    }
  }, { signal })

  return () => {
    controller.abort()
    untab()
    for (const stop of charts) stop()
    root.innerHTML = arrived
  }
}
