import { languageOf } from '@master/internal-site/common/locales.js'

/**
 * The description a search result shows for a component, a chart, a block or a page.
 *
 * An article's own description is the line under its title, and it is often a short one: "A small native well that
 * fills with ink when checked." says what the reader sees, not what they searched for. Where there is room, the
 * description takes whole sentences from the page's Markdown edition, which every language has and has had reviewed:
 * a component adds when to use it, from its contract, and any other page is described by its opening paragraph, which
 * names its subject. Nothing is written here and no sentence is cut.
 */

/** Columns a result gives a description before it is cut; a Han, kana or Hangul character takes two. */
const room = 160
/** The room for the first sentence taken from the page: one cut at its end says more than the short line alone. */
const roomForFirst = 200
/** A description at least this wide already fills its lines. */
const enough = 110

export const widthOf = text => [...text].reduce((width, char) => width + (/[\u1100-\u11ff\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\uff00-\uff60]/.test(char) ? 2 : 1), 0)

const plain = text => text
  .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/`([^`]*)`/g, '$1')
  .replace(/\*\*?([^*]+)\*\*?/g, '$1')
  .replace(/\s+/g, ' ')
  .trim()

/** The first paragraph after a document's title and description, and whether a label such as "Use it for" leads it. */
export function openingOf(markdown) {
  const blocks = markdown
    .replace(/^---\n[\s\S]*?\n---\n/, '')
    .replace(/^(`{3,}|~{3,})[\s\S]*?^\1.*$/gm, '')
    .split(/\n{2,}/).map(block => block.trim()).filter(Boolean)
  let labelled = false
  for (const block of blocks.slice(2)) {
    if (/^<a id="[^"]*"><\/a>$/.test(block)) continue
    if (/^\*\*[^*\n]+\*\*$/.test(block)) { labelled = true; continue }
    return /^(?:#|\||[-*] |\d+\. |<|>)/.test(block) ? undefined : { text: plain(block), labelled }
  }
}

/** `start` and as many of the whole sentences of `text` as there is room for. */
function fill(start, text, locale) {
  let filled = start, limit = roomForFirst
  for (const { segment } of new Intl.Segmenter(languageOf(locale), { granularity: 'sentence' }).segment(text)) {
    const sentence = segment.trim()
    const next = !filled ? sentence : filled + (/[。！？]$/.test(filled) ? '' : ' ') + sentence
    if (widthOf(next) > limit) break
    filled = next
    limit = room
  }
  return filled
}

export function describe(description, markdown, locale) {
  if (widthOf(description) >= enough) return description
  const opening = openingOf(markdown)
  if (!opening) return description
  if (opening.labelled) return fill(description, opening.text, locale)
  const text = fill('', opening.text, locale)
  return widthOf(text) > widthOf(description) ? text : description
}
