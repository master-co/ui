/** The end of each build, as the server would send it. A line that starts with `Error` can be jumped to. */
const built = (commit, reads = []) => ['Prerendering 38 routes', '/docs and 24 pages under it in 1.3 s', ...reads, 'Prerendered 38 of 38 routes', '14 of 14 regions answered 200', `Deployed. atlas.dev now serves ${commit}`]

export const logs = {
  '9c3e5a2': built('9c3e5a2', ['GET https://api.atlas.dev/v1/prices answered 200 in 84 ms']),
  b71e04d: [
    'Prerendering 38 routes',
    '/docs and 24 pages under it in 1.4 s',
    'Error: GET https://api.atlas.dev/v1/prices answered 503 Service Unavailable three times',
    'Error: /pricing was not prerendered: loadPrices() has no prices to show',
    'Prerendered 37 of 38 routes',
    'Error: The build stopped: 1 of 38 routes has no page',
    'Nothing was deployed. atlas.dev still serves 4f021c8',
  ],
  '4f021c8': built('4f021c8'),
  e60d9b7: built('e60d9b7'),
}
