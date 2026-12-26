import { tags } from '@master/ui/behaviors/tags.js'
import { hold } from './hold.js'

/** Who the application knows. An address that is not here is written to without a name. */
const PEOPLE = {
  'seoyeon@northwind.example': { name: 'Seo-yeon Kim', first: 'Seo-yeon', city: 'Wellington', zone: 'Pacific/Auckland' },
  'ap@northwind.example': { name: 'Northwind accounts', first: 'all', city: 'Wellington', zone: 'Pacific/Auckland' }
}
const LINKS = {
  accept: { button: 'Read and accept the quote', words: 'The quote can be accepted on the page, without an account. The link ends on 29 January 2027.' },
  read: { button: 'Read the quote', words: 'The quote can be read on the page and answered by email. The link ends on 29 January 2027.' }
}
const ADDRESS = /^[^\s@,]+@[^\s@.,]+(\.[^\s@.,]+)+$/
const WAIT = 10

/**
 * An email with a document, written beside the email that arrives. Sending waits ten seconds with a way back, or until
 * the day and the hour that were chosen. After that the fields make room for what became of it.
 *
 * Nothing is sent, and the preview makes up when the quote was opened. The time it calls now is `data-now`; an
 * application uses the clock. Returns the function that stops it and puts the email back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const $ = (selector) => root.querySelector(selector)
  const form = $('form')
  const later = $('[data-later]')
  const [to, cc] = ['to', 'cc'].map((name) => {
    const well = $(`[data-list="${name}"]`)
    const input = well.querySelector('input.input-group-field')
    const error = well.parentElement.querySelector('.field-error')
    const refuse = (text) => { error.textContent = text }
    /** Said in the reader's terms before the field needs it: the field itself decides when it is shown. */
    const judge = (text) => refuse(list.value.includes(text.trim()) ? 'This address is already in the list.' : `${text.trim().slice(0, 40)} is not a whole address. It needs a name, an @ and a domain, such as name@northwind.example.`)
    const list = tags(well, { delimiters: [',', ';', ' '], validate: (text) => { judge(text); return ADDRESS.test(text) } })
    input.addEventListener('input', () => judge(input.value), { signal })
    // An address that was typed and left without Enter counts. One that is not whole says so before anything is sent.
    input.addEventListener('blur', () => {
      const text = input.value.trim()
      if (!text) return input.removeAttribute('aria-invalid')
      judge(text)
      if (!ADDRESS.test(text) || list.value.includes(text)) return input.setAttribute('aria-invalid', 'true')
      list.value = [...list.value, text]
      input.value = ''
      draw()
    }, { signal })
    return { list, input, refuse, first: list.value }
  })
  let stop
  let opening
  let phase = 'writing'
  const record = $('[data-record] ol').innerHTML

  const say = (message) => { $('[data-status]').textContent = message }
  const people = () => [...new Set([...to.list.value, ...cc.list.value])]
  const called = (address) => PEOPLE[address]?.first ?? address
  const whom = () => (people().length > 1 ? `${people().length} people` : people().length ? called(people()[0]) : '')
  const values = () => ({
    'first name': PEOPLE[to.list.value[0]]?.first ?? 'there',
    total: root.dataset.total,
    'valid until': root.dataset.until
  })
  const fill = (text) => text.replace(/\{([^{}\n]*)\}/g, (all, name) => values()[name.trim().toLowerCase()] ?? all)
  const unknown = (text) => [...text.matchAll(/\{([^{}\n]*)\}/g)].find(([, name]) => !(name.trim().toLowerCase() in values()))?.[0]

  const at = (instant, options, zone = 'Asia/Taipei') => new Intl.DateTimeFormat('en-GB', { timeZone: zone, ...options }).format(instant).replace(',', '')
  const hour = (instant, zone) => at(instant, { hour: '2-digit', minute: '2-digit' }, zone)
  const day = (instant, zone) => at(instant, { weekday: 'long', day: 'numeric', month: 'long' }, zone)
  const now = new Date(root.dataset.now)
  const chosen = () => new Date(`${later.elements['send-document-day'].value}T${later.elements['send-document-hour'].value}+08:00`)
  /** The hour where the first person is, for someone who writes from another part of the world. */
  function there(instant) {
    const person = PEOPLE[to.list.value[0]]
    if (!person) return ''
    const same = day(instant, person.zone) === day(instant)
    return `In ${person.city} it is ${same ? '' : `${day(instant, person.zone)}, `}${hour(instant, person.zone)} then.`
  }

  /** The email as it arrives, from what is written. */
  function draw() {
    const { subject, message, link, attached } = { subject: form.elements['send-document-subject'].value, message: form.elements['send-document-message'].value, link: LINKS[form.elements['send-document-link'].value], attached: form.elements['send-document-attach'].checked }
    const out = (name, text) => { for (const each of root.querySelectorAll(`[data-out="${name}"]`)) each.textContent = text }
    const names = (list) => list.map((address) => PEOPLE[address]?.name ?? address).join(', ')
    out('subject', fill(subject).trim() || 'No subject')
    out('message', fill(message).trim())
    out('to', `to ${names(to.list.value) || 'no one yet'}${cc.list.value.length ? `, cc ${names(cc.list.value)}` : ''}`)
    out('link', link.button)
    $('[data-link-words]').textContent = link.words
    $('[data-file]').hidden = !attached
    $('[data-file-words]').textContent = attached ? '184 KB' : '184 KB, left out. The link still opens the quote.'
    for (const button of root.querySelectorAll('[data-insert]')) button.querySelector('[data-value]').textContent = values()[button.dataset.insert]
    $('[data-who]').textContent = to.list.value.length ? `What ${called(to.list.value[0])} gets` : 'What they get'
    $('[data-send]').textContent = whom() ? `Send to ${whom()}` : 'Send'
  }

  function mark(field, text) {
    field.closest('.field').querySelector('.field-error').textContent = text
    field.setAttribute('aria-invalid', 'true')
    return field
  }
  /** What is wrong with the subject or the message as it stands. */
  function amiss(field, empty) {
    if (!field.value.trim()) return empty
    return unknown(field.value) && `${unknown(field.value)} has no value and would arrive as it stands. Use one of the values under the message.`
  }
  /** The first thing that stands in the way, marked and said at its field. */
  function wrong() {
    if (to.input.getAttribute('aria-invalid') === 'true') return to.input
    if (!to.list.value.length) return mark(to.input, 'Add the address of the person who gets the quote.')
    if (cc.input.getAttribute('aria-invalid') === 'true') return cc.input
    const subject = form.elements['send-document-subject']
    const message = form.elements['send-document-message']
    for (const [field, empty] of [[subject, 'Write a subject. It is the first thing they see.'], [message, 'Write a message. A quote without one looks like a mistake.']]) {
      const text = amiss(field, empty)
      if (text) return mark(field, text)
    }
  }

  /** One of four: writing, holding for ten seconds, waiting for its hour, or sent. */
  function show(next) {
    phase = next
    $('[data-fields]').disabled = next !== 'writing'
    $('[data-write]').hidden = next === 'sent'
    $('[data-record]').hidden = next !== 'sent'
    $('[data-foot]').hidden = next === 'sent'
    // Both stand in one place. What is out of turn is inert and unseen, and the foot keeps its height.
    $('[data-ask]').inert = next !== 'writing'
    $('[data-kept]').inert = next === 'writing'
    if (next === 'writing') $('[data-out="when"]').textContent = 'now'
  }

  function sent() {
    const held = $('[data-kept]').contains(root.ownerDocument.activeElement)
    const name = whom()
    $('[data-record-title]').textContent = `Sent to ${name}`
    $('[data-sent]').textContent = `Today at ${hour(now)}, to ${people().join(', ')}.`
    show('sent')
    $('[data-out="when"]').textContent = hour(now)
    if (held) $('[data-record-title]').focus()
    else say(`Sent to ${name}.`)
    opening = setTimeout(() => {
      const opened = hour(new Date(root.dataset.opened))
      const [, open, answer] = $('[data-record]').querySelectorAll('.steps-item')
      open.removeAttribute('aria-current')
      answer.setAttribute('aria-current', 'step')
      open.querySelector('.steps-title').textContent = 'Opened'
      open.querySelector('.steps-description').textContent = `Today at ${opened}.`
      say(`The quote was opened at ${opened}.`)
    }, 6000)
  }

  function back() {
    stop?.()
    show('writing')
    $('[type="submit"]').focus()
    say('Not sent. The email is as you left it.')
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    if (phase !== 'writing') return
    const field = wrong()
    if (field) return field.focus()
    const button = $('[data-back]')
    button.textContent = 'Undo'
    show('holding')
    button.focus()
    say(`Sending to ${whom()} in ${WAIT} seconds. Undo stops it.`)
    stop = hold({
      seconds: WAIT,
      tick: (left) => { $('[data-kept-words]').textContent = `Sending to ${whom()} in ${left} ${left === 1 ? 'second' : 'seconds'}` },
      done: sent
    })
  }, { signal })
  $('[data-back]').addEventListener('click', back, { signal })

  form.addEventListener('input', ({ target }) => {
    if (target.matches('[name="send-document-width"]')) return
    if (!target.closest('.tags')) target.removeAttribute('aria-invalid')
    draw()
  }, { signal })
  form.addEventListener('change', ({ target }) => {
    if (target.matches('[name="send-document-message"], [name="send-document-subject"]') && unknown(target.value)) mark(target, amiss(target))
  }, { signal })

  $('[data-cc-open]').addEventListener('click', ({ currentTarget }) => {
    currentTarget.hidden = true
    $('[data-cc]').hidden = false
    cc.input.focus()
  }, { signal })

  for (const button of root.querySelectorAll('[data-insert]')) button.addEventListener('click', () => {
    const field = form.elements['send-document-message']
    field.setRangeText(`{${button.dataset.insert}}`, field.selectionStart, field.selectionEnd, 'end')
    field.focus()
    field.dispatchEvent(new Event('input', { bubbles: true }))
  }, { signal })

  /** One email for both frames: it moves to the one that is shown. */
  function frame() {
    for (const each of root.querySelectorAll('[data-frame]')) {
      each.hidden = each.dataset.frame !== form.elements['send-document-width'].value
      if (!each.hidden) each.querySelector('[data-slot]').append($('[data-mail]'))
    }
  }
  form.addEventListener('change', ({ target }) => { if (target.matches('[name="send-document-width"]')) frame() }, { signal })

  const plan = () => {
    const instant = chosen()
    const past = !(instant > now)
    later.elements['send-document-hour'].removeAttribute('aria-invalid')
    $('[data-there]').textContent = past ? '' : `${day(instant)} at ${hour(instant)}. ${there(instant)}`
    return past
  }
  later.addEventListener('input', plan, { signal })
  later.addEventListener('beforetoggle', plan, { signal })
  later.addEventListener('submit', (event) => {
    event.preventDefault()
    if (plan()) {
      const field = later.elements['send-document-hour']
      field.setAttribute('aria-invalid', 'true')
      return field.focus()
    }
    later.hidePopover()
    const field = wrong()
    if (field) return field.focus()
    const instant = chosen()
    const words = `Goes to ${whom()} on ${day(instant)} at ${hour(instant)}`
    $('[data-kept-words]').textContent = words
    $('[data-back]').textContent = 'Take it back'
    show('waiting')
    const zone = PEOPLE[to.list.value[0]]?.zone
    $('[data-out="when"]').textContent = `${at(instant, { day: 'numeric', month: 'short' }, zone)}, ${hour(instant, zone)}`
    $('[data-back]').focus()
    say(`${words}.`)
  }, { signal })

  draw()
  return () => {
    controller.abort()
    stop?.()
    clearTimeout(opening)
    for (const { list, input, first } of [to, cc]) {
      list.value = first
      list()
      input.removeAttribute('aria-invalid')
    }
    form.reset()
    later.reset()
    $('[data-record] ol').innerHTML = record
    $('[data-cc]').hidden = true
    $('[data-cc-open]').hidden = false
    show('writing')
    frame()
    draw()
    say('')
  }
}
