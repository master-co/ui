/**
 * A sign-up with nowhere to send to. The module turns the button on, answers an address that cannot be right in
 * words of its own beside the field, and on a good one puts the next step in the form's place, with a way back.
 * The browser's own message would float over the letter beside the form, so the form is `novalidate` and the rule
 * is the browser's own for `type="email"` plus one: a domain has a dot in it.
 * Nothing leaves the page: sending the link is the application's.
 * Returns the function that stops it and puts the form back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const ask = root.querySelector('[data-newsletter-ask]')
  const done = root.querySelector('[data-newsletter-done]')
  const title = done.querySelector('[data-newsletter-done-title]')
  const address = done.querySelector('[data-newsletter-address]')
  const form = ask.querySelector('form')
  const field = form.elements.email
  const error = form.querySelector('.field-error')
  const send = form.querySelector('.btn')

  /** What is wrong with an address, in words that say how to put it right; nothing when it can be right. */
  const problem = (value) => {
    if (!value) return 'Enter your email address.'
    if (!value.includes('@')) return `“${value}” has no @. An address looks like you@company.com.`
    if (/\s/.test(value)) return 'Take the space out: an address has none.'
    const domain = value.split('@').pop()
    if (!domain) return 'Add what comes after the @, such as company.com.'
    if (!/[^.]\.[^.]+$/.test(domain)) return `“${domain}” is missing its ending, such as .com.`
    return field.validity.typeMismatch ? 'This does not look like an address. Check it for a stray character.' : ''
  }

  /** The error replaces the hint in the field, and in what is read with it. */
  const answer = (words) => {
    error.textContent = words
    if (words) field.setAttribute('aria-invalid', 'true')
    else field.removeAttribute('aria-invalid')
    field.setAttribute('aria-describedby', words ? 'newsletter-error' : 'newsletter-hint')
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const value = field.value.trim(), words = problem(value)
    answer(words)
    if (words) return field.focus()
    // What was typed is set as text, never as markup.
    address.textContent = value
    ask.hidden = true
    done.hidden = false
    title.focus()
  }, { signal })

  // An error leaves as soon as the address can be right, and never comes while it is being typed.
  field.addEventListener('input', () => {
    if (field.hasAttribute('aria-invalid') && !problem(field.value.trim())) answer('')
  }, { signal })

  const back = () => {
    done.hidden = true
    ask.hidden = false
  }
  done.querySelector('[data-newsletter-again]').addEventListener('click', () => {
    back()
    // Selecting alone does not bring a field that is above the screen back into view.
    field.focus()
    field.select()
  }, { signal })

  send.disabled = false

  return () => {
    controller.abort()
    send.disabled = true
    answer('')
    back()
  }
}
