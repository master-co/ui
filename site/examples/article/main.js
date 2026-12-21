import { copy } from '@master/ui/behaviors/copy.js'

/**
 * An article is whole without this module: the words, the contents, the notes and their ways back are markup,
 * and the contents mark the section in view by themselves where the browser can. The module adds three things
 * that need a script. It gives the two copy buttons their clipboard, the block of code and the article's
 * address. It shows the Share button only where the browser has a share sheet to open, and opens it. And it
 * answers the subscription form: the browser checks the address, the error is read with the field only while
 * it shows, and a valid address gets the line that says a confirmation is on its way. Nothing leaves the page:
 * sending that email is the application's.
 * Returns the function that stops it and puts the markup back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller

  const copies = [...root.querySelectorAll('.copy')].map(button => copy(button, { refused: 'Not copied. Press Ctrl+C to copy what is selected.' }))

  // The share sheet is the system's: the button stays out of the page where there is none to open.
  const share = root.querySelector('[data-article-share]')
  const link = share.previousElementSibling.querySelector('.copy')
  const shared = { title: root.querySelector('h1').textContent, url: link.value }
  if (navigator.share && (!navigator.canShare || navigator.canShare(shared))) {
    share.hidden = false
    // Closing the sheet without choosing rejects the promise; that is an answer, not an error.
    share.addEventListener('click', () => { navigator.share(shared).catch(() => {}) }, { signal })
  }

  const form = root.querySelector('[data-article-form]')
  const email = form.elements.email
  const done = root.querySelector('[data-article-done]')
  const address = root.querySelector('[data-article-address]')
  const change = root.querySelector('[data-article-change]')

  /** The field is described by its hint, and by its error instead while the error is what shows. */
  const describe = (invalid) => email.setAttribute('aria-describedby', invalid ? email.dataset.error : email.dataset.hint)
  email.addEventListener('invalid', () => describe(true), { signal })
  for (const type of ['input', 'change', 'blur']) {
    email.addEventListener(type, () => describe(!email.validity.valid && email.matches(':user-invalid')), { signal })
  }

  const show = (subscribed) => {
    form.hidden = subscribed
    done.hidden = !subscribed
  }

  // A submit event means the address passed; an invalid form never gets here.
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    show(true)
    // Written after the line is shown, as text and never as markup, so the status announces it.
    address.textContent = email.value.trim()
    change.focus()
  }, { signal })

  change.addEventListener('click', () => {
    show(false)
    email.focus()
    email.select()
  }, { signal })

  return () => {
    controller.abort()
    for (const stop of copies) stop()
    share.hidden = true
    describe(false)
    show(false)
  }
}
