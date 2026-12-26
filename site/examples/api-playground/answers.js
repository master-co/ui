/**
 * Stands in for the API: nothing leaves the page. It refuses what the real one would, for the same reasons and in the
 * same order, so every state can be reached by doing what a reader would do.
 */
const KEY = 'atl_test_9f2c7d10ab'
const LIMIT = 5
const branches = {
  storefront: ['main', 'pricing-page', 'checkout-tax'],
  'marketing-site': ['main', 'winter-sale'],
  docs: ['main', 'sidebar-search']
}

/** How many letters have to change to get from one name to the other. */
function apart(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row.at(-1)
}

/** Returns `send(request)`, which remembers when it was asked, as the limit of a key does. */
export function answers() {
  const sent = []
  let made = 0

  return async function send({ key, live, project, branch, target, note, clear_cache }) {
    await new Promise((resolve) => { setTimeout(resolve, 600) })
    const now = Date.now()
    while (sent.length && now - sent[0] >= 60_000) sent.shift()
    const reply = (status, ms, body, headers = {}) => ({ status, ms, body, headers: { 'content-type': 'application/json', 'request-id': `req_${(0x5d0e71 + made * 0x2c35).toString(16)}`, ...headers } })
    const limits = () => ({ 'ratelimit-limit': LIMIT, 'ratelimit-remaining': LIMIT - sent.length })
    made++

    if (!live && key !== KEY) return reply(401, 41, { error: { code: 'unknown_key', message: 'Atlas does not know this key.' } }, { 'www-authenticate': 'Bearer' })
    if (sent.length >= LIMIT) {
      const seconds = Math.ceil((60_000 - (now - sent[0])) / 1000)
      return reply(429, 12, { error: { code: 'too_many_requests', message: `A key takes ${LIMIT} requests a minute.`, retry_after: seconds } }, { ...limits(), 'retry-after': seconds })
    }
    sent.push(now)

    const known = branches[project]
    if (!known.includes(branch)) {
      const [closest] = known.toSorted((a, b) => apart(a, branch) - apart(b, branch))
      return reply(422, 66, { error: { code: 'unknown_branch', field: 'branch', message: `${project} has no branch ${branch}.`, closest: apart(closest, branch) > 3 ? 'main' : closest } }, limits())
    }
    const id = `dpl_${(0xa80f3c + made * 0x1d3f).toString(16)}`
    const host = target === 'production' ? `${project}.atlas.dev` : `${branch}.${project}.atlas.dev`
    return reply(201, 184, { id, status: 'queued', project, branch, target, ...note && { note }, ...clear_cache && { clear_cache }, url: `https://${host}`, test: !live }, { location: `/v1/deployments/${id}`, ...limits() })
  }
}
