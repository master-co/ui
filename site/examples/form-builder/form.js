/**
 * A form as data: its kinds of question, the rule that shows a question or not, what is wrong with it, how it differs
 * from another, and what becomes of the answers that are already in. This module has no part in the page, so a server
 * can check a form the same way before it is published.
 *
 * A form is `{ title, text, questions }`. A question is `{ id, kind, label, help, required, options, low, high, when }`:
 * `options` are the answers of a choice, `{ id, label }`; `low` and `high` name the ends of a scale; `when` is
 * `{ question, option }`, the one answer to an earlier question that shows this one. Ids stay while words change, so a
 * rule and the answers that are in follow an answer that is written anew.
 */

/** The kinds of question. `answers` is what the answers to one of that kind are, as they are called in a sentence. */
export const KINDS = {
  short: { label: 'Short answer', answers: 'text' },
  long: { label: 'Long answer', answers: 'text' },
  one: { label: 'One choice', answers: 'choices' },
  several: { label: 'Several choices', answers: 'lists of choices' },
  date: { label: 'Date', answers: 'dates' },
  scale: { label: 'Scale from 1 to 5', answers: 'numbers from 1 to 5' },
  file: { label: 'File', answers: 'files' },
}

export const isChoice = ({ kind }) => kind === 'one' || kind === 'several'

/** Whether answers of one kind still hold when the question becomes another. Anything but a file can be read as text. */
export const carries = (from, to) => from === to || (from === 'one' && to === 'several') || (['short', 'long'].includes(to) && from !== 'file')

/** The questions with choices that stand before a question, which its rule can ask about. */
export function earlier(form, question) {
  return form.questions.slice(0, form.questions.indexOf(question)).filter((each) => isChoice(each) && each.options.some(({ label }) => label))
}

/** What a rule names: the question and the answer it asks for, as far as they are still there. */
export function asked(form, { when }) {
  const question = when && form.questions.find(({ id }) => id === when.question)
  return { question, option: question && isChoice(question) ? question.options.find(({ id }) => id === when.option) : undefined }
}

/** Why nobody would ever see a question that has a rule. */
export function unseen(form, question) {
  if (!question.when) return ''
  const { question: on, option } = asked(form, question)
  if (!on) return 'The question it depends on is out, so nobody would see this one.'
  if (!option) return `“${on.label}” no longer has the answer it depends on, so nobody would see this one.`
  if (form.questions.indexOf(on) > form.questions.indexOf(question)) return `It stands before “${on.label}”, which it depends on, so nobody would see it.`
  return ''
}

/** What a question still lacks. */
export function lacks(question) {
  if (!question.label) return 'This question has no words yet.'
  if (!isChoice(question)) return ''
  if (!question.options.length) return 'This question has no answers to choose from yet.'
  return question.options.every(({ label }) => label) ? '' : 'One of the answers has no words yet.'
}

/** Whether somebody who has given these answers sees a question. `answers` maps the id of a question to a list. */
export function shown(form, question, answers) {
  if (!question.when) return true
  const { question: on, option } = asked(form, question)
  return !unseen(form, question) && shown(form, on, answers) && Boolean(answers.get(on.id)?.includes(option.id))
}

/** A question without what its kind does not use. A scale that was a choice keeps its options, in case it is one again. */
const used = ({ id, kind, label, help, required, options, low, high, when }) => JSON.stringify({ id, kind, label, help, required, when, ...(isChoice({ kind }) && { options }), ...(kind === 'scale' && { low, high }) })

/** How many changes lead from one form to another: each question that is new, out or different, the order, and the head. */
export function changes(from, to) {
  const before = new Map(from.questions.map((question) => [question.id, used(question)]))
  const after = new Map(to.questions.map((question) => [question.id, used(question)]))
  const both = (form) => form.questions.map(({ id }) => id).filter((id) => before.has(id) && after.has(id)).join()
  return [
    from.title !== to.title || from.text !== to.text,
    both(from) !== both(to),
    ...[...after].map(([id, words]) => before.get(id) !== words),
    ...[...before.keys()].map((id) => !after.has(id)),
  ].filter(Boolean).length
}
