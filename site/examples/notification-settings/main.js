/**
 * Notification settings: every change is saved as it is made, and said back as a sentence.
 *
 * A grid of checkboxes says what is on; it does not say what that means for one row. The status line does: "A deployment
 * fails: in the app and by email." It is the only confirmation, so there is no Save button to forget.
 *
 * `save` receives the name of what changed and its value, and rejects when it was not kept: the control goes back and
 * the line says so. Returns the function that stops the example.
 */
export function mount(root, { save = async (name, value) => { void name, value } } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-notify-${name}]`)
  const status = find('status')
  const quiet = find('quiet')
  const from = find('from')
  const to = find('to')
  const kept = new Map([from, to].map((time) => [time, time.value]))
  const list = new Intl.ListFormat('en-GB', { type: 'conjunction' })

  const minutes = (time) => { const [hour, minute] = time.split(':').map(Number); return hour * 60 + minute }

  /** What the row does now, from its own boxes and the way that is always on. */
  function sentence(row) {
    const ways = [...row.querySelectorAll('input:checked, [data-kind-always]')].map((way) => way.value ?? way.dataset.kindAlways)
    const name = row.querySelector('[data-kind-name]').textContent
    return ways.length ? `Saved. ${name}: ${list.format(ways)}.` : `Saved. ${name}: you will not hear about it.`
  }

  /** How long it is quiet, over midnight or not. */
  function hours() {
    const length = (minutes(to.value) - minutes(from.value) + 1440) % 1440
    const count = (number, unit) => number && `${number} ${unit}${number === 1 ? '' : 's'}`
    return [count(Math.floor(length / 60), 'hour'), count(length % 60, 'minute')].filter(Boolean).join(' and ')
  }

  function draw() {
    find('hours').hidden = !quiet.checked
    const same = from.value === to.value
    if (same) to.setAttribute('aria-invalid', 'true')
    else to.removeAttribute('aria-invalid')
    find('sentence').textContent = !quiet.checked
      ? 'Off. Your phone rings at any hour.'
      : same
        ? 'It starts and ends at the same time. Choose when it should end.'
        : `Your phone stays silent for ${hours()}, from ${from.value} to ${to.value} in Taipei. What comes in waits in the app.`
    return !same
  }

  async function keep(control, words) {
    const value = control.type === 'checkbox' ? control.checked : control.value
    try {
      await save(control.name, value)
      if (signal.aborted) return
      if (kept.has(control)) kept.set(control, value)
      status.textContent = words
    } catch {
      if (signal.aborted) return
      if (control.type === 'checkbox') control.checked = !value
      else control.value = kept.get(control)
      draw()
      status.textContent = 'Not saved, so nothing changed. Check your connection and try again.'
    }
  }

  root.addEventListener('change', (event) => {
    const control = event.target
    const row = control.closest('[data-kind]')
    if (row) return keep(control, sentence(row))
    if (control !== from && control !== to) {
      draw()
      return keep(control, control === quiet
        ? `Saved. Quiet hours are ${quiet.checked ? 'on' : 'off'}.`
        : `Saved. A failed deployment ${control.checked ? 'rings' : 'does not ring'} in quiet hours.`)
    }
    if (!control.value) control.value = kept.get(control)
    if (!draw()) return void (status.textContent = 'Not saved yet. Quiet hours need two different times.')
    // Both times, since the other one may have waited for this one.
    const moved = [from, to].filter((time) => time.value !== kept.get(time))
    if (!moved.length) status.textContent = 'Quiet hours are as they were.'
    for (const time of moved) keep(time, 'Saved. Quiet hours have changed.')
  }, { signal })

  return () => controller.abort()
}
