const wait = (time = 900) => new Promise((resolve) => { setTimeout(resolve, time) })

/** Stands in for the checkout, which asks for the card and answers with what it may be called. */
async function askForCard() {
  await wait()
  return { card: 'Visa ending in 2207' }
}

/** The same table is true in both states. What differs is which column comes by itself. */
const states = {
  ends: {
    title: 'Your trial of Pro ends on Monday 4\u00a0January',
    note: 'There is no card on file, so nothing is charged that day. Wren Radio goes on either way.',
    card: 'No card on file',
    hobby: 'If you do nothing',
    pro: 'If you add a card'
  },
  goesOn: {
    title: 'Pro goes on after Monday 4\u00a0January',
    note: 'Until then it costs nothing. That day the {card} is charged for the first time.',
    hobby: 'If you let it end',
    pro: 'If you do nothing'
  }
}

/**
 * Trial: how much is left, and the two ways it can go on, side by side.
 *
 * One of the two happens by itself, and the ink label says which. Without a card on file it is the free plan. With
 * one it is the paid plan, and then the way to let the trial end takes the place of the way to keep it.
 *
 * `card` is what is on file when the page opens, or nothing. `keep` stands in for the checkout and answers
 * `{ card }`, or nothing when the reader came back without one. `stop` lets the trial end, and `choose` receives the
 * project that stays online. Each rejects when nothing was changed. Returns the function that stops the example and
 * puts the page back.
 */
export function mount(root, { card = null, keep = askForCard, stop = wait, choose = async () => {} } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-trial-${name}]`)
  const project = find('project')
  const status = find('status')
  const error = find('error')
  let onFile = card
  let chosen = project.value

  function draw() {
    const state = onFile ? states.goesOn : states.ends
    find('title').textContent = state.title
    find('note').textContent = state.note.replace('{card}', onFile)
    find('card').textContent = onFile ?? state.card
    for (const label of root.querySelectorAll('[data-trial-if]')) {
      label.textContent = state[label.dataset.trialIf]
      label.classList.toggle('badge-ink', label.dataset.trialIf === (onFile ? 'pro' : 'hobby'))
    }
    find('asks').hidden = Boolean(onFile)
    find('goes').hidden = !onFile
    error.textContent = ''
  }

  /** The button waits and keeps the focus. The heading takes it once it says something else. */
  async function during(button, work, failure) {
    if (button.getAttribute('aria-busy') === 'true') return
    const spinner = Object.assign(document.createElement('span'), { className: 'spinner spinner-inline', ariaHidden: 'true' })
    button.setAttribute('aria-busy', 'true')
    button.prepend(spinner)
    error.textContent = ''
    try {
      const before = onFile
      await work()
      if (signal.aborted || onFile === before) return
      draw()
      find('title').focus()
    } catch {
      if (!signal.aborted) error.textContent = failure
    } finally {
      spinner.remove()
      button.removeAttribute('aria-busy')
    }
  }

  find('keep').addEventListener('click', ({ currentTarget }) => during(currentTarget, async () => {
    onFile = (await keep())?.card ?? null
  }, 'That did not go through, so there is still no card on file. Try again in a moment.'), { signal })

  find('stop').addEventListener('click', ({ currentTarget }) => during(currentTarget, async () => {
    await stop()
    onFile = null
  }, 'That did not go through, so Pro still goes on after 4 January. Try again in a moment.'), { signal })

  project.addEventListener('change', async () => {
    const before = chosen
    chosen = project.value
    error.textContent = ''
    try {
      await choose(chosen)
      if (!signal.aborted) status.textContent = `On Hobby, ${chosen} stays online and the other two pause.`
    } catch {
      if (signal.aborted) return
      project.value = chosen = before
      error.textContent = `That was not saved. ${before} is still the one that stays online.`
    }
  }, { signal })

  draw()

  return () => {
    controller.abort()
    onFile = null
    draw()
    project.selectedIndex = 0
    status.textContent = ''
  }
}
