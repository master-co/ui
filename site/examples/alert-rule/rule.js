import { measured, REPORTED, START, STEP } from './measurements.js'

/**
 * The rule, how it is tried and what is said about it. Nothing here touches the page, so a server that runs the rule
 * can use the same module it was tried with.
 *
 * @typedef {object} Rule
 * @property {'failed' | 'slow' | 'wait'} measure What is measured.
 * @property {string} region
 * @property {number} over The limit. A figure on it is not over it.
 * @property {number} minutes How long every figure has to be over the limit.
 * @property {number | null} night Another limit from 22:00 to 08:00, or null where the night is like the day.
 * @property {number} rest For how many minutes it has to be under the limit before it can ring again.
 */

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })

/** A measure: how its limit is written, in which steps it is offered, and where it begins. */
export const MEASURES = {
  failed: { unit: '%', step: .5, over: 2, night: 5, write: (value) => `${number.format(value)}%`, title: 'Failed requests' },
  slow: { unit: 'ms', step: 50, over: 400, night: 600, write: (value) => `${number.format(Math.round(value))} ms`, title: 'Response time' },
  wait: { unit: 'min', step: .5, over: 3, night: 5, write: (value) => `${number.format(value)} min`, title: 'Wait for a build' }
}
export const REGIONS = { frankfurt: 'Frankfurt', tokyo: 'Tokyo', washington: 'Washington, D.C.', singapore: 'Singapore' }

const hour = (time) => new Date(time + 8 * 36e5).getUTCHours()
export const atNight = (time) => hour(time) >= 22 || hour(time) < 8

/** Every time the rule would have rung: when, whether at night, and until when it lasted. */
export function rings({ measure, region, over, minutes, night, rest }) {
  const figures = measured(measure, region)
  const need = minutes / 5
  const found = []
  let above = 0
  let below = 0
  let open
  figures.forEach((figure, i) => {
    const time = START + i * STEP
    const isOver = figure > (night !== null && atNight(time) ? night : over)
    above = isOver ? above + 1 : 0
    below = isOver ? 0 : below + 1
    if (open && below > 0 && below >= rest / 5) open = undefined
    if (open && isOver) open.until = time + STEP
    // A figure is known at the end of its five minutes, so that is when the rule rings.
    if (!open && above >= need) found.push(open = { at: time + STEP, until: time + STEP, night: atNight(time + STEP) })
  })
  return found
}

/** What was reported in the region, if the measure should have shown it. */
export const reported = ({ measure, region }) => (REPORTED[region]?.measures.includes(measure) ? REPORTED[region] : undefined)
/** The rings that belong to what was reported: from its beginning, for three hours. */
export const among = (found, trouble) => (trouble ? found.filter(({ at }) => at >= trouble.began && at < trouble.began + 3 * 36e5) : [])

/** The limits that are worth offering, lowest first, up to the highest figure. */
function limits({ measure, region }) {
  const { step } = MEASURES[measure]
  const count = Math.floor(Math.max(...measured(measure, region)) / step)
  return Array.from({ length: count }, (_, i) => (i + 1) * step)
}

/**
 * The one change that would help most, or none: what is wrong in words, the words of the button, and the rule after it.
 * @returns {{ words: string, button?: string, rule?: Rule }}
 */
export function advice(rule, found = rings(rule)) {
  const { write } = MEASURES[rule.measure]
  const trouble = reported(rule)
  const same = among(found, trouble)
  const tried = (change) => rings({ ...rule, ...change })
  const catches = (change) => !trouble || among(tried(change), trouble).length > 0

  if (trouble && !same.length) {
    const over = limits(rule).filter((limit) => limit < rule.over && catches({ over: limit })).at(-1)
    const words = `${trouble.name[0].toUpperCase()}${trouble.name.slice(1)} would have gone unnoticed.`
    return over ? { words, button: `Use ${write(over)}`, rule: { ...rule, over } } : { words }
  }
  if (found.length > 7) {
    const over = limits(rule).find((limit) => limit > rule.over && catches({ over: limit }) && tried({ over: limit }).length <= 5)
    const words = `That is ${Math.round(found.length / 2)} times a week. Whoever is called so often stops looking.`
    return over ? { words, button: `Use ${write(over)}`, rule: { ...rule, over } } : { words }
  }
  if (same.length > 1) return { words: `${same.length < found.length ? `${same.length} of the ${found.length}` : same.length === 2 ? 'Both' : `All ${same.length}`} are the same trouble, which went away and came back.`, button: 'Rest for 30 minutes', rule: { ...rule, rest: 30 } }
  const nights = found.filter((ring) => ring.night && !same.includes(ring)).length
  if (nights && rule.night === null) {
    const { night } = MEASURES[rule.measure]
    if (night > rule.over && !tried({ night }).some((ring) => ring.night)) return { words: `${nights === 1 ? 'Once' : nights === 2 ? 'Twice' : `${nights} times`} somebody would have been woken for a few minutes of trouble.`, button: `At night only over ${write(night)}`, rule: { ...rule, night } }
  }
  if (!found.length) return { words: `The highest figure was ${write(Math.max(...measured(rule.measure, rule.region)))}.` }
  if (!trouble) return { words: found.length === 1 ? 'Nobody was needed for it.' : 'Nobody was needed for any of them.' }
  const others = found.length - same.length
  if (!others) return { words: 'It would have called nobody for anything else.' }
  const rest = others === 1 ? 'The other one is a short peak' : `The other ${others} are short peaks`
  return { words: nights ? `${rest}.` : `${rest} by day. Nobody loses sleep over ${others === 1 ? 'it' : 'them'}.` }
}
