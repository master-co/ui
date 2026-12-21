import { password as reveal } from '@master/ui/behaviors/password.js'

/**
 * Choosing a new password, with no account to change. The browser checks each field: `required` and
 * `minlength="12"` are the rules, the rule about the reader's own name is a custom validity, and the second
 * field is held to the first with another, so one mechanism reports them all. This module turns the button on,
 * ticks each rule under the field as it is met, moves the strength meter and says its word, names each error
 * from its field while it shows, and on a valid submit clears both passwords and shows the result. The button
 * that shows the password is the library's `password` behavior. The passwords are never logged, stored or put
 * in a URL. Changing the account is the application's.
 * Returns the function that stops it, clears the fields and puts the form back.
 */

/** What the reader may not build the password from: here the two halves of the address the card names. */
const own = /yiching|atlaslabs/i

/** The words of the meter's four steps. Nothing is said of an empty field. */
const words = ['', 'Weak', 'Fair', 'Good', 'Strong']

/**
 * A strength from 0 to 4, for the demo, by length alone: a password that breaks a rule is weak, one that meets
 * them is fair, and 16 and 20 characters are a step each. An application takes this from its server's policy or
 * from a vetted estimator.
 */
function strength(value, allowed) {
  const length = Array.from(value).length
  if (!length) return 0
  if (!allowed) return 1
  return 2 + Number(length >= 16) + Number(length >= 20)
}

export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const ask = root.querySelector('[data-reset-ask]')
  const form = ask.querySelector('.form')
  const { password, confirm } = form.elements
  const send = form.querySelector('.btn-primary')
  const result = root.querySelector('[data-reset-result]')
  const title = result.querySelector('[data-reset-result-title]')
  const fields = [password, confirm]
  const meter = form.querySelector('[data-reset-strength]')
  const word = form.querySelector('[data-reset-strength-word]')
  const status = form.querySelector('[data-reset-status]')
  const error = root.querySelector(`#${password.dataset.error}`)
  const short = error.textContent.trim()
  const rules = [
    { item: form.querySelector('[data-reset-rule="length"]'), met: value => Array.from(value).length >= 12 },
    { item: form.querySelector('[data-reset-rule="own"]'), met: value => value !== '' && !own.test(value) },
  ]
  const hide = reveal(form.querySelector('.input-group-reveal'))
  let said = 0

  /**
   * A field's error is read with the field only while it shows: its id joins aria-describedby, after the hint,
   * when the browser reports the field, and leaves when the value is valid again.
   */
  const describe = (control, invalid) => {
    const ids = (control.getAttribute('aria-describedby') ?? '').split(' ').filter(id => id && id !== control.dataset.error)
    if (invalid) ids.push(control.dataset.error)
    if (ids.length) control.setAttribute('aria-describedby', ids.join(' '))
    else control.removeAttribute('aria-describedby')
  }
  const reported = (control) => !control.validity.valid && control.matches(':user-invalid')

  /** What the browser's own bubble says is what the line under the field says: one error has one wording. */
  const mismatch = root.querySelector(`#${confirm.dataset.error}`).textContent.trim()

  /** The second field is valid only while it repeats the first. An empty one is left to `required`. */
  const compare = () => {
    confirm.setCustomValidity(confirm.value && confirm.value !== password.value ? mismatch : '')
    describe(confirm, reported(confirm))
  }

  /**
   * Ticks the rules, moves the meter and holds the field to the rule the browser has no attribute for. The
   * count and the word are said a second after the typing stops, not at each key.
   */
  const rate = () => {
    const { value } = password
    const met = rules.filter((rule) => {
      const ok = rule.met(value)
      rule.item.classList.toggle('bullets-off', !ok)
      rule.item.firstElementChild.textContent = ok ? 'Met: ' : 'Not met: '
      return ok
    }).length
    const level = strength(value, met === rules.length)
    meter.value = level
    meter.setAttribute('aria-valuetext', words[level] || 'Nothing typed')
    word.textContent = words[level]
    // One error has one wording: the line under the field says what the browser's bubble says.
    const named = value !== '' && own.test(value)
    error.textContent = named ? 'Leave your name and your email address out of it.' : short
    password.setCustomValidity(named ? error.textContent : '')
    clearTimeout(said)
    said = setTimeout(() => {
      status.textContent = value ? `${met} of ${rules.length} rules met. Strength: ${words[level].toLowerCase()}.` : ''
    }, 1000)
  }
  password.addEventListener('input', rate, { signal })

  for (const control of fields) {
    control.addEventListener('invalid', () => describe(control, true), { signal })
    // Either field can end the mismatch, so both compare; an error that no longer holds leaves at once.
    control.addEventListener('input', compare, { signal })
    for (const type of ['input', 'change', 'blur']) control.addEventListener(type, () => describe(control, reported(control)), { signal })
  }

  const show = (done) => {
    ask.hidden = done
    result.hidden = !done
  }

  /** Empties both passwords and everything that was said about them. */
  const clear = () => {
    form.reset()
    confirm.setCustomValidity('')
    rate()
    clearTimeout(said)
    status.textContent = ''
    for (const control of fields) describe(control, false)
  }

  // A submit event means every constraint passed, the match among them; an invalid form never gets here.
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    clear()
    show(true)
    title.focus()
  }, { signal })

  rate()
  send.disabled = false

  return () => {
    controller.abort()
    hide()
    send.disabled = true
    clear()
    show(false)
  }
}
