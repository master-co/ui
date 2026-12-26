const zone = 'Asia/Taipei'
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit' })
const utc = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit' })
const MINUTE = 6e4
const minutes = (count) => (count === 1 ? '1 minute' : `${count} minutes`)

const OPENED = Date.parse('2026-12-17T10:27:00+08:00')
const BEGAN = Date.parse('2026-12-17T09:12:00+08:00')
/** How long customers wait at most for the next word while it lasts. */
const EVERY = 30 * MINUTE

const ME = 'jihoon-park'
const LED = Date.parse('2026-12-17T09:21:00+08:00')
const PEOPLE = { 'jihoon-park': 'Ji-hoon Park', 'kenta-nakamura': 'Kenta Nakamura', 'pohan-chen': 'Po-han Chen' }

/** What the time line has to say to customers under each status. */
const DRAFTS = {
  investigating: () => 'Requests through Frankfurt are failing again, about one in thirty. We are looking for the cause. Sites served from other regions are not affected.',
  identified: () => 'The trouble in Frankfurt came back at 02:25 UTC, when the last of the region’s traffic returned to it. About one request in thirty fails. We are sending half of the traffic through Tokyo and Washington again.',
  monitoring: () => 'Half of Frankfurt’s traffic goes through Tokyo and Washington again, and the share of failing requests is falling. We will say here when it is normal again.',
  resolved: (now) => `Requests through Frankfurt are normal again. The trouble lasted from 01:12 to ${utc.format(now)} UTC. We will write here what happened and what we are changing.`,
}

/**
 * The room in which a failure is handled. Everything done here writes its own line in the time line: an update that
 * is sent, a lead that is handed over, a note. The next message to customers is drafted from it, and a clock counts
 * to the minute it was promised for.
 *
 * `now` is the time, `send` publishes an update and `ask` asks a person to lead and resolves once they accept; both
 * reject when it fails. Returns the function that stops it and puts the block back.
 */
export function mount(root, {
  now = ((start) => () => OPENED + Date.now() - start)(Date.now()),
  send = () => new Promise((done) => setTimeout(done, 600)),
  ask = () => new Promise((done) => setTimeout(done, 4000)),
} = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const arrived = root.innerHTML
  const $ = (selector) => root.querySelector(selector)
  const line = $('[data-line]')
  const next = $('[data-next]')
  const { status, message } = next.elements
  /** Write words where they differ. A button whose words are replaced between press and release loses its click in Safari. */
  const put = (selector, words) => { if ($(selector).textContent !== words) $(selector).textContent = words }
  const say = (words) => { $('[data-status]').textContent = words }

  let due = Date.parse($('[data-at]').dateTime)
  let lead = ME
  let led = LED
  let asked
  let over
  let late = false

  /* The time line. */

  function write(title, { by, tone, more } = {}) {
    const item = line.querySelector('.timeline-item').cloneNode(true)
    const marker = item.querySelector('.timeline-marker')
    item.removeAttribute('aria-current')
    marker.className = `timeline-marker${tone ? ` timeline-marker-${tone}` : ''}`
    marker.innerHTML = by ? '<span class="avatar avatar-sm"><img class="avatar-image" alt="" width="256" height="256"></span>' : ''
    if (by) marker.querySelector('img').src = `/demo/people/${by}.webp`
    item.querySelector('.timeline-title').textContent = title
    item.querySelector('.timeline-description')?.remove()
    if (more) {
      const words = document.createElement('p')
      words.className = 'timeline-description'
      words.textContent = more
      item.querySelector('.timeline-title').after(words)
    }
    const time = item.querySelector('time')
    time.dateTime = new Date(now()).toISOString()
    time.textContent = clock.format(now())
    line.prepend(item)
  }

  $('[data-note]').addEventListener('submit', (event) => {
    event.preventDefault()
    const { note } = event.target.elements
    const words = note.value.trim()
    if (words) {
      write(`${PEOPLE[ME]}: ${words}`, { by: ME })
      say('Added to the time line.')
      note.value = ''
    }
    note.focus()
  }, { signal })

  $('[data-earlier]').addEventListener('click', () => {
    const row = $('[data-fold]')
    const first = row.nextElementSibling
    for (const item of line.querySelectorAll('.timeline-item[hidden]')) item.hidden = false
    row.remove()
    const title = first.querySelector('.timeline-title')
    title.tabIndex = -1
    title.style.outline = '0'
    title.focus()
  }, { signal })

  /* The clock. */

  function tick() {
    if (over) return
    const left = Math.ceil((due - now()) / MINUTE)
    const badge = $('[data-clock]')
    badge.classList.toggle('badge-warning', left > 0 && left <= 5)
    badge.classList.toggle('badge-danger', left <= 0)
    put('[data-due]', left > 0 ? `Due in ${minutes(left)}` : left === 0 ? 'Due now' : `${minutes(-left)} late`)
    if (left <= 0 && !late) say('The update to customers is due now.')
    late = left <= 0
    hint()
    length()
  }
  function length() {
    const lasted = Math.floor(((over ?? now()) - BEGAN) / MINUTE)
    put('[data-length]', `${Math.floor(lasted / 60)} h ${lasted % 60} min`)
  }
  function promise(at) {
    due = at
    $('[data-at]').dateTime = new Date(at).toISOString()
    put('[data-at]', clock.format(at))
    tick()
  }

  /* The next update. */

  let draft = message.value
  /** What went wrong with the last press, until the reader changes something. */
  let wrong = ''
  const own = () => message.value.trim() !== '' && message.value !== draft
  const right = () => { wrong = ''; message.removeAttribute('aria-invalid') }
  function hint() {
    $('[data-redraft]').hidden = message.value === draft
    put('[data-hint]', wrong ? wrong : status.value === 'resolved' ? `${$('[data-share]').textContent} of requests still fail. Resolved can wait until it has been under 1% for 30 minutes.`
      : late ? `Customers last heard from us ${minutes(Math.floor((now() - due + EVERY) / MINUTE))} ago. Write to them even if nothing has changed.`
      : message.value === draft ? 'A draft from the time line. The status page shows UTC.' : 'Your own words. The status page shows UTC.')
    put('[data-send]', status.value === 'resolved' ? 'Send and close' : 'Send the update')
  }
  function propose() {
    const kept = own()
    draft = DRAFTS[status.value](now())
    if (!kept) message.value = draft
    right()
    hint()
  }
  status.addEventListener('change', propose, { signal })
  message.addEventListener('input', () => { right(); hint() }, { signal })
  $('[data-again]').addEventListener('click', () => { message.value = draft; right(); hint(); message.focus() }, { signal })

  next.addEventListener('submit', async (event) => {
    event.preventDefault()
    const button = $('[data-send]')
    if (button.getAttribute('aria-busy')) return
    if (!message.value.trim()) {
      message.setAttribute('aria-invalid', 'true')
      wrong = 'Write what customers should know.'
      hint()
      message.focus()
      return
    }
    right()
    const state = status.value
    const name = status.selectedOptions[0].text
    const words = message.value.trim()
    button.setAttribute('aria-busy', 'true')
    try {
      await send({ status: state, message: words })
    } catch {
      if (!signal.aborted) {
        wrong = 'It was not sent. Your words are still here.'
        hint()
        say('The update was not sent.')
      }
      return
    } finally {
      button.removeAttribute('aria-busy')
    }
    if (signal.aborted) return
    write(`${PEOPLE[ME]} told customers: ${name}`, { by: ME, more: `“${words}”` })
    if (state === 'resolved') return close()
    promise(now() + EVERY)
    say(`Sent. The next update is due at ${clock.format(due)}.`)
  }, { signal })

  /* The lead. */

  function leads() {
    $('[data-leading]').hidden = Boolean(asked) || Boolean(over)
    $('[data-asked]').hidden = !asked
    put('[data-lead]', over ? `${PEOPLE[lead]} led` : `${PEOPLE[lead]} leads`)
  }
  $('[data-people]').addEventListener('click', async (event) => {
    const chosen = event.target.closest('.menu-item')
    if (!chosen) return
    const who = chosen.value
    const before = $('[data-lead-about]').textContent
    const request = asked = { before }
    $('[data-people]').hidePopover()
    put('[data-lead-about]', `Until ${PEOPLE[who]} accepts`)
    leads()
    $('[data-keep]').focus()
    say(`${PEOPLE[who]} was asked to lead.`)
    const accepted = await ask(who).then(() => true, () => false)
    if (signal.aborted || asked !== request) return
    const held = document.activeElement === $('[data-keep]')
    asked = undefined
    if (accepted) {
      write(`${PEOPLE[who]} took the lead from ${PEOPLE[lead]}`, { by: who })
      const item = chosen.cloneNode(true)
      item.value = lead
      item.querySelector('span > span').textContent = PEOPLE[lead]
      item.querySelector('span > span + span').textContent = 'Led until now'
      chosen.replaceWith(item)
      lead = who
      led = now()
      $('[data-face]').src = `/demo/people/${who}.webp`
      put('[data-lead-about]', `Since ${clock.format(now())}`)
      say(`${PEOPLE[who]} leads now.`)
    } else {
      put('[data-lead-about]', `${before}. ${PEOPLE[who]} cannot take it`)
      say(`${PEOPLE[who]} cannot take the lead.`)
    }
    leads()
    if (held) $('[data-hand]').focus()
  }, { signal })
  $('[data-keep]').addEventListener('click', () => {
    put('[data-lead-about]', asked.before)
    asked = undefined
    leads()
    $('[data-hand]').focus()
    say(`${PEOPLE[lead]} keeps the lead.`)
  }, { signal })

  /* The end, and what if it was not. */

  function close() {
    over = now()
    asked = undefined
    put('[data-lead-about]', `From ${clock.format(led)} to ${clock.format(over)}`)
    const badge = $('[data-badge]')
    badge.classList.remove('badge-danger', 'badge-live')
    badge.classList.add('badge-success')
    put('[data-stand]', `Resolved at ${clock.format(over)}`)
    put('[data-lasts]', 'Lasted')
    length()
    leads()
    $('[data-open]').hidden = true
    $('[data-after]').hidden = false
    $('#incident-after').focus()
    say('Sent, and the incident is closed.')
  }
  $('[data-reopen]').addEventListener('click', () => {
    over = undefined
    const badge = $('[data-badge]')
    badge.classList.remove('badge-success')
    badge.classList.add('badge-danger', 'badge-live')
    put('[data-stand]', `Came back at ${clock.format(now())}`)
    put('[data-lasts]', 'Since 09:12')
    put('[data-lead-about]', `Since ${clock.format(led)}`)
    write('It came back', { by: ME })
    leads()
    $('[data-after]').hidden = true
    $('[data-open]').hidden = false
    status.value = 'investigating'
    message.value = draft
    propose()
    promise(now() + 5 * MINUTE)
    status.focus()
    say(`Open again. Tell customers by ${clock.format(due)}.`)
  }, { signal })

  tick()
  const timer = setInterval(tick, 1000)

  return () => {
    controller.abort()
    clearInterval(timer)
    root.innerHTML = arrived
  }
}
