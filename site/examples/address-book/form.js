/**
 * How a country writes an address: the parts it asks for, in the order people there give them, and the lines on the
 * parcel. `level` is the part's name for autofill, where the widest area is the first level: Taipei is one in Taiwan,
 * and Taito-ku is a second level in Tokyo. A town with nothing written above it stays on the second level, where
 * browsers keep the city. Add the countries you serve.
 */
const digits = (pattern, error) => ({ pattern, error, inputMode: 'numeric' })
const STREET = { label: 'Street and number', level: 'address-line1', error: 'Write the street and the number.' }

export const COUNTRIES = {
  TW: {
    name: 'Taiwan',
    parts: {
      street: { label: 'Street, number and floor', level: 'address-line1', error: 'Write the street, the number and the floor.' },
      district: { label: 'District', level: 'address-level2', error: 'Write the district.' },
      city: { label: 'City or county', level: 'address-level1', error: 'Write the city or the county.' },
      postal: { label: 'Postal code', level: 'postal-code', ...digits('\\d{3}(\\d{2,3})?', 'Three to six digits, such as 106.') }
    },
    lines: ['{street}', '{district}, {city} {postal}']
  },
  JP: {
    name: 'Japan',
    parts: {
      postal: { label: 'Postal code', level: 'postal-code', ...digits('\\d{3}-?\\d{4}', 'Seven digits, such as 111-0051.') },
      area: { label: 'Prefecture', level: 'address-level1', error: 'Write the prefecture.' },
      city: { label: 'City or ward', level: 'address-level2', error: 'Write the city or the ward.' },
      street: { label: 'Block, building and floor', level: 'address-line1', error: 'Write the block, the building and the floor.' }
    },
    lines: ['{street}', '{city}, {area} {postal}'],
    tidy: (code) => code.replace(/^(\d{3})(\d{4})$/, '$1-$2')
  },
  DE: {
    name: 'Germany',
    parts: {
      street: STREET,
      postal: { label: 'Postal code', level: 'postal-code', ...digits('\\d{5}', 'Five digits, such as 10115.') },
      city: { label: 'Town or city', level: 'address-level2', error: 'Write the town or the city.' }
    },
    lines: ['{street}', '{postal} {city}']
  },
  GB: {
    name: 'United Kingdom',
    parts: {
      street: STREET,
      city: { label: 'Town or city', level: 'address-level2', error: 'Write the town or the city.' },
      postal: { label: 'Postcode', level: 'postal-code', pattern: '[A-Za-z]{1,2}\\d[A-Za-z\\d]? ?\\d[A-Za-z]{2}', error: 'Letters and digits, such as SW1A 1AA.' }
    },
    lines: ['{street}', '{city}', '{postal}'],
    tidy: (code) => code.toUpperCase().replace(/^(\S+?)(\d[A-Z]{2})$/, '$1 $2')
  },
  US: {
    name: 'United States',
    parts: {
      street: { label: 'Street, number and apartment', level: 'address-line1', error: 'Write the number, the street and the apartment.' },
      city: { label: 'City', level: 'address-level2', error: 'Write the city.' },
      area: { label: 'State', level: 'address-level1', pattern: '[A-Za-z]{2}', error: 'Two letters, such as NY.' },
      postal: { label: 'ZIP code', level: 'postal-code', ...digits('\\d{5}(-\\d{4})?', 'Five digits, such as 10001.') }
    },
    lines: ['{street}', '{city}, {area} {postal}']
  }
}

/**
 * Write an address into an element, line by line as its country does. A part that is still missing is named in its
 * place, in muted ink, so the shape of the address is there before the address is.
 */
export function writeAddress(element, address) {
  const { name, parts, lines } = COUNTRIES[address.country]
  const missing = (label) => Object.assign(document.createElement('span'), { className: 'fg-text-muted', textContent: label })
  const written = [[address.name || missing('Name')]]
  if (address.company) written.push([address.company])
  // A template splits into its words and its parts: every second piece is the name of a part.
  for (const line of lines) written.push(line.split(/\{(\w+)\}/).map((piece, index) => (index % 2 ? address[piece] || missing(parts[piece].label) : piece)))
  written.push([name])
  element.replaceChildren(...written.flatMap((line, index) => (index ? [document.createElement('br'), ...line] : line)))
}

/**
 * An address form that follows its country. The fields are in the page; the script puts them in the country's order,
 * gives them its words, its pattern and its autofill names, and hides the ones the country does not write. What was
 * typed stays in its field when the country changes.
 *
 * Returns `{ read, fill, stop }`: the address as it is kept, a way to put one in, and the end of it.
 */
export function addressForm(form) {
  const controller = new AbortController()
  const { signal } = controller
  const { country } = form.elements
  const room = form.querySelector('[data-address-fields]')
  const label = form.querySelector('[data-label]')
  const fields = Object.fromEntries([...room.querySelectorAll('[data-part]')].map((field) => [field.dataset.part, field]))

  function read() {
    const { parts } = COUNTRIES[country.value]
    const text = (name) => form.elements[name]?.value.trim() ?? ''
    return { country: country.value, name: text('name'), company: text('company'), ...Object.fromEntries(Object.keys(parts).map((part) => [part, text(part)])) }
  }

  function follow() {
    const { parts } = COUNTRIES[country.value]
    room.append(...Object.keys(parts).map((part) => fields[part]))
    for (const [part, field] of Object.entries(fields)) {
      const rule = parts[part]
      const input = field.querySelector('input')
      field.hidden = !rule
      input.disabled = !rule
      input.required = Boolean(rule)
      if (!rule) continue
      field.querySelector('label').textContent = rule.label
      field.querySelector('.field-error').textContent = rule.error
      input.autocomplete = rule.level
      input.inputMode = rule.inputMode ?? ''
      if (rule.pattern) input.pattern = rule.pattern
      else input.removeAttribute('pattern')
    }
    writeAddress(label, read())
  }

  function fill(address = { country: 'TW' }) {
    form.reset()
    country.value = address.country
    for (const name of ['name', 'company', ...Object.keys(fields)]) form.elements[name].value = address[name] ?? ''
    follow()
  }

  country.addEventListener('change', follow, { signal })
  form.addEventListener('input', () => writeAddress(label, read()), { signal })
  form.addEventListener('change', ({ target }) => {
    const { tidy } = COUNTRIES[country.value]
    if (target.name === 'postal' && tidy) target.value = tidy(target.value.trim())
    writeAddress(label, read())
  }, { signal })

  return { read, fill, stop: () => controller.abort() }
}
