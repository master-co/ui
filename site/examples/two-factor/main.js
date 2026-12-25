import { copy } from '@master/ui/behaviors/copy.js'
import { otp } from '@master/ui/behaviors/otp.js'
import { qr } from '@master/ui/behaviors/qr.js'

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Stands in for the server: any six digits are right but 000000. */
async function askServer(code) {
  await pause(700)
  return code !== '000000'
}

/** Stands in for the server: ten codes of eight characters, without the ones that are read for another (0 and o, 1, i and l). */
async function askCodes() {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789'
  const four = () => [...crypto.getRandomValues(new Uint8Array(4))].map((byte) => letters[byte % letters.length]).join('')
  return Array.from({ length: 10 }, () => `${four()}-${four()}`)
}

/**
 * Two-factor authentication in one card that shows one view at a time: set up, save the codes, on.
 *
 * It is on once the server took a code from the app, never when the QR code was shown. Replacing the app is the same
 * view with other words, and the old one works until the new one has given a code.
 *
 * `verify` receives the six digits and answers whether they are right; `renew` answers a new set of recovery codes.
 * The secret in the QR code and the recovery codes come from the server: it keeps the secret encrypted, since it needs
 * it to check a code, and of the recovery codes only their hashes. Each replacement brings a new secret.
 *
 * Returns the function that stops the example.
 */
export function mount(root, { verify = askServer, renew = askCodes } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-two-factor-${name}]`)
  const views = { setup: find('setup'), codes: find('codes'), on: find('on') }
  const list = root.querySelector('#two-factor-list')
  const status = find('status')
  const saved = find('saved')
  const field = find('code')
  const slots = otp(field)
  const attached = [slots, qr(find('qr')), ...[...root.querySelectorAll('.copy')].map((button) => copy(button))]
  let checking = false
  let replacing = false

  const codes = () => [...list.children].map((item) => item.textContent.trim())

  /** One view, with the focus on its heading, so a screen reader starts where the eye does. */
  function show(name) {
    for (const [key, view] of Object.entries(views)) view.hidden = key !== name
    views[name].querySelector('h2').focus()
  }

  /** The first view, for a first app or for the one that takes its place. */
  function setUp(again) {
    replacing = again
    for (const words of root.querySelectorAll('[data-two-factor-first]')) words.hidden = again
    for (const words of root.querySelectorAll('[data-two-factor-next]')) words.hidden = !again
    slots.value = ''
    wrong('')
    show('setup')
  }

  function invalid(control, is) {
    if (is) control.setAttribute('aria-invalid', 'true')
    else control.removeAttribute('aria-invalid')
  }

  function wrong(words) {
    find('error').textContent = words
    find('error').hidden = !words
    for (const slot of field.querySelectorAll('.otp-slot')) invalid(slot, words)
    if (words) status.textContent = words
  }

  /** The codes as they go to a file or the clipboard: ten lines, and in the file what they are for. */
  function fresh() {
    find('copy').value = codes().join('\n')
    saved.checked = false
    find('saved-error').hidden = true
  }

  async function submit() {
    if (checking) return
    const code = slots.value
    if (code.length < 6) {
      wrong('The code has six digits.')
      field.querySelectorAll('.otp-slot')[code.length].focus()
      return
    }
    const button = find('submit')
    const spinner = Object.assign(document.createElement('span'), { className: 'spinner spinner-inline', ariaHidden: 'true' })
    let problem = ''
    checking = true
    button.setAttribute('aria-busy', 'true')
    button.prepend(spinner)
    status.textContent = 'Checking the code'
    try {
      if (!await verify(code)) problem = 'That code is not right, or it has changed. Type the one the app shows now.'
    } catch {
      problem = 'The code could not be checked. Try again in a moment.'
    }
    if (signal.aborted) return
    checking = false
    button.removeAttribute('aria-busy')
    spinner.remove()
    slots.value = ''
    wrong(problem)
    if (problem) return field.querySelector('.otp-slot').focus()
    if (replacing) {
      show('on')
      status.textContent = 'Replaced. Codes from the old app no longer work.'
      return
    }
    fresh()
    show('codes')
    status.textContent = 'Two-factor authentication is on.'
  }

  views.setup.querySelector('form').addEventListener('submit', (event) => { event.preventDefault(); submit() }, { signal })
  field.addEventListener('input', () => wrong(''), { signal })

  views.codes.querySelector('form').addEventListener('submit', (event) => {
    event.preventDefault()
    find('saved-error').hidden = saved.checked
    invalid(saved, !saved.checked)
    if (!saved.checked) return saved.focus()
    show('on')
    status.textContent = 'Done. Two-factor authentication is on.'
  }, { signal })
  saved.addEventListener('change', () => { find('saved-error').hidden = true; invalid(saved, false) }, { signal })

  find('download').addEventListener('click', () => {
    const text = `Recovery codes for Atlas, yiching@atlaslabs.dev\nEach one stands in for the six digits once.\n\n${codes().join('\n')}\n`
    const address = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
    Object.assign(document.createElement('a'), { href: address, download: 'atlas-recovery-codes.txt' }).click()
    setTimeout(() => URL.revokeObjectURL(address), 1000)
    status.textContent = 'The codes are in atlas-recovery-codes.txt.'
  }, { signal })

  find('again').addEventListener('click', () => setUp(true), { signal })
  find('keep').addEventListener('click', () => show('on'), { signal })
  find('renew').addEventListener('click', async () => {
    let next
    try { next = await renew() } catch { /* Said below. */ }
    if (signal.aborted) return
    root.querySelector('#two-factor-new').close()
    if (!next) return void (status.textContent = 'No new codes were made, so the old ones still work. Try again.')
    list.replaceChildren(...next.map((code) => Object.assign(document.createElement('li'), { textContent: code })))
    fresh()
    show('codes')
    status.textContent = 'The old codes no longer work.'
  }, { signal })
  find('disable').addEventListener('click', () => {
    root.querySelector('#two-factor-off').close()
    setUp(false)
    status.textContent = 'Two-factor authentication is off.'
  }, { signal })

  return () => {
    controller.abort()
    for (const detach of attached) detach()
  }
}
