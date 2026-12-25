/**
 * A call as its controls see it. Mute, the camera and sharing are three toggles whose state shows in the button,
 * on the reader's own tile and in one sentence; Leave ends the reader's part, and the way back is where it was.
 * There is no call behind it: a timer says who speaks and how long it has lasted, where an application listens to
 * its tracks. Returns the function that stops the timer.
 */
import { toolbar } from '@master/ui/behaviors/toolbar.js'

/** What others get, for each way the three toggles can stand: muted, camera off, sharing. */
function sentence(muted, unseen, sharing) {
  if (muted && unseen) return sharing ? 'Nobody can hear or see you, only your screen.' : 'Nobody can hear or see you.'
  if (muted) return `You are muted. Everyone can see ${sharing ? 'your screen' : 'you'}.`
  if (unseen) return `Your camera is off. Everyone can hear you${sharing ? ' and see your screen' : ''}.`
  return sharing ? 'Everyone can hear you and see your screen.' : 'Everyone can hear and see you.'
}

export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const one = (name) => root.querySelector(`[data-${name}]`)
  const people = [...root.querySelectorAll('[data-person]')]
  const own = people.at(-1)
  /** Who speaks, a few seconds each. Someone who is muted is passed over. */
  const turns = ['Kenta Nakamura', 'Misaki Sato', 'Kenta Nakamura', 'you']
  let seconds = 12 * 60 + 4
  let turn = 0

  const on = (name) => one(name).getAttribute('aria-pressed') === 'true'

  function speaks(person, yes) {
    const badge = person.querySelector('[data-name]')
    for (const name of ['badge-ink', 'badge-dot', 'badge-live']) badge.classList.toggle(name, yes)
    badge.classList.toggle('badge-raised', !yes)
    const says = badge.querySelector('[data-says]')
    if (says) says.textContent = [yes && ', speaking', person === own && on('mute') && ', muted', person === own && on('camera') && ', camera off'].filter(Boolean).join('')
  }

  function listen() {
    const name = turns[turn % turns.length]
    for (const person of people) speaks(person, person.dataset.person === name && !(person === own && on('mute')))
  }

  function draw() {
    for (const name of ['mute', 'camera']) {
      const button = one(name)
      // An <svg> has no hidden property: the attribute is set itself.
      button.querySelector('[data-off]').toggleAttribute('hidden', on(name))
      button.querySelector('[data-on]').toggleAttribute('hidden', !on(name))
    }
    own.querySelector('[data-muted]').toggleAttribute('hidden', !on('mute'))
    own.querySelector('[data-picture]').hidden = on('camera')
    own.querySelector('[data-initials]').hidden = !on('camera')
    root.toggleAttribute('data-sharing', on('share'))
    one('stage').hidden = !on('share')
    one('status').textContent = sentence(on('mute'), on('camera'), on('share'))
    listen()
  }

  function stopSharing() {
    one('share').setAttribute('aria-pressed', 'false')
    draw()
  }

  // The behavior presses the button and moves between the three with the arrow keys; the tile and the sentence follow.
  const detach = toolbar(one('devices'))
  one('devices').addEventListener('click', draw, { signal })
  one('share-stop').addEventListener('click', () => {
    stopSharing()
    one('share').focus()
  }, { signal })

  one('leave').addEventListener('click', () => {
    stopSharing()
    one('left-time').textContent = `${Math.floor(seconds / 60)} minutes`
    one('call').hidden = true
    one('left').hidden = false
    one('left-title').focus()
  }, { signal })
  one('rejoin').addEventListener('click', () => {
    one('left').hidden = true
    one('call').hidden = false
    one('mute').focus()
  }, { signal })

  const clock = root.ownerDocument.defaultView.setInterval(() => {
    seconds += 1
    one('clock').textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
    if (seconds % 4 === 0) {
      turn += 1
      listen()
    }
  }, 1000)

  return () => {
    controller.abort()
    detach()
    clearInterval(clock)
  }
}
