/**
 * What the shop sells: one row to a thing with a stock of its own, its price in cents. A pair with no row is not
 * made. A row with nothing left says when more arrive. The server owns this table; the page holds a copy of it.
 */
const COVERS = [
  { sku: 'CRN-DC-IS', color: 'Ivory', size: 'Single', price: 11800, stock: 9 },
  { sku: 'CRN-DC-ID', color: 'Ivory', size: 'Double', price: 13800, stock: 14 },
  { sku: 'CRN-DC-IQ', color: 'Ivory', size: 'Queen', price: 15800, stock: 12 },
  { sku: 'CRN-DC-IK', color: 'Ivory', size: 'King', price: 17800, stock: 6 },
  { sku: 'CRN-DC-SS', color: 'Stone', size: 'Single', price: 11800, stock: 0, back: '18 January' },
  { sku: 'CRN-DC-SD', color: 'Stone', size: 'Double', price: 13800, stock: 8 },
  { sku: 'CRN-DC-SQ', color: 'Stone', size: 'Queen', price: 15800, stock: 2 },
  { sku: 'CRN-DC-GD', color: 'Graphite', size: 'Double', price: 13800, stock: 7 },
  { sku: 'CRN-DC-GQ', color: 'Graphite', size: 'Queen', price: 15800, stock: 0, back: '18 January' },
  { sku: 'CRN-DC-GK', color: 'Graphite', size: 'King', price: 17800, stock: 1 }
]

/** With this many or fewer a shopper is told the number. With more, it would change nothing for them. */
const LOW = 3
/** The shopper is signed in, so nobody has to type where to write. */
const EMAIL = 'yiching@atlaslabs.dev'

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', trailingZeroDisplay: 'stripIfInteger' })
export const money = (cents) => dollars.format(cents / 100)

export const isLow = (variant) => Boolean(variant?.stock) && variant.stock <= LOW

/** The three facts that must not look alike, and the one that needs no attention. */
export function availability(variant, color) {
  if (!variant) return `Not made in ${color}`
  if (!variant.stock) return `Sold out until ${variant.back}`
  return isLow(variant) ? `${variant.stock} left` : 'In stock'
}

/** Write one size: what there is of it, in the tone of a warning when it is running out, and its price or a bell. */
function describeChoice(radio, variant, color) {
  const find = (part) => radio.closest('.choice').querySelector(part)
  find('.choice-description').textContent = availability(variant, color)
  find('.choice-description').classList.toggle('fg-text-amber', isLow(variant))
  find('[data-variant-amount]').textContent = variant ? money(variant.price) : ''
  find('[data-variant-amount]').hidden = !variant?.stock
  find('[data-variant-bell]').hidden = variant?.stock !== 0
}

/**
 * Two options of one product, color by size, where not every pair is made and not every one is there.
 *
 * A color can always be chosen. When the size a shopper asked for is not made in it, the size moves to the nearest
 * one that is, and a line says so. What they asked for is kept: in the next color that has it, the size goes back.
 * A size that is sold out can be chosen too, and the button then offers to write.
 *
 * The color, the size and the button are a form, so without this module the server answers. The sizes may be radios
 * or the options of a select: `describe` writes one of them. Nothing is bought. Returns the function that stops it
 * and puts everything back.
 */
export function mount(root, { variants = COVERS, describe = describeChoice } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-variant-${name}]`)
  const form = find('form')
  const { color, size } = form.elements
  const options = [...form.querySelectorAll('input[name="size"], select[name="size"] option')]
  const sizes = options.map(({ value }) => value)
  const buy = find('buy')
  const undo = find('undo')
  const mark = find('chosen')
  const standing = find('note').textContent
  const variantOf = (inColor, inSize) => variants.find((variant) => variant.color === inColor && variant.size === inSize)

  /** The size the shopper chose by hand, whatever a color has made of it since. */
  let asked = size.value
  /** How many of each are in the cart, and which of those that are sold out will be written about. */
  const cart = new Map()
  const waiting = new Set()

  /** Of the sizes made in a color, the one nearest to the size asked for. Of two as near, the larger: it still covers. */
  function nearest(inColor) {
    const steps = (one) => sizes.indexOf(one) - sizes.indexOf(asked)
    return sizes.filter((one) => variantOf(inColor, one)).sort((a, b) => Math.abs(steps(a)) - Math.abs(steps(b)) || steps(b) - steps(a))[0]
  }

  /** Everything the page says follows from the two values, the table and what was already pressed. */
  function show(moved = '') {
    const chosen = variantOf(color.value, size.value)
    for (const option of options) {
      const variant = variantOf(color.value, option.value)
      option.disabled = !variant
      describe(option, variant, color.value)
    }

    const { picture, alt } = form.querySelector('[name="color"]:checked').dataset
    if (find('picture').getAttribute('src') !== picture) Object.assign(find('picture'), { src: picture, alt })
    // The currency mark stands in an element of its own.
    find('price').textContent = money(chosen.price).slice(1)
    find('color').textContent = chosen.color
    // The size in words stands beside its legend. A closed select shows it already, so what there is of it stands there.
    if (find('size')) find('size').textContent = chosen.size
    if (find('state')) {
      find('state').textContent = availability(chosen)
      find('state').classList.toggle('fg-text-amber', isLow(chosen))
    }
    // One line has two uses, so nothing below it moves: what the size fits, or why it is not the one asked for.
    find('fit').textContent = moved || options[sizes.indexOf(chosen.size)].dataset.fit
    find('fit').classList.toggle('fg-text-strong', Boolean(moved))
    find('fit').classList.toggle('fg-text-muted', !moved)
    for (const row of root.querySelectorAll('[data-variant-row]')) {
      if (row.dataset.variantRow !== chosen.size) row.removeAttribute('aria-current')
      else {
        row.setAttribute('aria-current', 'true')
        row.querySelector('.table-primary > span').append(' ', mark)
      }
    }

    const held = cart.get(chosen.sku) ?? 0
    const all = held > 0 && held === chosen.stock
    const told = waiting.has(chosen.sku)
    buy.querySelector('span').textContent = told ? 'You are on the list' : chosen.stock ? 'Add to cart' : 'Notify me when it is back'
    buy.querySelector('.icon').toggleAttribute('hidden', Boolean(chosen.stock))
    // Not `disabled`: the button keeps the focus it was pressed with, and the line under it says why it rests.
    buy.setAttribute('aria-disabled', String(all || told))
    if (told) find('note').textContent = `We will write to ${EMAIL}.`
    else if (!chosen.stock) find('note').textContent = `One email, to ${EMAIL}.`
    else if (held) find('note').textContent = `${!all ? held : held === 1 ? 'The last one is' : `All ${held} are`} in your cart, ${money(held * chosen.price)}.`
    else find('note').textContent = standing
    undo.hidden = !held && !told
    return chosen
  }

  const say = (...sentences) => { find('status').textContent = sentences.filter(Boolean).join(' ') }

  form.addEventListener('change', ({ target }) => {
    let moved = ''
    if (target.name === 'size') asked = size.value
    else {
      const before = size.value
      const next = nearest(color.value)
      if (next !== asked) moved = `${asked} is not made in ${color.value}, so this is ${next}.`
      else if (before !== asked) moved = `${asked} again, as you chose.`
      size.value = next
    }
    const chosen = show(moved)
    say(`${chosen.color}, ${chosen.size}.`, moved, `${money(chosen.price)}. ${availability(chosen)}.`)
  }, { signal })

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    if (buy.ariaDisabled === 'true') return
    const { sku, stock } = variantOf(color.value, size.value)
    if (stock) cart.set(sku, (cart.get(sku) ?? 0) + 1)
    else waiting.add(sku)
    show()
    say(`${color.value}, ${size.value}.`, find('note').textContent)
  }, { signal })

  undo.addEventListener('click', () => {
    const { sku } = variantOf(color.value, size.value)
    if (!waiting.delete(sku)) cart.set(sku, cart.get(sku) - 1)
    show()
    say('Taken back.', cart.get(sku) ? find('note').textContent : '')
    if (undo.hidden) buy.focus()
  }, { signal })

  show()

  return () => {
    controller.abort()
    cart.clear()
    waiting.clear()
    form.reset()
    show()
    say()
  }
}
