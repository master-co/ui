/**
 * What can be said in this example, and what comes back. No microphone is opened: a sentence that is pressed is
 * written down word by word, as if it had been said. An application gets the same from its speech service.
 *
 * `heard` is what was understood where it differs from what was said, and `doubt` the part of it that the service is
 * not sure of, with the `names` it could have been. A story with `loud` is drowned by the room the first time.
 */
export const stories = [
  {
    said: 'Tell Misaki half past two is fine.',
    heard: 'Tell Miss Archie half past two is fine.',
    doubt: 'Miss Archie',
    names: ['Misaki', 'Mei-ling'],
    ask: 'I do not know a Miss Archie. Did you mean Misaki, or Mei-ling?',
    write: (name) => `This is for ${name}: “Half past two is fine.” I have not sent it. Shall I?`
  },
  {
    said: 'How long do you keep a preview?',
    answer: 'Thirty days after its branch is merged or deleted. Until then it keeps its own address, so a link in an old pull request still opens. A production deployment is never removed for you: it stays until someone on the team deletes it.'
  },
  {
    said: 'What failed last night?',
    heard: 'What … last night',
    loud: true,
    answer: 'Nothing. The last deployment of the evening was Marketing site at twenty past five, and it went live.'
  }
]

/** The exchange the page starts with. */
export const first = { said: 'What is next today?', answer: 'The review of the January release, at half past eleven. Your talk with Misaki has moved to half past two.' }

/** Said once a message is written and waits. What it did cannot be taken back, so it is not offered for correction. */
export const send = { said: 'Yes, send it.', answer: (name) => `Sent to ${name}.`, final: true }

/** Everyone a message can go to, however the name got into the sentence. */
export const people = ['Misaki', 'Mei-ling', 'Kenta', 'Po-han']
export const nobody = 'I found nobody of that name in your workspace.'

export const cut = (text) => `I only heard “${text}”. Say it once more, or type it.`
export const unknown = 'This preview only knows the sentences you can press. Try one of them.'

/** The same sentence, however it was typed. */
export const plain = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/**
 * Every state of the circle: one word to be read from across a desk, a line that says what a press does, whose turn
 * it is, and the five bars as they stand still, which is also all that a reader sees who asked for less motion.
 */
export const states = {
  listening: { word: 'Listening', hint: 'Speak. It answers when you stop.', yours: true, bars: [.18, .3, .42, .3, .18] },
  hearing: { word: 'Listening', hint: 'It answers when you stop, or when you press the circle.', yours: true, bars: [.3, .62, .44, .78, .34] },
  thinking: { word: 'Thinking', hint: 'Press the circle to take your turn back.', bars: [.16, .16, .16, .16, .16] },
  speaking: { word: 'Speaking', hint: 'Talk, or press the circle, to interrupt.', solid: true, bars: [.46, .84, 1, .7, .38] },
  loud: { word: 'Too loud', hint: 'It cannot tell when you stop. Press the circle when you are done, or type.', yours: true, bars: [1, 1, 1, 1, 1] },
  silent: { word: 'Listening', hint: 'Nothing heard for a while. The microphone goes off soon.', yours: true, bars: [.18, .3, .42, .3, .18] },
  off: { word: 'Microphone off', hint: 'Nobody has spoken for a while. Press the circle to go on.', deaf: true },
  typing: { word: 'Microphone off', hint: 'It is off while you type. Press the circle to talk again.', deaf: true },
  muted: { word: 'Muted', hint: 'It cannot hear you. Press the circle to talk again.', deaf: true },
  refused: { word: 'No microphone', hint: 'This browser does not let the page listen. Allow it in the address bar, or type.', deaf: true }
}
