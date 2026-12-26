/** The places in a line that the product fills in, such as `{count}`. */
const places = (words) => words.match(/\{[^{}]*\}/g) ?? []

/** What the English has and the translation leaves out, and what the translation has that nothing will fill in. */
export const missing = (source, words) => [...new Set(places(source))].filter((place) => !words.includes(place))
export const unknown = (source, words) => [...new Set(places(words))].filter((place) => !source.includes(place))

/** Numbers that have gone from the English and still stand in the translation. */
export function stale(was, now, words) {
  const numbers = (text) => text.match(/\d+/g) ?? []
  return numbers(was).filter((number) => !numbers(now).includes(number) && numbers(words).includes(number))
}

/**
 * The plural forms a language needs to count whole things, each with the numbers it is for: English needs two,
 * Japanese one, Polish three. The browser knows them for every language.
 */
export function forms(language) {
  const rules = new Intl.PluralRules(language)
  const last = 199
  const found = new Map()
  for (let n = 1; n <= last; n++) {
    const form = rules.select(n)
    const runs = found.get(form) ?? found.set(form, []).get(form)
    if (runs.at(-1)?.[1] === n - 1) runs.at(-1)[1] = n
    else runs.push([n, n])
  }
  const span = ([from, to]) => (from === to ? `${from}` : `${from} to ${to}`)
  return [...found].map(([form, runs], i, all) => ({
    form,
    first: runs[0][0],
    numbers: all.length === 1 ? 'any number' : all.length === 2 && i === 1 ? 'any other number' : `${runs.slice(0, 2).map(span).join(', ')}${runs.length > 2 ? ' …' : ''}`,
  }))
}

/** The line as a reader meets it, with every place filled in for its language. */
export function filled(words, sample, language) {
  const day = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'long' })
  return places(words).reduce((text, place) => {
    const value = sample?.[place]
    return value === undefined ? text : text.replace(place, typeof value === 'string' && /^\d{4}-/.test(value) ? day.format(new Date(`${value}T12:00`)) : value)
  }, words)
}
