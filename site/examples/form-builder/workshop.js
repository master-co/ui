/**
 * The form of the example: a day at a workshop. `published` is what people see and have answered, with the number of
 * answers to each question; `draft` is what is being edited, one question further.
 */
const name = { id: 'name', kind: 'short', label: 'Your name', help: '', required: true, options: [], low: '', high: '', when: null }
const make = {
  id: 'make',
  kind: 'one',
  label: 'What would you like to make?',
  help: 'You have time for one piece.',
  required: true,
  options: [
    { id: 'cup', label: 'A cup' },
    { id: 'bowl', label: 'A bowl' },
    { id: 'plate', label: 'A plate' },
  ],
  low: '',
  high: '',
  when: null,
}
const serve = { id: 'serve', kind: 'short', label: 'What will you serve in it?', help: '', required: false, options: [], low: '', high: '', when: { question: 'make', option: 'bowl' } }
const clay = { id: 'clay', kind: 'scale', label: 'Have you worked with clay before?', help: '', required: false, options: [], low: 'Never', high: 'Often', when: null }

const title = 'A day at the workshop'
const text = 'Saturday 16\u00a0January in Tainan. You make one piece of stoneware, and we fire it and send it to you.'

export const workshop = {
  draft: { title, text, questions: [name, make, serve, clay] },
  published: { title, text, questions: [name, make, clay] },
  /** When it was published, how many people have answered since, and how many of them answered each question. */
  on: '18\u00a0December',
  people: 14,
  answers: { name: 14, make: 14, clay: 11 },
  /** The question that is open, and what has been answered in the preview. */
  chosen: 'make',
  tried: { make: ['bowl'] },
}
