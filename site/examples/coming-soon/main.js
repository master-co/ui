/**
 * One field and its answer. The browser checks the address and the page says what is wrong: the error is read
 * with the field only while it shows. A valid address gets the sentence that says what will happen with it, in
 * the field's own place, and a way back to correct it. Nothing leaves the page: keeping the address is the
 * application's.
 * Returns the function that stops it and puts the form back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const form = root.querySelector('[data-soon-form]')
  const email = form.elements.email
  const done = root.querySelector('[data-soon-done]')
  const address = root.querySelector('[data-soon-address]')
  const answer = root.querySelector('[data-soon-answer]')
  const change = root.querySelector('[data-soon-change]')

  const describe = invalid => email.setAttribute('aria-describedby', invalid ? email.dataset.error : email.dataset.hint)
  // The browser's own bubble would cover the error under the field, so the field takes the focus instead.
  email.addEventListener('invalid', (event) => {
    event.preventDefault()
    describe(true)
    email.focus()
  }, { signal })
  for (const type of ['input', 'change', 'blur']) {
    email.addEventListener(type, () => describe(!email.validity.valid && email.matches(':user-invalid')), { signal })
  }

  const show = (kept) => {
    form.hidden = kept
    done.hidden = !kept
  }

  // A submit event means the address passed; an invalid form never gets here.
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    // Written as text and never as markup. The sentence takes the focus the button had, so it is read once.
    address.textContent = email.value.trim()
    show(true)
    answer.focus()
  }, { signal })

  change.addEventListener('click', () => {
    show(false)
    email.focus()
    email.select()
  }, { signal })

  return () => {
    controller.abort()
    describe(false)
    show(false)
  }
}
