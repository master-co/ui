/** What the shop takes off a set, by how many of its things are in it. */
const RATES = [0, 0, .05, .1]

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
/** To the cent, half a cent up, whatever a binary fraction made of it: 3.015 is 3.02. */
const cents = (amount) => Math.round((amount * 100).toFixed(4)) / 100

/**
 * Things bought together. Ticking one adds it to the set: the picture stands or fades, the price and the saving
 * are worked out again, and the button says how many it adds. With nothing ticked the button waits and the line
 * above it says why. Nothing is sent. Returns the function that stops it and puts everything back.
 */
export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-bundle-${name}]`)
  const form = root.querySelector('form')
  const boxes = [...form.querySelectorAll('[name="item"]')]
  const add = find('add')
  const status = find('status')

  function sum() {
    const ticked = boxes.filter((box) => box.checked)
    const full = ticked.reduce((amount, box) => amount + Number(box.dataset.price), 0)
    const rate = RATES[ticked.length]
    const saving = cents(full * rate)
    for (const box of boxes) box.closest('[data-bundle-item]').toggleAttribute('data-out', !box.checked)
    find('was').hidden = !saving
    find('was').lastElementChild.textContent = dollars.format(full)
    find('total').textContent = dollars.format(full - saving)
    find('saving').textContent = [
      'Tick something to add it to the cart.',
      'Add another and save 5%.',
      `You save ${dollars.format(saving)}. All three take 10% off.`,
      `You save ${dollars.format(saving)}, 10% on the three.`,
    ][ticked.length]
    add.disabled = !ticked.length
    add.textContent = ticked.length ? `Add ${ticked.length} to cart` : 'Add to cart'
    return { count: ticked.length, total: full - saving }
  }

  form.addEventListener('change', () => {
    status.textContent = ''
    sum()
  }, { signal })

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const { count, total } = sum()
    status.textContent = `${count === 1 ? 'One thing' : `${count} things`} added to your cart, for ${dollars.format(total)}.`
  }, { signal })

  return () => {
    controller.abort()
    form.reset()
    status.textContent = ''
    sum()
  }
}
