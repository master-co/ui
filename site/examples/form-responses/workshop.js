/**
 * The answers to the form of the example, a day at a workshop. It was published on 18 December. On 25 December, after
 * 14 people had answered, it was published again with two changes: a question was added, and the last question, a scale
 * from 1 to 5 until then, became a choice of three. A server sends all of this; the newest answer comes first.
 */
const person = (id, name, at, answers) => ({ id, name, at, answers })

export const workshop = {
  title: 'A day at the workshop',
  since: '2026-12-18',
  questions: [
    { id: 'make', kind: 'one', label: 'What would you like to make?', options: [{ id: 'cup', label: 'A cup' }, { id: 'bowl', label: 'A bowl' }, { id: 'plate', label: 'A plate' }] },
    { id: 'serve', kind: 'text', label: 'What will you serve in it?', since: '2026-12-25', when: { question: 'make', option: 'bowl' } },
    {
      id: 'clay',
      kind: 'one',
      label: 'Have you worked with clay before?',
      options: [{ id: 'never', label: 'Never' }, { id: 'some', label: 'Once or twice' }, { id: 'often', label: 'Often' }],
      since: '2026-12-25',
      /** What the question was until then. Answers given before that day belong to it. */
      before: { kind: 'scale', low: 'Never', high: 'Often' },
    },
  ],
  people: [
    person('ren-ito', 'Ren Ito', '2027-01-04T09:12', { make: 'bowl', serve: 'Ramen. My old bowl broke in the move, so a little deeper than usual, if that is possible.', clay: 'never' }),
    person('sofia-lindqvist', 'Sofia Lindqvist', '2027-01-03T20:41', { make: 'cup', clay: 'some' }),
    person('anchi-kuo', 'An-chi Kuo', '2027-01-03T11:05', { make: 'bowl', serve: 'Beef noodle soup, the way my grandmother makes it: a wide rim and a lot of broth.', clay: 'often' }),
    person('daniel-okoro', 'Daniel Okoro', '2027-01-02T16:30', { make: 'bowl', serve: 'Salad for four people. I would like it wide and flat.', clay: 'never' }),
    person('hana-mori', 'Hana Mori', '2027-01-01T13:22', { make: 'cup', clay: 'never' }),
    person('tzeyu-chang', 'Tze-yu Chang', '2026-12-31T22:08', { make: 'bowl', serve: 'Nothing. It will hold my keys by the door.', clay: 'some' }),
    person('marta-nowak', 'Marta Nowak', '2026-12-30T08:47', { make: 'bowl', serve: 'Porridge in the morning and soup at night. Can it go in the dishwasher?', clay: 'never' }),
    person('weiting-hsu', 'Wei-ting Hsu', '2026-12-29T19:15', { make: 'plate' }),
    person('junho-seo', 'Jun-ho Seo', '2026-12-28T12:54', { make: 'bowl', clay: 'never' }),
    person('clara-weiss', 'Clara Weiss', '2026-12-27T10:36', { make: 'cup', clay: 'some' }),
    person('peishan-liao', 'Pei-shan Liao', '2026-12-26T21:19', { make: 'bowl', serve: 'Rice, every day. Small enough to hold in one hand.', clay: 'often' }),
    person('tom-avery', 'Tom Avery', '2026-12-25T18:03', { make: 'cup' }),
    person('yuchen-tsai', 'Yu-chen Tsai', '2026-12-24T09:50', { make: 'cup', clay: 1 }),
    person('emma-clarke', 'Emma Clarke', '2026-12-23T17:28', { make: 'bowl', clay: 2 }),
    person('kaito-abe', 'Kaito Abe', '2026-12-23T08:11', { make: 'bowl', clay: 1 }),
    person('shufen-huang', 'Shu-fen Huang', '2026-12-22T20:33', { make: 'plate', clay: 5 }),
    person('lucas-moreau', 'Lucas Moreau', '2026-12-22T14:02', { make: 'cup' }),
    person('minji-han', 'Min-ji Han', '2026-12-21T21:45', { make: 'cup', clay: 1 }),
    person('hsinyi-chou', 'Hsin-yi Chou', '2026-12-21T12:17', { make: 'bowl', clay: 3 }),
    person('noah-becker', 'Noah Becker', '2026-12-20T19:58', { make: 'cup', clay: 2 }),
    person('aiko-tanabe', 'Aiko Tanabe', '2026-12-20T10:24', { make: 'plate', clay: 4 }),
    person('chiahao-wu', 'Chia-hao Wu', '2026-12-19T22:40', { make: 'bowl', clay: 1 }),
    person('olga-petrova', 'Olga Petrova', '2026-12-19T15:09', { make: 'cup' }),
    person('jiawen-yeh', 'Jia-wen Yeh', '2026-12-19T09:31', { make: 'cup', clay: 2 }),
    person('samuel-reyes', 'Samuel Reyes', '2026-12-18T20:56', { make: 'bowl', clay: 3 }),
    person('lihua-tseng', 'Li-hua Tseng', '2026-12-18T17:42', { make: 'plate' }),
  ],
  /** Forms that were begun and not sent: where each one stopped, and never what was typed. */
  unfinished: [{ at: '2027-01-03', stopped: 'serve' }],
  /** When the reader last looked. What came later is new. */
  looked: '2027-01-02T18:00',
  /** The answers the reader has marked. */
  marked: ['anchi-kuo', 'marta-nowak'],
}
