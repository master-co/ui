const wait = () => new Promise((resolve) => { setTimeout(resolve, 900) })

/**
 * Cancel plan: one page, one button, and a way back for as long as there is one.
 *
 * The page itself is the confirmation, since it says every consequence with its date, so no dialog asks again. What
 * the script adds is the wait for the server and the answer in place of the form, whose heading takes the focus.
 *
 * `cancel` receives the reason, which may be empty, and `resume` takes the cancellation back. One that throws leaves
 * things as they were and says so. Returns the function that stops the example.
 */
export function mount(root, { cancel = wait, resume = wait } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-cancel-${name}]`)
  const views = { form: 'cancel-plan-title', done: 'cancel-plan-done', kept: 'cancel-plan-kept' }

  const show = (view) => {
    for (const name of Object.keys(views)) find(name).hidden = name !== view
    root.setAttribute('aria-labelledby', views[view])
    root.querySelector(`#${views[view]}`).focus()
  }

  // Each view has its own line for a failure: the other one is hidden, and would tell nobody.
  const send = async (button, work, view, line, failure) => {
    if (button.ariaBusy === 'true') return
    const spinner = Object.assign(document.createElement('span'), { className: 'spinner spinner-inline', ariaHidden: 'true' })
    button.ariaBusy = 'true'
    button.prepend(spinner)
    line.textContent = ''
    try {
      await work()
      if (!signal.aborted) show(view)
    } catch {
      line.textContent = failure
    } finally {
      spinner.remove()
      button.ariaBusy = null
    }
  }

  find('form').addEventListener('submit', (event) => {
    event.preventDefault()
    send(event.target.querySelector('[type=submit]'), () => cancel(event.target.elements.reason.value.trim()), 'done', find('error'), 'That did not go through, so Pro is not canceled. Try again in a moment.')
  }, { signal })
  find('back').addEventListener('click', ({ currentTarget }) => send(currentTarget, resume, 'kept', find('stuck'), 'That did not go through, so Pro still ends on 31 December. Try again in a moment.'), { signal })
  // Stands in for the page the link leads to, such as billing: nothing was sent, and the answer says so.
  find('keep').addEventListener('click', (event) => {
    event.preventDefault()
    show('kept')
  }, { signal })
  find('again').addEventListener('click', () => show('form'), { signal })

  return () => controller.abort()
}
