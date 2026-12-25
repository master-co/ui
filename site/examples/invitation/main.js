/**
 * Invitation: one question, and the answer in its place.
 *
 * Accepting waits for the server, since a seat is taken and the link may have been withdrawn; declining does too, and
 * can be taken back while the link works. Each answer has a heading of its own, which takes the focus.
 *
 * `accept` and `decline` stand in for the server. One that throws leaves the invitation where it was, says which answer
 * was not given, and gives the buttons back. Returns the function that stops the example.
 */
const wait = () => new Promise((resolve) => { setTimeout(resolve, 700) })

export function mount(root, { accept = wait, decline = wait } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-invitation-${name}]`)
  const views = { ask: 'invitation-title', joined: 'invitation-joined', declined: 'invitation-declined' }
  const buttons = [find('accept'), find('decline')]

  const show = (view) => {
    for (const name of Object.keys(views)) find(name).hidden = name !== view
    root.setAttribute('aria-labelledby', views[view])
    root.querySelector(`#${views[view]}`).focus()
  }

  // Both buttons rest while one is working, but stay in the tab order: a disabled button would lose the focus.
  const answer = (button, send, view, failure) => button.addEventListener('click', async () => {
    if (buttons.some((each) => each.ariaBusy === 'true')) return
    const spinner = Object.assign(document.createElement('span'), { className: 'spinner spinner-inline', ariaHidden: 'true' })
    find('error').textContent = ''
    button.ariaBusy = 'true'
    button.prepend(spinner)
    try {
      await send()
      if (!signal.aborted) show(view)
    } catch {
      find('error').textContent = failure
    } finally {
      spinner.remove()
      button.ariaBusy = null
    }
  }, { signal })

  answer(find('accept'), accept, 'joined', 'That did not go through, so you have not joined yet. Try again in a moment.')
  answer(find('decline'), decline, 'declined', 'That did not go through, so you have not declined yet. Try again in a moment.')
  find('again').addEventListener('click', () => show('ask'), { signal })

  return () => controller.abort()
}
