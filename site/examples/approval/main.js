/**
 * One request and one answer. Approving is a single press that can be taken back; sending back asks for a reason
 * first and is not sent without one. The badge, the list of who decides and the foot are drawn from one state, so
 * they always tell the same story. Returns the function that stops it.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (selector) => root.querySelector(selector)
  const reason = find('[data-reason]')
  const field = reason.elements.reason
  const names = ['waiting', 'approved', 'returned']
  const badges = [...find('[data-badges]').content.children]
  const clock = () => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(new Date())

  const texts = {
    waiting: () => ({ you: 'Your turn since 23 December.', next: 'Pays the invoice once you approve.' }),
    approved: () => ({ you: `Approved today at ${clock()}.`, next: 'Pays the invoice next.', answer: 'You approved $1,840. Ji-hoon Park pays the invoice next.' }),
    returned: () => ({ you: `Sent back today at ${clock()}. “${field.value.trim()}”`, next: 'Hears nothing yet.', answer: 'You sent it back. Seo-yeon Kim can change it and ask again.' }),
  }

  function draw(state) {
    const text = texts[state]()
    const badge = badges[names.indexOf(state)].cloneNode(true)
    badge.dataset.badge = ''
    find('[data-badge]').replaceWith(badge)
    // The step after the last finished one is the current one, and a step that was refused says so in its mark.
    const [you, next] = [find('[data-you]'), find('[data-next]')]
    you.classList.toggle('steps-item-danger', state === 'returned')
    ;(state === 'approved' ? next : you).setAttribute('aria-current', 'step')
    ;(state === 'approved' ? you : next).removeAttribute('aria-current')
    find('[data-you-line]').textContent = text.you
    find('[data-next-line]').textContent = text.next
    find('[data-ask]').hidden = state !== 'waiting'
    reason.hidden = true
    find('[data-answer]').hidden = state === 'waiting'
    if (text.answer) {
      find('[data-answer-line]').textContent = text.answer
      find('[data-answer-line]').focus()
    }
  }

  // Here the application sends the answer, and draws it once the server has taken it.
  find('[data-approve]').addEventListener('click', () => draw('approved'), { signal })

  find('[data-send-back]').addEventListener('click', () => {
    find('[data-ask]').hidden = true
    reason.hidden = false
    // The form is taller than the row of buttons it replaces, so its own buttons come into view with it.
    reason.scrollIntoView({ block: 'nearest' })
    field.focus({ preventScroll: true })
  }, { signal })

  const cancel = () => {
    field.removeAttribute('aria-invalid')
    draw('waiting')
    find('[data-send-back]').focus()
  }
  find('[data-cancel]').addEventListener('click', cancel, { signal })
  reason.addEventListener('keydown', (event) => event.key === 'Escape' && cancel(), { signal })

  field.addEventListener('input', () => field.value.trim() && field.removeAttribute('aria-invalid'), { signal })
  reason.addEventListener('submit', (event) => {
    event.preventDefault()
    if (!field.value.trim()) {
      field.setAttribute('aria-invalid', 'true')
      return field.focus()
    }
    draw('returned')
  }, { signal })

  find('[data-undo]').addEventListener('click', (event) => {
    // It stands where Approve stood, so the second press of a double click lands on it. That is not an answer.
    if (event.detail > 1) return
    draw('waiting')
    // The reason stays written, in case it is only being corrected.
    find('[data-status]').textContent = 'Your answer is taken back. The request waits for you again.'
    find('[data-approve]').focus()
  }, { signal })

  return () => controller.abort()
}
