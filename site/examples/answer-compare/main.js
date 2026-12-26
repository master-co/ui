const later = (value, time = 300) => new Promise((resolve) => { setTimeout(resolve, time, value) })

/** Who wrote which answer. A server keeps this to itself until the choice is made. */
const names = {
  12: { a: { name: 'Atlas 2 Fast', time: '2 s', cost: '1¢' }, b: { name: 'Atlas 2', time: '5 s', cost: '3¢' } },
  13: { a: { name: 'Atlas 2', time: '6 s', cost: '4¢' }, b: { name: 'Atlas 2 Fast', time: '2 s', cost: '1¢' } },
  14: { a: { name: 'Atlas 2', time: '7 s', cost: '4¢' }, b: { name: 'Atlas 2 Fast', time: '3 s', cost: '1¢' } },
}
const answered = [
  'The install step failed, because the registry no longer has version 2.4.0 of the adapter.',
  'Version 2.4.1 is there. Set it in package.json and deploy again. The live site still serves the deployment from Wednesday.',
]

/**
 * Two answers to one question, judged before anybody knows who wrote them.
 *
 * `choose` receives `{ question, better }`, where `better` is `a`, `b` or `same`, and answers who wrote both:
 * `{ a: { name, time, cost }, b: { … } }`. The names are not in the page before that. `leave` receives
 * `{ question, out }` when a round is taken off the count or put back, and `again` receives `{ question, answer }`
 * and answers the paragraphs of an answer that had failed. When one rejects, the page says so and is as it was.
 * Returns the function that stops the example and puts everything back.
 */
export function mount(root, { choose = ({ question }) => later(names[question]), leave = later, again = () => later(answered, 900) } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const arrived = root.innerHTML
  const find = (name, from = root) => from.querySelector(`[data-compare-${name}]`)
  const rounds = [...root.querySelectorAll('[data-compare-round]')]
  const fresh = rounds.map((round) => round.innerHTML)
  const buttons = [...find('choose').querySelectorAll('button')]
  let at = 0
  let out = false
  let sentence = ''
  const round = () => rounds[at]
  const question = () => Number(round().dataset.compareRound)
  const side = (name) => round().querySelector(`[data-compare-answer="${name}"]`)
  const say = (words) => { find('said').textContent = words }

  /** The foot: three buttons while both answers are there, and in every other case one line with the ways on. */
  function foot(words, { next = 'Next question', count = false, missing = false } = {}) {
    find('choose').hidden = Boolean(words)
    find('chosen').hidden = !words
    say(words ?? '')
    find('leave').hidden = !count
    find('leave').textContent = 'Leave it out'
    find('next').textContent = next
    find('next').classList.toggle('btn-primary', !missing)
    find('again').hidden = !missing
  }

  /** The letter of the answer that did not come, if there is one. */
  const missing = () => find('failed', round())?.closest('section').dataset.compareAnswer
  const footMissing = (words = `Answer ${missing().toUpperCase()} is missing, so there is nothing to choose between.`) => foot(words, { next: 'Skip it', missing: true })

  function open(index) {
    round().hidden = true
    at = index
    round().hidden = false
    out = false
    if (missing()) footMissing()
    else foot()
  }

  async function decide(button) {
    const better = button.value
    if (button.ariaBusy) return
    for (const each of buttons) each.disabled = each !== button
    button.ariaBusy = 'true'
    let who
    try {
      who = await choose({ question: question(), better })
    } catch { /* said below */ }
    if (signal.aborted) return
    button.ariaBusy = null
    for (const each of buttons) each.disabled = false
    if (!who) {
      foot('That was not saved, and the names stay hidden.', { next: 'Choose again' })
      find('next').focus()
      return
    }
    for (const name of ['a', 'b']) {
      const { name: model, time, cost } = who[name]
      find('name', side(name)).textContent = `${model}, ${time}, ${cost}`
      find('better', side(name)).hidden = better !== name
    }
    const [one, other] = better === 'b' ? [who.b, who.a] : [who.a, who.b]
    sentence = better === 'same'
      ? `You see no difference. ${one.name} took ${one.time} and ${one.cost}, ${other.name} took ${other.time} and ${other.cost}.`
      : `You chose ${one.name}. It took ${one.time} and ${one.cost}, against ${other.time} and ${other.cost} for ${other.name}.`
    foot(sentence, { count: true })
    find('next').focus()
  }

  root.addEventListener('click', async ({ target }) => {
    const button = target.closest('button')
    if (!button) return
    if (buttons.includes(button)) decide(button)
    if (button === find('next')) {
      if (button.textContent === 'Choose again') {
        foot()
        buttons[0].focus()
        return
      }
      const next = (at + 1) % rounds.length
      rounds[next].innerHTML = fresh[next]
      open(next)
      find('question', round()).focus()
    }
    if (button === find('leave')) {
      out = !out
      const draw = () => {
        say(out ? `Question ${question()} does not count.` : sentence)
        button.textContent = out ? 'Count it' : 'Leave it out'
      }
      draw()
      try {
        await leave({ question: question(), out })
      } catch {
        if (signal.aborted) return
        out = !out
        draw()
        say(`That was not saved. Question ${question()} ${out ? 'does not count' : 'still counts'}.`)
      }
    }
    if (button === find('again') && !button.ariaBusy) {
      const here = round()
      const cell = find('failed', here)
      const answer = missing()
      const before = cell.textContent
      button.ariaBusy = 'true'
      cell.replaceChildren(Object.assign(document.createElement('span'), { className: 'shimmer', textContent: 'Writing the answer' }))
      let paragraphs
      try {
        paragraphs = await again({ question: question(), answer })
      } catch { /* said below */ }
      if (signal.aborted) return
      button.ariaBusy = null
      if (!paragraphs) cell.textContent = before
      else cell.replaceWith(...paragraphs.map((text) => Object.assign(document.createElement('p'), { className: 'm(0)', textContent: text })))
      if (here !== round()) return
      if (!paragraphs) {
        footMissing(`Answer ${answer.toUpperCase()} failed again.`)
        button.focus()
        return
      }
      foot()
      buttons[0].focus()
    }
  }, { signal })

  // In a narrow room both answers lie in the same place and one is shown. A part is as tall as the longer of the two,
  // so nothing moves when the other one comes.
  root.addEventListener('change', ({ target }) => {
    if (!target.matches('.segmented-input')) return
    for (const name of ['a', 'b']) side(name).classList.toggle('invisible@container(--max-2xl)', name !== target.value)
  }, { signal })

  return () => {
    controller.abort()
    root.innerHTML = arrived
  }
}
