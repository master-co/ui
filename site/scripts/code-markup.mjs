import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

/**
 * Master CSS's Shiki transformer marks every class it reads in a code block for an editor to inspect: the token's
 * semantic type and modifiers, its highlight role and the attribute that hosts it, each as a class and again as a
 * `data-*` attribute. A page reads none of them. Only `mcss-host-active-on-hover` is styled (the code panel keeps a
 * class attribute in its string color until the pointer is over it), and the colors are inline `style`s. Around
 * every class name that is some 200 bytes, and a tray's Code view holds its markup once for each framework, so on
 * the table page the marks were a fifth of the HTML.
 *
 * This runs on the built site, after every page is written, and removes the marks no page reads from the code
 * blocks; the tokens, their colors, the hover class and the text are left as they are. A token left with nothing but
 * the color of the span around it, and only text inside, adds nothing that inheriting would not, so its text takes
 * its place: the hover rule sets every descendant to `inherit` until the pointer is over it, and over it the token
 * would paint the color it inherits. A token of spaces alone paints nothing, so its spaces take its place too: the
 * highlighter writes one between most of a stylesheet's tokens, and they were a tenth of the chart's page.
 */

const codeBlock = /(<pre class="shiki\b[^"]*"[^>]*>)([\s\S]*?)(<\/pre>)/g
const spanTag = /<span\b([^>]*)>/g
/** Attributes nothing reads. Shiki and the transformer write values without quotes or `>` inside. */
const unreadAttribute = /\s(?:data-semantic-token-type|data-semantic-token-modifiers|data-highlight-role|data-master-css-host-role)(?:="[^"]*")?(?=[\s>]|$)/g
const classAttribute = /\sclass="([^"]*)"/
/** A token that holds nothing but spaces. A line of spaces alone has other classes and stays a line. */
const blankToken = /<span class="h[a-z]">([ \t]+)<\/span>/g
/** The one Master CSS class the code panel styles. */
const styledClass = 'mcss-host-active-on-hover'
/**
 * A span with an inline color whose children are text or spans of text alone. One character a step, so a span that
 * holds more than that fails without trying every way to divide its text.
 */
const coloredParent = /(<span(?: class="[^"]*")? style="([^"]*)">)((?:[^<]|<span[^>]*>[^<]*<\/span>)*)(<\/span>)/g
const coloredLeaf = /<span style="([^"]*)">([^<]*)<\/span>/g

function compactSpan(attributes) {
  let compacted = attributes.replace(unreadAttribute, '')
  const classes = compacted.match(classAttribute)
  if (classes) {
    const kept = classes[1].split(/\s+/).filter(name => name && (!name.startsWith('mcss-') || name === styledClass))
    compacted = compacted.replace(classAttribute, kept.length ? ` class="${kept.join(' ')}"` : '')
  }
  return compacted
}

/** Removes the unread highlight marks from every code block of a page. */
export function compactCodeMarkup(html) {
  return html.replace(codeBlock, (block, open, body, close) => {
    const compacted = body.replace(spanTag, (tag, attributes) => `<span${compactSpan(attributes)}>`).replace(blankToken, '$1')
    const unwrapped = compacted.replace(coloredParent, (span, start, color, children, end) =>
      start + children.replace(coloredLeaf, (leaf, own, text) => own === color ? text : leaf) + end)
    return open + unwrapped + close
  })
}

/** Compacts the code blocks of every built page in place. */
export async function compactCodeMarkupIn(directory) {
  for (const file of await readdir(directory, { recursive: true })) {
    if (!file.endsWith('.html')) continue
    const path = join(directory, file)
    const html = await readFile(path, 'utf8')
    if (!html.includes('<pre class="shiki')) continue
    const compacted = compactCodeMarkup(html)
    if (compacted !== html) await writeFile(path, compacted)
  }
}
