const wait = (time = 500) => new Promise((resolve) => { setTimeout(resolve, time) })

/** Stands in for the provider's own window: a person signs in there, and it answers with the address they have there. */
async function askProvider() {
  await wait(1200)
  return { address: 'lin.yiching@example.com' }
}

/**
 * Linked accounts: the ways into one account, of which the last cannot go.
 *
 * A row that is removed keeps its place and its button, which becomes Undo, so nothing moves and the focus stays
 * where it was. The row that is left as the last way in has no button: it says that it stays, why, and what comes first.
 *
 * `connect` answers `{ address }`, the address the provider knows the person by. When it is not the account's own, the
 * row asks before anything is linked. `link`, `remove` and `restore` receive the way's name and reject when the server
 * kept things as they were; the server has to refuse the last way too, since two windows can each remove one.
 * Returns the function that stops the example and puts the list back as it arrived.
 */
export function mount(root, { address = 'yiching@atlaslabs.dev', connect = askProvider, link = wait, remove = wait, restore = wait } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-linked-${name}]`)
  const list = find('list')
  const status = find('status')
  const arrived = list.innerHTML
  const either = new Intl.ListFormat('en-GB', { type: 'disjunction' })
  /** What a row said while it was linked, for the day it comes back. */
  const about = new Map()

  const ways = () => [...list.querySelectorAll('[data-way]')]
  const linked = () => ways().filter((row) => 'linked' in row.dataset)
  const aboutOf = (row) => row.querySelector('[data-way-about]')
  const actOf = (row) => row.querySelector('[data-way-do]')

  /** The row's one button: Remove is quiet, and what brings a way in is raised. Its name ends in the way it is for. */
  function act(row, word) {
    const button = actOf(row)
    const quiet = word === 'Remove'
    button.firstElementChild.textContent = word
    button.lastElementChild.textContent = ` ${word === 'Undo' ? 'removing ' : ''}${row.dataset.name}`
    button.classList.toggle('btn-quiet', quiet)
    button.classList.toggle('btn-hang-end', quiet)
  }

  /** What a linked row says about itself: its address and when it was used, or why it cannot go. */
  function describe(row, stays) {
    const words = about.get(row.dataset.way).cloneNode(true)
    if (stays) {
      const why = Object.assign(document.createElement('span'), { className: 'fg-text-strong', textContent: 'Your only way in without your devices. To remove it, add another first.' })
      words.replaceChildren(`${words.dataset.address}. `, why)
    }
    aboutOf(row).replaceChildren(...words.childNodes)
  }

  /** The last way that is not a passkey has no button. A word stands in its place, and the reason beside its address. */
  function draw() {
    const last = linked().length === 1 ? linked()[0] : null
    for (const row of ways()) {
      const stays = row === last
      const on = 'linked' in row.dataset
      row.querySelector('.list-title').classList.toggle('fg-text-muted', !on)
      row.querySelector('[data-way-end]').hidden = stays
      row.querySelector('[data-way-stays]').hidden = !stays
      if (on) describe(row, stays)
    }
  }

  /** The button waits and keeps the focus. Answers what the work did, or nothing when it failed. */
  async function during(button, work) {
    const spinner = Object.assign(document.createElement('span'), { className: 'spinner spinner-inline', ariaHidden: 'true' })
    button.setAttribute('aria-busy', 'true')
    button.prepend(spinner)
    try { return { value: await work() } } catch { return null } finally {
      spinner.remove()
      button.removeAttribute('aria-busy')
    }
  }

  function say(row, words) {
    aboutOf(row).textContent = words
    status.textContent = `${row.querySelector('.list-title').textContent}: ${words}`
  }

  async function take(row) {
    // Two rows pressed at once must not leave none, so a way that is on its way out no longer counts.
    if (linked().filter((other) => actOf(other).getAttribute('aria-busy') !== 'true').length < 2) return
    const done = await during(actOf(row), () => remove(row.dataset.way))
    if (signal.aborted) return
    if (!done) return say(row, 'Not removed. Check your connection and try again.')
    delete row.dataset.linked
    // An older row says only that it is gone: the sentence about what is left belongs to the newest.
    for (const other of ways()) if ('removed' in other.dataset) aboutOf(other).textContent = 'Removed'
    row.dataset.removed = ''
    act(row, 'Undo')
    draw()
    say(row, `Removed. You can still sign in with ${either.format([...linked().map((other) => other.dataset.name), 'a passkey'])}.`)
  }

  async function bringBack(row) {
    const done = await during(actOf(row), () => restore(row.dataset.way))
    if (signal.aborted) return
    if (!done) return say(row, 'Still removed. Check your connection and try again.')
    keep(row)
    status.textContent = `You can sign in with ${row.dataset.name} again.`
  }

  function keep(row) {
    delete row.dataset.removed
    row.dataset.linked = ''
    act(row, 'Remove')
    draw()
  }

  async function add(row) {
    const button = actOf(row)
    aboutOf(row).textContent = `Waiting for ${row.dataset.name}. Sign in there to go on.`
    const answer = await during(button, () => connect(row.dataset.way))
    if (signal.aborted) return
    if (!answer) return say(row, `Not linked, because ${row.dataset.name} did not answer. You can try again.`)
    aboutOf(row).textContent = 'Not linked yet'
    if (answer.value.address === address) return finish(row, answer.value.address, button)
    ask(row, answer.value.address)
  }

  /** Another address is not a mistake, but it is the reader who knows whose it is. The focus goes to the question, not to an answer. */
  function ask(row, other) {
    const question = find('question').content.querySelector('.list-end').cloneNode(true)
    question.querySelector('[data-question-name]').textContent = row.dataset.name
    question.querySelector('[data-question-address]').textContent = other
    row.querySelector('[data-way-end]').hidden = true
    row.append(question)
    question.querySelector('p').focus()
    question.querySelector('[data-question-no]').addEventListener('click', () => {
      question.remove()
      row.querySelector('[data-way-end]').hidden = false
      say(row, 'Not linked')
      actOf(row).focus()
    }, { signal })
    question.querySelector('[data-question-yes]').addEventListener('click', ({ currentTarget }) => finish(row, other, currentTarget, question), { signal })
  }

  async function finish(row, other, button, question) {
    if (button.getAttribute('aria-busy') === 'true') return
    const done = await during(button, () => link(row.dataset.way))
    if (signal.aborted) return
    question?.remove()
    row.querySelector('[data-way-end]').hidden = false
    if (!done) {
      say(row, 'Not linked. Check your connection and try again.')
      return actOf(row).focus()
    }
    const words = Object.assign(document.createElement('p'), { textContent: `${other}, linked just now` })
    words.dataset.address = other
    about.set(row.dataset.way, words)
    keep(row)
    actOf(row).focus()
    status.textContent = `${row.dataset.name} is linked. You can sign in with it as ${other}.`
  }

  for (const row of linked()) {
    const words = aboutOf(row).cloneNode(true)
    words.dataset.address = address
    about.set(row.dataset.way, words)
  }

  list.addEventListener('click', (event) => {
    const button = event.target.closest('[data-way-do]')
    if (!button || button.getAttribute('aria-busy') === 'true') return
    const row = button.closest('[data-way]')
    if ('linked' in row.dataset) take(row)
    else if ('removed' in row.dataset) bringBack(row)
    else add(row)
  }, { signal })
  draw()

  return () => {
    controller.abort()
    list.innerHTML = arrived
    status.textContent = ''
  }
}
