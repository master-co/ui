import { COLUMNS, KINDS, REQUIRED, ROWS } from './columns.js'

/**
 * The columns of a file matched to fields. Each row shows what the column holds beside the field it goes to, and
 * the foot counts what would come of it: what is missing, or how many rows are ready and why the rest are not.
 * A field comes from one column, so choosing it again moves it. Returns the function that stops it.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (selector) => root.querySelector(selector)
  const form = find('[data-form]')
  const body = find('[data-columns]')
  const button = find('[data-import]')
  const icons = [...find('[data-icons]').content.children]
  const number = new Intl.NumberFormat('en')
  const customers = (count) => `${number.format(count)} customer${count === 1 ? '' : 's'}`
  let matches = []
  // The column being matched, and the matches as they were before it was.
  let at = -1
  let start = []
  let moved = ''
  let work = 0

  const rows = COLUMNS.map((column, index) => {
    const row = find('[data-column]').content.querySelector('tr').cloneNode(true)
    row.querySelector('[data-name]').textContent = column.name
    row.querySelector('[data-values]').textContent = column.values.join(', ')
    const select = row.querySelector('select')
    select.setAttribute('aria-label', `Field for ${column.name}`)
    const note = row.querySelector('[data-note]')
    note.id = `mapping-note-${index}`
    select.addEventListener('change', () => match(index, select.value), { signal })
    const use = row.querySelector('[data-use]')
    if (column.looks) use.textContent = `Use ${column.looks}`
    use.addEventListener('click', () => {
      match(index, column.looks)
      select.focus()
    }, { signal })
    return row
  })

  function match(index, field) {
    // Where the arrow keys choose without opening the list, they pass over fields on their way to one. So each choice
    // starts again from the matches as this select found them, and a field that was only passed goes back.
    if (at !== index) [at, start] = [index, matches]
    matches = [...start]
    const before = field ? matches.findIndex((each, other) => each === field && other !== index) : -1
    if (before >= 0) matches[before] = ''
    matches[index] = field
    moved = before >= 0 ? `${field} now comes from ${COLUMNS[index].name}, and ${COLUMNS[before].name} is not imported. ` : ''
    draw()
  }

  /** The kind of value a match asks for and does not get, or nothing. */
  const wrong = (index) => {
    const [kind, values] = KINDS[matches[index]] ?? []
    return kind && COLUMNS[index].kind !== kind ? values : ''
  }

  /** What stands in the way, or how many rows are ready. */
  function outcome() {
    const missing = REQUIRED.filter((field) => !matches.includes(field))
    if (missing.length) {
      const likely = COLUMNS.findIndex((column, index) => !matches[index] && missing.includes(column.looks))
      return { text: `${missing.join(' and ')} ${missing.length > 1 ? 'are' : 'is'} required and ${missing.length > 1 ? 'have' : 'has'} no column yet.`, at: likely < 0 ? Math.max(0, matches.indexOf('')) : likely }
    }
    const bad = matches.findIndex((field, index) => wrong(index))
    if (bad >= 0) return { text: `${matches[bad]} needs ${wrong(bad)}, and ${COLUMNS[bad].name} has none.`, at: bad }
    // An application asks its server, which has read every row; here the emptiest required column decides.
    const empty = Math.max(...REQUIRED.map((field) => COLUMNS[matches.indexOf(field)].empty))
    const lacking = REQUIRED.find((field) => COLUMNS[matches.indexOf(field)].empty === empty)
    const ready = ROWS - empty
    const skipped = empty ? `${number.format(empty)} ${empty === 1 ? 'has' : 'have'} no ${lacking.toLowerCase()} and will be skipped.` : 'None will be skipped.'
    return { ready, empty, lacking, text: `${number.format(ready)} of ${number.format(ROWS)} rows are ready. ${skipped}` }
  }

  function draw() {
    const result = outcome()
    rows.forEach((row, index) => {
      const column = COLUMNS[index]
      const select = row.querySelector('select')
      select.value = matches[index]
      row.toggleAttribute('data-skip', !matches[index])
      const words = wrong(index) && `These are not ${wrong(index)}.`
      if (words) select.setAttribute('aria-invalid', 'true')
      else select.removeAttribute('aria-invalid')
      const suggest = !matches[index] && column.looks && !matches.includes(column.looks)
      row.querySelector('[data-note-text]').textContent = words || (suggest ? 'Looks like email addresses.' : matches[index] === 'Customer since' ? column.note : '')
      row.querySelector('[data-use]').hidden = !suggest
      const note = row.querySelector('[data-note]')
      note.hidden = !words && !suggest && !(column.note && matches[index] === 'Customer since')
      if (note.hidden) select.removeAttribute('aria-describedby')
      else select.setAttribute('aria-describedby', note.id)
    })
    // Written only when it differs, since a status that is written again is read again.
    if (find('[data-status]').textContent !== moved + result.text) {
      const text = document.createElement('span')
      text.textContent = moved + result.text
      find('[data-status]').replaceChildren(icons[result.ready ? 0 : 1].cloneNode(true), text)
    }
    button.textContent = result.ready ? `Import ${customers(result.ready)}` : 'Import customers'
    return result
  }

  /** While the rows are being read, the matches that were sent are the ones that count. */
  const lock = (on) => rows.forEach((row) => { row.querySelector('select').disabled = on })

  function reset() {
    matches = COLUMNS.map((column) => column.field)
    at = -1
    moved = ''
    form.hidden = false
    find('[data-done]').hidden = true
    draw()
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    if (work) return
    const result = draw()
    // The button is never dead: pressed too early, it leads to the column that is in the way.
    if (!result.ready) return rows[result.at].querySelector('select').focus()
    button.setAttribute('aria-busy', 'true')
    button.replaceChildren(find('[data-busy]').content.cloneNode(true))
    lock(true)
    // Here the application sends the matches, and the server reads the rest of the file.
    work = setTimeout(() => {
      work = 0
      button.removeAttribute('aria-busy')
      lock(false)
      form.hidden = true
      find('[data-done]').hidden = false
      find('[data-done-title]').textContent = `${customers(result.ready)} are imported`
      find('[data-done-line]').textContent = result.empty ? `${number.format(result.empty)} ${result.empty === 1 ? 'row' : 'rows'} had no ${result.lacking.toLowerCase()} and ${result.empty === 1 ? 'was' : 'were'} skipped.` : 'Every row of customers.csv is in.'
      find('[data-done-title]').focus()
    }, 1200)
  }, { signal })

  find('[data-again]').addEventListener('click', () => {
    reset()
    rows[0].querySelector('select').focus()
  }, { signal })

  body.replaceChildren(...rows)
  reset()
  return () => {
    controller.abort()
    clearTimeout(work)
    body.replaceChildren()
  }
}
