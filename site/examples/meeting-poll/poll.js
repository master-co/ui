/** A poll as an application hands it over: the people with the place they are in, and the times with what each answered. */
export const poll = {
  title: 'Plan the first quarter',
  minutes: 45,
  people: [
    { id: 'pohan', name: 'Po-han', zone: 'Asia/Taipei' },
    { id: 'kenta', name: 'Kenta', zone: 'Asia/Taipei' },
    { id: 'misaki', name: 'Misaki', zone: 'Asia/Tokyo' },
    { id: 'haruto', name: 'Haruto', zone: 'Asia/Tokyo', needed: true },
    { id: 'meiling', name: 'Mei-ling', zone: 'Asia/Taipei' },
    { id: 'you', name: 'You', zone: 'Asia/Taipei' },
  ],
  slots: [
    { id: 'wed-10', start: '2027-01-06T10:00+08:00', answers: { you: 'no', pohan: 'yes', kenta: 'yes', misaki: 'no', meiling: 'yes' } },
    { id: 'wed-15', start: '2027-01-06T15:00+08:00', answers: { you: 'yes', pohan: 'yes', kenta: 'no', misaki: 'yes', meiling: 'yes' }, taken: 'Po-han' },
    { id: 'thu-10', start: '2027-01-07T10:00+08:00', answers: { you: 'yes', pohan: 'yes', kenta: 'maybe', misaki: 'yes', meiling: 'yes' } },
    { id: 'fri-14', start: '2027-01-08T14:00+08:00', answers: { you: 'maybe', pohan: 'no', kenta: 'yes', misaki: 'yes', meiling: 'yes' } },
    { id: 'mon-16', start: '2027-01-11T16:00+08:00', answers: { you: 'yes', pohan: 'yes', kenta: 'no', misaki: 'maybe', meiling: 'no' } },
  ],
}

/** What Haruto answers, a moment after the reminder. */
export const late = { 'wed-10': 'no', 'thu-10': 'yes', 'fri-14': 'maybe', 'mon-16': 'yes' }
