import { CUSTOMERS, write } from './customers.js'

/** How many rows the page shows, and how often a file that is being prepared moves on, in milliseconds. */
const SHOWN = 6
const TICK = 180

/**
 * Export in two places. The dialog says what would leave and how large it is, counted again after each change;
 * the page shows the file being prepared, and then the file. The page can be used all the while. Returns the
 * function that stops it.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (selector) => root.querySelector(selector)
  const page = find('[data-page]')
  const opener = find('[commandfor="export-dialog"]')
  const dialog = find('dialog')
  const form = find('[data-form]')
  const filter = find('[data-filter]')
  const place = find('[data-place]')
  const status = find('[data-status]')
  const number = new Intl.NumberFormat('en')
  const day = (text) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${text}T12:00`))
  const count = (rows) => `${number.format(rows.length)} customer${rows.length === 1 ? '' : 's'}`
  const size = (text) => {
    const bytes = new Blob([text]).size
    return bytes < 1000 ? `${bytes} bytes` : `${number.format(Math.round(bytes / 1000))} KB`
  }
  let ticking = 0
  let link = ''

  const shown = () => CUSTOMERS.filter((customer) => !filter.value || customer.plan === filter.value)

  function drawPage() {
    const rows = shown()
    find('[data-rows]').replaceChildren(...rows.slice(0, SHOWN).map((customer) => {
      const row = find('[data-row]').content.querySelector('tr').cloneNode(true)
      row.querySelector('[data-name]').textContent = customer.name
      row.querySelector('[data-company]').textContent = customer.company
      row.querySelector('[data-since]').textContent = day(customer.since)
      row.querySelector('[data-since]').dateTime = customer.since
      return row
    }))
    find('[data-shown]').textContent = `The newest ${SHOWN} of ${count(rows)}${filter.value ? ` on ${filter.value}` : ''}.`
  }

  const choice = () => {
    const data = new FormData(form)
    const rows = filter.value && data.get('scope') === 'shown' ? shown() : CUSTOMERS
    return { rows, columns: data.getAll('column'), format: data.get('format') }
  }

  function drawDialog() {
    const { rows, columns, format } = choice()
    // Without a filter there is one answer, so the question is left out.
    find('[data-scope]').hidden = !filter.value
    find('[data-scope-shown]').textContent = `The ${number.format(shown().length)} on ${filter.value}`
    find('[data-scope-all]').textContent = `All ${number.format(CUSTOMERS.length)}`
    for (const box of form.querySelectorAll('[name="column"]')) {
      if (columns.length) box.removeAttribute('aria-invalid')
      else box.setAttribute('aria-invalid', 'true')
    }
    // Written only when it differs, since a status that is written again is read again.
    const large = columns.length ? size(write(rows, columns, format)) : ''
    if (find('[data-size]').textContent !== large) find('[data-size]').textContent = large
    find('[data-submit]').textContent = `Export ${count(rows)}`
  }

  function prepare({ rows, columns, format }) {
    stop()
    const text = write(rows, columns, format)
    const file = find('[data-file]').content.firstElementChild.cloneNode(true)
    const part = (selector) => file.querySelector(selector)
    const name = `customers-2026-12-25.${format}`
    part('[data-kind]').textContent = format
    part('[data-file-name]').textContent = name
    part('[data-stop]').addEventListener('click', () => {
      stop()
      status.textContent = 'The export is cancelled.'
      opener.focus()
    }, { signal })
    find('[data-holds]').replaceChildren(file)
    find('[data-where]').textContent = 'It arrives here and at yiching@atlaslabs.dev, so you can leave this page.'
    place.hidden = false
    status.textContent = `${name} is being prepared.`
    let done = 0
    const step = () => {
      const words = done < 100 ? `${number.format(Math.round((rows.length * done) / 100))} of ${number.format(rows.length)} rows written` : `${size(text)}, ready`
      part('[data-meta]').textContent = words
      part('progress').value = done
      if (done < 100) {
        done = Math.min(100, done + 8)
        ticking = setTimeout(step, TICK)
        return
      }
      link = URL.createObjectURL(new Blob([text], { type: format === 'json' ? 'application/json' : 'text/csv' }))
      const held = part('[data-stop]') === document.activeElement
      const download = part('[data-download]')
      Object.assign(download, { href: link, download: name, hidden: false })
      part('progress').remove()
      part('[data-stop]').remove()
      if (held) download.focus()
      find('[data-where]').textContent = 'Also sent to yiching@atlaslabs.dev. The link works until 1 January.'
      status.textContent = `${name} is ready to download.`
    }
    step()
  }

  function stop() {
    clearTimeout(ticking)
    if (link) URL.revokeObjectURL(link)
    link = ''
    find('[data-holds]').replaceChildren()
    place.hidden = true
  }

  filter.addEventListener('change', () => {
    drawPage()
    drawDialog()
  }, { signal })
  form.addEventListener('change', drawDialog, { signal })
  form.addEventListener('submit', (event) => {
    const chosen = choice()
    if (!chosen.columns.length) {
      event.preventDefault()
      return form.querySelector('[name="column"]').focus()
    }
    // The form closes the dialog itself, and the browser gives focus back to the button that opened it.
    prepare(chosen)
  }, { signal })

  /**
   * For whoever only looks at the example: the dialog is in view before anything is pressed. `open` holds it over the
   * page without a scrim, and takes neither the focus nor the scroll. An application leaves this function out, since
   * its button opens the dialog as a modal, as it does here once this one is closed.
   */
  function hold() {
    page.inert = true
    page.style.opacity = '.35'
    dialog.style.insetBlock = '0'
    dialog.open = true
    dialog.addEventListener('close', () => {
      page.inert = false
      page.style.opacity = ''
      opener.focus()
    }, { once: true, signal })
  }

  drawPage()
  drawDialog()
  hold()
  return () => {
    controller.abort()
    stop()
    if (dialog.open) dialog.close()
  }
}
