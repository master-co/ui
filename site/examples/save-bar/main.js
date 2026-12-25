/** How long the bar stays after it has said its last word, in milliseconds. */
const STAY = 4000

/**
 * Unsaved changes at the foot of a long form. Each field is compared with its saved value, so putting a value
 * back by hand is no change. The bar is there only while it has something to say: what is not saved, that it is
 * being saved, that it is, or that it was refused. Returns the function that stops it.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (selector) => root.querySelector(selector)
  const form = find('form')
  const bar = find('[data-bar]')
  const save = find('[data-save]')
  const discard = find('[data-discard]')
  const fields = [...form.querySelectorAll('[data-label]')]
  const list = new Intl.ListFormat('en-GB', { type: 'conjunction' })
  let last = fields[0]
  let sending = 0
  let leaving = 0
  let dropped = []

  const read = (field) => (field.type === 'checkbox' ? field.checked : field.value)
  const write = (field, value) => { field[field.type === 'checkbox' ? 'checked' : 'value'] = value }
  let saved = new Map(fields.map((field) => [field, read(field)]))
  const changed = () => fields.filter((field) => read(field) !== saved.get(field))

  /** Say one thing. `then` is what the bar holds beside it: its two buttons, Undo, or nothing. */
  function say(words, which = '', then = '') {
    clearTimeout(leaving)
    // Two elements read as one sentence, so the status is said once. Each is written only when it differs, or a
    // screen reader would say the same thing again at every key.
    for (const [selector, text] of [['[data-words]', words], ['[data-which]', which]]) {
      if (find(selector).textContent !== text) find(selector).textContent = text
    }
    find('[data-actions]').hidden = then !== 'actions'
    find('[data-back]').hidden = then !== 'undo'
    bar.removeAttribute('data-rest')
  }

  function rest() {
    clearTimeout(leaving)
    bar.setAttribute('data-rest', '')
  }

  /** The bar goes by itself after a while, but not from under somebody who has come to it with the keyboard. */
  function leave(after) {
    leaving = setTimeout(() => (bar.querySelector(':focus-visible') ? leave(1000) : rest()), after)
  }

  function draw() {
    if (sending) return
    const all = changed()
    if (!all.length) return rest()
    say(`${all.length} change${all.length === 1 ? '' : 's'} not saved`, list.format(all.map((field) => field.dataset.label)), 'actions')
  }

  function settle() {
    sending = 0
    save.removeAttribute('aria-busy')
    save.textContent = 'Save'
    discard.disabled = false
  }

  form.addEventListener('input', ({ target }) => {
    last = target
    target.removeAttribute('aria-invalid')
    draw()
  }, { signal })

  // The fields' scroll margin keeps the one the keyboard reaches clear of the bar. Chrome leaves it out for a
  // textarea, which it brings into view by its caret.
  form.addEventListener('keyup', ({ key, target }) => {
    if (key === 'Tab' && target.matches('textarea')) target.scrollIntoView({ block: 'nearest' })
  }, { signal })

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    if (sending || !changed().length) return
    save.setAttribute('aria-busy', 'true')
    save.replaceChildren(find('[data-busy]').content.cloneNode(true))
    discard.disabled = true
    // What is being saved is what stood there when Save was pressed; the form can be used meanwhile.
    const sent = new Map(fields.map((field) => [field, read(field)]))
    const from = document.activeElement
    // Here the application sends the changed fields. The example refuses one name, as a server would.
    sending = setTimeout(() => {
      settle()
      const name = form.elements.name
      if (['', 'borealis'].includes(sent.get(name).trim())) {
        // Corrected while it was on its way: the field is not wrong any more, but nothing has been saved.
        if (read(name) !== sent.get(name)) return say('Nothing is saved yet', 'Save again with the new name', 'actions')
        find('#save-name-error').textContent = sent.get(name).trim() ? 'Another project has this name.' : 'A project needs a name.'
        name.setAttribute('aria-invalid', 'true')
        say('Nothing is saved yet', 'The name needs another look', 'actions')
        // Focus goes to the field, unless the reader has gone on to another one meanwhile.
        if (document.activeElement === from) name.focus()
        return
      }
      saved = sent
      if (changed().length) return draw()
      // Save goes, so whoever pressed it with the keyboard is taken back to the field they changed last. A finger or
      // a mouse is not: on a phone the page would jump and the keyboard open.
      if (find('[data-actions]').querySelector(':focus-visible')) last.focus()
      say('Everything is saved')
      leave(STAY)
    }, 1000)
  }, { signal })

  discard.addEventListener('click', () => {
    dropped = changed().map((field) => [field, read(field)])
    for (const [field] of dropped) {
      write(field, saved.get(field))
      field.removeAttribute('aria-invalid')
    }
    say(`${dropped.length} change${dropped.length === 1 ? ' is' : 's are'} discarded`, '', 'undo')
    find('[data-undo]').focus()
    leave(STAY * 2)
  }, { signal })

  find('[data-undo]').addEventListener('click', () => {
    for (const [field, value] of dropped) write(field, value)
    draw()
    discard.focus()
  }, { signal })

  // The example opens with two changes made, so the bar has something to say.
  write(form.elements.command, 'npm run build:site')
  write(form.elements.region, 'Tokyo')
  last = form.elements.region
  draw()
  return () => {
    controller.abort()
    clearTimeout(sending)
    clearTimeout(leaving)
  }
}
