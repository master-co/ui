import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dom } from './dom.ts'
import { toast } from '../../behaviors/toast.js'

/**
 * The toast's behavior removes a toast that has left its region. happy-dom plays no animation, so a test ends
 * the clock the way a browser does, with `animationend`, and waits a turn for the exit that has nothing to play.
 */
const markup = `<div class="toast-region" role="region" aria-label="Notifications">
  <dialog open class="toast toast-timed" aria-labelledby="saved"><p class="toast-title" id="saved">Saved</p></dialog>
  <dialog open class="toast" aria-labelledby="copied"><p class="toast-title" id="copied">Copied</p><span class="badge">1</span></dialog>
</div>
<dialog open class="toast" id="elsewhere"></dialog>`

function setup() {
  const page = dom(markup)
  const root = page.one('.toast-region')
  const [timed, plain] = page.all<HTMLDialogElement>('.toast-region > .toast')
  const end = (target: Element, animationName: string) => {
    const event = new page.window.Event('animationend', { bubbles: true }) as any
    event.animationName = animationName
    target.dispatchEvent(event)
  }
  const close = (target: HTMLDialogElement) => {
    target.removeAttribute('open')
    target.dispatchEvent(new page.window.Event('close') as never)
  }
  const settle = () => new Promise(resolve => setTimeout(resolve, 30))
  return { ...page, root, timed: timed!, plain: plain!, end, close, settle, detach: toast(root) }
}

test('toast: a toast whose clock has run out is removed, and no other animation removes one', () => {
  const { root, timed, plain, end, errors } = setup()
  end(plain, 'toast-enter')
  end(plain.querySelector('.badge')!, 'toast-expire')
  assert.equal(root.children.length, 2)
  end(timed, 'toast-expire')
  assert.deepEqual([...root.children], [plain])
  assert.deepEqual(errors, [])
})

test('toast: a dismissed toast is removed once it has left', async () => {
  const { root, timed, plain, close, settle } = setup()
  close(plain)
  assert.equal(plain.parentElement, root, 'it stays for its exit')
  await settle()
  assert.deepEqual([...root.children], [timed])
})

test('toast: a toast opened again before it left stays, and so does one outside the region', async () => {
  const { root, plain, close, settle, one } = setup()
  close(plain)
  plain.setAttribute('open', '')
  const elsewhere = one<HTMLDialogElement>('#elsewhere')
  close(elsewhere)
  await settle()
  assert.equal(plain.parentElement, root)
  assert.ok(elsewhere.isConnected)
})

test('toast: detached, the region keeps what leaves', async () => {
  const { root, timed, plain, end, close, settle, detach } = setup()
  detach()
  end(timed, 'toast-expire')
  close(plain)
  await settle()
  assert.equal(root.children.length, 2)
})

/**
 * happy-dom has no `:modal`, and sends no close request: a test marks the dialog that is modal, presses the key
 * the way a page hears it, and fires the `cancel` the browser sends the dialog it reached.
 */
function modalSetup() {
  const page = dom(`<dialog id="confirm"><div popover id="menu"></div><div popover="manual" id="tip"></div></dialog>
${markup}`)
  const root = page.one('.toast-region')
  const modal = page.one<HTMLDialogElement>('#confirm')
  const [timed, plain] = page.all<HTMLDialogElement>('.toast-region > .toast')
  const matches = page.window.Element.prototype.matches
  ;(page.window.Element.prototype as any).matches = function (selector: string) {
    if (selector === ':modal') return this === modal && modal.open
    return matches.call(this, selector)
  }
  const requests: string[] = []
  ;(modal as any).requestClose = () => { requests.push('confirm'); modal.close() }
  const escape = () => page.window.document.dispatchEvent(new page.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }) as never)
  const cancel = (target: Element) => target.dispatchEvent(new page.window.Event('cancel', { cancelable: true }) as never)
  const settle = () => new Promise(resolve => setTimeout(resolve, 30))
  return { ...page, root, modal, timed: timed!, plain: plain!, requests, escape, cancel, settle, detach: toast(root) }
}

test('toast: with no modal dialog open, Esc leaves the toasts as they are', () => {
  const { timed, plain, escape, errors } = modalSetup()
  escape()
  assert.equal(timed.hasAttribute('closedby'), false)
  assert.equal(plain.hasAttribute('closedby'), false)
  assert.deepEqual(errors, [])
})

test('toast: over a modal dialog, a toast takes the close request for the length of the key and hands it to the dialog', async () => {
  const { modal, timed, plain, requests, escape, cancel, settle, errors } = modalSetup()
  modal.showModal()
  escape()
  assert.equal(plain.getAttribute('closedby'), 'closerequest', 'the browser can now say which toast it reached')
  assert.equal(timed.getAttribute('closedby'), 'closerequest')
  cancel(plain)
  assert.deepEqual(requests, ['confirm'], 'the dialog under the toast is asked to close')
  assert.equal(modal.open, false)
  await settle()
  assert.equal(timed.hasAttribute('closedby'), false, 'given back once the key is answered')
  assert.equal(plain.hasAttribute('closedby'), false)
  assert.deepEqual(errors, [])
})

test('toast: the request goes to a popover open in the dialog before the dialog, and never to a manual one', () => {
  const { modal, plain, requests, escape, cancel, one, errors } = modalSetup()
  modal.showModal()
  const menu = one<HTMLElement>('#menu')
  one<HTMLElement>('#tip').showPopover()
  menu.showPopover()
  escape()
  cancel(plain)
  assert.equal(menu.matches(':popover-open'), false, 'the menu closes')
  assert.equal(one<HTMLElement>('#tip').matches(':popover-open'), true)
  assert.deepEqual(requests, [], 'and the dialog stays')
  assert.deepEqual(errors, [])
})

test('toast: a dialog that takes no close request is not closed, and a toast with its own closedby is not touched', () => {
  const { modal, timed, plain, requests, escape, cancel, errors } = modalSetup()
  modal.setAttribute('closedby', 'none')
  timed.setAttribute('closedby', 'any')
  modal.showModal()
  escape()
  assert.equal(timed.getAttribute('closedby'), 'any')
  cancel(timed)
  cancel(plain)
  assert.deepEqual(requests, [])
  assert.equal(modal.open, true)
  assert.deepEqual(errors, [])
})

test('toast: a cancel that no key lent, and one after the script is removed, pass nothing on', async () => {
  const { modal, plain, requests, escape, cancel, detach, settle, errors } = modalSetup()
  modal.showModal()
  cancel(plain)
  assert.deepEqual(requests, [])
  escape()
  detach()
  assert.equal(plain.hasAttribute('closedby'), false, 'removing the script gives the attribute back at once')
  cancel(plain)
  await settle()
  assert.deepEqual(requests, [])
  assert.deepEqual(errors, [])
})

test('toast: with remove off, a toast that has left stays for its owner, and the close request is still handed on', async () => {
  const page = modalSetup()
  page.detach()
  const detach = toast(page.root, { remove: false })
  page.plain.removeAttribute('open')
  page.plain.dispatchEvent(new page.window.Event('close') as never)
  const expire = new page.window.Event('animationend', { bubbles: true }) as any
  expire.animationName = 'toast-expire'
  page.timed.dispatchEvent(expire)
  await page.settle()
  assert.equal(page.root.children.length, 2, 'the owner takes them out')
  page.modal.showModal()
  page.escape()
  page.cancel(page.timed)
  assert.deepEqual(page.requests, ['confirm'])
  detach()
  assert.deepEqual(page.errors, [])
})

test('toast: a modal dialog that holds the region opens under none of the toasts it was showing', () => {
  const page = dom(`<dialog id="confirm">${markup}</dialog><dialog id="other"></dialog>`)
  const root = page.one('.toast-region')
  const confirm = page.one<HTMLDialogElement>('#confirm')
  const other = page.one<HTMLDialogElement>('#other')
  const [timed, plain] = page.all<HTMLDialogElement>('.toast-region > .toast')
  const matches = page.window.Element.prototype.matches
  ;(page.window.Element.prototype as any).matches = function (selector: string) {
    if (selector === ':modal') return (this === confirm || this === other) && this.open
    return matches.call(this, selector)
  }
  plain!.removeAttribute('open')
  const observer = new page.window.MutationObserver(() => {})
  observer.observe(root, { subtree: true, attributes: true, attributeFilter: ['open'] })
  const changes: string[] = []
  const record = () => {
    for (const each of observer.takeRecords()) changes.push(`${(each.target as Element).getAttribute('aria-labelledby')}:${each.attributeName}`)
    return changes
  }
  const opened = (target: HTMLDialogElement) => {
    const event = new page.window.Event('toggle') as any
    event.newState = 'open'
    target.dispatchEvent(event)
  }
  const detach = toast(root)
  other.showModal()
  opened(other)
  assert.deepEqual(record(), [], 'a dialog that does not hold the region leaves its toasts alone')
  confirm.showModal()
  opened(confirm)
  assert.deepEqual(record(), ['saved:open', 'saved:open'], 'the open toast is opened again, and a closed one is not')
  assert.equal(timed!.open, true)
  assert.equal(plain!.open, false)
  detach()
  opened(confirm)
  assert.equal(record().length, 2, 'not once the script is removed')
  assert.deepEqual(page.errors, [])
})
