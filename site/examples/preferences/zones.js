/** Cities that browsers still give under an older name. */
const NAMES = { Asmera: 'Asmara', Calcutta: 'Kolkata', Godthab: 'Nuuk', Katmandu: 'Kathmandu', Kiev: 'Kyiv', Ponape: 'Pohnpei', Rangoon: 'Yangon', Saigon: 'Ho Chi Minh City', Truk: 'Chuuk' }

/** Large cities that share the time of another one and that people type all the same. Add those of your readers. */
const NEAR = {
  Auckland: 'Wellington',
  Berlin: 'Hamburg, Munich, Cologne',
  Chicago: 'Austin, Dallas, Houston',
  Kolkata: 'Mumbai, Delhi, Bengaluru',
  London: 'Edinburgh, Manchester',
  'Los Angeles': 'San Francisco, Seattle, Portland',
  'New York': 'Boston, Miami, Washington',
  Seoul: 'Busan',
  Shanghai: 'Beijing, Shenzhen',
  Sydney: 'Canberra',
  Taipei: 'Tainan, Kaohsiung',
  Tokyo: 'Osaka, Kyoto, Sapporo',
  Toronto: 'Montreal, Ottawa'
}

/** The city of a time zone, as it is written today: `Asia/Calcutta` is Kolkata. */
export function city(zone) {
  const name = zone.split('/').pop().replaceAll('_', ' ')
  return NAMES[name] ?? name
}

/**
 * Every time zone the browser knows, once for each city: `{ zone, name, near }`. Some browsers list a city under its
 * old name and its new one. The zones in `also`, the one that is kept and the one of the device, are always there.
 */
export function zones(...also) {
  const cities = new Map([...Intl.supportedValuesOf('timeZone'), ...also].map((zone) => [city(zone), zone]))
  return [...cities].map(([name, zone]) => ({ zone, name, near: NEAR[name] ?? '' })).sort((a, b) => a.name.localeCompare(b.name, 'en'))
}
