/**
 * Notes that lead back to what was said. The player and the transcript are the package's behaviors; what is added
 * here is the way between them and the notes: a time in the notes plays the recording from that moment, and in a
 * narrow block it turns to the transcript first. The recording here is silence of the meeting's length, made in the
 * browser so that the example needs no file: give the audio element your own. Returns the function that stops it all.
 */
import { player } from '@master/ui/behaviors/player.js'
import { transcript } from '@master/ui/behaviors/transcript.js'
import { copy } from '@master/ui/behaviors/copy.js'

/** A silent WAV of so many seconds: one byte a sample, 8,000 a second. */
function silence(seconds) {
  const rate = 8000
  const size = seconds * rate
  const head = new DataView(new ArrayBuffer(44))
  const word = (at, text) => [...text].forEach((letter, index) => head.setUint8(at + index, letter.charCodeAt(0)))
  word(0, 'RIFF')
  head.setUint32(4, 36 + size, true)
  word(8, 'WAVEfmt ')
  head.setUint32(16, 16, true)
  head.setUint16(20, 1, true)
  head.setUint16(22, 1, true)
  head.setUint32(24, rate, true)
  head.setUint32(28, rate, true)
  head.setUint16(32, 1, true)
  head.setUint16(34, 8, true)
  word(36, 'data')
  head.setUint32(40, size, true)
  return new Blob([head, new Uint8Array(size).fill(128)], { type: 'audio/wav' })
}

export function mount(root) {
  const controller = new AbortController()
  const { signal } = controller
  const audio = root.querySelector('audio')
  const button = root.querySelector('[data-copy]')
  const spoken = root.querySelector('.transcript')
  const recording = URL.createObjectURL(silence(190))
  audio.src = recording
  const stops = [player(root.querySelector('.player')), transcript(spoken), copy(button)]

  /** The notes as plain text, to paste into a message: what was decided, then who does what by when. */
  function write() {
    const words = (selector) => [...root.querySelectorAll(selector)].map(each => each.textContent)
    const tasks = [...root.querySelectorAll('[data-task]')].map((task) => {
      const done = task.closest('.checklist-item').querySelector('input').checked
      return `- ${task.textContent} (${task.dataset.task}${done ? ', done' : ''})`
    })
    button.value = [
      root.querySelector('h2').textContent, '',
      ...words('[data-summary]'), '',
      'Decisions', ...words('[data-decision]').map(each => `- ${each}`), '',
      'Tasks', ...tasks
    ].join('\n')
  }

  root.addEventListener('click', (event) => {
    const asked = event.target.closest('[data-at]')
    if (!asked) return
    // Where there is room for one of the two, the transcript takes the place of the notes and the focus goes with it.
    const narrow = !spoken.checkVisibility()
    if (narrow) root.querySelector('[name="meeting-notes-view"][value="transcript"]').checked = true
    audio.currentTime = Number(asked.dataset.at)
    audio.play().catch(() => {})
    if (narrow) spoken.querySelector(`[data-start="${asked.dataset.at}"] .transcript-time`).focus()
  }, { signal })

  root.addEventListener('change', write, { signal })
  write()

  return () => {
    controller.abort()
    for (const stop of stops) stop()
    audio.pause()
    audio.removeAttribute('src')
    URL.revokeObjectURL(recording)
  }
}
