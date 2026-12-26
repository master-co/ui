/**
 * One day of a calendar, as an application hands it over. Every time is a moment, with the place its host is in, so
 * it can be said on the reader's clock and on the host's. `mine` is the reader's own answer, and `was` the answer
 * they gave before the event moved: a yes to the old time is no yes to the new one. `free` are times when everyone
 * who said yes is free.
 */
export const events = [
  {
    id: 'release', title: 'Review the January release', start: '2026-12-25T11:30+08:00', end: '2026-12-25T12:00+08:00',
    zone: 'Asia/Taipei', city: 'Taipei', where: 'Video call', call: '#join',
    mine: 'yes', said: 'You said yes on Wednesday.',
    who: [{ name: 'Kenta Nakamura', face: 'kenta-nakamura', answer: 'yes', host: true }, { name: 'Seo-yeon Kim', face: 'seoyeon-kim', answer: 'yes' }],
    free: [['2026-12-25T16:00+08:00', '2026-12-25T16:30+08:00'], ['2026-12-28T10:00+08:00', '2026-12-28T10:30+08:00']],
  },
  {
    id: 'misaki', title: 'Catch up with Misaki', start: '2026-12-25T14:30+08:00', end: '2026-12-25T15:00+08:00',
    old: ['2026-12-25T14:00+08:00', '2026-12-25T14:30+08:00'],
    zone: 'Asia/Tokyo', city: 'Tokyo', where: 'Video call', call: '#join',
    mine: '', was: 'yes', said: 'Misaki moved it at 11:05.',
    who: [{ name: 'Misaki Sato', face: 'misaki-sato', answer: 'yes', host: true }],
    free: [['2026-12-25T13:30+08:00', '2026-12-25T14:00+08:00'], ['2026-12-25T16:00+08:00', '2026-12-25T16:30+08:00'], ['2026-12-28T14:00+08:00', '2026-12-28T14:30+08:00']],
  },
  {
    id: 'seoul', title: 'Preview region in Seoul', start: '2026-12-25T14:45+08:00', end: '2026-12-25T15:30+08:00',
    zone: 'Asia/Seoul', city: 'Seoul', where: 'Video call', call: '#join',
    mine: 'yes', said: 'You said yes at 10:52.',
    who: [{ name: 'Seo-yeon Kim', face: 'seoyeon-kim', answer: 'yes', host: true }, { name: 'Po-han Chen', face: 'pohan-chen', answer: 'maybe', note: 'I can come from 15:00.' }, { name: 'Kenta Nakamura', face: 'kenta-nakamura', answer: '' }],
    free: [['2026-12-25T16:00+08:00', '2026-12-25T16:45+08:00'], ['2026-12-29T14:00+08:00', '2026-12-29T14:45+08:00']],
  },
  {
    id: 'retro', title: 'December retro', start: '2026-12-25T16:00+08:00', end: '2026-12-25T16:45+08:00', canceled: 'Po-han canceled it at 09:30.',
    zone: 'Asia/Taipei', city: 'Taipei', where: 'Room 2',
    mine: 'yes', said: '',
    who: [{ name: 'Po-han Chen', face: 'pohan-chen', answer: 'yes', host: true }, { name: 'Misaki Sato', face: 'misaki-sato', answer: 'no' }, { name: 'Kenta Nakamura', face: 'kenta-nakamura', answer: 'no' }],
    free: [],
  },
]
