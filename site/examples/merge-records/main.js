import { CUSTOMERS } from './customers.js'
import { counted, merged, ONE, SEVERAL } from './merge.js'

const wait = (time) => new Promise((resolve) => setTimeout(resolve, time))

/**
 * Two records that are the same customer, side by side in the fields where they differ. Each choice is written into the
 * record that the two will become, together with what moves to it, so nothing has to be imagined before the button.
 *
 * `merge(keep)` and `apart()` are the two calls to the server. Returns the function that stops the example and puts the
 * markup back.
 */
export function mount(root, { records = CUSTOMERS, merge = () => wait(500), apart = () => wait(300) } = {}) {
  const arrived = root.innerHTML
  const controller = new AbortController()
  const { signal } = controller
  const $ = (selector) => root.querySelector(selector)
  const value = (key) => $(`[data-value="${key}"]`)
  const [button, back] = ['[data-merge]', '[data-apart]'].map($)
  const [title, lead, until] = ['[data-title]', '[data-lead]', '[data-until]'].map($)
  const words = { title: title.textContent, lead: lead.textContent, until: until.textContent }
  let one = false
  let stopped = false

  /** What is chosen, read from the form: a record for each field of one value, and the values that stay for the others. */
  function choices() {
    const data = new FormData(root)
    return {
      ...Object.fromEntries(['path', ...ONE].map((key) => [key, Number(data.get(`merge-records-${key}`))])),
      ...Object.fromEntries(SEVERAL.map((key) => [key, data.getAll(`merge-records-${key}`)])),
    }
  }
  // A form that is held still sends nothing, so the last choices are kept beside it.
  let keep = choices()

  function draw() {
    const result = merged(records, keep)
    value('name').textContent = result.name
    value('path').textContent = result.path
    for (const key of ['phone', 'owner', 'office']) value(key).textContent = result[key]
    value('tags').textContent = result.tags.join(', ') || 'None'
    value('emails').replaceChildren(...result.emails.flatMap((email, index) => index ? [document.createElement('br'), email] : [email]))
    if (!result.emails.length) value('emails').textContent = 'None'
    $('[data-moves]').textContent = `${counted(result.moves)} ${one ? 'have moved' : 'move'} here, and the link of ${result.from.name} leads here too.`
    title.textContent = one ? 'They are one customer now' : words.title
    lead.textContent = one ? 'Both records are kept as they were, in case you take them apart.' : words.lead
    $('[data-choices]').disabled = one
    $('[data-before]').hidden = one
    $('[data-after]').hidden = !one
  }

  const say = (text) => { $('[data-status]').textContent = text }

  root.addEventListener('change', ({ target }) => {
    keep = choices()
    draw()
    // The other choices are heard on the control itself. This one changes what moves, which stands somewhere else.
    if (target.name === 'merge-records-path') say($('[data-moves]').textContent)
  }, { signal })

  /** One step at the server. The button keeps the focus and the page its words until the answer is there. */
  async function step(from, call, then) {
    if (from.getAttribute('aria-busy') === 'true') return
    from.setAttribute('aria-busy', 'true')
    from.prepend($('[data-parts]').content.querySelector('.spinner').cloneNode(true))
    $('[data-choices]').inert = true
    let failed = false
    try { await call() } catch { failed = true }
    if (stopped) return
    from.removeAttribute('aria-busy')
    from.querySelector('.spinner').remove()
    $('[data-choices]').inert = false
    until.textContent = failed ? 'That did not work, and nothing has changed. Try again.' : words.until
    if (failed) return say(until.textContent)
    then()
  }

  root.addEventListener('submit', (event) => {
    event.preventDefault()
    step(button, () => merge(structuredClone(keep)), () => {
      one = true
      draw()
      say(`Merged. ${$('[data-moves]').textContent}`)
      back.focus()
    })
  }, { signal })

  back.addEventListener('click', () => step(back, apart, () => {
    one = false
    draw()
    say('They are two customers again, and each has what it had.')
    button.focus()
  }), { signal })

  draw()
  return () => {
    stopped = true
    controller.abort()
    root.reset()
    root.innerHTML = arrived
  }
}
