import { editable } from '@master/ui/behaviors/editable.js'

const later = (value) => new Promise((resolve) => { setTimeout(resolve, 200, value) })

/** What stands in for the server: it names the kind that is never kept, when it finds one in the words. */
const keep = ({ words }) => later([
  [/(\d[ -]?){12,}/, 'card and account numbers'],
  [/password|passcode|secret key/i, 'passwords, keys and codes'],
  [/\b(ill|doctor|diagnosis|pregnant|vote|church|temple)\b/i, 'health, religion and politics'],
].find(([sign]) => sign.test(words))?.[1])

/**
 * What an assistant remembers: sentences that are corrected where they stand and forgotten with a way back.
 *
 * `save` receives `{ id, words, kept }` each time a sentence changes: `kept` is false once it is forgotten, and true
 * when it is kept, confirmed or brought back. It answers nothing, or the name of the kind of thing that is never
 * kept, and then the sentence stays as it was. `turn` receives whether the assistant remembers at all. When one of
 * them rejects, the page says so and is as it was. What forgetting changes stands in each row, `data-without`.
 * Returns the function that stops the example and puts everything back.
 */
export function mount(root, { save = keep, turn = later } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const arrived = root.innerHTML
  const find = (name, from = root) => from.querySelector(`[data-memory-${name}]`)
  const on = find('on')
  const state = find('state')
  const uses = state.textContent
  const mine = find('mine')

  const memories = [...root.querySelectorAll('[data-memory]')].map((row) => {
    const field = row.querySelector('.editable-field')
    return { row, id: row.dataset.memory, field, words: field.value, note: [...find('note', row).childNodes], guess: Boolean(find('guess', row)), kept: true, edit: editable(row.querySelector('.editable')) }
  })
  const shared = (memory) => !mine.contains(memory.row)
  /** What is lost with a sentence. For one that was corrected here, only the server could say more. */
  const without = ({ row, corrected, ...memory }) => !corrected ? row.dataset.without : shared({ row, ...memory }) ? 'For all 5 people, it will no longer go by this.' : 'It will no longer go by this.'

  function draw(memory) {
    const { row, kept, guess, note } = memory
    row.querySelector('.editable-preview').disabled = !kept
    find('ink', row).className = `text-md ${kept && on.checked ? 'fg-text-strong' : 'fg-text-muted'}`
    if (find('guess', row)) {
      find('guess', row).hidden = !guess
      find('kept', row).hidden = guess
    }
    find('note', row).replaceChildren(...kept ? note : [`Forgotten. ${without(memory)}`])
    find('forget', row).firstChild.data = kept ? 'Forget' : 'Undo'
    find('all').textContent = memories.some((each) => each.kept && !shared(each)) ? 'Forget all' : 'Undo all'
  }

  /** Shows a change at once and hands it over. When it cannot be saved the row is as it was, and says so. */
  async function change(memory, next, button) {
    const before = { ...memory }
    const token = memory.token = {}
    Object.assign(memory, next)
    draw(memory)
    let refused
    let failed = false
    try {
      refused = await save({ id: memory.id, words: memory.words, kept: memory.kept })
    } catch {
      failed = true
    }
    if (signal.aborted || memory.token !== token || !refused && !failed) return
    Object.assign(memory, before, { guess: before.guess })
    memory.edit.value = before.words
    draw(memory)
    const said = refused ? `Nothing was changed. It never keeps ${refused}.` : 'That was not saved, so nothing has changed. Try again.'
    if (!memory.guess) find('note', memory.row).textContent = said
    else find('guess', memory.row).querySelector('p').textContent = said
    if (memory.row.contains(document.activeElement) || document.activeElement === document.body) button?.focus()
  }

  const forget = (memory, kept) => change(memory, { kept, guess: false })

  for (const memory of memories) {
    const { row, field } = memory
    field.addEventListener('change', () => {
      const were = memory.words
      change(memory, { words: field.value, guess: false, corrected: true, note: [`You corrected this just now${shared(memory) ? ', for all 5 people' : ''}. It said “${were}”`] })
    }, { signal })
    // A sentence has one line, however often it wraps, so Enter saves it. The behavior asks for Control in a textarea.
    field.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.ctrlKey || event.metaKey || event.isComposing || event.keyCode === 229) return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!event.repeat) field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true }))
    }, { signal, capture: true })
    row.addEventListener('click', ({ target }) => {
      const button = target.closest('button')
      if (!button) return
      if (button === find('forget', row)) forget(memory, !memory.kept)
      if (button === find('correct', row)) memory.edit.edit()
      if (button === find('yes', row)) {
        change(memory, { guess: false, note: ['You said yes just now. Used from the next answer on.'] }, button)
        row.querySelector('.editable-preview').focus()
      }
      if (button === find('no', row)) {
        change(memory, { guess: false, kept: false, note: ['You brought it back just now. Used from the next answer on.'] }, button)
        find('forget', row).focus()
      }
    }, { signal })
  }

  find('all').addEventListener('click', () => {
    const own = memories.filter((memory) => !shared(memory))
    const kept = !own.some((memory) => memory.kept)
    for (const memory of own) if (memory.kept !== kept) forget(memory, kept)
  }, { signal })

  function drawState() {
    state.textContent = on.checked ? uses : 'It uses none of these and adds nothing. They stay here until you forget them.'
    memories.forEach(draw)
  }
  on.addEventListener('change', async () => {
    drawState()
    try {
      await turn(on.checked)
    } catch {
      if (signal.aborted) return
      on.checked = !on.checked
      drawState()
      state.textContent = `That was not saved. It is still ${on.checked ? 'on' : 'off'}.`
    }
  }, { signal })

  return () => {
    controller.abort()
    for (const { edit } of memories) edit()
    root.innerHTML = arrived
  }
}
