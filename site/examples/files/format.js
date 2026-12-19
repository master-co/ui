/**
 * How a file is read: its size, when it changed, what kind it is, and its name in two parts.
 * Every figure is formatted by the browser, in the page's own language.
 */

const locale = 'en-GB'

const units = [['gigabyte', 1e9], ['megabyte', 1e6], ['kilobyte', 1e3], ['byte', 1]]
const sizes = new Map(units.map(([unit]) => [unit, new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: unit === 'byte' ? 'long' : 'short', maximumFractionDigits: 1 })]))

/** A size in the largest unit that keeps a figure of one or more: 2.4 MB, 96.2 kB, 12 bytes. */
export function size(bytes) {
  const [unit, each] = units.find(([, each]) => bytes >= each) ?? units.at(-1)
  return sizes.get(unit).format(bytes / each)
}

const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
const day = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const moment = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC', timeZoneName: 'short' })
const steps = [['minute', 60], ['hour', 3600], ['day', 86400]]

/** The whole moment, for a title and for a reader who wants more than "3 days ago". */
export const stamp = (iso) => moment.format(new Date(iso))

/** A moment as a reader says it: "3 hours ago" within a day, "yesterday", "5 days ago", then the date itself. */
export function ago(iso, now) {
  const seconds = (new Date(iso) - now) / 1000
  if (-seconds < 60) return 'just now'
  if (-seconds >= 14 * 86400) return day.format(new Date(iso))
  const [unit, each] = steps.findLast(([, each]) => -seconds >= each)
  return relative.format(Math.round(seconds / each), unit)
}

const kinds = {
  image: { label: 'Image', icon: 'image', extensions: ['webp', 'jpg', 'jpeg', 'png', 'avif', 'gif'] },
  vector: { label: 'Vector image', icon: 'image', extensions: ['svg'] },
  pdf: { label: 'PDF document', icon: 'pdf', extensions: ['pdf'] },
  video: { label: 'Video', icon: 'video', extensions: ['mp4', 'mov', 'webm'] },
  sheet: { label: 'Spreadsheet', icon: 'sheet', extensions: ['xlsx', 'csv', 'numbers'] },
  text: { label: 'Document', icon: 'text', extensions: ['docx', 'md', 'txt', 'pages'] },
  archive: { label: 'Archive', icon: 'archive', extensions: ['zip', 'tar', 'gz'] },
}

/** The extension of a name, without its dot and in lower case; empty for a name that has none. */
export const extension = (name) => /\.([a-z0-9]{1,8})$/i.exec(name)?.[1].toLowerCase() ?? ''

/** What kind of thing an item is: the word a reader is told and the icon that stands for it. */
export function kind(item) {
  if (item.folder) return { id: 'folder', label: 'Folder', icon: 'folder' }
  const found = Object.entries(kinds).find(([, each]) => each.extensions.includes(extension(item.name)))
  return found ? { id: found[0], label: found[1].label, icon: found[1].icon } : { id: 'file', label: 'File', icon: 'file' }
}

/**
 * A name in two parts, for a line that is cut in its middle: the stem gives way and the tail stays. The tail
 * is the extension and the few letters before it, where two exports of the same document differ. Nothing is
 * taken out of the name: the two parts are written one after the other and are read as one.
 */
export function parts(name, folder = false) {
  const dot = folder ? -1 : name.lastIndexOf('.')
  if (dot < 1) return [name, '']
  const keep = Math.min(4, Math.max(0, dot - 12))
  return [name.slice(0, dot - keep), name.slice(dot - keep)]
}

const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' })

/** Folders first, then by the column asked for; names settle what the column leaves equal. */
export function order(items, by, descending) {
  const sign = descending ? -1 : 1
  const compare = {
    name: (a, b) => collator.compare(a.name, b.name),
    modified: (a, b) => a.modified.localeCompare(b.modified),
    size: (a, b) => (a.size ?? 0) - (b.size ?? 0),
  }[by]
  return [...items].sort((a, b) => (b.folder ? 1 : 0) - (a.folder ? 1 : 0) || sign * compare(a, b) || collator.compare(a.name, b.name))
}
