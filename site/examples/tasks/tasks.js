/** One person's tasks on Friday 25 December 2026. `date` is the day a task is due and `due` how the row writes it; a task without a project or a date has none yet. */
export const TASKS = [
  { id: 1, group: 'overdue', title: 'Approve the words of the usage email', project: 'Billing', date: '2026-12-23', due: 'Wed 23 Dec', high: true },
  { id: 2, group: 'today', title: 'Answer Northwind about their invoice', project: 'Billing', date: '2026-12-25T15:00', due: '15:00', high: true },
  { id: 3, group: 'today', title: 'Review the region picker', project: 'Regions', date: '2026-12-25T17:00', due: '17:00' },
  { id: 4, group: 'today', title: 'Choose the photographs for the careers page', project: 'Website' },
  { id: 5, group: 'week', title: 'Write the changelog for 2.1', project: 'Website', date: '2026-12-28', due: 'Mon 28 Dec' },
  { id: 6, group: 'week', title: 'Set the limit on preview deployments', project: 'Billing', date: '2026-12-29', due: 'Tue 29 Dec', high: true },
  { id: 7, group: 'week', title: 'Agree on the January maintenance window with the edge network team', project: 'Regions', date: '2026-12-30', due: 'Wed 30 Dec' },
  { id: 8, group: 'later', title: 'Interview two customers about cold builds', project: 'Regions', date: '2027-01-08', due: 'Fri 8 Jan' },
  { id: 9, group: 'later', title: 'Renew the trademark in Japan', date: '2027-01-18', due: 'Mon 18 Jan' },
  { id: 10, group: 'week', done: true, title: 'Send the year-end note to the team', date: '2026-12-28', due: 'Mon 28 Dec' },
  { id: 11, group: 'today', done: true, title: 'Sign off the fourteen region names', project: 'Regions' },
]
