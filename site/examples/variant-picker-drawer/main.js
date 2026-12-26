import { mount as start, availability, money } from '../variant-picker/main.js'

const RETURNS = '18 January'

/**
 * Three colors by eight lengths. Stone is not woven for the longest, Graphite for neither end. Prices are in cents.
 * A pair that is not in the table is not made.
 */
const STOCK = {
  Ivory: { 160: 12, 180: 8, 200: 15, 220: 9, 240: 14, 260: 6, 280: 5, 300: 0 },
  Stone: { 160: 7, 180: 10, 200: 6, 220: 0, 240: 2, 260: 8, 280: 4 },
  Graphite: { 180: 5, 200: 9, 220: 7, 240: 11, 260: 1 }
}
const PRICES = { 160: 8400, 180: 9000, 200: 9600, 220: 10200, 240: 10800, 260: 11400, 280: 12000, 300: 12600 }
const CURTAINS = Object.entries(STOCK).flatMap(([color, lengths]) => Object.entries(lengths).map(([length, stock]) => ({
  sku: `CRN-CT-${color[0]}${length}`, color, size: `${length} cm`, price: PRICES[length], stock, back: RETURNS
})))

/**
 * Write one length: under its number, the price and what there is of it. A browser that draws its own list keeps
 * only the text of an option, so there the two are one line.
 */
function describe(option, variant, color) {
  const words = availability(variant, color)
  const line = variant ? `${money(variant.price)}, ${words[0].toLowerCase()}${words.slice(1)}` : words
  const description = option.querySelector('.select-description')
  if (description) description.textContent = line
  else option.textContent = `${option.value} ${line}`
}

/**
 * The same choice in a drawer that a shelf opens, with the longer list in a select. The table, the rules and the
 * words are the variant picker's; this module gives it other variants and lets a card open the drawer in its color.
 * Returns the function that stops it and puts everything back.
 */
export function mount(root) {
  const controller = new AbortController()
  const drawer = root.querySelector('dialog')
  const stop = start(root, { variants: CURTAINS, describe })

  root.addEventListener('click', ({ target }) => {
    const opener = target.closest('[data-variant-open]')
    if (!opener) return
    const radio = drawer.querySelector(`[name="color"][value="${opener.dataset.variantOpen}"]`)
    if (!radio.checked) {
      radio.checked = true
      radio.dispatchEvent(new Event('change', { bubbles: true }))
    }
    if (drawer.open) drawer.close()
    // Safari gives a pressed button no focus, and a dialog gives the focus back to what had it.
    opener.focus()
    drawer.showModal()
  }, { signal: controller.signal })

  return () => {
    controller.abort()
    stop()
    drawer.close()
    drawer.show()
  }
}
