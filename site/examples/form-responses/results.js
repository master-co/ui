/**
 * What came back from a form, counted. This module has no part in the page, so a server can count the same way.
 *
 * A question that was changed is two questions: what it is now, and what it was before. Nobody's answer is moved from
 * one to the other, and each is counted against the people who were asked it.
 */

/** What a question is and was: one form of it, or two when its kind has changed. */
export const versions = (question) => (question.before ? [question, { ...question, ...question.before, until: question.since }] : [question])

/** The question as one person met it. */
export const met = (question, person) => versions(question).find(({ until }) => Boolean(until) === person.at < question.since) ?? question

/**
 * Whether a person answered a question, and if not, why: `empty`, they left it out; `rule`, an earlier answer meant
 * they were not asked; `later`, the question did not exist yet.
 */
export function standing(question, person) {
  if (question.since && !question.before && person.at < question.since) return 'later'
  if (question.when && person.answers[question.when.question] !== question.when.option) return 'rule'
  return person.answers[question.id] === undefined ? 'empty' : 'answered'
}

/** The answers one can choose from: those of a choice, or the steps of a scale with its ends named. */
export function choices({ kind, options, low, high }) {
  if (kind === 'one') return options
  if (kind !== 'scale') return []
  return [1, 2, 3, 4, 5].map((step) => ({ id: step, label: { 1: `1 ${low}`, 5: `5 ${high}` }[step] ?? String(step) }))
}

/** One version of a question, counted: who was asked, who answered, who left it empty, and who gave which answer. */
export function tally(form, version) {
  const met = form.people.filter(({ at }) => !version.before || (version.until ? at < version.until : at >= version.since))
  const by = (what) => met.filter((person) => standing(version, person) === what)
  const answered = by('answered')
  const empty = by('empty')
  const rows = choices(version).map((choice) => ({ ...choice, people: answered.filter(({ answers }) => answers[version.id] === choice.id) }))
  return { version, answered, empty, asked: answered.length + empty.length, rows, top: rows.toSorted((a, b) => b.people.length - a.people.length)[0] }
}

/** One answer in words. */
export function words(question, person) {
  const version = met(question, person)
  const answer = person.answers[question.id]
  if (version.kind === 'text') return answer
  return version.kind === 'scale' ? `${answer} of 5` : version.options.find(({ id }) => id === answer)?.label
}
