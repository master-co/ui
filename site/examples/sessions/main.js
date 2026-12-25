/**
 * Active sessions: a list a server wrote, and the ways a device leaves it.
 *
 * Signing out one device needs no question: it can sign in again. All the others at once does, since a script may be
 * among them. The row that looks unfamiliar asks instead: "It was me" turns it into a row as the others are, and
 * "It was not" signs it out and opens what to do next, because a password somebody else has is not made safe by that.
 * The focus never moves onto that question by itself: a second press of Enter would answer it.
 *
 * `signOut` receives the ids of the devices. Nothing is sent anywhere here.
 * Returns the function that stops the example and puts the list back as it arrived.
 */
export function mount(root, { signOut = async (ids) => { void ids } } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const list = root.querySelector('[data-sessions-list]')
  const status = root.querySelector('[data-sessions-status]')
  const error = root.querySelector('[data-sessions-error]')
  const dialog = root.querySelector('[data-sessions-all]')
  const after = root.querySelector('[data-sessions-after]')
  const heading = root.querySelector('#sessions-others-title')
  const arrived = list.innerHTML
  const nameOf = (row) => row.querySelector('[data-session-name]').textContent

  const say = (words) => { status.textContent = words }

  /** The count on both buttons, and what stands in place of an empty list. */
  function draw() {
    const count = list.children.length
    for (const place of root.querySelectorAll('[data-sessions-count]')) place.textContent = count
    root.querySelector('[data-sessions-everyone]').hidden = count < 2
    root.querySelector('[data-sessions-some]').hidden = !count
    root.querySelector('[data-sessions-none]').hidden = count > 0
  }

  /** Devices leave the list, once the server let them go. Answers whether it did. */
  async function leave(rows, words) {
    error.textContent = ''
    try { await signOut(rows.map((row) => row.dataset.session)) } catch {
      if (!signal.aborted) error.textContent = 'Nothing was signed out. Check your connection and try again.'
      return false
    }
    if (signal.aborted) return false
    for (const row of rows) row.remove()
    draw()
    say(words)
    return true
  }

  /** The unfamiliar row becomes an ordinary one. */
  function trust(row) {
    row.querySelector('.icon-frame').classList.remove('icon-frame-warning')
    const button = Object.assign(document.createElement('button'), { type: 'button', className: 'btn btn-quiet btn-sm btn-hang-end', textContent: 'Sign out' })
    button.dataset.sessionsOut = ''
    button.append(Object.assign(document.createElement('span'), { className: 'sr-only', textContent: ` ${nameOf(row)}` }))
    row.querySelector('.list-end').replaceWith(Object.assign(document.createElement('span'), { className: 'list-end' }))
    row.querySelector('.list-end').append(button)
    button.focus()
    say('Thank you. Sign-ins from São Paulo raise no question from now on.')
  }

  list.addEventListener('click', async (event) => {
    const button = event.target.closest('button')
    const row = button?.closest('[data-session]')
    if (!row) return
    if ('sessionsMine' in button.dataset) return trust(row)
    const asked = 'sessionsNotMine' in button.dataset
    const outs = [...list.querySelectorAll('[data-sessions-out]')]
    const at = outs.indexOf(button)
    if (!await leave([row], `${nameOf(row)} is signed out.`)) return
    if (asked) after.hidden = false
    ;(asked ? after.querySelector('h3') : outs[at + 1] ?? outs[at - 1] ?? heading).focus()
  }, { signal })

  root.querySelector('[data-sessions-confirm]').addEventListener('click', async () => {
    dialog.close()
    const rows = [...list.children]
    if (await leave(rows, `${rows.length} devices are signed out. You are still signed in here.`)) heading.focus()
  }, { signal })

  return () => {
    controller.abort()
    dialog.close()
    list.innerHTML = arrived
    after.hidden = true
    draw()
    say('')
    error.textContent = ''
  }
}
