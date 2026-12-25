/**
 * What this example shows. An application asks its server for the same facts, a page of deliveries at a time.
 *
 * A signature is the one the server wrote: the HMAC-SHA256 of the id, the second it was sent and the body, as Standard
 * Webhooks sets it down. These are true ones, made with the bytes of `atlas-example-signing-key`, so they can be
 * checked. A real key never reaches the browser.
 */
export const endpoints = [
  {
    id: 'northwind', address: 'hooks.northwind.io/atlas', about: 'Tells Northwind what is live', hears: ['deployment.succeeded', 'deployment.failed'],
    failed: [28, 29],
    deliveries: [
      { id: 'evt_8c2f41', event: 'deployment.succeeded', commit: '9c3e5a2', at: '2026-12-25T15:12:02', sent: 1798182757, signature: 'v1,NuNkxwCQDzol1T70BneAnITx7ILZCqz7sjshnmKmnLw=', status: 0, ms: 10000 },
      { id: 'evt_8c1d07', event: 'deployment.failed', commit: '9c3e5a2', error: 'Browser tests failed', at: '2026-12-25T15:08:41', sent: 1798182556, signature: 'v1,HQaQ0bx3BO5iV1CJsp4HWkpBU9L9BJAyjKlb6rl82/w=', status: 503, ms: 210 },
      { id: 'evt_8bf3a9', event: 'deployment.failed', commit: 'b71e04d', error: 'Build failed', at: '2026-12-25T14:02:24', sent: 1798178545, signature: 'v1,Jr6GhaQt5ChFi9BR42OrZVlu0GpQxitSRDOSDhS6VcE=', status: 200, ms: 91 },
      { id: 'evt_8b90e2', event: 'deployment.succeeded', commit: '4f021c8', at: '2026-12-25T11:40:16', sent: 1798170017, signature: 'v1,zs7s6WC6RVwxnFQyFPdHosDDO6CiVSl3YczZT0LVJp4=', status: 200, ms: 88 },
      { id: 'evt_8a77c5', event: 'deployment.succeeded', commit: 'e60d9b7', at: '2026-12-24T17:20:37', sent: 1798104038, signature: 'v1,KG3Wv+HO+xwhS/dwYKONGuSZcE4l2iRNaLFrIekh/5A=', status: 200, ms: 94 },
    ],
  },
  {
    id: 'ops', address: 'ops.atlaslabs.dev/deploys', about: 'Opens an incident', hears: ['deployment.failed', 'domain.expiring'],
    failed: [],
    deliveries: [
      { id: 'evt_8c1d07', event: 'deployment.failed', commit: '9c3e5a2', error: 'Browser tests failed', at: '2026-12-25T15:08:41', sent: 1798182522, signature: 'v1,DihhMO2sGS+oMLlLN0+G2KNN7kdZKXHvoqUuAW+g+VM=', status: 200, ms: 41 },
      { id: 'evt_8bf3a9', event: 'deployment.failed', commit: 'b71e04d', error: 'Build failed', at: '2026-12-25T14:02:24', sent: 1798178545, signature: 'v1,Jr6GhaQt5ChFi9BR42OrZVlu0GpQxitSRDOSDhS6VcE=', status: 200, ms: 38 },
      { id: 'evt_86d2b0', event: 'domain.expiring', at: '2026-12-22T09:00:00', sent: 1797901201, signature: 'v1,nbovzaDoRQx88b3lNzo5axitxCPNtOMeIxa9PeRLkjs=', status: 200, ms: 44 },
    ],
  },
  {
    id: 'chat', address: 'chat.atlaslabs.dev/releases', about: 'Writes in the releases channel', hears: ['deployment.succeeded'],
    failed: [11],
    deliveries: [
      { id: 'evt_8c2f41', event: 'deployment.succeeded', commit: '9c3e5a2', at: '2026-12-25T15:12:02', sent: 1798182723, signature: 'v1,ur7WhQcBwBkUSx+5OkdZCaGdyvxJRtrBuExNkUZbp9o=', status: 200, ms: 126 },
      { id: 'evt_8b90e2', event: 'deployment.succeeded', commit: '4f021c8', at: '2026-12-25T11:40:16', sent: 1798170017, signature: 'v1,zs7s6WC6RVwxnFQyFPdHosDDO6CiVSl3YczZT0LVJp4=', status: 200, ms: 119 },
      { id: 'evt_8a77c5', event: 'deployment.succeeded', commit: 'e60d9b7', at: '2026-12-24T17:20:37', sent: 1798104038, signature: 'v1,KG3Wv+HO+xwhS/dwYKONGuSZcE4l2iRNaLFrIekh/5A=', status: 200, ms: 131 },
    ],
  },
]

/** How many of the last deliveries the strip draws, one tick to each. */
export const LAST = 30

export const word = (delivery) => delivery.status || 'Timeout'
export const arrived = (delivery) => delivery.status === 200
export const spent = (ms) => ms >= 1000 ? `${ms / 1000} s` : `${ms} ms`
export const when = ({ at }) => at.startsWith('2026-12-25') ? at.slice(11, 16) : `${Number(at.slice(8, 10))} Dec`
export const failing = (endpoint) => endpoint.deliveries.filter((delivery) => !arrived(delivery))

/** The strip in words: a run of failures at its end is said first, since that one is still going on. */
export function health({ failed }) {
  if (!failed.length) return `The last ${LAST} all arrived`
  let run = 0
  while (failed.includes(LAST - 1 - run)) run += 1
  const [before, others] = [LAST - run, failed.length - run]
  if (!run) return `${LAST - others} of the last ${LAST} arrived, the last ${LAST - 1 - Math.max(...failed)} in a row`
  return `${run === 1 ? 'The last one' : `The last ${run}`} failed, ${others ? `${before - others} of ` : ''}the ${before} before arrived`
}

/** The text that is sent, to the character: a signature is over this and not over what it means. */
export const body = ({ id, event, commit, error, at }) => JSON.stringify(commit
  ? { id, type: event, project: 'marketing-site', commit, ...error ? { error } : { url: 'https://atlas.dev' }, at: `${at}+08:00` }
  : { id, type: event, domain: 'atlas.dev', expires: '2027-01-21', at: `${at}+08:00` }, null, 2)

export function sent(endpoint, delivery) {
  return `POST https://${endpoint.address}\nwebhook-id: ${delivery.id}\nwebhook-timestamp: ${delivery.sent}\nwebhook-signature: ${delivery.signature}\n\n${body(delivery)}`
}

export function answer({ status }) {
  if (status === 200) return 'HTTP/1.1 200 OK\ncontent-type: application/json\n\n{ "received": true }'
  if (status === 503) return 'HTTP/1.1 503 Service Unavailable\nretry-after: 120\n\nThe service is restarting.'
  return 'Nothing came back.\n\nThe connection opened, and Atlas closed it after 10 s.'
}

/** The line over the two listings: how it went, and what Atlas does next by itself. */
export function outcome(delivery) {
  if (delivery.again) return `Arrived just now, in ${spent(delivery.ms)}.`
  if (arrived(delivery)) return `Arrived at the first try, in ${spent(delivery.ms)}.`
  return delivery.status ? 'Refused 3 times. Atlas tries again at 16:08.' : 'No answer after 3 tries. Atlas tries again at 16:12.'
}
