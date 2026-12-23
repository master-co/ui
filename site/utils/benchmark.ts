import results from '../../benchmarks/shadcn-cost/results.json' with { type: 'json' }

/**
 * The committed results of `benchmarks/shadcn-cost` as the tables of the comparison guide. The page and its Markdown
 * edition both read them here, so a figure is never typed in by hand and a new run changes both.
 */
export type BenchmarkView = 'summary' | 'components' | 'parts' | 'conditions'
/** `label` heads the first column, so what the figures are and their unit are read with them. */
export interface BenchmarkTable { label: string, columns: string[], rows: string[][] }

type Translate = (key: string) => string
interface Size { raw: number, gzip: number }
interface Case { html: Size, css: Size, js: Size, react: Size, jsWithoutReact: Size, total: Size }

const master = results.masterUi as unknown as Record<string, Case>
const shadcn = results.shadcn as unknown as Record<string, Record<string, Case>>
const names: Record<string, string> = { base: 'Base UI', radix: 'Radix' }
const bases = Object.keys(shadcn)
const kB = (bytes: number) => bytes ? (bytes / 1000).toFixed(1) : '0'
const total = (entry: Case) => entry.html.gzip + entry.css.gzip + entry.js.gzip
const columns = ['Master UI', ...bases.map(base => `shadcn/ui (${names[base] ?? base})`)]
const across = (id: string, figure: (entry: Case) => number) => [master[id], ...bases.map(base => shadcn[base][id])].map(entry => kB(figure(entry)))

/** The answer in one sentence. It names JavaScript as the gap only while the figures say so. */
export function benchmarkSummary(t: Translate): string {
  const ours = master.all, theirs = shadcn[bases[0]].all
  const gap = total(theirs) - total(ours)
  return (gap > 0 && theirs.js.gzip - ours.js.gzip >= gap
    ? t('All six on one page: {master} kB with Master UI, {shadcn} kB with shadcn/ui on {base}, gzipped. The gap is JavaScript.')
    : t('All six on one page: {master} kB with Master UI, {shadcn} kB with shadcn/ui on {base}, gzipped.'))
    .replace('{master}', kB(total(ours))).replace('{shadcn}', kB(total(theirs))).replace('{base}', names[bases[0]] ?? bases[0])
}

/** The versions, the settings, the day and the machine of the run. */
export function benchmarkConditions(t: Translate): string {
  const versions = results.versions.shadcn as Record<string, Record<string, string>>
  const first = versions[bases[0]]
  return t('shadcn/ui {shadcn} ({styles}) on Vite {vite}, React {react}, Tailwind CSS {tailwind}; Master UI from commit {commit} on the same Vite. Built with Vite’s defaults, gzipped by node:zlib, on {date} ({machine}); 1 kB is 1,000 bytes.')
    .replace('{shadcn}', first.shadcn)
    .replace('{styles}', bases.map(base => versions[base].style).join(', '))
    .replace('{vite}', first.vite)
    .replace('{react}', first.react)
    .replace('{tailwind}', first.tailwindcss)
    .replace('{commit}', results.versions.masterUi.commit.slice(0, 7))
    .replace('{date}', results.date.slice(0, 10))
    .replace('{machine}', `${results.machine.cpu}, Node ${results.machine.node}`)
}

export function benchmarkTable(show: 'components' | 'parts', t: Translate): BenchmarkTable {
  if (show === 'components') {
    const cases = { none: t('The setup alone'), button: t('Button'), card: t('Card'), dialog: t('Dialog'), tabs: t('Tabs'), select: t('Select'), tooltip: t('Tooltip'), all: t('All six') }
    return {
      label: `${t('First load, gzipped')} · kB`,
      columns,
      rows: Object.entries(cases).map(([id, name]) => [name, ...across(id, total)])
    }
  }
  return {
    label: `${t('All six')} · ${t('First load, gzipped')} · kB`,
    columns,
    rows: [
      ['HTML', ...across('all', entry => entry.html.gzip)],
      ['CSS', ...across('all', entry => entry.css.gzip)],
      ['JavaScript', ...across('all', entry => entry.jsWithoutReact.gzip)],
      [t('React and React DOM'), ...across('all', entry => entry.react.gzip)],
      [t('Total'), ...across('all', total)]
    ]
  }
}

export function benchmarkMarkdown(show: string, t: Translate): string {
  if (show === 'summary') return `**${benchmarkSummary(t)}**`
  if (show === 'conditions') return benchmarkConditions(t)
  if (show !== 'components' && show !== 'parts') throw new Error('Unknown benchmark view: ' + show)
  const { label, columns, rows } = benchmarkTable(show, t)
  const head = [label, ...columns]
  const row = (cells: string[]) => `| ${cells.join(' | ')} |`
  return [row(head), row(head.map((_, index) => index ? '---:' : '---')), ...rows.map(row)].join('\n')
}
