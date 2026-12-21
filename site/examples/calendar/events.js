/**
 * Two weeks of a platform team's calendar, as an application hands it to the schedule: days for all-day events,
 * local times for the others, each end exclusive, and a category for the calendar it belongs to. The times are
 * Taipei's, already: converting from where they are stored is the application's.
 */
export const zone = 'Asia/Taipei'

export const people = {
  'Yi-ching Lin': 'yiching-lin',
  'Misaki Sato': 'misaki-sato',
  'Kenta Nakamura': 'kenta-nakamura',
  'Ji-hoon Park': 'jihoon-park',
  'Seo-yeon Kim': 'seoyeon-kim',
  'Po-han Chen': 'pohan-chen',
  'Mei-ling Wang': 'meiling-wang',
  'Haruto Takahashi': 'haruto-takahashi',
}

const team = ['Yi-ching Lin', 'Kenta Nakamura', 'Ji-hoon Park', 'Seo-yeon Kim']
/** A stand-up on each working day: a repeating event arrives as its occurrences. */
const standups = ['09', '10', '11', '12', '13', '16', '17', '18', '19', '20'].map((day) => (
  { id: `standup-${day}`, title: 'Stand-up', start: `2026-11-${day}T09:30`, end: `2026-11-${day}T09:45`, category: 'green', where: 'Online', who: team }
))

export const events = [
  ...standups,
  { id: 'summit', title: 'Edge Summit', start: '2026-11-09', end: '2026-11-12', allDay: true, category: 'blue', where: 'Taipei Nangang Exhibition Center', who: ['Misaki Sato', 'Po-han Chen'] },
  { id: 'planning', title: 'Sprint planning', start: '2026-11-09T10:00', end: '2026-11-09T11:30', category: 'teal', where: 'Room 2', who: team },
  { id: 'kumo', title: 'Renewal call with Kumo', start: '2026-11-09T14:00', end: '2026-11-09T15:00', category: 'blue', where: 'Online', who: ['Misaki Sato', 'Yi-ching Lin'] },
  { id: 'cache', title: 'Design review: edge cache', start: '2026-11-10T10:00', end: '2026-11-10T11:30', category: 'teal', where: 'Room 4', who: ['Kenta Nakamura', 'Ji-hoon Park', 'Yi-ching Lin'] },
  { id: 'screen', title: 'Phone screen: SRE', start: '2026-11-10T15:00', end: '2026-11-10T15:45', category: 'violet', where: 'Online', who: ['Seo-yeon Kim'] },
  { id: 'incident', title: 'Incident review: Tokyo latency', start: '2026-11-11T13:30', end: '2026-11-11T14:30', category: 'teal', where: 'Room 2', who: ['Haruto Takahashi', 'Seo-yeon Kim', 'Kenta Nakamura'] },
  { id: 'offsite', title: 'Team offsite', start: '2026-11-12', end: '2026-11-13', allDay: true, category: 'green', where: 'Yangmingshan', who: team },
  { id: 'deploy', title: 'Deploy window: Atlas 2.0 RC', start: '2026-11-12T22:00', end: '2026-11-13T01:00', category: 'orange', where: 'On call', who: ['Seo-yeon Kim', 'Haruto Takahashi'] },
  { id: 'hiring', title: 'Hiring week', start: '2026-11-13', end: '2026-11-18', allDay: true, category: 'violet', where: 'Taipei office', who: ['Mei-ling Wang', 'Yi-ching Lin'] },
  { id: 'release', title: 'Release review', start: '2026-11-13T10:00', end: '2026-11-13T11:00', category: 'orange', where: 'Room 2', who: ['Yi-ching Lin', 'Seo-yeon Kim', 'Haruto Takahashi'] },
  { id: 'interview', title: 'Interview: platform engineer', start: '2026-11-13T10:30', end: '2026-11-13T11:30', category: 'violet', where: 'Room 4', who: ['Mei-ling Wang', 'Kenta Nakamura'] },
  { id: 'pairing', title: 'Pairing on the build cache', start: '2026-11-13T11:00', end: '2026-11-13T12:00', category: 'teal', where: 'Online', who: ['Ji-hoon Park', 'Po-han Chen'] },
  { id: 'lunch', title: 'Team lunch', start: '2026-11-13T12:00', end: '2026-11-13T13:00', category: 'green', where: 'Din Tai Fung, Xinyi', who: team },
  { id: 'demo', title: 'Demo for Hikari Bank', start: '2026-11-13T14:00', end: '2026-11-13T15:00', category: 'blue', where: 'Online', who: ['Misaki Sato', 'Po-han Chen'] },
  { id: 'retro', title: 'Retro', start: '2026-11-13T16:00', end: '2026-11-13T17:00', category: 'green', where: 'Room 2', who: team },
  { id: 'onboarding', title: 'Onboarding: Mei-ling', start: '2026-11-16T10:00', end: '2026-11-16T12:00', category: 'violet', where: 'Room 1', who: ['Mei-ling Wang', 'Yi-ching Lin'] },
  { id: 'roadmap', title: 'Roadmap review', start: '2026-11-18T14:00', end: '2026-11-18T15:30', category: 'teal', where: 'Room 2', who: team },
  { id: 'freeze', title: 'Code freeze', start: '2026-11-26', end: '2026-12-03', allDay: true, category: 'orange', where: 'Everywhere', who: team },
  { id: 'launch', title: 'Atlas 2.0 ships', start: '2026-12-03', end: '2026-12-04', allDay: true, category: 'orange', where: 'Everywhere', who: team },
  { id: 'constitution', title: 'Constitution Day', start: '2026-12-25', end: '2026-12-26', allDay: true, category: 'gray', where: 'Taiwan', who: [] },
]
