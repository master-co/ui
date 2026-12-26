import { back, counted, currencies, dollars, figures, limits, money, over, rateOf, read, twin } from './claim.js'
import { rates as given, receipts as trip } from './receipts.js'

const wait = () => new Promise((resolve) => { setTimeout(resolve, 300) })
const dayOf = (day) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(day)).replace(' ', '\u00a0')
const many = (count) => `${count}\u00a0${count === 1 ? 'receipt is' : 'receipts are'}`

/**
 * A claim for money spent on a trip. What was read from a receipt is a proposal: it is shown beside the picture, and it
 * is in the sum only after a person has agreed. Whatever still needs an answer, a limit, a receipt that looks like
 * another one, an amount that is missing, is asked where the receipt is open and is said in its row.
 *
 * `receipts` are the receipts as they were read, `rates` what a dollar was worth by day and currency, `today` the last
 * day that can be chosen, and `send` receives the receipts that count and the sum in cents, and rejects when they did
 * not arrive. Returns the function that stops the example and puts the claim back as it arrived.
 */
export function mount(root, { receipts: list = trip, rates = given, today = '2026-12-25', send = wait } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const arrived = root.innerHTML
  const find = (name) => root.querySelector(`[data-${name}]`)
  const copy = (name) => (find(name).content.querySelector('.list-row') ?? find(name).content.firstElementChild).cloneNode(true)
  const form = root.querySelector('form')
  const { amount, currency, day, what, kind, people, why } = form.elements
  const [checkedIcon, openIcon] = find('icons').content.children
  const picture = find('picture'), slip = picture.firstElementChild
  const urls = []
  const all = list.map((each) => ({ why: '', capped: false, apart: false, out: false, read: each.picture && { amount: each.amount, currency: each.currency, day: each.day }, ...each }))
  const rows = new Map(all.map((each) => [each, root.querySelector(`[data-receipt="${each.id}"]`)]))
  let open = all.find((each) => !counted(each, all, rates)) ?? all[0]
  let sent = false
  let at = 0

  const put = (element, words) => { if (element.textContent !== words) element.textContent = words }
  const say = (words) => { find('status').textContent = words }
  const left = () => all.filter((each) => !each.out && !counted(each, all, rates))
  const sum = () => all.filter((each) => counted(each, all, rates)).reduce((total, each) => total + back(each, rates), 0)
  const nameOf = (each) => each.what || 'New receipt'

  /** The second line of a row: what is still to answer, or the day and the amount as it was paid. */
  function about(each) {
    const past = over(each, rates)
    if (counted(each, all, rates)) return [dayOf(each.day), each.currency !== 'USD' && money(each.amount, each.currency), !each.picture && 'no receipt', past && (each.capped ? 'up to the limit' : 'over the limit')].filter(Boolean).join(', ')
    if (each.amount === null) return 'To check: no amount yet'
    if (twin(each, all)) return 'To check: the same twice?'
    if (past && !each.capped && !each.why) return past.bare ? 'To check: no receipt' : 'To check: over the limit'
    return 'To check'
  }

  function drawRow(each) {
    let row = rows.get(each)
    if (Boolean(each.out) !== row.hasAttribute('data-gone-row')) {
      const next = copy(each.out ? 'gone' : 'row')
      next.toggleAttribute('data-gone-row', Boolean(each.out))
      row.replaceWith(next)
      rows.set(each, row = next)
    }
    row.hidden = each.out && sent
    if (each.out) {
      put(row.querySelector('.list-title'), nameOf(each))
      row.querySelector('button').setAttribute('aria-label', `Undo: put ${nameOf(each)} back`)
      return
    }
    const link = row.querySelector('.list-link'), end = row.querySelector('.list-end span')
    const yes = counted(each, all, rates)
    put(link, nameOf(each))
    link.toggleAttribute('aria-current', each === open)
    if (each === open) link.setAttribute('aria-current', 'true')
    put(row.querySelector('.list-description'), about(each))
    row.querySelector('.list-media').replaceChildren((yes ? checkedIcon : openIcon).cloneNode(true))
    put(end, each.amount === null ? '–' : money(back(each, rates)))
    end.classList.toggle('fg-text-strong', yes)
    end.classList.toggle('fg-text-muted', !yes)
  }

  function drawClaim() {
    all.forEach(drawRow)
    const more = left().length, none = all.every((each) => each.out)
    find('sheet').hidden = none
    put(find('sum'), money(sum()))
    put(find('when'), none ? 'There is no receipt in the claim.' : `On Friday 8\u00a0January${more ? `. ${many(more)} not in it yet.` : ', once Po-han Chen has said yes.'}`)
    put(find('state'), sent ? 'Sent' : 'Draft')
    find('adding').hidden = sent
    find('send').textContent = sent ? 'Take it back' : 'Send to Po-han'
    // The primary button is the next thing to do: first the receipts, then the claim.
    find('send').classList.toggle('btn-primary', !sent && !more && !none)
  }

  /** The picture of the open receipt: a drawing of what it says, a photo, or the place where one would be. */
  function drawPicture() {
    const { picture: shown } = open
    if (!shown) return picture.replaceChildren(copy('none'))
    if (shown.src) {
      const photo = copy('photo')
      photo.querySelector('img').src = shown.src
      photo.querySelector('figcaption').textContent = shown.name
      return picture.replaceChildren(photo)
    }
    const part = (name) => slip.querySelector(`[data-${name}]`)
    part('place').textContent = shown.place
    part('town').textContent = shown.town
    part('date').textContent = shown.date
    part('time').textContent = shown.time
    part('lines').replaceChildren(...shown.lines.map((words) => {
      const line = copy('line')
      ;[...line.children].forEach((cell, index) => { cell.textContent = words[index] })
      return line
    }))
    part('total').textContent = shown.total[0]
    part('amount').textContent = shown.total[1]
    part('paid').textContent = shown.paid
    slip.setAttribute('aria-label', `Receipt of ${shown.place}, ${shown.date}, ${shown.total.join(' ')}`)
    picture.replaceChildren(slip)
  }

  /** What was read and has been changed since: the amount, the day or both. */
  const changed = () => !open.read ? '' : [
    (open.amount !== open.read.amount || open.currency !== open.read.currency) && money(open.read.amount, open.read.currency),
    open.day !== open.read.day && dayOf(open.read.day),
  ].filter(Boolean).join(', ')

  function drawAsk() {
    const other = twin(open, all), past = over(open, rates), yes = counted(open, all, rates)
    put(find('ask'), other ? 'The same receipt twice?' : yes ? 'Checked' : open.read ? 'Is this right?' : open.picture ? 'What does it say?' : 'What did you pay?')
    put(find('name'), ` ${nameOf(open)}`)
    const help = find('help')
    if (other) {
      const link = Object.assign(document.createElement('button'), { type: 'button', className: 'link', textContent: nameOf(other) })
      link.dataset.other = other.id
      help.replaceChildren(link, ` on ${dayOf(other.day)} has the same amount.`)
    } else put(help, yes ? (sent ? 'Take the claim back to change it.' : 'It is in the sum. You can still change it.') : open.read ? 'It was read from the receipt. Change what is wrong.' : open.picture ? 'Nothing could be read from this picture.' : `Up to ${money(limits.bare)} a line is enough.`)
    const [from, rate] = open.currency === 'USD' ? [] : rateOf(rates, open.currency, open.day)
    if (open.amount !== null) put(find('rate'), rate ? `${money(dollars(open, rates))} at ${money(rate * 10 ** currencies[open.currency].digits, open.currency)} to the dollar, the rate of ${dayOf(from)}.` : 'Paid in dollars, so nothing is converted.')
    else put(find('rate'), '')
    find('changed').hidden = !changed() || Boolean(other)
    help.hidden = !find('changed').hidden
    put(find('read'), changed())
    find('people').hidden = open.kind !== 'meal'
    find('over').hidden = !past || Boolean(other)
    if (past) {
      const all = money(dollars(open, rates)), most = money(past.limit)
      const strong = Object.assign(document.createElement('strong'), { className: 'font-medium fg-text-strong' })
      strong.textContent = open.capped ? `You claim ${most} of ${all}.` : past.bare ? `More than ${most} without a receipt.` : `${money(past.by)} over the limit.`
      find('over-words').replaceChildren(strong, open.capped ? ' That is the limit.' : past.bare ? ' Add it, or say why there is none.' : ` A meal may cost ${money(limits.meal)} a person${open.people > 1 ? `, ${most} for\u00a0${open.people}` : ''}.`)
      find('warn').hidden = open.capped
      find('why').hidden = open.capped
      put(root.querySelector('[for=expenses-why]'), past.bare ? 'Why is there no receipt?' : 'Why was it more?')
      put(root.querySelector('#expenses-why-error'), `Po-han needs a reason. Or claim ${most} only.`)
      put(find('cap'), open.capped ? `Claim all ${all}` : `Claim ${most} only`)
    }
    find('foot').hidden = sent
    find('out').hidden = Boolean(other)
    find('twice').hidden = !other
    find('yes').hidden = yes || Boolean(other)
    find('next').hidden = !yes || !left().length
    find('fields').disabled = sent
  }

  function draw() { drawClaim(); drawAsk() }

  function show(each) {
    open = each
    // A new receipt begins without the errors of the last one, the browser's own among them.
    form.reset()
    for (const control of [amount, day, what, why]) control.removeAttribute('aria-invalid')
    currency.value = each.currency
    amount.value = each.amount === null ? '' : figures(each.amount, each.currency)
    day.value = each.day
    day.max = today
    what.value = each.what
    kind.value = each.kind
    people.value = each.people
    why.value = each.why
    drawPicture()
    draw()
  }

  /** Where there is room for one of the two, the claim or the open receipt. */
  function narrow(receipt) {
    find('claim').classList.toggle('hidden@container(--max-4xl)', receipt)
    find('pane').classList.toggle('hidden@container(--max-4xl)', !receipt)
  }
  const single = () => !find('claim').getClientRects().length || !find('pane').getClientRects().length

  function go(each) {
    show(each)
    narrow(true)
    root.querySelector('#expenses-ask').focus()
  }

  /** After an answer the next open receipt comes by itself, and after the last one the claim. */
  function onward(words) {
    const next = left()
    const from = all.indexOf(open)
    if (next.length) go(next.find((each) => all.indexOf(each) > from) ?? next[0])
    else { draw(); narrow(false); find('send').focus() }
    say(`${words} You get back ${money(sum())}.${next.length ? ` ${many(next.length)} still to check.` : ''}`)
  }

  function takeOut() {
    // Nothing is lost with a line that was never written in, so it leaves no way back.
    if (!open.what && open.amount === null && !open.picture) {
      rows.get(open).remove()
      rows.delete(open)
      all.splice(all.indexOf(open), 1)
      const next = left()[0] ?? all.find((each) => !each.out)
      if (next) show(next)
      else draw()
      if (single()) narrow(false)
      return find('bare').focus()
    }
    open.out = true
    const gone = open
    const next = left()[0] ?? all.find((each) => !each.out)
    if (next) show(next)
    else draw()
    // The way back is under the focus, and where only one side has room the claim is the side with it.
    if (single()) narrow(false)
    rows.get(gone).querySelector('button').focus()
    say(`${nameOf(gone)} is out of the claim. You get back ${money(sum())}.`)
  }

  function add(shown) {
    const each = { id: `new-${all.length}`, what: '', kind: 'travel', people: 1, day: today, currency: open.currency, amount: null, checked: false, picture: shown, read: null, why: '', capped: false, apart: false, out: false }
    all.push(each)
    const row = copy('row')
    find('list').append(row)
    rows.set(each, row)
    go(each)
  }

  function photo(input) {
    const [file] = input.files
    input.value = ''
    if (!file) return null
    urls.push(URL.createObjectURL(file))
    return { src: urls.at(-1), name: file.name }
  }

  const wrong = (control, is) => { if (is) control.setAttribute('aria-invalid', 'true'); else control.removeAttribute('aria-invalid') }
  const checks = () => {
    const past = over(open, rates)
    return [[amount, open.amount === null], [day, !day.validity.valid], [what, !open.what], [why, Boolean(past) && !open.capped && !open.why]]
  }

  form.addEventListener('input', ({ target }) => {
    if (target === amount || target === currency) {
      open.currency = currency.value
      open.amount = read(amount.value, open.currency)
      const { name, like } = currencies[open.currency]
      put(root.querySelector('#expenses-amount-error'), `Write the amount in ${name}, such as ${like}.`)
    } else if (target === day) { if (day.validity.valid) open.day = day.value }
    else if (target === people) open.people = Math.max(1, Math.trunc(people.valueAsNumber) || 1)
    else if (target === kind) open.kind = kind.value
    else open[target.name] = target.value.trim()
    // A limit that is met again is claimed in full.
    if (!over(open, rates)) open.capped = false
    // An error leaves as soon as it is mended. It comes only when the field is left, or with the button.
    for (const [control, is] of checks()) if (!is) wrong(control, false)
    draw()
  }, { signal })

  form.addEventListener('change', ({ target }) => {
    if (target === amount || target === currency) {
      wrong(amount, open.amount === null && Boolean(amount.value))
      if (open.amount !== null) amount.value = figures(open.amount, open.currency)
    }
    if (target === day) wrong(day, !day.validity.valid)
  }, { signal })

  // The place on the picture follows the field: the day while the day is edited, the amount otherwise.
  for (const type of ['focusin', 'focusout']) form.addEventListener(type, ({ target }) => {
    const on = type === 'focusin' && target === day
    slip.querySelector('[data-date]').toggleAttribute('aria-current', on)
    slip.querySelector('[data-amount]').toggleAttribute('aria-current', !on)
    slip.querySelector(on ? '[data-date]' : '[data-amount]').setAttribute('aria-current', 'true')
  }, { signal })

  form.addEventListener('submit', (submit) => {
    submit.preventDefault()
    // Enter in a field confirms nothing while the question is another one.
    if (twin(open, all) || counted(open, all, rates)) return
    const list = checks()
    for (const [control, is] of list) wrong(control, is)
    const bad = list.find(([, is]) => is)
    if (bad) return bad[0].focus()
    open.checked = true
    onward(`${nameOf(open)} is in the claim.`)
  }, { signal })

  root.addEventListener('change', ({ target }) => {
    if (target === find('add')) { const shown = photo(target); if (shown) add(shown) }
    if (target === find('attach')) {
      const shown = photo(target)
      if (!shown) return
      open.picture = shown
      show(open)
      root.querySelector('#expenses-ask').focus()
    }
  }, { signal })

  root.addEventListener('click', async ({ target }) => {
    const button = target.closest('button')
    if (!button) return
    const each = [...rows].find(([, row]) => row.contains(button))?.[0] ?? all.find((other) => other.id === button.dataset.other)
    if (each?.out) {
      each.out = false
      const row = rows.get(each)
      show(each)
      if (rows.get(each) !== row) rows.get(each).querySelector('button').focus()
      say(`${nameOf(each)} is back. You get back ${money(sum())}.`)
    } else if (each) {
      show(each)
      narrow(true)
      // Beside the list the focus stays on it, so the next receipt is one key away.
      if (!button.isConnected || !button.getClientRects().length || button.dataset.other) root.querySelector('#expenses-ask').focus()
    } else if (button === find('all')) {
      narrow(false)
      const row = rows.get(open).querySelector('button')
      row.focus()
    } else if (button === find('bare')) add(null)
    else if (button === find('next')) go(left()[0])
    else if (button === find('out') || button === find('drop')) takeOut()
    else if (button === find('keep')) {
      open.apart = true
      open.checked = true
      onward('Both are in the claim.')
    } else if (button === find('cap')) {
      open.capped = !open.capped
      wrong(why, false)
      draw()
    } else if (button === find('reread')) {
      Object.assign(open, open.read)
      show(open)
      amount.focus()
    } else if (button === find('send')) {
      // The button that takes it back stands where Send was, so the second press of a double click is not heard.
      if (performance.now() - at < 600) return
      at = performance.now()
      if (sent) { sent = false; put(find('said'), 'Taken back. Po-han Chen does not see it.'); say(find('said').textContent); return draw() }
      const more = left()
      if (more.length) { go(more[0]); return say(`${many(more.length)} still to check.`) }
      const claim = all.filter((other) => !other.out)
      if (!claim.length) { put(find('said'), 'There is no receipt in the claim.'); return say(find('said').textContent) }
      sent = true
      put(find('said'), 'Sent to Po-han Chen, who decides by 31 December.')
      draw()
      const arrivedThere = await send(claim, sum()).then(() => true, () => false)
      if (signal.aborted || !sent) return
      if (!arrivedThere) { sent = false; put(find('said'), 'Not sent. Check your connection and try again.'); draw() }
      say(find('said').textContent)
    }
  }, { signal })

  show(open)

  return () => {
    controller.abort()
    urls.forEach((url) => URL.revokeObjectURL(url))
    root.innerHTML = arrived
  }
}
