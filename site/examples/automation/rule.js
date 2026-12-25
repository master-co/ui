/** The words a rule can be made of, the rule this example opens with and the events it is tried on. */
export const words = {
  event: [['fails', 'a deployment fails'], ['live', 'a deployment goes live'], ['ends', 'a deployment ends either way']],
  project: [['', 'any project'], ['Marketing site', 'Marketing site'], ['Public API', 'Public API'], ['Edge functions', 'Edge functions']],
  field: [['environment', 'the environment'], ['branch', 'the branch'], ['hours', 'the time']],
  test: [['is', 'is'], ['not', 'is not']],
  environment: [['production', 'production'], ['staging', 'staging'], ['preview', 'preview']],
  branch: [['main', 'main'], ['release', 'release']],
  hours: [['working hours', 'in working hours'], ['the evening', 'in the evening']],
  action: [['post', 'post in'], ['mail', 'write to'], ['incident', 'open an incident for'], ['pause', 'pause deployments']],
  post: [['#releases', '#releases'], ['#on-call', '#on-call']],
  mail: [['whoever deployed it', 'whoever deployed it'], ['the owners', 'the owners']],
  incident: [['the person on call', 'the person on call'], ['the project’s owners', 'the project’s owners']],
  pause: [['the morning', 'until the morning'], ['someone resumes them', 'until someone resumes them']],
}

/** What the last select of a line asks for, by what its first one says. */
export const asks = { environment: 'Which environment', branch: 'Which branch', hours: 'Which hours', post: 'Which channel', mail: 'To whom', incident: 'For whom', pause: 'Until when' }

export const rule = {
  event: 'fails',
  project: '',
  conditions: [{ field: 'environment', test: 'is', value: 'production' }],
  actions: [{ action: 'post', to: '#releases' }, { action: 'incident', to: 'the person on call' }],
}

export const events = [
  { when: '15:08', event: 'fails', project: 'Marketing site', environment: 'production', branch: 'main', hours: 'working hours', words: '9c3e5a2 failed at browser tests' },
  { when: '14:02', event: 'fails', project: 'Marketing site', environment: 'production', branch: 'main', hours: 'working hours', words: 'b71e04d failed at the build' },
  { when: '11:40', event: 'live', project: 'Marketing site', environment: 'production', branch: 'main', hours: 'working hours', words: '4f021c8 went live' },
  { when: '24 Dec', event: 'fails', project: 'Public API', environment: 'staging', branch: 'rate-limits', hours: 'the evening', words: 'e07c1f2 failed at unit tests' },
]

const word = (part, key) => words[part].find(([each]) => each === key)[1]
export const condition = ({ field, test, value }) => `${word('field', field)} ${word('test', test)} ${word(field, value)}`
export const action = ({ action: what, to }) => `${word('action', what)} ${word(what, to)}`

/** The whole rule in one breath, for whoever hears the selects one by one. */
export function sentence({ event, project, conditions, actions }) {
  const so = conditions.length ? ` if ${conditions.map(condition).join(' and ')},` : ''
  return `When ${word('event', event)} in ${word('project', project)},${so} then ${actions.map(action).join(' and ')}.`
}

/** Whether the rule acts on an event, and if not, the first thing that kept it from doing so. */
export function weigh(made, event) {
  if (made.event !== 'ends' && made.event !== event.event) return { why: made.event === 'fails' ? 'it did not fail' : 'it did not go live' }
  if (made.project && made.project !== event.project) return { why: `the project was ${event.project}` }
  for (const { field, test, value } of made.conditions) {
    if ((event[field] === value) !== (test === 'is')) return { why: field === 'hours' ? `it was in ${event.hours}` : `the ${field} was ${event[field]}` }
  }
  return { acts: true }
}

/** On how many events the rule acts, after the words “It would have acted”. */
export const outcome = (count, all) => `on ${count || 'none'} of the ${all} latest events`
