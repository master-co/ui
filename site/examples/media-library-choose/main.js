/**
 * The library as a picker: one picture for one place on a page, with the words it goes there with.
 *
 * The words come from the library. Changed here, they are said on this page only. A picture that has none asks for
 * them now, and what is written goes into the library as well, so nobody is asked twice.
 *
 * `use` receives `{ id, words, own }`, where `own` says that the page's words differ from the library's; `cancel` closes.
 * Returns the function that stops the example and puts the form back as it arrived.
 */
export function mount(root, { use = () => {}, cancel = () => {} } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-choose-${name}]`)
  const form = find('form')
  const { words } = form.elements
  const arrived = root.innerHTML
  const buttons = [...find('list').querySelectorAll('button')]
  /** The library's own words, which are the button's name. A picture without any is named by its file. */
  const kept = new Map(buttons.map((button) => [button, button.ariaLabel.startsWith(button.dataset.name) ? '' : button.ariaLabel]))
  let chosen = buttons.find((button) => button.getAttribute('aria-pressed') === 'true')

  function hint() {
    const own = words.value.trim() !== kept.get(chosen)
    find('hint').textContent = !kept.get(chosen) ? 'It has none yet. What you write is kept in the library too.'
      : own ? 'Only this page says it this way. The library keeps its own.' : 'From the library. Change it, and only this page says it differently.'
  }

  function choose(button) {
    chosen = button
    for (const other of buttons) other.setAttribute('aria-pressed', other === button)
    const { naturalWidth, naturalHeight } = button.firstElementChild
    find('now').textContent = `${button.dataset.name}, ${naturalWidth} × ${naturalHeight}`
    words.value = kept.get(button)
    words.removeAttribute('aria-invalid')
    hint()
  }

  find('list').addEventListener('click', (event) => {
    const button = event.target.closest('button')
    if (button) choose(button)
  }, { signal })
  words.addEventListener('input', () => { words.removeAttribute('aria-invalid'); hint() }, { signal })
  words.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return
    event.preventDefault()
    form.requestSubmit()
  }, { signal })
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const said = words.value.trim()
    if (!said) { words.setAttribute('aria-invalid', 'true'); return words.focus() }
    const own = Boolean(kept.get(chosen)) && said !== kept.get(chosen)
    if (!own) {
      kept.set(chosen, said)
      chosen.ariaLabel = said
    }
    use({ id: chosen.dataset.choose, words: said, own })
    find('hint').textContent = `Home shows ${chosen.dataset.name} now.`
    find('status').textContent = find('hint').textContent
  }, { signal })
  find('cancel').addEventListener('click', () => cancel(), { signal })

  return () => {
    controller.abort()
    root.innerHTML = arrived
  }
}
