/** What a project is called until it has a name, and what is worth doing once it is online. */
const kinds = {
  site: { name: 'my-site', next: 'Add your own domain' },
  app: { name: 'my-app', next: 'Add the variables it needs' },
  api: { name: 'my-api', next: 'Make the first key' },
}
const questions = ['what', 'where', 'repo', 'local', 'template', 'who', 'invite']

/**
 * The first minutes: one question to a screen, and beside them the project the answers are making. An answer
 * decides which question comes next, how many there are, and what the project looks like. Every answer is a
 * field of one form, so going back changes nothing that was said. Skipping keeps the answers. Deploying belongs
 * to the application: here a timer stands in for it. Returns the function that releases all of it.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const page = root.ownerDocument
  const view = page.defaultView
  const one = (selector, from = root) => from.querySelector(selector)
  const all = (selector, from = root) => [...from.querySelectorAll(selector)]
  const part = (name) => one('template').content.querySelector(`[data-part="${name}"]`).cloneNode(true)
  const out = (name, value) => { for (const place of all(`[data-out="${name}"]`)) place.textContent = value }

  const form = one('[data-form]')
  const next = one('[data-next]')
  const back = one('[data-back]')
  const skip = one('[data-skip]')
  const missing = one('[data-missing]')
  const status = one('[data-status]')
  const bar = one('[data-bar]')
  const state = one('[data-state]')
  const command = one('[data-copy-command]')
  const timers = new Set()
  const later = (run, wait) => { const timer = view.setTimeout(() => { timers.delete(timer); run() }, wait); timers.add(timer) }

  let screen = 'what'
  let deploying = false

  const answer = (name) => one(`[name="${name}"]:checked`, form)?.value
  const mails = () => [...new Set(all('[name="mail"]', form).map((field) => field.value.trim()).filter(Boolean))]
  /** The screens this set of answers leads through. What is not known yet is counted as one more question. */
  const path = () => ['what', 'where', { repo: 'repo', local: 'local' }[answer('where')] ?? 'template', 'who', ...(answer('who') === 'few' ? ['invite'] : []), 'ready']
  const name = () => (answer('where') === 'repo' && answer('repo')) || (answer('where') === 'template' && answer('template')) || kinds[answer('what')]?.name
  const team = () => (answer('who') === 'few' ? mails() : [])

  /** Draw the project the answers make so far. What was not answered stays the shape of an answer. */
  function preview() {
    const what = answer('what')
    for (const face of all('[data-face]')) face.hidden = face.dataset.face !== (what ?? '')
    out('address', name() ? `${name()}.atlas.app` : 'atlas.app')
    out('title', name() ?? 'Your project')
    out('name', name() ?? 'Your project')
    const { repo, template } = { repo: answer('repo'), template: one('[name="template"]:checked', form)?.closest('.choice').querySelector('.choice-title').textContent }
    const where = answer('where')
    const source = where === 'repo' ? (repo ? `yiching/${repo}` : 'A repository') : where === 'local' ? 'This computer' : where && (template ? `Template: ${template}` : 'A template')
    if (source) out('source', source)
    if (where) out('when', { repo: 'After every push', local: 'When you run the command', template: 'When you save' }[where])
    if (what) out('next', kinds[what].next)
    const others = team()
    out('team', others.length ? `You and ${others.length} more` : answer('who') === 'few' ? 'You and a few more' : 'You')
    const faces = one('[data-team]')
    for (const face of all('.avatar', faces).slice(1)) face.remove()
    for (const mail of others) { const face = part('person'); face.textContent = mail[0].toUpperCase(); faces.append(face) }
  }

  /** Only the templates that fit what is being made are offered; one chosen for something else is let go. */
  function offer() {
    for (const choice of all('[data-for]', form)) {
      choice.hidden = choice.dataset.for !== answer('what')
      if (choice.hidden) one('.radio', choice).checked = false
    }
  }

  function points() {
    const others = team()
    const where = answer('where')
    const lines = [
      { repo: `Atlas builds yiching/${answer('repo')} and puts it online. After that, every push does.`, local: 'What you sent goes online. Run the command again to send a change.', template: 'Your copy of the template goes online. It is yours to change from then on.' }[where],
      `It answers at ${name()}.atlas.app, over HTTPS, from 14 regions.`,
      others.length ? `${others.length > 1 ? 'Invitations go' : 'An invitation goes'} to ${others.join(' and ')}.` : 'Nobody else can change it until you invite them.',
    ]
    one('[data-plan]').replaceChildren(...lines.map((line) => { const item = part('point'); item.textContent = line; return item }))
  }

  /** Say which question this is, and of how many: an answer can add one while it is being given. */
  function count() {
    const steps = path()
    const at = steps.indexOf(screen) + 1
    const total = steps.length - 1
    one('[data-progress]').hidden = !questions.includes(screen)
    one('[data-count]').textContent = `Question ${at} of ${total}`
    bar.max = total
    bar.value = at
    bar.style.setProperty('--progress-steps', String(total))
  }

  /** Show a screen. The focus goes to its question, which is how its arrival is heard. */
  function show(id, focus = true) {
    screen = id
    offer()
    for (const each of all('[data-screen]')) each.hidden = each.dataset.screen !== id
    const at = path().indexOf(id)
    count()
    one('[data-actions]').hidden = at < 0
    back.hidden = at < 1
    next.textContent = id === 'ready' ? 'Deploy' : id === 'local' ? 'I have run it' : 'Continue'
    skip.hidden = id === 'live' || id === 'skipped'
    missing.hidden = true
    if (id === 'ready') points()
    preview()
    if (focus) {
      one(`#onboarding-${id}`).focus({ preventScroll: true })
      root.scrollIntoView({ block: 'start' })
    }
  }

  function deploy() {
    deploying = true
    next.setAttribute('aria-disabled', 'true')
    next.textContent = 'Deploying…'
    back.hidden = true
    skip.hidden = true
    state.textContent = 'Going online'
    state.classList.add('badge-info')
    status.textContent = 'Deploying.'
    later(() => {
      deploying = false
      next.removeAttribute('aria-disabled')
      state.textContent = 'Online'
      state.classList.replace('badge-info', 'badge-success')
      status.textContent = ''
      show('live')
    }, 2200)
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    if (deploying) return
    if (screen === 'ready') { deploy(); return }
    const here = one(`[data-screen="${screen}"]`)
    if (one('[data-choices]', here) && !one('.radio:checked', here)) {
      missing.textContent = 'Choose one to go on.'
      missing.hidden = false
      one('.choice:not([hidden]) .radio', here).focus()
      return
    }
    const wrong = all('[type="email"]', here).filter((field) => {
      const bad = !field.checkValidity()
      field.toggleAttribute('aria-invalid', bad)
      if (bad) field.setAttribute('aria-invalid', 'true')
      return bad
    })
    if (wrong.length) { wrong[0].focus(); return }
    show(path()[path().indexOf(screen) + 1])
  }, { signal })

  form.addEventListener('input', ({ target }) => {
    missing.hidden = true
    target.removeAttribute('aria-invalid')
    count()
    preview()
  }, { signal })
  back.addEventListener('click', () => show(path()[path().indexOf(screen) - 1]), { signal })
  let left = 'what'
  skip.addEventListener('click', () => { left = screen; show('skipped') }, { signal })
  one('[data-resume]').addEventListener('click', () => show(left), { signal })

  command.addEventListener('click', async () => {
    const said = one('.snippet-status')
    try { await view.navigator.clipboard.writeText(one('.snippet-command').textContent); said.textContent = 'Copied' }
    catch { view.getSelection().selectAllChildren(one('.snippet-command')); said.textContent = '' }
    later(() => { said.textContent = '' }, 2000)
  }, { signal })

  show('what', false)

  return () => {
    controller.abort()
    for (const timer of timers) view.clearTimeout(timer)
  }
}
