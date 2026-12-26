import { figures, money, portion, read, rest, share, shares, split, sum } from './split.js'

/**
 * A total split into payments. Each payment has a share and an amount, and writing one writes the other. The sum of
 * both stands under them: when it is not the total, the block says what is left and which payment could take it, and
 * leaves the others as they were written.
 *
 * Nothing is sent. An application saves the schedule on submit. Returns the function that stops it and puts the
 * schedule back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const $ = (selector) => root.querySelector(selector)
  const form = $('form')
  const total = Number(root.dataset.total)
  const rows = [...root.querySelectorAll('[data-part]')]
  const marks = [...root.querySelectorAll('[data-mark]')]
  const errors = rows.map((row) => row.querySelector('.field-error').textContent)
  const first = rows.map((row) => Number(row.dataset.part))
  /** What each payment is, in cents. A payment that is not part of the split is left out. */
  let parts = new Map()
  /** The payment that was written in last, and the cents that rounding put on the last one. */
  let edited
  let rounded = 0

  const used = () => [...parts.keys()]
  const field = (row, name) => row.querySelector(`[data-${name}]`)
  const say = (message) => { $('[data-status]').textContent = message }
  const count = (parts) => ({ 2: 'two', 3: 'three', 4: 'four' })[parts] ?? parts
  /** The payment that takes what is left: the last one that can, and the one that was just written only if no other can. */
  function taker(left) {
    const able = used().filter((row) => parts.get(row) + left > 0)
    return able.filter((row) => row !== edited).at(-1) ?? able.at(-1)
  }

  function draw({ typing } = {}) {
    const each = [...parts.values()]
    const portions = shares(total, each)
    const left = total - sum(each)
    rows.forEach((row) => {
      const index = used().indexOf(row)
      row.hidden = index < 0
      const mark = marks[rows.indexOf(row)]
      mark.hidden = index < 0
      if (index < 0) return
      if (typing !== field(row, 'share')) field(row, 'share').value = share(portions[index])
      if (typing !== field(row, 'amount')) field(row, 'amount').value = figures(each[index])
      mark.style.setProperty('--value', each[index])
      mark.querySelector('.breakdown-value').textContent = `${share(portions[index])}%`
    })
    const open = $('[data-open]')
    open.hidden = left <= 0
    open.style.setProperty('--value', Math.max(left, 0))
    open.querySelector('.breakdown-value').textContent = money(Math.max(left, 0))
    $('[data-sum-share]').textContent = `${share(sum(portions))}%`
    $('[data-sum]').textContent = money(sum(each))
    const words = left > 0 ? `${money(left)} still to place.`
      : left < 0 ? `${money(-left)} more than the quote.`
        : `The ${count(each.length)} payments add up to the quote.${rounded ? ` The last one has the ${Math.abs(rounded) === 1 ? 'cent' : `${Math.abs(rounded)} cents`} that rounding left.` : ''}`
    $('[data-words]').textContent = words
    $('[data-off]').hidden = !left
    $('[data-even]').hidden = Boolean(left)
    const offer = $('[data-offer]')
    const row = left && taker(left)
    offer.hidden = !row
    if (row) offer.textContent = `${left > 0 ? 'Put it on' : 'Take it off'} ${row.dataset.called}`
    return { left, words }
  }

  /** A split by weights, one for each payment. A weight of nothing leaves the payment out. */
  function preset(weights) {
    const cents = split(total, weights.filter(Boolean))
    parts = new Map(rows.filter((row, index) => weights[index]).map((row, index) => [row, cents[index]]))
    const even = cents.slice(0, -1).map((each, index) => total * weights.filter(Boolean)[index] / sum(weights) - each)
    rounded = Math.round(sum(even))
    edited = undefined
    rows.forEach(accept)
    return draw()
  }

  const accept = (row) => row.querySelectorAll('input').forEach((input) => input.removeAttribute('aria-invalid'))
  const wrong = () => used().flatMap((row) => [...row.querySelectorAll('[aria-invalid="true"]')])[0]

  root.addEventListener('input', ({ target }) => {
    const row = target.closest('[data-part]')
    if (target.matches('.segmented-input')) return say(preset(target.value.split(' ').map(Number)).words)
    if (!row || !target.matches('input')) return
    accept(row)
    $('[data-saved]').hidden = true
    for (const each of root.querySelectorAll('.segmented-input')) each.checked = false
    const typed = read(target.value)
    if (!typed) return
    edited = row
    rounded = 0
    const byShare = target.matches('[data-share]')
    if (byShare && typed > 10000) return
    parts.set(row, byShare ? portion(total, typed) : typed)
    // Three shares of a total can make 100% and still miss it by a cent. That cent is not a mistake to put right.
    if (byShare) {
      rounded = rest(total, [...parts.values()])
      const last = used().at(-1)
      parts.set(last, parts.get(last) + rounded)
    }
    draw({ typing: target })
  }, { signal })

  root.addEventListener('change', ({ target }) => {
    const row = target.closest('[data-part]')
    if (!row || !target.matches('input')) return
    const typed = read(target.value)
    const byShare = target.matches('[data-share]')
    if (!typed || byShare && typed > 10000) {
      row.querySelector('.field-error').textContent = byShare ? 'Write a share above 0 and up to 100, such as 30.' : errors[rows.indexOf(row)]
      target.setAttribute('aria-invalid', 'true')
      return
    }
    say(`${row.dataset.name}, ${money(parts.get(row))}. ${draw().words}`)
  }, { signal })

  $('[data-offer]').addEventListener('click', () => {
    const left = total - sum([...parts.values()])
    const row = taker(left)
    parts.set(row, parts.get(row) + left)
    edited = undefined
    const { words } = draw()
    field(row, 'amount').focus()
    say(`${row.dataset.name}, ${money(parts.get(row))}. ${words}`)
  }, { signal })

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const field = wrong()
    if (field) return field.focus()
    const left = total - sum([...parts.values()])
    if (left) {
      // The button is never dead. Pressed too early, it leads to what would put the schedule right.
      ;($('[data-offer]').hidden ? used().at(-1).querySelector('input') : $('[data-offer]')).focus()
      return say(`Not saved. ${draw().words}`)
    }
    $('[data-saved]').hidden = false
    say('The schedule is saved with the quote.')
  }, { signal })
  form.addEventListener('change', () => { $('[data-saved]').hidden = true }, { signal, capture: true })

  parts = new Map(rows.map((row, index) => [row, first[index]]))
  draw()
  return () => {
    controller.abort()
    form.reset()
    parts = new Map(rows.map((row, index) => [row, first[index]]))
    rounded = 0
    rows.forEach(accept)
    draw()
    $('[data-saved]').hidden = true
    say('')
  }
}
