import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parse } from 'parse5'

/**
 * A preview's Code view holds its markup in HTML, React, Svelte and Vue (`MarkupSource.astro`), or every file of a
 * working example, one tab to a file (`PagePreview.astro`), all highlighted, and highlighted code is some eight times
 * the size of its text. On a page of large previews the Code views came to most of the page and carried it past the
 * 2 MB a page may weigh, though a tray opens on its preview and most readers never open its code.
 *
 * This runs on the built site, after every page is written, and changes how that code is delivered, not what it says.
 * The code stays in the page as its text, so search, copying and a reader without JavaScript still have every
 * source; its highlighted lines become a file named by their content, and a small script puts them in place when a
 * tray shows them, fetching ahead when a pointer or focus reaches the tray's controls. A component's HTML edition,
 * which its Code view opens on, and a preview's only source are a few lines and keep their highlighting in the page.
 * The files are text, not pages (`.txt`), so nothing takes them for a page of the site. Names come from content
 * alone, so every language edition of a page shares the files and a build in another directory writes the same bytes.
 */

const previewCode = 'preview-code'

const lineStart = /<span class="line\b[^"]*"[^>]*>/y
const plainLine = '<span class="line code-line ui-code-line">'

const sha256 = value => createHash('sha256').update(value).digest('hex')

/**
 * The highlighted lines as text. The copy button reads every `.line` and joins them with line breaks, trimming each
 * line's end; the code panel lays out a `.code-line` as a block in a `pre`. So lines that carry nothing but their text
 * become one such element holding them all, line breaks between, and copy the same; a line marked otherwise (an added
 * or a focused line) keeps an element of its own. The text keeps the highlighter's escaping.
 */
export function plainLines(code) {
  const lines = []
  let index = 0
  while (index < code.length) {
    // Shiki may join its lines with a line break; the lines are joined again below.
    if (code[index] === '\n') {
      index++
      continue
    }
    lineStart.lastIndex = index
    const start = lineStart.exec(code)
    if (!start) throw new Error(`Highlighted code holds something other than lines at ${index}: ${code.slice(index, index + 80)}`)
    let depth = 1
    let cursor = lineStart.lastIndex
    const tag = /<(\/?)span\b[^>]*>/g
    tag.lastIndex = cursor
    for (let match; depth && (match = tag.exec(code));) {
      depth += match[1] ? -1 : 1
      cursor = tag.lastIndex
    }
    if (depth) throw new Error('A highlighted line is not closed')
    const inner = code.slice(lineStart.lastIndex, cursor - '</span>'.length)
    lines.push({ tag: start[0], text: inner.replace(/<[^>]*>/g, '').replaceAll('&#x3C;', '&lt;') })
    index = cursor
  }
  if (lines.every(line => line.tag === plainLine)) return plainLine + lines.map(line => line.text.replace(/[\t ]+$/u, '')).join('\n') + '</span>'
  return lines.map(line => line.tag + line.text + '</span>').join('')
}

/**
 * Puts highlighted code in place once it is shown: a tray in its Code view, on that language or that file, which is
 * when its `pre` has a box (the `code` in it has none of its own). It looks after a tray's own controls have acted, so the select's script has restored a reader's language first, and leaves
 * the text where a file fails to load.
 */
export const loader = `<script>(()=>{const cache=new Map,get=src=>{let p=cache.get(src);if(!p){p=fetch(src).then(r=>r.ok?r.text():Promise.reject(r.status));p.catch(()=>cache.delete(src));cache.set(src,p)}return p},load=code=>{const src=code.dataset.codeSrc;get(src).then(html=>{if(code.dataset.codeSrc===src){code.innerHTML=html;delete code.dataset.codeSrc}},()=>{})},show=()=>{for(const code of document.querySelectorAll('code[data-code-src]'))if(code.parentElement.getClientRects().length)load(code)},soon=event=>{if(event.target.closest?.('.ui-tray'))setTimeout(show)},ahead=event=>{const tray=event.target.closest?.('.ui-tray-tools')?.closest('.ui-tray');if(!tray)return;const language=tray.querySelector('select[data-code-languages]')?.value;for(const code of tray.querySelectorAll('code[data-code-src]')){const panel=code.closest('[role="tabpanel"]'),edition=code.closest('[data-code-language]');if(panel?!panel.hidden:edition?.dataset.codeLanguage===language)get(code.dataset.codeSrc).catch(()=>{})}};for(const type of['change','click','keydown'])document.addEventListener(type,soon);document.addEventListener('pointerover',ahead);document.addEventListener('focusin',ahead);if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',show);else show()})()</script>`

const attribute = (node, name) => node.attrs?.find(item => item.name === name)?.value

/** The `code` of a highlighted block: the first `code` in a `pre` under the node. */
function codeIn(node) {
  for (const child of node.childNodes ?? []) {
    if (child.tagName === 'code' && node.tagName === 'pre') return child
    const found = codeIn(child)
    if (found) return found
  }
}

/**
 * The code elements to deliver as text, in a tray's Code view. A component's tray keeps its HTML edition, or its
 * only source, highlighted in the page: it is a few lines and the first thing its Code view shows. A layout's, a
 * block's or a page's tray (`data-page-preview`) holds a whole page of markup, so every source in it is delivered,
 * HTML too, as is each file of a working example.
 */
export function deliveredCode(html) {
  const found = []
  const walk = (node, tray) => {
    if (node.tagName) {
      if (node.tagName === 'figure' && /(?:^|\s)ui-tray(?:\s|$)/.test(attribute(node, 'class') ?? '')) tray = { page: attribute(node, 'data-page-preview') !== undefined, source: false }
      if (tray && attribute(node, 'data-demo-panel') === 'source') tray = { ...tray, source: true }
      if (tray?.source) {
        if (node.tagName === 'code' && tray.page) {
          found.push(node)
          return
        }
        const language = attribute(node, 'data-code-language')
        const edition = node.tagName === 'div' && language !== undefined && language !== 'html'
        const file = node.tagName === 'div' && attribute(node, 'role') === 'tabpanel' && attribute(node, 'data-code-tabs-panel-name') !== undefined
        if (edition || file) {
          const code = codeIn(node)
          if (code) found.push(code)
          return
        }
      }
    }
    for (const child of node.childNodes ?? []) walk(child, tray)
  }
  walk(parse(html, { sourceCodeLocationInfo: true }), undefined)
  // Only a highlighted block's `code`, the one in a `pre`, is delivered.
  return found.filter(code => code.parentNode?.tagName === 'pre')
}

/** Rewrites one page: the code to deliver as text, the highlighted lines it had, and the loader once. */
export function deliverCode(html) {
  const files = new Map()
  const codes = deliveredCode(html)
  if (!codes.length) return { html, files }
  let rewritten = html
  for (const code of codes.toReversed()) {
    const { startTag, endTag } = code.sourceCodeLocation
    if (!endTag) throw new Error('A highlighted code element is not closed')
    const open = html.slice(startTag.startOffset, startTag.endOffset)
    // A page this pass has already rewritten keeps what it was given.
    if (open.startsWith('<code data-code-src=')) continue
    if (open !== '<code>') throw new Error(`A highlighted code element has attributes of its own: ${open}`)
    const highlighted = html.slice(startTag.endOffset, endTag.startOffset)
    const name = sha256(highlighted).slice(0, 32)
    files.set(name, highlighted)
    rewritten = rewritten.slice(0, startTag.startOffset) + `<code data-code-src="/${previewCode}/${name}.txt">` + plainLines(highlighted) + rewritten.slice(endTag.startOffset)
  }
  if (rewritten === html) return { html, files }
  if (!rewritten.includes('</body>')) throw new Error('A page with code to deliver has no body to hold its loader')
  return { html: rewritten.includes(loader) ? rewritten : rewritten.replace('</body>', `${loader}</body>`), files }
}

/** Rewrites every built page in place and writes the highlighted code they now load. */
export async function deliverCodeIn(directory) {
  const pages = (await readdir(directory, { recursive: true })).filter(file => file.endsWith('.html')).sort()
  const files = new Map()
  for (const page of pages) {
    const path = join(directory, page)
    const html = await readFile(path, 'utf8')
    if (!html.includes('data-demo-panel="source"')) continue
    const result = deliverCode(html)
    if (result.html === html) continue
    for (const [name, code] of result.files) files.set(name, code)
    await writeFile(path, result.html)
  }
  if (!files.size) return
  const codeDirectory = join(directory, previewCode)
  await mkdir(codeDirectory, { recursive: true })
  for (const [name, code] of [...files].sort(([a], [b]) => a.localeCompare(b))) await writeFile(join(codeDirectory, `${name}.txt`), code)
}
