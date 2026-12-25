/**
 * A conference programme a visitor keeps talks from. The module reads the times out of the markup, lifts what is
 * kept off the page, says which kept talks overlap, and shows them alone under "My day". What is kept lives in
 * the page: store it where the rest of the visitor's things are. Returns the function that puts it all back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const list = root.querySelector('[data-talks]')
  const shownList = root.querySelector('[data-talks-shown]')
  const none = root.querySelector('[data-talks-none]')
  const halls = root.querySelector('[data-halls]')
  const status = root.querySelector('[data-kept-status]')
  const views = [...root.querySelectorAll('[data-view]')]
  const mine = views.find((view) => view.dataset.view === 'kept')
  const talks = [...list.querySelectorAll('[data-talk]')].map((element) => ({
    element,
    title: element.querySelector('h4').textContent,
    from: element.dataset.from,
    to: element.dataset.to,
    button: element.querySelector('[data-talk-keep]'),
    kept: element.querySelector('[data-talk-keep]').ariaPressed === 'true',
  }))
  const before = talks.map((talk) => talk.kept)
  let view = 'all'

  /** Times are written as 09:30, so they compare as text. */
  const clashes = (talk) => talks.filter((other) => other !== talk && talk.kept && other.kept && talk.from < other.to && other.from < talk.to)

  const render = () => {
    for (const talk of talks) {
      const { element, button, kept } = talk, over = clashes(talk), line = element.querySelector('[data-talk-overlap]')
      button.setAttribute('aria-pressed', String(kept))
      const [empty, filled] = button.children
      empty.hidden = kept
      filled.hidden = !kept
      element.querySelector('[data-talk-lift]').classList.toggle('(opacity:0)', !kept)
      line.textContent = over.length ? `Overlaps ${over.map((other) => `“${other.title}”`).join(' and ')}.` : ''
      line.hidden = !over.length
      element.hidden = view === 'kept' && !kept
    }
    // A slot is display: contents, which outranks hidden: the class leaves with it.
    for (const slot of list.querySelectorAll('[data-slot]')) {
      const shown = view === 'all' || talks.some((talk) => talk.kept && slot.contains(talk.element))
      slot.classList.toggle('contents', shown)
      slot.hidden = !shown
    }
    // On its own, a day is one column: both halls take the width, a workshop needs one row, and each talk names
    // the hall its column stood for.
    halls.classList.toggle('grid@container(--2xl)', view === 'all')
    for (const hall of list.querySelectorAll('[data-talk-hall]')) hall.classList.toggle('hidden@container(--2xl)', view === 'all')
    for (const [name, value] of [['--hall-a', '2 / 4'], ['--hall-b', '2 / 4'], ['--two-slots', 'auto']]) {
      if (view === 'kept') list.style.setProperty(name, value)
      else list.style.removeProperty(name)
    }
    const count = talks.filter((talk) => talk.kept).length, over = talks.filter((talk) => clashes(talk).length).length
    status.textContent = count ? `${count} kept${!over ? '' : over === count ? ', and they overlap' : `, ${over} of them overlap`}.` : 'Nothing kept yet.'
    none.hidden = view === 'all' || count > 0
    shownList.hidden = !none.hidden
    for (const item of views) item.setAttribute('aria-pressed', String(item.dataset.view === view))
  }

  for (const talk of talks) talk.button.addEventListener('click', () => {
    talk.kept = !talk.kept
    render()
    if (view === 'all') return
    // Under "My day" a talk let go leaves with its button, so the focus moves to the next one kept.
    const next = talks.slice(talks.indexOf(talk)).find((other) => other.kept) ?? talks.findLast((other) => other.kept)
    ;(next ? next.button : mine).focus()
  }, { signal })

  for (const item of views) item.addEventListener('click', () => {
    view = item.dataset.view
    render()
  }, { signal })

  mine.disabled = false
  for (const talk of talks) talk.button.disabled = false
  render()

  return () => {
    controller.abort()
    view = 'all'
    talks.forEach((talk, index) => { talk.kept = before[index] })
    render()
    mine.disabled = true
    for (const talk of talks) talk.button.disabled = true
  }
}
