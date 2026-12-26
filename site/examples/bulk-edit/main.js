import { CUSTOMERS, PEOPLE } from './customers.js'
import { changed, effect, tags as tagsOf, values } from './edit.js'

const CALLED = { owner: 'owner', region: 'region', language: 'invoice language', notes: 'release notes', tags: 'tags' }
const list = new Intl.ListFormat('en-GB')
const customers = (count) => `${count} ${count === 1 ? 'customer' : 'customers'}`
const wait = (time) => new Promise((resolve) => setTimeout(resolve, time))

/** Stands in for the server. The first time somebody is just editing Linden Clinic, so the server leaves it as it is. */
function server() {
  let asked = 0
  return async (names) => {
    await wait(500)
    return asked++ || !names.includes('Linden Clinic') ? [] : [{ name: 'Linden Clinic', why: 'Kenta is editing it right now' }]
  }
}

/**
 * Editing several records at once. The form starts from what the records have now, and holds only what somebody chose:
 * a field that is left alone stays as it is in every record. The sentence at the foot counts the records that a change
 * really makes different.
 *
 * `send(names, change)` answers with the records it refused, each with a reason, and rejects when nothing was changed;
 * `restore(records)` puts back what they had.
 * Returns the function that stops the example and puts the markup back.
 */
export function mount(root, { records = CUSTOMERS, change = { owner: 'yiching' }, send = server(), restore = () => {} } = {}) {
  const arrived = root.innerHTML
  const controller = new AbortController()
  const { signal } = controller
  const $ = (selector) => root.querySelector(selector)
  const parts = $('[data-parts]').content
  const total = records.length
  const button = $('[data-send]')
  const field = $('[data-new]')

  let now = structuredClone(records)
  let choice = structuredClone(change)
  /** Tags that were typed here, so a row that is unticked again keeps its place. */
  let typed = []
  /** The change that was made last and can be undone, with the records it was refused for. */
  let done
  let stopped = false

  const all = (count) => count === total ? `all ${total}` : String(count)

  /** What the records have now, as a bar. A part that is there already keeps its element, so the bar moves to its new shares. */
  function bar(key) {
    const list = $(`[data-field="${key}"] [data-now]`)
    const here = new Map([...list.children].map((part) => [part.dataset.part, part]))
    list.replaceChildren(...values(now, key).map(({ value, count }) => {
      const part = here.get(String(value)) ?? parts.querySelector('.breakdown-item').cloneNode(true)
      const empty = value === '' || value === false
      part.dataset.part = value
      part.style.setProperty('--value', count)
      part.classList.toggle('breakdown-rest', empty)
      const words = value === true ? 'On' : value === false ? 'Off' : PEOPLE[value]?.split(' ')[0] ?? (value || 'None')
      part.querySelector('.breakdown-label').firstChild.data = `${words} `
      part.querySelector('.breakdown-value').textContent = all(count)
      return part
    }))
  }

  /** What a choice does, in as few words as it takes to know whether it was the right one. */
  function outcome(key) {
    if (!(key in choice)) return ''
    const count = effect(now, { [key]: choice[key] }).records.length
    const same = total - count
    if (!count) return `All ${total} have ${choice[key] === '' ? 'none' : 'it'} already`
    if (key === 'notes' || !same) return count === total ? `All ${total} change` : `${count} change${count === 1 ? 's' : ''}`
    return `${count} change${count === 1 ? 's' : ''}, ${same} ${same === 1 ? 'has' : 'have'} ${choice[key] === '' ? 'none' : 'it'} already`
  }

  /** A box for several records: what they share, a dash where they differ, or what was chosen. */
  function box(input, count, chosen) {
    input.indeterminate = chosen === undefined && count > 0 && count < total
    input.checked = chosen ?? count === total
  }

  /** What a press on such a box chooses: from a dash to all, to none, and back to the dash. Where all agree there are two. */
  function next(count, chosen) {
    if (count === total) return chosen === undefined ? false : undefined
    if (!count) return chosen === undefined ? true : undefined
    return chosen === undefined ? true : chosen ? false : undefined
  }

  function drawTags() {
    const counts = tagsOf(now)
    const names = [...new Set([...counts.keys(), ...typed])]
    const list = $('[data-tags]')
    const here = new Map([...list.querySelectorAll('[data-tag]')].map((row) => [row.dataset.tag, row]))
    for (const [name, row] of here) if (!names.includes(name)) row.remove()
    names.forEach((name, index) => {
      const row = here.get(name) ?? parts.querySelector('[data-tag]').cloneNode(true)
      const count = counts.get(name) ?? 0
      const chosen = choice.tags?.[name]
      row.dataset.tag = name
      row.querySelector('[data-name]').textContent = name
      row.querySelector('meter').value = count
      row.querySelector('[data-words]').id = `bulk-edit-tag-${index + 1}`
      row.querySelector('[data-words]').textContent = `${count ? `${count} of ${total}` : 'New'}${chosen === undefined ? '' : chosen ? `, ${total - count} added` : ', taken off'}`
      row.querySelector('[data-words]').classList.toggle('fg-text-strong', chosen !== undefined)
      row.querySelector('input').setAttribute('aria-describedby', `bulk-edit-tag-${index + 1}`)
      box(row.querySelector('input'), count, chosen)
      if (!row.isConnected) $('[data-add]').before(row)
    })
  }

  /** Who was refused, by name, with each reason said once. */
  const left = (refused) => [...new Set(refused.map(({ why }) => why))].map((why) => {
    const names = refused.filter((other) => other.why === why).map(({ name }) => name)
    return ` ${list.format(names)} ${names.length === 1 ? 'stays as it was' : 'stay as they were'}: ${why}.`
  })

  function sentence() {
    const { fields, records: touched } = effect(now, choice)
    const strong = Object.assign(document.createElement('strong'), { className: 'font-medium fg-text-strong' })
    const line = $('[data-sentence]')
    if (done) {
      strong.textContent = `${customers(done.changed.length)} changed.`
      return line.replaceChildren(strong, ...left(done.refused))
    }
    if (!touched.length) return line.replaceChildren('Nothing changes yet. A field you leave alone stays as it is in every customer.')
    strong.textContent = touched.length === total ? `All ${total} customers change` : `${touched.length} of ${total} customers change`
    line.replaceChildren(strong, `: ${fields.map(({ key, count }) => `${CALLED[key]} in ${count}`).join(', ')}.`)
  }

  function draw() {
    for (const key of ['owner', 'region', 'language', 'notes']) {
      bar(key)
      $(`[data-field="${key}"] [data-outcome]`).textContent = outcome(key)
    }
    for (const select of root.querySelectorAll('select')) select.value = choice[select.name] ?? 'keep'
    const on = now.filter(({ notes }) => notes).length
    box($('[name=notes]'), on, choice.notes)
    const words = $('[data-field="notes"] [data-words]')
    words.textContent = choice.notes === undefined ? 'Leave as it is' : `${choice.notes ? 'On' : 'Off'} for all ${total}`
    words.classList.toggle('fg-text-muted', choice.notes === undefined)
    drawTags()
    sentence()
    const { length } = effect(now, choice).records
    button.disabled = !length
    button.textContent = length ? `Change ${customers(length)}` : 'Change customers'
    $('[data-clear]').hidden = !Object.keys(choice).length
    $('[data-pending]').hidden = Boolean(done)
    $('[data-done]').hidden = !done
    $('[data-again]').hidden = !done?.refused.length
    if (done?.refused.length) $('[data-again]').textContent = `Try ${done.refused.length === 1 ? done.refused[0].name : done.refused.length} again`
  }

  function choose(key, value) {
    if (value === undefined) delete choice[key]
    else choice[key] = value
    done = undefined
    draw()
  }

  function mark(name, value) {
    const marks = { ...choice.tags, [name]: value }
    if (value === undefined) delete marks[name]
    choose('tags', Object.keys(marks).length ? marks : undefined)
  }

  root.addEventListener('change', ({ target }) => {
    if (target.matches('select')) return choose(target.name, target.value === 'keep' ? undefined : target.value)
    if (target.name === 'notes') return choose('notes', next(now.filter(({ notes }) => notes).length, choice.notes))
    const name = target.closest('[data-tag]')?.dataset.tag
    if (name) mark(name, next(tagsOf(now).get(name) ?? 0, choice.tags?.[name]))
  }, { signal })

  /** A tag that is on some of them already is found again whatever its capitals, and put on the others. */
  function put() {
    const words = field.value.trim().replace(/\s+/g, ' ')
    field.focus()
    if (!words) return
    const name = [...tagsOf(now).keys(), ...typed].find((tag) => tag.toLowerCase() === words.toLowerCase()) ?? words
    field.value = ''
    if (!tagsOf(now).has(name) && !typed.includes(name)) typed.push(name)
    mark(name, tagsOf(now).get(name) === total ? undefined : true)
  }
  $('[data-put]').addEventListener('click', put, { signal })
  field.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return
    event.preventDefault()
    put()
  }, { signal })

  root.addEventListener('reset', (event) => {
    event.preventDefault()
    choice = {}
    typed = []
    draw()
    $('select').focus()
  }, { signal })

  /** The fields are held still while the answer is on its way, and the button keeps the focus and its width. */
  async function run(from, wanted) {
    if (from.getAttribute('aria-busy') === 'true') return
    from.setAttribute('aria-busy', 'true')
    from.prepend(parts.querySelector('.spinner').cloneNode(true))
    $('[data-fields]').inert = true
    let refused
    try { refused = await send(wanted.map(({ name }) => name), structuredClone(choice)) } catch { /* Said below, where the reader is looking. */ }
    if (stopped) return
    from.removeAttribute('aria-busy')
    from.querySelector('.spinner').remove()
    $('[data-fields]').inert = false
    if (!refused) $('[data-sentence]').textContent = 'That did not work, and nothing has changed. Try again.'
    return refused
  }

  root.addEventListener('submit', async (event) => {
    event.preventDefault()
    const wanted = effect(now, choice).records
    if (!wanted.length) return
    const before = { now: structuredClone(now), choice: structuredClone(choice), typed: [...typed] }
    const refused = await run(button, wanted)
    if (!refused) return
    if (refused.length === wanted.length) return $('[data-sentence]').replaceChildren('No customer changed.', ...left(refused))
    settle(before, wanted.filter(({ name }) => !refused.some((other) => other.name === name)), refused, choice)
  }, { signal })

  function settle(before, those, refused, made) {
    const names = those.map(({ name }) => name)
    now = now.map((record) => names.includes(record.name) ? changed(record, made) : record)
    done = { before, made, refused, changed: [...(done?.changed ?? []), ...names] }
    choice = {}
    typed = []
    draw()
    $('[data-undo]').focus()
  }

  $('[data-again]').addEventListener('click', async ({ currentTarget }) => {
    const { before, made, refused } = done
    const those = now.filter(({ name }) => refused.some((other) => other.name === name))
    choice = made
    const again = await run(currentTarget, those)
    choice = {}
    if (again) settle(before, those.filter(({ name }) => !again.some((other) => other.name === name)), again, made)
  }, { signal })

  $('[data-undo]').addEventListener('click', () => {
    const { before, changed: names } = done
    restore(before.now.filter(({ name }) => names.includes(name)))
    now = before.now
    choice = before.choice
    typed = before.typed
    done = undefined
    draw()
    $('[data-sentence]').prepend('Undone. ')
    button.focus()
  }, { signal })

  draw()
  return () => {
    stopped = true
    controller.abort()
    root.innerHTML = arrived
  }
}
