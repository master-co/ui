/**
 * A survey answered on one scale. The browser holds the answers and refuses to send a gap; this counts them, moves to the
 * first gap, keeps the page from leaving and shows what comes after. Returns the function that stops it.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const form = root.querySelector('[data-survey]')
  const done = root.querySelector('[data-done]')
  const count = root.querySelector('[data-count]')
  const rows = new Set([...form.querySelectorAll('[type="radio"]')].map((radio) => radio.name))

  const total = () => {
    const answered = new FormData(form)
    count.textContent = `${[...rows].filter((name) => answered.has(name)).length} of ${rows.size} answered`
  }

  const show = (sent) => {
    form.hidden = sent
    done.hidden = !sent
    if (sent) done.querySelector('[data-thanks]').focus()
    else form.querySelector(':checked').focus()
  }

  form.addEventListener('change', total, { signal })
  // The row says what is missing in its own words, so the browser's bubble, which would cover the answers, is not needed.
  form.addEventListener('invalid', (event) => {
    event.preventDefault()
    if (event.target === form.querySelector(':invalid:not(fieldset)')) event.target.focus()
  }, { signal, capture: true })
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    // Send Object.fromEntries(new FormData(form)) here: a number from 1 to 5 under each statement's name.
    show(true)
  }, { signal })
  root.querySelector('[data-again]').addEventListener('click', () => show(false), { signal })
  total()
  return () => controller.abort()
}
