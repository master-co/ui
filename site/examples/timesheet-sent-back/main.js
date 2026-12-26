import { mount as sheet } from '../timesheet/main.js'

/** The week before, that Po-han Chen sent back with a note on one number. It is the same sheet with other hours in it. */
const WEEK = {
  days: ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'],
  hours: {
    seoul: [240, 180, 240, 120, 180, 0, 0],
    release: [120, 180, 120, 120, 120, 0, 0],
    campaign: [120, 120, 120, 120, 180, 0, 0],
  },
  last: {},
  note: { project: 'seoul', day: '2026-12-17', minutes: 120 },
}

/** Takes what the sheet takes. Returns the function that stops it and puts the week back. */
export function mount(root, options) {
  return sheet(root, { ...WEEK, ...options })
}
