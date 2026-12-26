/**
 * What several records have in common, and what a change would do to them, apart from any page.
 *
 * A change holds only what somebody chose: `{ owner: 'yiching', tags: { Beta: true, Asia: false } }`. A field that is
 * not in it stays as it is in every record. An empty string clears a field, which is a choice like any other. Tags are
 * put on or taken off one by one, so the ones nobody touched stay on the records that have them.
 */

/** What the records have in a field now: `[{ value, count }]`, the most common first and the empty one last. */
export function values(records, key) {
  const counts = new Map()
  for (const record of records) counts.set(record[key], (counts.get(record[key]) ?? 0) + 1)
  return [...counts]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => (a.value === '' || a.value === false) - (b.value === '' || b.value === false) || b.count - a.count)
}

/** Every tag that one of the records has, with how many have it. */
export function tags(records) {
  const counts = new Map()
  for (const tag of records.flatMap((record) => record.tags)) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  return counts
}

/** The record as it is after a change. */
export function changed(record, { tags: marks = {}, ...fields }) {
  const kept = record.tags.filter((tag) => marks[tag] !== false)
  const added = Object.keys(marks).filter((tag) => marks[tag] && !kept.includes(tag))
  return { ...record, ...fields, tags: [...kept, ...added] }
}

const differs = (a, b, key) => key === 'tags' ? a.tags.length !== b.tags.length || a.tags.some((tag) => !b.tags.includes(tag)) : a[key] !== b[key]

const FIELDS = ['owner', 'region', 'language', 'notes', 'tags']

/** How many records a change makes different: in all, and field by field. Choosing what a record has already counts for nothing. */
export function effect(records, change) {
  const pairs = records.map((record) => [record, changed(record, change)])
  const fields = FIELDS
    .map((key) => ({ key, count: pairs.filter(([before, after]) => differs(before, after, key)).length }))
    .filter(({ count }) => count)
  return { fields, records: pairs.filter(([before, after]) => fields.some(({ key }) => differs(before, after, key))).map(([before]) => before) }
}
