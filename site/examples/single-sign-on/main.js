import { copy } from '@master/ui/behaviors/copy.js'

const wait = (time = 600) => new Promise((resolve) => { setTimeout(resolve, time) })

/** What the provider sends for the reader's own account, by protocol. SAML's names are each company's own; OpenID Connect has fixed ones. */
const SENT = {
  saml: { uid: 'skim', mail: 'seoyeon@northwind.example', displayName: 'Seo-yeon Kim', memberOf: ['web', 'tea-shop'] },
  oidc: { sub: '8f2c41', email: 'seoyeon@northwind.example', name: 'Seo-yeon Kim', groups: ['web', 'tea-shop'] }
}

/** Stands in for the provider's own window: the reader signs in there, and it sends back what it knows about them. */
async function askProvider(protocol) {
  await wait(1200)
  return SENT[protocol]
}

/** Stands in for the server, which reads the provider's address and answers what to say of it. */
async function readProvider({ protocol, address }) {
  await wait()
  const { host } = new URL(address)
  return { host, about: protocol === 'saml' ? 'certificate good until 14\u00a0March 2028' : 'keys read every night' }
}

/**
 * Single sign-on in the one order that locks nobody out: exchange the addresses, test, and only then require it.
 *
 * The last step lies in the tray, closed, until the reader's own address has come back from the provider. Then it
 * rises as a sheet and has its button. What came back stays in view with the field each value was read from, so a
 * wrong one is put right by choosing another field: the same answer is read again, without another trip. A change to
 * the addresses throws the answer away and closes the last step.
 *
 * `address` is the reader's address in the product, and `sent` what the last test brought. `read` receives `{ protocol, address }` when the first step has
 * changed and answers `{ host, about }`; `test` receives the protocol and answers the fields that came back, by name.
 * `require` receives `{ protocol, fields, others }`, where `others` is `keep` or `stop`, and `release` nothing. All
 * four reject when it did not work, and then nothing has changed. The server has to refuse to require what it has not
 * seen tested. Returns the function that stops the example and puts the page back as it arrived.
 */
export function mount(root, { address = 'seoyeon@northwind.example', sent = SENT.saml, read = readProvider, test = askProvider, require = wait, release = wait } = {}) {
  const arrived = root.innerHTML
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-sso-${name}]`)
  const all = (name) => [...root.querySelectorAll(`[data-sso-${name}]`)]
  const form = find('form')
  const others = find('others')
  const status = find('status')
  const [check, alert, person, lock, unlock] = find('icons').content.children
  const rows = Object.fromEntries(all('row').map((row) => [row.dataset.ssoRow, row]))
  const selectOf = (part) => rows[part].querySelector('select')
  const { people, outside } = root.dataset
  const names = { saml: 'SAML', oidc: 'OpenID Connect' }
  /** The field each part is read from, kept for each protocol. */
  const from = { saml: Object.fromEntries(Object.keys(rows).map((part) => [part, selectOf(part).value])), oidc: { email: 'email', name: 'name', groups: 'groups' } }

  let protocol = form.elements.protocol.value
  let host = new URL(form.elements.metadata.value).host
  let came = sent
  let required = false
  /** Counts what was asked, so an answer that arrives after the question has changed is left alone. */
  let asked = 0

  /** Whether a value fits its part, and the words that say so. */
  const judge = {
    email(value) {
      if (Array.isArray(value) || !value.includes('@')) return [false, 'Not an email address, so Atlas cannot tell who you are.']
      return value === address ? [true, 'Your address in Atlas. This is you.'] : [false, `Not the address you have in Atlas, ${address}.`]
    },
    name(value) {
      if (Array.isArray(value)) return [false, 'A list, not a name.']
      return value.includes('@') ? [false, 'An address. Colleagues would see it in place of your name.'] : [true, 'How colleagues will see you.']
    },
    groups(value) {
      if (!Array.isArray(value)) return [false, 'One word, not a list of groups.']
      return [true, value.length === 1 ? '1 group. It can bring a role with it.' : `${value.length} groups. Each can bring a role with it.`]
    }
  }

  function mark(name, icon, tone = '') {
    const frame = root.querySelector(`[data-sso-mark="${name}"]`)
    for (const other of ['success', 'danger']) frame.classList.toggle(`icon-frame-${other}`, other === tone)
    frame.replaceChildren(icon.cloneNode(true))
  }

  /** Writes one row and answers whether its value is right. */
  function drawRow(part) {
    const select = selectOf(part)
    const value = rows[part].querySelector('[data-sso-value]')
    const note = rows[part].querySelector('[data-sso-note]')
    const fields = Object.keys(came ?? SENT[protocol])
    if (fields.join() !== [...select.options].map((option) => option.value).join()) {
      select.replaceChildren(...fields.map((field) => Object.assign(document.createElement('option'), { className: 'select-option', textContent: field })))
    }
    select.value = from[protocol][part]
    const sent = came?.[select.value]
    const [right, words] = sent ? judge[part](sent) : [false, came ? 'Your provider sent nothing under this name.' : 'Shown here after the test.']
    value.textContent = sent ? [sent].flat().join(', ') : 'Nothing yet'
    value.classList.toggle('fg-text-strong', Boolean(sent))
    value.classList.toggle('fg-text-muted', !sent)
    note.textContent = words
    note.classList.toggle('fg-danger', Boolean(came) && !right)
    note.classList.toggle('fg-text-muted', !came || right)
    if (came && !right) select.setAttribute('aria-invalid', 'true')
    else select.removeAttribute('aria-invalid')
    return right
  }

  /** What becomes of everybody, in one sentence. */
  const outcome = (change, stay) => `${people} people ${change}, and ${outside} ${others.value === 'keep' ? stay : 'can no longer sign in'}.`

  /** Why the last step is closed: the address comes first, since that is what would lock the reader out. */
  const closed = (wrong) => wrong.includes('email')
    ? 'Closed until your own address has come back, so that nobody is locked out.'
    : `Your address is right. Closed until the ${wrong.join(' and the ')} ${wrong.length > 1 || wrong[0] === 'groups' ? 'are' : 'is'} right as well.`

  function draw() {
    const wrong = Object.keys(rows).filter((part) => !drawRow(part))
    const right = !wrong.length
    const open = right || required
    if (!came) mark('test', person)
    else if (right) mark('test', check, 'success')
    else mark('test', alert, 'danger')
    if (required) mark('require', check, 'success')
    else mark('require', open ? unlock : lock)

    // What is closed lies in the tray. What can be done rises from it as a sheet.
    find('require').classList.toggle('sheet', open)
    find('do').hidden = !open
    for (const fieldset of all('lock')) fieldset.disabled = required
    others.disabled = required
    find('do').classList.toggle('btn-primary', !required)
    find('do').lastElementChild.textContent = required ? 'Stop requiring it' : `Require for ${people} people`
    find('badge').textContent = required ? 'Required' : 'Not required yet'
    find('badge').classList.toggle('badge-success', required)
    find('outcome').textContent = required
      ? `On for ${people} people. The steps before it stay as they are until you stop.`
      : open ? outcome('change over', 'sign in as they do now') : closed(wrong)
    find('outcome').classList.toggle('fg-text-strong', open)
    return right
  }

  /** The button waits and keeps the focus. Answers what the work did, or nothing when it failed. */
  async function during(button, work) {
    const spinner = Object.assign(document.createElement('span'), { className: 'spinner spinner-inline', ariaHidden: 'true' })
    button.setAttribute('aria-busy', 'true')
    button.prepend(spinner)
    try { return { value: await work() } } catch { return null } finally {
      spinner.remove()
      button.removeAttribute('aria-busy')
    }
  }

  /** The first step has changed: what came back before was about something else. */
  function forget() {
    asked += 1
    came = null
    find('came').textContent = 'You sign in there in a new window, and nobody else is affected.'
    find('test').lastElementChild.textContent = 'Test now'
    draw()
  }

  form.addEventListener('change', async ({ target }) => {
    const { elements } = form
    if (target.name === 'protocol') {
      protocol = target.value
      for (const panel of root.querySelectorAll('[data-sso-panel]')) panel.hidden = panel.dataset.ssoPanel !== protocol
    }
    const fields = protocol === 'saml' ? [elements.metadata] : [elements.issuer, elements.client]
    for (const field of fields) field.toggleAttribute('aria-invalid', false)
    forget()
    const question = asked
    const wrong = fields.filter((field) => !field.checkValidity())
    for (const field of wrong) field.setAttribute('aria-invalid', 'true')
    if (wrong.length) {
      find('summary').textContent = `${names[protocol]}, not complete`
      mark('exchange', alert, 'danger')
      status.textContent = 'One address is not complete. Test again when it is.'
      return
    }
    find('summary').textContent = `${names[protocol]}, reading the address`
    const answer = await read({ protocol, address: fields[0].value }).catch(() => null)
    if (signal.aborted || question !== asked) return
    if (answer) {
      host = answer.host
      find('host').textContent = host
    }
    mark('exchange', answer ? check : alert, answer ? 'success' : 'danger')
    find('summary').textContent = answer ? `${names[protocol]} with ${host}, ${answer.about}` : `${names[protocol]}, but nothing answered at this address`
    status.textContent = answer ? 'The addresses have changed. Test again before you require it.' : 'Nothing answered at this address.'
  }, { signal })
  form.addEventListener('submit', (event) => event.preventDefault(), { signal })

  find('test').addEventListener('click', async ({ currentTarget: button }) => {
    if (button.getAttribute('aria-busy') === 'true') return
    const wrong = form.querySelector('[data-sso-panel]:not([hidden]) [aria-invalid]')
    if (wrong) {
      find('exchange').open = true
      return wrong.focus()
    }
    const question = ++asked
    find('came').textContent = `Waiting for ${host}. Sign in there to go on.`
    const answer = await during(button, () => test(protocol))
    if (signal.aborted || question !== asked) return
    if (!answer) {
      find('came').textContent = `${host} did not answer. Nothing has changed.`
      status.textContent = find('came').textContent
      return
    }
    came = answer.value
    find('came').textContent = `${host} sent this back just now`
    button.lastElementChild.textContent = 'Test again'
    status.textContent = draw() ? 'Your own address came back. You can require it now.' : 'Something came back that does not fit. Look at the fields.'
  }, { signal })

  for (const part of Object.keys(rows)) {
    selectOf(part).addEventListener('change', ({ currentTarget }) => {
      from[protocol][part] = currentTarget.value
      const right = draw()
      const value = rows[part].querySelector('[data-sso-value]').textContent
      status.textContent = `${value}. ${rows[part].querySelector('[data-sso-note]').textContent}${right ? ' You can require it now.' : ''}`
    }, { signal })
  }

  others.addEventListener('change', () => {
    draw()
    if (!find('do').hidden) status.textContent = find('outcome').textContent
  }, { signal })

  find('do').addEventListener('click', async ({ currentTarget: button }) => {
    if (button.getAttribute('aria-busy') === 'true') return
    const next = !required
    // Nothing the server is asked about may change while it answers.
    for (const fieldset of all('lock')) fieldset.disabled = true
    const done = await during(button, () => next ? require({ protocol, fields: { ...from[protocol] }, others: others.value }) : release())
    if (signal.aborted) return
    if (!done) {
      draw()
      find('outcome').textContent = 'Nothing has changed. Check your connection and try again.'
      status.textContent = find('outcome').textContent
      return
    }
    required = next
    draw()
    status.textContent = required ? `Required. ${outcome('now use their work account', 'sign in as before')}` : 'It is no longer required. Everybody signs in as before.'
  }, { signal })

  const detach = [...root.querySelectorAll('.copy')].map((button) => copy(button))
  draw()

  return () => {
    controller.abort()
    for (const stop of detach) stop()
    root.innerHTML = arrived
  }
}
