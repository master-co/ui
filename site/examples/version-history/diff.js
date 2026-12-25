/**
 * Words, marks of punctuation and the breaks between paragraphs, each with the space after it. A mark stands by
 * itself, so “days.” and “day.” differ in a word and not in the full stop; an address or a number stays whole.
 */
const parts = /[\p{L}\p{N}\p{M}](?:\S*[\p{L}\p{N}\p{M}])?\s*|[^\s\p{L}\p{N}\p{M}]+\s*/gu
const split = (text) => text.split('\n').flatMap((paragraph, i) => [...(i ? ['\n'] : []), ...(paragraph.match(parts) ?? [])])

/**
 * What turns one text into another, as runs of words: `same`, `gone` and `new`. It finds the longest row of words
 * the two have in common and puts what stands between them together, so a phrase is struck and written as a phrase
 * and not word by word. Two pages of text are a few thousand words, which this compares while a key is pressed; a
 * book needs a library.
 */
export function compare(before, after) {
  const [a, b] = [split(before), split(after)]
  const [was, is] = [a, b].map((words) => words.map((word) => word.trim()))
  const common = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) common[i][j] = was[i] === is[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1])
  }
  const runs = []
  const add = (kind, word) => {
    let run = runs.at(-1)
    // Within one change what is gone comes before what is new.
    if (kind === 'gone' && run?.kind === 'new') {
      const there = runs.at(-2)
      run = there?.kind === 'gone' ? there : runs.splice(-1, 0, { kind, words: [] }) && runs.at(-2)
    } else if (run?.kind !== kind) runs.push(run = { kind, words: [] })
    run.words.push(word)
  }
  let [i, j] = [0, 0]
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && was[i] === is[j]) { add('same', b[j]); i++; j++ }
    else if (j >= b.length || (i < a.length && common[i + 1][j] >= common[i][j + 1])) {
      // The word before one that went keeps its space, even where a full stop has closed up to it since.
      if (runs.at(-1)?.kind === 'same' && /\S$/.test(b[j - 1])) runs.at(-1).words.splice(-1, 1, a[i - 1])
      add('gone', a[i++])
    }
    else add('new', b[j++])
  }
  return runs
}

/** How many words of a kind there are. A comma that came or went is marked, but is no word. */
export const count = (runs, kind) => runs.filter((run) => run.kind === kind).flatMap((run) => run.words).filter((word) => /[\p{L}\p{N}]/u.test(word)).length

/** The runs as paragraphs of pieces, each piece one stretch of words of one kind. */
export function paragraphs(runs) {
  const all = [[]]
  for (const { kind, words } of runs) {
    let text = ''
    const flush = () => { if (text) all.at(-1).push({ kind, text }); text = '' }
    for (const word of words) {
      if (word === '\n') { flush(); all.push([]) } else text += word
    }
    flush()
  }
  return all.filter((pieces) => pieces.length)
}
