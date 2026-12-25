import { stepper } from '@master/ui/behaviors/stepper.js'
import { toast } from '@master/ui/behaviors/toast.js'

const SEAT = 20
const MINUTES = 400
const USED = 1240
/** What December will have taken at 50 minutes a day, and the days of it that are left to pay for. */
const EXPECTED = 1540
const DAYS_LEFT = 7
const DAYS = 31
const IN_USE = 5

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const number = new Intl.NumberFormat('en-US')
const seatsOf = (count) => `${count} ${count === 1 ? 'seat' : 'seats'}`

/** What each plan means for this workspace, and what the button then says. */
const plans = {
  hobby: { means: 'You keep Pro until 31 December. From 1 January there is room for one person and one project: you choose them, and the other eleven projects go offline. They are kept until 1 April.', action: 'Move to Hobby' },
  pro: { means: 'This is the plan you have. It renews on 1 January.', action: 'Keep Pro' },
  enterprise: { means: 'We write to you within one working day with a quote. Nothing changes until you accept it.', action: 'Ask for a quote' },
  quoted: { means: 'You asked for a quote today. It comes by Monday, and until you accept it you keep Pro.', action: 'Keep Pro' },
}

/**
 * The billing settings of a workspace. The numbers on the page come from a few facts, the seats until the month
 * ends and after it, the plan and the payment method, and are written again whenever one of them changes. Each change is asked in a dialog that
 * says what it costs before it is confirmed. Charging belongs to the application: here a timer stands in for it.
 * Returns the function that releases all of it.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const view = root.ownerDocument.defaultView
  const one = (selector, from = root) => from.querySelector(selector)
  const all = (selector, from = root) => [...from.querySelectorAll(selector)]
  const write = (selector, words) => { for (const place of all(selector)) place.textContent = words }

  const dialogs = Object.fromEntries(all('[data-dialog]').map((form) => [form.dataset.dialog, form.closest('dialog')]))
  const seats = one('[name="seats"]')
  const mail = one('[data-mail]')
  const save = one('[data-mail-save]')
  const toasts = one('[data-toasts]')
  const count = stepper(one('[data-stepper]'))
  const detachToast = toast(toasts)
  const timers = new Set()
  const later = (run, wait) => { const timer = view.setTimeout(() => { timers.delete(timer); run() }, wait); timers.add(timer); return timer }

  /** `seats` are paid until the month ends, and `next` are what is charged from then on. */
  const account = { seats: IN_USE, next: IN_USE, plan: 'pro', quoted: false, method: 'visa', mail: mail.elements.mail.value, invoices: 12 }
  const chosen = (name) => one(`[name="${name}"]:checked`)
  const method = () => one(`[name="method"][value="${account.method}"]`)
  const called = () => { const { name, last } = method().dataset; return `${name === 'Bank account' ? 'bank account' : name} ending in ${last}` }

  /** Write the page from the account. */
  function draw() {
    const monthly = account.next * SEAT
    const included = account.seats * MINUTES
    const ending = account.plan === 'hobby'
    const free = account.seats - IN_USE
    write('[data-next]', ending
      ? 'Pro ends on Thursday 31 December. Nothing more is charged.'
      : `The next ${money.format(monthly)} is charged on Friday 1 January, to the ${called()}.`)
    write('[data-amount-month]', number.format(ending ? account.seats * SEAT : monthly))
    write('[data-plan-words]', ending ? `${seatsOf(account.seats)} until 31 December, then Hobby for one person` : account.next < account.seats
      ? `${seatsOf(account.seats)} until 31 December, then ${account.next} at $20 each`
      : `${seatsOf(account.seats)} at $20 each, ${free ? `${free} free` : 'all in use'}`)
    const state = one('[data-plan-state]')
    state.textContent = ending ? 'Ends on 31 December' : 'Active'
    state.classList.toggle('badge-warning', ending)
    state.classList.toggle('badge-success', !ending)
    for (const button of all('[data-open="seats"], [data-open="plan"]')) button.hidden = ending
    one('[data-keep]').hidden = !ending

    const meter = one('#billing-minutes')
    meter.max = included
    meter.low = included * .75
    meter.high = included * .9
    meter.textContent = `${number.format(USED)} of ${number.format(included)} minutes`
    write('[data-included]', number.format(included))
    write('[data-left]', number.format(included - EXPECTED))

    const { dataset } = method()
    for (const part of ['name', 'last', 'holder', 'until']) write(`[data-method="${part}"]`, dataset[part])
    const choice = method().closest('.choice')
    write('[data-method-title]', one('.choice-title', choice).textContent)
    write('[data-method-words]', one('.choice-description', choice).textContent)
    write('[data-invoice-count]', String(account.invoices))
  }

  function tell(title, words) {
    // The page already shows the earlier changes, and an old notice may no longer be true.
    for (const old of all('.toast', toasts)) old.close()
    const notice = one('template').content.firstElementChild.cloneNode(true)
    one('.toast-title', notice).textContent = title
    one('.toast-description', notice).textContent = words
    one('.toast-action', notice).remove()
    toasts.append(notice)
    notice.addEventListener('close', () => later(() => notice.remove(), 400), { signal })
  }

  // ------------------------------------------------------------------ Dialogs

  /** The seats past those December is paid for, and what they cost for the days of it that are left. */
  const extra = (wanted) => Math.max(0, wanted - account.seats)
  const today = (added) => Math.round(added * SEAT * 100 * DAYS_LEFT / DAYS) / 100

  function quote() {
    const wanted = Number(seats.value)
    const valid = seats.value !== '' && seats.checkValidity()
    const added = valid ? wanted - account.next : 0
    const charged = valid ? extra(wanted) : 0
    write('[data-today]', charged ? `${money.format(today(charged))}, for the 7 days left of December` : 'Nothing, December is paid')
    write('[data-monthly]', `${money.format((valid ? wanted : account.next) * SEAT)} a month`)
    write('[data-minutes]', `${number.format((valid ? wanted : account.next) * MINUTES)} a month`)
    const confirm = one('[data-confirm="seats"]')
    confirm.textContent = !valid ? 'Change seats' : added > 0 ? `Add ${seatsOf(added)}` : added < 0 ? `Remove ${seatsOf(-added)}` : 'No change'
    confirm.disabled = !added
    if (valid) seats.removeAttribute('aria-invalid')
    else seats.setAttribute('aria-invalid', 'true')
  }
  function mean() {
    const { value } = chosen('plan')
    const { means, action } = plans[value === 'enterprise' && account.quoted ? 'quoted' : value]
    write('[data-means]', means)
    one('[data-confirm="plan"]').textContent = action
  }

  function open(id) {
    if (id === 'seats') { count.value = Math.min(50, account.next + 1); quote() }
    if (id === 'plan') { one('[name="plan"][value="pro"]').checked = true; mean() }
    if (id === 'method') method().checked = true
    dialogs[id].showModal()
    // The number takes the focus, except where that would only bring up a keyboard over the two buttons.
    if (id !== 'seats') chosen(id).focus()
    else if (!view.matchMedia('(pointer: coarse)').matches) seats.select()
  }

  const settle = {
    seats() {
      const wanted = Number(seats.value)
      const added = wanted - account.next
      const charged = extra(wanted)
      account.next = wanted
      account.seats += charged
      if (charged) {
        account.invoices++
        const row = one('.table-row', one('[data-invoices]')).cloneNode(true)
        const id = `INV-2026-0${account.invoices}`
        const day = one('[data-day]', row)
        day.dateTime = '2026-12-25'
        day.textContent = '25 December 2026'
        for (const what of all('[data-what]', row)) what.textContent = `${seatsOf(charged)} for 7 days`
        one('[data-number]', row).textContent = id
        one('[data-amount]', row).textContent = money.format(today(charged))
        one('a', row).setAttribute('aria-label', `Download ${id}`)
        one('[data-invoices]').prepend(row)
        tell(`${seatsOf(added)} added`, `${money.format(today(charged))} was charged to the ${called()}.`)
      }
      else tell(`${seatsOf(wanted)} from 1 January`, `You pay ${money.format(wanted * SEAT)} a month from then on. December stays as it is.`)
    },
    plan() {
      const plan = chosen('plan').value
      if (plan === 'hobby') { account.plan = plan; tell('Pro ends on 31 December', 'Until then nothing changes, and you can keep it.') }
      if (plan === 'enterprise' && !account.quoted) { account.quoted = true; tell('We will write to you', `The quote goes to ${account.mail} by Monday.`) }
    },
    method() {
      if (account.method === chosen('method').value) return
      account.method = chosen('method').value
      tell('Payment method changed', `From now on Atlas charges the ${called()}.`)
    },
  }
  /** The change that was confirmed and is not done yet. */
  let pending
  /** Do what a dialog asks. Its button waits meanwhile. */
  function confirm(button) {
    if (button.getAttribute('aria-disabled') === 'true') return
    const id = button.dataset.confirm
    const waits = id === 'seats' || (id === 'plan' && button.textContent !== plans.pro.action)
    const done = () => {
      settle[id]()
      draw()
      dialogs[id].close()
      if (account.plan === 'hobby' && id === 'plan') one('[data-keep]').focus()
    }
    if (!waits) { done(); return }
    button.setAttribute('aria-disabled', 'true')
    button.textContent = 'One moment…'
    pending = later(done, 900)
  }
  // Closed before it was done, a change is given up: what a later opening asks about is another one.
  for (const [id, dialog] of Object.entries(dialogs)) {
    dialog.addEventListener('close', () => {
      timers.delete(pending)
      view.clearTimeout(pending)
      one(`[data-confirm="${id}"]`).removeAttribute('aria-disabled')
    }, { signal })
  }

  root.addEventListener('click', ({ target }) => {
    const opener = target.closest('[data-open]')
    const confirming = target.closest('[data-confirm]')
    if (opener) open(opener.dataset.open)
    else if (confirming) confirm(confirming)
    else if (target.closest('[data-keep]')) {
      account.plan = 'pro'
      draw()
      one('[data-open="plan"]').focus()
      tell('Pro goes on', `It renews on 1 January for ${money.format(account.next * SEAT)}.`)
    }
  }, { signal })
  seats.addEventListener('input', quote, { signal })
  dialogs.plan.addEventListener('change', mean, { signal })
  // Enter in the number confirms the change rather than pressing Cancel, the form's first button.
  seats.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') { event.preventDefault(); const button = one('[data-confirm="seats"]'); if (!button.disabled) confirm(button) }
  }, { signal })

  // ----------------------------------------------------- What applies at once

  one('#billing-extra').addEventListener('change', ({ target }) => {
    write('#billing-extra-note', target.checked
      ? 'On: each minute past the limit costs $0.01, until 1 January.'
      : 'Off: new builds wait until 1 January. Sites that are live stay up.')
  }, { signal })

  mail.addEventListener('input', () => {
    mail.elements.mail.removeAttribute('aria-invalid')
    save.setAttribute('aria-disabled', String(mail.elements.mail.value.trim() === account.mail))
    const hint = 'Each invoice, on the day it is issued.'
    if (one('[data-mail-hint]').textContent !== hint) write('[data-mail-hint]', hint)
  }, { signal })
  mail.addEventListener('submit', (event) => {
    event.preventDefault()
    const field = mail.elements.mail
    if (save.getAttribute('aria-disabled') === 'true') return
    if (!field.checkValidity()) { field.setAttribute('aria-invalid', 'true'); field.focus(); return }
    account.mail = field.value.trim()
    save.setAttribute('aria-disabled', 'true')
    write('[data-mail-hint]', `Saved. The next invoice goes to ${account.mail}.`)
  }, { signal })

  draw()

  return () => {
    controller.abort()
    for (const timer of timers) view.clearTimeout(timer)
    count()
    detachToast()
    for (const dialog of Object.values(dialogs)) if (dialog.open) dialog.close()
  }
}
