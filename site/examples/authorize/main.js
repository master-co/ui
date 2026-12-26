const wait = () => new Promise((resolve) => { setTimeout(resolve, 700) })

/**
 * App authorization: a form with two answers, and a sentence that says what one of them would give away.
 *
 * The form works without this script: both buttons submit it, and the server reads `decision`, `workspace` and
 * `scope`. The script writes the sentence again after each change, and answers in place of the form, where a product
 * sends the browser back to the application.
 *
 * `decide` receives `{ decision, workspace, scopes }`. When it throws, nothing was given, and the page says so.
 * Returns the function that stops the example and puts the question back.
 */
export function mount(root, { decide = wait, revoke = wait } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-authorize-${name}]`)
  const form = find('form')
  const outcome = find('outcome')
  const views = { ask: 'authorize-title', allowed: 'authorize-allowed', refused: 'authorize-refused' }

  const show = (view, focus = true) => {
    for (const name of Object.keys(views)) find(name).hidden = name !== view
    root.setAttribute('aria-labelledby', views[view])
    if (focus) root.querySelector(`#${views[view]}`).focus()
  }

  /** What a yes would mean, from the boxes and the workspace: "Dunlin will read deployments in Personal, and change nothing." */
  function sentence() {
    const read = find('people').checked ? 'read deployments and names' : 'read deployments'
    const where = form.elements.workspace.value
    if (!find('notes').checked) return `${read} in ${where}, and change nothing.`
    return find('people').checked ? `${read}, and publish release notes, in ${where}.` : `${read} and publish release notes in ${where}.`
  }

  function draw() {
    for (const place of root.querySelectorAll('[data-authorize-where]')) place.textContent = form.elements.workspace.value
    // Written only when it differs, since a status that is written again is read again.
    const words = `Dunlin will ${sentence()}`
    if (outcome.textContent !== words) outcome.textContent = words
    find('recap').textContent = `It can ${sentence()}`
  }

  /** The pressed button waits and keeps the focus. The other one rests as well, so that only one answer is sent. */
  async function send(button, work, failure, line) {
    if (root.querySelector('[aria-busy="true"]')) return false
    const spinner = Object.assign(document.createElement('span'), { className: 'spinner spinner-inline', ariaHidden: 'true' })
    line.textContent = ''
    button.setAttribute('aria-busy', 'true')
    button.prepend(spinner)
    try {
      await work()
      return !signal.aborted
    } catch {
      if (!signal.aborted) line.textContent = failure
      return false
    } finally {
      spinner.remove()
      button.removeAttribute('aria-busy')
    }
  }

  form.addEventListener('change', draw, { signal })

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    // Enter in a box presses the first button, which is Refuse.
    const button = event.submitter ?? form.querySelector('[value="refuse"]')
    const decision = button.value
    const data = new FormData(form)
    const done = await send(button, () => decide({ decision, workspace: data.get('workspace'), scopes: ['deployments:read', ...data.getAll('scope')] }), 'That did not go through, so Dunlin has no access. Try again in a moment.', find('error'))
    if (!done) return
    find('got').textContent = 'It was told that you refused and nothing else: not your name, not your address, and not which workspaces you have.'
    show(decision === 'allow' ? 'allowed' : 'refused')
  }, { signal })

  find('undo').addEventListener('click', async ({ currentTarget }) => {
    if (!await send(currentTarget, revoke, 'That did not go through, so Dunlin still has access. Try again in a moment.', find('stuck'))) return
    find('got').textContent = 'You took it back, and its key stopped working. What it had read by then it may still have.'
    show('refused')
  }, { signal })

  find('again').addEventListener('click', () => show('ask'), { signal })
  draw()

  return () => {
    controller.abort()
    form.reset()
    draw()
    for (const name of ['error', 'stuck', 'got']) find(name).textContent = ''
    show('ask', false)
  }
}
