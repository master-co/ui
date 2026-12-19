/**
 * The drive of a small product team, seeded: folders a few levels deep, pictures, documents, a recording and
 * sheets. An application reads the same shape from its server, one folder at a time.
 */

/** The moment the example calls now, so "3 days ago" reads the same on any day it is opened. */
export const now = new Date('2026-11-12T10:24:00Z')

/** The storage of the plan, in bytes. */
export const storage = { used: 6.2e9, total: 15e9 }

export const people = {
  yiching: { name: 'Yi-ching Lin', initials: 'YL', photo: '/demo/people/yiching-lin.webp' },
  pohan: { name: 'Po-han Chen', initials: 'PC', photo: '/demo/people/pohan-chen.webp' },
  misaki: { name: 'Misaki Sato', initials: 'MS', photo: '/demo/people/misaki-sato.webp' },
  kenta: { name: 'Kenta Nakamura', initials: 'KN', photo: '/demo/people/kenta-nakamura.webp' },
  seoyeon: { name: 'Seo-yeon Kim', initials: 'SK', photo: '/demo/people/seoyeon-kim.webp' },
  jihoon: { name: 'Ji-hoon Park', initials: 'JP', photo: '/demo/people/jihoon-park.webp' },
  meiling: { name: 'Mei-ling Wang', initials: 'MW', photo: '/demo/people/meiling-wang.webp' },
  haruto: { name: 'Haruto Takahashi', initials: 'HT', photo: '/demo/people/haruto-takahashi.webp' },
}

/** The person signed in. */
export const me = 'yiching'

/** The folder the drive starts from; its name is the first step of every path. */
export const root = 'drive'

const folder = (id, name, parent, modified, more = {}) => ({ id, name, parent, folder: true, modified, owner: me, shared: [], ...more })
const file = (id, name, parent, size, modified, more = {}) => ({ id, name, parent, size, modified, owner: me, shared: [], ...more })
/** A picture names the scene it shows: the thumbnail and the large view are two crops of the same file. */
const picture = (id, name, parent, size, modified, scene, alt, more = {}) => file(id, name, parent, size, modified, { scene, alt, ...more })

/** A fresh copy of the drive, so an example that is mounted again starts from the same files. */
export function seed() {
  return [
    folder(root, 'Atlas Drive', null, '2026-11-12T08:02:00Z'),

    folder('brand', 'Brand', root, '2026-11-10T03:15:00Z', { shared: ['misaki', 'seoyeon'] }),
    folder('logos', 'Logos', 'brand', '2026-09-02T09:00:00Z'),
    folder('photography', 'Photography', 'brand', '2026-11-10T03:15:00Z', { shared: ['misaki'] }),
    folder('autumn', '2026 autumn shoot', 'photography', '2026-10-21T06:40:00Z', { shared: ['misaki'] }),
    folder('launch', 'Launch 2.0', root, '2026-11-12T08:02:00Z', { shared: ['pohan', 'misaki', 'kenta', 'seoyeon'], starred: true }),
    folder('press', 'Press kit', 'launch', '2026-11-11T02:30:00Z', { shared: ['pohan', 'seoyeon'] }),
    folder('recordings', 'Recordings', 'launch', '2026-11-06T11:20:00Z'),
    folder('finance', 'Finance', root, '2026-11-03T01:10:00Z', { shared: ['meiling'] }),
    folder('invoices', 'Invoices', 'finance', '2026-11-03T01:10:00Z', { shared: ['meiling'] }),
    folder('invoices-2026', '2026', 'invoices', '2026-11-03T01:10:00Z', { shared: ['meiling'] }),
    folder('research', 'Research', root, '2026-10-28T07:45:00Z', { shared: ['jihoon'] }),
    folder('interviews', 'Customer interviews', 'research', '2026-10-28T07:45:00Z', { shared: ['jihoon'] }),
    folder('partners', 'Partner handoff', root, '2026-11-08T05:12:00Z', { owner: 'kenta', shared: ['yiching', 'haruto', 'pohan'] }),
    folder('archive', 'Archive 2025', root, '2026-01-06T02:00:00Z'),

    // Launch 2.0: the folder the example opens in, with one of everything.
    file('launch-plan', 'launch-plan-2.0.pdf', 'launch', 2_412_000, '2026-11-12T08:02:00Z', { shared: ['pohan', 'misaki', 'kenta'], starred: true }),
    file('announcement', 'Atlas 2.0 launch announcement, final draft approved by legal and brand (v7).docx', 'launch', 184_300, '2026-11-11T09:48:00Z', { owner: 'seoyeon', shared: ['yiching', 'pohan'] }),
    file('pricing', 'pricing-model-q4.xlsx', 'launch', 96_200, '2026-11-09T04:21:00Z', { owner: 'meiling', shared: ['yiching'] }),
    file('walkthrough', 'atlas-2.0-walkthrough.mp4', 'launch', 148_600_000, '2026-11-06T11:20:00Z', { shared: ['pohan', 'misaki', 'kenta', 'seoyeon', 'jihoon'] }),
    picture('hero-desk', 'hero-desk-by-the-window.webp', 'launch', 1_284_000, '2026-11-05T06:02:00Z', 'interior-desk-window', 'A wooden desk with a pleated lamp and a screen, against a pale pink wall', { shared: ['misaki'] }),
    picture('hero-chair', 'hero-reading-chair.webp', 'launch', 1_611_000, '2026-11-05T06:02:00Z', 'interior-linen-armchair', 'A wooden armchair with a leaf-print cushion beside a curtained window', { shared: ['misaki'] }),
    file('checklist', 'launch-checklist.csv', 'launch', 8_420, '2026-10-30T02:14:00Z', { shared: ['pohan'] }),
    file('press-zip', 'press-kit-2026-11.zip', 'launch', 41_800_000, '2026-10-29T10:05:00Z'),
    file('talk-track', 'keynote-talk-track.md', 'launch', 12_900, '2026-10-12T03:33:00Z', { owner: 'pohan', shared: ['yiching'] }),

    file('press-release', 'press-release-en.pdf', 'press', 318_000, '2026-11-11T02:30:00Z', { shared: ['seoyeon'] }),
    file('fact-sheet', 'fact-sheet.pdf', 'press', 204_000, '2026-11-10T08:12:00Z', { shared: ['seoyeon'] }),
    picture('press-wall', 'office-sunlit-wall.webp', 'press', 902_000, '2026-11-08T05:00:00Z', 'interior-sunlit-wall', 'Bars of sunlight falling across a white painted wall'),

    file('rehearsal', 'keynote-rehearsal-2026-11-06.mp4', 'recordings', 912_400_000, '2026-11-06T11:20:00Z'),
    file('all-hands', 'all-hands-2026-10.mp4', 'recordings', 640_100_000, '2026-10-16T09:00:00Z', { owner: 'pohan', shared: ['yiching'] }),

    file('guidelines', 'brand-guidelines-2026.pdf', 'brand', 8_930_000, '2026-11-10T03:15:00Z', { owner: 'misaki', shared: ['yiching', 'seoyeon'], starred: true }),
    file('palette', 'color-palette.xlsx', 'brand', 21_400, '2026-08-19T07:10:00Z', { owner: 'misaki', shared: ['yiching'] }),

    file('logo-svg', 'atlas-mark.svg', 'logos', 3_120, '2026-09-02T09:00:00Z', { owner: 'misaki', shared: ['yiching'] }),
    file('logo-zip', 'atlas-logos-all-formats.zip', 'logos', 5_640_000, '2026-09-02T09:00:00Z', { owner: 'misaki', shared: ['yiching'] }),

    picture('photo-chair', 'reading-chair-east-window.webp', 'photography', 1_611_000, '2026-10-21T06:40:00Z', 'interior-linen-armchair', 'A wooden armchair with a leaf-print cushion beside a curtained window', { owner: 'misaki', shared: ['yiching'] }),
    picture('photo-desk', 'desk-late-morning.webp', 'photography', 1_284_000, '2026-10-21T06:40:00Z', 'interior-desk-window', 'A wooden desk with a pleated lamp and a screen, against a pale pink wall', { owner: 'misaki', shared: ['yiching'] }),
    picture('photo-wall', 'light-through-the-blinds.webp', 'photography', 902_000, '2026-10-21T06:38:00Z', 'interior-sunlit-wall', 'Bars of sunlight falling across a white painted wall', { owner: 'misaki', shared: ['yiching'], starred: true }),
    picture('photo-rings', 'ceramic-rings-first-firing.webp', 'photography', 1_098_000, '2026-10-20T04:12:00Z', 'still-ceramic-linen', 'Unglazed ceramic rings and a sprig of dried flowers on a linen cloth', { owner: 'misaki', shared: ['yiching'] }),
    picture('photo-carafe', 'carafe-and-two-cups.webp', 'photography', 1_340_000, '2026-10-20T04:10:00Z', 'still-stoneware-bottle', 'A speckled white stoneware carafe and two cups against a dark wall', { owner: 'misaki', shared: ['yiching'] }),
    picture('photo-kitchen', 'kitchen-table-laid-for-one.webp', 'photography', 1_772_000, '2026-10-19T08:55:00Z', 'kitchen-oak-table', 'A round oak table in a kitchen, laid with a small white bottle, a bowl and a black plate', { owner: 'misaki', shared: ['yiching'] }),
    file('shot-list', 'shot-list.xlsx', 'photography', 18_700, '2026-10-14T02:20:00Z', { owner: 'misaki', shared: ['yiching'] }),

    picture('autumn-bowls', 'bowls-on-oak.webp', 'autumn', 1_420_000, '2026-10-21T06:40:00Z', 'dining-bowls-oak', 'Ceramic bowls and plates set out on an oak table', { owner: 'misaki', shared: ['yiching'] }),

    file('budget', 'launch-budget-2026.xlsx', 'finance', 64_800, '2026-11-03T01:10:00Z', { owner: 'meiling', shared: ['yiching'] }),
    file('forecast', 'forecast-2027.xlsx', 'finance', 71_200, '2026-10-27T05:42:00Z', { owner: 'meiling', shared: ['yiching'] }),
    file('invoice-1042', 'invoice-1042-studio-north.pdf', 'invoices-2026', 88_100, '2026-11-03T01:10:00Z', { owner: 'meiling', shared: ['yiching'] }),
    file('invoice-1038', 'invoice-1038-printworks.pdf', 'invoices-2026', 92_400, '2026-10-17T03:05:00Z', { owner: 'meiling', shared: ['yiching'] }),

    file('synthesis', 'interview-synthesis-october.pdf', 'research', 1_204_000, '2026-10-28T07:45:00Z', { owner: 'jihoon', shared: ['yiching', 'pohan'] }),
    file('interview-07', 'interview-07-notes.md', 'interviews', 9_800, '2026-10-24T06:18:00Z', { owner: 'jihoon', shared: ['yiching'] }),
    file('interview-06', 'interview-06-notes.md', 'interviews', 11_200, '2026-10-22T06:02:00Z', { owner: 'jihoon', shared: ['yiching'] }),

    file('handoff', 'handoff-checklist.pdf', 'partners', 402_000, '2026-11-08T05:12:00Z', { owner: 'kenta', shared: ['yiching', 'haruto', 'pohan'] }),
    file('contract', 'reseller-agreement-signed.pdf', 'partners', 1_930_000, '2026-10-02T04:44:00Z', { owner: 'haruto', shared: ['yiching', 'kenta'] }),

    // What was deleted keeps the folder it came from, so Restore knows where it goes.
    file('old-plan', 'launch-plan-1.9-superseded.pdf', 'launch', 2_106_000, '2026-09-30T02:00:00Z', { trashed: '2026-11-09T03:20:00Z' }),
    file('old-export', 'export-2026-08.zip', root, 318_400_000, '2026-08-31T10:00:00Z', { trashed: '2026-11-02T08:45:00Z' }),
  ]
}

/** What is known of a file beyond its row: who did what to it, newest first. */
export const activity = {
  'launch-plan': [
    { who: 'yiching', what: 'edited the plan', when: '2026-11-12T08:02:00Z' },
    { who: 'kenta', what: 'commented on page 4', when: '2026-11-11T07:30:00Z' },
    { who: 'yiching', what: 'shared it with Kenta Nakamura', when: '2026-11-10T02:10:00Z' },
  ],
}
