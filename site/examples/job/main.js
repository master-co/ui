/**
 * An application with nowhere to send to. The rules are in the markup, `required` and `type="email"`, and the
 * browser would answer them in a bubble that lies over the field's own error, so the module turns that off and
 * shows the errors itself: on a refused send, with focus on the first wrong field, and when a field is left wrong.
 * It adds what the browser cannot check, the file's type and size, and turns the button on. A valid application
 * is swapped for what was sent, with a way back that has kept every field. It also takes the phone's bar away
 * once the form is in view. Nothing leaves the page: sending is the application's.
 * Returns the function that stops it and puts the form back.
 */
const LARGEST = 10

export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const apply = root.querySelector('#job-apply')
  const ask = apply.querySelector('[data-job-ask]')
  const done = apply.querySelector('[data-job-done]')
  const bar = root.querySelector('[data-job-bar]')
  const form = ask.querySelector('form')
  const send = form.querySelector('[data-job-send]')
  const { name, email, resume, answer } = form.elements
  const fields = [name, email, resume, answer]
  const errorOf = control => form.querySelector(`#${control.dataset.error}`)
  const nothing = errorOf(resume).textContent

  /** What is wrong with the file, and how to put it right; nothing when it can be sent. */
  const fileProblem = () => {
    const file = resume.files[0]
    if (!file) return nothing
    if (file.type !== 'application/pdf') return 'This file is not a PDF. Export it as one and choose it again.'
    const size = Math.ceil(file.size / 1024 / 1024 * 10) / 10
    return size > LARGEST ? `This file is ${size} MB. The limit is ${LARGEST} MB.` : ''
  }

  /** Whether a field can be sent. A space satisfies `required`, so a name and an answer are read without theirs. */
  const wrong = control => control === resume ? Boolean(fileProblem()) : !control.validity.valid || !control.value.trim()

  /** Shows a field's error or takes it away. Its id is in aria-describedby only while it shows. */
  const mark = (control, invalid) => {
    const ids = (control.getAttribute('aria-describedby') ?? '').split(' ').filter(id => id && id !== control.dataset.error)
    if (invalid) ids.push(control.dataset.error)
    if (ids.length) control.setAttribute('aria-describedby', ids.join(' '))
    else control.removeAttribute('aria-describedby')
    if (invalid) control.setAttribute('aria-invalid', 'true')
    else control.removeAttribute('aria-invalid')
  }

  const check = (control) => {
    const invalid = wrong(control)
    if (control === resume) errorOf(resume).textContent = fileProblem() || nothing
    mark(control, invalid)
    return invalid
  }

  for (const control of fields) {
    // An error first comes when a field is left, not while it is being typed in, and goes as soon as it is put right.
    control.addEventListener('change', () => check(control), { signal })
    control.addEventListener('input', () => {
      if (!wrong(control) || control.matches(':user-invalid')) check(control)
    }, { signal })
  }

  // The bar leads to the form, so it leaves when any of the form is in view, and stays away once the form is sent.
  let arrived = false
  const lead = () => { bar.hidden = arrived || !done.hidden }
  const watch = new IntersectionObserver((entries) => {
    arrived = entries.at(-1).isIntersecting
    lead()
  })
  watch.observe(apply)

  /** The region is named by the heading that shows. */
  const show = (sent) => {
    ask.hidden = sent
    done.hidden = !sent
    apply.setAttribute('aria-labelledby', sent ? 'job-done-title' : 'job-apply-title')
    lead()
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const [first] = fields.filter(check)
    if (first) return first.focus()
    const written = { name: name.value.trim(), email: email.value.trim(), resume: resume.files[0].name }
    // What was typed is set as text, never as markup.
    for (const slot of done.querySelectorAll('[data-job-value]')) slot.textContent = written[slot.dataset.jobValue]
    show(true)
    done.querySelector('#job-done-title').focus()
  }, { signal })

  done.querySelector('[data-job-change]').addEventListener('click', () => {
    show(false)
    name.focus()
  }, { signal })

  form.noValidate = true
  send.disabled = false

  return () => {
    controller.abort()
    watch.disconnect()
    arrived = false
    form.noValidate = false
    send.disabled = true
    for (const control of fields) mark(control, false)
    errorOf(resume).textContent = nothing
    show(false)
  }
}
