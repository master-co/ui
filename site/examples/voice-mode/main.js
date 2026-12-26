import { follow } from '@master/ui/behaviors/follow.js'
import { cut, first, nobody, people, plain, send, states, stories, unknown } from './conversation.js'

/**
 * Voice mode: whose turn it is as one circle and one word, and next to it everything that was said, in writing.
 *
 * The circle is a toggle named "Your turn". It is pressed while the assistant listens, and a press passes the turn in
 * either direction: it ends the reader's sentence, or interrupts the assistant. The words stay. The last sentence can
 * be corrected, by saying the name that was meant or by typing, and the answer is then given again.
 *
 * There is no microphone and no voice behind it: a sentence that is pressed is written down as if it had been said,
 * and a timer reads the answers out. An application calls `to()` when its speech service reports the same moments.
 *
 * `patience` is how long nobody may speak, in milliseconds, before the microphone goes off. It counts from the first
 * answer on. `allowed` is whether the browser lets the page listen: without it the conversation is typed, and answered
 * as before. Returns the function that stops the example and puts the page back as it arrived.
 */
export function mount(root, { patience = 20_000, allowed = true } = {}) {
  const arrived = root.innerHTML
  const controller = new AbortController()
  const { signal } = controller
  const find = (name) => root.querySelector(`[data-voice-${name}]`)
  const circle = find('circle')
  const field = find('field')
  const list = find('turns')
  const bars = [...find('bars').children]
  const still = root.ownerDocument.defaultView.matchMedia('(prefers-reduced-motion: reduce)')
  const following = follow(find('log'))
  const pencil = find('correct').querySelector('svg')

  let state = 'listening'
  /** When the turn last passed by itself, and what the circle said when the pointer went down on it. */
  let passed = -Infinity
  let aimed
  let muted = false
  /** The conversation is over: what is typed now is answered in writing. */
  let over = false
  /** Everything that waits: ending it is what an interruption does. */
  let timers = new Set()
  let beat = 0
  /** The reader's last sentence, what the assistant is saying, the field that corrects, and who a message is for. */
  let last
  let spoken
  let editor
  let letter
  let drowned = false
  let begun = false
  const answered = new Set()
  let deleted

  const say = (words) => { find('status').textContent = words }
  const later = (work, delay) => {
    const timer = setTimeout(() => {
      timers.delete(timer)
      work()
    }, delay)
    timers.add(timer)
  }
  const hush = () => {
    timers.forEach(clearTimeout)
    timers = new Set()
  }

  const make = (tag, className, ...content) => {
    const element = Object.assign(document.createElement(tag), { className })
    element.append(...content)
    return element
  }
  const button = (className, words, act) => {
    const element = make('button', `btn ${className}`, words)
    element.type = 'button'
    element.addEventListener('click', act, { signal })
    return element
  }

  function draw() {
    const { word, hint, yours = false, solid = false, deaf = false, bars: levels } = states[state]
    find('word').textContent = word
    find('hint').textContent = state === 'speaking' && muted ? 'You are muted. Press the circle to interrupt.' : hint
    circle.setAttribute('aria-pressed', yours)
    circle.classList.toggle('btn-primary', solid)
    find('bars').hidden = deaf
    find('deaf').hidden = !deaf
    find('mute').setAttribute('aria-pressed', muted)
    find('mute-on').hidden = muted
    find('mute-off').hidden = !muted
    levels?.forEach((level, i) => bars[i].style.setProperty('--level', level))
  }

  /** The bars move only while there is sound, or while one of them rises in turn to say that it is at work. */
  function move() {
    if (still.matches || over) return
    beat++
    const { bars: levels } = states[state]
    const wave = (i) => Math.abs(Math.sin(beat * (.9 + i * .37) + i * 2.1))
    const level = {
      hearing: (i) => .18 + levels[i] * wave(i),
      speaking: (i) => .3 + levels[i] * .7 * wave(i),
      loud: (i) => .8 + .2 * wave(i),
      thinking: (i) => Math.floor(beat / 2) % 7 === i ? .36 : .16
    }[state]
    if (level) bars.forEach((bar, i) => bar.style.setProperty('--level', level(i).toFixed(2)))
  }

  function to(next, pressed = false) {
    if (states[next].yours !== states[state].yours && !pressed) passed = performance.now()
    state = next
    draw()
    if (state !== 'listening' || over || !begun) return
    later(() => to('silent'), patience * .4)
    later(() => {
      to('off')
      say(`${states.off.word}. ${states.off.hint}`)
    }, patience)
  }

  /** The reader's turn, by voice unless the microphone is off for a reason of theirs. */
  const listen = (pressed) => to(!allowed ? 'refused' : muted ? 'muted' : editor || field.value || document.activeElement === field ? 'typing' : 'listening', pressed)

  function write(text, doubt, ...more) {
    const [before, after] = doubt ? text.split(doubt) : [text]
    last.bubble.replaceChildren(make('div', 'message-bubble', make('span', 'sr-only', 'You: '), before, ...doubt ? [make('mark', 'mark', doubt), after] : [], ...more))
  }

  /** Edit stands under the last sentence, and under no other. Its pencil is the one the page arrived with. */
  function correctable() {
    const edit = button('btn-quiet btn-xs btn-hang-end', 'Edit', correct)
    edit.prepend(pencil.cloneNode(true))
    const row = make('div', 'flex justify-end', edit)
    row.dataset.voiceCorrect = ''
    last.row.append(row)
  }

  function settle() {
    if (editor) {
      editor.replaceWith(last.bubble)
      editor = undefined
    }
    find('correct')?.remove()
  }

  /** The sentence becomes a field where it stands, with the part that was in doubt selected. */
  function correct() {
    interrupt()
    settle()
    const { text, doubt } = last
    const input = Object.assign(make('input', 'input-group-field'), { value: text, maxLength: 200, required: true, autocomplete: 'off', ariaLabel: 'What you said' })
    const done = make('button', 'btn btn-quiet btn-sm', 'Ask again')
    editor = make('form', '', make('div', 'input-group', input, done))
    editor.addEventListener('submit', (event) => {
      event.preventDefault()
      if (!input.value.trim()) return input.focus()
      amend(input.value.trim())
    }, { signal })
    editor.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || event.isComposing) return
      event.stopPropagation()
      settle()
      correctable()
      offer()
      listen()
      find('correct').firstChild.focus()
    }, { signal })
    last.bubble.replaceWith(editor)
    find('says').hidden = true
    to('typing', true)
    input.focus()
    const at = doubt ? text.indexOf(doubt) : 0
    input.setSelectionRange(at, at + (doubt ?? text).length)
  }

  /** What was heard wrong is put right in the sentence, and the answer to the wrong one goes. */
  function amend(text, preventScroll = false) {
    interrupt()
    settle()
    letter = undefined
    while (last.row.nextSibling) last.row.nextSibling.remove()
    understood(text, match(text))
    ;(over ? field : circle).focus({ preventScroll })
    say(`Corrected: ${text}`)
  }

  function match(text) {
    const words = plain(text)
    if (letter && /^yes\b/.test(words)) return send
    return [first, ...stories].find((story) => plain(story.said) === words || story.names && /^tell .+ half past two is fine$/.test(words)) ?? { answer: unknown }
  }

  function hear(story, typed) {
    interrupt()
    settle()
    if (deleted) forget()
    if (last?.doubt) answered.delete(last.story)
    const bubble = make('div', 'message message-sent')
    const row = make('li', 'flex flex-col gap-2xs', bubble)
    list.append(row)
    last = { row, bubble, story, whole: false }
    following.value = true
    if (typed) return understood(typed, story)
    find('says').hidden = true
    const drown = story.loud && !drowned
    const heard = story.loud && !drown ? story.said : story.heard ?? story.said
    const words = heard.split(' ')
    to('hearing')
    words.forEach((_, i) => later(() => {
      const caret = make('span', 'caret')
      caret.ariaHidden = 'true'
      last.text = words.slice(0, i + 1).join(' ')
      write(last.text, undefined, caret)
      if (i < words.length - 1) return
      last.whole = !drown
      if (!drown) return later(() => understood(heard, story), 600)
      drowned = true
      to('loud')
      say(`${states.loud.word}. ${states.loud.hint}`)
    }, 180 * i))
  }

  /** The sentence is complete: it is written down, and the assistant's turn begins. */
  function understood(text, story, { whole = true, pressed = false } = {}) {
    hush()
    const doubt = story.doubt && text.includes(story.doubt) ? story.doubt : undefined
    Object.assign(last, { text, story, doubt })
    write(text, doubt)
    if (!story.final) correctable()
    if (whole) answered.add(story)
    begun = true
    to('thinking', pressed)
    offer()
    const work = make('li', '', make('p', 'shimmer m(0)', 'Thinking'))
    if (over) list.append(work)
    later(() => {
      work.remove()
      if (doubt) return speak(story.ask)
      if (!whole) return speak(cut(text))
      if (story === send) {
        const name = letter
        letter = undefined
        return speak(send.answer(name))
      }
      if (!story.write) return speak(story.answer)
      letter = people.find((name) => plain(text).includes(plain(name)))
      if (!letter) answered.delete(story)
      speak(letter ? story.write(letter) : nobody)
    }, 1400)
  }

  function speak(text) {
    const said = make('p', 'm(0) (outline:0)')
    const row = make('li', 'flex flex-col items-start gap-2xs', said)
    const words = text.split(' ')
    const show = (count) => said.replaceChildren(make('span', 'sr-only', 'Assistant: '), words.slice(0, count).join(' '))
    const finish = () => {
      offer()
      listen()
    }
    list.append(row)
    if (over) {
      show()
      say(text)
      return finish()
    }
    spoken = { row, said, show, count: 0 }
    to('speaking')
    words.forEach((_, i) => later(() => {
      spoken.count = i + 1
      show(i + 1)
      if (i < words.length - 1) return
      spoken = undefined
      later(finish, 400)
    }, 240 * (i + 1)))
  }

  /** Stops whatever is going on. An answer that was cut short says so, and keeps the rest for whoever wants it. */
  function interrupt() {
    hush()
    if (state === 'thinking') answered.delete(last?.story)
    if (!spoken) return
    const { row, said, show, count } = spoken
    spoken = undefined
    if (!count) return row.remove()
    said.append(' …')
    const rest = button('btn-quiet btn-xs btn-hang-start', 'Show the rest', () => {
      show()
      said.tabIndex = -1
      said.focus()
      rest.remove()
    })
    row.append(rest)
  }

  /** What can be said now: the answers to a question that waits, then the sentences without an answer yet, or all again. */
  function offer() {
    const tell = (story) => button('btn-sm', story.said, (event) => {
      hear(story, states[state].deaf || over ? story.said : undefined)
      // The pressed button is gone. A press with a finger does not scroll the words away, a key shows where it went.
      const next = over ? field : circle
      next.focus({ preventScroll: event.detail > 0 })
    })
    if (stories.every((story) => answered.has(story))) answered.clear()
    const names = last?.doubt && !spoken && state !== 'thinking' ? last.story.names : undefined
    const now = names
      ? names.map((name) => button('btn-sm', name, (event) => amend(last.text.replace(last.doubt, name), event.detail > 0)))
      : [...letter ? [send] : [], ...stories.filter((story) => !answered.has(story))].map(tell)
    find('sentences').replaceChildren(...now)
    find('says').hidden = !now.length
  }

  function mute(on) {
    muted = on
    if (state === 'hearing' || state === 'loud') return understood(last.text, last.story, { whole: last.whole, pressed: true })
    if (state === 'speaking' || state === 'thinking') return draw()
    hush()
    listen(true)
  }

  circle.addEventListener('pointerdown', () => { aimed = state }, { signal })
  circle.addEventListener('click', () => {
    // The turn passed under the finger, or a moment before it: the press asked for what has already happened.
    const late = aimed && Boolean(states[aimed].yours) !== Boolean(states[state].yours) || performance.now() - passed < 400
    aimed = undefined
    if (late) return
    if (state === 'hearing' || state === 'loud') return understood(last.text, last.story, { whole: last.whole, pressed: true })
    if (states[state].yours) return mute(true)
    interrupt()
    if (editor) {
      settle()
      correctable()
    }
    muted = false
    to(allowed ? 'listening' : 'refused', true)
    offer()
  }, { signal })
  find('mute').addEventListener('click', () => mute(!muted), { signal })

  field.addEventListener('focus', () => {
    if (over || !states[state].yours) return
    hush()
    to('typing', true)
  }, { signal })
  field.addEventListener('blur', () => {
    if (state === 'typing' && !field.value && !editor) listen()
  }, { signal })
  find('form').addEventListener('submit', (event) => {
    event.preventDefault()
    const text = field.value.trim()
    if (!text) return
    field.value = ''
    const name = last?.doubt && last.story.names.find((name) => plain(name) === plain(text))
    if (!name) return hear(match(text), text)
    amend(last.text.replace(last.doubt, name))
    field.focus()
  }, { signal })

  /** After the conversation the words stay, and can be deleted. Until the conversation goes on, that can be undone. */
  function forget() {
    deleted = undefined
    find('delete').textContent = 'Delete the words'
    find('left-words').textContent = find('left-words').dataset.kept
  }
  find('end').addEventListener('click', () => {
    interrupt()
    over = true
    if (state === 'hearing' || state === 'loud') write(last.text)
    find('talk').hidden = true
    find('left').hidden = false
    offer()
    find('left-title').focus()
  }, { signal })
  find('again').addEventListener('click', () => {
    over = false
    muted = false
    if (deleted) forget()
    find('talk').hidden = false
    find('left').hidden = true
    listen(true)
    offer()
    circle.focus()
  }, { signal })
  find('delete').addEventListener('click', () => {
    if (deleted) {
      list.replaceChildren(...deleted.rows)
      last = deleted.last
      forget()
      offer()
      return say('The words are back.')
    }
    interrupt()
    deleted = { rows: [...list.children], last }
    last = undefined
    list.replaceChildren()
    offer()
    find('delete').textContent = 'Undo'
    find('left-words').textContent = 'The words are deleted, here and in your conversations. No sound was kept.'
    say('The words are deleted.')
  }, { signal })

  const row = list.querySelector('li')
  last = { row, bubble: row.firstElementChild, text: first.said, story: first }
  settle()
  correctable()
  offer()
  find('mute').disabled = !allowed
  listen(true)
  const clock = setInterval(move, 120)
  return () => {
    controller.abort()
    clearInterval(clock)
    hush()
    following()
    root.innerHTML = arrived
  }
}
