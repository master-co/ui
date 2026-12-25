/** The variables this example shows. `shared` is the value of every environment that has none of its own. */
export const environments = ['production', 'staging', 'preview']

export const variables = [
  { name: 'API_KEY', shared: 'atl_test_9f2c7d10ab', production: 'atl_live_51be08c3f7' },
  { name: 'API_URL', shared: 'https://api.atlas.dev/v1', staging: 'https://api.staging.atlas.dev/v1' },
  { name: 'MAIL_FROM', shared: 'Atlas <hello@atlas.dev>' },
  { name: 'PRICES_TTL', shared: '3600', production: '300' },
  { name: 'PUBLIC_SITE_URL', production: 'https://atlas.dev', staging: 'https://staging.atlas.dev', preview: 'https://preview.atlas.dev' },
  { name: 'SEARCH_INDEX', shared: 'site', preview: 'site-preview' },
  { name: 'WEBHOOK_SECRET', production: 'whsec_7d1f40a96c2e' },
]

export const list = (names) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
export const upper = (word) => word[0].toUpperCase() + word.slice(1)

/**
 * What an environment reads, and in a few words where it comes from. A name that begins with PUBLIC_ is built into
 * the pages, so its value is no secret and is written out.
 */
export function read(variable, environment) {
  const own = variable[environment]
  const open = variable.name.startsWith('PUBLIC_')
  const where = (words) => open ? `${words}, public` : words
  const others = environments.filter((name) => name !== environment && variable[name] !== undefined)
  if (own === undefined && variable.shared === undefined) return { missing: true, note: `${upper(list(others))} ${others.length === 1 ? 'has' : 'have'} one` }
  if (own === undefined) return { value: variable.shared, open, note: where('Shared') }
  if (variable.shared !== undefined) return { value: own, own: true, overrides: true, open, note: where('Overrides the shared value') }
  return { value: own, own: true, open, note: where(others.length ? `Set for ${environment}` : `Only in ${environment}`) }
}

/** The line over the table: what is missing anywhere, whichever environment is open. */
export function gaps(all) {
  const missing = all.map(({ name, ...variable }) => ({ name, where: list(environments.filter((each) => read({ name, ...variable }, each).missing)) })).filter(({ where }) => where)
  if (!missing.length) return 'Every environment has all of them.'
  const groups = [...Map.groupBy(missing, ({ where }) => where)]
  return `${groups.map(([where, variables]) => `${list(variables.map(({ name }) => name))} ${variables.length === 1 ? 'is' : 'are'} missing in ${where}`).join('; ')}.`
}

/** What a value in quotes holds, read from after its first quote, or nothing if they do not close around it. */
function unquote(rest, quote) {
  const closed = quote === '"' ? /^((?:\\[^]|[^"\\])*)"\s*(?:#.*)?$/ : new RegExp(`^([^${quote}]*)${quote}\\s*(?:#.*)?$`)
  const value = closed.exec(rest)?.[1]
  // Only double quotes know an escape, and only these: a \ before any other letter is one that was meant.
  return quote === '"' ? value?.replace(/\\([nr"\\])/g, (_, mark) => ({ n: '\n', r: '\r' })[mark] ?? mark) : value
}

/**
 * The lines of a .env: names and values, the lines that cannot be read with the reason, and the names written twice,
 * of which the last one counts. A value in quotes may hold a # and go on over several lines, as a private key does;
 * without quotes, a # after a space begins a comment.
 */
export function parse(text) {
  const found = new Map()
  const wrong = []
  const twice = new Set()
  const lines = text.split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*(#|$)/.test(lines[i])) continue
    const [, name, rest] = /^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=(.*)$/.exec(lines[i]) ?? []
    if (!name) {
      wrong.push([i + 1, 'is not written as NAME=value'])
      continue
    }
    const [, quote, begun] = /^\s*(["'`])(.*)$/.exec(rest) ?? []
    let value = quote ? unquote(begun, quote) : rest.replace(/\s+#.*$/, '').trim()
    for (let whole = begun, end = i + 1; value === undefined && end < lines.length; end++) {
      whole += `\n${lines[end]}`
      value = unquote(whole, quote)
      if (value !== undefined) i = end
    }
    if (value === undefined) {
      wrong.push([i + 1, 'has a quote that does not close around its value'])
      continue
    }
    if (found.has(name)) twice.add(name)
    found.set(name, value)
  }
  return { found, wrong, twice: [...twice] }
}
