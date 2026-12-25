import { stepper } from '@master/ui/behaviors/stepper.js'

/** What the shop's server would know: the tax that was paid, what a collection costs and whose fault a reason is. */
const TAX = .05
const COLLECTING = 6
const OURS = ['damaged', 'wrong']

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const money = (amount) => dollars.format(amount).replace('-', '−')
const cents = (amount) => Math.round(amount * 100) / 100

/**
 * A request to return something. Ticking a thing opens its questions: how many, and why. The sum follows every
 * answer: the things, the tax that was paid on them, and the collection, which is free when a reason says that
 * the shop made the mistake. With nothing ticked the button waits, and the line under it says why. Once the
 * request is sent the button rests until an answer changes, so it never goes twice. Nothing is sent. Returns
 * the function that stops it and puts everything back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-return-${name}]`)
  const form = root.querySelector('form')
  const items = [...root.querySelectorAll('[data-return-item]')].map((item) => ({
    item,
    box: item.querySelector('.checkbox'),
    detail: item.querySelector('[data-return-detail]'),
    why: item.querySelector('[data-return-why]'),
    quantity: item.querySelector('.stepper') && stepper(item.querySelector('.stepper')),
    most: item.querySelector('.stepper-field')?.max,
  }))
  const send = find('send')
  const note = find('note')
  const status = find('status')
  const asks = send.textContent
  const waits = note.textContent

  const write = (name, amount) => {
    const data = root.querySelector(`[data-return-sum="${name}"]`)
    data.value = amount.toFixed(2)
    data.textContent = money(amount)
  }

  function draw() {
    const chosen = items.filter(({ box }) => box.checked)
    for (const { box, detail } of items) {
      detail.hidden = !box.checked
      detail.querySelector('fieldset').disabled = !box.checked
    }
    let count = 0
    let worth = 0
    for (const { item, quantity, most } of chosen) {
      // A number typed past what was bought is the field's error; the sum never promises more than was paid.
      const many = quantity ? Math.min(Math.max(Math.trunc(quantity.value), 1), most) : 1
      count += many
      worth += many * Number(item.dataset.price)
    }
    const ours = chosen.some(({ why }) => OURS.includes(why.value))
    const collected = form.elements.way.value === 'collect' && count > 0
    const fee = collected && !ours ? COLLECTING : 0
    const tax = cents(worth * TAX)
    const total = Math.max(0, worth + tax - fee)
    root.querySelector('[data-return-term="items"]').textContent = count === 1 ? '1 item' : `${count} items`
    write('items', worth)
    write('tax', tax)
    write('collect', -fee)
    if (!fee) root.querySelector('[data-return-sum="collect"]').textContent = 'Free'
    write('total', total)
    find('fee').hidden = !collected
    find('collect').textContent = ours ? 'Free' : money(COLLECTING)
    send.disabled = !count
    send.removeAttribute('aria-disabled')
    send.textContent = asks
    note.textContent = count ? waits : 'Tick what goes back first.'
    return total
  }

  form.addEventListener('input', draw, { signal })
  form.addEventListener('change', () => { status.textContent = `You get back ${money(draw())}.` }, { signal })
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    if (send.ariaDisabled === 'true') return
    note.textContent = `We write to you within a day. You get back ${money(draw())}.`
    status.textContent = `Sent. ${note.textContent}`
    send.setAttribute('aria-disabled', 'true')
    send.textContent = 'Sent'
  }, { signal })

  return () => {
    controller.abort()
    for (const { quantity } of items) quantity?.()
    form.reset()
    draw()
    status.textContent = ''
  }
}
