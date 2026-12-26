import { stepper } from '@master/ui/behaviors/stepper.js'

/** What the shop's server knows. Money is counted in whole cents, and the tax is on the things, not on the delivery. */
const DELIVERY = 1200
const TAX = .05

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
/** An amount in words: one that goes back carries a real minus sign, not a hyphen. */
const money = (cents) => dollars.format(cents / 100).replace('-', '−')
const WORDS = ['none', 'one', 'two', 'three', 'four', 'five', 'six']

/** Stands for the shop: it takes every change but one. Somebody else is always first at the set with four cups. */
const answer = async ({ lines }) => {
  await new Promise((resolve) => { setTimeout(resolve, 700) })
  if (lines.some(({ size }) => size === 'four')) throw Object.assign(new Error('Sold out'), { gone: 'four' })
}

/**
 * An order that is paid for and not packed yet. The lines, the size and the address change in place, and the bill
 * holds only the difference: what goes back to the card or what is charged, and what it is made of. Nothing
 * happens before it is confirmed. An order with nothing left in it is canceled, and the button says so.
 *
 * What was ordered is in the markup: `data-price` and `data-ordered` of each line, the `selected` size, and
 * `data-left` on the root, the seconds until the parcel is packed. They are counted by the server, so a wrong clock
 * on the reader's side changes nothing. The values of the fields may already differ, as in a draft that was left.
 *
 * `save` receives the whole order, `{ lines: [{ key, count, size }], address, difference }`, the difference in cents.
 * When it rejects with `{ gone }`, the size or the `key` of the thing that has just sold out, that line goes back to
 * what was ordered, and the new sum waits for another yes. With `{ closed: true }` the parcel is being packed: the page says which changes were not made, and
 * what to do instead. After any other error everything stays, to try again. Returns the function that stops it and
 * puts everything back.
 */
export function mount(root, { save = answer } = {}) {
  const arrived = root.innerHTML
  const controller = new AbortController()
  const { signal } = controller
  const find = (name, scope = root) => scope.querySelector(`[data-edit-${name}]`)
  const make = (tag, className, ...children) => {
    const element = Object.assign(document.createElement(tag), { className })
    element.append(...children)
    return element
  }

  const form = find('form')
  const goes = form.elements.address
  const size = form.elements.size
  const act = find('act').parentElement
  const reset = find('reset')
  const until = find('note').querySelector('strong').textContent
  const end = Date.now() + Number(root.dataset.left) * 1000
  /** Where the page stands: `open`, `done` once a change is kept, until the next one, then `canceled` or `late`. */
  let state = 'open'
  let timer
  /** The time is said aloud twice, when ten and when two minutes are left. */
  let told = Infinity

  const lines = [...root.querySelectorAll('[data-edit-line]')].map((element) => {
    const field = element.querySelector('.stepper-field')
    const ordered = Number(element.dataset.ordered)
    const sizes = element.contains(size) ? size : null
    return {
      element, field, sizes,
      key: element.dataset.editLine,
      name: find('name', element).textContent,
      about: find('about', element).textContent,
      most: Number(field.max),
      steps: stepper(element.querySelector('.stepper')),
      count: element.hidden ? 0 : Number(field.value),
      paid: { count: ordered, size: sizes ? [...sizes.options].find((option) => option.defaultSelected).value : '' }
    }
  })
  const place = (value) => [...goes.options].find((choice) => choice.value === value)
  /** Where the parcel goes as the order stands. */
  let address = [...goes.options].find((option) => option.defaultSelected).value

  const option = (line, value = line.sizes.value) => line.sizes.querySelector(`[value="${value}"]`)
  const price = (line, value) => Number(line.sizes ? option(line, value).dataset.price : line.element.dataset.price)
  const was = (line) => line.paid.count * price(line, line.paid.size || undefined)
  const costs = (line) => line.count * price(line)
  /** What an order of these things costs. An empty one is not delivered. */
  function bill(goods) {
    const tax = Math.round(goods * TAX)
    const delivery = goods ? DELIVERY : 0
    return { tax, delivery, total: goods + delivery + tax }
  }
  const sum = (amounts) => amounts.reduce((total, amount) => total + amount, 0)

  /** What is different from the order that was paid: each change in words, with what it does to the money. */
  function difference() {
    const changes = []
    for (const line of lines) {
      const { count, paid, name, sizes } = line
      const other = Boolean(sizes) && sizes.value !== paid.size
      if (count === paid.count && (!other || !count)) continue
      const words = !count ? 'taken out'
        : !paid.count ? `${count > 1 ? `${count} ` : ''}added`
          : !other ? `${count} instead of ${paid.count}`
            : count === paid.count ? `${sizes.value} cups instead of ${paid.size}`
              : `${count} with ${sizes.value} cups instead of ${paid.count} with ${paid.size}`
      changes.push({ line, other, name, words, amount: costs(line) - was(line) })
    }
    const before = bill(sum(lines.map(was)))
    const after = bill(sum(lines.map(costs)))
    return {
      changes, before, after,
      moved: after.total > 0 && goes.value !== address,
      amount: after.total - before.total,
      canceled: !after.total && before.total > 0
    }
  }

  const write = (element, cents) => {
    element.value = (cents / 100).toFixed(2)
    element.textContent = money(cents)
  }
  const row = (term, amount, quiet = false) => {
    const value = make('dd', 'm(0)', amount)
    if (typeof amount === 'number') {
      const data = document.createElement('data')
      write(data, amount)
      value.replaceChildren(data)
    }
    return make('div', 'flex flex-wrap items-baseline justify-between col-gap-md row-gap-3xs', make('dt', quiet ? 'fg-text-muted' : '(flex:1_1_8rem)', term), value)
  }
  /** A change by its thing and what happened to it, which stays in one piece where the line is narrow. */
  const named = ({ name, words }) => {
    const change = document.createDocumentFragment()
    change.append(`${name}, `, make('span', 'inline-block', words))
    return change
  }
  const say = (words) => { find('status').textContent = words }
  /** The line under the title. What it says in between is strong. */
  const note = (first, strong = '', last = '') => {
    find('note').replaceChildren(first, ...strong ? [make('strong', 'font-medium fg-text-strong', strong), last] : [])
  }
  const inWords = ({ amount }) => amount < 0 ? `you get back ${money(-amount)}`
    : amount > 0 ? `you pay ${money(amount)} more` : 'the price stays the same'
  /** Said after every change: what was done, and what it comes to. */
  const report = (words, now) => say(`${words} ${now.canceled ? 'This cancels the order: ' : 'Now '}${inWords(now)}.`)
  const last = (count) => count === 1 ? 'This is the last one.' : `These are the last ${count}.`

  function drawLines() {
    for (const line of lines) {
      const { element, count, paid, sizes, field, steps } = line
      const most = sizes ? Number(option(line).dataset.most) : line.most
      if (most && Number(field.max) !== most) field.max = String(most)
      if (steps.value !== Math.max(count, 1) && document.activeElement !== field) steps.value = Math.max(count, 1)
      const off = !count
      element.hidden = off && !paid.count
      find('in', element).hidden = off
      find('gone', element).hidden = !off
      element.toggleAttribute('data-out', off && paid.count > 0 && state !== 'canceled')
      find('controls', element).hidden = state === 'canceled'
      find('about', element).textContent = off && paid.count && state !== 'canceled' ? 'Taken out' : count === most ? `${line.about}. ${last(most)}` : line.about
      write(find('amount', element), costs(line))
      find('amount', element).hidden = off
      const before = find('was', element)
      before.hidden = !paid.count || was(line) === costs(line)
      before.lastElementChild.textContent = money(was(line))
    }
    find('offer').hidden = !lines.at(-1).element.hidden || !lines.at(-1).most || state === 'canceled'
    find('goes').hidden = state === 'canceled' || lines.every(({ count }) => !count)
    find('street').textContent = goes.selectedOptions[0].dataset.address
  }

  function drawBill() {
    const now = difference()
    const { changes, moved, amount, canceled, before, after } = now
    const changed = changes.length > 0 || moved
    find('word').textContent = amount < 0 ? 'You get back' : amount > 0 ? 'You pay' : changed ? 'The price stays the same' : 'Nothing is changed yet'
    write(find('total'), Math.abs(amount))
    find('more').hidden = amount <= 0
    find('where').textContent = canceled ? 'With nothing left in the parcel, this cancels the order. The money goes to the Visa ending in 4821, in three to five days.'
      : amount < 0 ? 'To the Visa ending in 4821, in three to five days.'
        : amount > 0 ? 'From the Visa ending in 4821, when you confirm.'
          : changed ? 'Nothing to pay, and nothing to get back.' : 'Change something, and the difference stands here.'
    const tax = after.tax - before.tax
    const rows = changes.map(({ amount, ...change }) => row(named(change), amount))
    if (moved) rows.push(row(`Goes to ${goes.selectedOptions[0].textContent}`, 'Free'))
    if (after.delivery !== before.delivery) rows.push(row('Delivery', after.delivery - before.delivery))
    if (tax) rows.push(row('Tax, 5%', tax))
    find('changes').replaceChildren(...rows)
    find('rows').hidden = !changed
    write(find('paid'), before.total)
    write(find('new'), after.total)
    find('confirm').hidden = !changed
    find('act').textContent = canceled ? 'Cancel the order' : amount > 0 ? `Pay ${money(amount)} more` : 'Change the order'
    reset.firstElementChild.textContent = changed ? 'Undo everything' : 'Cancel the whole order'
    find('bar-word').textContent = amount < 0 ? 'You get back' : amount > 0 ? 'You pay' : 'The price stays the same'
    find('bar-sum').textContent = amount ? `${money(Math.abs(amount))}${amount > 0 ? ' more' : ''}` : ''
    watch()
    return now
  }

  function draw() {
    // A button that was held down while the time ran out may still be counting.
    if (state === 'late') return difference()
    // The next change after a kept one opens the bill again, from what is paid by now.
    if (state === 'done') {
      state = 'open'
      find('done').hidden = true
      find('buttons').hidden = false
      find('title').textContent = 'Change your order'
    }
    find('alert').replaceChildren()
    drawLines()
    return drawBill()
  }

  /** On a narrow page the bill is under the list, so a bar at the foot says the sum until the bill's own is in view. */
  let seen = true
  const watch = () => {
    const { changes, moved } = difference()
    find('bar').inert = seen || state !== 'open' || !(changes.length || moved)
  }
  const sight = new IntersectionObserver((entries) => {
    seen = entries.at(-1).isIntersecting
    watch()
  }, { root: root.ownerDocument, rootMargin: '1000000px 0px 0px' })
  sight.observe(find('total'))

  /** A count that is left empty or out of range: none takes the thing out, too many is as many as there are. */
  function settle(line) {
    // A field that leaves with its thing says so once more on its way out.
    if (!line.count || state === 'late') return
    const { field, steps } = line
    const typed = field.valueAsNumber
    if (typed <= 0) return void out(line)
    line.count = Number.isNaN(typed) ? line.count : Math.min(Math.max(Math.floor(typed), 1), Number(field.max))
    if (steps.value !== line.count) steps.value = line.count
    const now = draw()
    report(`${line.name}, ${line.count}.${line.count === Number(field.max) ? ` ${last(line.count)}` : ''}`, now)
  }

  function out(line) {
    line.count = 0
    line.steps.value = 1
    const now = draw()
    report(`${line.name}, taken out.`, now)
    ;(line.paid.count ? find('gone', line.element).querySelector('button') : find('add')).focus()
  }

  function back(line, count, words) {
    line.count = count
    line.steps.value = count
    const now = draw()
    report(`${line.name}, ${words}.`, now)
    find('name', line.element).focus()
  }

  for (const line of lines) {
    line.field.addEventListener('input', () => {
      if (!line.field.validity.valid || !line.field.value) return
      line.count = line.field.valueAsNumber
      draw()
    }, { signal })
    line.field.addEventListener('change', () => settle(line), { signal })
    // Enter in a field would press the button that moves the money. Here it only settles the count.
    line.field.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return
      event.preventDefault()
      settle(line)
    }, { signal })
    line.sizes?.addEventListener('change', () => {
      line.count = Math.min(line.count, Number(option(line).dataset.most))
      const now = draw()
      report(`${line.name}, ${line.sizes.value} cups, ${money(costs(line))}.`, now)
    }, { signal })
    find('out', line.element).addEventListener('click', () => out(line), { signal })
    find('gone', line.element).querySelector('button').addEventListener('click', () => back(line, line.paid.count, 'put back'), { signal })
  }
  find('add').addEventListener('click', () => back(lines.at(-1), 1, 'added'), { signal })
  goes.addEventListener('change', () => {
    const now = draw()
    report(`Goes to ${goes.selectedOptions[0].textContent}, ${goes.selectedOptions[0].dataset.address}.`, now)
  }, { signal })

  // One button, so the focus stays on it: it takes everything out of an order that is as it was, or puts it all back.
  reset.addEventListener('click', () => {
    const { changes, moved } = difference()
    const undo = changes.length > 0 || moved
    for (const line of lines) {
      if (undo && line.sizes) line.sizes.value = line.paid.size
      line.count = undo ? line.paid.count : 0
    }
    if (undo) goes.value = address
    const now = draw()
    for (const line of lines) line.steps.value = line.count || 1
    if (undo) say('Everything is as you ordered it.')
    else report('Everything is taken out, and nothing happens before you confirm.', now)
  }, { signal })

  find('see').addEventListener('click', () => {
    find('ticket').scrollIntoView({ block: 'center' })
    find('word').focus({ preventScroll: true })
  }, { signal })

  const warn = (title, description) => {
    const news = find('news').content.firstElementChild.cloneNode(true)
    news.querySelector('.alert-title').textContent = title
    news.querySelector('.alert-description').textContent = description
    find('alert').replaceChildren(news)
    news.scrollIntoView({ block: 'nearest' })
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const asked = difference()
    if (state !== 'open' || act.ariaBusy === 'true' || !(asked.changes.length || asked.moved)) return
    const spinner = Object.assign(make('span', 'spinner spinner-inline'), { ariaHidden: 'true' })
    // The button keeps the focus while it waits, and what it was pressed for cannot change under it.
    act.focus()
    act.ariaBusy = 'true'
    act.prepend(spinner)
    find('open').inert = reset.disabled = true
    let error
    try {
      await save({
        lines: lines.filter(({ count }) => count).map(({ key, count, sizes }) => ({ key, count, size: sizes?.value })),
        address: goes.value,
        difference: asked.amount
      })
    } catch (reason) {
      error = reason ?? {}
    }
    if (signal.aborted) return
    spinner.remove()
    act.ariaBusy = null
    find('open').inert = reset.disabled = false
    if (!error) keep(asked)
    else if (error.closed) close()
    else if (error.gone) sell(error.gone)
    else warn('That did not go through', 'Nothing was changed, charged or paid back. Try again in a moment.')
    tick()
  }, { signal })

  /** The change is made: what is on the page is now the order, and the next change counts from it. */
  function keep({ canceled, amount }) {
    state = canceled ? 'canceled' : 'done'
    if (canceled) {
      clearTimeout(timer)
      find('title').textContent = 'Your order is canceled'
      note('Nothing will be sent, and you get back all you paid.')
      find('reorder').hidden = false
      find('items').textContent = 'Was in the parcel'
      drawLines()
    } else {
      for (const line of lines) line.paid = { count: line.count, size: line.sizes?.value ?? '' }
      address = goes.value
      find('title').textContent = 'Your order is changed'
      drawLines()
    }
    if (amount > 0) find('word').textContent = 'You paid'
    find('where').textContent = amount < 0 ? 'On its way to the Visa ending in 4821, in three to five days.'
      : amount > 0 ? 'Charged to the Visa ending in 4821.' : 'Nothing to pay, and nothing to get back.'
    find('buttons').hidden = true
    find('done').hidden = false
    find('alert').replaceChildren()
    watch()
    say('')
    find('title').focus()
  }

  /** Somebody else was first. The thing goes back to what was ordered, and the new sum needs another yes. */
  function sell(gone) {
    const whole = lines.find(({ key }) => key === gone)
    const line = whole ?? lines.find(({ sizes }) => sizes)
    const { paid, name } = line
    if (whole) line.most = line.count = paid.count
    else {
      const taken = option(line, gone)
      taken.disabled = true
      taken.querySelector('.select-detail').textContent = 'sold out'
      line.sizes.value = paid.size
    }
    const now = draw()
    const stays = !whole ? `The set stays at ${paid.size} cups` : paid.count ? `The order stays at ${WORDS[paid.count] ?? paid.count}` : 'It was not added'
    warn(whole ? `Just sold out: ${name}` : `${gone[0].toUpperCase()}${gone.slice(1)} cups have just sold out`, now.changes.length || now.moved
      ? `${stays}, so now ${inWords(now)}. Nothing was changed yet.`
      : `${stays}, and nothing was charged.`)
    if (find('confirm').hidden) reset.focus()
  }

  /** The parcel is being packed. The page says what was not changed, and for each of it what can still be done. */
  function close() {
    if (state === 'late' || state === 'canceled') return
    const held = form.contains(document.activeElement)
    const { changes, moved, before } = difference()
    const kept = state === 'done'
    state = 'late'
    clearTimeout(timer)
    find('title').textContent = kept ? 'Your order is changed, and it is being packed'
      : !(changes.length || moved) ? 'Your order is being packed' : 'It is being packed as you ordered it'
    note(`The time to change it ended on ${until.replace(/, (?=\d\d:)/, ' at ')}${changes.length || moved ? ', before you confirmed.' : '. What you do not want can go back within 30\u00a0days, free.'}`)
    find('lost').replaceChildren(...changes.map(({ line, other, ...change }) => {
      const item = find('loss').content.firstElementChild.cloneNode(true)
      const { count, paid, name } = line
      const fewer = paid.count - count
      const way = !paid.count ? 'It is not in this parcel. You can still order it on its own.'
        : other && count ? `The set with ${paid.size} cups will come. Send it back within 30\u00a0days, free, and order the other one.`
          : fewer < 0 ? `${paid.count === 1 ? 'One' : `The ${WORDS[paid.count] ?? paid.count} you ordered`} will come. You can order more on their own.`
            : paid.count === 1 ? 'Comes as you ordered. Sending back is free within 30\u00a0days.'
              : `${paid.count === 2 ? 'Both' : `All ${WORDS[paid.count] ?? paid.count}`} will come. Send ${count ? WORDS[fewer] ?? fewer : 'them'} back within 30\u00a0days, free.`
      item.querySelector('h4').append(named(change))
      item.querySelector('p').textContent = way
      item.querySelector('.figure').replaceWith(line.element.querySelector('.figure').cloneNode(true))
      const again = find('again', item)
      if (other || fewer < 0) again.querySelector('.sr-only').textContent = `: ${name}`
      else again.remove()
      return item
    }), ...moved ? [movedAway()] : [])
    find('late').hidden = !(changes.length || moved)
    find('open').hidden = true
    find('alert').replaceChildren()
    find('buttons').hidden = find('done').hidden = find('rows').hidden = find('more').hidden = true
    find('follow').hidden = false
    find('word').textContent = 'You paid'
    write(find('total'), before.total)
    find('where').textContent = changes.length || moved ? 'Nothing more was charged, and nothing is paid back.' : 'From the Visa ending in 4821.'
    find('paid').closest('dl').replaceChildren(row('Goes to', place(address).textContent, true), row('Arrives', '29 to 31\u00a0December', true))
    watch()
    say('')
    if (held) find('title').focus()
    else say(`${find('title').textContent}. ${find('note').textContent}`)
  }
  function movedAway() {
    const item = find('loss').content.firstElementChild.cloneNode(true)
    item.querySelector('h4').textContent = `Goes to ${goes.selectedOptions[0].textContent}`
    item.querySelector('p').textContent = `It goes to ${place(address).textContent}. You can still change the delivery once it is on its way.`
    // The words stand where the others do: in the last column, with or without a picture beside them.
    item.querySelector('.figure').remove()
    item.querySelector('h4').parentElement.style.gridColumn = '-2'
    find('again', item).remove()
    return item
  }

  /** In the last hour the line under the title counts the minutes. A computer that slept is asked again when it wakes. */
  function tick() {
    clearTimeout(timer)
    if (state === 'late' || state === 'canceled') return
    const left = end - Date.now()
    // An answer that is on its way decides whether it was in time.
    if (act.ariaBusy === 'true') return
    if (left <= 0) return void close()
    const minutes = Math.ceil(left / 6e4)
    if (minutes <= 60) {
      note('You can change it for ', minutes === 1 ? 'one minute' : `${minutes} minutes`, ` more. At ${until.slice(-5)} it is packed.`)
      const near = [2, 10].find((limit) => minutes <= limit)
      if (near < told) {
        told = near
        say(`${minutes === 1 ? 'One minute' : `${minutes} minutes`} left to change the order.`)
      }
    } else if (state === 'done') note('You can change it again until ', until, '. Then it is packed.')
    timer = setTimeout(tick, minutes > 60 ? Math.min(left - 36e5, 36e5) : left % 6e4 || 6e4)
  }
  root.ownerDocument.addEventListener('visibilitychange', tick, { signal })

  drawLines()
  drawBill()
  tick()

  return () => {
    controller.abort()
    clearTimeout(timer)
    sight.disconnect()
    for (const { steps } of lines) steps()
    root.innerHTML = arrived
  }
}
