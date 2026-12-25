import { test } from 'node:test'
import assert from '../assert.ts'
import { dom } from './dom.ts'
import { hold } from '../../behaviors/hold.js'
import { attach } from '../../behaviors/index.js'

const markup = `<form id="form">
  <button type="button" class="btn btn-danger hold" id="delete" style="--hold-duration: 40ms">
    <span class="hold-label">Hold to delete</span>
    <span class="hold-label" hidden>Press again to delete</span>
  </button>
  <output class="hold-status"></output>
  <button type="button" class="btn" id="keep">Keep it</button>
</form>`

const wait = (time: number) => new Promise(resolve => setTimeout(resolve, time))
const mouse = { button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse' }
const finger = { ...mouse, pointerId: 2, pointerType: 'touch' }

function setup(html = markup) {
  const page = dom(html)
  const button = page.one<HTMLButtonElement>('.hold')
  const heard: Event[] = []
  page.document.addEventListener('hold', (event: any) => heard.push(event))
  return {
    ...page, button, heard,
    status: page.one<HTMLElement>('.hold-status'),
    down: () => page.pointer(button, 'pointerdown', mouse),
    /** What a browser sends when the button is let go over it. */
    up: () => { page.pointer(button, 'pointerup', mouse); page.click(button, { detail: 1 }) },
    /** Sends a finger's touchend to the button; returns whether the click that follows it was taken. */
    lift: () => {
      page.pointer(button, 'pointerup', finger)
      const end = new page.window.Event('touchend', { bubbles: true, cancelable: true })
      button.dispatchEvent(end as unknown as Event)
      return end.defaultPrevented
    },
    press: (key: string, init = {}) => page.key(button, key, init),
    release: (key: string) => button.dispatchEvent(new page.window.KeyboardEvent('keyup', { key, bubbles: true, cancelable: true }) as unknown as Event),
    words: () => page.all('.hold-label').filter(label => !label.hasAttribute('hidden')).map(label => label.textContent),
    progress: () => button.style.getPropertyValue('--hold-progress'),
  }
}

test('hold: held long enough by a pointer it dispatches one event, and the click it ends with is not another press', async () => {
  const page = setup()
  const detach = hold(page.button)
  page.down()
  assert.equal(page.progress(), '1', 'the fill starts')
  assert.equal(page.heard.length, 0)
  await wait(80)
  assert.equal(page.heard.length, 1)
  assert.equal(page.heard[0].bubbles, true)
  assert.equal(page.progress(), '1', 'the fill stays whole until the button is let go')
  page.up()
  await wait(60)
  assert.equal(page.heard.length, 1)
  assert.equal(page.progress(), '')
  assert.deepEqual(page.words(), ['Hold to delete'], 'and nothing is asked')
  assert.deepEqual(page.errors, [])
  detach()
})

test('hold: let go early, it asks for one more press, says so, and the next press acts', async () => {
  const page = setup()
  const detach = hold(page.button)
  page.down()
  page.up()
  await wait(60)
  assert.equal(page.heard.length, 0, 'the time does not run on')
  assert.equal(page.progress(), '')
  assert.deepEqual(page.words(), ['Press again to delete'])
  assert.equal(page.status.textContent, 'Press again to delete')

  page.down()
  page.up()
  assert.equal(page.heard.length, 0, 'the second click of a double click is not an answer')
  assert.deepEqual(page.words(), ['Press again to delete'], 'and the button still asks')
  await wait(520)
  page.down()
  page.up()
  assert.equal(page.heard.length, 1)
  assert.deepEqual(page.words(), ['Hold to delete'])
  assert.equal(page.status.textContent, '')
  assert.deepEqual(page.errors, [])
  detach()
})

test('hold: a finger that stayed too long for a click and not long enough to act is still asked', async () => {
  const page = setup()
  const detach = hold(page.button)
  page.pointer(page.button, 'pointerdown', finger)
  assert.equal(page.lift(), false, 'the click a short touch ends with is left alone')
  assert.deepEqual(page.words(), ['Press again to delete'], 'the press is answered with no click after it')
  await wait(520)
  page.click(page.button)
  assert.equal(page.heard.length, 1, 'and a click that no pointer made is the next one')
  assert.deepEqual(page.errors, [])
  detach()
})

test('hold: the click of the finger that held it never lands on what the page puts in its place', async () => {
  const page = setup()
  const detach = hold(page.button)
  page.document.addEventListener('hold', () => { detach(); page.button.remove() })
  page.pointer(page.button, 'pointerdown', finger)
  await wait(80)
  assert.equal(page.heard.length, 1)
  assert.equal(page.lift(), true, 'with the button gone and detached')
  assert.equal(page.lift(), false, 'and only that one')
  assert.deepEqual(page.errors, [])
})

test('hold: the click of a finger whose second press acted never lands there either', async () => {
  const page = setup()
  const detach = hold(page.button)
  page.document.addEventListener('hold', () => { detach(); page.button.remove() })
  page.pointer(page.button, 'pointerdown', finger)
  assert.equal(page.lift(), false, 'the first press only asks')
  page.click(page.button, { detail: 1 })
  await wait(520)
  page.pointer(page.button, 'pointerdown', finger)
  assert.equal(page.lift(), true, 'the press that acts keeps its click')
  assert.equal(page.heard.length, 1)
  assert.deepEqual(page.errors, [])
})

test('hold: a click with no pointer, as a screen reader sends it, asks and is then answered the same way', async () => {
  const page = setup()
  const detach = hold(page.button)
  page.click(page.button)
  assert.equal(page.heard.length, 0)
  assert.equal(page.status.textContent, 'Press again to delete')
  await wait(520)
  page.click(page.button)
  assert.equal(page.heard.length, 1)
  detach()
})

test('hold: Enter and Space hold it, and a tap of either asks', async () => {
  for (const key of ['Enter', ' ']) {
    const page = setup()
    const detach = hold(page.button)
    page.button.focus()
    assert.equal(page.press(key), true, 'the browser does not click on its own')
    page.press(key, { repeat: true })
    assert.equal(page.progress(), '1')
    await wait(80)
    assert.equal(page.heard.length, 1)
    page.release(key)
    assert.equal(page.progress(), '')
    assert.deepEqual(page.words(), ['Hold to delete'])

    page.press(key)
    page.release(key)
    assert.deepEqual(page.words(), ['Press again to delete'])
    await wait(520)
    page.press(key)
    page.release(key)
    assert.equal(page.heard.length, 2)
    assert.deepEqual(page.errors, [])
    detach()
  }
})

test('hold: the repeats of a key still down never press what takes the focus after it acts', async () => {
  const page = setup()
  const detach = hold(page.button)
  const keep = page.one<HTMLButtonElement>('#keep')
  const reached: string[] = []
  keep.addEventListener('keydown', () => reached.push('keydown'))
  // As a framework does when the row goes: the button is detached and removed while the key is down.
  page.document.addEventListener('hold', () => { detach(); page.button.remove(); keep.focus() })
  page.button.focus()
  page.press('Enter')
  await wait(80)
  assert.equal(page.document.activeElement, keep)
  assert.equal(page.key(keep, 'Enter', { repeat: true }), true)
  assert.deepEqual(reached, [])
  keep.dispatchEvent(new page.window.KeyboardEvent('keyup', { key: 'Enter', bubbles: true }) as unknown as Event)
  assert.equal(page.key(keep, 'Enter'), false, 'a press of its own is its own')
  assert.deepEqual(reached, ['keydown'])
  assert.deepEqual(page.errors, [])
})

test('hold: leaving the button, a scroll, a blur, another button and Escape all end a hold with nothing done', async () => {
  const page = setup()
  const detach = hold(page.button)
  const ends: [string, () => unknown][] = [
    ['the pointer leaves', () => page.pointer(page.button, 'pointerleave', mouse)],
    ['a scroll takes the finger', () => page.pointer(page.button, 'pointercancel', mouse)],
    ['the focus leaves', () => page.button.dispatchEvent(new page.window.Event('blur') as unknown as Event)],
    ['the window loses focus', () => page.window.dispatchEvent(new page.window.Event('blur'))],
    ['the page is hidden', () => page.document.dispatchEvent(new page.window.Event('visibilitychange'))],
    ['Escape', () => page.press('Escape')],
    ['a menu opens', () => page.pointer(page.button, 'contextmenu', { pointerType: 'mouse' })],
  ]
  for (const [name, end] of ends) {
    page.down()
    end()
    assert.equal(page.progress(), '', name)
    await wait(60)
    assert.equal(page.heard.length, 0, name)
    assert.deepEqual(page.words(), ['Hold to delete'], name)
  }
  page.pointer(page.button, 'pointerdown', { ...mouse, button: 2 })
  page.pointer(page.button, 'pointerdown', { ...mouse, ctrlKey: true })
  page.pointer(page.button, 'pointerdown', { ...finger, isPrimary: false })
  assert.equal(page.progress(), '', 'only the main button of the first pointer holds it')

  // The menu a long press of a finger asks for does not come up, and the hold goes on. Not every browser says what asked.
  page.pointer(page.button, 'pointerdown', finger)
  const menu = new page.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true })
  page.button.dispatchEvent(menu as unknown as Event)
  assert.equal(menu.defaultPrevented, true)
  await wait(80)
  assert.equal(page.heard.length, 1)
  assert.deepEqual(page.errors, [])
  detach()
})

test('hold: Escape, leaving the button and a press elsewhere take the question back', () => {
  const page = setup()
  const detach = hold(page.button)
  const back: (() => unknown)[] = [
    () => assert.equal(page.press('Escape'), true, 'and the Escape goes no further'),
    () => page.button.dispatchEvent(new page.window.Event('blur') as unknown as Event),
    () => page.pointer(page.one('#keep'), 'pointerdown', mouse),
  ]
  for (const end of back) {
    page.click(page.button)
    assert.deepEqual(page.words(), ['Press again to delete'])
    end()
    assert.deepEqual(page.words(), ['Hold to delete'])
    assert.equal(page.status.textContent, '')
  }
  assert.equal(page.press('Escape'), false, 'at rest Escape is the page\'s')
  assert.equal(page.heard.length, 0)
  detach()
})

test('hold: a disabled, unavailable or busy button does nothing, and one disabled while it is held does not act', async () => {
  for (const [name, value] of [['disabled', ''], ['aria-disabled', 'true'], ['aria-busy', 'true']]) {
    const page = setup()
    page.button.setAttribute(name, value)
    const detach = hold(page.button)
    page.down()
    page.press('Enter')
    page.click(page.button)
    await wait(60)
    assert.equal(page.progress(), '', name)
    assert.deepEqual(page.words(), ['Hold to delete'], name)
    page.button.removeAttribute(name)
    page.down()
    page.button.setAttribute(name, value)
    await wait(60)
    assert.equal(page.heard.length, 0, name)
    assert.equal(page.progress(), '', name)

    // Asked while it could be pressed, it does not answer once it cannot.
    page.button.removeAttribute(name)
    page.click(page.button)
    await wait(520)
    page.press('Enter')
    page.button.setAttribute(name, value)
    page.release('Enter')
    assert.equal(page.heard.length, 0, name)
    detach()
  }
})

test('hold: without a second label there is nothing to ask with, so a short press does nothing at all', async () => {
  const page = setup('<button type="submit" class="btn hold"><span class="hold-label">Hold to delete</span></button><output class="hold-status"></output>')
  const detach = hold(page.button)
  assert.equal(page.click(page.button), false, 'nor does a submit button send its form')
  await wait(520)
  page.click(page.button)
  assert.equal(page.heard.length, 0)
  detach()
})

test('hold: attaching twice answers once, and detaching puts the button back at rest', async () => {
  const page = setup()
  attach(page.document as unknown as Document)
  const detach = hold(page.button)
  page.down()
  await wait(80)
  assert.equal(page.heard.length, 1)
  page.up()
  page.click(page.button)
  assert.deepEqual(page.words(), ['Press again to delete'])
  page.down()
  detach()
  assert.equal(page.progress(), '')
  assert.deepEqual(page.words(), ['Hold to delete'])
  assert.equal(page.status.textContent, '')
  await wait(60)
  page.click(page.button)
  assert.equal(page.heard.length, 1)
  assert.deepEqual(page.words(), ['Hold to delete'])
})
