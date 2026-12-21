/**
 * Cookie consent: a notice that asks once, a dialog of categories, and the answer kept.
 *
 * The markup is the first visit as a server writes it: the notice in the page, every optional category off.
 * The script keeps one answer, an object with a true or a false for each switch in the dialog, and does three
 * things with it: it hides the notice once there is an answer, it sets the switches to it whenever the dialog
 * closes, and it tells the page, with a `consent` event on the root whose `detail` is the answer. Nothing
 * optional should load before that event says it may.
 *
 * With `cookie`, the answer is written to a cookie of that name for `days` and read back when the page loads,
 * so the server can read it too and leave the notice out of its next response. Without it the answer lasts as
 * long as the page, which is what the preview does.
 *
 * Returns the function that stops it and puts the first visit back.
 */
export function mount(root, { cookie = '', days = 180 } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const notice = root.querySelector('[data-consent-notice]')
  const dialog = root.querySelector('[data-consent-preferences]')
  const toast = root.querySelector('[data-consent-saved]')
  const summary = root.querySelector('[data-consent-summary]')
  const switches = [...dialog.querySelectorAll('input[role="switch"]')]
  const main = root.querySelector('main')

  /** The answer as the cookie holds it: `analytics=1&marketing=0`. */
  function read() {
    const found = cookie && document.cookie.split('; ').find(part => part.startsWith(`${cookie}=`))
    if (!found) return null
    const stored = new URLSearchParams(decodeURIComponent(found.slice(cookie.length + 1)))
    return Object.fromEntries(switches.map(input => [input.name, stored.get(input.name) === '1']))
  }

  function write(answer) {
    if (!cookie) return
    const value = new URLSearchParams(Object.entries(answer).map(([name, on]) => [name, on ? '1' : '0']))
    document.cookie = `${cookie}=${encodeURIComponent(value)}; Max-Age=${days * 86400}; Path=/; SameSite=Lax; Secure`
  }

  /** The switches show the answer, or the first visit's markup while there is none. */
  const first = Object.fromEntries(switches.map(input => [input.name, input.defaultChecked]))
  function draw() {
    for (const input of switches) input.checked = (answer ?? first)[input.name]
  }

  function describe(answer) {
    const on = switches.filter(input => answer[input.name]).map(input => input.labels[0].textContent.trim())
    const off = switches.filter(input => !answer[input.name]).map(input => input.labels[0].textContent.trim())
    if (!on.length) return 'Only the necessary cookie is kept.'
    if (!off.length) return `${on.join(' and ')} cookies are on.`
    return `${on.join(' and ')} cookies are on, ${off.join(' and ').toLowerCase()} cookies are off.`
  }

  let answer = read()

  function save(next) {
    answer = next
    write(answer)
    draw()
    // The notice leaves with the focus it held: the page's content takes it, without scrolling to it.
    const held = notice.contains(document.activeElement) || document.activeElement === document.body
    notice.hidden = true
    if (held) main.focus({ preventScroll: true })
    // One toast, opened again for each answer: taking `open` off and setting it starts its clock anew.
    summary.textContent = `${describe(answer)} Change this under Cookie preferences, at the foot of every page.`
    toast.removeAttribute('open')
    requestAnimationFrame(() => toast.setAttribute('open', ''))
    root.dispatchEvent(new CustomEvent('consent', { detail: { ...answer }, bubbles: true }))
  }

  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-consent]')
    if (button) save(Object.fromEntries(switches.map(input => [input.name, button.dataset.consent === 'accept'])))
  }, { signal })

  // "Save choices" submits the form, which closes the dialog with the button's value. Any other way out keeps
  // the answer there was, and puts the switches back to it.
  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'save') save(Object.fromEntries(switches.map(input => [input.name, input.checked])))
    else draw()
    dialog.returnValue = ''
  }, { signal })

  if (answer) {
    notice.hidden = true
    draw()
    root.dispatchEvent(new CustomEvent('consent', { detail: { ...answer }, bubbles: true }))
  }

  return () => {
    controller.abort()
    answer = null
    draw()
    notice.hidden = false
    toast.removeAttribute('open')
    summary.textContent = ''
  }
}
