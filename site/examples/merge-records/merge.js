/** Fields that hold one value, where one of the two has to be chosen, and fields that hold several, where both can stay. */
export const ONE = ['name', 'phone', 'owner', 'office']
export const SEVERAL = ['emails', 'tags']

/**
 * The record that two become. `keep` names, for each field of one value, the record it is taken from, and for the others
 * the values that stay. `keep.path` is the record that goes on: its address stays, and what hangs on the other moves to it.
 */
export function merged(records, keep) {
  const [stays, goes] = keep.path === 0 ? records : [...records].reverse()
  return {
    path: stays.path,
    ...Object.fromEntries(ONE.map((key) => [key, records[keep[key]][key]])),
    ...Object.fromEntries(SEVERAL.map((key) => [key, records.flatMap((record) => record[key]).filter((value) => keep[key].includes(value))])),
    moves: goes.brings,
    from: goes,
  }
}

const list = new Intl.ListFormat('en-GB')

/** `{ quotation: 1, note: 2 }` as "1 quotation and 2 notes". */
export const counted = (things) => list.format(Object.entries(things).map(([name, count]) => `${count} ${name}${count === 1 ? '' : 's'}`))
