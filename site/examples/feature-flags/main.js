/**
 * Feature flags: a table of switches, one environment to a column, that asks before a flag reaches visitors.
 *
 * Turning a flag off is never asked about, in production least of all: that is the switch someone reaches for when a
 * release goes wrong. Turning one on in production opens a question first, and the switch stays off until it is
 * answered. In a narrow room one environment shows at a time and the segmented control chooses which.
 *
 * Nothing is sent anywhere. An application saves a change where `changed()` writes who made it.
 *
 * Returns the function that stops it and puts the flags back as they arrived.
 */
const VISITORS = 24800
const NARROW = 'hidden@container(--max-2xl)'
const figure = new Intl.NumberFormat('en')

export function mount(root) {
  const $ = (selector) => root.querySelector(selector)
  const controller = new AbortController()
  const { signal } = controller
  const table = $('table')
  const popover = $('#flags-share')
  const slider = $('#flags-share-value')
  const dialog = $('#flags-live')
  const live = $('#flags-live-form')
  const rows = [...root.querySelectorAll('[data-flag]')]
  const arrived = rows.map((row) => ({
    row,
    share: row.dataset.share,
    on: [...row.querySelectorAll('.switch')].map((input) => input.checked),
    changed: row.querySelector('[data-changed]').innerHTML,
    last: row.querySelector('[data-last]').textContent,
  }))
  let asked
  let sharing

  const say = (message) => { $('[data-status]').textContent = message }
  const reach = (share) => share === 100 ? 'everyone' : `${share}% of visitors`

  /** Who changed it last, in the column of a wide table and under the flag's name in a narrow one. */
  function changed(row) {
    const cell = row.querySelector('[data-changed]')
    const face = document.createElement('img')
    Object.assign(face, { className: 'avatar-image', src: '/demo/people/yiching-lin.webp', alt: '', width: 256, height: 256 })
    cell.querySelector('.avatar').replaceChildren(face)
    cell.querySelector('[data-who]').textContent = 'Yi-ching Lin'
    const time = cell.querySelector('time')
    time.dateTime = new Date().toISOString()
    time.textContent = 'just now'
    row.querySelector('[data-last]').textContent = 'Yi-ching Lin, just now'
  }

  function draw(row) {
    const button = row.querySelector('[data-rollout]')
    const { checked } = row.querySelector('[data-env="production"] .switch')
    button.hidden = !checked
    row.querySelector('[data-off]').hidden = checked
    button.textContent = `${row.dataset.share}%`
    button.setAttribute('aria-label', `${row.dataset.flag} is shown to ${row.dataset.share}% of visitors, change`)
  }

  table.addEventListener('click', (event) => {
    const input = event.target.closest('[data-env="production"] .switch')
    if (!input || !input.checked) return
    // The box is already checked while its click is heard; taking the click back leaves it off until the answer.
    event.preventDefault()
    asked = input.closest('[data-flag]')
    live.reset()
    $('[data-live-name]').textContent = asked.dataset.flag
    $('[data-live-save]').textContent = 'Turn on for 5%'
    $('[data-untested]').hidden = asked.querySelector('[data-env="staging"] .switch').checked
    dialog.showModal()
  }, { signal })

  table.addEventListener('change', (event) => {
    const row = event.target.closest('[data-flag]')
    const environment = event.target.closest('[data-env]').dataset.env
    changed(row)
    if (environment === 'production') draw(row)
    say(`${row.dataset.flag} is ${event.target.checked ? 'on' : 'off'} in ${environment}.`)
  }, { signal })

  live.addEventListener('change', () => {
    const share = Number(live.elements.share.value)
    $('[data-live-save]').textContent = share === 100 ? 'Turn on for everyone' : `Turn on for ${share}%`
  }, { signal })

  live.addEventListener('submit', () => {
    asked.dataset.share = live.elements.share.value
    asked.querySelector('[data-env="production"] .switch').checked = true
    draw(asked)
    changed(asked)
    say(`${asked.dataset.flag} is on in production for ${reach(Number(asked.dataset.share))}.`)
  }, { signal })

  function preview() {
    const share = Number(slider.value)
    $('[data-share-now]').textContent = `${share}%`
    slider.setAttribute('aria-valuetext', `${share}%`)
    $('[data-reach]').textContent = figure.format(VISITORS * share / 100)
    $('[data-share-save]').textContent = share === 100 ? 'Show to everyone' : `Show to ${share}%`
  }
  slider.addEventListener('input', preview, { signal })

  table.addEventListener('click', (event) => {
    const button = event.target.closest('[data-rollout]')
    if (!button) return
    sharing = button.closest('[data-flag]')
    popover.setAttribute('aria-label', `Share of visitors with ${sharing.dataset.flag}`)
    slider.value = sharing.dataset.share
    preview()
  }, { signal, capture: true })

  $('[data-share-form]').addEventListener('submit', (event) => {
    event.preventDefault()
    if (slider.value !== sharing.dataset.share) {
      sharing.dataset.share = slider.value
      draw(sharing)
      changed(sharing)
      say(`${sharing.dataset.flag} is shown to ${reach(Number(slider.value))}.`)
    }
    popover.hidePopover()
  }, { signal })

  function environment(name) {
    for (const cell of root.querySelectorAll('[data-env]')) cell.classList.toggle(NARROW, cell.dataset.env !== name)
  }
  $('[data-environments]').addEventListener('change', (event) => environment(event.target.value), { signal })

  return () => {
    controller.abort()
    if (dialog.open) dialog.close()
    if (popover.matches(':popover-open')) popover.hidePopover()
    for (const { row, share, on, changed: cell, last } of arrived) {
      row.dataset.share = share
      row.querySelectorAll('.switch').forEach((input, i) => { input.checked = on[i] })
      row.querySelector('[data-changed]').innerHTML = cell
      row.querySelector('[data-last]').textContent = last
      draw(row)
    }
    $('[data-environments] [value="production"]').checked = true
    environment('production')
    say('')
  }
}
