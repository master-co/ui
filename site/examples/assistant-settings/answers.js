/**
 * The answers of the example. No model is behind them: they are put together from sentences, so that every setting
 * shows in at least one of them. A product asks the assistant itself, with its tools switched to a trial.
 */
const questions = {
  live: {
    open: { warm: 'That is no way to start a Friday. ', formal: 'Certainly. I have checked the storefront. ' },
    facts: 'The deployment of 16:40 yesterday is the last one without errors. ',
    deep: 'Every error since then comes from the payment form. ',
    command: 'atlas rollback storefront',
    ask: 'I can bring it back, and visitors have it within a minute.',
    never: 'I may not bring it back. Open it and press Roll back.',
  },
  buy: {
    open: { warm: 'Good that you ask before they run out. ', formal: 'Thank you for asking. I have checked the usage. ' },
    facts: '140 of 2,000 are left, which is enough until Sunday. ',
    deep: 'Half of them go into builds that change a single page of the docs. ',
    command: 'atlas minutes add 1000',
    alone: 'I buy 1,000 more for $10.00, so the builds go on.',
    ask: 'I can buy 1,000 more for $10.00.',
    never: 'I may not buy more. An owner can, in Billing.',
  },
  email: {
    open: { warm: 'Happy to, that is good news. ', formal: 'Certainly. I have checked the domain. ' },
    facts: 'It has answered without an error since 9:40. ',
    deep: 'The certificate is new as well and renews by itself. ',
    alone: 'I write to Haruto Takahashi and send it.',
    ask: 'I have an email to Haruto Takahashi ready for you to read.',
    never: 'Here is a draft for Haruto Takahashi, which you can send.',
  },
  pull: {
    open: { warm: 'Well spotted. ', formal: 'Thank you. I have checked the page. ' },
    facts: 'It says “Unlimted projects” under Pro. ',
    deep: 'The same word is wrong in the Japanese page. ',
    alone: 'I open a pull request that corrects it.',
    ask: 'I can open a pull request that corrects it.',
    never: 'I may not open pull requests. The word is in plans.json, line 48.',
  },
}
const ends = { alone: 'It does this without asking.', ask: 'Then it waits for a yes.', never: 'It leaves the rest to a person.' }

/** What one answer takes and costs with each model, in cents. */
export const models = {
  fast: { name: 'Atlas 2 Fast', time: '2 s', cents: 1 },
  usual: { name: 'Atlas 2', time: '5 s', cents: 3 },
  deep: { name: 'Atlas 2 Deep', time: '40 s', cents: 25 },
}

/** November's answers and what they cost, and what December has used up to today, in cents. */
export const month = { answers: 1240, cost: 3720, used: 2520 }
/** The price of 1,000 build minutes, in cents. */
export const minutes = 1000

export const money = (cents) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`

/** The rule of the workspace that stands over every instruction, and the sentence that goes against it. */
export function against(told) {
  return told.match(/[^.\n]*without (asking|a yes)[^.\n]*\.?/i)?.[0].trim() ?? ''
}

export function answerTo(question, settings) {
  const { open, facts, deep, command, ...acts } = questions[question]
  let may = acts[settings[question]] ? settings[question] : 'ask'
  // It buys nothing the limit does not leave room for.
  const left = Math.max(0, settings.limit * 100 - month.used)
  if (question === 'buy' && may !== 'never' && left < minutes) {
    may = 'never'
    acts.never = `1,000 more cost $10.00, and the limit leaves ${money(left)}.`
  }
  return {
    words: (open[settings.voice] ?? '') + (settings.model === 'fast' ? '' : facts) + (settings.model === 'deep' ? deep : '') + acts[may],
    command: /command/i.test(settings.told) ? command ?? '' : '',
    ends: ends[may],
    meta: `${models[settings.model].name}, about ${models[settings.model].time} and ${models[settings.model].cents}¢`,
  }
}
