const wait = (time = 900) => new Promise((resolve) => { setTimeout(resolve, time) })

/** Stands in for the server that knows the password: here one of eight characters or more is the right one. */
async function checkAndClose({ password }) {
  await wait()
  if (password !== null && password.length < 8) throw new DOMException('Wrong password', 'NotAllowedError')
}

/**
 * Delete account: a page whose choices write its consequences, and thirty days to take them back.
 *
 * Whoever owns the shared workspace afterwards decides where its line stands, under what goes or under what stays. The
 * password or a passkey says that it is them. Nothing asks twice, since the account can be opened again until it is
 * erased.
 *
 * `close` receives `{ owner, password }`, where `password` is null after a passkey, and rejects with
 * `NotAllowedError` when the password is wrong. `askDevice` stands in for `navigator.credentials.get()`, `prepare` for
 * the job that gathers the copy, `reopen` for the button that keeps the account, and `tell` for the answer to the one
 * question. Returns the function that stops the example and puts the page back.
 */
export function mount(root, { close = checkAndClose, askDevice = wait, prepare = () => wait(1600), reopen = wait, tell = async () => {} } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-delete-${name}]`)
  const form = find('form')
  const owner = find('owner')
  const password = find('password')
  const hint = find('hint')
  const status = find('status')
  const workspace = find('workspace')
  const arrived = { hint: hint.textContent, line: workspace.textContent, wrong: find('wrong').textContent, end: find('end').innerHTML, copy: find('copy').textContent }
  const views = { ask: 'delete-account-title', done: 'delete-account-done', kept: 'delete-account-kept' }
  let known = false

  const show = (view, focus = true) => {
    for (const name of Object.keys(views)) find(name).hidden = name !== view
    root.setAttribute('aria-labelledby', views[view])
    if (focus) root.querySelector(`#${views[view]}`).focus()
  }

  const first = () => owner.value.split(' ')[0]

  /** The shared workspace is one line, and the choice moves it: it stays with its new owner, or goes with the rest. */
  function draw() {
    const goes = owner.value === 'nobody'
    find(goes ? 'goes' : 'stays').append(workspace)
    workspace.classList.toggle('bullets-off', goes)
    workspace.textContent = goes ? 'Atlas Labs and its 12 projects' : owner.value ? `Atlas Labs and its 12 projects, with ${first()} as its owner` : arrived.line
    hint.textContent = goes
      ? 'The other four are told today, and can take it over until then.'
      : owner.value ? `${first()} is told today, and adds a card before Friday 1 January.` : arrived.hint
  }

  const mark = (field, wrong) => { if (wrong) field.setAttribute('aria-invalid', 'true'); else field.removeAttribute('aria-invalid') }

  function prove(is) {
    known = is
    find('unknown').hidden = is
    find('known').hidden = !is
    if (is) password.value = ''
    mark(password, false)
  }

  /** The button waits and keeps the focus. Answers whether the work was done, or the error that stopped it. */
  async function during(button, work) {
    const spinner = Object.assign(document.createElement('span'), { className: 'spinner spinner-inline', ariaHidden: 'true' })
    button.setAttribute('aria-busy', 'true')
    button.prepend(spinner)
    try {
      await work()
      return { done: true }
    } catch (error) { return { done: false, error } } finally {
      spinner.remove()
      button.removeAttribute('aria-busy')
    }
  }
  const busy = () => form.querySelector('.btn-primary[aria-busy="true"], [data-delete-passkey][aria-busy="true"]')

  owner.addEventListener('change', () => {
    mark(owner, false)
    draw()
    status.textContent = `${workspace.textContent}: ${owner.value === 'nobody' ? 'goes' : 'stays'}. ${hint.textContent}`
  }, { signal })
  password.addEventListener('input', () => mark(password, false), { signal })

  find('passkey').addEventListener('click', async ({ currentTarget }) => {
    if (busy()) return
    const icon = currentTarget.querySelector('.icon')
    icon.toggleAttribute('hidden', true)
    status.textContent = 'Confirm on your device.'
    const { done } = await during(currentTarget, askDevice)
    if (signal.aborted) return
    icon.toggleAttribute('hidden', false)
    if (!done) {
      status.textContent = 'Your device did not confirm it. Try again, or type your password.'
      return
    }
    prove(true)
    form.querySelector('[type="submit"]').focus()
    status.textContent = 'Confirmed with your passkey.'
  }, { signal })

  find('prepare').addEventListener('click', copy, { signal })
  async function copy({ currentTarget: button }) {
    if (button.getAttribute('aria-busy') === 'true') return
    find('copy').textContent = 'Gathering it. You can go on.'
    const bar = Object.assign(document.createElement('progress'), { className: 'progress file-progress', ariaLabel: 'Gathering your data' })
    find('file').append(bar)
    button.setAttribute('aria-busy', 'true')
    let ready = true
    try { await prepare() } catch { ready = false }
    if (signal.aborted) return
    bar.remove()
    button.removeAttribute('aria-busy')
    if (!ready) {
      find('copy').textContent = 'That did not work. Try again.'
      status.textContent = 'The copy was not made. Try again.'
      return
    }
    const link = find('ready').content.querySelector('a').cloneNode(true)
    const focused = document.activeElement === button
    button.replaceWith(link)
    if (focused) link.focus()
    find('copy').textContent = 'Ready, 48 MB, until 24 January'
    status.textContent = 'atlas-yiching.zip is ready to download.'
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (busy()) return
    find('error').textContent = ''
    find('wrong').textContent = arrived.wrong
    mark(owner, !owner.value)
    mark(password, !known && !password.value)
    const wrong = form.querySelector('[aria-invalid="true"]')
    if (wrong) return wrong.focus()
    const { done, error } = await during(form.querySelector('[type="submit"]'), () => close({ owner: owner.value, password: known ? null : password.value }))
    if (signal.aborted) return
    if (!done) {
      if (error?.name !== 'NotAllowedError') {
        find('error').textContent = 'That did not go through, so your account is still open. Try again in a moment.'
        return
      }
      find('wrong').textContent = 'That is not your password, so nothing has happened. Type it again.'
      mark(password, true)
      return password.select()
    }
    const given = owner.value !== 'nobody'
    find('after').textContent = given ? `${owner.value} owns Atlas Labs from today.` : 'Atlas Labs goes on the same day, unless one of the other four takes it over.'
    find('return').textContent = given ? `${owner.value} owns Atlas Labs now, and you are an admin there. Ask ${first()} if you want it back.` : 'Atlas Labs and its 12 projects are online again, and you are its owner.'
    show('done')
  }, { signal })

  find('back').addEventListener('click', async ({ currentTarget }) => {
    if (currentTarget.getAttribute('aria-busy') === 'true') return
    find('stuck').textContent = ''
    const { done } = await during(currentTarget, () => reopen())
    if (signal.aborted) return
    if (done) show('kept')
    else find('stuck').textContent = 'That did not go through, so your account is still closed. Try again in a moment.'
  }, { signal })

  find('why').addEventListener('submit', async (event) => {
    event.preventDefault()
    const reason = event.target.elements.reason.value.trim()
    if (!reason) return
    await tell(reason)
    if (signal.aborted) return
    find('why').hidden = true
    find('thanks').hidden = false
    find('thanks').focus()
  }, { signal })

  function reset() {
    form.reset()
    find('why').reset()
    find('why').hidden = false
    find('thanks').hidden = true
    prove(false)
    mark(owner, false)
    draw()
    for (const name of ['error', 'stuck', 'status', 'after', 'return']) find(name).textContent = ''
    find('end').innerHTML = arrived.end
    find('copy').textContent = arrived.copy
    find('file').querySelector('progress')?.remove()
  }

  find('again').addEventListener('click', () => {
    reset()
    find('prepare').addEventListener('click', copy, { signal })
    show('ask')
  }, { signal })

  return () => {
    controller.abort()
    reset()
    show('ask', false)
  }
}
