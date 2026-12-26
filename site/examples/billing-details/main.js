import { tags } from '@master/ui/behaviors/tags.js'

const pause = (time) => new Promise((resolve) => { setTimeout(resolve, time) })

/**
 * Stands in for the server, which asks the register of the country: whose a tax ID is, `{}` when the register only
 * says that it exists, as the German one does, and nothing when it does not. A rejection means that no answer came.
 */
async function askRegister({ country, tax }) {
  await pause(700)
  if (country === 'DE') return {}
  return { 12345675: { name: 'Atlas Labs Co., Ltd.' }, 12345670: { name: 'Harbor Supply Co., Ltd.' } }[tax]
}

const sum = (numbers) => numbers.reduce((all, each) => all + each, 0)

/** Taiwan: the products of the digits and 1 2 1 2 1 2 4 1, digit by digit, add up to a multiple of five. */
function fitsTaiwan(tax) {
  const total = sum([...tax].map((digit, at) => digit * [1, 2, 1, 2, 1, 2, 4, 1][at]).map((product) => Math.floor(product / 10) + product % 10))
  // A seven in the seventh place gives 28, whose digits add up to 10. That counts as 1 or as 0.
  return total % 5 === 0 || (tax[6] === '7' && total % 5 === 4)
}

/** Japan: the first of the thirteen digits is worked out from the other twelve. */
function fitsJapan(tax) {
  return 9 - sum([...tax.slice(1)].reverse().map((digit, at) => digit * (at % 2 ? 2 : 1))) % 9 === Number(tax[0])
}

/** Germany: the last of the nine digits is worked out from the other eight, by ISO 7064, MOD 11,10. */
function fitsGermany(tax) {
  let product = 10
  for (const digit of tax.slice(2, 10)) product = ((Number(digit) + product) % 10 || 10) * 2 % 11
  return (11 - product) % 10 === Number(tax[10])
}

const STREET = ['Street address', 'Write the street and the number.']

/**
 * What an address is made of, country by country: its fields in the order they are asked for, the line under the
 * street on the invoice, and the tax ID when the country has one that belongs on it.
 */
const countries = {
  TW: {
    fields: { street: STREET, level2: ['District', 'Write the district.'], level1: ['City or county', 'Write the city or county.'], postal: ['Postal code', 'Three, five or six digits.'] },
    postal: '\\d{3}(\\d{2,3})?',
    place: '{level2}, {level1} {postal}',
    tax: { label: 'Tax ID', hint: 'Eight digits.', clean: (tax) => tax, form: /^\d{8}$/, wrong: 'A Taiwanese tax ID is eight digits.', fits: fitsTaiwan }
  },
  JP: {
    fields: { postal: ['Postal code', 'Seven digits, such as 111-0051.'], level1: ['Prefecture', 'Write the prefecture.'], level2: ['City or ward', 'Write the city or the ward.'], street: ['Block, building and floor', 'Write the block, the building and the floor.'] },
    postal: '\\d{3}-?\\d{4}',
    place: '{level2}, {level1} {postal}',
    tax: { label: 'Corporate number', hint: 'Thirteen digits.', clean: (tax) => tax.replace(/^T/, ''), form: /^\d{13}$/, wrong: 'A corporate number is thirteen digits.', fits: fitsJapan }
  },
  DE: {
    fields: { street: STREET, postal: ['Postal code', 'Five digits.'], level2: ['City', 'Write the city.'] },
    postal: '\\d{5}',
    place: '{postal} {level2}',
    tax: { label: 'VAT number', hint: 'DE and nine digits.', clean: (tax) => tax.replace(/^(?=\d)/, 'DE'), form: /^DE\d{9}$/, wrong: 'A German VAT number is DE and nine digits.', fits: fitsGermany }
  },
  US: {
    fields: { street: STREET, level2: ['City', 'Write the city.'], level1: ['State', 'Write the state.'], postal: ['ZIP code', 'Five digits, or nine.'] },
    postal: '\\d{5}(-?\\d{4})?',
    place: '{level2}, {level1} {postal}'
  }
}

/** The fields that belong to one country, and are kept apart for each. */
const local = ['street', 'level2', 'level1', 'postal', 'tax']
/** Two spellings of one name: capitals, full stops and spaces are not what tells companies apart. */
const alike = (one, other) => [one, other].map((name) => name.toLowerCase().replace(/[\s.,]/g, '')).every((name, _, all) => name === all[0])

/** Keep the last two words of a name on one line, so that no line starts with "Ltd." alone. */
const kept = (words) => words.replace(/ (?=\S+$)/, '\u00a0')

/** The same field as if nobody had been in it. One that was filled and is empty now would be red at once. */
function untouched(field) {
  const fresh = field.ownerDocument.createElement('input')
  for (const { name, value } of field.attributes) fresh.setAttribute(name, value)
  field.replaceWith(fresh)
  return fresh
}

/**
 * Billing details: who the invoices are made out to, and the head of the next invoice drawn from it.
 *
 * The markup is what the server has. The script keeps that as `saved` and reads what the fields hold as a draft. The
 * invoice is drawn from the draft, with a mark on every line that differs from what is saved.
 *
 * The country decides the fields. What was written for one country is kept while another is looked at.
 *
 * Two things are asked of a tax ID. Whether it can be one at all is worked out here, from its length and its check
 * digit, when the field is left. Whether it is somebody's only the register knows: `check` receives
 * `{ country, tax }`, and answers `{ name }`, `{}` when the register gives no name, or nothing when there is no such
 * number. It rejects when no answer came. Only the first of the two keeps anyone from saving. `save` receives the
 * draft and rejects when it was not kept. Returns the function that stops the example and puts the page back.
 */
export function mount(root, { check = askRegister, save = () => pause(600) } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-bill-${name}]`)
  const out = (name) => root.querySelector(`[data-bill-out="${name}"]`)
  const holder = (name) => root.querySelector(`[data-bill-field="${name}"]`)
  const arrived = [...root.childNodes].map((node) => node.cloneNode(true))
  const form = find('form')
  const { name, country, tax } = form.elements
  const status = find('status')
  const typed = find('to').querySelector('.input-group-field')
  const refused = find('refused')
  const whole = (address) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)
  const to = tags(find('to'), {
    delimiters: [',', ';', ' '],
    validate(address) {
      if (!whole(address)) refused.textContent = `“${address}” is not a whole address.`
      return whole(address)
    }
  })

  /** What was written for each country, by its code. */
  const written = {}
  /** What the register said of each number, by country and number: `exists` with a `name` or without, `none`, `silent`. */
  const answers = new Map([[`${country.value} ${tax.value}`, { exists: true, name: name.value }]])
  let shown = country.value
  let waiting
  let asked = 0

  const isCompany = () => form.elements.kind.value === 'company'
  const taxOf = () => (isCompany() ? countries[country.value].tax : undefined)
  const tidy = () => {
    const bare = tax.value.toUpperCase().replace(/[\s.-]/g, '')
    return bare && taxOf() ? taxOf().clean(bare) : ''
  }

  /** The number in the field as the register would be asked for it. */
  const asking = () => `${country.value} ${tidy()}`

  function read() {
    const { fields } = countries[country.value]
    const field = (key) => form.elements[key].value.trim()
    return {
      kind: form.elements.kind.value,
      name: field('name'),
      country: country.value,
      ...Object.fromEntries(Object.keys(fields).map((key) => [key, field(key)])),
      tax: tidy(),
      reference: field('reference'),
      to: to.value
    }
  }
  let saved = read()

  /** The lines of the invoice's head, each in its pieces. A part that is still missing is named in its place. */
  function lines(draft) {
    const { place, fields } = countries[draft.country]
    const part = (key, label) => (draft[key] ? { words: draft[key] } : { words: label, missing: true })
    return {
      name: [part('name', draft.kind === 'company' ? 'Company name' : 'Full name')],
      street: [part('street', fields.street[0])],
      // A template splits into its words and its parts: every second piece is the name of a part.
      place: place.split(/\{(\w+)\}/).map((piece, at) => (at % 2 ? part(piece, fields[piece][0]) : { words: piece })),
      country: [{ words: country.querySelector(`[value="${draft.country}"]`).textContent }],
      tax: [{ words: draft.tax || 'None' }],
      reference: [{ words: draft.reference || 'None' }]
    }
  }

  function drawInvoice(draft) {
    const before = lines(saved)
    for (const [key, pieces] of Object.entries(lines(draft))) {
      const written = pieces.map(({ words, missing }) => (missing ? Object.assign(document.createElement('span'), { className: 'fg-text-muted', textContent: words }) : words)).filter(Boolean)
      if (JSON.stringify(pieces) === JSON.stringify(before[key])) out(key).replaceChildren(...written)
      else {
        const mark = Object.assign(document.createElement('mark'), { className: 'mark' })
        mark.append(...written)
        out(key).replaceChildren(mark)
      }
    }
    find('cell').hidden = !taxOf()
    find('cell').querySelector('dt').textContent = taxOf()?.label ?? ''
  }

  /** The line under the tax ID: what the register said, or what it is waiting for. */
  function drawAnswer() {
    const rule = taxOf()
    const known = answers.get(asking()) ?? {}
    const other = known.name && !alike(known.name, name.value)
    find('known').hidden = !(known.name || known.exists) || Boolean(other)
    find('take').hidden = !other
    if (!rule) return
    const words = known.name ? `Registered to ${kept(known.name)}`
      : known.exists ? 'The number exists. The German register does not say whose it is.'
        : known.none ? 'Nobody is registered under this number. You can save it, and correct it later.'
          : known.silent ? 'The register does not answer. Save it, and we ask again tonight.'
            : !find('asking').hidden ? 'Asking the register.'
              : `${rule.hint} We ask the register whose it is.`
    if (find('answer').textContent !== words) find('answer').textContent = words
  }

  function look() {
    const draft = read()
    const changed = JSON.stringify(draft) !== JSON.stringify(saved) || Boolean(typed.value.trim())
    find('save').disabled = find('discard').disabled = !changed
    const words = changed ? 'Not saved yet. It counts from the invoice of Friday\u00a01\u00a0January on.' : 'Everything is saved.'
    if (status.textContent !== words && !('said' in status.dataset && !changed)) status.textContent = words
    if (changed) delete status.dataset.said
    drawInvoice(draft)
    drawAnswer()
  }

  /** Whether the tax ID can be one. An empty one can: not every company has it at hand. */
  function wrongWith(rule, number) {
    if (!rule || !number) return ''
    if (!rule.form.test(number)) return rule.wrong
    return rule.fits(number) ? '' : 'Look for a typing mistake. These digits do not fit together.'
  }

  /** Whether the register has yet to say something about the number in the field. */
  const unknown = () => tidy() && !wrongWith(taxOf(), tidy()) && !answers.get(asking())?.exists && !answers.get(asking())?.none

  /** Ask the register about the number in the field, unless it has answered already. */
  async function ask() {
    clearTimeout(waiting)
    waiting = undefined
    const id = asking()
    if (!unknown()) return
    const turn = ++asked
    find('asking').hidden = false
    drawAnswer()
    let told
    try {
      const found = await check({ country: country.value, tax: tidy() })
      told = found ? { name: found.name, exists: true } : { none: true }
    } catch {
      told = { silent: true }
    }
    if (signal.aborted || turn !== asked) return
    answers.set(id, told)
    find('asking').hidden = true
    drawAnswer()
  }

  /** The number has changed: what was being asked is dropped, and the new one is asked about after a pause. */
  function later() {
    clearTimeout(waiting)
    asked += 1
    find('asking').hidden = true
    waiting = unknown() ? setTimeout(ask, 500) : undefined
  }

  /** Say what is wrong with the tax ID, or that nothing is. */
  function judge() {
    const wrong = wrongWith(taxOf(), tidy())
    if (wrong) {
      find('wrong').textContent = wrong
      tax.setAttribute('aria-invalid', 'true')
    } else tax.removeAttribute('aria-invalid')
    return !wrong
  }

  /** Lay the fields out for a country, and fill them with what was written for it. */
  function lay(code) {
    const { fields, postal, tax: rule } = countries[code]
    for (const key of ['street', 'level2', 'level1', 'postal']) {
      const place = holder(key)
      const field = form.elements[key]
      place.hidden = !(key in fields)
      field.disabled = !(key in fields)
      if (key in fields) {
        place.querySelector('label').textContent = fields[key][0]
        place.querySelector('.field-error').textContent = fields[key][1]
      }
    }
    find('place').append(...Object.keys(fields).map(holder))
    form.elements.postal.pattern = postal
    for (const key of local) {
      let field = form.elements[key]
      field.removeAttribute('aria-invalid')
      if (field !== tax) field = untouched(field)
      field.value = written[code]?.[key] ?? ''
    }
    if (rule) holder('tax').querySelector('label').textContent = rule.label
    shown = code
  }

  /** A company has a tax ID to give, where the country has one for the invoice. A person has not. */
  function drawKind() {
    find('named').textContent = isCompany() ? 'Company name' : 'Full name'
    name.autocomplete = isCompany() ? 'organization' : 'billing name'
    holder('tax').hidden = !taxOf()
    tax.disabled = !taxOf()
  }

  /** An address that was typed and not entered is taken all the same, when the field is left or the form is saved. */
  function takeTyped() {
    const address = typed.value.trim()
    if (!address) return true
    if (!whole(address) || to.value.includes(address)) {
      if (!to.value.includes(address)) refused.textContent = `“${address}” is not a whole address.`
      typed.setAttribute('aria-invalid', 'true')
      return false
    }
    to.value = [...to.value, address]
    typed.value = ''
    typed.removeAttribute('aria-invalid')
    return true
  }

  form.addEventListener('input', (event) => {
    const { target } = event
    if (target === typed) refused.textContent = 'This address is in the list already.'
    if (target.getAttribute?.('aria-invalid') === 'true' && target !== tax && target.validity.valid) target.removeAttribute('aria-invalid')
    if (target === tax) {
      // What is wrong is said when the field is left. Once it is said, it goes as soon as it is put right.
      if (tax.getAttribute('aria-invalid') === 'true') judge()
      later()
    }
    look()
  }, { signal })

  form.addEventListener('change', ({ target }) => {
    if (target === country) {
      written[shown] = Object.fromEntries(local.map((key) => [key, form.elements[key].value]))
      lay(country.value)
      drawKind()
      later()
    } else if (target.name === 'kind') {
      drawKind()
      later()
      judge()
    } else if (target === tax) {
      tax.value = tidy()
      judge()
      if (waiting) void ask()
    } else if (target === form.elements.postal && country.value === 'JP') {
      target.value = target.value.trim().replace(/^(\d{3})(\d{4})$/, '$1-$2')
    } else if (target === typed) {
      // A new address may take a new line. While the pointer is down that would move the button from under it.
      if (root.ownerDocument.documentElement.matches(':active')) {
        root.ownerDocument.addEventListener('mouseup', () => setTimeout(() => { if (takeTyped()) look() }), { signal, once: true })
      } else takeTyped()
    }
    look()
  }, { signal })

  find('take').addEventListener('click', () => {
    name.value = answers.get(asking()).name
    look()
    name.focus()
  }, { signal })

  find('discard').addEventListener('click', () => {
    written[saved.country] = { level2: '', level1: '', postal: '', ...saved }
    form.elements.kind.value = saved.kind
    country.value = saved.country
    lay(saved.country)
    drawKind()
    name.value = saved.name
    form.elements.reference.value = saved.reference
    to.value = saved.to
    typed.value = ''
    for (const field of [name, typed]) field.removeAttribute('aria-invalid')
    later()
    look()
    name.focus()
  }, { signal })

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const button = find('save')
    if (button.disabled || button.getAttribute('aria-busy') === 'true') return
    const taken = takeTyped()
    if (taken && !to.value.length) {
      refused.textContent = 'Somebody has to get them. Write one address.'
      typed.setAttribute('aria-invalid', 'true')
    }
    judge()
    for (const field of form.elements) if (field.willValidate && !field.validity.valid) field.setAttribute('aria-invalid', 'true')
    look()
    const wrong = form.querySelector('[aria-invalid="true"]:enabled')
    if (wrong) return wrong.focus()

    const spinner = Object.assign(document.createElement('span'), { className: 'spinner spinner-inline', ariaHidden: 'true' })
    button.setAttribute('aria-busy', 'true')
    button.prepend(spinner)
    try {
      // Somebody quick saves before the pause is over: the register is asked first, and its answer is on the page.
      if (waiting) await ask()
      if (signal.aborted) return
      const draft = read()
      await save(draft)
      if (signal.aborted) return
      saved = draft
      status.dataset.said = ''
      status.textContent = `Saved. INV-2027-001 is made out to ${kept(draft.name).replace(/\.$/, '')}. The 12 before it stay as they were sent.`
      look()
      name.focus()
    } catch {
      if (!signal.aborted) status.textContent = 'Not saved. Your changes are still here, so try again.'
    } finally {
      button.removeAttribute('aria-busy')
      spinner.remove()
    }
  }, { signal })

  look()

  return () => {
    controller.abort()
    clearTimeout(waiting)
    to()
    root.replaceChildren(...arrived)
  }
}
