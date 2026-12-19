/**
 * A status page is whole without this module: every state, every day of every bar and every time is in the
 * markup, and the times are written in UTC. The module adds the two things only the reader's browser can do.
 * It rewrites each moment into the reader's own time zone and says which zone that is, and it answers the
 * subscription form: the browser checks the address, the error is read with the field only while it shows, and
 * a valid address gets the line that says a confirmation is on its way. Nothing leaves the page: sending that
 * email is the application's.
 * Returns the function that stops it and puts the markup back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller

  // A moment has a time in its datetime; a day, such as a heading of the past incidents, has none and stays.
  const moments = [...root.querySelectorAll('time[datetime*="T"]')]
  const written = moments.map(moment => moment.textContent)
  // The locale is the page's own, so the dates read as the words around them do; the zone is the reader's.
  const format = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  for (const moment of moments) moment.textContent = format.format(new Date(moment.dateTime))

  const zone = root.querySelector('[data-status-zone]')
  const utc = zone.textContent
  const offset = new Intl.DateTimeFormat('en-GB', { timeZoneName: 'shortOffset' }).formatToParts(new Date()).find(part => part.type === 'timeZoneName').value
  zone.textContent = `Every time on this page is in your time zone, ${offset}.`

  const form = root.querySelector('[data-status-form]')
  const email = form.elements.email
  const done = root.querySelector('[data-status-done]')
  const address = root.querySelector('[data-status-address]')
  const change = root.querySelector('[data-status-change]')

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
    moments.forEach((moment, index) => { moment.textContent = written[index] })
    zone.textContent = utc
    describe(false)
    show(false)
  }
}
