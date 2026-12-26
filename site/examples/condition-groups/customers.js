/**
 * The customers of Atlas, 1,268 of them, made the same way each time, so that a count on the page is a real count.
 * An application keeps its customers on its server and asks it for the two numbers this example works out here.
 */
const COUNTRIES = ['Germany', 'Spain', 'Japan', 'Norway', 'Italy']
export const TODAY = '2026-12-25'

/** A day so many days before today, as `YYYY-MM-DD`. */
export const daysAgo = (days) => {
  const [year, month, day] = TODAY.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day - days)).toISOString().slice(0, 10)
}

// The same numbers each time, in no order that shows: a linear congruential generator.
let seed = 20261225
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647

export const CUSTOMERS = Array.from({ length: 1268 }, (_, index) => {
  const plan = index % 33 === 5 ? 'Enterprise' : index % 6 === 0 ? 'Pro' : 'Hobby'
  const paid = plan !== 'Hobby'
  // Most of those who pay deployed this week. Of the others, half tried it once and did not come back.
  const quiet = Math.floor((paid ? 60 : 330) * random() ** (paid ? 4 : 1.7))
  // Who has not deployed this month has not used a minute of it.
  const minutes = quiet > 24 ? 0 : Math.round(118 * random() ** (paid ? 1.1 : 1.9))
  return {
    plan,
    deployed: daysAgo(quiet),
    minutes,
    viewers: Math.floor((paid ? 14 : 4.6) * random() ** (paid ? 1.4 : 2.6)),
    country: COUNTRIES[index % COUNTRIES.length],
    newsletter: random() < 0.58,
  }
})
