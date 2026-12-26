/**
 * The receipts of one trip, as an application hands them over. `picture` is what the photo shows: here it is drawn from
 * these words, in a product it is an image. `amount`, `currency` and `day` start as what was read from it, and
 * `checked` says that a person has agreed. A receipt without a picture was typed in.
 */
export const receipts = [
  {
    id: 'taxi', what: 'Taxi to the airport', kind: 'travel', people: 1, day: '2026-12-10', currency: 'TWD', amount: 1250, checked: true,
    picture: { place: 'Lantern Taxi', town: 'Taipei', date: '10 Dec 2026', time: '06:52', lines: [['Da’an to Taoyuan', '1,190'], ['Toll', '60']], total: ['TOTAL TWD', '1,250'], paid: 'Cash' },
  },
  {
    id: 'train', what: 'Airport train', kind: 'travel', people: 1, day: '2026-12-10', currency: 'KRW', amount: 11000, checked: true,
    picture: { place: 'Airport Line', town: 'Incheon', date: '10 Dec 2026', time: '14:06', lines: [['One way, 1 adult', '11,000']], total: ['TOTAL KRW', '11,000'], paid: 'Visa 4821' },
  },
  {
    id: 'dinner', what: 'Dinner with Seo-yeon and Ji-hoon', kind: 'meal', people: 3, day: '2026-12-10', currency: 'KRW', amount: 174000, checked: false,
    picture: { place: 'Maple Table', town: 'Seongsu-dong, Seoul', date: '10 Dec 2026', time: '20:14', lines: [['3 Set menu', '147,000'], ['3 Barley tea', '12,000'], ['1 Persimmon cake', '15,000'], ['Tax included', '15,818']], total: ['TOTAL KRW', '174,000'], paid: 'Visa 4821' },
  },
  {
    id: 'hotel', what: 'Hotel, one night', kind: 'hotel', people: 1, day: '2026-12-10', currency: 'USD', amount: 11200, checked: true,
    picture: { place: 'Naksan House', town: 'Booking 88214', date: '10 Dec 2026', time: '09:30', lines: [['1 night, room', '104.00'], ['Breakfast', '8.00']], total: ['TOTAL USD', '112.00'], paid: 'Visa 4821' },
  },
  {
    id: 'desk', what: 'Hotel, one night', kind: 'hotel', people: 1, day: '2026-12-11', currency: 'USD', amount: 11200, checked: false,
    picture: { place: 'Naksan House', town: 'Jongno-gu, Seoul', date: '11 Dec 2026', time: '08:12', lines: [['Room 304, 1 night', '104.00'], ['Breakfast', '8.00']], total: ['TOTAL USD', '112.00'], paid: 'Visa 4821' },
  },
  { id: 'bus', what: 'Airport bus', kind: 'travel', people: 1, day: '2026-12-11', currency: 'KRW', amount: 17000, checked: true, picture: null },
]

/** What one dollar was worth, by the day the rate was set. */
export const rates = {
  KRW: [['2026-12-01', 1455], ['2026-12-09', 1452], ['2026-12-10', 1450], ['2026-12-11', 1448], ['2026-12-14', 1449], ['2026-12-21', 1452]],
  TWD: [['2026-12-01', 32.1], ['2026-12-10', 32], ['2026-12-11', 31.9], ['2026-12-14', 32], ['2026-12-21', 32.1]],
  JPY: [['2026-12-01', 155], ['2026-12-10', 154], ['2026-12-21', 156]],
}
