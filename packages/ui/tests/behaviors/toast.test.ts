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
  // The frame after the one the exit waits for, and a turn for what follows it: a busy machine draws a frame late.
  const settle = () => new Promise(resolve => page.window.requestAnimationFrame(() => setTimeout(resolve)))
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
  // The frame after the one the exit waits for, and a turn for what follows it: a busy machine draws a frame late.
  const settle = () => new Promise(resolve => page.window.requestAnimationFrame(() => setTimeout(resolve)))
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

/**
 * A swipe. happy-dom has no pointer to capture and stamps an event with the real clock, so a test sends the
 * pointer events a finger would, each stamped with a clock it moves itself: how fast a flick was is then exact.
 * The stylesheet reads two things, and a test asserts them: `--toast-swipe` on the toast and `aria-busy` on the
 * region.
 */
function swipeSetup(options?: { remove?: boolean }) {
  const page = setup()
  page.detach()
  const detach = toast(page.root, options)
  let now = 1000
  const send = (target: Element | Document, type: string, x: number, y = 0, init: Record<string, unknown> = {}) => {
    const event = new page.window.PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 1, isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y, ...init })
    Object.defineProperty(event, 'timeStamp', { value: now })
    target.dispatchEvent(event as never)
  }
  /** Carry a toast from 100 to each place in turn, `pace` milliseconds apart; the pointer stays down. */
  const carry = (target: Element, places: number[], pace = 40) => {
    send(target, 'pointerdown', 100)
    for (const x of places) {
      now += pace
      send(target, 'pointermove', x)
    }
  }
  const lift = (target: Element | Document, x: number, after = 40) => {
    now += after
    send(target, 'pointerup', x)
  }
  const offset = (target: HTMLElement) => target.style.getPropertyValue('--toast-swipe')
  const closes: string[] = []
  page.root.addEventListener('close', event => closes.push((event.target as Element).getAttribute('aria-labelledby')!), { capture: true })
  return { ...page, detach, send, carry, lift, offset, closes, wait: (time: number) => { now += time } }
}

test('toast: a swipe let go short of the distance takes the toast home, and it stays open', async () => {
  const { root, plain, timed, carry, lift, offset, closes, settle, errors } = swipeSetup()
  const title = plain.querySelector('.toast-title')!
  carry(title, [104, 110, 130, 150])
  assert.equal(offset(plain), '40', 'carried from where the press became a swipe, so it does not jump the first pixels')
  assert.equal(offset(timed), '', 'only the toast under the finger moves')
  // The finger stands still before it lifts: nothing is thrown.
  lift(title, 150, 300)
  assert.equal(offset(plain), '', 'the offset is taken away, and the stylesheet glides it back')
  assert.equal(plain.open, true)
  assert.equal(root.hasAttribute('aria-busy'), false)
  await settle()
  assert.deepEqual(closes, [])
  assert.equal(root.children.length, 2)
  assert.deepEqual(errors, [])
})

test('toast: a swipe let go past the distance dismisses the toast as its button does, the way it was carried', async () => {
  const { root, plain, timed, carry, lift, offset, closes, settle, errors } = swipeSetup()
  carry(plain, [110, 60, 20, 0, -10])
  assert.equal(offset(plain), '-120')
  lift(plain, -10, 300)
  assert.equal(plain.open, false)
  assert.equal(plain.returnValue, '', 'no button closed it')
  assert.deepEqual(closes, ['copied'], 'the close an owner hears from the dismiss button')
  assert.equal(offset(plain), '-120', 'the offset stays while it leaves: it says which way')
  assert.equal(plain.parentElement, root, 'it stays for its exit')
  await settle()
  assert.deepEqual([...root.children], [timed], 'and is removed once it has left')
  assert.deepEqual(errors, [])
})

test('toast: a flick dismisses a toast from nearer, a slow drag as far does not, and a flick back takes it home', () => {
  const { plain, timed, carry, lift, offset, send, wait, errors } = swipeSetup()
  // 40 pixels in 40 milliseconds: a flick.
  carry(plain, [110, 130, 150], 20)
  lift(plain, 150, 0)
  assert.equal(plain.open, false, 'fast enough')
  assert.equal(offset(plain), '40')
  // The same distance, slowly.
  carry(timed, [110, 130, 150], 200)
  lift(timed, 150, 200)
  assert.equal(timed.open, true)
  assert.equal(offset(timed), '')
  // Past the distance, then flung back toward its place: the reader changed their mind.
  carry(timed, [110, 160, 210], 200)
  assert.equal(offset(timed), '100')
  wait(20)
  send(timed, 'pointermove', 195)
  assert.equal(offset(timed), '85', 'still past the distance')
  lift(timed, 195, 0)
  assert.equal(timed.open, true)
  assert.equal(offset(timed), '')
  assert.deepEqual(errors, [])
})

test('toast: a press holds the clocks of the region until it ends, however it ends', () => {
  const { root, plain, timed, send, carry, lift, offset, errors } = swipeSetup()
  send(timed, 'pointerdown', 100)
  assert.equal(root.getAttribute('aria-busy'), 'true', 'held from the first touch, before the press is a swipe')
  send(timed, 'pointermove', 140)
  assert.equal(root.getAttribute('aria-busy'), 'true')
  lift(timed, 140, 300)
  assert.equal(root.hasAttribute('aria-busy'), false)
  // A press the browser took back, as when it turned into a scroll.
  carry(plain, [110, 150])
  assert.equal(root.getAttribute('aria-busy'), 'true')
  send(plain, 'pointercancel', 150)
  assert.equal(root.hasAttribute('aria-busy'), false)
  assert.equal(offset(plain), '', 'and the toast goes home')
  assert.equal(plain.open, true)
  // A region the page itself marked busy is given back as it was.
  root.setAttribute('aria-busy', 'true')
  send(plain, 'pointerdown', 100)
  lift(plain, 100)
  assert.equal(root.getAttribute('aria-busy'), 'true')
  assert.deepEqual(errors, [])
})

test('toast: a tap, a press that goes up or down, a press on a control and a mouse do not swipe', () => {
  const page = dom(`<div class="toast-region" role="region" aria-label="Notifications">
  <dialog open class="toast" aria-labelledby="archived">
    <div class="toast-body"><p class="toast-title" id="archived">Project archived</p><p class="toast-description">See <a href="/trash">the trash</a>.</p></div>
    <form method="dialog" class="toast-action"><button class="btn btn-xs" value="undo">Undo</button></form>
    <form method="dialog" class="toast-close"><button class="btn btn-quiet btn-square btn-xs" aria-label="Dismiss"><svg class="icon" aria-hidden="true"><path d="M4 4L12 12"/></svg></button></form>
  </dialog>
</div>`)
  const root = page.one('.toast-region')
  const shown = page.one<HTMLDialogElement>('.toast')
  const detach = toast(root)
  const send = (target: Element, type: string, x: number, y = 0, init: Record<string, unknown> = {}) =>
    target.dispatchEvent(new page.window.PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 1, isPrimary: true, button: 0, buttons: 1, clientX: x, clientY: y, ...init }) as never)
  const untouched = (message: string) => {
    assert.equal(shown.style.getPropertyValue('--toast-swipe'), '', message)
    assert.equal(shown.open, true, message)
  }
  const title = page.one('.toast-title')
  // A tap: a few pixels of travel are a finger's, not a swipe.
  send(title, 'pointerdown', 100)
  send(title, 'pointermove', 105)
  send(title, 'pointerup', 105)
  untouched('a tap')
  // Up or down is the page's scroll, which the browser takes; until it does, nothing is carried.
  send(title, 'pointerdown', 100, 100)
  send(title, 'pointermove', 112, 160)
  untouched('a press that goes down')
  send(title, 'pointercancel', 112, 160)
  // The dismiss button, its icon, the action and a link in the words keep their own press.
  for (const selector of ['.toast-close .btn', '.toast-close .icon', '.toast-action .btn', 'a']) {
    send(page.one(selector), 'pointerdown', 100)
    assert.equal(root.hasAttribute('aria-busy'), false, `${selector} holds nothing`)
    send(page.one(selector), 'pointermove', 300)
    send(page.one(selector), 'pointerup', 300)
    untouched(selector)
  }
  // A mouse drags to select the words; a second finger and another button start nothing either.
  for (const init of [{ pointerType: 'mouse' }, { isPrimary: false }, { pointerType: 'pen', button: 2 }]) {
    send(title, 'pointerdown', 100, 0, init)
    send(title, 'pointermove', 300, 0, init)
    send(title, 'pointerup', 300, 0, init)
    untouched(JSON.stringify(init))
  }
  // A pen is a finger here.
  send(title, 'pointerdown', 100, 0, { pointerType: 'pen' })
  send(title, 'pointermove', 120, 0, { pointerType: 'pen' })
  assert.equal(shown.style.getPropertyValue('--toast-swipe'), '0')
  send(title, 'pointermove', 160, 0, { pointerType: 'pen' })
  assert.equal(shown.style.getPropertyValue('--toast-swipe'), '40')
  // Lifted unheard, it goes on moving over the screen with nothing pressed: the press is over.
  send(title, 'pointermove', 260, 0, { pointerType: 'pen', buttons: 0 })
  untouched('a pen that hovers')
  assert.equal(root.hasAttribute('aria-busy'), false)
  detach()
  assert.deepEqual(page.errors, [])
})

test('toast: a press that selects the words of a toast is a selection, not a swipe', () => {
  const { window, root, plain, send, offset, errors } = swipeSetup()
  const title = plain.querySelector('.toast-title')!
  send(title, 'pointerdown', 100)
  const range = window.document.createRange()
  range.selectNodeContents(title)
  window.document.getSelection()!.addRange(range as never)
  assert.equal(window.document.getSelection()!.isCollapsed, false, 'the press selected the words')
  send(title, 'pointermove', 160)
  assert.equal(offset(plain), '')
  assert.equal(root.hasAttribute('aria-busy'), false, 'the press is let go')
  send(title, 'pointermove', 220)
  assert.equal(offset(plain), '')
  window.document.getSelection()!.removeAllRanges()
  assert.deepEqual(errors, [])
})

test('toast: a hold ends with the toast, with the script, and with the next press when its release was never heard', async () => {
  const { window, root, plain, timed, carry, send, lift, offset, close, detach, settle, errors } = swipeSetup()
  // The owner closes the toast under the finger.
  carry(plain, [110, 150])
  close(plain)
  assert.equal(root.hasAttribute('aria-busy'), false)
  assert.equal(offset(plain), '')
  // What the finger does next moves nothing.
  send(window.document, 'pointermove', 400)
  lift(window.document, 400)
  assert.equal(offset(plain), '')
  await settle()
  assert.deepEqual([...root.children], [timed])
  // A release that never arrives: the next press starts afresh, on its own toast.
  carry(timed, [110, 150])
  assert.equal(offset(timed), '40')
  carry(timed, [110])
  assert.equal(offset(timed), '0', 'the first carry was let go, and this one starts from here')
  // The script is removed while the toast is carried.
  send(timed, 'pointermove', 170)
  assert.equal(offset(timed), '60')
  detach()
  assert.equal(offset(timed), '')
  assert.equal(root.hasAttribute('aria-busy'), false)
  send(timed, 'pointermove', 400)
  lift(timed, 400)
  assert.equal(offset(timed), '')
  assert.equal(timed.open, true)
  assert.deepEqual(errors, [])
})

test('toast: with remove off, a swiped toast is closed for its owner to take out, and given back its place', async () => {
  const { root, plain, carry, lift, offset, closes, settle, errors } = swipeSetup({ remove: false })
  carry(plain, [110, 210])
  lift(plain, 210, 300)
  assert.equal(plain.open, false)
  assert.deepEqual(closes, ['copied'], 'the owner hears the close its list waits for')
  assert.equal(offset(plain), '100')
  await settle()
  assert.equal(plain.parentElement, root, 'the owner takes it out')
  assert.equal(offset(plain), '', 'and a toast it shows again stands in its place')
  assert.deepEqual(errors, [])
})

/** A page with a field before a region of one toast that holds a button. */
function focusable(options?: { remove?: boolean }) {
  const page = dom(`<input id="name"><button type="button" id="other">Other</button>
<div class="toast-region" role="region" aria-label="Notifications">
  <dialog open class="toast" id="saved" aria-label="Saved"><button type="button" id="dismiss">Dismiss</button></dialog>
</div>`)
  toast(page.one('.toast-region'), options)
  // happy-dom leaves relatedTarget out of the events focus() sends; a browser says where focus came from.
  page.one('#name').focus()
  page.one('#dismiss').focus()
  page.one('#dismiss').dispatchEvent(new page.window.FocusEvent('focusin', { bubbles: true, relatedTarget: page.one('#name') }))
  const close = () => {
    page.one('#saved').removeAttribute('open')
    page.one('#saved').dispatchEvent(new page.window.Event('close') as never)
  }
  return { ...page, close }
}

test('a toast dismissed with focus in it gives focus back to what had it, whoever removes the toast', () => {
  for (const remove of [true, false]) {
    const page = focusable({ remove })
    page.close()
    assert.equal(page.document.activeElement?.id, 'name')
  }
})

test('focus the page has moved, and focus that has left the toast, stay where they are', () => {
  const page = focusable()
  page.one('#other').focus()
  page.close()
  assert.equal(page.document.activeElement?.id, 'other')
})

test('a toast its owner closes or takes out, and a button that leaves with changed words, give focus back', async () => {
  for (const leave of [(page: any) => page.one('#saved').removeAttribute('open'), (page: any) => page.one('#saved').remove(), (page: any) => page.one('#dismiss').remove()]) {
    const page = focusable({ remove: false })
    leave(page)
    await new Promise(resolve => setTimeout(resolve))
    assert.equal(page.document.activeElement?.id, 'name')
  }
})
